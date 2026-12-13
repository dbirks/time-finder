import { describe, expect, it } from 'vitest';

import type { ModelInput } from './types';
import {
  firstStartOnGrid,
  formatDuration,
  groupStartRuns,
  leastBadGroups,
  MAX_WORKS_WINDOWS,
  otherZones,
  viewerZoneOf,
  worksWindows,
  type WorksWindow,
} from './windows';
import { provider, zoneNames } from '../services';

/**
 * Worked example (handoff "Scoring shown in the UI" / SCHEDULER_SPEC):
 * Mon 7 Dec 2026, EST reference, PST/EST/IST. 15 min: 10:00 and 10:15 AM
 * EST are Best, 8:30 and 8:45 PM EST are OK. 30 min: 10:00 AM Best,
 * 8:30 PM OK. Asserting actual times, not snapshots.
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

const pick = (w: WorksWindow): Record<string, unknown> => ({
  kind: w.kind,
  startMinute: w.startMinute,
  lastStartMinute: w.lastStartMinute,
  endMinute: w.endMinute,
  title: w.title,
  rating: w.rating,
  others: w.others,
});

describe('worksWindows — worked example, 15 min', () => {
  const windows = worksWindows(EXAMPLE, provider, zoneNames);

  it('lists the Best morning window and the OK evening window', () => {
    expect(windows).toHaveLength(2);
    expect(pick(windows[0]!)).toEqual({
      kind: 'best',
      startMinute: 600, // 10:00 AM EST
      lastStartMinute: 615, // 10:15 AM EST
      endMinute: 630, // 10:30 AM EST
      title: '10:00–10:30 AM EST',
      rating: 'Best · any 15 min inside',
      others: 'IST 8:30–9:00 PM · PST 7:00–7:30 AM',
    });
    expect(pick(windows[1]!)).toEqual({
      kind: 'ok',
      startMinute: 1230, // 8:30 PM EST
      lastStartMinute: 1245, // 8:45 PM EST
      endMinute: 1260, // 9:00 PM EST
      title: '8:30–9:00 PM EST',
      rating: 'OK · everyone awake, nobody at work · any 15 min inside',
      others: 'IST 7:00–7:30 AM · PST 5:30–6:00 PM',
    });
  });

  it('orders Best before OK', () => {
    expect(windows.map((w) => w.kind)).toEqual(['best', 'ok']);
  });
});

describe('worksWindows — worked example, 30 min', () => {
  const windows = worksWindows(EXAMPLE_30, provider, zoneNames);

  it('collapses each run to its single start, without the "any … inside" note', () => {
    expect(windows).toHaveLength(2);
    expect(pick(windows[0]!)).toEqual({
      kind: 'best',
      startMinute: 600,
      lastStartMinute: 600,
      endMinute: 630,
      title: '10:00–10:30 AM EST',
      rating: 'Best',
      others: 'IST 8:30–9:00 PM · PST 7:00–7:30 AM',
    });
    expect(pick(windows[1]!)).toEqual({
      kind: 'ok',
      startMinute: 1230,
      lastStartMinute: 1230,
      endMinute: 1260,
      title: '8:30–9:00 PM EST',
      rating: 'OK · everyone awake, nobody at work',
      others: 'IST 7:00–7:30 AM · PST 5:30–6:00 PM',
    });
  });
});

describe('worksWindows — README item 34: the other zones are every zone except the viewer\u2019s', () => {
  it('keeps the worked-example rows when the viewer is New York (zones[0])', () => {
    const windows = worksWindows(
      { ...EXAMPLE_30, referenceZone: 'America/New_York' },
      provider,
      zoneNames,
    );
    expect(windows).toHaveLength(2);
    expect(pick(windows[0]!)).toEqual({
      kind: 'best',
      startMinute: 600,
      lastStartMinute: 600,
      endMinute: 630,
      title: '10:00\u201310:30 AM EST',
      rating: 'Best',
      others: 'IST 8:30\u20139:00 PM \u00b7 PST 7:00\u20137:30 AM',
    });
    expect(pick(windows[1]!)).toEqual({
      kind: 'ok',
      startMinute: 1230,
      lastStartMinute: 1230,
      endMinute: 1260,
      title: '8:30\u20139:00 PM EST',
      rating: 'OK \u00b7 everyone awake, nobody at work',
      others: 'IST 7:00\u20137:30 AM \u00b7 PST 5:30\u20136:00 PM',
    });
  });

  it('lists every zone when the viewer is Tokyo, which is not among them', () => {
    const windows = worksWindows(
      { ...EXAMPLE_30, referenceZone: 'Asia/Tokyo' },
      provider,
      zoneNames,
    );
    expect(windows).toHaveLength(2);
    expect(pick(windows[0]!)).toEqual({
      kind: 'best',
      startMinute: 0, // the same instant, 7 Dec 2026 10:00 AM EST
      lastStartMinute: 0,
      endMinute: 30,
      title: '12:00\u201312:30 AM JST',
      rating: 'Best',
      others: 'EST 10:00\u201310:30 AM \u00b7 IST 8:30\u20139:00 PM \u00b7 PST 7:00\u20137:30 AM',
    });
    expect(pick(windows[1]!)).toEqual({
      kind: 'ok',
      startMinute: 630,
      lastStartMinute: 630,
      endMinute: 660,
      title: '10:30\u201311:00 AM JST',
      rating: 'OK \u00b7 everyone awake, nobody at work',
      others: 'EST 8:30\u20139:00 PM \u00b7 IST 7:00\u20137:30 AM \u00b7 PST 5:30\u20136:00 PM',
    });
  });

  it('drops the viewer\u2019s zone wherever it sits, not just when it is first', () => {
    // Viewer is the middle chip: "all but the first" would keep EST in the
    // other-zone line; the README wants IST out and EST/PST in.
    const state: ModelInput = { ...EXAMPLE_30, referenceZone: 'Asia/Kolkata' };
    expect(otherZones(state).map((z) => z.timeZone)).toEqual([
      'America/New_York',
      'America/Los_Angeles',
    ]);
    const windows = worksWindows(state, provider, zoneNames);
    expect(windows[0]!.title).toBe('8:30\u20139:00 PM IST');
    expect(windows[0]!.others).toBe('EST 10:00\u201310:30 AM \u00b7 PST 7:00\u20137:30 AM');
  });

  it('lists every zone once the viewer\u2019s zone is gone from the list', () => {
    // referenceZone is not a chip at all: nothing is filtered out.
    const state: ModelInput = { ...EXAMPLE, referenceZone: 'Asia/Tokyo' };
    expect(otherZones(state).map((z) => z.timeZone)).toEqual([
      'America/New_York',
      'Asia/Kolkata',
      'America/Los_Angeles',
    ]);
    expect(viewerZoneOf(state)).toBe('Asia/Tokyo');
  });

  it('falls back to zones[0] as the viewer when referenceZone is absent', () => {
    expect(viewerZoneOf(EXAMPLE)).toBe('America/New_York');
    expect(otherZones(EXAMPLE).map((z) => z.timeZone)).toEqual([
      'Asia/Kolkata',
      'America/Los_Angeles',
    ]);
  });

  it('excludes the viewer\u2019s zone from the least-bad rows too', () => {
    const groups = leastBadGroups(
      { ...EXAMPLE, referenceZone: 'Asia/Kolkata' },
      provider,
      zoneNames,
    );
    // IST anchors the day, so the row is in IST; IST is out of its own line.
    expect(groups[0]!.title).toBe('Around 7:00 AM IST');
    // 7:00 AM IST is 8:30 PM EST / 5:30 PM PST on 6 Dec; both are listed.
    expect(groups[0]!.others).toBe('EST 8:30 PM \u00b7 PST 5:30 PM');
  });
});

describe('formatDuration (round 11: hours and minutes, not raw minutes)', () => {
  it('renders "1 hour 30 min" style durations', () => {
    expect(formatDuration(0)).toBe('0 min');
    expect(formatDuration(15)).toBe('15 min');
    expect(formatDuration(45)).toBe('45 min');
    expect(formatDuration(60)).toBe('1 hour');
    expect(formatDuration(90)).toBe('1 hour 30 min');
    expect(formatDuration(120)).toBe('2 hours');
    expect(formatDuration(180)).toBe('3 hours');
    expect(formatDuration(185)).toBe('3 hours 5 min');
    expect(formatDuration(-10)).toBe('0 min'); // never negative
  });
});

describe('leastBadGroups — no-good-time day (actual times)', () => {
  /**
   * PST/GMT/IST/AEDT, 60 min on Mon 7 Dec 2026: no start is eligible (GMT
   * 7–9 AM forces PST before 7 AM or after 9 PM; IST rules out the rest).
   * The smallest total outside 7 AM–9 PM is 60 min and is reached all over
   * the day, so the README's pool ("every start whose total is within 60
   * minutes of the smallest") spans the day and the "less than an hour
   * apart" join collapses it into a single row: the whole hour itself is
   * outside, everyone else is fine.
   */
  const SPREAD: ModelInput = {
    zones: [
      { id: 'pst', timeZone: 'America/Los_Angeles', via: 'device' },
      { id: 'gmt', timeZone: 'Europe/London', via: 'search' },
      { id: 'ist', timeZone: 'Asia/Kolkata', via: 'search' },
      { id: 'aedt', timeZone: 'Australia/Sydney', via: 'search' },
    ],
    date: '2026-12-07',
    durationMinutes: 60,
  };

  it('collapses a day whose least-bad total is reached everywhere into one row', () => {
    const groups = leastBadGroups(SPREAD, provider, zoneNames);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toEqual({
      startMinute: 0, // midnight PST: the PST hour itself is outside, the rest are fine
      outsideMinutes: 60,
      title: 'Around 12:00 AM PST',
      detail: '1 hour outside 7 AM\u20139 PM, added up across everyone',
      others: 'GMT 8:00 AM \u00b7 IST 1:30 PM \u00b7 AEDT 7:00 PM',
    });
  });

  it('never presents the least-bad time as availability', () => {
    for (const g of leastBadGroups(SPREAD, provider, zoneNames)) {
      expect(g.title).toMatch(/^Around \d{1,2}:\d{2} (AM|PM) [A-Z]+$/);
      expect(g.detail).toContain('outside 7 AM\u20139 PM');
    }
  });
});

