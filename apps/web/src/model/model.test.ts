import { describe, expect, it } from 'vitest';
import { isoToMs } from '@time-finder/contracts';
import { buildIcs, buildTextSummary } from '@time-finder/core';
import {
  barRows,
  buildFind,
  formatTime,
  headline,
  icsInput,
  mapAdded,
  isHalfSlot,
  mapSlices,
  offsetLabel,
  profilesFor,
  refDay,
  scoreDay,
  shortHour,
  shortOffset,
  shortTime,
  summaryInput,
  WHOLE_SLICE_COUNT,
} from './index';
import type { ModelInput } from './types';
import { provider, zoneNames } from '../services';

/**
 * Worked example (handoff "Scoring shown in the UI" / SCHEDULER_SPEC):
 * Mon 7 Dec 2026, EST reference, PST/EST/IST.
 */
const EXAMPLE: ModelInput = {
  zones: [
    { id: 'est', timeZone: 'America/New_York', via: 'device' },
    { id: 'ist', timeZone: 'Asia/Kolkata', via: 'search' },
    { id: 'pst', timeZone: 'America/Los_Angeles', via: 'search' },
  ],
  date: '2026-12-07',
  durationMinutes: 15,
};
const EXAMPLE_30: ModelInput = { ...EXAMPLE, durationMinutes: 30 };

describe('format helpers', () => {
  it('formatTime is 12-hour without a leading zero', () => {
    expect(formatTime({ hour: 0, minute: 0 })).toBe('12:00 AM');
    expect(formatTime({ hour: 10, minute: 0 })).toBe('10:00 AM');
    expect(formatTime({ hour: 12, minute: 30 })).toBe('12:30 PM');
    expect(formatTime({ hour: 22, minute: 5 })).toBe('10:05 PM');
  });

  it('shortHour renders map-badge hours', () => {
    expect(shortHour(10)).toBe('10a');
    expect(shortHour(0)).toBe('12a');
    expect(shortHour(12)).toBe('12p');
    expect(shortHour(13)).toBe('1p');
    expect(shortHour(20)).toBe('8p');
  });

  it('shortTime keeps minutes for half-hour and quarter-hour zones', () => {
    expect(shortTime(10, 0)).toBe('10a');
    expect(shortTime(22, 0)).toBe('10p');
    expect(shortTime(20, 30)).toBe('8:30p');
    expect(shortTime(8, 45)).toBe('8:45a');
    expect(shortTime(0, 30)).toBe('12:30a');
    expect(shortTime(12, 15)).toBe('12:15p');
    expect(shortTime(23, 5)).toBe('11:05p');
  });

  it('offsetLabel uses a real minus sign', () => {
    expect(offsetLabel(-300)).toBe('UTC\u22125');
    expect(offsetLabel(330)).toBe('UTC+5:30');
    expect(offsetLabel(345)).toBe('UTC+5:45');
    expect(offsetLabel(-570)).toBe('UTC\u22129:30');
    expect(offsetLabel(0)).toBe('UTC+0');
  });

  it('shortOffset is the ADR-0007 fallback code: no UTC prefix, real minus', () => {
    expect(shortOffset(420)).toBe('+7');
    expect(shortOffset(-180)).toBe('\u22123');
    expect(shortOffset(345)).toBe('+5:45');
    expect(shortOffset(-570)).toBe('\u22129:30');
    expect(shortOffset(0)).toBe('+0');
  });
});

describe('refDay', () => {
  it('covers the reference civil day in 96 slots', () => {
    const day = refDay(EXAMPLE, provider);
    expect(day.startMs).toBe(isoToMs('2026-12-07T05:00:00Z')); // EST midnight
    expect(day.endMs).toBe(isoToMs('2026-12-08T05:00:00Z'));
    expect(day.slots).toBe(96);
    expect(day.dstNote).toBeUndefined();
  });

  it('flags a spring-forward day (2027-03-14, Los Angeles reference)', () => {
    const dstState: ModelInput = {
      zones: [{ id: 'la', timeZone: 'America/Los_Angeles', via: 'device' }],
      date: '2027-03-14',
      durationMinutes: 30,
    };
    const day = refDay(dstState, provider);
    expect(day.slots).toBe(92); // 23-hour day
    expect(day.dstNote).toBeTruthy();
    expect(() => scoreDay(dstState, provider, zoneNames)).not.toThrow();
    expect(barRows(dstState, provider, zoneNames, null)[0]!.localHours).toHaveLength(97);
  });
});

