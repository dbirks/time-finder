/**
 * Core engine tests: port of spike S4 `test/find.test.ts` (spec worked
 * example, DST gap/fold, overnight windows, blocking, oracle parity) plus
 * the production additions: impacts/offsets, ranking ties, diversification,
 * reasons, work limit, overrides, input permutation parity and errors.
 */

import { type Candidate, msToIso, type Profile, type Window } from '@time-finder/contracts';
import { describe, expect, test } from 'vitest';
import {
  ENGINE_VERSION,
  EngineError,
  RANKING_VERSION,
  type CandidateRecord,
  assertWorkLimit,
  buildAvailability,
  canonicalJson,
  compareCandidates,
  convertTime,
  countGridCandidates,
  evaluateGrid,
  evaluateMeetingTime,
  findMeetingTimes,
  versions,
} from '../src/index';
import { createJodaProvider } from './joda-provider';
import { oracleEvaluateAll } from './oracle';

const tz = createJodaProvider();
const utc = (y: number, mo: number, d: number, h = 0, mi = 0): number => Date.UTC(y, mo, d, h, mi);
const z = (ms: number): string => msToIso(ms);
const w = (startMinute: number, endMinute: number, endDayOffset: 0 | 1 = 0): Window => ({
  startMinute,
  endMinute,
  endDayOffset,
});

function daily(
  preferred: Window[],
  acceptable: Window[],
  blocked: Window[] = [],
  weekdays: number[] = [1, 2, 3, 4, 5],
): Profile['weekly'] {
  return weekdays.map((weekday) => ({ weekday, preferred, acceptable, blocked }));
}

// 09:00-17:00 preferred, 07:00-21:00 acceptable, Mon-Fri.
const workdayProfile = (id: string, timeZone: string): Profile => ({
  id,
  timeZone,
  weekly: daily([w(540, 1020)], [w(420, 1260)]),
});

function expectEngineError(fn: () => unknown): EngineError {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(EngineError);
    return error as EngineError;
  }
  throw new Error('expected EngineError, nothing thrown');
}

/** Compare engine records against the naive oracle, candidate by candidate. */
function expectOracleAgrees(
  records: CandidateRecord[],
  profiles: Profile[],
  startMs: number,
  endMs: number,
  duration: number,
  step: number,
  includeRest = false,
): void {
  const oracle = oracleEvaluateAll(profiles, startMs, endMs, duration, step, includeRest, tz);
  expect(records.length).toBe(oracle.length);
  for (let i = 0; i < records.length; i++) {
    const e = records[i]!;
    const o = oracle[i]!;
    expect(e.startMs).toBe(o.startMs);
    expect(e.endMs).toBe(o.endMs);
    expect(e.endMs).toBeLessThanOrEqual(endMs);
    expect(e.eligible).toBe(o.eligible);
    expect(e.preferredMinutes).toBe(o.preferredMinutes);
    expect(e.stretchMinutes).toBe(o.stretchMinutes);
    expect(e.restMinutes).toBe(o.restMinutes);
    expect(e.blockedMinutes).toBe(o.blockedMinutes);
    expect(e.perProfile).toEqual(o.perProfile);
    for (const m of e.perProfile) {
      expect(m.preferredMinutes + m.stretchMinutes + m.restMinutes + m.blockedMinutes).toBe(
        duration,
      );
    }
  }
}

