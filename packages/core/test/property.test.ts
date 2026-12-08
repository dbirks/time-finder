/**
 * Property tests (port of spike S4 `test/find.test.ts` properties): random
 * profiles on a 15-minute grid anchored at real DST-transition dates must
 * match the naive oracle for every candidate, and the ranked output must
 * obey compareCandidates (the single source of ordering).
 */

import * as fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { type Profile, type Window, isoToMs, msToIso } from '@time-finder/contracts';
import { compareCandidates, canonicalJson, evaluateGrid, findMeetingTimes } from '../src/index';
import { createJodaProvider } from './joda-provider';
import { oracleEvaluateAll } from './oracle';

const tz = createJodaProvider();
const utc = (y: number, mo: number, d: number): number => Date.UTC(y, mo, d);
const z = (ms: number): string => msToIso(ms);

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

const gridWindow = (): fc.Arbitrary<Window> =>
  fc
    .tuple(
      fc.integer({ min: 0, max: 95 }), // start: 0..1425 on the 15-min grid
      fc.integer({ min: 1, max: 96 }), // span: 15..1440 on the 15-min grid
    )
    .map(([s, span]) => ({
      startMinute: s * 15,
      endMinute: Math.min(1440, (s + span) * 15),
      endDayOffset: 0 as const,
    }))
    .filter((win) => win.endMinute > win.startMinute);

// Schema-valid overnight window: endDayOffset 1 requires endMinute <
// startMinute (or the explicit all-day form).
const overnightWindow = (): fc.Arbitrary<Window> =>
  fc.tuple(fc.integer({ min: 1, max: 96 }), fc.integer({ min: 0, max: 95 })).map(([s, e]) => ({
    startMinute: s * 15,
    endMinute: (e % s) * 15, // 0..(s-1)*15 < startMinute
    endDayOffset: 1 as const,
  }));

const allDayWindow = (): fc.Arbitrary<Window> =>
  fc.constant({ startMinute: 0, endMinute: 0, endDayOffset: 1 as const });

const anyWindow = (): fc.Arbitrary<Window> =>
  fc.oneof(gridWindow(), overnightWindow(), allDayWindow());