describe('buildFind', () => {
  it('builds the reference-day request with the default schedule', () => {
    const req = buildFind(EXAMPLE, provider);
    expect(req.profiles).toHaveLength(3);
    expect(req.stepMinutes).toBe(15);
    expect(req.includeRest).toBe(false);
    expect(req.limit).toBe(25);
    expect(req.durationMinutes).toBe(15);
    expect(req.searchStart).toBe('2026-12-07T05:00:00Z');
    expect(req.searchEnd).toBe('2026-12-08T05:00:00Z');
    const profiles = profilesFor(EXAMPLE.zones);
    expect(profiles[0]!.weekly).toHaveLength(7);
    expect(profiles[0]!.weekly[0]!.preferred).toEqual([
      { startMinute: 540, endMinute: 1020, endDayOffset: 0 },
    ]);
    expect(profiles[0]!.weekly[0]!.acceptable).toEqual([
      { startMinute: 420, endMinute: 1260, endDayOffset: 0 },
    ]);
  });
});

describe('scoreDay — worked example, 15 min', () => {
  const score = scoreDay(EXAMPLE, provider, zoneNames);

  it('ranks 10:00/10:15 AM Best and 8:30/8:45 PM OK', () => {
    expect(score.best.map((b) => [b.title, b.kind])).toEqual([
      ['10:00 AM EST', 'best'],
      ['10:15 AM EST', 'best'],
      ['8:30 PM EST', 'ok'],
      ['8:45 PM EST', 'ok'],
    ]);
    expect(score.best[0]!.detail).toBe('Everyone awake · 1 of 3 at work');
    expect(score.best[2]!.detail).toBe('Everyone awake · nobody at work');
  });

  it('everyone row: 96 slots, best at 10:00/10:15, ok at 8:30/8:45 PM', () => {
    expect(score.everyone).toHaveLength(96);
    expect(score.everyone[40]).toBe('best'); // 10:00 AM
    expect(score.everyone[41]).toBe('best'); // 10:15 AM
    expect(score.everyone[82]).toBe('ok'); // 8:30 PM
    expect(score.everyone[83]).toBe('ok'); // 8:45 PM
    expect(score.everyone.filter((k) => k !== 'none')).toEqual(['best', 'best', 'ok', 'ok']);
  });

  it('windows: one bracket per maximal eligible run', () => {
    expect(score.windows).toEqual([
      { startSlot: 40, endSlot: 42, kind: 'best' },
      { startSlot: 82, endSlot: 84, kind: 'ok' },
    ]);
  });

  it('result is a valid engine result', () => {
    expect(score.result.status).toBe('ok');
    expect(score.result.candidates).toHaveLength(4);
  });
});

describe('scoreDay + headline — worked example, 30 min', () => {
  const score = scoreDay(EXAMPLE_30, provider, zoneNames);

  it('10:00 AM Best, 8:30 PM OK', () => {
    expect(score.best.map((b) => [b.title, b.kind])).toEqual([
      ['10:00 AM EST', 'best'],
      ['8:30 PM EST', 'ok'],
    ]);
    expect(score.windows).toEqual([
      { startSlot: 40, endSlot: 42, kind: 'best' },
      { startSlot: 82, endSlot: 84, kind: 'ok' },
    ]);
  });

  it('headline names the best candidate', () => {
    const h = headline(EXAMPLE_30, provider, zoneNames, score);
    expect(h.text).toBe('10:00 AM EST works for everyone');
    expect(h.best).toBe(score.best);
  });

  it('headline for a 15-min day also names the best', () => {
    const score15 = scoreDay(EXAMPLE, provider, zoneNames);
    expect(headline(EXAMPLE, provider, zoneNames, score15).text).toBe(
      '10:00 AM EST works for everyone',
    );
  });
});

