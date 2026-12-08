/**
 * Interval-based availability (port of spike S4 `src/availability.ts`).
 *
 * For each profile, weekly local windows (preferred / acceptable / blocked)
 * are converted into sorted, merged UTC half-open intervals covering the
 * search range +/- 2 days. Every local boundary goes through the TzProvider;
 * no host Intl, no hidden clocks, no js-joda.
 *
 * DST rules (docs/SCHEDULER_SPEC.md "Time model", spike S4 "Approach"):
 *  - Gap: a boundary inside a DST gap resolves to the first valid instant at/
 *    after it. The segment-intersection math snaps window starts to the
 *    post-transition wall time, which is exactly that instant.
 *  - Fold: both physical occurrences are covered by wall-time membership;
 *    the constant-offset segment sweep emits one interval per occurrence.
 *
 * Override rule (implemented + tested): a date override replaces that civil
 * date's schedule entirely, but overnight spill anchored on the PREVIOUS day
 * still applies to it — the spill's source is the previous day, not the
 * override day.
 *
 * Limitation (from S4): transition discovery relies on TzProvider's
 * transitionsBetween; real tzdb data has at most a couple of transitions in
 * the ~80 h segment window, and transitions resolve to whole milliseconds.
 */

import type { Profile } from '@time-finder/contracts';
import type { LocalFields, Transition, TzProvider } from '@time-finder/timezones';
import { EngineError, guardTz } from './errors';
import {
  addDaysCivil,
  type CivilDate,
  formatCivilDate,
  isoWeekdayOfCivil,
  normalizeProfile,
  type NormalizedProfile,
  windowAnchorParts,
} from './windows';

/** Half-open interval [startMs, endMs) in epoch milliseconds. */
export type Interval = readonly [number, number];

export interface ProfileAvailability {
  /** UTC intervals, merged and sorted; blocked wins over preferred/stretch. */
  preferred: Interval[];
  /** acceptable minus preferred, minus blocked. */
  stretch: Interval[];
  blocked: Interval[];
  /** Complement of (acceptable union blocked) within the covered range. */
  rest: Interval[];
  coveredStartMs: number;
  coveredEndMs: number;
}

const DAY_MS = 86_400_000;
const MARGIN_MS = 2 * DAY_MS; // search range +/- 2 days

/** Provider-scoped caches for the two pure provider queries the engine
 *  repeats (localFields per instant; transitionsBetween per range). The
 *  WeakMap keeps entries tied to one provider (different tz data never
 *  collides); the size caps keep memory bounded for long-lived isolates.
 *  Cache hits return the very same values the provider would compute. */
interface ProviderCaches {
  localFields: Map<string, Map<number, LocalFields>>;
  offsets: Map<string, Map<number, number>>;
  transitions: Map<string, Map<number, Map<number, Transition[]>>>;
}
const providerCaches = new WeakMap<TzProvider, ProviderCaches>();
const LOCAL_FIELDS_CACHE_MAX_ZONES = 64;
const LOCAL_FIELDS_CACHE_MAX_PER_ZONE = 4096;
const TRANSITIONS_CACHE_MAX_ZONES = 64;
const TRANSITIONS_CACHE_MAX_PER_ZONE = 256;

function getCaches(tz: TzProvider): ProviderCaches {
  let caches = providerCaches.get(tz);
  if (caches === undefined) {
    caches = { localFields: new Map(), offsets: new Map(), transitions: new Map() };
    providerCaches.set(tz, caches);
  }
  return caches;
}

export function cachedLocalFields(tz: TzProvider, zone: string, ms: number): LocalFields {
  const caches = getCaches(tz);
  let byMs = caches.localFields.get(zone);
  if (byMs === undefined) {
    byMs = new Map();
    if (caches.localFields.size >= LOCAL_FIELDS_CACHE_MAX_ZONES) caches.localFields.clear();
    caches.localFields.set(zone, byMs);
  }
  const cached = byMs.get(ms);
  if (cached !== undefined) return cached;
  const fields = tz.localFields(zone, ms);
  if (byMs.size >= LOCAL_FIELDS_CACHE_MAX_PER_ZONE) byMs.clear();
  byMs.set(ms, fields);
  return fields;
}

