import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';

import { createProvider } from './provider';
import { TzError, TzRangeError, TzSkippedDateError, TzZoneError } from './types';

const provider = createProvider();

const START = Date.parse('2000-01-01T00:00:00Z');
const END = Date.parse('2041-01-01T00:00:00Z');

describe('createProvider', () => {
  it('exposes the pinned range and tzdb version', () => {
    expect(provider.supportedRange).toEqual({ startMs: START, endMs: END });
    expect(provider.tzdbVersion).toBe('2026f');
  });

  it('tzdbVersion matches the version string in the bundled data file', () => {
    const bundlePath = new URL(
      '../node_modules/@js-joda/timezone/dist/js-joda-timezone-60-year-range.esm.js',
      import.meta.url,
    );
    const bundle = readFileSync(bundlePath, 'utf8');
    // The bundle embeds its data version as `var version = "<tzdb>"` and in the
    // build banner `@js-joda/timezone - <pkg>-<tzdb>-<range>`.
    const match = /var version = "([^"]+)"/.exec(bundle);
    expect(match, 'bundle exposes a version string').not.toBeNull();
    expect(provider.tzdbVersion).toBe((match as RegExpExecArray)[1]);
    expect(bundle).toContain(`3.2.1-${provider.tzdbVersion}-60-year-range`);
  });

  it('returns independent instances sharing caches', () => {
    const a = createProvider();
    const b = createProvider();
    expect(a).not.toBe(b);
    expect(a.zoneIds()).toBe(b.zoneIds());
    expect(a.offsetMinutesAt('UTC', START)).toBe(b.offsetMinutesAt('UTC', START));
  });
});

describe('canonicalId / zoneIds', () => {
  it('resolves aliases', () => {
    expect(provider.canonicalId('Asia/Calcutta')).toBe('Asia/Kolkata');
    expect(provider.canonicalId('Europe/Kiev')).toBe('Europe/Kyiv');
    expect(provider.canonicalId('US/Pacific')).toBe('America/Los_Angeles');
    expect(provider.canonicalId('UTC')).toBe('UTC');
    expect(provider.canonicalId('Etc/UTC')).toBe('UTC');
    expect(provider.canonicalId('America/Los_Angeles')).toBe('America/Los_Angeles');
  });

  it('accepts aliases in isValidZone and rejects unknown zones', () => {
    expect(provider.isValidZone('Asia/Calcutta')).toBe(true);
    expect(provider.isValidZone('America/Los_Angeles')).toBe(true);
    expect(provider.isValidZone('Mars/Olympus_Mons')).toBe(false);
    expect(provider.isValidZone('')).toBe(false);
    expect(() => provider.canonicalId('Mars/Olympus_Mons')).toThrow(TzZoneError);
    try {
      provider.canonicalId('Nope');
      expect.unreachable();
    } catch (error) {
      expect((error as TzError).code).toBe('tz_unknown_zone');
    }
  });

  it('zoneIds() is canonical, sorted, includes UTC, excludes aliases and Etc/GMT±N / SystemV', () => {
    const ids = provider.zoneIds();
    expect(ids).toContain('UTC');
    expect(ids).toEqual([...ids].sort());
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(provider.canonicalId(id)).toBe(id);
      expect(id.startsWith('Etc/GMT+')).toBe(false);
      expect(id.startsWith('Etc/GMT-')).toBe(false);
      expect(id.startsWith('SystemV/')).toBe(false);
    }
    // Aliases must not appear as catalog entries.
    for (const alias of ['Asia/Calcutta', 'Europe/Kiev', 'US/Pacific', 'Etc/UTC', 'US/Eastern']) {
      expect(ids).not.toContain(alias);
    }
    // Etc/GMT itself (no ±N) stays in the catalog.
    expect(ids).toContain('Etc/GMT');
  });
});

