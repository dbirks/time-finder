/**
 * Share links (ADR-0011): build and parse, asserted on real times from the
 * pinned tz provider — including the worked example, a DST gap and a fold.
 */

import { describe, expect, it } from 'vitest';

import {
  buildShareQuery,
  buildShareUrl,
  canonicalShareZones,
  DEFAULT_SHARE_DURATION,
  formatWallTime,
  instantForWallTime,
  parseShareLink,
  SHARE_APP_PATH,
} from './shareLink';
import { provider } from '../services';

const WORKED_EXAMPLE_LINK =
  'https://time-finder.pig.workers.dev/app?zones=America/New_York,America/Los_Angeles,' +
  'Asia/Kolkata&date=2026-12-07&len=30&at=10:00';

const workedInput = {
  zones: ['America/New_York', 'America/Los_Angeles', 'Asia/Kolkata'],
  date: '2026-12-07',
  durationMinutes: 30,
  startMinute: 600,
};

describe('buildShareUrl', () => {
  it('produces the worked-example link with / and , unescaped', () => {
    expect(
      buildShareUrl(workedInput, {
        tz: provider,
        origin: 'https://time-finder.pig.workers.dev',
      }),
    ).toBe(WORKED_EXAMPLE_LINK);
  });

  it('leaves out at when no time is picked', () => {
    const query = buildShareQuery({ ...workedInput, startMinute: null }, { tz: provider });
    expect(query).toBe(
      'zones=America/New_York,America/Los_Angeles,Asia/Kolkata&date=2026-12-07&len=30',
    );
    expect(query).not.toContain('at=');
  });

  it('keeps every allowed length and defaults anything else to 30', () => {
    for (const len of [15, 30, 45, 60, 90]) {
      expect(buildShareQuery({ ...workedInput, durationMinutes: len }, { tz: provider })).toContain(
        `len=${len}`,
      );
    }
    expect(buildShareQuery({ ...workedInput, durationMinutes: 25 }, { tz: provider })).toContain(
      `len=${DEFAULT_SHARE_DURATION}`,
    );
  });

  it('drops unknown zone ids, keeps chip order and removes duplicates', () => {
    expect(
      canonicalShareZones(
        [
          'Asia/Kolkata',
          'Mars/Olympus_Mons',
          'America/New_York',
          'Asia/Calcutta', // alias of the same zone
          'America/Los_Angeles',
        ],
        provider,
      ),
    ).toEqual(['Asia/Kolkata', 'America/New_York', 'America/Los_Angeles']);
  });

  it('canonicalises aliases in the built zones list', () => {
    expect(
      buildShareQuery(
        { ...workedInput, zones: ['America/New_York', 'Asia/Calcutta', 'America/Los_Angeles'] },
        { tz: provider },
      ),
    ).toContain('zones=America/New_York,Asia/Kolkata,America/Los_Angeles');
  });

  it('omits a civil date that does not exist', () => {
    const query = buildShareQuery({ ...workedInput, date: '2026-02-30' }, { tz: provider });
    expect(query).not.toContain('date=');
    expect(query).toContain('zones=');
  });

  it('builds a relative link without an origin, and honours a custom route', () => {
    expect(buildShareUrl(workedInput, { tz: provider })).toBe(
      '/app?zones=America/New_York,America/Los_Angeles,Asia/Kolkata&date=2026-12-07&len=30&at=10:00',
    );
    expect(
      buildShareUrl(workedInput, { tz: provider, origin: 'http://localhost:9000', path: '/app' }),
    ).toBe(
      'http://localhost:9000/app?zones=America/New_York,America/Los_Angeles,Asia/Kolkata&date=2026-12-07&len=30&at=10:00',
    );
    expect(SHARE_APP_PATH).toBe('/app');
  });

  it('formats wall times on the 15-minute grid', () => {
    expect(formatWallTime(0)).toBe('00:00');
    expect(formatWallTime(600)).toBe('10:00');
    expect(formatWallTime(1230)).toBe('20:30');
    expect(formatWallTime(1425)).toBe('23:45');
  });
});