describe('spec worked example: 2026-12-07T15:00Z, 15 min, LA/NY/Kolkata', () => {
  const profiles = [
    workdayProfile('la', 'America/Los_Angeles'),
    workdayProfile('ny', 'America/New_York'),
    workdayProfile('ko', 'Asia/Kolkata'),
  ];
  const req = {
    profiles,
    searchStart: z(utc(2026, 11, 7)),
    searchEnd: z(utc(2026, 11, 8)),
    durationMinutes: 15,
    stepMinutes: 15,
  };

  test('candidate metrics, impacts and local strings are the spec numbers', () => {
    const res = findMeetingTimes(req, tz);
    expect(res.status).toBe('ok');
    expect(res.evaluatedCount).toBe(96);
    // Only 15:00Z and 15:15Z fall inside all three acceptable windows
    // (LA 07-21 PST, NY 07-21 EST, Kolkata 07-21 IST); tied metrics ->
    // earliest start first.
    expect(res.candidates.map((c) => c.start)).toEqual([
      '2026-12-07T15:00:00Z',
      '2026-12-07T15:15:00Z',
    ]);
    const cand = res.candidates[0]!;
    expect(cand.metrics).toEqual({
      preferredMinutes: 15, // NY 10:00-10:15 EST in preferred
      stretchMinutes: 30, // LA 07:00-07:15 + Kolkata 20:30-20:45
      restMinutes: 0,
      blockedMinutes: 0,
      maxStretchMinutes: 15,
    });
    expect(cand.eligible).toBe(true);

    expect(cand.impacts[0]).toMatchObject({
      profileId: 'la',
      timeZone: 'America/Los_Angeles',
      localStart: '2026-12-07T07:00',
      localEnd: '2026-12-07T07:15',
      startOffset: '-08:00',
      endOffset: '-08:00',
      preferredMinutes: 0,
      stretchMinutes: 15,
      restMinutes: 0,
      blockedMinutes: 0,
      minutesBeforePreferred: 120, // 07:00 is 120 min before the 09:00 window
      minutesAfterPreferred: null,
    });
    expect(cand.impacts[1]).toMatchObject({
      profileId: 'ny',
      localStart: '2026-12-07T10:00',
      localEnd: '2026-12-07T10:15',
      startOffset: '-05:00',
      endOffset: '-05:00',
      preferredMinutes: 15,
      stretchMinutes: 0,
      minutesBeforePreferred: null,
      minutesAfterPreferred: null,
    });
    expect(cand.impacts[2]).toMatchObject({
      profileId: 'ko',
      timeZone: 'Asia/Kolkata',
      localStart: '2026-12-07T20:30',
      localEnd: '2026-12-07T20:45',
      startOffset: '+05:30',
      endOffset: '+05:30',
      preferredMinutes: 0,
      stretchMinutes: 15,
      minutesBeforePreferred: null,
      minutesAfterPreferred: 210, // 20:30 is 210 min after the 17:00 window end
    });

    expect(cand.bestFitIds).toEqual(['ny']);
    // LA and Kolkata tie by (blocked, rest, stretch); ids sorted for parity.
    expect(cand.mostDisruptedIds).toEqual(['ko', 'la']);
    expect(cand.explanationCodes).toContain('some_stretch');
    expect(cand.explanationCodes).toContain('tie_most_disrupted');
    expect(cand.explanationCodes).not.toContain('all_preferred');
    // No common preferred slot for these three (SCHEDULER_SPEC "Ranking").
    expect(res.warnings).toEqual(['no_preferred_overlap']);
  });

  test('evaluateMeetingTime returns the same candidate', () => {
    const res = findMeetingTimes(req, tz);
    const single = evaluateMeetingTime(
      { profiles, start: '2026-12-07T15:00:00Z', durationMinutes: 15 },
      tz,
    );
    expect(single.candidate).toEqual(res.candidates[0]);
  });

  test('matches the naive oracle for every candidate of the day', () => {
    const records = evaluateGrid(req, tz);
    expectOracleAgrees(records, profiles, utc(2026, 11, 7), utc(2026, 11, 8), 15, 15);
  });
});

