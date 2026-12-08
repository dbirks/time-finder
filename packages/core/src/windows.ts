/**
 * Window semantics and local-time helpers shared by the availability
 * builder, the evaluator and the (test) oracle.
 *
 * A contract `Window` is a weekly recurring local wall-time range anchored at
 * the local weekday of the window's START (ISO 1-7). `endDayOffset: 1` spills
 * into the next local date; the contracts schema guarantees non-empty
 * windows (offset 0: start < end; offset 1: end < start, or the explicit
 * all-day form 00:00 -> next-day 00:00).
 */

import type { DateOverride, DaySchedule, Profile, Window } from '@time-finder/contracts';
import type { TzProvider } from '@time-finder/timezones';
import { TzZoneError } from '@time-finder/timezones';
import { EngineError } from './errors';

/** Wall-clock minute ranges a window produces when anchored on a day.
 *  Coordinates are minutes from the anchor midnight; the spill entry lies
 *  past 1440 (the next local date). */
export interface WindowParts {
  anchor: readonly [number, number];
  spill: readonly [number, number] | null;
}

export function windowAnchorParts(w: Window): WindowParts {
  const s = w.startMinute;
  const e = w.endMinute;
  if (s === e) {
    // The only accepted same-minute form is the explicit all-day window.
    return s === 0 && e === 0 && w.endDayOffset === 1
      ? { anchor: [0, 1440], spill: null }
      : { anchor: [0, 0], spill: null }; // empty (defensive; schema rejects)
  }
  if (w.endDayOffset === 0) return { anchor: [s, e], spill: null };
  return { anchor: [s, 1440], spill: e > 0 ? [1440, 1440 + e] : null };
}

/** Minute ranges a day schedule's windows occupy on the anchor-day axis
 *  (spill included, as values past 1440). */
export function scheduleParts(windows: readonly Window[]): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (const w of windows) {
    const parts = windowAnchorParts(w);
    if (parts.anchor[0]! < parts.anchor[1]!) out.push([parts.anchor[0]!, parts.anchor[1]!]);
    if (parts.spill && parts.spill[0]! < parts.spill[1]!)
      out.push([parts.spill[0]!, parts.spill[1]!]);
  }
  return out;
}

/** Sort and merge minute intervals on a numeric line (adjacent ones merge). */
export function mergeMinuteParts(parts: Array<[number, number]>): Array<[number, number]> {
  if (parts.length === 0) return [];
  const sorted = [...parts].sort((a, b) => a[0]! - b[0]! || a[1]! - b[1]!);
  const out: Array<[number, number]> = [];
  for (const part of sorted) {
    const last = out[out.length - 1];
    if (last && part[0]! <= last[1]!) {
      if (part[1]! > last[1]!) last[1] = part[1]!;
    } else {
      out.push([part[0]!, part[1]!]);
    }
  }
  return out;
}

/** True when `part` is fully covered by the merged, sorted `union`. */
function partCovered(part: readonly [number, number], union: Array<[number, number]>): boolean {
  const lo = part[0]!;
  const hi = part[1]!;
  if (lo >= hi) return true;
  let pos = lo;
  for (const iv of union) {
    if (iv[1]! <= pos) continue;
    if (iv[0]! > pos) return false; // uncovered gap before `pos` is reached
    pos = Math.max(pos, iv[1]!);
    if (pos >= hi) return true;
  }
  return pos >= hi;
}

/** Validate preferred ⊆ acceptable for one day schedule (docs/SCHEDULER_SPEC
 *  "Availability contract"). Throws EngineError 'preferred_not_within_acceptable'
 *  with the offending window's `path` in details. */
export function validateDaySchedule(
  schedule: { preferred: readonly Window[]; acceptable: readonly Window[] },
  path: readonly (string | number)[],
): void {
  // Fast path: one same-day acceptable window and one same-day preferred
  // window — containment is a direct comparison, no minute-part machinery.
  if (schedule.acceptable.length === 1 && schedule.preferred.length === 1) {
    const acc = schedule.acceptable[0]!;
    const pref = schedule.preferred[0]!;
    if (acc.endDayOffset === 0 && pref.endDayOffset === 0) {
      if (!(acc.startMinute <= pref.startMinute && pref.endMinute <= acc.endMinute)) {
        throw new EngineError(
          'preferred_not_within_acceptable',
          `preferred window 0 is not within the acceptable windows`,
          { path: [...path, 'preferred', 0] },
        );
      }
      return;
    }
  }
  const union = mergeMinuteParts(scheduleParts(schedule.acceptable));
  for (let i = 0; i < schedule.preferred.length; i++) {
    // A window may occupy two parts (anchor + overnight spill); both must be
    // covered by the acceptable union.
    for (const part of scheduleParts([schedule.preferred[i]!])) {
      if (!partCovered(part, union)) {
        throw new EngineError(
          'preferred_not_within_acceptable',
          `preferred window ${i} is not within the acceptable windows`,
          { path: [...path, 'preferred', i] },
        );
      }
    }
  }
}

/** A profile with canonicalised zone and indexed schedules (never mutates
 *  the input profile). */