describe('barRows', () => {
  const rows = barRows(EXAMPLE, provider, zoneNames, 40); // selected start 10:00 AM

  it('samples 97 local hours per zone, monotonic while no transition falls inside', () => {
    for (const row of rows) {
      expect(row.localHours).toHaveLength(97);
      for (let i = 1; i < row.localHours.length; i++) {
        expect(row.localHours[i]!).toBeGreaterThanOrEqual(row.localHours[i - 1]!);
      }
    }
  });

  it('IST row: localHours[0] = 10.5, offsetLabel UTC+5:30, code IST', () => {
    const ist = rows.find((r) => r.id === 'ist')!;
    expect(ist.localHours[0]).toBe(10.5); // 05:00Z = 10:30 IST
    expect(ist.offsetLabel).toBe('UTC+5:30');
    expect(ist.code).toBe('IST');
    expect(ist.name).toBe('India');
  });

  it('labels use the selected instant', () => {
    const est = rows.find((r) => r.id === 'est')!;
    expect(est.offsetLabel).toBe('UTC\u22125');
    expect(est.code).toBe('EST');
    expect(est.endLabel).toBe('10:00 AM');
    const ist = rows.find((r) => r.id === 'ist')!;
    expect(ist.endLabel).toBe('8:30 PM');
  });
});

describe('map view models', () => {
  const instant = isoToMs('2026-12-07T15:00:00Z'); // 10:00 AM EST

  it('emits the 24 whole-hour slices (−11…+12), half-hour slots, and extras for added offsets', () => {
    const slices = mapSlices(instant, provider, zoneNames, [
      'Asia/Kolkata',
      'Pacific/Auckland',
      'Pacific/Kiritimati',
      'Etc/GMT+12',
    ]);
    const byOffset = new Map(slices.map((s) => [s.offsetMinutes, s]));
    expect(byOffset.has(-660)).toBe(true); // UTC−11
    expect(byOffset.has(720)).toBe(true); // UTC+12
    expect(byOffset.has(330)).toBe(true); // IST +5:30 from an added zone
    // The 24 base slices cover −11…+12 without overlapping; +13/+14/−12 appear
    // only when an added zone uses them (so it lights up and matches its badge).
    expect(byOffset.has(780)).toBe(true); // UTC+13 (Auckland in December)
    expect(byOffset.has(840)).toBe(true); // UTC+14 (Kiritimati)
    expect(byOffset.has(-720)).toBe(true); // UTC−12 (Etc/GMT+12)
    // Round 10: the 24 nominal whole-hour slices plus one pickable slot per
    // 30-minute offset in use (see model/map.test.ts).
    const base = mapSlices(instant, provider, zoneNames);
    expect(WHOLE_SLICE_COUNT).toBe(24);
    expect(base.filter((s) => !isHalfSlot(s.offsetMinutes))).toHaveLength(24);
    expect(base[0]!.offsetMinutes).toBe(-660);
    expect(base[base.length - 1]!.offsetMinutes).toBe(720);
    const baseSet = new Set(
      base.filter((s) => !isHalfSlot(s.offsetMinutes)).map((s) => s.offsetMinutes),
    );
    // Every whole offset in −11…+12 is in the base set; +13/+14/−12 get a slice when added.
    for (const zone of provider.zoneIds()) {
      const offset = provider.offsetMinutesAt(zone, instant);
      if (offset % 60 === 0 && offset >= -660 && offset <= 720) {
        expect(baseSet.has(offset), zone).toBe(true);
      }
    }
  });

  it('slice codes come from representative zones; timeLabel is local time', () => {
    const slices = mapSlices(instant, provider, zoneNames, ['Asia/Kolkata', 'Pacific/Auckland']);
    const byOffset = new Map(slices.map((s) => [s.offsetMinutes, s]));
    const est = byOffset.get(-300)!;
    expect(est.code).toBe('EST');
    expect(est.name).toBe('Eastern');
    expect(est.timeLabel).toBe('10:00 AM');
    const ist = byOffset.get(330)!;
    expect(ist.code).toBe('IST');
    expect(ist.timeLabel).toBe('8:30 PM');
    const nzdt = byOffset.get(780)!;
    expect(nzdt.code).toBe('NZDT');
    expect(nzdt.timeLabel).toBe('4:00 AM');
  });

  it('slice codes follow ADR-0007: curated codes where the tzdb code is numeric', () => {
    const slices = mapSlices(instant, provider, zoneNames);
    const byOffset = new Map(slices.map((s) => [s.offsetMinutes, s]));
    // Curated common codes where tzdb has only numeric abbreviations.
    expect(byOffset.get(-180)?.code).toBe('BRT'); // São Paulo
    expect(byOffset.get(-120)?.code).toBe('FNT'); // Noronha, ahead of numeric-only zones
    expect(byOffset.get(-60)?.code).toBe('AZOT'); // Azores, ADR-0021 catalogue order
    expect(byOffset.get(240)?.code).toBe('GST'); // Dubai
    expect(byOffset.get(360)?.code).toBe('BST'); // Dhaka
    // ADR-0021 puts Asia/Kamchatka on +12; its tzdb abbreviation is numeric,
    // so ADR-0007 tier 2 renders the curated 'PETT' the prototype shows.
    expect(byOffset.get(720)?.code).toBe('PETT');
    expect(byOffset.get(720)?.zone).toBe('Asia/Kamchatka');
    // Catalogue order now decides these, matching the prototype's labels.
    expect(byOffset.get(180)?.code).toBe('TRT'); // Istanbul ahead of Moscow MSK
    expect(byOffset.get(420)?.code).toBe('ICT'); // Bangkok ahead of Jakarta WIB
  });

  it('mapAdded badges are "CODE time" and match non-base slices like Auckland (+13)', () => {
    const withAuckland: ModelInput = {
      ...EXAMPLE,
      zones: [...EXAMPLE.zones, { id: 'akl', timeZone: 'Pacific/Auckland', via: 'search' }],
    };
    const added = mapAdded(withAuckland, instant, provider, zoneNames);
    const est = added.find((a) => a.id === 'est')!;
    expect(est.offsetMinutes).toBe(-300);
    expect(est.badge).toBe('EST 10:00 AM');
    const ist = added.find((a) => a.id === 'ist')!;
    // Asia/Kolkata is +5:30: at 15:00Z its local time is 8:30 PM.
    expect(ist.badge).toBe('IST 8:30 PM');
    const akl = added.find((a) => a.id === 'akl')!;
    expect(akl.offsetMinutes).toBe(780);
    expect(akl.badge).toBe('NZDT 4:00 AM');
  });
});