describe('DST gap: 2027-03-14 Los Angeles, window 02:30-06:00', () => {
  const profile: Profile = {
    id: 'gap',
    timeZone: 'America/Los_Angeles',
    weekly: [{ weekday: 7, preferred: [w(150, 360)], acceptable: [w(150, 360)] }], // Sunday
  };
  const req = {
    profiles: [profile],
    searchStart: z(utc(2027, 2, 14)),
    searchEnd: z(utc(2027, 2, 15)),
    durationMinutes: 60,
    stepMinutes: 30,
  };

  test('gap boundary resolves to first valid instant at/after it', () => {
    // 02:30 does not exist (02:00-03:00 skipped); first valid instant at/after
    // it is 03:00 PDT = 10:00Z.
    const avail = buildAvailability(profile, utc(2027, 2, 14), utc(2027, 2, 15), tz);
    expect(avail.preferred).toEqual([[utc(2027, 2, 14, 10), utc(2027, 2, 14, 13)]]); // 03:00-06:00 PDT
  });

  test('candidate at 10:00Z is fully preferred; 09:00Z is rest', () => {
    const records = evaluateGrid(req, tz);
    const at10 = records.find((c) => c.startMs === utc(2027, 2, 14, 10))!;
    expect(at10.preferredMinutes).toBe(60);
    expect(at10.eligible).toBe(true);
    const at0900 = records.find((c) => c.startMs === utc(2027, 2, 14, 9))!;
    expect(at0900.restMinutes).toBe(60);
    expect(at0900.eligible).toBe(false);
  });

  test('oracle agrees', () => {
    expectOracleAgrees(
      evaluateGrid(req, tz),
      [profile],
      utc(2027, 2, 14),
      utc(2027, 2, 15),
      60,
      30,
    );
  });
});

describe('DST fold: 2027-11-07 Los Angeles, window 00:30-01:30', () => {
  const profile: Profile = {
    id: 'fold',
    timeZone: 'America/Los_Angeles',
    weekly: [{ weekday: 7, preferred: [w(30, 90)], acceptable: [w(30, 90)] }], // Sunday
  };
  const startMs = utc(2027, 10, 7); // 2027-11-07T00:00Z
  const req = {
    profiles: [profile],
    searchStart: z(startMs),
    searchEnd: z(startMs + 86_400_000),
    durationMinutes: 15,
    stepMinutes: 15,
  };

  test('both physical occurrences are intervals; the gap between them is rest', () => {
    const avail = buildAvailability(profile, startMs, startMs + 86_400_000, tz);
    expect(avail.preferred).toEqual([
      [utc(2027, 10, 7, 7, 30), utc(2027, 10, 7, 8, 30)], // first occurrence (PDT)
      [utc(2027, 10, 7, 9), utc(2027, 10, 7, 9, 30)], // second occurrence (PST)
    ]);
  });

  test('minutes in each occurrence are preferred; in-between is rest', () => {
    const records = evaluateGrid(req, tz);
    const at = (h: number, m: number) => records.find((c) => c.startMs === utc(2027, 10, 7, h, m))!;
    expect(at(7, 45).preferredMinutes).toBe(15); // 00:45-01:00 PDT
    expect(at(8, 45).restMinutes).toBe(15); // 01:45-02:00 PDT: outside window
    expect(at(9, 15).preferredMinutes).toBe(15); // 01:15-01:30 PST
    expect(at(9, 15).eligible).toBe(true);
    expect(at(8, 45).eligible).toBe(false);
  });

  test('oracle agrees', () => {
    expectOracleAgrees(evaluateGrid(req, tz), [profile], startMs, startMs + 86_400_000, 15, 15);
  });
});
describe('overnight window 22:00 -> 02:00 (endDayOffset 1)', () => {
  const profile: Profile = {
    id: 'overnight',
    timeZone: 'America/New_York',
    weekly: [{ weekday: 1, preferred: [], acceptable: [w(1320, 120, 1)] }], // Monday night
  };
  const startMs = utc(2026, 11, 7); // Monday 2026-12-07
  const endMs = utc(2026, 11, 9); // through Wednesday 2026-12-09
  const req = {
    profiles: [profile],
    searchStart: z(startMs),
    searchEnd: z(endMs),
    durationMinutes: 30,
    stepMinutes: 30,
  };

  test('Tuesday early morning is stretch (spilled from Monday)', () => {
    const records = evaluateGrid(req, tz);
    const at = (ms: number) => records.find((c) => c.startMs === ms)!;
    // Tuesday 00:30 EST = 05:30Z: inside Monday's spilled window.
    expect(at(utc(2026, 11, 8, 5, 30)).stretchMinutes).toBe(30);
    expect(at(utc(2026, 11, 8, 5, 30)).eligible).toBe(true);
    // Tuesday 02:00 EST = 07:00Z: outside.
    expect(at(utc(2026, 11, 8, 7)).restMinutes).toBe(30);
    // Monday 22:30 EST = 03:30Z.
    expect(at(utc(2026, 11, 8, 3, 30)).stretchMinutes).toBe(30);
  });

  test('oracle agrees', () => {
    expectOracleAgrees(evaluateGrid(req, tz), [profile], startMs, endMs, 30, 30);
  });
});