export function cachedTransitionsBetween(
  tz: TzProvider,
  zone: string,
  startMs: number,
  endMs: number,
): readonly Transition[] {
  const caches = getCaches(tz);
  let byStart = caches.transitions.get(zone);
  if (byStart === undefined) {
    byStart = new Map();
    if (caches.transitions.size >= TRANSITIONS_CACHE_MAX_ZONES) caches.transitions.clear();
    caches.transitions.set(zone, byStart);
  }
  let byEnd = byStart.get(startMs);
  if (byEnd === undefined) {
    byEnd = new Map();
    if (byStart.size >= TRANSITIONS_CACHE_MAX_PER_ZONE) byStart.clear();
    byStart.set(startMs, byEnd);
  }
  const cached = byEnd.get(endMs);
  if (cached !== undefined) return cached;
  const transitions = tz.transitionsBetween(zone, startMs, endMs);
  byEnd.set(endMs, transitions);
  return transitions;
}

export function cachedOffsetMinutesAt(tz: TzProvider, zone: string, ms: number): number {
  const caches = getCaches(tz);
  let byMs = caches.offsets.get(zone);
  if (byMs === undefined) {
    byMs = new Map();
    if (caches.offsets.size >= LOCAL_FIELDS_CACHE_MAX_ZONES) caches.offsets.clear();
    caches.offsets.set(zone, byMs);
  }
  const cached = byMs.get(ms);
  if (cached !== undefined) return cached;
  const offset = tz.offsetMinutesAt(zone, ms);
  if (byMs.size >= LOCAL_FIELDS_CACHE_MAX_PER_ZONE) byMs.clear();
  byMs.set(ms, offset);
  return offset;
}

/** Merge overlapping/adjacent intervals; returns a new sorted array. */
export function mergeIntervals(intervals: readonly Interval[]): Interval[] {
  if (intervals.length === 0) return [];
  const sorted = [...intervals].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const out: Interval[] = [];
  for (const iv of sorted) {
    const last = out[out.length - 1];
    if (last && iv[0] <= last[1]) {
      if (iv[1] > last[1]) out[out.length - 1] = [last[0], iv[1]];
    } else {
      out.push([iv[0], iv[1]]);
    }
  }
  return out;
}

/** `a \ b` for sorted, non-overlapping `a`; `b` sorted (not necessarily
 *  merged). Returns new intervals. */
export function difference(a: readonly Interval[], b: readonly Interval[]): Interval[] {
  const out: Interval[] = [];
  let j = 0;
  for (const seg of a) {
    let cur = seg[0];
    while (j < b.length && b[j]![1] <= cur) j++;
    let k = j;
    while (cur < seg[1] && k < b.length) {
      const bv = b[k]!;
      if (bv[0] >= seg[1]) break;
      if (bv[0] > cur) out.push([cur, Math.min(bv[0], seg[1])]);
      if (bv[1] >= seg[1]) {
        cur = seg[1];
        break;
      }
      cur = bv[1];
      k++;
    }
    if (cur < seg[1]) out.push([cur, seg[1]]);
    // Keep k: a b interval extending past this segment may still overlap the next.
    j = k;
  }
  return out;
}

/** Complement of merged `iv` inside [lo, hi). */
export function complement(iv: readonly Interval[], lo: number, hi: number): Interval[] {
  const out: Interval[] = [];
  let cur = lo;
  for (const seg of iv) {
    if (seg[1] <= cur) continue;
    if (seg[0] >= hi) break;
    if (seg[0] > cur) out.push([cur, Math.min(seg[0], hi)]);
    cur = Math.max(cur, seg[1]);
    if (cur >= hi) return out;
  }
  if (cur < hi) out.push([cur, hi]);
  return out;
}

