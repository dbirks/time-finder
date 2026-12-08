// Spike S4 tests: spec worked example, DST gap/fold, overnight windows,
// blocking, and a fast-check property comparing find() to the naive oracle.

import { describe, expect, test } from 'vitest';
import * as fc from 'fast-check';
import { buildAvailability } from '../src/availability.ts';
import { evaluateCandidates, find } from '../src/find.ts';
import type { FindRequest } from '../src/find.ts';
import { oracleEvaluateAll } from '../src/oracle.ts';
import type { Profile, WeeklyDay, Window } from '../src/windows.ts';

const utc = (y: number, mo: number, d: number, h = 0, mi = 0, s = 0) => Date.UTC(y, mo, d, h, mi, s);

function daily(preferred: Window[], acceptable: Window[], blocked: Window[] = [], weekdays = [1, 2, 3, 4, 5]): WeeklyDay[] {
  return weekdays.map((weekday) => ({ weekday, preferred, acceptable, blocked }));
}

const w = (startMinute: number, endMinute: number, endDayOffset: 0 | 1 = 0): Window => ({ startMinute, endMinute, endDayOffset });

// 09:00-17:00 preferred, 07:00-21:00 acceptable, Mon-Fri.
const workdayProfile = (id: string, timeZone: string): Profile => ({
  id,
  timeZone,
  weekly: daily([w(540, 1020)], [w(420, 1260)]),
});

describe('spec worked example: 2026-12-07T15:00Z, 15 min, LA/NY/Kolkata', () => {
  const profiles = [workdayProfile('la', 'America/Los_Angeles'), workdayProfile('ny', 'America/New_York'), workdayProfile('ko', 'Asia/Kolkata')];
  const req: FindRequest = {
    profiles,
    searchStartMs: utc(2026, 11, 7, 0, 0),
    searchEndMs: utc(2026, 11, 8, 0, 0),
    durationMinutes: 15,
    stepMinutes: 15,
  };

  test('candidate metrics are the spec numbers', () => {
    const evaluated = evaluateCandidates(req);
    const cand = evaluated.find((c) => c.startMs === utc(2026, 11, 7, 15, 0))!;
    expect(cand).toBeDefined();
    expect(cand.preferredMinutes).toBe(15); // NY 10:00-10:15 EST in preferred
    expect(cand.stretchMinutes).toBe(30); // LA 07:00-07:15 + Kolkata 20:30-20:45
    expect(cand.maxStretchMinutes).toBe(15);
    expect(cand.restMinutes).toBe(0);
    expect(cand.blockedMinutes).toBe(0);
    expect(cand.eligible).toBe(true);

    const byId = Object.fromEntries(cand.perProfile.map((p) => [p.profileId, p]));
    expect(byId.la).toMatchObject({ preferredMinutes: 0, stretchMinutes: 15, restMinutes: 0, blockedMinutes: 0 });
    expect(byId.ny).toMatchObject({ preferredMinutes: 15, stretchMinutes: 0, restMinutes: 0, blockedMinutes: 0 });
    expect(byId.ko).toMatchObject({ preferredMinutes: 0, stretchMinutes: 15, restMinutes: 0, blockedMinutes: 0 });
  });

  test('matches the naive oracle for every candidate of the day', () => {
    const oracle = oracleEvaluateAll(req);
    const evaluated = evaluateCandidates(req);
    expect(evaluated.length).toBe(oracle.length);
    for (let i = 0; i < evaluated.length; i++) {
      expect(evaluated[i].startMs).toBe(oracle[i].startMs);
      expect(evaluated[i].eligible).toBe(oracle[i].eligible);
      expect(evaluated[i].perProfile).toEqual(oracle[i].perProfile);
    }
  });
});

