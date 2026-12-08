// Deliberately naive oracle for spike S4 tests: every minute of every candidate
// is converted to local fields with js-joda and classified by wall-time
// membership. Never use this in production paths; it exists only to validate
// the interval-based implementation.

import { Instant, ZonedDateTime, ZoneId } from '@js-joda/core';
import '@js-joda/timezone';
import type { EvaluatedCandidate, FindRequest } from './find.ts';
import type { Profile } from './windows.ts';
import { windowCovers } from './windows.ts';

export interface OracleMetrics {
  preferredMinutes: number;
  stretchMinutes: number;
  restMinutes: number;
  blockedMinutes: number;
}

interface DayFields {
  weekday: number; // ISO 1-7
  minuteOfDay: number;
}

function dayFields(zone: ZoneId, ms: number): DayFields {
  const zdt = ZonedDateTime.ofInstant(Instant.ofEpochMilli(ms), zone);
  return {
    weekday: zdt.dayOfWeek().value(),
    minuteOfDay: zdt.hour() * 60 + zdt.minute(),
  };
}

function classifyMinute(profile: Profile, zone: ZoneId, fields: DayFields): 'preferred' | 'stretch' | 'rest' | 'blocked' {
  // Precedence per SCHEDULER_SPEC: blocked > rest outside acceptable union >
  // preferred within acceptable > stretch.
  let inAcceptable = false;
  let inPreferred = false;
  let isBlocked = false;
  for (const day of profile.weekly) {
    for (const w of day.preferred) {
      if (windowCovers(day.weekday, fields.weekday, fields.minuteOfDay, w)) inPreferred = true;
    }
    for (const w of day.acceptable) {
      if (windowCovers(day.weekday, fields.weekday, fields.minuteOfDay, w)) inAcceptable = true;
    }
    for (const w of day.blocked ?? []) {
      if (windowCovers(day.weekday, fields.weekday, fields.minuteOfDay, w)) isBlocked = true;
    }
  }
  if (isBlocked) return 'blocked';
  if (!inAcceptable) return 'rest';
  return inPreferred ? 'preferred' : 'stretch';
}

/** Classify one candidate for one profile, minute by minute. */
export function oracleProfile(profile: Profile, startMs: number, durationMinutes: number, cache?: Map<string, OracleMetrics>): OracleMetrics {
  const zone = ZoneId.of(profile.timeZone);
  const key = `${profile.id}|${profile.timeZone}|${startMs}|${durationMinutes}`;
  const cached = cache?.get(key);
  if (cached) return cached;

  let preferred = 0;
  let stretch = 0;
  let rest = 0;
  let blocked = 0;
  for (let m = 0; m < durationMinutes; m++) {
    const state = classifyMinute(profile, zone, dayFields(zone, startMs + m * 60_000));
    if (state === 'preferred') preferred++;
    else if (state === 'stretch') stretch++;
    else if (state === 'blocked') blocked++;
    else rest++;
  }
  const metrics = { preferredMinutes: preferred, stretchMinutes: stretch, restMinutes: rest, blockedMinutes: blocked };
  cache?.set(key, metrics);
  return metrics;
}

/** Same grid and eligibility rules as find(); returns one entry per candidate. */
export function oracleEvaluateAll(req: FindRequest): EvaluatedCandidate[] {
  const { profiles, searchStartMs, searchEndMs, durationMinutes, stepMinutes } = req;
  const cache = new Map<string, OracleMetrics>();
  const out: EvaluatedCandidate[] = [];

  for (let start = searchStartMs; start + durationMinutes * 60_000 <= searchEndMs; start += stepMinutes * 60_000) {
    const perProfile: OracleMetrics[] = profiles.map((p) => oracleProfile(p, start, durationMinutes, cache));
    let preferredSum = 0;
    let stretchSum = 0;
    let restSum = 0;
    let blockedSum = 0;
    let maxStretch = 0;
    let anyBlocked = false;
    let anyRest = false;
    perProfile.forEach((m, i) => {
      preferredSum += m.preferredMinutes;
      stretchSum += m.stretchMinutes;
      restSum += m.restMinutes;
      blockedSum += m.blockedMinutes;
      if (m.stretchMinutes > maxStretch) maxStretch = m.stretchMinutes;
      if (m.blockedMinutes > 0) anyBlocked = true;
      if (m.restMinutes > 0) anyRest = true;
    });
    out.push({
      startMs: start,
      endMs: start + durationMinutes * 60_000,
      eligible: !anyBlocked && !(anyRest && !req.includeRest),
      preferredMinutes: preferredSum,
      stretchMinutes: stretchSum,
      restMinutes: restSum,
      blockedMinutes: blockedSum,
      maxStretchMinutes: maxStretch,
      perProfile: perProfile.map((m, i) => ({ profileId: profiles[i].id, ...m })),
    });
  }
  return out;
}