/** Overlap minutes of [startMs, endMs) with merged, sorted intervals:
 *  binary search to the first interval that can intersect, then a short
 *  sweep. No per-minute loops. */
export function overlapMinutes(
  startMs: number,
  endMs: number,
  intervals: readonly Interval[],
): number {
  let lo = 0;
  let hi = intervals.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (intervals[mid]![1] <= startMs) lo = mid + 1;
    else hi = mid;
  }
  let totalMs = 0;
  for (let i = lo; i < intervals.length; i++) {
    const iv = intervals[i]!;
    if (iv[0] >= endMs) break;
    totalMs += Math.min(iv[1], endMs) - Math.max(iv[0], startMs);
  }
  return totalMs / 60_000;
}

interface Segment {
  startMs: number;
  endMs: number;
  /** Offset in minutes at the segment start. */
  offsetMinutes: number;
}

/** Split [fromMs, toMs) into constant-offset segments using a sorted list
 *  of transition instants. A transition at `at` is the first instant with
 *  the new offset; transitions at or outside the bounds are ignored. */
function segmentsFromTransitions(
  zone: string,
  fromMs: number,
  toMs: number,
  transitions: readonly number[],
  tz: TzProvider,
): Segment[] {
  const segments: Segment[] = [];
  let cur = fromMs;
  for (const at of transitions) {
    if (at <= fromMs || at >= toMs) continue;
    if (at <= cur) continue;
    segments.push({ startMs: cur, endMs: at, offsetMinutes: cachedOffsetMinutesAt(tz, zone, cur) });
    cur = at;
  }
  segments.push({ startMs: cur, endMs: toMs, offsetMinutes: cachedOffsetMinutesAt(tz, zone, cur) });
  return segments;
}

/** Transition instants strictly inside (fromMs, toMs), sorted. */
function transitionsInRange(zone: string, fromMs: number, toMs: number, tz: TzProvider): number[] {
  return cachedTransitionsBetween(tz, zone, fromMs, toMs)
    .map((t) => t.at)
    .filter((at) => at > fromMs && at < toMs)
    .sort((a, b) => a - b);
}

/**
 * Build per-profile availability intervals covering [rangeStartMs, rangeEndMs)
 * +/- 2 days. The search range itself must lie within the covered window;
 * candidates are queried inside it, so the margin only matters for overnight
 * spill and gap resolution.
 */
export function buildAvailability(
  profile: Profile,
  rangeStartMs: number,
  rangeEndMs: number,
  tz: TzProvider,
): ProfileAvailability {
  return guardTz(() => {
    const supported = tz.supportedRange;
    if (rangeStartMs < supported.startMs || rangeEndMs > supported.endMs) {
      throw new EngineError(
        'out_of_supported_range',
        `availability range [${rangeStartMs}, ${rangeEndMs}) is outside the provider's supported range`,
      );
    }
    const normalized = normalizeProfile(profile, tz, ['profile']);
    return availabilityFromNormalized(normalized, rangeStartMs, rangeEndMs, tz);
  });
}

/** Interval build for an already normalised profile (canonical zone, validated
 *  schedules). No range pre-check: callers validate first. */