describe('export inputs', () => {
  const score = scoreDay(EXAMPLE_30, provider, zoneNames);
  const candidate = score.result.candidates[0]!;
  const zoneIds = EXAMPLE.zones.map((z) => z.timeZone);

  it('summaryInput feeds buildTextSummary', () => {
    const input = summaryInput(candidate, EXAMPLE_30, provider, zoneNames);
    expect(input.title).toBe('Meeting');
    expect(input.startIso).toBe('2026-12-07T15:00:00Z');
    expect(input.durationMinutes).toBe(30);
    expect(input.tzdb).toBe(provider.tzdbVersion);
    const text = buildTextSummary(input);
    expect(text).toContain('Meeting: Meeting');
    expect(text).toContain('America/New_York');
    expect(text).toContain('Asia/Kolkata');
  });

  it('icsInput produces a valid single-event ICS', () => {
    const input = icsInput(candidate, zoneIds, 1765123200000);
    expect(input.uid).toMatch(/^tf-20261207T150000Z-[0-9a-z]+@timezonepie\.com$/);
    expect(input.dtstampMs).toBe(1765123200000);
    const ics = buildIcs(input);
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain(`UID:${input.uid}`);
    expect(ics).toContain('SUMMARY:Meeting');
    // Same zones + same start -> same uid.
    expect(icsInput(candidate, zoneIds, 0).uid).toBe(input.uid);
  });
});
