/**
 * Concrete TzProvider over @js-joda/core with pinned @js-joda/timezone data.
 *
 * Data bundle: `@js-joda/timezone/dist/js-joda-timezone-60-year-range.esm.js`
 * (3.2.1, IANA tzdb 2026f). The 60-year-range bundle covers 1996–2056 and is
 * the smallest ESM bundle that completely covers the supported range
 * 2000-01-01T00:00Z … 2041-01-01T00:00Z. The package has no `exports` map, so
 * the deep subpath import is allowed by Node resolution.
 *
 * Rules (docs/ARCHITECTURE.md, docs/TECHNICAL_SPEC.md "Timezone provider
 * spike"): no host Intl, no Date.now()/new Date(), epoch ms in / ISO Z out,
 * half-open [startMs, endMs) range — instants outside the range are rejected,
 * never extrapolated.
 *
 * Note: js-joda's ZoneRules.nextTransition(instant) is exclusive (transitions
 * strictly after the instant), unlike java.time's "at or after". Every public
 * method here wraps it to provide inclusive "at or after" semantics.
 */
import {
  Instant,
  LocalDateTime,
  ZonedDateTime,
  ZoneId,
  ZoneOffset,
  ZoneRules,
  ZoneRulesProvider,
} from '@js-joda/core';
// Side-effect import: registers the pinned tz data with js-joda's
// ZoneRulesProvider. The 60-year-range bundle (1996–2056) is the smallest ESM
// bundle covering the full supported range; see README.md.
import '@js-joda/timezone/dist/js-joda-timezone-60-year-range.esm.js';

import { TzRangeError, TzSkippedDateError, TzZoneError } from './types';
import type { LocalFields, Transition, TzProvider } from './types';
import { ZONE_ALIASES, isExcludedFromCatalog, resolveAlias } from './zones';

export { ZONE_ALIASES };

/** IANA release bundled in @js-joda/timezone 3.2.1 (see README.md). */
const TZDB_VERSION = '2026f';

const SUPPORTED_START_MS = Date.parse('2000-01-01T00:00:00Z');
const SUPPORTED_END_MS = Date.parse('2041-01-01T00:00:00Z');

const HOUR_MS = 3_600_000;

// --- Lookups (module-level caches; not exposed to callers) -----------------

const availableZoneIds: readonly string[] = Object.freeze(ZoneRulesProvider.getAvailableZoneIds());
const availableSet: ReadonlySet<string> = new Set(availableZoneIds);

const zoneIdCache = new Map<string, ZoneId>();
const rulesCache = new Map<string, ZoneRules>();

/** Canonical zone ids for the public catalog (aliases and excluded zones out). */
const canonicalZoneIds: readonly string[] = Object.freeze(
  availableZoneIds.filter((id) => !(id in ZONE_ALIASES) && !isExcludedFromCatalog(id)).sort(),
);

function getZoneId(canonical: string): ZoneId {
  let zone = zoneIdCache.get(canonical);
  if (zone === undefined) {
    zone = ZoneId.of(canonical);
    zoneIdCache.set(canonical, zone);
  }
  return zone;
}

function getRules(canonical: string): ZoneRules {
  let rules = rulesCache.get(canonical);
  if (rules === undefined) {
    rules = getZoneId(canonical).rules();
    rulesCache.set(canonical, rules);
  }
  return rules;
}

function requireZone(zone: string): string {
  const canonical = resolveAlias(zone);
  if (!availableSet.has(canonical)) {
    throw new TzZoneError(zone);
  }
  return canonical;
}

function assertInRange(ms: number): void {
  if (ms < SUPPORTED_START_MS || ms >= SUPPORTED_END_MS) {
    throw new TzRangeError(ms);
  }
}

function offsetToMinutes(offset: ZoneOffset): number {
  return offset.totalSeconds() / 60;
}

// --- Provider --------------------------------------------------------------

class JodaTzProvider implements TzProvider {
  readonly tzdbVersion = TZDB_VERSION;
  readonly supportedRange = { startMs: SUPPORTED_START_MS, endMs: SUPPORTED_END_MS };

  isValidZone(zone: string): boolean {
    return availableSet.has(zone) || zone in ZONE_ALIASES;
  }

  canonicalId(zone: string): string {
    // requireZone resolves aliases and throws TzZoneError for unknown ids.
    return requireZone(zone);
  }

  zoneIds(): readonly string[] {
    return canonicalZoneIds;
  }

  offsetMinutesAt(zone: string, ms: number): number {
    const canonical = requireZone(zone);
    assertInRange(ms);
    return offsetToMinutes(getRules(canonical).offsetOfInstant(Instant.ofEpochMilli(ms)));
  }

