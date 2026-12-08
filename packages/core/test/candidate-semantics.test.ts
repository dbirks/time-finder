/**
 * TEST_PLAN "P0 correctness gates" — candidate semantics: half-open interval
 * boundaries, durations crossing preference boundaries / midnight, multiple
 * daily windows, overnight Friday/Saturday + local overrides, missing
 * acceptable slots, 100% availability and same-zone different schedules.
 *
 * All expected values are hand-computed. Where the zone matters, America/New_York
 * on 2026-11-02 is EST (UTC-5; US DST ended 2026-11-01) and most cases run in
 * UTC so local == UTC.
 */

import { msToIso, type Profile, type Window } from '@time-finder/contracts';
import { describe, expect, test } from 'vitest';
import { evaluateGrid, evaluateMeetingTime, findMeetingTimes } from '../src/index';
import { createJodaProvider } from './joda-provider';

const tz = createJodaProvider();
const utc = (y: number, mo: number, d: number, h = 0, mi = 0): number => Date.UTC(y, mo, d, h, mi);
const z = (msValue: number): string => msToIso(msValue);
const w = (startMinute: number, endMinute: number, endDayOffset: 0 | 1 = 0): Window => ({
  startMinute,
  endMinute,
  endDayOffset,
});

function daily(
  preferred: Window[],
  acceptable: Window[],
  blocked: Window[] = [],
  weekdays: number[] = [1, 2, 3, 4, 5, 6, 7],
): Profile['weekly'] {
  return weekdays.map((weekday) => ({ weekday, preferred, acceptable, blocked }));
}

// Monday 2026-11-02T00:00:00Z .. 2026-11-03T00:00:00Z in UTC.
const MON_00Z = utc(2026, 10, 2);
const MON_END = MON_00Z + 86_400_000;

describe('TEST_PLAN: half-open interval boundaries', () => {
  // UTC profile: preferred 09:00-17:00, acceptable 07:00-21:00, all days.
  const profile: Profile = {
    id: 'solo',
    timeZone: 'UTC',
    weekly: daily([w(540, 1020)], [w(420, 1260)]),
  };
  const req = {
    profiles: [profile],
    searchStart: z(MON_00Z),
    searchEnd: z(MON_END),
    durationMinutes: 15,
    stepMinutes: 15,
  };
  const records = evaluateGrid(req, tz);
  const at = (h: number, mi: number) =>
    records.find((r) => r.startMs === MON_00Z + (h * 60 + mi) * 60_000)!;

  test('a meeting ending exactly at the window end is inside it (fully preferred)', () => {
    const r = at(16, 45); // 16:45-17:00, ends exactly at preferred end
    expect(r.preferredMinutes).toBe(15);
    expect(r.stretchMinutes).toBe(0);
    expect(r.restMinutes).toBe(0);
    expect(r.eligible).toBe(true);
  });

  test('starting exactly at the window end is outside it (stretch, not preferred)', () => {
    const r = at(17, 0); // 17:00-17:15 starts exactly at preferred end
    expect(r.preferredMinutes).toBe(0);
    expect(r.stretchMinutes).toBe(15); // still inside acceptable
    expect(r.eligible).toBe(true);
  });

  test('ending exactly at the acceptable end is allowed; starting there is rest', () => {
    expect(at(20, 45).stretchMinutes).toBe(15); // 20:45-21:00 inside acceptable
    expect(at(20, 45).restMinutes).toBe(0);
    const after = at(21, 0); // 21:00-21:15 starts at acceptable end
    expect(after.restMinutes).toBe(15);
    expect(after.eligible).toBe(false);
  });

  test('the hour before acceptable is rest and ineligible', () => {
    const r = at(6, 45); // 06:45-07:00
    expect(r.restMinutes).toBe(15);
    expect(r.eligible).toBe(false);
  });
});