describe('DST gap: 2027-03-14 Los Angeles, window 02:30-06:00', () => {
  const profile: Profile = {
    id: 'gap',
    timeZone: 'America/Los_Angeles',
    weekly: [{ weekday: 7, preferred: [w(150, 360)], acceptable: [w(150, 360)] }], // Sunday
  };
  const req: FindRequest = {
    profiles: [profile],
    searchStartMs: utc(2027, 2, 14, 0, 0),
    searchEndMs: utc(2027, 2, 15, 0, 0),
    durationMinutes: 60,
    stepMinutes: 30,
  };

  test('gap boundary resolves to first valid instant at/after it', () => {
    // 02:30 does not exist (02:00-03:00 skipped); first valid instant at/after
    // it is 03:00 PDT = 10:00Z.
    const avail = buildAvailability(profile, req.searchStartMs, req.searchEndMs);
    expect(avail.preferred).toEqual([{ startMs: utc(2027, 2, 14, 10, 0), endMs: utc(2027, 2, 14, 13, 0) }]); // 03:00-06:00 PDT
  });

  test('candidate at 10:00Z is fully preferred; 09:30Z is rest', () => {
    const evaluated = evaluateCandidates(req);
    const at10 = evaluated.find((c) => c.startMs === utc(2027, 2, 14, 10, 0))!;
    expect(at10.preferredMinutes).toBe(60);
    expect(at10.eligible).toBe(true);
    const at0900 = evaluated.find((c) => c.startMs === utc(2027, 2, 14, 9, 0))!;
    expect(at0900.restMinutes).toBe(60);
    expect(at0900.eligible).toBe(false);
  });

  test('oracle agrees', () => {
    const oracle = oracleEvaluateAll(req);
    const evaluated = evaluateCandidates(req);
    for (let i = 0; i < evaluated.length; i++) {
      expect(evaluated[i].perProfile).toEqual(oracle[i].perProfile);
    }
  });
});

describe('DST fold: 2027-11-07 Los Angeles, window 00:30-01:30', () => {
  const profile: Profile = {
    id: 'fold',
    timeZone: 'America/Los_Angeles',
    weekly: [{ weekday: 7, preferred: [w(30, 90)], acceptable: [w(30, 90)] }], // Sunday
  };
  const req: FindRequest = {
    profiles: [profile],
    searchStartMs: utc(2027, 10, 7, 0, 0), // 2027-11-07T00:00Z
    searchEndMs: utc(2027, 10, 8, 0, 0),
    durationMinutes: 15,
    stepMinutes: 15,
  };

  test('both physical occurrences are intervals; gap between them is rest', () => {
    const avail = buildAvailability(profile, req.searchStartMs, req.searchEndMs);
    expect(avail.preferred).toEqual([
      { startMs: utc(2027, 10, 7, 7, 30), endMs: utc(2027, 10, 7, 8, 30) }, // first occurrence (PDT)
      { startMs: utc(2027, 10, 7, 9, 0), endMs: utc(2027, 10, 7, 9, 30) }, // second occurrence (PST)
    ]);
  });

  test('minutes in each occurrence are preferred; in-between is rest', () => {
    const evaluated = evaluateCandidates(req);
    const at = (h: number, m: number) => evaluated.find((c) => c.startMs === utc(2027, 10, 7, h, m))!;
    expect(at(7, 45).preferredMinutes).toBe(15); // 00:45-01:00 PDT
    expect(at(8, 45).restMinutes).toBe(15); // 01:45-02:00 PDT: outside window
    expect(at(9, 15).preferredMinutes).toBe(15); // 01:15-01:30 PST
    expect(at(9, 15).eligible).toBe(true);
    expect(at(8, 45).eligible).toBe(false);
  });

  test('oracle agrees', () => {
    const oracle = oracleEvaluateAll(req);
    const evaluated = evaluateCandidates(req);
    for (let i = 0; i < evaluated.length; i++) {
      expect(evaluated[i].perProfile).toEqual(oracle[i].perProfile);
    }
  });
});

describe('overnight window 22:00 -> 02:00 (endDayOffset 1)', () => {
  const profile: Profile = {
    id: 'overnight',
    timeZone: 'America/New_York',
    weekly: [{ weekday: 1, preferred: [], acceptable: [w(1320, 120, 1)] }], // Monday night
  };
  const req: FindRequest = {
    profiles: [profile],
    searchStartMs: utc(2026, 11, 7, 0, 0), // Saturday
    searchEndMs: utc(2026, 11, 9, 0, 0), // through Tuesday
    durationMinutes: 30,
    stepMinutes: 30,
  };

  test('Tuesday early morning is stretch (spilled from Monday)', () => {
    const evaluated = evaluateCandidates(req);
    const at = (ms: number) => evaluated.find((c) => c.startMs === ms)!;
    // Tuesday 00:30 EST = 05:30Z: inside Monday's spilled window.
    expect(at(utc(2026, 11, 8, 5, 30)).stretchMinutes).toBe(30); // 2026-12-08T05:30Z
    expect(at(utc(2026, 11, 8, 5, 30)).eligible).toBe(true);
    // Tuesday 02:00 EST = 07:00Z: outside.
    expect(at(utc(2026, 11, 8, 7, 0)).restMinutes).toBe(30);
    // Monday 22:30 local = 2026-12-08T03:30Z.
    expect(at(utc(2026, 11, 8, 3, 30)).stretchMinutes).toBe(30);
  });

  test('oracle agrees', () => {
    const oracle = oracleEvaluateAll(req);
    const evaluated = evaluateCandidates(req);
    for (let i = 0; i < evaluated.length; i++) {
      expect(evaluated[i].perProfile).toEqual(oracle[i].perProfile);
    }
  });
});