describe('leastBadGroups — worked example', () => {
  it('ranks the Best 10:00 AM EST start first when the day does have good times', () => {
    // The caller only shows these rows when no window exists, but the grouping
    // itself still works on a day with eligible starts (README worked
    // example: 10:00/10:15 AM EST are Best, 8:30/8:45 PM EST OK).
    const groups = leastBadGroups(EXAMPLE, provider, zoneNames);
    expect(groups.length).toBeGreaterThan(0);
    expect(groups[0]).toEqual({
      startMinute: 600,
      outsideMinutes: 0,
      title: 'Around 10:00 AM EST',
      detail: '0 min outside 7 AM–9 PM, added up across everyone',
      others: 'IST 8:30 PM · PST 7:00 AM',
    });
  });

  it('returns nothing for a day that cannot be resolved', () => {
    expect(leastBadGroups({ ...EXAMPLE, zones: [EXAMPLE.zones[0]!] }, provider, zoneNames)).toEqual(
      [],
    );
    expect(leastBadGroups({ ...EXAMPLE, date: 'nope' }, provider, zoneNames)).toEqual([]);
  });
});

describe('firstStartOnGrid (round 11: tapping a range picks its first grid start)', () => {
  it('keeps a start that is already on the grid', () => {
    expect(firstStartOnGrid(600, 615)).toBe(600);
    expect(firstStartOnGrid(615, 630, 30)).toBe(630); // half-hour grid: 10:30
  });

  it('moves up to the first grid start inside the window', () => {
    expect(firstStartOnGrid(615, 645, 30)).toBe(630); // 10:15 -> 10:30
  });

  it('keeps the window start when no start inside is on the grid', () => {
    expect(firstStartOnGrid(615, 630)).toBe(615); // no whole hour within 10:15–10:30
    expect(firstStartOnGrid(30, 45)).toBe(30); // 12:30–12:45, no hour start
  });
});