describe('TEST_PLAN: candidate duration crossing a preference boundary', () => {
  const profile: Profile = {
    id: 'solo',
    timeZone: 'UTC',
    weekly: daily([w(540, 1020)], [w(420, 1260)]),
  };
  const req = {
    profiles: [profile],
    searchStart: z(MON_00Z),
    searchEnd: z(MON_END),
    durationMinutes: 30,
    stepMinutes: 15,
  };
  const records = evaluateGrid(req, tz);
  const at = (h: number, mi: number) =>
    records.find((r) => r.startMs === MON_00Z + (h * 60 + mi) * 60_000)!;

  test('16:45-17:15 splits into 15 preferred + 15 stretch and is eligible', () => {
    const r = at(16, 45);
    expect(r.preferredMinutes).toBe(15);
    expect(r.stretchMinutes).toBe(15);
    expect(r.maxStretchMinutes).toBe(15);
    expect(r.eligible).toBe(true);
  });

  test('06:45-07:15 contains rest -> ineligible even though part is stretch', () => {
    const r = at(6, 45);
    expect(r.restMinutes).toBe(15);
    expect(r.stretchMinutes).toBe(15);
    expect(r.eligible).toBe(false);
  });
});

describe('TEST_PLAN: candidate duration crossing local midnight', () => {
  // Overnight preferred+acceptable 22:00 -> 02:00 every day.
  const profile: Profile = {
    id: 'night',
    timeZone: 'UTC',
    weekly: daily([w(1320, 120, 1)], [w(1320, 120, 1)]),
  };
  // searchEnd extends 2h past midnight so the 23:30-00:30 candidate (which
  // finishes after local midnight) is inside [start, end).
  const base = {
    profiles: [profile],
    searchStart: z(MON_00Z),
    searchEnd: z(MON_END + 2 * 3_600_000),
    durationMinutes: 60,
    stepMinutes: 30,
  };

  test('23:30-00:30 is fully preferred and reports crosses_local_midnight', () => {
    // evaluateMeetingTime avoids grid diversification (step 30 < duration 60
    // would skip overlapping neighbours).
    const { candidate } = evaluateMeetingTime(
      { profiles: [profile], start: '2026-11-02T23:30:00Z', durationMinutes: 60 },
      tz,
    );
    expect(candidate.metrics.preferredMinutes).toBe(60);
    expect(candidate.explanationCodes).toContain('crosses_local_midnight');
    const impact = candidate.impacts[0]!;
    expect(impact.localStart).toBe('2026-11-02T23:30');
    expect(impact.localEnd).toBe('2026-11-03T00:30');
  });

  test('21:30-22:30 (30 rest + 30 preferred) is ineligible by default, rest-eligible with opt-in', () => {
    const defaultRecords = evaluateGrid(base, tz);
    const r = defaultRecords.find((rec) => rec.startMs === MON_00Z + 21.5 * 3_600_000)!;
    expect(r.restMinutes).toBe(30);
    expect(r.preferredMinutes).toBe(30);
    expect(r.eligible).toBe(false);
    const optIn = evaluateGrid({ ...base, includeRest: true }, tz);
    const r2 = optIn.find((rec) => rec.startMs === MON_00Z + 21.5 * 3_600_000)!;
    expect(r2.eligible).toBe(true);
    expect(r2.restMinutes).toBe(30);
  });
});

