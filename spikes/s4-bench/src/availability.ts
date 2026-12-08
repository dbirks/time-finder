// Interval-based availability builder for spike S4.
//
// For each profile, weekly local windows are converted into sorted, merged UTC
// half-open intervals [startMs, endMs) covering the search range +/- 2 days,
// using @js-joda for every local boundary (no host Intl, no Date.now).
//
// DST rules implemented (per docs/SCHEDULER_SPEC.md "Time model"):
//  - Gap: a boundary that falls in a DST gap resolves to the first valid
//    instant at/after it (the segment-intersection math below snaps window
//    starts to the post-transition wall time, which is exactly that instant).
//  - Fold: both physical occurrences are classified by wall-time membership;
//    the segment sweep emits one interval per constant-offset segment, so a
//    window overlapping a repeated hour yields one interval per occurrence.
//
// Limitation (spike scope): transition discovery assumes at most a couple of
// transitions inside the ~80h search window per profile-day (true for real
// tzdb data). Bisection resolves transitions to whole milliseconds, so wall-
// clock segment boundaries are exact.

import { Instant, ZonedDateTime, ZoneId } from '@js-joda/core';
import '@js-joda/timezone';
import type { Profile, Window } from './windows.ts';
import { windowAnchorParts } from './windows.ts';

export interface Interval {
  startMs: number;
  endMs: number;
}

export interface ProfileAvailability {
  id: string;
  preferred: Interval[];
  stretch: Interval[]; // acceptable minus preferred
  blocked: Interval[];
  rest: Interval[]; // complement of (acceptable union blocked) in covered range
  coveredStartMs: number;
  coveredEndMs: number;
}

const DAY_MS = 86_400_000;
const MARGIN_MS = 2 * DAY_MS; // search range +/- 2 days

export function offsetSec(zone: ZoneId, ms: number): number {
  return ZonedDateTime.ofInstant(Instant.ofEpochMilli(ms), zone).offset().totalSeconds();
}

export function mergeIntervals(intervals: Interval[]): Interval[] {
  if (intervals.length === 0) return [];
  const sorted = [...intervals].sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs);
  const out: Interval[] = [];
  for (const iv of sorted) {
    const last = out[out.length - 1];
    if (last && iv.startMs <= last.endMs) {
      if (iv.endMs > last.endMs) last.endMs = iv.endMs;
    } else {
      out.push({ startMs: iv.startMs, endMs: iv.endMs });
    }
  }
  return out;
}

/** a \ b for sorted, non-overlapping interval lists (b need not be merged). */
export function difference(a: Interval[], b: Interval[]): Interval[] {
  const out: Interval[] = [];
  let j = 0;
  for (const seg of a) {
    let cur = seg.startMs;
    while (j < b.length && b[j].endMs <= cur) j++;
    let k = j;
    while (cur < seg.endMs && k < b.length) {
      const bv = b[k];
      if (bv.startMs >= seg.endMs) break;
      if (bv.startMs > cur) out.push({ startMs: cur, endMs: Math.min(bv.startMs, seg.endMs) });
      if (bv.endMs >= seg.endMs) {
        cur = seg.endMs;
        break;
      }
      cur = bv.endMs;
      k++;
    }
    if (cur < seg.endMs) out.push({ startMs: cur, endMs: seg.endMs });
    // Keep k: a b interval extending past this segment may still overlap the next.
    j = k;
  }
  return out;
}

/** Complement of merged `iv` inside [lo, hi). */
export function complement(iv: Interval[], lo: number, hi: number): Interval[] {
  const out: Interval[] = [];
  let cur = lo;
  for (const seg of iv) {
    if (seg.endMs <= cur) continue;
    if (seg.startMs >= hi) break;
    if (seg.startMs > cur) out.push({ startMs: cur, endMs: Math.min(seg.startMs, hi) });
    cur = Math.max(cur, seg.endMs);
    if (cur >= hi) return out;
  }
  if (cur < hi) out.push({ startMs: cur, endMs: hi });
  return out;
}

interface Segment {
  startMs: number;
  endMs: number;
  offsetSec: number;
}

function collectTransitions(zone: ZoneId, a: number, b: number, out: number[]): void {
  const oa = offsetSec(zone, a);
  const ob = offsetSec(zone, b);
  if (oa === ob) return; // no (odd count of) transitions between endpoints
  if (b - a <= 1) {
    // Transitions are whole-millisecond in tzdata; b is the first instant
    // with the new offset (endpoints differ, so T is exactly b).
    out.push(b);
    return;
  }
  const m = Math.floor((a + b) / 2);
  collectTransitions(zone, a, m, out);
  collectTransitions(zone, m, b, out);
}