describe('blocked window in the middle invalidates', () => {
  const profile = workdayProfile('blocked', 'America/Los_Angeles');
  profile.weekly = profile.weekly.map((d) => ({ ...d, blocked: [w(720, 780)] })); // 12:00-13:00
  const startMs = utc(2026, 11, 7);
  const req = {
    profiles: [profile],
    searchStart: z(startMs),
    searchEnd: z(startMs + 86_400_000),
    durationMinutes: 60,
    stepMinutes: 60,
  };

  test('candidate overlapping the block is ineligible; neighbours are fine', () => {
    const records = evaluateGrid(req, tz);
    const at = (h: number) => records.find((c) => c.startMs === utc(2026, 11, 7, h))!;
    // 20:00Z = 12:00 PST: fully blocked.
    expect(at(20).blockedMinutes).toBe(60);
    expect(at(20).eligible).toBe(false);
    // 19:00Z = 11:00 PST: preferred, no block.
    expect(at(19).preferredMinutes).toBe(60);
    expect(at(19).eligible).toBe(true);

    const res = findMeetingTimes(req, tz);
    expect(res.status).toBe('ok');
    expect(res.candidates.some((c) => c.start === '2026-11-07T20:00:00Z')).toBe(false);
    expect(res.warnings).toEqual([]);
  });

  test('oracle agrees', () => {
    expectOracleAgrees(evaluateGrid(req, tz), [profile], startMs, startMs + 86_400_000, 60, 60);
  });
});

describe('includeRest ordering', () => {
  // Single profile in UTC (offset 0 all year): acceptable 08:00-12:00,
  // preferred 09:00-11:00, hourly candidates over one Monday.
  const profile: Profile = {
    id: 'rest',
    timeZone: 'UTC',
    weekly: [{ weekday: 1, preferred: [w(540, 660)], acceptable: [w(480, 720)] }],
  };
  const mondayMs = utc(2026, 10, 2); // Monday 2026-11-02
  const req = {
    profiles: [profile],
    searchStart: z(mondayMs),
    searchEnd: z(mondayMs + 86_400_000),
    durationMinutes: 60,
    stepMinutes: 60,
  };

  const iso = (h: number): string => `2026-11-02T${String(h).padStart(2, '0')}:00:00Z`;

  test('default mode: only rest-free candidates, ranked by the spec comparator', () => {
    const res = findMeetingTimes(req, tz);
    expect(res.status).toBe('ok');
    expect(res.candidates.map((c) => c.start)).toEqual([iso(9), iso(10), iso(8), iso(11)]);
  });

  test('includeRest: rest-free first, then fewer total rest minutes', () => {
    const res = findMeetingTimes({ ...req, includeRest: true, limit: 25 }, tz);
    expect(res.status).toBe('ok');
    expect(res.candidates.length).toBe(24);
    // Rest-free candidates first (ordinary comparator within them).
    expect(res.candidates.map((c) => c.start).slice(0, 4)).toEqual([
      iso(9),
      iso(10),
      iso(8),
      iso(11),
    ]);
    // Then the rest candidates, all tied at rest=60: earliest start first
    // (00:00Z .. 07:00Z, then 12:00Z .. 23:00Z).
    expect(res.candidates[4]!.start).toBe(iso(0));
    expect(res.candidates[11]!.start).toBe(iso(7));
    expect(res.candidates[12]!.start).toBe(iso(12));
  });

  test('oracle agrees in both modes', () => {
    expectOracleAgrees(evaluateGrid(req, tz), [profile], mondayMs, mondayMs + 86_400_000, 60, 60);
    expectOracleAgrees(
      evaluateGrid({ ...req, includeRest: true }, tz),
      [profile],
      mondayMs,
      mondayMs + 86_400_000,
      60,
      60,
      true,
    );
  });
});