describe('blocked window in the middle invalidates', () => {
  const profile = workdayProfile('blocked', 'America/Los_Angeles');
  profile.weekly = profile.weekly.map((d) => ({ ...d, blocked: [w(720, 780)] })); // 12:00-13:00
  const req: FindRequest = {
    profiles: [profile],
    searchStartMs: utc(2026, 11, 7, 0, 0),
    searchEndMs: utc(2026, 11, 8, 0, 0),
    durationMinutes: 60,
    stepMinutes: 60,
  };

  test('candidate overlapping the block is ineligible; neighbours are fine', () => {
    const evaluated = evaluateCandidates(req);
    const at = (h: number) => evaluated.find((c) => c.startMs === utc(2026, 11, 7, h, 0))!;
    // 20:00Z = 12:00 PST: fully blocked.
    expect(at(20).blockedMinutes).toBe(60);
    expect(at(20).eligible).toBe(false);
    // 19:00Z = 11:00 PST: preferred, no block.
    expect(at(19).preferredMinutes).toBe(60);
    expect(at(19).eligible).toBe(true);
    const result = find(req);
    expect(result.candidates.some((c) => c.startMs === utc(2026, 11, 7, 20, 0))).toBe(false);
    expect(result.status).toBe('ok');
  });

  test('oracle agrees', () => {
    const oracle = oracleEvaluateAll(req);
    const evaluated = evaluateCandidates(req);
    for (let i = 0; i < evaluated.length; i++) {
      expect(evaluated[i].perProfile).toEqual(oracle[i].perProfile);
    }
  });
});
describe('property: find() equals the naive oracle on random DST-adjacent inputs', () => {
  const ZONES = [
    'America/Los_Angeles',
    'America/New_York',
    'Asia/Kolkata',
    'Asia/Kathmandu',
    'Pacific/Chatham',
    'Australia/Lord_Howe',
    'America/St_Johns',
    'Pacific/Apia',
    'Australia/Sydney',
    'Europe/London',
    'America/Santiago',
    'Pacific/Auckland',
  ];
  // Anchors near real transitions for these zones (gap/fold/short-shift days).
  const ANCHORS = [
    utc(2027, 2, 14), // US spring forward
    utc(2027, 10, 7), // US fall back
    utc(2027, 3, 31), // Lord Howe / Chatham / NZ region changes
    utc(2027, 4, 4), // Sydney fall back
    utc(2027, 9, 26), // NZ spring forward
    utc(2027, 2, 28), // Santiago region
    utc(2027, 5, 2),
    utc(2027, 11, 21),
  ];

  const gridWindow = (maxEndMin: number): fc.Arbitrary<Window> =>
    fc
      .tuple(
        fc.integer({ min: 0, max: 95 }), // start: 0..1425 on 15-min grid
        fc.integer({ min: 1, max: 96 }), // span: 15..1440 on 15-min grid
      )
      .map(([s, span]) => ({ startMinute: s * 15, endMinute: Math.min(maxEndMin, (s + span) * 15), endDayOffset: 0 as const }))
      .filter((win) => win.endMinute > win.startMinute);

  const overnightWindow = (): fc.Arbitrary<Window> =>
    fc
      .tuple(fc.integer({ min: 0, max: 95 }), fc.integer({ min: 0, max: 48 }))
      .map(([s, e]) => ({ startMinute: s * 15, endMinute: e * 15, endDayOffset: 1 as const }));

  const anyWindow = (): fc.Arbitrary<Window> => fc.oneof(gridWindow(1440), overnightWindow());

  const profileArb = fc.integer({ min: 1, max: 4 }).chain((count) =>
    fc
      .tuple(
        fc.array(fc.constantFrom(...ZONES), { minLength: count, maxLength: count }),
        fc.array(fc.array(anyWindow(), { minLength: 0, maxLength: 3 }), { minLength: 7, maxLength: 7 }), // acceptable
        fc.array(fc.array(fc.integer({ min: 0, max: 4 }), { minLength: 0, maxLength: 3 }), { minLength: 7, maxLength: 7 }), // preferred shrink steps
        fc.array(fc.array(anyWindow(), { minLength: 0, maxLength: 2 }), { minLength: 7, maxLength: 7 }), // blocked
      )
      .map(([zones, acceptableSets, shrinkSets, blockedSets]) => {
        const weekly: WeeklyDay[] = [];
        for (let d = 0; d < 7; d++) {
          const weekday = d + 1;
          const acceptable = acceptableSets[d];
          // preferred must be a subset of acceptable (spec): shrink each window
          // by 0..4 grid steps from each end, clamped.
          const preferred: Window[] = acceptable.map((acc, i) => {
            if (acc.endDayOffset === 1) return acc; // overnight kept whole (still a subset)
            const steps = shrinkSets[d][i] ?? 0;
            const startMinute = Math.min(acc.startMinute + steps * 15, acc.endMinute);
            return { ...acc, startMinute };
          });
          weekly.push({ weekday, preferred, acceptable, blocked: blockedSets[d] });
        }
        return zones.map((zone, i): Profile => ({ id: `z${i}`, timeZone: zone, weekly }));
      }),
  );

  const paramsArb = fc.record({
    anchor: fc.constantFrom(...ANCHORS),
    hourOffset: fc.integer({ min: 0, max: 11 }),
    horizonHours: fc.integer({ min: 2, max: 6 }),
    step: fc.constantFrom(15, 30),
    duration: fc.constantFrom(15, 30, 60, 90, 120),
    includeRest: fc.boolean(),
  });

  test('metrics and eligibility match the oracle for every candidate', () => {
    fc.assert(
      fc.property(profileArb, paramsArb, (profiles, params) => {
        const searchStartMs = params.anchor + params.hourOffset * 3_600_000;
        const searchEndMs = searchStartMs + params.horizonHours * 3_600_000;
        const req: FindRequest = {
          profiles,
          searchStartMs,
          searchEndMs,
          durationMinutes: params.duration,
          stepMinutes: params.step,
          includeRest: params.includeRest,
          limit: 1000,
        };
        const evaluated = evaluateCandidates(req);
        const oracle = oracleEvaluateAll(req);
        expect(evaluated.length).toBe(oracle.length);
        expect(evaluated.length).toBeGreaterThan(0);
        for (let i = 0; i < evaluated.length; i++) {
          const e = evaluated[i];
          const o = oracle[i];
          expect(e.startMs).toBe(o.startMs);
          expect(e.eligible).toBe(o.eligible);
          expect(e.preferredMinutes).toBe(o.preferredMinutes);
          expect(e.stretchMinutes).toBe(o.stretchMinutes);
          expect(e.restMinutes).toBe(o.restMinutes);
          expect(e.blockedMinutes).toBe(o.blockedMinutes);
          expect(e.perProfile).toEqual(o.perProfile);
          // per-profile minutes sum to duration
          for (const m of e.perProfile) {
            expect(m.preferredMinutes + m.stretchMinutes + m.restMinutes + m.blockedMinutes).toBe(params.duration);
          }
        }
      }),
      { numRuns: 40 },
    );
  }, 120_000);

  test('ranking follows the spec comparator on a random eligible set', () => {
    fc.assert(
      fc.property(profileArb, paramsArb, (profiles, params) => {
        const searchStartMs = params.anchor;
        const req: FindRequest = {
          profiles,
          searchStartMs,
          searchEndMs: searchStartMs + params.horizonHours * 3_600_000,
          durationMinutes: params.duration,
          stepMinutes: params.step,
          limit: 1000,
        };
        const res = find(req);
        const cs = res.candidates;
        for (let i = 1; i < cs.length; i++) {
          const a = cs[i - 1];
          const b = cs[i];
          const better =
            a.preferredMinutes > b.preferredMinutes ||
            (a.preferredMinutes === b.preferredMinutes && a.maxStretchMinutes < b.maxStretchMinutes) ||
            (a.preferredMinutes === b.preferredMinutes &&
              a.maxStretchMinutes === b.maxStretchMinutes &&
              a.stretchMinutes < b.stretchMinutes) ||
            (a.preferredMinutes === b.preferredMinutes &&
              a.maxStretchMinutes === b.maxStretchMinutes &&
              a.stretchMinutes === b.stretchMinutes &&
              a.startMs <= b.startMs);
          expect(better).toBe(true);
          expect(a.eligible).toBe(true);
        }
        expect(cs.length).toBeLessThanOrEqual(25);
      }),
      { numRuns: 20 },
    );
  }, 120_000);
});