export interface NormalizedProfile {
  id: string;
  /** Canonical IANA id from tz.canonicalId. */
  zone: string;
  weekly: ReadonlyMap<number, DaySchedule>;
  overrides: ReadonlyMap<string, DateOverride>;
}

/** Canonicalise one zone via the provider; maps unknown zones to
 *  EngineError 'invalid_time_zone'. */
export function canonicalZone(
  tz: TzProvider,
  zone: string,
  path: readonly (string | number)[],
): string {
  try {
    return tz.canonicalId(zone);
  } catch (error) {
    if (error instanceof TzZoneError) {
      throw new EngineError('invalid_time_zone', error.message, { path, zone });
    }
    throw error;
  }
}

/** Normalise one profile: canonical zone + schedule validation. `path` is the
 *  prefix of the offending window's path (e.g. ['profiles', 0]). */
export function normalizeProfile(
  profile: Profile,
  tz: TzProvider,
  path: readonly (string | number)[],
): NormalizedProfile {
  const zone = canonicalZone(tz, profile.timeZone, [...path, 'timeZone']);
  const weekly = new Map<number, DaySchedule>();
  profile.weekly.forEach((day, j) => {
    validateDaySchedule(day, [...path, 'weekly', j]);
    weekly.set(day.weekday, day);
  });
  const overrides = new Map<string, DateOverride>();
  profile.overrides?.forEach((override, j) => {
    validateDaySchedule(override, [...path, 'overrides', j]);
    overrides.set(override.date, override);
  });
  return { id: profile.id, zone, weekly, overrides };
}

/** Normalise profiles in input order (never mutates the input). */
export function normalizeProfiles(
  profiles: readonly Profile[],
  tz: TzProvider,
): NormalizedProfile[] {
  return profiles.map((profile, i) => normalizeProfile(profile, tz, ['profiles', i]));
}

const pad2 = (n: number): string => String(Math.abs(n)).padStart(2, '0');

/** Format a minute-of-day offset as `+HH:MM` / `-HH:MM`. Offsets are rounded
 *  to whole minutes (sub-minute historical offsets never occur in the
 *  supported range's modern data). */
export function formatOffset(offsetMinutes: number): string {
  const total = Math.round(offsetMinutes);
  const sign = total < 0 ? '-' : '+';
  const abs = Math.abs(total);
  return `${sign}${pad2(Math.floor(abs / 60))}:${pad2(abs % 60)}`;
}

export interface CivilDate {
  year: number;
  month: number;
  day: number;
}

/** `YYYY-MM-DD` for a civil date. */
export function formatCivilDate(d: CivilDate): string {
  return `${String(d.year).padStart(4, '0')}-${pad2(d.month)}-${pad2(d.day)}`;
}

/** Add days to a civil date (pure UTC calendar arithmetic; Date.UTC normalises
 *  overflow). No host timezone is involved. */
export function addDaysCivil(d: CivilDate, delta: number): CivilDate {
  const dt = new Date(Date.UTC(d.year, d.month - 1, d.day));
  dt.setUTCDate(dt.getUTCDate() + delta);
  return { year: dt.getUTCFullYear(), month: dt.getUTCMonth() + 1, day: dt.getUTCDate() };
}

/** ISO weekday (1-7, Monday = 1) of a civil date, via UTC calendar math. */
export function isoWeekdayOfCivil(d: CivilDate): number {
  const dow = new Date(Date.UTC(d.year, d.month - 1, d.day)).getUTCDay();
  return dow === 0 ? 7 : dow;
}

/** End coordinate of a preferred window on the anchor-day axis: spill-aware. */
function preferredEndCoordinate(w: Window): number {
  if (w.endDayOffset === 1)
    return w.startMinute === 0 && w.endMinute === 0 ? 1440 : 1440 + w.endMinute;
  return w.endMinute;
}

/** Contextual distance metrics for one candidate start, per profile:
 *  minutes from the meeting start to that local day's first preferred window
 *  start (null when the start is not before it or there is none), and from
 *  that day's last preferred end to the meeting start (null when not after,
 *  or there is none). A profile with no preferred window that day yields
 *  null/null. */
export function preferredDistanceMinutes(
  normalized: NormalizedProfile,
  localYear: number,
  localMonth: number,
  localDay: number,
  localWeekday: number,
  minuteOfDay: number,
): { minutesBeforePreferred: number | null; minutesAfterPreferred: number | null } {
  const dateStr = formatCivilDate({ year: localYear, month: localMonth, day: localDay });
  const schedule = normalized.overrides.get(dateStr) ?? normalized.weekly.get(localWeekday);
  const preferred = schedule?.preferred ?? [];
  if (preferred.length === 0) return { minutesBeforePreferred: null, minutesAfterPreferred: null };
  let firstStart = Number.POSITIVE_INFINITY;
  let lastEnd = Number.NEGATIVE_INFINITY;
  for (const w of preferred) {
    if (w.startMinute < firstStart) firstStart = w.startMinute;
    const end = preferredEndCoordinate(w);
    if (end > lastEnd) lastEnd = end;
  }
  return {
    minutesBeforePreferred: minuteOfDay < firstStart ? firstStart - minuteOfDay : null,
    minutesAfterPreferred: minuteOfDay > lastEnd ? minuteOfDay - lastEnd : null,
  };
}
