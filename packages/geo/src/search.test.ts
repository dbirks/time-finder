import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { createCatalog, type City } from './catalog';
import type { SearchHit, SearchTzProvider } from './search';
import { createZoneSearch } from './search';
import type { Country, ZoneNames } from './zones';
import { createZoneNames } from './zones';

// Real bundled data, loaded the way catalog.test.ts does it.
function load<T>(file: string): T {
  const path = fileURLToPath(new URL(`../data/${file}`, import.meta.url));
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

const cities = load<City[]>('cities.json');
const zoneData = load<ZoneNames>('zone-names.json');
const countries = load<Country[]>('countries.json');

const names = createZoneNames(zoneData, countries);
const zoneIds = Object.keys(zoneData.zones).sort();
const catalog = createCatalog(cities, zoneIds);

/**
 * Stub TzProvider: standard offsets come from the generated data, DST is
 * decided by hemisphere and month (good enough for the two instants used
 * here, and it keeps geo free of a dependency on @time-finder/timezones).
 */
const SOUTHERN = new Set([
  'AU',
  'NZ',
  'CL',
  'AR',
  'UY',
  'PY',
  'BO',
  'TF',
  'AQ',
  'SB',
  'FJ',
  'NC',
  'NF',
  'TV',
  'VU',
]);

function monthOf(ms: number): number {
  // Days since the epoch -> month, without a host-Intl dependency.
  const days = Math.floor(ms / 86_400_000);
  let y = 1970;
  let d = days;
  for (;;) {
    const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    const len = leap ? 366 : 365;
    if (d < len) break;
    d -= len;
    y += 1;
  }
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const lengths = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let month = 0;
  while (month < 12 && d >= lengths[month]!) {
    d -= lengths[month]!;
    month += 1;
  }
  return month + 1;
}

function makeTz(): SearchTzProvider {
  const offsets = new Map<string, number>();
  return {
    zoneIds(): readonly string[] {
      return zoneIds;
    },
    offsetMinutesAt(zone: string, ms: number): number {
      const cached = offsets.get(`${zone}#${ms}`);
      if (cached !== undefined) return cached;
      const entry = zoneData.zones[zone];
      if (entry === undefined) throw new Error(`Unknown time zone: ${zone}`);
      if (entry.dst === null) {
        offsets.set(`${zone}#${ms}`, entry.std.offset);
        return entry.std.offset;
      }
      const month = monthOf(ms);
      const southern = entry.countries.some((c) => SOUTHERN.has(c));
      const active = southern ? month >= 10 || month <= 4 : month >= 4 && month <= 10;
      const value = active ? entry.dst.offset : entry.std.offset;
      offsets.set(`${zone}#${ms}`, value);
      return value;
    },
  };
}

/** 2026-12-07 17:00Z = noon in New York: northern winter. */
const WINTER = Date.UTC(2026, 11, 7, 17, 0, 0);
/** 2026-07-15 16:00Z = noon in New York: northern summer. */
const SUMMER = Date.UTC(2026, 6, 15, 16, 0, 0);

function search(instantMs: number) {
  return createZoneSearch({ catalog, names, tz: makeTz(), instantMs });
}

const winter = search(WINTER);

function kinds(result: { groups: { codes: SearchHit[]; places: SearchHit[] } }): string[] {
  return [...result.groups.codes, ...result.groups.places].map((h) => h.kind);
}

function zonesOf(result: { groups: { codes: SearchHit[]; places: SearchHit[] } }): string[] {
  return [...result.groups.codes, ...result.groups.places].flatMap((h) =>
    h.kind === 'country' ? h.zones.map((z) => z.timeZone) : [h.timeZone],
  );
}

describe('createZoneSearch: codes', () => {
  it('IST leads with every meaning, most used first, in-use before out-of-use', () => {
    const r = winter.search('IST');
    expect(r.order).toBe('codes-first');
    expect(r.groups.codes.map((h) => (h.kind === 'code' ? h.timeZone : h.kind))).toEqual([
      'Asia/Kolkata',
      'Asia/Jerusalem',
      'Europe/Dublin',
      ...r.groups.codes.slice(3).map((h) => (h.kind === 'code' ? h.timeZone : h.kind)),
    ]);
    const [kolkata, jerusalem, dublin] = r.groups.codes;
    expect(kolkata?.kind).toBe('code');
    expect(jerusalem?.kind).toBe('code');
    expect(dublin?.kind).toBe('code');
    if (kolkata?.kind !== 'code' || jerusalem?.kind !== 'code' || dublin?.kind !== 'code') {
      throw new Error('expected code hits');
    }
    expect(kolkata.code).toBe('IST');
    expect(kolkata.inUse).toBe(true);
    expect(kolkata.title).toBe('IST · India Standard Time');
    expect(kolkata.subtitle).toBe('UTC+5:30 · Asia/Kolkata');
    expect(jerusalem.subtitle).toBe('UTC+2 · Asia/Jerusalem');
    // Dublin's IST is daylight time: not in effect in December.
    expect(dublin.inUse).toBe(false);
    expect(dublin.subtitle).toBe('Not in use on this date · GMT now (UTC+0)');
  });

  it('is case insensitive and works for a lowercase code', () => {
    const r = winter.search(' ist ');
    expect(r.order).toBe('codes-first');
    expect(r.groups.codes[0]?.kind).toBe('code');
    if (r.groups.codes[0]?.kind !== 'code') throw new Error('expected a code hit');
    expect(r.groups.codes[0].timeZone).toBe('Asia/Kolkata');
  });

  it('pst leads with Los Angeles (the CLDR short-named zone), not Manila', () => {
    const r = winter.search('pst');
    expect(r.order).toBe('codes-first');
    const first = r.groups.codes[0];
    expect(first?.kind).toBe('code');
    if (first?.kind !== 'code') throw new Error('expected a code hit');
    expect(first.timeZone).toBe('America/Los_Angeles');
    const zones = r.groups.codes
      .filter((h): h is Extract<SearchHit, { kind: 'code' }> => h.kind === 'code')
      .map((h) => h.timeZone);
    expect(zones).toContain('Asia/Manila');
    expect(zones.indexOf('Asia/Manila')).toBeGreaterThan(zones.indexOf('America/Los_Angeles'));
  });

  it('cst keeps CLDR short-named America_Central zones ahead of China', () => {
    const r = winter.search('cst');
    expect(r.order).toBe('codes-first');
    const codes = r.groups.codes.filter(
      (h): h is Extract<SearchHit, { kind: 'code' }> => h.kind === 'code',
    );
    expect(codes.length).toBeGreaterThan(1);
    const first = codes[0];
    if (first === undefined) throw new Error('expected code hits');
    expect(zoneData.zones[first.timeZone]?.std.cldrShort).toBe(true);
    const index = (zone: string) => codes.findIndex((h) => h.timeZone === zone);
    if (index('Asia/Shanghai') !== -1 && index('America/Chicago') !== -1) {
      expect(index('Asia/Shanghai')).toBeGreaterThan(index('America/Chicago'));
    }
  });

  it('est leads with New York and gmt with London', () => {
    for (const [query, zone] of [
      ['est', 'America/New_York'],
      ['gmt', 'Europe/London'],
    ] as const) {
      const first = winter.search(query).groups.codes[0];
      expect(first?.kind).toBe('code');
      if (first?.kind !== 'code') throw new Error('expected a code hit');
      expect(first.timeZone).toBe(zone);
    }
  });

  it('Dublin reports IST as in use in northern summer', () => {
    const r = search(SUMMER).search('IST');
    const dublin = r.groups.codes.find((h) => h.kind === 'code' && h.timeZone === 'Europe/Dublin');
    expect(dublin?.kind).toBe('code');
    if (dublin?.kind !== 'code') throw new Error('expected Dublin');
    expect(dublin.inUse).toBe(true);
    expect(dublin.subtitle).toBe('UTC+1 · Europe/Dublin');
  });

  it('one hit per distinct code for an offset query, most populous first', () => {
    for (const q of ['+5:30', 'UTC+5:30', 'utc+5:30', 'GMT+5:30']) {
      const r = winter.search(q);
      expect(r.groups.codes.length, q).toBeGreaterThan(0);
      expect(zonesOf(r).slice(0, 1), q).toEqual(['Asia/Kolkata']);
    }
    const minus = winter.search('UTC-3');
    expect(minus.groups.codes.length).toBeGreaterThan(0);
    const alt = winter.search('\u22120300');
    expect(alt.groups.codes.length).toBe(minus.groups.codes.length);
  });

  it('+5:30 finds Kolkata', () => {
    const r = winter.search('+5:30');
    expect(zonesOf(r)).toContain('Asia/Kolkata');
  });

  it('-0300 finds America/Sao_Paulo', () => {
    const r = winter.search('-0300');
    expect(zonesOf(r)).toContain('America/Sao_Paulo');
  });

  it('offset hits carry the ADR-0007 display code: BRT, then the short offset', () => {
    const r = winter.search('-0300');
    const saoPaulo = r.groups.codes.find(
      (h): h is Extract<SearchHit, { kind: 'code' }> =>
        h.kind === 'code' && h.timeZone === 'America/Sao_Paulo',
    );
    expect(saoPaulo?.code).toBe('BRT');
    expect(saoPaulo?.subtitle).toBe('UTC\u22123 · America/Sao_Paulo');
    // Fortaleza has no tzdb or curated code: the short offset, real minus.
    const fortaleza = r.groups.codes.find(
      (h): h is Extract<SearchHit, { kind: 'code' }> =>
        h.kind === 'code' && h.timeZone === 'America/Fortaleza',
    );
    expect(fortaleza?.code).toBe('\u22123');
    expect(fortaleza?.subtitle).toBe('UTC\u22123 · America/Fortaleza');
  });

  it('curated common codes are searched (ADR-0007)', () => {
    const brt = winter.search('brt');
    expect(brt.order).toBe('codes-first');
    const first = brt.groups.codes[0];
    if (first?.kind !== 'code') throw new Error('expected a code hit');
    expect(first.timeZone).toBe('America/Sao_Paulo');
    expect(first.code).toBe('BRT');
    expect(first.inUse).toBe(true);

    const gst = winter.search('GST');
    const dubai = gst.groups.codes[0];
    if (dubai?.kind !== 'code') throw new Error('expected a code hit');
    expect(dubai.timeZone).toBe('Asia/Dubai');
    expect(dubai.code).toBe('GST');
    expect(dubai.subtitle).toBe('UTC+4 · Asia/Dubai');

    const ict = winter.search('ict');
    const bangkok = ict.groups.codes[0];
    if (bangkok?.kind !== 'code') throw new Error('expected a code hit');
    expect(bangkok.timeZone).toBe('Asia/Bangkok');
    expect(bangkok.code).toBe('ICT');
    expect(bangkok.subtitle).toBe('UTC+7 · Asia/Bangkok');
  });

  it('GMT+1 finds the zones on West Africa Time in winter', () => {
    const r = winter.search('GMT+1');
    expect(zonesOf(r)).toContain('Africa/Lagos');
  });

  it('soft zone-name matches stay behind the codes group', () => {
    const r = winter.search('istanbul');
    const trt = r.groups.codes.find((h) => h.kind === 'code' && h.timeZone === 'Europe/Istanbul');
    expect(trt?.kind).toBe('code');
    expect(r.order).toBe('places-first');
  });
});

describe('createZoneSearch: places', () => {
  it('aus ranks the country above the city and lists its zones', () => {
    const r = winter.search('aus');
    expect(r.order).toBe('places-first');
    const first = r.groups.places[0];
    expect(first?.kind).toBe('country');
    expect(first?.kind === 'country' ? first.title : '').toBe('Australia');
    if (first?.kind !== 'country') throw new Error('expected a country hit');
    expect(first.zones.length).toBeGreaterThanOrEqual(5);
    expect(first.subtitle).toContain('zones on this date · pick one');
    expect(first.zones.map((z) => z.timeZone)).toContain('Australia/Sydney');
    const titles = r.groups.places.map((h) => h.title);
    expect(titles).toContain('Austin');
  });

  it('exact country names win', () => {
    const r = winter.search('Australia');
    expect(r.groups.places[0]?.title).toBe('Australia');
  });

  it('sao paulo finds the city and ignores diacritics', () => {
    const r = winter.search('sao paulo');
    const hit = r.groups.places.find(
      (h): h is Extract<SearchHit, { kind: 'city' }> => h.kind === 'city',
    );
    expect(hit?.timeZone).toBe('America/Sao_Paulo');
    expect(hit?.title.toLowerCase().replace(/\s/g, '')).toBe('saopaulo');
    expect(hit?.subtitle).toContain('Brazil');

    const accented = winter.search('São Paulo');
    const top = accented.groups.places.find(
      (h): h is Extract<SearchHit, { kind: 'city' }> => h.kind === 'city',
    );
    expect(top?.timeZone).toBe('America/Sao_Paulo');
  });

  it('same-named cities are distinguished by their admin1', () => {
    const r = winter.search('sydney');
    const hits = r.groups.places.filter((h) => h.kind === 'city' && h.title === 'Sydney');
    expect(hits.length).toBeGreaterThanOrEqual(2);
    const subtitles = hits.map((h) => (h.kind === 'city' ? h.subtitle : ''));
    expect(new Set(subtitles).size).toBe(subtitles.length);
  });

  it('every hit carries the zone it points at', () => {
    for (const q of ['ist', 'aus', 'london', 'toku']) {
      for (const hit of [...winter.search(q).groups.codes, ...winter.search(q).groups.places]) {
        if (hit.kind === 'country') {
          for (const zone of hit.zones) expect(zone.timeZone).toContain('/');
        } else {
          expect(typeof hit.timeZone).toBe('string');
        }
        expect(hit.key.startsWith(hit.kind)).toBe(true);
      }
    }
  });

  it('Asia/Kathmandu and kolkata produce zone hits', () => {
    const r = winter.search('Asia/Kathmandu');
    const zone = r.groups.places.concat(r.groups.codes).find((h) => h.kind === 'zone');
    expect(zone?.kind).toBe('zone');
    expect(zone?.timeZone).toBe('Asia/Kathmandu');
    expect(zone?.title).toBe('Asia/Kathmandu');
    if (zone?.kind !== 'zone' || zone.offsetMinutes === undefined) {
      throw new Error('expected a zone hit with an offset');
    }
    expect(zone.offsetMinutes).toBe(345);
    expect(zone.subtitle).toContain('UTC+5:45');

    const short = winter.search('kolkata');
    expect(kinds(short)).toContain('zone');
    expect(zonesOf(short)).toContain('Asia/Kolkata');
  });

  it('a single-zone country still lists its one zone', () => {
    const r = winter.search('india');
    const country = r.groups.places.find((h) => h.kind === 'country');
    expect(country?.kind).toBe('country');
    if (country?.kind !== 'country') throw new Error('expected a country hit');
    expect(country.title).toBe('India');
    expect(country.zones.map((z) => z.timeZone)).toEqual(['Asia/Kolkata']);
  });
});

describe('createZoneSearch: robustness', () => {
  it('an empty or punctuation-only query returns nothing', () => {
    for (const q of ['', '   ', '·', '/']) {
      const r = winter.search(q);
      expect(r.groups.codes).toEqual([]);
      expect(r.groups.places).toEqual([]);
    }
  });

  it('the limit caps each group', () => {
    const r = winter.search('a', 3);
    expect(r.groups.codes.length).toBeLessThanOrEqual(3);
    expect(r.groups.places.length).toBeLessThanOrEqual(3);
  });

  it('an unparseable instant degrades instead of throwing', () => {
    const broken = createZoneSearch({ catalog, names, tz: makeTz(), instantMs: NaN });
    const r = broken.search('IST');
    expect(r.groups.codes.length).toBeGreaterThan(0);
    const first = r.groups.codes[0];
    expect(first?.kind).toBe('code');
    if (first?.kind !== 'code') throw new Error('expected a code hit');
    expect(first.inUse).toBe(false); // no offset known
    expect(first.subtitle).toContain('Asia/Kolkata');
  });

  it('a provider that always throws still answers', () => {
    const angry: SearchTzProvider = {
      zoneIds: () => zoneIds,
      offsetMinutesAt(): number {
        throw new Error('provider is having a day');
      },
    };
    const s = createZoneSearch({ catalog, names, tz: angry, instantMs: WINTER });
    expect(() => s.search('IST')).not.toThrow();
    expect(s.search('IST').groups.codes.length).toBeGreaterThan(0);
  });

  it('never throws on arbitrary input (fast-check)', () => {
    fc.assert(
      fc.property(
        fc.tuple(
          fc.string({ maxLength: 24 }),
          fc.string({ unit: 'grapheme', maxLength: 24 }),
          fc.option(fc.integer({ min: 1, max: 40 })),
        ),
        ([a, b, limit]) => {
          const inputs: string[] = [a, b, `${a}+${b}`, `${a}/${b}`, `${a}${b}`];
          for (const q of inputs) {
            const r = winter.search(q, limit ?? undefined);
            expect(r.order === 'codes-first' || r.order === 'places-first').toBe(true);
            expect(Array.isArray(r.groups.codes)).toBe(true);
            expect(Array.isArray(r.groups.places)).toBe(true);
            for (const hit of [...r.groups.codes, ...r.groups.places]) {
              expect(typeof hit.key).toBe('string');
              expect(typeof hit.title).toBe('string');
              expect(typeof hit.subtitle).toBe('string');
            }
          }
        },
      ),
      { numRuns: 200 },
    );
  });

  it('answers in well under 25 ms on the full tier-1 catalog', () => {
    // Round 19 fix #3: the old assertion took the median of 5 cold-ish rounds and
    // failed at 8 ms on a busy machine. Warm up once, then take the median of the
    // per-run medians of 7 runs; a real regression (tens of ms per query) still
    // trips the 25 ms gate.
    const queries = ['ist', 'aus', '+5:30', 'sao paulo', 'Asia/Kolkata', 'london', 'en', 'tokyo'];
    const s = winter;
    const median = (values: readonly number[]): number =>
      [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]!;
    for (const q of queries) s.search(q); // warm the offset cache and the JIT once
    const runMedians: number[] = [];
    for (let run = 0; run < 7; run += 1) {
      const durations = queries.map((q) => {
        const started = performance.now();
        s.search(q);
        return performance.now() - started;
      });
      runMedians.push(median(durations));
    }
    expect(median(runMedians)).toBeLessThan(25);
  });
});
