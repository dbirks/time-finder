// Interval-overlap scheduler for spike S4 (docs/TECHNICAL_SPEC.md "Performance").
// Candidates start on a grid anchored to searchStartMs; per-profile minutes are
// computed by binary-search + sweep over merged UTC intervals. No per-minute loops.

import { buildAvailability } from './availability.ts';
import type { Interval, ProfileAvailability } from './availability.ts';
import type { Profile } from './windows.ts';

export interface FindRequest {
  profiles: Profile[];
  searchStartMs: number;
  searchEndMs: number;
  durationMinutes: number;
  stepMinutes: number;
  includeRest?: boolean;
  limit?: number;
}

export interface ProfileMetrics {
  profileId: string;
  preferredMinutes: number;
  stretchMinutes: number;
  restMinutes: number;
  blockedMinutes: number;
}

export interface EvaluatedCandidate {
  startMs: number;
  endMs: number;
  eligible: boolean;
  preferredMinutes: number;
  stretchMinutes: number;
  restMinutes: number;
  blockedMinutes: number;
  maxStretchMinutes: number;
  perProfile: ProfileMetrics[];
}

export interface FindResult {
  status: 'ok' | 'no_eligible_slots';
  candidates: EvaluatedCandidate[];
  evaluatedCount: number;
}

/** Overlap minutes of [startMs, endMs) with merged, sorted intervals.
 *  Binary search to the first interval that can intersect, then a short sweep. */
export function overlapMinutes(startMs: number, endMs: number, intervals: Interval[]): number {
  let lo = 0;
  let hi = intervals.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (intervals[mid].endMs <= startMs) lo = mid + 1;
    else hi = mid;
  }
  let totalMs = 0;
  for (let i = lo; i < intervals.length; i++) {
    const iv = intervals[i];
    if (iv.startMs >= endMs) break;
    totalMs += Math.min(iv.endMs, endMs) - Math.max(iv.startMs, startMs);
  }
  return totalMs / 60_000;
}

/** Evaluate every grid candidate (used by find() and by the property tests
 *  against the naive oracle). Does not rank or slice. */
export function evaluateCandidates(req: FindRequest): EvaluatedCandidate[] {
  const { profiles, searchStartMs, searchEndMs, durationMinutes, stepMinutes } = req;
  if (profiles.length === 0) throw new Error('empty participants');
  if (durationMinutes <= 0) throw new Error('duration must be positive');
  if (stepMinutes <= 0) throw new Error('step must be positive');
  if (searchEndMs <= searchStartMs) throw new Error('searchEnd must be after searchStart');

  const avail: ProfileAvailability[] = profiles.map((p) => buildAvailability(p, searchStartMs, searchEndMs));

  const durationMs = durationMinutes * 60_000;
  const stepMs = stepMinutes * 60_000;
  const out: EvaluatedCandidate[] = [];

  for (let start = searchStartMs; start + durationMs <= searchEndMs; start += stepMs) {
    const end = start + durationMs;
    const perProfile: ProfileMetrics[] = [];
    let preferredSum = 0;
    let stretchSum = 0;
    let restSum = 0;
    let blockedSum = 0;
    let maxStretch = 0;
    let anyBlocked = false;
    let anyRest = false;

    for (let i = 0; i < avail.length; i++) {
      const a = avail[i];
      const preferred = overlapMinutes(start, end, a.preferred);
      const stretch = overlapMinutes(start, end, a.stretch);
      const blocked = overlapMinutes(start, end, a.blocked);
      // Categories are disjoint and exhaustive over the covered range:
      // rest = duration - (preferred + stretch + blocked).
      const rest = durationMinutes - preferred - stretch - blocked;
      perProfile.push({
        profileId: a.id,
        preferredMinutes: preferred,
        stretchMinutes: stretch,
        restMinutes: rest,
        blockedMinutes: blocked,
      });
      preferredSum += preferred;
      stretchSum += stretch;
      restSum += rest;
      blockedSum += blocked;
      if (stretch > maxStretch) maxStretch = stretch;
      if (blocked > 0) anyBlocked = true;
      if (rest > 0) anyRest = true;
    }

    const eligible = !anyBlocked && !(anyRest && !req.includeRest);
    out.push({
      startMs: start,
      endMs: end,
      eligible,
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

/** Rank per SCHEDULER_SPEC "Ranking" and slice to `limit`.
 *  Default: descending sum of preferred minutes, then ascending maximum
 *  stretch minutes per profile, then ascending total stretch, then earliest
 *  UTC start. With includeRest opt-in: rest-free windows first, then fewer
 *  total rest minutes, then the ordinary comparator. */
export function find(req: FindRequest): FindResult {
  const evaluated = evaluateCandidates(req);
  const limit = req.limit ?? 25;

  const eligible = evaluated.filter((c) => c.eligible);

  if (req.includeRest) {
    eligible.sort((a, b) => {
      const aFree = a.restMinutes === 0 ? 0 : 1;
      const bFree = b.restMinutes === 0 ? 0 : 1;
      if (aFree !== bFree) return aFree - bFree;
      if (a.restMinutes !== b.restMinutes) return a.restMinutes - b.restMinutes;
      return ordinaryComparator(a, b);
    });
  } else {
    eligible.sort(ordinaryComparator);
  }

  const candidates = eligible.slice(0, limit);
  return {
    status: candidates.length > 0 ? 'ok' : 'no_eligible_slots',
    candidates,
    evaluatedCount: evaluated.length,
  };
}

function ordinaryComparator(a: EvaluatedCandidate, b: EvaluatedCandidate): number {
  if (a.preferredMinutes !== b.preferredMinutes) return b.preferredMinutes - a.preferredMinutes;
  if (a.maxStretchMinutes !== b.maxStretchMinutes) return a.maxStretchMinutes - b.maxStretchMinutes;
  if (a.stretchMinutes !== b.stretchMinutes) return a.stretchMinutes - b.stretchMinutes;
  return a.startMs - b.startMs;
}