describe('TEST_PLAN: multiple daily windows stay separate (no bridging the gap)', () => {
  // Two windows 09:00-12:00 and 13:00-17:00 in both preferred and acceptable.
  const profile: Profile = {
    id: 'split',
    timeZone: 'UTC',
    weekly: daily([w(540, 720), w(780, 1020)], [w(540, 720), w(780, 1020)]),
  };
  const records = evaluateGrid(
    {
      profiles: [profile],
      searchStart: z(MON_00Z),
      searchEnd: z(MON_END),
      durationMinutes: 15,
      stepMinutes: 15,
    },
    tz,
  );
  const at = (h: number, mi: number) =>
    records.find((r) => r.startMs === MON_00Z + (h * 60 + mi) * 60_000)!;

  test('each window is honoured independently', () => {
    expect(at(11, 45).preferredMinutes).toBe(15); // ends at window end
    expect(at(11, 45).eligible).toBe(true);
    expect(at(13, 0).preferredMinutes).toBe(15); // starts at window end
    expect(at(13, 0).eligible).toBe(true);
  });

  test('the 12:00-13:00 gap is rest, not merged into a window', () => {
    expect(at(12, 0).restMinutes).toBe(15);
    expect(at(12, 0).eligible).toBe(false);
    expect(at(12, 45).restMinutes).toBe(15);
    expect(at(12, 45).eligible).toBe(false);
  });

  test('a 30-minute candidate spanning the gap is preferred+rest -> ineligible', () => {
    const spanning = evaluateGrid(
      {
        profiles: [profile],
        searchStart: z(MON_00Z),
        searchEnd: z(MON_END),
        durationMinutes: 30,
        stepMinutes: 15,
      },
      tz,
    ).find((r) => r.startMs === MON_00Z + 11.75 * 3_600_000)!; // 11:45-12:15
    expect(spanning.preferredMinutes).toBe(15);
    expect(spanning.restMinutes).toBe(15);
    expect(spanning.eligible).toBe(false);
  });
});

describe('TEST_PLAN: overnight Friday/Saturday windows and local overrides', () => {
  // Overnight 22:00 -> 02:00 preferred+acceptable, anchored Friday (5) and
  // Saturday (6) only. Friday's spill covers Sat 00:00-02:00; Saturday's own
  // window covers Sat 22:00-24:00 and spills into Sun 00:00-02:00.
  // 2026-11-06 is a Friday, 2026-11-07 a Saturday, 2026-11-08 a Sunday.
  const profile: Profile = {
    id: 'weekend',
    timeZone: 'UTC',
    weekly: daily([w(1320, 120, 1)], [w(1320, 120, 1)], [], [5, 6]),
  };
  const sat00 = utc(2026, 10, 7); // 2026-11-07T00:00Z
  const rec = (startMs: number, duration = 60, step = 60) =>
    evaluateGrid(
      {
        profiles: [profile],
        searchStart: z(startMs),
        searchEnd: z(startMs + 4 * 3_600_000),
        durationMinutes: duration,
        stepMinutes: step,
      },
      tz,
    );

  test('Saturday 00:00-02:00 is preferred via Friday spill; after 02:00 it is rest', () => {
    const records = rec(sat00);
    expect(records).toHaveLength(4);
    expect(records[0]!.preferredMinutes).toBe(60); // 00:00-01:00 (Friday spill)
    expect(records[0]!.eligible).toBe(true);
    expect(records[1]!.preferredMinutes).toBe(60); // 01:00-02:00 (spill)
    expect(records[2]!.restMinutes).toBe(60); // 02:00-03:00
    expect(records[2]!.eligible).toBe(false);
    expect(records[3]!.restMinutes).toBe(60); // 03:00-04:00
  });

  test('Saturday evening is covered by Saturday anchor and spills into Sunday', () => {
    const satEvening = rec(utc(2026, 10, 7, 22));
    expect(satEvening[0]!.preferredMinutes).toBe(60); // Sat 22:00-23:00
    expect(satEvening[1]!.preferredMinutes).toBe(60); // Sat 23:00-24:00
    const sunSpill = rec(utc(2026, 10, 8)); // Sunday 00:00-04:00
    expect(sunSpill[0]!.preferredMinutes).toBe(60); // Sun 00:00-01:00 (Sat spill)
    expect(sunSpill[1]!.preferredMinutes).toBe(60); // Sun 01:00-02:00
    expect(sunSpill[2]!.restMinutes).toBe(60); // Sunday itself has no window
  });

  test('Sunday evening with no weekday entry -> no_eligible_slots with rest reason', () => {
    const res = findMeetingTimes(
      {
        profiles: [profile],
        searchStart: z(utc(2026, 10, 8, 22)),
        searchEnd: z(utc(2026, 10, 9)),
        durationMinutes: 60,
        stepMinutes: 60,
      },
      tz,
    );
    expect(res.status).toBe('no_eligible_slots');
    expect(res.evaluatedCount).toBe(2);
    expect(res.reasons).toEqual([{ code: 'rest', count: 2 }]);
  });

  test('a Saturday override removes the evening window but keeps the Friday spill', () => {
    const overridden: Profile = {
      ...profile,
      overrides: [{ date: '2026-11-07', preferred: [], acceptable: [] }],
    };
    const reqBase = {
      profiles: [overridden],
      durationMinutes: 60,
      stepMinutes: 60,
    };
    // Saturday 22:00-24:00: the override replaced Saturday -> rest.
    const evening = evaluateGrid(
      { ...reqBase, searchStart: z(utc(2026, 10, 7, 22)), searchEnd: z(utc(2026, 10, 8)) },
      tz,
    );
    expect(evening[0]!.restMinutes).toBe(60);
    expect(evening[0]!.eligible).toBe(false);
    // Saturday 00:00-02:00: Friday's spill still applies despite the override.
    const early = evaluateGrid(
      { ...reqBase, searchStart: z(sat00), searchEnd: z(sat00 + 2 * 3_600_000) },
      tz,
    );
    expect(early[0]!.preferredMinutes).toBe(60);
    expect(early[0]!.eligible).toBe(true);
  });
});