describe('parseShareLink', () => {
  it('reads the worked example back with real times', () => {
    const parsed = parseShareLink(WORKED_EXAMPLE_LINK, { tz: provider });
    expect(parsed.recognized).toBe(true);
    expect(parsed.zones).toEqual(['America/New_York', 'America/Los_Angeles', 'Asia/Kolkata']);
    expect(parsed.date).toBe('2026-12-07');
    expect(parsed.durationMinutes).toBe(30);
    expect(parsed.startMinute).toBe(600);
    // 10:00 EST = 15:00Z.
    expect(parsed.startInstantMs).toBe(Date.UTC(2026, 11, 7, 15, 0, 0));
  });

  it('accepts a bare query string and parameters after #', () => {
    const bare = parseShareLink(
      'zones=America/New_York,Asia/Kolkata&date=2026-12-07&len=45&at=09:30',
      { tz: provider },
    );
    expect(bare.zones).toEqual(['America/New_York', 'Asia/Kolkata']);
    expect(bare.durationMinutes).toBe(45);
    expect(bare.startMinute).toBe(570);

    const afterHash = parseShareLink(
      'https://time-finder.pig.workers.dev/app#zones=America/New_York,Asia/Kolkata&date=2026-12-07&at=10:00',
      { tz: provider },
    );
    expect(afterHash.zones).toEqual(['America/New_York', 'Asia/Kolkata']);
    expect(afterHash.startMinute).toBe(600);
  });

  it('treats a source without share parameters as unrecognized', () => {
    for (const source of ['#demo', '#demo-lined', '', 'https://x.y/app']) {
      const parsed = parseShareLink(source, { tz: provider });
      expect(parsed.recognized).toBe(false);
      expect(parsed.zones).toEqual([]);
      expect(parsed.startMinute).toBeNull();
      expect(parsed.durationMinutes).toBe(DEFAULT_SHARE_DURATION);
    }
  });

  it('accepts at as an ISO instant with Z, resolved in the reference zone', () => {
    const inRef = parseShareLink(
      '/app?zones=America/New_York,Asia/Kolkata&date=2026-12-07&at=2026-12-07T15:00:00Z',
      { tz: provider },
    );
    expect(inRef.startMinute).toBe(600); // 10:00 EST
    expect(inRef.startInstantMs).toBe(Date.UTC(2026, 11, 7, 15, 0, 0));

    // Same instant, reference zone Asia/Kolkata: 8:30 PM IST.
    const inOtherRef = parseShareLink(
      '/app?zones=Asia/Kolkata,America/New_York&date=2026-12-07&at=2026-12-07T15:00:00Z',
      { tz: provider },
    );
    expect(inOtherRef.startMinute).toBe(1230);
    expect(inOtherRef.startInstantMs).toBe(Date.UTC(2026, 11, 7, 15, 0, 0));
  });

  it('drops unknown zones, duplicates, bad dates, bad lengths and impossible times', () => {
    const parsed = parseShareLink(
      '/app?zones=Asia/Calcutta,Mars/Olympus_Mons,Asia/Kolkata,America/New_York&date=2026-02-30&len=25&at=25:00',
      { tz: provider },
    );
    expect(parsed.zones).toEqual(['Asia/Kolkata', 'America/New_York']);
    expect(parsed.date).toBeNull();
    expect(parsed.durationMinutes).toBe(DEFAULT_SHARE_DURATION);
    expect(parsed.startMinute).toBeNull(); // no usable date to resolve it against
  });

  it('drops at when the reference zone never reaches that wall time', () => {
    const parsed = parseShareLink('/app?zones=Pacific/Apia&date=2011-12-30&len=30&at=10:00', {
      tz: provider,
    });
    expect(parsed.recognized).toBe(true);
    expect(parsed.startMinute).toBeNull();
    expect(parsed.startInstantMs).toBeNull();
  });

  it('resolves a DST gap time to the first valid instant at/after it', () => {
    // America/New_York springs forward at 02:00 EST on 2027-03-14: 02:30 never
    // happens, so the link's time becomes 03:00 EDT (07:00Z).
    const resolved = instantForWallTime(provider, 'America/New_York', '2027-03-14', 2, 30);
    expect(resolved).toBe(Date.UTC(2027, 2, 14, 7, 0, 0));
    expect(provider.localFields('America/New_York', resolved!).hour).toBe(3);

    const parsed = parseShareLink('/app?zones=America/New_York&date=2027-03-14&at=02:30', {
      tz: provider,
    });
    // 03:00 EDT is 2 h after the day's first instant (05:00Z): axis minute 120,
    // not wall minute 180.
    expect(parsed.startMinute).toBe(120);
    expect(parsed.startInstantMs).toBe(Date.UTC(2027, 2, 14, 7, 0, 0));
  });

  it('writes at from the resolved local clock, so a DST day round-trips', () => {
    const query = buildShareQuery(
      { zones: ['America/New_York'], date: '2027-03-14', durationMinutes: 30, startMinute: 120 },
      { tz: provider },
    );
    expect(query).toContain('at=03:00');
    const parsed = parseShareLink(`/app?${query}`, { tz: provider });
    expect(parsed.startMinute).toBe(120);
    expect(parsed.startInstantMs).toBe(Date.UTC(2027, 2, 14, 7, 0, 0));
  });

  it('takes the first occurrence of a folded wall time', () => {
    // 2027-11-07 in New York: 01:30 happens twice (EDT then EST).
    const occurrences = provider.instantsForLocal('America/New_York', 2027, 11, 7, 1, 30);
    expect(occurrences).toHaveLength(2);
    const resolved = instantForWallTime(provider, 'America/New_York', '2027-11-07', 1, 30);
    expect(resolved).toBe(occurrences[0]);
    const parsed = parseShareLink('/app?zones=America/New_York&date=2027-11-07&at=01:30', {
      tz: provider,
    });
    expect(parsed.startMinute).toBe(90);
    expect(parsed.startInstantMs).toBe(Date.UTC(2027, 10, 7, 5, 30, 0));
  });

  it('returns null for a zone it cannot resolve', () => {
    expect(instantForWallTime(provider, 'Mars/Olympus_Mons', '2026-12-07', 10, 0)).toBeNull();
    expect(instantForWallTime(provider, 'America/New_York', 'not-a-date', 10, 0)).toBeNull();
  });

  it('round-trips a built link through the parser', () => {
    const link = buildShareUrl(workedInput, { tz: provider, origin: 'https://example.test' });
    const parsed = parseShareLink(link, { tz: provider });
    expect(parsed.zones).toEqual(workedInput.zones);
    expect(parsed.date).toBe(workedInput.date);
    expect(parsed.durationMinutes).toBe(workedInput.durationMinutes);
    expect(parsed.startMinute).toBe(workedInput.startMinute);
  });
});