export function availabilityFromNormalized(
  normalized: NormalizedProfile,
  rangeStartMs: number,
  rangeEndMs: number,
  tz: TzProvider,
): ProfileAvailability {
  const zone = normalized.zone;

  const firstFields = cachedLocalFields(tz, zone, rangeStartMs - MARGIN_MS);
  const lastFields = cachedLocalFields(tz, zone, rangeEndMs + MARGIN_MS);
  const firstDate: CivilDate = {
    year: firstFields.year,
    month: firstFields.month,
    day: firstFields.day,
  };
  const lastDate: CivilDate = {
    year: lastFields.year,
    month: lastFields.month,
    day: lastFields.day,
  };

  const preferred: Interval[] = [];
  const acceptable: Interval[] = [];
  const blocked: Interval[] = [];

  // Segment span for one anchor day: wall ranges run [0, 2880) minutes from
  // the anchor midnight (day + overnight spill); physical instants mapping
  // into that span lie within +/-16 h (max real offset magnitude).
  const HOUR_MS = 3_600_000;
  const segFrom = (dutc: number) => dutc - 16 * HOUR_MS;
  const segTo = (dutc: number) => dutc + 48 * HOUR_MS + 16 * HOUR_MS;

  // One transition scan for the whole covered span instead of one per anchor
  // day: the per-day windows tile the span, and each day still filters the
  // list to its own (from, to), so segment math is unchanged.
  const firstDutc = Date.UTC(firstDate.year, firstDate.month - 1, firstDate.day);
  const lastDutc = Date.UTC(lastDate.year, lastDate.month - 1, lastDate.day);
  const allTransitions = transitionsInRange(zone, segFrom(firstDutc), segTo(lastDutc), tz);

  let cursor = firstDate;
  for (;;) {
    const weekday = isoWeekdayOfCivil(cursor);
    const dateStr = formatCivilDate(cursor);
    const schedule = normalized.overrides.get(dateStr) ?? normalized.weekly.get(weekday);
    if (
      schedule &&
      (schedule.preferred.length || schedule.acceptable.length || schedule.blocked?.length)
    ) {
      const dutc = Date.UTC(cursor.year, cursor.month - 1, cursor.day);
      const segments = segmentsFromTransitions(
        zone,
        segFrom(dutc),
        segTo(dutc),
        allTransitions,
        tz,
      );

      const emit = (
        list: Interval[],
        windows: readonly { startMinute: number; endMinute: number; endDayOffset: 0 | 1 }[],
      ): void => {
        for (const w of windows) {
          const parts = windowAnchorParts(w);
          const ranges: Array<[number, number]> = [];
          if (parts.anchor[0]! < parts.anchor[1]!)
            ranges.push([parts.anchor[0]!, parts.anchor[1]!]);
          if (parts.spill && parts.spill[0]! < parts.spill[1]!)
            ranges.push([parts.spill[0]!, parts.spill[1]!]);
          for (const range of ranges) {
            const wallLo = range[0] * 60_000; // minutes-from-anchor-midnight, in ms
            const wallHi = range[1] * 60_000;
            for (const seg of segments) {
              const oMs = seg.offsetMinutes * 60_000;
              const segWallLo = seg.startMs + oMs - dutc;
              const segWallHi = seg.endMs + oMs - dutc;
              const lo = Math.max(wallLo, segWallLo);
              const hi = Math.min(wallHi, segWallHi);
              if (lo < hi) list.push([dutc + lo - oMs, dutc + hi - oMs]);
            }
          }
        }
      };

      emit(preferred, schedule.preferred);
      emit(acceptable, schedule.acceptable);
      emit(blocked, schedule.blocked ?? []);
    }
    if (
      cursor.year === lastDate.year &&
      cursor.month === lastDate.month &&
      cursor.day === lastDate.day
    ) {
      break;
    }
    cursor = addDaysCivil(cursor, 1);
  }

  const pref = mergeIntervals(preferred);
  const acc = mergeIntervals(acceptable);
  const blk = mergeIntervals(blocked);
  const coveredStartMs = rangeStartMs - MARGIN_MS;
  const coveredEndMs = rangeEndMs + MARGIN_MS;
  const notAvailable = mergeIntervals([...acc, ...blk]);

  // Precedence per SCHEDULER_SPEC: blocked wins over preferred/stretch.
  return {
    preferred: difference(pref, blk),
    stretch: difference(difference(acc, pref), blk),
    blocked: blk,
    rest: complement(notAvailable, coveredStartMs, coveredEndMs),
    coveredStartMs,
    coveredEndMs,
  };
}
