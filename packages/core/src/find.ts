/**
 * Find meeting times (port of spike S4 `src/find.ts`, interval sweep).
 *
 * Candidates start on a grid anchored to searchStart; a candidate's end must
 * be <= searchEnd. Per-profile minutes come from monotonic cursors over
 * merged UTC intervals stored as flat typed arrays — no per-minute loops,
 * no per-candidate object allocation, no fresh binary searches in src.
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
  type Interval,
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
  return guardTz(() => {
    const ctx = prepareFind(parseFind(input), tz);
    return materializeRecords(ctx.metrics, ctx.profiles, ctx.req.durationMinutes);
  });
}

function parseFind(input: FindRequestInput): FindRequest {
  return parseInput(FindRequestSchema, input, 'findMeetingTimes');
}

/** Merged, sorted intervals as two flat typed arrays (starts, ends). */
interface FlatIntervals {
  starts: Float64Array;
  ends: Float64Array;
}

function flatten(intervals: readonly Interval[]): FlatIntervals {
  const starts = new Float64Array(intervals.length);
  const ends = new Float64Array(intervals.length);
  for (let i = 0; i < intervals.length; i++) {
    starts[i] = intervals[i]![0];
    ends[i] = intervals[i]![1];
  }
  return { starts, ends };
}

/** Sorted union of several sorted numeric arrays (duplicates allowed). */
function mergeSortedNumbers(...arrays: readonly Float64Array[]): Float64Array {
  let size = 0;
  for (const a of arrays) size += a.length;
  const merged = new Float64Array(size);
  let k = 0;
  for (const a of arrays) {
    for (let i = 0; i < a.length; i++) merged[k++] = a[i]!;
  }
  merged.sort();
  return merged;
}

/** Per-profile flat intervals for the three queried categories. */
interface FlatProfileIntervals {
  preferred: FlatIntervals;
  stretch: FlatIntervals;
  blocked: FlatIntervals;
}

/** Whole-grid evaluation in column-oriented typed arrays: no per-candidate
 *  objects. Per-profile minutes are columns [profile * count + candidate];
 *  rest is derivable as duration - (preferred + stretch + blocked). */
interface GridMetrics {
  count: number;
  durationMinutes: number;
  starts: Float64Array;
  eligible: Uint8Array;
  anyBlocked: Uint8Array;
  anyRest: Uint8Array;
  preferredSum: Float64Array;
  stretchSum: Float64Array;
  restSum: Float64Array;
  blockedSum: Float64Array;
  maxStretch: Float64Array;
  /** [unique * count + candidate] minutes for preferred / stretch / blocked. */
  ppPreferred: Float64Array;
  ppStretch: Float64Array;
  ppBlocked: Float64Array;
  /** Input profile index -> unique availability index. */
  uniqueOf: Int32Array;
}

/** Deterministic content key for availability dedupe: canonical zone plus
 *  the full normalized schedule (weekly 1-7, then sorted overrides). Two
 *  profiles with the same key get identical availability (pure function of
 *  zone + schedules + range), so sharing one built availability is safe. */
function scheduleKey(np: NormalizedProfile): string {
  const windowsKey = (
    windows: readonly { startMinute: number; endMinute: number; endDayOffset: number }[],
  ): string => {
    let s = '';
    for (const w of windows) s += `${w.startMinute}:${w.endMinute}:${w.endDayOffset},`;
    return s;
  };
  let s = np.zone;
  for (let weekday = 1; weekday <= 7; weekday++) {
    const day = np.weekly.get(weekday);
    s += day
      ? `|${windowsKey(day.preferred)};${windowsKey(day.acceptable)};${windowsKey(day.blocked ?? [])}`
      : '|-';
  }
  const overrideDates = [...np.overrides.keys()].sort();
  for (const date of overrideDates) {
    const ov = np.overrides.get(date)!;
    s += `#${date}|${windowsKey(ov.preferred)};${windowsKey(ov.acceptable)};${windowsKey(ov.blocked ?? [])}`;
  }
  return s;
}

/** Validate ranges/zones/schedules, enforce the work limit and evaluate the
 *  whole grid. */