  localFields(zone: string, ms: number): LocalFields {
    const canonical = requireZone(zone);
    assertInRange(ms);
    const zdt = ZonedDateTime.ofInstant(Instant.ofEpochMilli(ms), getZoneId(canonical));
    return {
      year: zdt.year(),
      month: zdt.monthValue(),
      day: zdt.dayOfMonth(),
      hour: zdt.hour(),
      minute: zdt.minute(),
      second: zdt.second(),
      isoWeekday: zdt.dayOfWeek().value() as LocalFields['isoWeekday'],
      offsetMinutes: offsetToMinutes(zdt.offset()),
    };
  }

  instantsForLocal(
    zone: string,
    y: number,
    mo: number,
    d: number,
    h: number,
    mi: number,
  ): number[] {
    const canonical = requireZone(zone);
    const ldt = LocalDateTime.of(y, mo, d, h, mi);
    const offsets = getRules(canonical).validOffsets(ldt);
    const instants = offsets
      .map((offset) => ldt.atOffset(offset).toInstant().toEpochMilli())
      .sort((a, b) => a - b);
    for (const ms of instants) {
      assertInRange(ms);
    }
    return instants;
  }

  startOfLocalDay(zone: string, y: number, mo: number, d: number): number {
    const canonical = requireZone(zone);
    const rules = getRules(canonical);
    const midnight = LocalDateTime.of(y, mo, d, 0, 0);
    const dateKey = `${String(y).padStart(4, '0')}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

    const offsets = rules.validOffsets(midnight);
    if (offsets.length > 0) {
      // Normal day; a fold at midnight resolves to the earlier (first) instant.
      const ms = midnight
        .atOffset(offsets[0] as ZoneOffset)
        .toInstant()
        .toEpochMilli();
      assertInRange(ms);
      return ms;
    }

    // Midnight is in a gap: find the gap transition whose wall-clock interval
    // contains midnight. The first valid instant of the day is that transition
    // instant, unless the post-transition wall time already jumped past the
    // day (the whole date is skipped, e.g. Pacific/Apia 2011-12-30).
    const utcMidnightMs = Date.parse(`${dateKey}T00:00:00Z`);
    const windowStart = utcMidnightMs - 48 * HOUR_MS; // offsets are within ±14h
    const windowEnd = utcMidnightMs + 48 * HOUR_MS;
    // js-joda nextTransition is exclusive, so pass windowStart - 1 to include it.
    let transition = rules.nextTransition(Instant.ofEpochMilli(windowStart - 1));
    while (transition !== null && transition.instant().toEpochMilli() < windowEnd) {
      if (transition.isGap()) {
        const before = transition.dateTimeBefore();
        const after = transition.dateTimeAfter();
        if (!before.isAfter(midnight) && after.isAfter(midnight)) {
          if (after.year() === y && after.monthValue() === mo && after.dayOfMonth() === d) {
            const ms = transition.instant().toEpochMilli();
            assertInRange(ms);
            return ms;
          }
          throw new TzSkippedDateError(zone, dateKey);
        }
      }
      transition = rules.nextTransition(transition.instant());
    }
    // validOffsets was empty but no gap transition found: treat as skipped.
    throw new TzSkippedDateError(zone, dateKey);
  }

  nextTransition(zone: string, ms: number): Transition | null {
    const canonical = requireZone(zone);
    assertInRange(ms);
    // Inclusive "at or after": js-joda is exclusive, so query one ms earlier.
    const transition = getRules(canonical).nextTransition(Instant.ofEpochMilli(ms - 1));
    if (transition === null) {
      return null;
    }
    return {
      at: transition.instant().toEpochMilli(),
      offsetBefore: offsetToMinutes(transition.offsetBefore()),
      offsetAfter: offsetToMinutes(transition.offsetAfter()),
    };
  }

  transitionsBetween(zone: string, startMs: number, endMs: number): Transition[] {
    const canonical = requireZone(zone);
    assertInRange(startMs);
    assertInRange(endMs);
    if (startMs > endMs) {
      throw new RangeError(`transitionsBetween: startMs ${startMs} > endMs ${endMs}`);
    }
    const rules = getRules(canonical);
    const out: Transition[] = [];
    // Inclusive start ([startMs, endMs)): query one ms before startMs.
    let transition = rules.nextTransition(Instant.ofEpochMilli(startMs - 1));
    while (transition !== null && transition.instant().toEpochMilli() < endMs) {
      out.push({
        at: transition.instant().toEpochMilli(),
        offsetBefore: offsetToMinutes(transition.offsetBefore()),
        offsetAfter: offsetToMinutes(transition.offsetAfter()),
      });
      transition = rules.nextTransition(transition.instant());
    }
    return out;
  }
}

/** Create the timezone provider. Safe to call repeatedly; lookups are cached. */
export function createProvider(): TzProvider {
  return new JodaTzProvider();
}