describe('all-equal tie: both id lists contain all ids', () => {
  const p1 = workdayProfile('p1', 'UTC');
  const p2 = workdayProfile('p2', 'UTC');
  // Same schedules in the same zone: every candidate is a full tie.
  p1.weekly = daily([w(540, 1020)], [w(420, 1260)], [], [1, 2, 3, 4, 5, 6, 7]);
  p2.weekly = daily([w(540, 1020)], [w(420, 1260)], [], [1, 2, 3, 4, 5, 6, 7]);
  const mondayMs = utc(2026, 10, 2);
  const req = {
    profiles: [p1, p2],
    searchStart: z(mondayMs),
    searchEnd: z(mondayMs + 86_400_000),
    durationMinutes: 60,
    stepMinutes: 60,
    limit: 25,
  };

  test('fully preferred candidate reports tie codes and both full id lists', () => {
    const res = findMeetingTimes(req, tz);
    expect(res.warnings).toEqual([]);
    const cand = res.candidates.find((c) => c.start === '2026-11-02T10:00:00Z')!;
    expect(cand.metrics.preferredMinutes).toBe(120);
    expect(cand.bestFitIds).toEqual(['p1', 'p2']);
    expect(cand.mostDisruptedIds).toEqual(['p1', 'p2']);
    expect(cand.explanationCodes).toContain('all_preferred');
    expect(cand.explanationCodes).toContain('tie_best_fit');
    expect(cand.explanationCodes).toContain('tie_most_disrupted');
    // Ranking ties fall back to earliest start.
    expect(res.candidates[0]!.start).toBe('2026-11-02T09:00:00Z');
  });
});

describe('no_eligible_slots reasons', () => {
  // Acceptable and blocked are the same 08:00-12:00 PST window: every
  // candidate is either blocked or rest, none eligible.
  const profile: Profile = {
    id: 'blocked-out',
    timeZone: 'America/Los_Angeles',
    weekly: daily([], [w(480, 720)], [w(480, 720)], [1, 2, 3, 4, 5, 6, 7]),
  };
  const mondayMs = utc(2026, 10, 2);
  const req = {
    profiles: [profile],
    searchStart: z(mondayMs),
    searchEnd: z(mondayMs + 86_400_000),
    durationMinutes: 60,
    stepMinutes: 60,
  };

  test('blocked and rest counts are summarised', () => {
    const res = findMeetingTimes(req, tz);
    expect(res.status).toBe('no_eligible_slots');
    expect(res.candidates).toEqual([]);
    expect(res.evaluatedCount).toBe(24);
    // 08:00-12:00 PST = 16:00Z-20:00Z: candidates starting 16,17,18,19Z are
    // fully blocked; the other 20 candidates are rest-only.
    expect(res.reasons).toEqual([
      { code: 'blocked', count: 4 },
      { code: 'rest', count: 20 },
    ]);
  });

  test('range too short is reported when no grid candidate fits', () => {
    // Schema-valid input always fits at least one candidate, so drive the
    // internal counter directly.
    expect(countGridCandidates(30_000, 1, 5)).toBe(0); // 30 s range, 1 min duration
    expect(countGridCandidates(60 * 60_000, 1, 5)).toBe(12);
  });
});

