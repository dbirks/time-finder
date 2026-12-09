import { describe, expect, it } from 'vitest';

import type { ModelInput } from './types';
import { groupStartRuns, MAX_WORKS_WINDOWS, worksWindows, type WorksWindow } from './windows';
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