function prepareFind(
  req: FindRequest,
  tz: TzProvider,
): {
  req: FindRequest;
  profiles: NormalizedProfile[];
  metrics: GridMetrics;
} {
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

  // Availability is a pure function of (zone, schedules, range): profiles
  // sharing a schedule key share one build and one sweep column set.
  const uniqueOf = new Int32Array(profiles.length);
  const built = new Map<string, number>();
  const availability: ProfileAvailability[] = [];
  for (let i = 0; i < profiles.length; i++) {
    const key = scheduleKey(profiles[i]!);
    const existing = built.get(key);
    if (existing === undefined) {
      built.set(key, availability.length);
      uniqueOf[i] = availability.length;
      availability.push(availabilityFromNormalized(profiles[i]!, startMs, endMs, tz));
    } else {
      uniqueOf[i] = existing;
    }
  }

  const flat: FlatProfileIntervals[] = availability.map((a) => ({
    preferred: flatten(a.preferred),
    stretch: flatten(a.stretch),
    blocked: flatten(a.blocked),
  }));

  const metrics = sweepGrid(
    startMs,
    endMs,
    req.durationMinutes,
    req.stepMinutes,
    req.includeRest,
    flat,
    uniqueOf,
    profiles.length,
  );
  return { req, profiles, metrics };
}