describe('range enforcement', () => {
  const inRange = START + 86_400_000;

  it('throws TzRangeError before the start and at/after the end', () => {
    for (const ms of [START - 1, START - 86_400_000, END, END + 1]) {
      expect(() => provider.offsetMinutesAt('UTC', ms), String(ms)).toThrow(TzRangeError);
      expect(() => provider.localFields('UTC', ms), String(ms)).toThrow(TzRangeError);
      expect(() => provider.nextTransition('UTC', ms), String(ms)).toThrow(TzRangeError);
    }
    expect(() => provider.transitionsBetween('UTC', START - 1, inRange)).toThrow(TzRangeError);
    expect(() => provider.transitionsBetween('UTC', START, END)).toThrow(TzRangeError);
    expect(() => provider.startOfLocalDay('UTC', 1999, 12, 31)).toThrow(TzRangeError);
    expect(() => provider.startOfLocalDay('UTC', 2041, 1, 1)).toThrow(TzRangeError);
    expect(() => provider.instantsForLocal('UTC', 1999, 12, 31, 12, 0)).toThrow(TzRangeError);
    try {
      provider.offsetMinutesAt('UTC', END);
      expect.unreachable();
    } catch (error) {
      expect((error as TzError).code).toBe('tz_out_of_range');
    }
  });

  it('accepts the boundaries themselves', () => {
    expect(() => provider.offsetMinutesAt('UTC', START)).not.toThrow();
    expect(() => provider.offsetMinutesAt('UTC', END - 1)).not.toThrow();
    expect(provider.startOfLocalDay('UTC', 2000, 1, 1)).toBe(START);
    expect(provider.startOfLocalDay('UTC', 2040, 12, 31)).toBe(Date.parse('2040-12-31T00:00:00Z'));
  });
});

describe('DST and unusual offsets', () => {
  it('Pacific/Apia 2011-12-30 is a skipped date', () => {
    expect(() => provider.startOfLocalDay('Pacific/Apia', 2011, 12, 30)).toThrow(
      TzSkippedDateError,
    );
    try {
      provider.startOfLocalDay('Pacific/Apia', 2011, 12, 30);
      expect.unreachable();
    } catch (error) {
      expect((error as TzError).code).toBe('tz_skipped_date');
    }
    // The whole day does not exist: no valid instants.
    expect(provider.instantsForLocal('Pacific/Apia', 2011, 12, 30, 12, 0)).toEqual([]);
    // Surrounding days are fine.
    expect(provider.startOfLocalDay('Pacific/Apia', 2011, 12, 29)).toBe(
      Date.parse('2011-12-29T10:00:00Z'),
    );
    expect(provider.startOfLocalDay('Pacific/Apia', 2011, 12, 31)).toBe(
      Date.parse('2011-12-30T10:00:00Z'),
    );
  });

  it('Australia/Lord_Howe has a 30-minute DST shift', () => {
    // Southern-hemisphere summer (DST): +11:00; winter (standard): +10:30.
    expect(
      provider.offsetMinutesAt('Australia/Lord_Howe', Date.parse('2026-01-15T12:00:00Z')),
    ).toBe(660);
    expect(
      provider.offsetMinutesAt('Australia/Lord_Howe', Date.parse('2026-07-15T12:00:00Z')),
    ).toBe(630);
    // 30-minute gap on 2027-10-03 02:15 local.
    expect(provider.instantsForLocal('Australia/Lord_Howe', 2027, 10, 3, 2, 15)).toEqual([]);
  });

  it('Asia/Kathmandu is +05:45 (345 minutes)', () => {
    expect(provider.offsetMinutesAt('Asia/Kathmandu', Date.parse('2026-06-01T12:00:00Z'))).toBe(
      345,
    );
    const lf = provider.localFields('Asia/Kathmandu', Date.parse('2026-12-07T15:00:00Z'));
    expect(lf.hour).toBe(20);
    expect(lf.minute).toBe(45);
    expect(lf.offsetMinutes).toBe(345);
  });

  it('instantsForLocal returns [], [a] or [a, b] with fold ascending', () => {
    expect(provider.instantsForLocal('America/Los_Angeles', 2027, 3, 14, 2, 30)).toEqual([]); // gap
    expect(provider.instantsForLocal('America/Los_Angeles', 2027, 6, 1, 9, 0)).toEqual([
      Date.parse('2027-06-01T16:00:00Z'),
    ]); // normal
    const fold = provider.instantsForLocal('America/Los_Angeles', 2027, 11, 7, 1, 30);
    expect(fold).toEqual([Date.parse('2027-11-07T08:30:00Z'), Date.parse('2027-11-07T09:30:00Z')]);
    expect(fold[0] as number).toBeLessThan(fold[1] as number);
  });

  it('startOfLocalDay handles a midnight gap and a fold day', () => {
    // Asia/Beirut 2027-03-28: DST starts at midnight (00:00 -> 01:00), so the
    // first valid instant of the day is the transition instant itself.
    expect(provider.startOfLocalDay('Asia/Beirut', 2027, 3, 28)).toBe(
      Date.parse('2027-03-27T22:00:00Z'),
    );
    // Pacific/Chatham 2027-04-04 is a fold day, but midnight is unaffected:
    // 00:00 local at +13:45.
    expect(provider.startOfLocalDay('Pacific/Chatham', 2027, 4, 4)).toBe(
      Date.parse('2027-04-03T10:15:00Z'),
    );
    expect(provider.startOfLocalDay('America/Los_Angeles', 2027, 3, 14)).toBe(
      Date.parse('2027-03-14T08:00:00Z'),
    );
  });
});

