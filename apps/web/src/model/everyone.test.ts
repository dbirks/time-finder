import { describe, expect, it } from 'vitest';

import { everyoneTimes } from './everyone';
import type { ModelInput } from './types';
import { provider, zoneNames } from '../services';

const EXAMPLE: ModelInput = {
  zones: [
    { id: 'est', timeZone: 'America/New_York', via: 'device' },
    { id: 'ist', timeZone: 'Asia/Kolkata', via: 'search' },
    { id: 'pst', timeZone: 'America/Los_Angeles', via: 'search' },
  ],
  date: '2026-12-07',
  durationMinutes: 30,
};

describe('everyoneTimes (round 13, ADR-0017 item 3)', () => {
  it('lists viewer first (no duplicate when already in list), then zones, then UTC', () => {
    // Mon 7 Dec 2026, 15:00Z = 10:00 am EST, 8:30 pm IST (half-hour zone), 7:00 am PST.
    const startMs = Date.UTC(2026, 11, 7, 15, 0, 0);
    const rows = everyoneTimes(EXAMPLE, provider, zoneNames, startMs, 30, 'America/New_York');
    expect(rows).toEqual([
      {
        zone: 'America/New_York',
        name: 'Eastern Standard Time',
        code: 'EST',
        text: '10:00 \u2013 10:30 am',
        isViewer: true,
      },
      {
        zone: 'Asia/Kolkata',
        name: 'India Standard Time',
        code: 'IST',
        text: '8:30 \u2013 9:00 pm',
        isViewer: false,
      },
      {
        zone: 'America/Los_Angeles',
        name: 'Pacific Standard Time',
        code: 'PST',
        text: '7:00 \u2013 7:30 am',
        isViewer: false,
      },
      {
        zone: 'UTC',
        name: 'Coordinated Universal Time',
        code: 'UTC',
        text: '3:00 \u2013 3:30 pm',
        isViewer: false,
      },
    ]);
  });

  it('includes viewer first even when not in the zone list', () => {
    const startMs = Date.UTC(2026, 11, 7, 15, 0, 0);
    const rows = everyoneTimes(EXAMPLE, provider, zoneNames, startMs, 60, 'Europe/Berlin');
    expect(rows.map((r) => [r.zone, r.isViewer, r.text])).toEqual([
      ['Europe/Berlin', true, '4:00 \u2013 5:00 pm'],
      ['America/New_York', false, '10:00 \u2013 11:00 am'],
      ['Asia/Kolkata', false, '8:30 \u2013 9:30 pm'],
      ['America/Los_Angeles', false, '7:00 \u2013 8:00 am'],
      ['UTC', false, '3:00 \u2013 4:00 pm'],
    ]);
    expect(rows[0]!.name).toBe('Central European Standard Time');
    expect(rows[0]!.code).toBe('CET');
  });

  it('handles cross-midnight range and dayNote when local date differs from viewer', () => {
    // Thu 3 Dec 2026 23:30 EST = Fri 4 Dec 2026 04:30Z = Fri 10:00 am IST.
    const startMs = Date.UTC(2026, 11, 4, 4, 30, 0);
    const rowsNyViewer = everyoneTimes(
      EXAMPLE,
      provider,
      zoneNames,
      startMs,
      60,
      'America/New_York',
    );
    expect(rowsNyViewer).toEqual([
      {
        zone: 'America/New_York',
        name: 'Eastern Standard Time',
        code: 'EST',
        text: '11:30 pm \u2013 12:30 am',
        isViewer: true,
      },
      {
        zone: 'Asia/Kolkata',
        name: 'India Standard Time',
        code: 'IST',
        text: '10:00 \u2013 11:00 am',
        dayNote: 'Fri',
        isViewer: false,
      },
      {
        zone: 'America/Los_Angeles',
        name: 'Pacific Standard Time',
        code: 'PST',
        text: '8:30 \u2013 9:30 pm',
        isViewer: false,
      },
      {
        zone: 'UTC',
        name: 'Coordinated Universal Time',
        code: 'UTC',
        text: '4:30 \u2013 5:30 am',
        dayNote: 'Fri',
        isViewer: false,
      },
    ]);

    // Same instant viewed from Asia/Kolkata (Fri): NY and LA are on Thu.
    const rowsIstViewer = everyoneTimes(EXAMPLE, provider, zoneNames, startMs, 60, 'Asia/Kolkata');
    expect(rowsIstViewer.map((r) => [r.zone, r.dayNote, r.isViewer])).toEqual([
      ['Asia/Kolkata', undefined, true],
      ['America/New_York', 'Thu', false],
      ['America/Los_Angeles', 'Thu', false],
      ['UTC', undefined, false],
    ]);
  });

  it('shows a single time when duration is 0', () => {
    const startMs = Date.UTC(2026, 11, 7, 15, 0, 0);
    const rows = everyoneTimes(EXAMPLE, provider, zoneNames, startMs, 0, 'America/New_York');
    expect(rows.map((r) => r.text)).toEqual(['10:00 am', '8:30 pm', '7:00 am', '3:00 pm']);
  });
});