function sweepGrid(
  startMs: number,
  endMs: number,
  durationMinutes: number,
  stepMinutes: number,
  includeRest: boolean,
  flat: readonly FlatProfileIntervals[],
  uniqueOf: Int32Array,
  profileCount: number,
): GridMetrics {
  const durationMs = durationMinutes * 60_000;
  const stepMs = stepMinutes * 60_000;
  const uniqueCount = flat.length;

  let count = 0;
  for (let s = startMs; s + durationMs <= endMs; s += stepMs) count++;

  const starts = new Float64Array(count);
  for (let c = 0, s = startMs; c < count; c++, s += stepMs) starts[c] = s;

  // The blocked column is only needed when some availability has blocked
  // intervals (the common case is none): skip the allocation entirely.
  const anyBlockedIntervals = flat.some((f) => f.blocked.ends.length > 0);

  const m: GridMetrics = {
    count,
    durationMinutes,
    starts,
    eligible: new Uint8Array(count),
    anyBlocked: new Uint8Array(count),
    anyRest: new Uint8Array(count),
    preferredSum: new Float64Array(count),
    stretchSum: new Float64Array(count),
    restSum: new Float64Array(count),
    blockedSum: new Float64Array(count),
    maxStretch: new Float64Array(count),
    ppPreferred: new Float64Array(uniqueCount * count),
    ppStretch: new Float64Array(uniqueCount * count),
    ppBlocked: anyBlockedIntervals ? new Float64Array(uniqueCount * count) : new Float64Array(0),
    uniqueOf,
  };

  // Unique-availability-outer sweep: per-profile interval arrays and cursors
  // stay in registers; candidate starts only increase, so each cursor
  // advances monotonically (no fresh binary searches, no per-query call
  // overhead). Profiles sharing an availability share one column set.
  //
  // Run-length: overlap(c+1) can differ from overlap(c) only when an
  // interval boundary lies in (start_c, end_c + stepMs] — a boundary
  // entering or leaving the window. With merged (disjoint, non-adjacent)
  // intervals, no boundary in that band means every straddling interval
  // keeps its full contribution while entering/leaving intervals keep
  // theirs, so the overlaps are provably constant across the run: one
  // evaluation fills the whole run.
  const { ppPreferred, ppStretch, ppBlocked } = m;
  const hasBlocked = new Uint8Array(uniqueCount);
  const bandMs = durationMs + stepMs;
  for (let u = 0; u < uniqueCount; u++) {
    const f = flat[u]!;
    const pStart = f.preferred.starts;
    const pEnd = f.preferred.ends;
    const sStart = f.stretch.starts;
    const sEnd = f.stretch.ends;
    const bStart = f.blocked.starts;
    const bEnd = f.blocked.ends;
    const nPref = pEnd.length;
    const nStr = sEnd.length;
    const nBlk = bEnd.length;
    hasBlocked[u] = nBlk > 0 ? 1 : 0;

    // Sorted union of every interval boundary for this availability.
    const bounds = mergeSortedNumbers(pStart, pEnd, sStart, sEnd, bStart, bEnd);
    const nBounds = bounds.length;
    let pb = 0; // first boundary > the current run's previous candidate start

    const base = u * count;
    let ciPref = 0;
    let ciStr = 0;
    let ciBlk = 0;
    let c = 0;
    while (c < count) {
      const start = starts[c]!;
      const end = start + durationMs;

      while (ciPref < nPref && pEnd[ciPref]! <= start) ciPref++;
      let tPref = 0;
      for (let j = ciPref; j < nPref; j++) {
        const s = pStart[j]!;
        if (s >= end) break;
        const e = pEnd[j]!;
        tPref += (e < end ? e : end) - (s > start ? s : start);
      }

      while (ciStr < nStr && sEnd[ciStr]! <= start) ciStr++;
      let tStr = 0;
      for (let j = ciStr; j < nStr; j++) {
        const s = sStart[j]!;
        if (s >= end) break;
        const e = sEnd[j]!;
        tStr += (e < end ? e : end) - (s > start ? s : start);
      }

      let tBlk = 0;
      if (nBlk > 0) {
        while (ciBlk < nBlk && bEnd[ciBlk]! <= start) ciBlk++;
        for (let j = ciBlk; j < nBlk; j++) {
          const s = bStart[j]!;
          if (s >= end) break;
          const e = bEnd[j]!;
          tBlk += (e < end ? e : end) - (s > start ? s : start);
        }
      }

      const vPref = tPref / 60_000;
      const vStr = tStr / 60_000;
      const vBlk = tBlk / 60_000;

      // Run end: first candidate c' > c whose predecessor band can change
      // the overlaps (a boundary in (start_{c'-1}, start_{c'-1} + bandMs]).
      let runEnd = c + 1;
      while (runEnd < count) {
        const sPrev = starts[runEnd - 1]!;
        while (pb < nBounds && bounds[pb]! <= sPrev) pb++;
        if (pb < nBounds && bounds[pb]! <= sPrev + bandMs) break;
        runEnd++;
      }
      for (let k = c; k < runEnd; k++) {
        ppPreferred[base + k] = vPref;
        ppStretch[base + k] = vStr;
        if (nBlk > 0) ppBlocked[base + k] = vBlk;
      }
      c = runEnd;
    }
  }

  // Candidate-major reduction in input profile order: totals, max stretch,
  // flags and eligibility in one sequential pass over the columns.
  const { eligible, anyBlocked, anyRest } = m;
  const { preferredSum, stretchSum, restSum, blockedSum, maxStretch } = m;
  const bases = new Int32Array(profileCount);
  for (let i = 0; i < profileCount; i++) bases[i] = uniqueOf[i]! * count;
  for (let c = 0; c < count; c++) {
    let pSum = 0;
    let sSum = 0;
    let rSum = 0;
    let bSum = 0;
    let mx = 0;
    let ab = false;
    let ar = false;
    for (let i = 0; i < profileCount; i++) {
      const base = bases[i]!;
      const preferred = ppPreferred[base + c]!;
      const stretch = ppStretch[base + c]!;
      const blocked = hasBlocked[uniqueOf[i]!] === 1 ? ppBlocked[base + c]! : 0;
      // Categories are disjoint and exhaustive over the covered range:
      // rest = duration - (preferred + stretch + blocked).
      const rest = durationMinutes - preferred - stretch - blocked;
      pSum += preferred;
      sSum += stretch;
      rSum += rest;
      bSum += blocked;
      if (stretch > mx) mx = stretch;
      if (blocked > 0) ab = true;
      if (rest > 0) ar = true;
    }
    preferredSum[c] = pSum;
    stretchSum[c] = sSum;
    restSum[c] = rSum;
    blockedSum[c] = bSum;
    maxStretch[c] = mx;
    anyBlocked[c] = ab ? 1 : 0;
    anyRest[c] = ar ? 1 : 0;
    eligible[c] = !ab && !(ar && !includeRest) ? 1 : 0;
  }
  return m;
}

/** Per-profile minute records for one candidate index (input profile order). */
function perProfileFor(
  m: GridMetrics,
  c: number,
  profiles: readonly NormalizedProfile[],
): ProfileMinuteRecord[] {
  const out: ProfileMinuteRecord[] = new Array(profiles.length);
  const hasBlockedColumn = m.ppBlocked.length > 0;
  for (let i = 0; i < profiles.length; i++) {
    const base = m.uniqueOf[i]! * m.count;
    const preferred = m.ppPreferred[base + c]!;
    const stretch = m.ppStretch[base + c]!;
    const blocked = hasBlockedColumn ? m.ppBlocked[base + c]! : 0;
    out[i] = {
      profileId: profiles[i]!.id,
      preferredMinutes: preferred,
      stretchMinutes: stretch,
      restMinutes: m.durationMinutes - preferred - stretch - blocked,
      blockedMinutes: blocked,
    };
  }
  return out;
}