const profileArb = fc.integer({ min: 1, max: 4 }).chain((count) =>
  fc
    .tuple(
      fc.array(fc.constantFrom(...ZONES), { minLength: count, maxLength: count }),
      fc.array(fc.array(anyWindow(), { minLength: 0, maxLength: 3 }), {
        minLength: 7,
        maxLength: 7,
      }), // acceptable
      fc.array(fc.array(fc.integer({ min: 0, max: 4 }), { minLength: 0, maxLength: 3 }), {
        minLength: 7,
        maxLength: 7,
      }), // preferred shrink steps
      fc.array(fc.array(anyWindow(), { minLength: 0, maxLength: 2 }), {
        minLength: 7,
        maxLength: 7,
      }), // blocked
    )
    .map(([zones, acceptableSets, shrinkSets, blockedSets]) => {
      const weekly: Profile['weekly'] = [];
      for (let d = 0; d < 7; d++) {
        const weekday = d + 1;
        const acceptable = acceptableSets[d]!;
        // preferred must be a subset of acceptable: shrink each window by
        // 0..4 grid steps from its start (overnight/all-day kept whole).
        const preferred: Window[] = acceptable.map((acc, i) => {
          if (acc.endDayOffset === 1) return acc;
          const steps = shrinkSets[d]![i] ?? 0;
          // Clamp so the shrunk window stays non-empty (schema requirement).
          const startMinute = Math.min(acc.startMinute + steps * 15, acc.endMinute - 15);
          return { ...acc, startMinute };
        });
        weekly.push({ weekday, preferred, acceptable, blocked: blockedSets[d]! });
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

describe('property: engine equals the naive oracle on random DST-adjacent inputs', () => {
  test('metrics and eligibility match the oracle for every candidate', () => {
    fc.assert(
      fc.property(profileArb, paramsArb, (profiles, params) => {
        const searchStartMs = params.anchor + params.hourOffset * 3_600_000;
        const searchEndMs = searchStartMs + params.horizonHours * 3_600_000;
        const req = {
          profiles,
          searchStart: z(searchStartMs),
          searchEnd: z(searchEndMs),
          durationMinutes: params.duration,
          stepMinutes: params.step,
          includeRest: params.includeRest,
          limit: 25,
        };
        const records = evaluateGrid(req, tz);
        const oracle = oracleEvaluateAll(
          profiles,
          searchStartMs,
          searchEndMs,
          params.duration,
          params.step,
          params.includeRest,
          tz,
        );
        expect(records.length).toBe(oracle.length);
        expect(records.length).toBeGreaterThan(0);
        for (let i = 0; i < records.length; i++) {
          const e = records[i]!;
          const o = oracle[i]!;
          expect(e.startMs).toBe(o.startMs);
          // No candidate ends after searchEnd.
          expect(e.endMs).toBeLessThanOrEqual(searchEndMs);
          expect(e.eligible).toBe(o.eligible);
          expect(e.preferredMinutes).toBe(o.preferredMinutes);
          expect(e.stretchMinutes).toBe(o.stretchMinutes);
          expect(e.restMinutes).toBe(o.restMinutes);
          expect(e.blockedMinutes).toBe(o.blockedMinutes);
          expect(e.perProfile).toEqual(o.perProfile);
          // Per-profile minutes sum to the duration.
          for (const m of e.perProfile) {
            expect(m.preferredMinutes + m.stretchMinutes + m.restMinutes + m.blockedMinutes).toBe(
              params.duration,
            );
          }
        }
      }),
      { numRuns: 40 },
    );
  }, 120_000);

  test('ranked output obeys compareCandidates and the diversification rules', () => {
    fc.assert(
      fc.property(profileArb, paramsArb, (profiles, params) => {
        const searchStartMs = params.anchor;
        const req = {
          profiles,
          searchStart: z(searchStartMs),
          searchEnd: z(searchStartMs + params.horizonHours * 3_600_000),
          durationMinutes: params.duration,
          stepMinutes: params.step,
          includeRest: params.includeRest,
          limit: 25,
        };
        const res = findMeetingTimes(req, tz);
        const cs = res.candidates;
        expect(cs.length).toBeLessThanOrEqual(25);
        for (const c of cs) {
          expect(c.eligible).toBe(true);
          // end <= searchEnd
          expect(isoToMs(c.end)).toBeLessThanOrEqual(isoToMs(req.searchEnd));
        }
        for (let i = 1; i < cs.length; i++) {
          expect(compareCandidates(cs[i - 1]!, cs[i]!, params.includeRest)).toBeLessThanOrEqual(0);
        }
        // Diversification: no two returned candidates overlap in time.
        for (let i = 1; i < cs.length; i++) {
          const prev = cs[i - 1]!;
          const curr = cs[i]!;
          const overlap =
            isoToMs(prev.start) < isoToMs(curr.end) && isoToMs(curr.start) < isoToMs(prev.end);
          expect(overlap).toBe(false);
        }
      }),
      { numRuns: 20 },
    );
  }, 120_000);

  test('output invariants: eligibility rules, impact sums and determinism', () => {
    fc.assert(
      fc.property(profileArb, paramsArb, (profiles, params) => {
        const searchStartMs = params.anchor + params.hourOffset * 3_600_000;
        const searchEndMs = searchStartMs + params.horizonHours * 3_600_000;
        const req = {
          profiles,
          searchStart: z(searchStartMs),
          searchEnd: z(searchEndMs),
          durationMinutes: params.duration,
          stepMinutes: params.step,
          includeRest: params.includeRest,
          limit: 25,
        };
        // Grid-level eligibility invariants over EVERY candidate.
        const records = evaluateGrid(req, tz);
        for (const r of records) {
          if (r.eligible) {
            // No blocked candidate is ever eligible...
            expect(r.blockedMinutes).toBe(0);
            // ...and without the rest opt-in no rest candidate is eligible.
            if (!params.includeRest) expect(r.restMinutes).toBe(0);
          }
        }
        // Candidate-level invariants over the returned results.
        const res = findMeetingTimes(req, tz);
        for (const c of res.candidates) {
          expect(c.eligible).toBe(true);
          expect(c.metrics.blockedMinutes).toBe(0);
          if (!params.includeRest) expect(c.metrics.restMinutes).toBe(0);
          // No candidate beyond search end.
          expect(isoToMs(c.end)).toBeLessThanOrEqual(searchEndMs);
          // Every candidate impact sums to the elapsed duration.
          for (const impact of c.impacts) {
            expect(
              impact.preferredMinutes +
                impact.stretchMinutes +
                impact.restMinutes +
                impact.blockedMinutes,
            ).toBe(params.duration);
          }
          // Aggregate metrics are the sums/maxima of the impacts.
          const sum = (pick: (i: (typeof c.impacts)[number]) => number): number =>
            c.impacts.reduce((total, i) => total + pick(i), 0);
          expect(c.metrics.preferredMinutes).toBe(sum((i) => i.preferredMinutes));
          expect(c.metrics.stretchMinutes).toBe(sum((i) => i.stretchMinutes));
          expect(c.metrics.restMinutes).toBe(sum((i) => i.restMinutes));
          expect(c.metrics.blockedMinutes).toBe(sum((i) => i.blockedMinutes));
          expect(c.metrics.maxStretchMinutes).toBe(
            c.impacts.reduce((max, i) => Math.max(max, i.stretchMinutes), 0),
          );
        }
        // Determinism: identical input produces byte-identical canonical JSON.
        const res2 = findMeetingTimes(req, tz);
        expect(canonicalJson(res)).toBe(canonicalJson(res2));
      }),
      { numRuns: 20 },
    );
  }, 120_000);
});
