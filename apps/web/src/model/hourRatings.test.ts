import { describe, expect, it } from 'vitest';

import { hourRatings } from './hourRatings';
import type { ModelInput } from './types';
import { provider, zoneNames } from '../services';

/**
 * Worked example (Mon 7 Dec 2026, EST reference, plus PST and IST, 30 min).
 */
const EXAMPLE: ModelInput = {
  zones: [
    { id: 'est', timeZone: 'America/New_York', via: 'device' },
    { id: 'pst', timeZone: 'America/Los_Angeles', via: 'search' },
    { id: 'ist', timeZone: 'Asia/Kolkata', via: 'search' },
  ],
  date: '2026-12-07',
  durationMinutes: 30,
};

describe('hourRatings (round 16)', () => {
  it('worked example (30 min): hour 10 is best, hour 20 is ok, hour 3 is null', () => {
    const ratings = hourRatings(EXAMPLE, provider, zoneNames);
    expect(ratings).toHaveLength(24);
    expect(ratings[10]).toBe('best');
    expect(ratings[20]).toBe('ok');
    expect(ratings[3]).toBeNull();

    // Every other hour on that day has no eligible 30-min start.
    const expected = Array.from({ length: 24 }, (_, h) =>
      h === 10 ? 'best' : h === 20 ? 'ok' : null,
    );
    expect(ratings).toEqual(expected);
  });

  it('returns 24 nulls for fewer than 2 zones or an unresolvable day', () => {
    const allNull = new Array(24).fill(null);
    expect(hourRatings({ ...EXAMPLE, zones: [] }, provider, zoneNames)).toEqual(allNull);
    expect(hourRatings({ ...EXAMPLE, zones: [EXAMPLE.zones[0]!] }, provider, zoneNames)).toEqual(
      allNull,
    );
    expect(hourRatings({ ...EXAMPLE, date: 'nope' }, provider, zoneNames)).toEqual(allNull);
  });

  it('respects duration bounds (ends past 21:00 or past end of day are excluded)', () => {
    // Two identical UTC-like zones: 09-17 is preferred ('best'), 07-09 and 17-21 are acceptable ('ok').
    // With 120-min duration: 16:00 (ends 18:00, overlaps 16-17 preferred) is 'best',
    // 19:00 (ends 21:00) is 'ok', 20:00 (ends 22:00 > 21:00) and 23:00 (crosses midnight) are null.
    const sameZone: ModelInput = {
      zones: [
        { id: 'a', timeZone: 'UTC', via: 'device' },
        { id: 'b', timeZone: 'Europe/London', via: 'search' },
      ],
      date: '2026-12-07',
      durationMinutes: 120,
    };
    const ratings = hourRatings(sameZone, provider, zoneNames);
    expect(ratings[16]).toBe('best');
    expect(ratings[19]).toBe('ok');
    expect(ratings[20]).toBeNull();
    expect(ratings[23]).toBeNull();
  });
});