describe('worksWindows — edge cases', () => {
  it('returns nothing for a day that cannot be resolved', () => {
    expect(worksWindows({ ...EXAMPLE, zones: [EXAMPLE.zones[0]!] }, provider, zoneNames)).toEqual(
      [],
    );
    expect(worksWindows({ ...EXAMPLE, date: 'nope' }, provider, zoneNames)).toEqual([]);
  });

  it('caps at three rows, Best first', () => {
    // Synthetic records: two Best runs and three OK runs on the axis.
    const records = [
      { eligible: false, preferredMinutes: 0 },
      { eligible: true, preferredMinutes: 30 }, // best run 1
      { eligible: true, preferredMinutes: 15 },
      { eligible: false, preferredMinutes: 0 },
      { eligible: true, preferredMinutes: 60 }, // best run 2 (more work minutes)
      { eligible: false, preferredMinutes: 0 },
      { eligible: true, preferredMinutes: 0 }, // ok run 1
      { eligible: true, preferredMinutes: 0 },
      { eligible: false, preferredMinutes: 0 },
      { eligible: true, preferredMinutes: 0 }, // ok run 2
      { eligible: false, preferredMinutes: 0 },
      { eligible: true, preferredMinutes: 0 }, // ok run 3
      { eligible: false, preferredMinutes: 0 },
    ];
    const runs = groupStartRuns(records);
    expect(runs.map((r) => [r.kind, r.first, r.last, r.pref])).toEqual([
      ['best', 4, 4, 60], // most work-hours minutes first among Best
      ['best', 1, 2, 30],
      ['ok', 6, 7, 0], // then earliest
      ['ok', 9, 9, 0],
      ['ok', 11, 11, 0],
    ]);
    expect(runs.length).toBeGreaterThan(MAX_WORKS_WINDOWS);
    expect(runs.slice(0, MAX_WORKS_WINDOWS).map((r) => r.kind)).toEqual(['best', 'best', 'ok']);
  });

  it('keeps both AM/PM when the span crosses noon', () => {
    // New York + São Paulo (2 h apart, no DST in December): the Best run is
    // long enough to cross noon, so the title keeps both markers
    // ('9:00 AM–… PM EST'), unlike the shared-AM/PM case above.
    const windows = worksWindows(
      {
        zones: [
          { id: 'ny', timeZone: 'America/New_York', via: 'device' },
          { id: 'sp', timeZone: 'America/Sao_Paulo', via: 'search' },
        ],
        date: '2026-12-07',
        durationMinutes: 60,
      },
      provider,
      zoneNames,
    );
    const first = windows[0];
    expect(first).toBeDefined();
    expect(first!.title).toMatch(/\d{1,2}:\d{2} AM–\d{1,2}:\d{2} PM [A-Z]+$/);
  });
});