describe('TEST_PLAN: missing acceptable slots', () => {
  test('a search range entirely outside acceptable -> no_eligible_slots (rest only)', () => {
    const profile: Profile = {
      id: 'dayworker',
      timeZone: 'UTC',
      weekly: daily([w(540, 1020)], [w(540, 1020)], [], [1, 2, 3, 4, 5]),
    };
    const res = findMeetingTimes(
      {
        profiles: [profile],
        // Monday evening 18:00-23:00Z: five 60-minute candidates, all rest.
        searchStart: z(utc(2026, 10, 2, 18)),
        searchEnd: z(utc(2026, 10, 2, 23)),
        durationMinutes: 60,
        stepMinutes: 60,
      },
      tz,
    );
    expect(res.status).toBe('no_eligible_slots');
    expect(res.candidates).toEqual([]);
    expect(res.evaluatedCount).toBe(5);
    expect(res.reasons).toEqual([{ code: 'rest', count: 5 }]);
  });
});

describe('TEST_PLAN: 100% availability', () => {
  // All-day preferred+acceptable in LA/NY/Kolkata: every minute of every
  // candidate is preferred for every profile.
  const allDay: Window = { startMinute: 0, endMinute: 0, endDayOffset: 1 };
  const profiles: Profile[] = [
    { id: 'la', timeZone: 'America/Los_Angeles', weekly: daily([allDay], [allDay]) },
    { id: 'ny', timeZone: 'America/New_York', weekly: daily([allDay], [allDay]) },
    { id: 'ko', timeZone: 'Asia/Kolkata', weekly: daily([allDay], [allDay]) },
  ];
  const res = findMeetingTimes(
    {
      profiles,
      searchStart: z(MON_00Z),
      searchEnd: z(MON_END),
      durationMinutes: 15,
      stepMinutes: 60,
      limit: 25,
    },
    tz,
  );

  test('every candidate is eligible and fully preferred for all profiles', () => {
    expect(res.evaluatedCount).toBe(24);
    expect(res.candidates).toHaveLength(24);
    for (const c of res.candidates) {
      expect(c.eligible).toBe(true);
      expect(c.metrics.preferredMinutes).toBe(45); // 3 profiles x 15 min
      expect(c.metrics.stretchMinutes).toBe(0);
      expect(c.metrics.restMinutes).toBe(0);
      expect(c.metrics.blockedMinutes).toBe(0);
      expect(c.bestFitIds).toEqual(['ko', 'la', 'ny']); // sorted, all tied
      expect(c.explanationCodes).toContain('all_preferred');
    }
    expect(res.warnings).not.toContain('no_preferred_overlap');
  });

  test('local times and offsets at the spec instant 2026-12-07T15:00Z', () => {
    const res2 = findMeetingTimes(
      {
        profiles,
        searchStart: z(utc(2026, 11, 7, 15)),
        searchEnd: z(utc(2026, 11, 7, 16)),
        durationMinutes: 15,
        stepMinutes: 15,
      },
      tz,
    );
    const cand = res2.candidates[0]!;
    const byId = Object.fromEntries(cand.impacts.map((i) => [i.profileId, i]));
    expect(byId['la']!.localStart).toBe('2026-12-07T07:00');
    expect(byId['la']!.startOffset).toBe('-08:00');
    expect(byId['ny']!.localStart).toBe('2026-12-07T10:00');
    expect(byId['ny']!.startOffset).toBe('-05:00');
    expect(byId['ko']!.localStart).toBe('2026-12-07T20:30');
    expect(byId['ko']!.startOffset).toBe('+05:30');
  });
});

