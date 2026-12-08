/**
 * Find meeting times (port of spike S4 `src/find.ts`, interval sweep).
 *
 * Candidates start on a grid anchored to searchStart; a candidate's end must
 * be <= searchEnd. Per-profile minutes come from binary search + short sweep
 * over merged UTC intervals — no per-minute loops in src.
 *
 * Eligible iff no blocked minutes and (no rest minutes unless includeRest).
 * Ranking is compareRankKeys (the single source of ordering, rank.ts).
 * Returned candidates are diversified: no two returned candidates overlap in
 * time (warning 'results_diversified' when that skipped any).
 */

import {
  type FindRequest,
  FindRequestSchema,
  type FindRequestInput,
  LIMITS,
  type FindResult,
  isoToMs,
} from '@time-finder/contracts';
import type { TzProvider } from '@time-finder/timezones';
import {
  overlapMinutes,
  type ProfileAvailability,
  availabilityFromNormalized,
} from './availability';
import { buildCandidate, type ProfileMinuteRecord } from './explain';
import { EngineError, guardTz, parseInput } from './errors';
import { compareRankKeys, type RankKey } from './rank';
import { versions } from './version';
import { normalizeProfiles, type NormalizedProfile } from './windows';

/** One grid candidate with its (unranked, undiversified) evaluation. */
export interface CandidateRecord {
  startMs: number;
  endMs: number;
  eligible: boolean;
  preferredMinutes: number;
  stretchMinutes: number;
  restMinutes: number;
  blockedMinutes: number;
  maxStretchMinutes: number;
  /** Input profile order. */
  perProfile: ProfileMinuteRecord[];
  anyBlocked: boolean;
  anyRest: boolean;
}

/** Everything the ranking/diversification stage needs. */
export interface FindContext {
  req: FindRequest;
  records: CandidateRecord[];
  profiles: NormalizedProfile[];
}

/** Number of grid candidates in a range: starts at 0, step `stepMinutes`,
 *  candidate end <= range end. 0 when the duration does not fit. */
export function countGridCandidates(
  rangeMs: number,
  durationMinutes: number,
  stepMinutes: number,
): number {
  const durationMs = durationMinutes * 60_000;
  if (rangeMs < durationMs) return 0;
  return Math.floor((rangeMs - durationMs) / (stepMinutes * 60_000)) + 1;
}

/** Throw EngineError 'work_limit_exceeded' when candidates x profiles would
 *  exceed LIMITS.maxEvaluations. Checked BEFORE any availability building. */
export function assertWorkLimit(candidateCount: number, profileCount: number): void {
  if (candidateCount * profileCount > LIMITS.maxEvaluations) {
    throw new EngineError(
      'work_limit_exceeded',
      `work limit exceeded: ${candidateCount} candidates x ${profileCount} profiles ` +
        `> ${LIMITS.maxEvaluations} evaluations`,
      { candidateCount, profileCount, maxEvaluations: LIMITS.maxEvaluations },
    );
  }
}

/** Parse + validate + evaluate the grid; used by findMeetingTimes and by the
 *  oracle property tests. */
export function evaluateGrid(input: FindRequestInput, tz: TzProvider): CandidateRecord[] {
  return guardTz(() => prepareFind(parseFind(input), tz)).records;
}

function parseFind(input: FindRequestInput): FindRequest {
  return parseInput(FindRequestSchema, input, 'findMeetingTimes');
}

/** Validate ranges/zones/schedules, enforce the work limit and evaluate the
 *  whole grid. */
function prepareFind(req: FindRequest, tz: TzProvider): FindContext {
  const supported = tz.supportedRange;
  const startMs = isoToMs(req.searchStart);
  const endMs = isoToMs(req.searchEnd);
  if (startMs < supported.startMs || endMs > supported.endMs) {
    throw new EngineError(
      'out_of_supported_range',
      'search range is outside the provider supported range',
    );
  }

  const profiles = normalizeProfiles(req.profiles, tz);

  const candidateCount = countGridCandidates(endMs - startMs, req.durationMinutes, req.stepMinutes);
  assertWorkLimit(candidateCount, profiles.length);

  const availability: ProfileAvailability[] = profiles.map((_, i) =>
    availabilityFromNormalized(profiles[i]!, startMs, endMs, tz),
  );

  const records = sweepGrid(startMs, endMs, req, availability, profiles);
  return { req, records, profiles };
}