describe('date override replaces the day; previous-day spill still applies', () => {
  // Sunday overnight 22:00-02:00 acceptable; Monday normally 09:00-17:00
  // preferred / 07:00-21:00 acceptable; override on Monday 2026-11-02 for
  // 10:00-12:00 only.
  const profile: Profile = {
    id: 'ov',
    timeZone: 'America/New_York',
    weekly: [
      { weekday: 7, preferred: [], acceptable: [w(1320, 120, 1)] }, // Sunday night
      { weekday: 1, preferred: [w(540, 1020)], acceptable: [w(420, 1260)] }, // Monday
    ],
    overrides: [{ date: '2026-11-02', preferred: [w(600, 720)], acceptable: [w(600, 720)] }],
  };
  // Monday 2026-11-02, EST (UTC-5): 00:00 local = 05:00Z.
  const startMs = utc(2026, 10, 2, 5);
  const req = {
    profiles: [profile],
    searchStart: z(startMs),
    searchEnd: z(startMs + 86_400_000),
    durationMinutes: 30,
    stepMinutes: 30,
  };

  test('spill from the previous day applies despite the override', () => {
    const records = evaluateGrid(req, tz);
    const byMs = (ms: number) => records.find((c) => c.startMs === ms)!;
    // Monday 00:30 EST = 05:30Z: Sunday's overnight spill -> stretch.
    expect(byMs(utc(2026, 10, 2, 5, 30)).stretchMinutes).toBe(30);
    expect(byMs(utc(2026, 10, 2, 5, 30)).eligible).toBe(true);
    // Monday 01:30 EST = 06:30Z: still inside the spill.
    expect(byMs(utc(2026, 10, 2, 6, 30)).stretchMinutes).toBe(30);
  });

  test('the override replaces Monday entirely outside the overridden window', () => {
    const records = evaluateGrid(req, tz);
    const byMs = (ms: number) => records.find((c) => c.startMs === ms)!;
    // 09:00 EST = 14:00Z: weekly Monday would be preferred, but the override
    // replaced it -> rest.
    expect(byMs(utc(2026, 10, 2, 14)).restMinutes).toBe(30);
    expect(byMs(utc(2026, 10, 2, 14)).eligible).toBe(false);
    // 10:00 EST = 15:00Z: the overridden preferred window.
    expect(byMs(utc(2026, 10, 2, 15)).preferredMinutes).toBe(30);
    expect(byMs(utc(2026, 10, 2, 15)).eligible).toBe(true);
    // 12:00 EST = 17:00Z: override ended at 12:00, weekly Monday is gone.
    expect(byMs(utc(2026, 10, 2, 17)).restMinutes).toBe(30);
  });

  test('oracle agrees', () => {
    expectOracleAgrees(evaluateGrid(req, tz), [profile], startMs, startMs + 86_400_000, 30, 30);
  });
});

describe('work limit', () => {
  test('countGridCandidates matches the grid maths', () => {
    // 7 days, 1-minute duration, 5-minute step: the schema-max grid.
    expect(countGridCandidates(7 * 86_400_000, 1, 5)).toBe(2016);
    expect(countGridCandidates(7 * 86_400_000, 60, 5)).toBe(2005);
    expect(countGridCandidates(30 * 60_000, 60, 15)).toBe(0); // duration does not fit
  });

  test('candidates x profiles above LIMITS.maxEvaluations throws before computing', () => {
    // 65000 / 32 = 2031.25: 2032 candidates x 32 profiles is over.
    expect(() => assertWorkLimit(2016, 32)).not.toThrow(); // 64512 <= 65000
    const error = expectEngineError(() => assertWorkLimit(2032, 32));
    expect(error.code).toBe('work_limit_exceeded');
    expect(error.details).toMatchObject({ candidateCount: 2032, profileCount: 32 });
  });

  test('the schema caps keep findMeetingTimes below the limit', () => {
    // Max schema-valid work is 32 profiles x 2016 candidates = 64512 <=
    // 65000, so the limit is a defensive guard for internal callers.
    expect(32 * countGridCandidates(7 * 86_400_000, 1, 5)).toBeLessThanOrEqual(65000);
  });
});