describe('TEST_PLAN: same zone, different schedules', () => {
  // Both profiles in America/New_York (EST, UTC-5 on 2026-11-02):
  // pA preferred 09:00-17:00, acceptable 07:00-21:00.
  // pB preferred 12:00-14:00, acceptable 08:00-21:00.
  const pA: Profile = {
    id: 'pA',
    timeZone: 'America/New_York',
    weekly: daily([w(540, 1020)], [w(420, 1260)]),
  };
  const pB: Profile = {
    id: 'pB',
    timeZone: 'America/New_York',
    weekly: daily([w(720, 840)], [w(480, 1260)]),
  };
  const res = findMeetingTimes(
    {
      profiles: [pA, pB],
      searchStart: z(MON_00Z),
      searchEnd: z(MON_END),
      durationMinutes: 60,
      stepMinutes: 60,
      limit: 25,
    },
    tz,
  );
  const starts = res.candidates.map((c) => c.start);

  test('the 12:00-14:00 local overlap ranks first (both preferred)', () => {
    // 12:00 EST = 17:00Z; 13:00 EST = 18:00Z. Tie -> earliest start first.
    expect(starts.slice(0, 2)).toEqual(['2026-11-02T17:00:00Z', '2026-11-02T18:00:00Z']);
    const top = res.candidates[0]!;
    expect(top.metrics.preferredMinutes).toBe(120);
    expect(top.metrics.maxStretchMinutes).toBe(0);
    expect(top.bestFitIds).toEqual(['pA', 'pB']);
  });

  test('09:00 local (14:00Z) is pA-preferred / pB-stretch and ranks third', () => {
    const cand = res.candidates.find((c) => c.start === '2026-11-02T14:00:00Z')!;
    expect(cand.metrics.preferredMinutes).toBe(60); // pA only
    expect(cand.metrics.stretchMinutes).toBe(60); // pB only
    expect(cand.eligible).toBe(true);
    expect(starts[2]).toBe('2026-11-02T14:00:00Z');
  });

  test('07:00 local (12:00Z) is pB rest -> absent from results', () => {
    expect(starts).not.toContain('2026-11-02T12:00:00Z');
  });

  test('impacts keep the shared zone but differ per profile', () => {
    const top = res.candidates[0]!;
    expect(top.impacts.map((i) => i.profileId)).toEqual(['pA', 'pB']);
    expect(top.impacts[0]!.timeZone).toBe('America/New_York');
    expect(top.impacts[1]!.timeZone).toBe('America/New_York');
    expect(top.impacts[0]!.localStart).toBe('2026-11-02T12:00');
    expect(top.impacts[1]!.localStart).toBe('2026-11-02T12:00');
  });
});