/** Full CandidateRecord[] from grid metrics (test/oracle path; the find path
 *  materializes only the returned candidates). */
function materializeRecords(
  m: GridMetrics,
  profiles: readonly NormalizedProfile[],
  durationMinutes: number,
): CandidateRecord[] {
  const out: CandidateRecord[] = new Array(m.count);
  for (let c = 0; c < m.count; c++) {
    out[c] = {
      startMs: m.starts[c]!,
      endMs: m.starts[c]! + durationMinutes * 60_000,
      eligible: m.eligible[c] === 1,
      preferredMinutes: m.preferredSum[c]!,
      stretchMinutes: m.stretchSum[c]!,
      restMinutes: m.restSum[c]!,
      blockedMinutes: m.blockedSum[c]!,
      maxStretchMinutes: m.maxStretch[c]!,
      perProfile: perProfileFor(m, c, profiles),
      anyBlocked: m.anyBlocked[c] === 1,
      anyRest: m.anyRest[c] === 1,
    };
  }
  return out;
}

export function findMeetingTimes(input: FindRequestInput, tz: TzProvider): FindResult {
  return guardTz(() => {
    const req = parseFind(input);
    const ctx = prepareFind(req, tz);
    const { metrics, profiles } = ctx;

    const evaluatedCount = metrics.count;
    const eligibleIdx: number[] = [];
    for (let c = 0; c < evaluatedCount; c++) {
      if (metrics.eligible[c] === 1) eligibleIdx.push(c);
    }

    if (eligibleIdx.length === 0) {
      const reasons: Array<{ code: string; count: number }> = [];
      let blockedCount = 0;
      let restCount = 0;
      for (let c = 0; c < evaluatedCount; c++) {
        if (metrics.anyBlocked[c] === 1) blockedCount++;
        else if (metrics.anyRest[c] === 1) restCount++;
      }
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

    // Rank keys built once per eligible candidate (not per comparison).
    const keys = new Array<RankKey | null>(evaluatedCount).fill(null);
    for (const c of eligibleIdx) {
      keys[c] = {
        preferredMinutes: metrics.preferredSum[c]!,
        maxStretchMinutes: metrics.maxStretch[c]!,
        stretchMinutes: metrics.stretchSum[c]!,
        restMinutes: metrics.restSum[c]!,
        startMs: metrics.starts[c]!,
      };
    }
    eligibleIdx.sort((a, b) => compareRankKeys(keys[a]!, keys[b]!, req.includeRest));

    const durationMs = req.durationMinutes * 60_000;
    // Diversification: greedy walk in rank order, no two returned candidates
    // overlap in time; warn when anything was skipped.
    const selected: number[] = [];
    let skipped = 0;
    for (const c of eligibleIdx) {
      if (selected.length === req.limit) break;
      const start = metrics.starts[c]!;
      const end = start + durationMs;
      let overlapsSelected = false;
      for (const taken of selected) {
        const takenStart = metrics.starts[taken]!;
        if (takenStart < end && start < takenStart + durationMs) {
          overlapsSelected = true;
          break;
        }
      }
      if (overlapsSelected) {
        skipped++;
        continue;
      }
      selected.push(c);
    }

    const allPreferredMinutes = req.durationMinutes * profiles.length;
    let anyAllPreferred = false;
    for (const c of eligibleIdx) {
      if (metrics.preferredSum[c] === allPreferredMinutes) {
        anyAllPreferred = true;
        break;
      }
    }

    const warnings: string[] = [];
    if (skipped > 0) warnings.push('results_diversified');
    if (!anyAllPreferred) warnings.push('no_preferred_overlap');

    const candidates = selected.map((c) =>
      buildCandidate(tz, {
        startMs: metrics.starts[c]!,
        endMs: metrics.starts[c]! + durationMs,
        eligible: true,
        durationMinutes: req.durationMinutes,
        profiles,
        perProfile: perProfileFor(metrics, c, profiles),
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