describe('input profile order does not change the ranking (parity)', () => {
  const la = workdayProfile('la', 'America/Los_Angeles');
  const ny = workdayProfile('ny', 'America/New_York');
  const ko = workdayProfile('ko', 'Asia/Kolkata');
  const baseReq = {
    searchStart: z(utc(2026, 11, 7)),
    searchEnd: z(utc(2026, 11, 8)),
    durationMinutes: 15,
    stepMinutes: 15,
    limit: 25,
  };

  const canonicalCandidate = (c: Candidate): string =>
    canonicalJson({
      ...c,
      impacts: [...c.impacts].sort((a, b) => a.profileId.localeCompare(b.profileId)),
    });

  test('permuted profiles give identical ranking and canonical candidates', () => {
    const forward = findMeetingTimes({ ...baseReq, profiles: [la, ny, ko] }, tz);
    const backward = findMeetingTimes({ ...baseReq, profiles: [ko, ny, la] }, tz);
    expect(backward.candidates.length).toBe(forward.candidates.length);
    expect(backward.candidates.length).toBeGreaterThan(0);
    expect(backward.warnings).toEqual(forward.warnings);
    expect(backward.evaluatedCount).toBe(forward.evaluatedCount);
    for (let i = 0; i < forward.candidates.length; i++) {
      const a = forward.candidates[i]!;
      const b = backward.candidates[i]!;
      expect(b.start).toBe(a.start);
      expect(b.metrics).toEqual(a.metrics);
      expect(b.eligible).toBe(a.eligible);
      expect(canonicalCandidate(b)).toBe(canonicalCandidate(a));
    }
  });

  test('evaluateMeetingTime is order-invariant too', () => {
    const forward = evaluateMeetingTime(
      { profiles: [la, ny, ko], start: '2026-12-07T15:00:00Z', durationMinutes: 15 },
      tz,
    );
    const backward = evaluateMeetingTime(
      { profiles: [ko, ny, la], start: '2026-12-07T15:00:00Z', durationMinutes: 15 },
      tz,
    );
    expect(canonicalCandidate(backward.candidate)).toBe(canonicalCandidate(forward.candidate));
  });
});

describe('errors', () => {
  const validRange = {
    searchStart: z(utc(2026, 11, 7)),
    searchEnd: z(utc(2026, 11, 8)),
    durationMinutes: 15,
    stepMinutes: 15,
  };

  test('zod failure -> invalid_input with issues', () => {
    const error = expectEngineError(() => findMeetingTimes({ ...validRange, profiles: [] }, tz));
    expect(error.code).toBe('invalid_input');
    expect(error.details).toMatchObject({});
    expect((error.details as { issues: unknown[] }).issues.length).toBeGreaterThan(0);
  });

  test('unknown zone -> invalid_time_zone', () => {
    const error = expectEngineError(() =>
      findMeetingTimes({ ...validRange, profiles: [workdayProfile('x', 'Mars/Phobos')] }, tz),
    );
    expect(error.code).toBe('invalid_time_zone');
  });

  test('preferred outside acceptable -> preferred_not_within_acceptable with path', () => {
    const profile: Profile = {
      id: 'bad',
      timeZone: 'UTC',
      weekly: [{ weekday: 1, preferred: [w(60, 300)], acceptable: [w(540, 1020)] }],
    };
    const error = expectEngineError(() =>
      findMeetingTimes({ ...validRange, profiles: [profile] }, tz),
    );
    expect(error.code).toBe('preferred_not_within_acceptable');
    expect((error.details as { path: unknown[] }).path).toEqual([
      'profiles',
      0,
      'weekly',
      0,
      'preferred',
      0,
    ]);
  });

  test('instant outside the provider range -> out_of_supported_range', () => {
    const narrow = {
      ...createJodaProvider(),
      supportedRange: { startMs: utc(2026, 0, 1), endMs: utc(2026, 0, 2) },
    };
    const error = expectEngineError(() =>
      findMeetingTimes({ ...validRange, profiles: [workdayProfile('x', 'UTC')] }, narrow),
    );
    expect(error.code).toBe('out_of_supported_range');
  });

  test('inputs are never mutated', () => {
    const deepFreeze = (value: unknown): unknown => {
      if (value && typeof value === 'object') {
        for (const item of Object.values(value)) deepFreeze(item);
        Object.freeze(value);
      }
      return value;
    };
    const req = deepFreeze({
      profiles: [workdayProfile('la', 'America/Los_Angeles')],
      ...validRange,
    }) as Parameters<typeof findMeetingTimes>[0];
    expect(() => findMeetingTimes(req, tz)).not.toThrow();
  });
});