describe('transitions', () => {
  it('nextTransition finds the transition at or after an instant', () => {
    const at = Date.parse('2027-03-14T10:00:00Z');
    expect(provider.nextTransition('America/Los_Angeles', at)).toEqual({
      at,
      offsetBefore: -480,
      offsetAfter: -420,
    });
    // Just before the transition.
    expect(provider.nextTransition('America/Los_Angeles', at - 1)).toEqual({
      at,
      offsetBefore: -480,
      offsetAfter: -420,
    });
  });

  it('transitionsBetween is half-open [start, end)', () => {
    const start = Date.parse('2026-01-01T00:00:00Z');
    const end = Date.parse('2027-01-01T00:00:00Z');
    const transitions = provider.transitionsBetween('Europe/London', start, end);
    expect(transitions.map((t) => t.at)).toEqual([
      Date.parse('2026-03-29T01:00:00Z'),
      Date.parse('2026-10-25T01:00:00Z'),
    ]);
    // End-exclusive: a transition exactly at end is not included.
    expect(
      provider.transitionsBetween('Europe/London', start, Date.parse('2026-03-29T01:00:00Z')),
    ).toEqual([]);
    expect(() => provider.transitionsBetween('UTC', end, start)).toThrow(RangeError);
  });

  it('UTC has no transitions', () => {
    expect(provider.nextTransition('UTC', START)).toBeNull();
    expect(provider.transitionsBetween('UTC', START, END - 1)).toEqual([]);
  });
});

describe('property: localFields round-trips through instantsForLocal', () => {
  it('for random zones and minute-aligned instants in range, ms is among the instants', () => {
    const zones = provider.zoneIds();
    fc.assert(
      fc.property(
        fc.constantFrom(...zones),
        fc.integer({ min: 0, max: Math.floor((END - START) / 60_000) - 1 }),
        (zone, minuteIndex) => {
          const ms = START + minuteIndex * 60_000;
          const lf = provider.localFields(zone, ms);
          expect(lf.second).toBe(0);
          const instants = provider.instantsForLocal(
            zone,
            lf.year,
            lf.month,
            lf.day,
            lf.hour,
            lf.minute,
          );
          expect(instants.length).toBeGreaterThan(0);
          return instants.includes(ms);
        },
      ),
      { numRuns: 500 },
    );
  });
});

describe('micro-benchmark (informational)', () => {
  it('10,000 localFields calls', () => {
    const zones = provider.zoneIds();
    const ms = START + 123_456_789;
    const start = performance.now();
    for (let i = 0; i < 10_000; i++) {
      provider.localFields(zones[i % zones.length] as string, ms + i * 60_000);
    }
    const elapsedMs = performance.now() - start;
    console.info(`localFields: ${((elapsedMs * 1e6) / 10_000).toFixed(0)} ns/op over 10,000 calls`);
    expect(elapsedMs).toBeLessThan(30_000); // generous sanity bound, not a perf gate
  });
});
