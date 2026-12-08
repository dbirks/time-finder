/**
 * Deliberately naive oracle for core tests (port of spike S4 `src/oracle.ts`,
 * extended with date overrides and previous-day overnight spill): every
 * minute of every candidate is converted to local fields via the TzProvider
 * and classified by wall-time membership. Never use in production paths; it
 * exists only to validate the interval-based implementation.
 *
 * Precedence per docs/SCHEDULER_SPEC.md: blocked > rest (outside acceptable
 * union) > preferred within acceptable > stretch. A minute on local day D is
 * covered by day D's schedule (override replaces the weekly schedule for D)
 * AND by the overnight spill anchored on D-1 (the spill's source is D-1, so
 * it applies even when D has an override).
 */

import type { Profile, Window } from '@time-finder/contracts';
import type { TzProvider } from '@time-finder/timezones';
import {
  addDaysCivil,
  formatCivilDate,
  isoWeekdayOfCivil,
  windowAnchorParts,
} from '../src/windows';

export interface OracleMetrics {
  preferredMinutes: number;
  stretchMinutes: number;
  restMinutes: number;
  blockedMinutes: number;
}

interface ScheduleLike {
  preferred: readonly Window[];
  acceptable: readonly Window[];
  blocked?: readonly Window[];
}

const EMPTY: ScheduleLike = { preferred: [], acceptable: [] };

/** True when minuteOfDay on the anchor day falls inside one of `windows`'
 *  anchor-day parts (spill belongs to the NEXT day; see coversSpill). */
function coversAnchorMinute(windows: readonly Window[] | undefined, minuteOfDay: number): boolean {
  if (!windows) return false;
  for (const w of windows) {
    const anchor = windowAnchorParts(w).anchor;
    if (anchor[0]! < anchor[1]! && minuteOfDay >= anchor[0]! && minuteOfDay < anchor[1]!)
      return true;
  }
  return false;
}

/** True when minuteOfDay on this day falls inside the overnight spill of
 *  windows anchored on the previous day: spill covers [0, endMinute) of this
 *  day, never the previous day's anchor body. */
function coversSpillMinute(windows: readonly Window[] | undefined, minuteOfDay: number): boolean {
  if (!windows) return false;
  for (const w of windows) {
    const spill = windowAnchorParts(w).spill;
    if (spill && minuteOfDay < spill[1]! - 1440) return true;
  }
  return false;
}

function classifyMinute(
  schedule: ScheduleLike,
  spill: ScheduleLike,
  minuteOfDay: number,
): 'preferred' | 'stretch' | 'rest' | 'blocked' {
  const blocked =
    coversAnchorMinute(schedule.blocked, minuteOfDay) ||
    coversSpillMinute(spill.blocked, minuteOfDay);
  if (blocked) return 'blocked';
  const acceptable =
    coversAnchorMinute(schedule.acceptable, minuteOfDay) ||
    coversSpillMinute(spill.acceptable, minuteOfDay);
  if (!acceptable) return 'rest';
  const preferred =
    coversAnchorMinute(schedule.preferred, minuteOfDay) ||
    coversSpillMinute(spill.preferred, minuteOfDay);
  return preferred ? 'preferred' : 'stretch';
}

/** Classify one candidate for one profile, minute by minute. */
export function oracleProfile(
  profile: Profile,
  startMs: number,
  durationMinutes: number,
  tz: TzProvider,
  cache?: Map<string, OracleMetrics>,
): OracleMetrics {
  const zone = tz.canonicalId(profile.timeZone);
  const key = `${profile.id}|${zone}|${startMs}|${durationMinutes}`;
  const cached = cache?.get(key);
  if (cached) return cached;

  const weekly = new Map<number, ScheduleLike>();
  for (const day of profile.weekly) weekly.set(day.weekday, day);
  const overrides = new Map<string, ScheduleLike>();
  for (const override of profile.overrides ?? []) overrides.set(override.date, override);

  let preferred = 0;
  let stretch = 0;
  let rest = 0;
  let blocked = 0;
  for (let m = 0; m < durationMinutes; m++) {
    const ms = startMs + m * 60_000;
    const fields = tz.localFields(zone, ms);
    const minuteOfDay = fields.hour * 60 + fields.minute;
    const date = { year: fields.year, month: fields.month, day: fields.day };
    const dateStr = formatCivilDate(date);
    const schedule = overrides.get(dateStr) ?? weekly.get(fields.isoWeekday) ?? EMPTY;
    const prevDate = addDaysCivil(date, -1);
    const prevDateStr = formatCivilDate(prevDate);
    const prevWeekday = isoWeekdayOfCivil(prevDate);
    const spill = overrides.get(prevDateStr) ?? weekly.get(prevWeekday) ?? EMPTY;
    const state = classifyMinute(schedule, spill, minuteOfDay);
    if (state === 'preferred') preferred++;
    else if (state === 'stretch') stretch++;
    else if (state === 'blocked') blocked++;
    else rest++;
  }
  const metrics = {
    preferredMinutes: preferred,
    stretchMinutes: stretch,
    restMinutes: rest,
    blockedMinutes: blocked,
  };
  cache?.set(key, metrics);
  return metrics;
}

export interface OracleCandidate {
  startMs: number;
  endMs: number;
  eligible: boolean;
  preferredMinutes: number;
  stretchMinutes: number;
  restMinutes: number;
  blockedMinutes: number;
  maxStretchMinutes: number;
  perProfile: Array<{ profileId: string } & OracleMetrics>;
}

/** Same grid and eligibility rules as find(); returns one entry per
 *  candidate. */
export function oracleEvaluateAll(
  profiles: readonly Profile[],
  searchStartMs: number,
  searchEndMs: number,
  durationMinutes: number,
  stepMinutes: number,
  includeRest: boolean,
  tz: TzProvider,
): OracleCandidate[] {
  const cache = new Map<string, OracleMetrics>();
  const out: OracleCandidate[] = [];
  const durationMs = durationMinutes * 60_000;
  const stepMs = stepMinutes * 60_000;

  for (let start = searchStartMs; start + durationMs <= searchEndMs; start += stepMs) {
    const perProfile = profiles.map((p) => ({
      profileId: p.id,
      ...oracleProfile(p, start, durationMinutes, tz, cache),
    }));
    let preferredSum = 0;
    let stretchSum = 0;
    let restSum = 0;
    let blockedSum = 0;
    let maxStretch = 0;
    let anyBlocked = false;
    let anyRest = false;
    for (const m of perProfile) {
      preferredSum += m.preferredMinutes;
      stretchSum += m.stretchMinutes;
      restSum += m.restMinutes;
      blockedSum += m.blockedMinutes;
      if (m.stretchMinutes > maxStretch) maxStretch = m.stretchMinutes;
      if (m.blockedMinutes > 0) anyBlocked = true;
      if (m.restMinutes > 0) anyRest = true;
    }
    out.push({
      startMs: start,
      endMs: start + durationMs,
      eligible: !anyBlocked && !(anyRest && !includeRest),
      preferredMinutes: preferredSum,
      stretchMinutes: stretchSum,
      restMinutes: restSum,
      blockedMinutes: blockedSum,
      maxStretchMinutes: maxStretch,
      perProfile,
    });
  }
  return out;
}
