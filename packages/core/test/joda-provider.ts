/**
 * Test-only TzProvider over @js-joda (until packages/timezones ships its
 * production `createProvider`, per the core task). Implements the full
 * TzProvider contract:
 *
 * - instantsForLocal: offset probing. Every offset that occurs within ~5 days
 *   of the civil date is tried; a candidate instant `wall - offset` is valid
 *   only when the provider's own offset at that instant agrees. This yields
 *   both occurrences of a fold, none for a gap (first-valid-instant-at/after
 *   resolution then happens in the availability segment math, as in S4).
 * - transitionsBetween: bisection on offset changes (as spike S4), resolved
 *   to whole milliseconds.
 */

import { Instant, ZonedDateTime, ZoneId } from '@js-joda/core';
import '@js-joda/timezone';
import {
  TzRangeError,
  TzSkippedDateError,
  TzZoneError,
  type LocalFields,
  type Transition,
  type TzProvider,
} from '@time-finder/timezones';

const DAY_MS = 86_400_000;

/** A few common aliases; the production provider owns the full set. */
const ALIASES: Record<string, string> = {
  'Asia/Calcutta': 'Asia/Kolkata',
  'Asia/Saigon': 'Asia/Ho_Chi_Minh',
  'Asia/Rangoon': 'Asia/Yangon',
  'Asia/Katmandu': 'Asia/Kathmandu',
  'US/Eastern': 'America/New_York',
  'US/Central': 'America/Chicago',
  'US/Mountain': 'America/Denver',
  'US/Pacific': 'America/Los_Angeles',
  'US/Alaska': 'America/Anchorage',
  'US/Hawaii': 'Pacific/Honolulu',
  'Europe/Kiev': 'Europe/Kyiv',
  'America/Buenos_Aires': 'America/Argentina/Buenos_Aires',
};

function zoneOf(zone: string): ZoneId {
  try {
    return ZoneId.of(zone);
  } catch {
    throw new TzZoneError(zone);
  }
}

function zdt(zone: ZoneId, ms: number): ReturnType<typeof ZonedDateTime.ofInstant> {
  return ZonedDateTime.ofInstant(Instant.ofEpochMilli(ms), zone);
}

const SUPPORTED = { startMs: Date.UTC(1900, 0, 1), endMs: Date.UTC(2100, 0, 1) };

function assertInRange(ms: number): void {
  if (ms < SUPPORTED.startMs || ms >= SUPPORTED.endMs) throw new TzRangeError(ms);
}

function offsetMinutesOf(zone: ZoneId, ms: number): number {
  return zdt(zone, ms).offset().totalSeconds() / 60;
}

/** Offsets occurring within [a, b]: endpoints plus bisection on changes. */
function collectTransitions(zone: ZoneId, a: number, b: number, out: Transition[]): void {
  const oa = offsetMinutesOf(zone, a);
  const ob = offsetMinutesOf(zone, b);
  if (oa === ob) return; // no (odd count of) transitions between endpoints
  if (b - a <= 1) {
    // Transitions are whole-millisecond in tzdata; b is the first instant
    // with the new offset.
    out.push({ at: b, offsetBefore: oa, offsetAfter: ob });
    return;
  }
  const m = Math.floor((a + b) / 2);
  collectTransitions(zone, a, m, out);
  collectTransitions(zone, m, b, out);
}

export function createJodaProvider(): TzProvider {
  return {
    tzdbVersion: 'js-joda-timezone@3.2.1',
    supportedRange: SUPPORTED,

    isValidZone(zone: string): boolean {
      try {
        zoneOf(zone);
        return true;
      } catch {
        return false;
      }
    },

    canonicalId(zone: string): string {
      const aliased = ALIASES[zone];
      const id = aliased ?? zone;
      zoneOf(id); // throws TzZoneError for unknown ids
      return id;
    },

    zoneIds(): readonly string[] {
      // Sorted canonical ids the engine could see in tests; the full zonekit
      // is the production provider's job.
      return [
        ...Object.values(ALIASES),
        'UTC',
        'Asia/Kolkata',
        'Asia/Kathmandu',
        'Europe/Kyiv',
        'Pacific/Chatham',
        'Australia/Lord_Howe',
        'America/St_Johns',
        'America/Los_Angeles',
        'America/New_York',
        'Australia/Sydney',
        'Europe/London',
        'America/Santiago',
        'Pacific/Auckland',
        'Pacific/Apia',
      ].sort();
    },

    offsetMinutesAt(zone: string, ms: number): number {
      const z = zoneOf(zone);
      assertInRange(ms);
      return offsetMinutesOf(z, ms);
    },

    localFields(zone: string, ms: number): LocalFields {
      const z = zoneOf(zone);
      assertInRange(ms);
      const d = zdt(z, ms);
      return {
        year: d.year(),
        month: d.monthValue(),
        day: d.dayOfMonth(),
        hour: d.hour(),
        minute: d.minute(),
        second: d.second(),
        isoWeekday: d.dayOfWeek().value() as LocalFields['isoWeekday'],
        offsetMinutes: d.offset().totalSeconds() / 60,
      };
    },

    instantsForLocal(
      zone: string,
      y: number,
      mo: number,
      d: number,
      h: number,
      mi: number,
    ): number[] {
      const z = zoneOf(zone);
      const refMs = Date.UTC(y, mo - 1, d, 12);
      const offsets = new Set<number>();
      offsets.add(offsetMinutesOf(z, refMs));
      const transitions: Transition[] = [];
      collectTransitions(z, refMs - 2 * DAY_MS, refMs + 3 * DAY_MS, transitions);
      for (const t of transitions) {
        offsets.add(t.offsetBefore);
        offsets.add(t.offsetAfter);
      }
      const base = Date.UTC(y, mo - 1, d);
      const wallMs = h * 3_600_000 + mi * 60_000;
      const found: number[] = [];
      for (const offsetMinutes of offsets) {
        const ms = base + wallMs - offsetMinutes * 60_000;
        // Valid iff the offset in effect at ms agrees: then the local fields
        // at ms are exactly (y, mo, d, h, mi).
        if (Math.abs(offsetMinutesOf(z, ms) - offsetMinutes) < 1e-9) found.push(ms);
      }
      return [...new Set(found)].sort((a, b) => a - b);
    },

    startOfLocalDay(zone: string, y: number, mo: number, d: number): number {
      const instants = this.instantsForLocal(zone, y, mo, d, 0, 0);
      if (instants.length === 0) {
        const pad = (n: number): string => String(n).padStart(2, '0');
        throw new TzSkippedDateError(zone, `${y}-${pad(mo)}-${pad(d)}`);
      }
      return instants[0]!;
    },

    nextTransition(zone: string, ms: number): Transition | null {
      const z = zoneOf(zone);
      assertInRange(ms);
      const found: Transition[] = [];
      collectTransitions(z, ms, ms + 400 * DAY_MS, found);
      const next = found.filter((t) => t.at > ms).sort((a, b) => a.at - b.at)[0];
      return next ?? null;
    },

    transitionsBetween(zone: string, startMs: number, endMs: number): Transition[] {
      const z = zoneOf(zone);
      if (endMs <= startMs) return [];
      const found: Transition[] = [];
      collectTransitions(z, startMs, endMs - 1, found);
      return found.filter((t) => t.at >= startMs && t.at < endMs).sort((a, b) => a.at - b.at);
    },
  };
}