describe('versions, canonicalJson, convertTime', () => {
  test('versions reports engine, schema, ranking and tzdb', () => {
    expect(versions(tz)).toEqual({
      engine: ENGINE_VERSION,
      schema: '1',
      ranking: RANKING_VERSION,
      tzdb: tz.tzdbVersion,
    });
    expect(ENGINE_VERSION).toBe('0.1.0');
    expect(RANKING_VERSION).toBe('fit-1');
  });

  test('canonicalJson sorts object keys recursively, keeps array order', () => {
    expect(canonicalJson({ b: 1, a: { d: 2, c: 3 } })).toBe('{"a":{"c":3,"d":2},"b":1}');
    expect(canonicalJson([3, 1, 2])).toBe('[3,1,2]');
    expect(canonicalJson({ arr: [{ b: 1, a: [2, 1] }] })).toBe('{"arr":[{"a":[2,1],"b":1}]}');
    expect(canonicalJson(null)).toBe('null');
    expect(canonicalJson('x')).toBe('"x"');
  });

  test('convertTime projects one instant into several zones', () => {
    const res = convertTime(
      {
        instant: '2026-12-07T15:00:00Z',
        timeZones: ['America/Los_Angeles', 'Asia/Kolkata', 'Europe/Kiev'],
      },
      tz,
    );
    expect(res.instant).toBe('2026-12-07T15:00:00Z');
    expect(res.results).toEqual([
      {
        timeZone: 'America/Los_Angeles',
        localDate: '2026-12-07',
        localTime: '07:00',
        offset: '-08:00',
        isoWeekday: 1,
      },
      {
        timeZone: 'Asia/Kolkata',
        localDate: '2026-12-07',
        localTime: '20:30',
        offset: '+05:30',
        isoWeekday: 1,
      },
      {
        // Canonicalised alias.
        timeZone: 'Europe/Kyiv',
        localDate: '2026-12-07',
        localTime: '17:00',
        offset: '+02:00',
        isoWeekday: 1,
      },
    ]);
  });
});

describe('compareCandidates is the single source of ordering', () => {
  const mk = (
    startMs: number,
    preferredMinutes: number,
    maxStretchMinutes: number,
    stretchMinutes: number,
    restMinutes: number,
  ): Candidate => ({
    start: z(startMs),
    end: z(startMs + 60 * 60_000),
    eligible: true,
    metrics: {
      preferredMinutes,
      stretchMinutes,
      restMinutes,
      blockedMinutes: 0,
      maxStretchMinutes,
    },
    impacts: [],
    bestFitIds: [],
    mostDisruptedIds: [],
    explanationCodes: [],
  });

  test('preferred desc, max stretch asc, total stretch asc, start asc', () => {
    const high = mk(3_600_000, 30, 0, 0, 0);
    const low = mk(0, 15, 0, 0, 0);
    expect(compareCandidates(high, low, false)).toBeLessThan(0);
    const lowStretch = mk(3_600_000, 15, 5, 10, 0);
    const highStretch = mk(0, 15, 10, 0, 0);
    expect(compareCandidates(lowStretch, highStretch, false)).toBeLessThan(0);
    const maxTie = mk(3_600_000, 15, 5, 10, 0);
    const stretchTie = mk(0, 15, 5, 5, 0);
    expect(compareCandidates(maxTie, stretchTie, false)).toBeGreaterThan(0);
    const early = mk(0, 15, 5, 5, 0);
    const late = mk(3_600_000, 15, 5, 5, 0);
    expect(compareCandidates(early, late, false)).toBeLessThan(0);
    expect(compareCandidates(late, early, false)).toBeGreaterThan(0);
  });

  test('includeRest: rest-free first, then fewer total rest minutes', () => {
    const restFree = mk(3_600_000, 15, 0, 0, 0);
    const withRest = mk(0, 15, 0, 0, 60);
    expect(compareCandidates(restFree, withRest, true)).toBeLessThan(0);
    // Without the opt-in mode the rest minutes are ignored by the comparator.
    expect(compareCandidates(restFree, withRest, false)).toBeGreaterThan(0);
    const lessRest = mk(3_600_000, 15, 0, 0, 10);
    const moreRest = mk(0, 15, 0, 0, 60);
    expect(compareCandidates(lessRest, moreRest, true)).toBeLessThan(0);
  });
});