function sweepGrid(
  startMs: number,
  endMs: number,
  req: FindRequest,
  availability: readonly ProfileAvailability[],
  profiles: readonly NormalizedProfile[],
): CandidateRecord[] {
  const durationMs = req.durationMinutes * 60_000;
  const stepMs = req.stepMinutes * 60_000;
  const out: CandidateRecord[] = [];

  for (let start = startMs; start + durationMs <= endMs; start += stepMs) {
    const end = start + durationMs;
    const perProfile: ProfileMinuteRecord[] = [];
    let preferredSum = 0;
    let stretchSum = 0;
    let restSum = 0;
    let blockedSum = 0;
    let maxStretch = 0;
    let anyBlocked = false;
    let anyRest = false;

    for (let i = 0; i < availability.length; i++) {
      const a = availability[i]!;
      const preferred = overlapMinutes(start, end, a.preferred);
      const stretch = overlapMinutes(start, end, a.stretch);
      const blocked = overlapMinutes(start, end, a.blocked);
      // Categories are disjoint and exhaustive over the covered range:
      // rest = duration - (preferred + stretch + blocked).
      const rest = req.durationMinutes - preferred - stretch - blocked;
      perProfile.push({
        profileId: profiles[i]!.id,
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

    out.push({
      startMs: start,
      endMs: end,
      eligible: !anyBlocked && !(anyRest && !req.includeRest),
      preferredMinutes: preferredSum,
      stretchMinutes: stretchSum,
      restMinutes: restSum,
      blockedMinutes: blockedSum,
      maxStretchMinutes: maxStretch,
      perProfile,
      anyBlocked,
      anyRest,
    });
  }
  return out;
}

function toRankKey(record: CandidateRecord): RankKey {
  return {
    preferredMinutes: record.preferredMinutes,
    maxStretchMinutes: record.maxStretchMinutes,
    stretchMinutes: record.stretchMinutes,
    restMinutes: record.restMinutes,
    startMs: record.startMs,
  };
}

function overlaps(a: CandidateRecord, b: CandidateRecord): boolean {
  return a.startMs < b.endMs && b.startMs < a.endMs;
}

export function findMeetingTimes(input: FindRequestInput, tz: TzProvider): FindResult {
  return guardTz(() => {
    const req = parseFind(input);
    const ctx = prepareFind(req, tz);
    const { records, profiles } = ctx;

    const evaluatedCount = records.length;
    const eligible = records.filter((r) => r.eligible);

    if (eligible.length === 0) {
      const reasons: Array<{ code: string; count: number }> = [];
      const blockedCount = records.filter((r) => r.anyBlocked).length;
      const restCount = records.filter((r) => !r.anyBlocked && r.anyRest).length;
      if (blockedCount > 0) reasons.push({ code: 'blocked', count: blockedCount });
      if (restCount > 0) reasons.push({ code: 'rest', count: restCount });
      if (evaluatedCount === 0) reasons.push({ code: 'range_too_short', count: 1 });
      return {
        status: 'no_eligible_slots',
        candidates: [],
        evaluatedCount,
        versions: versions(tz),
        warnings: [],
        ...(reasons.length > 0 ? { reasons } : {}),
      };
    }

    const ranked = [...eligible].sort((a, b) =>
      compareRankKeys(toRankKey(a), toRankKey(b), req.includeRest),
    );

    // Diversification: greedy walk in rank order, no two returned candidates
    // overlap in time; warn when anything was skipped.
    const selected: CandidateRecord[] = [];
    let skipped = 0;
    for (const record of ranked) {
      if (selected.length === req.limit) break;
      if (selected.some((taken) => overlaps(taken, record))) {
        skipped++;
        continue;
      }
      selected.push(record);
    }

    const anyAllPreferred = eligible.some(
      (r) => r.preferredMinutes === req.durationMinutes * profiles.length,
    );

    const warnings: string[] = [];
    if (skipped > 0) warnings.push('results_diversified');
    if (!anyAllPreferred) warnings.push('no_preferred_overlap');

    const candidates = selected.map((record) =>
      buildCandidate(tz, {
        startMs: record.startMs,
        endMs: record.endMs,
        eligible: record.eligible,
        durationMinutes: req.durationMinutes,
        profiles,
        perProfile: record.perProfile,
      }),
    );

    return {
      status: 'ok',
      candidates,
      evaluatedCount,
      versions: versions(tz),
      warnings,
    };
  });
}