/** Split [fromMs, toMs) into constant-offset segments. */
export function daySegments(zone: ZoneId, fromMs: number, toMs: number): Segment[] {
  const transitions: number[] = [];
  collectTransitions(zone, fromMs, toMs, transitions);
  transitions.sort((x, y) => x - y);
  const segments: Segment[] = [];
  let cur = fromMs;
  for (const t of transitions) {
    if (t <= cur || t >= toMs) continue;
    segments.push({ startMs: cur, endMs: t, offsetSec: offsetSec(zone, cur) });
    cur = t;
  }
  segments.push({ startMs: cur, endMs: toMs, offsetSec: offsetSec(zone, cur) });
  return segments;
}

/**
 * Build per-profile availability intervals covering [rangeStartMs, rangeEndMs) +/- 2 days.
 * The search range itself must lie within the covered window; candidates are queried
 * inside it, so the margin only matters for overnight spill and gap resolution.
 */
export function buildAvailability(profile: Profile, rangeStartMs: number, rangeEndMs: number): ProfileAvailability {
  const zone = ZoneId.of(profile.timeZone);

  // Iterate local calendar days from (start - 2d) to (end + 2d) in the profile zone.
  const firstDate = ZonedDateTime.ofInstant(Instant.ofEpochMilli(rangeStartMs - MARGIN_MS), zone).toLocalDate();
  const lastDate = ZonedDateTime.ofInstant(Instant.ofEpochMilli(rangeEndMs + MARGIN_MS), zone).toLocalDate();

  const preferred: Interval[] = [];
  const acceptable: Interval[] = [];
  const blocked: Interval[] = [];

  // Group windows by weekday once.
  const byWeekday = new Map<number, { preferred: Window[]; acceptable: Window[]; blocked: Window[] }>();
  for (const day of profile.weekly) {
    const entry = byWeekday.get(day.weekday) ?? { preferred: [], acceptable: [], blocked: [] };
    entry.preferred.push(...day.preferred);
    entry.acceptable.push(...day.acceptable);
    entry.blocked.push(...(day.blocked ?? []));
    byWeekday.set(day.weekday, entry);
  }

  // Segment span for one anchor day: wall ranges run [0, 2880) minutes from the
  // anchor midnight (day + overnight spill); physical instants mapping into that
  // span lie within +/-16h (max real offset magnitude).
  const segFrom = (dutc: number) => dutc - 16 * 3_600_000;
  const segTo = (dutc: number) => dutc + 48 * 3_600_000 + 16 * 3_600_000;

  let cursor = firstDate;
  while (cursor.isBefore(lastDate) || cursor.isEqual(lastDate)) {
    const weekday = cursor.dayOfWeek().value();
    const windows = byWeekday.get(weekday);
    if (windows && (windows.preferred.length || windows.acceptable.length || windows.blocked.length)) {
      const dutc = Date.UTC(cursor.year(), cursor.monthValue() - 1, cursor.dayOfMonth());
      const segments = daySegments(zone, segFrom(dutc), segTo(dutc));

      const emit = (list: Interval[], w: Window): void => {
        const parts = windowAnchorParts(w);
        const ranges: Array<[number, number]> = [];
        if (parts.anchor[0] < parts.anchor[1]) ranges.push(parts.anchor);
        if (parts.spill && parts.spill[0] < parts.spill[1]) ranges.push(parts.spill);
        for (const [rs, re] of ranges) {
          const wallLo = rs * 60_000; // minutes-from-anchor-midnight, in ms
          const wallHi = re * 60_000;
          for (const seg of segments) {
            const oMs = seg.offsetSec * 1000;
            const segWallLo = seg.startMs + oMs - dutc;
            const segWallHi = seg.endMs + oMs - dutc;
            const lo = Math.max(wallLo, segWallLo);
            const hi = Math.min(wallHi, segWallHi);
            if (lo < hi) list.push({ startMs: dutc + lo - oMs, endMs: dutc + hi - oMs });
          }
        }
      };

      for (const w of windows.preferred) emit(preferred, w);
      for (const w of windows.acceptable) emit(acceptable, w);
      for (const w of windows.blocked) emit(blocked, w);
    }
    cursor = cursor.plusDays(1);
  }

  const pref = mergeIntervals(preferred);
  const acc = mergeIntervals(acceptable);
  const blk = mergeIntervals(blocked);
  const coveredStartMs = rangeStartMs - MARGIN_MS;
  const coveredEndMs = rangeEndMs + MARGIN_MS;
  const notAvailable = mergeIntervals([...acc, ...blk]);

  // Precedence per SCHEDULER_SPEC: blocked wins over preferred/stretch.
  return {
    id: profile.id,
    preferred: difference(pref, blk),
    stretch: difference(difference(acc, pref), blk),
    blocked: blk,
    rest: complement(notAvailable, coveredStartMs, coveredEndMs),
    coveredStartMs,
    coveredEndMs,
  };
}