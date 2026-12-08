import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import type { City } from './catalog';
import { createCatalog } from './catalog';

// Load the real bundled catalog. readFileSync keeps tsc happy regardless of
// import-attribute support for JSON modules.
const dataPath = fileURLToPath(new URL('../data/cities.json', import.meta.url));
const realCities = JSON.parse(readFileSync(dataPath, 'utf8')) as City[];

const zoneIds = [
  'Asia/Kolkata',
  'Asia/Shanghai',
  'America/New_York',
  'America/Los_Angeles',
  'Europe/London',
  'Pacific/Chatham',
];

const realCatalog = createCatalog(realCities, zoneIds);

function idsOf(results: { id: string }[]): string[] {
  return results.map((r) => r.id);
}

describe('createCatalog: real data', () => {
  it('finds Kolkata by name and suppresses the redundant zone result', () => {
    const results = realCatalog.search('kolkata');
    expect(results.length).toBeGreaterThan(0);
    expect(results[0]?.kind).toBe('city');
    const kolkata = results[0];
    if (kolkata?.kind !== 'city') throw new Error('expected city result');
    expect(kolkata.city.name).toBe('Kolkata');
    expect(kolkata.detail).toContain('India');
    expect(kolkata.detail).toContain('Asia/Kolkata');
    // Same exact zone score as the city -> zone suppressed for non-IANA query.
    expect(results.some((r) => r.kind === 'zone')).toBe(false);
  });

  it('finds Kolkata via the alternate name "Calcutta"', () => {
    const results = realCatalog.search('calcutta');
    expect(idsOf(results)).toContain('1275004'); // Kolkata carries "Calcutta" as an alt name
  });

  it('finds New York City; the zone result is suppressed by the admin1 exact match rule', () => {
    const results = realCatalog.search('new york');
    expect(idsOf(results)).toContain('5128581'); // New York City
    expect(results.some((r) => r.kind === 'city' && r.timeZone === 'America/New_York')).toBe(true);
    // Cities whose admin1 is exactly "New York" score 4 (exact), same as the
    // zone id match, so per spec the zone result is suppressed for this
    // non-IANA query.
    expect(results.some((r) => r.kind === 'zone')).toBe(false);
  });

  it('finds Sao Paulo despite the diacritic-free stored name', () => {
    const results = realCatalog.search('sao paulo');
    expect(results.length).toBeGreaterThan(0);
    expect(results[0]?.kind).toBe('city');
    if (results[0]?.kind !== 'city') throw new Error('expected city result');
    expect(results[0].label.toLowerCase()).toBe('sao paulo');
  });

  it('finds St. John\'s from "st johns" (punctuation collapse)', () => {
    const results = realCatalog.search('st johns');
    expect(results.length).toBeGreaterThan(0);
    expect(results[0]?.kind).toBe('city');
    if (results[0]?.kind !== 'city') throw new Error('expected city result');
    expect(results[0].label).toBe("St. John's");
    expect(results[0].detail).toContain('America/St_Johns');
  });

  it('finds Kathmandu', () => {
    const results = realCatalog.search('kathmandu');
    expect(results.length).toBeGreaterThan(0);
    expect(results[0]?.kind).toBe('city');
    if (results[0]?.kind !== 'city') throw new Error('expected city result');
    expect(results[0].label).toBe('Kathmandu');
  });

  it('ranks zone results first for IANA-style queries', () => {
    const results = realCatalog.search('America/Los_Angeles');
    expect(results.length).toBeGreaterThan(0);
    expect(results[0]).toMatchObject({ kind: 'zone', id: 'America/Los_Angeles' });
  });

  it('returns zone-only results when a zone has no cities in the catalog', () => {
    const results = realCatalog.search('chatham');
    const zone = results.find((r) => r.kind === 'zone');
    expect(zone).toMatchObject({ kind: 'zone', id: 'Pacific/Chatham', label: 'Chatham' });
  });

  it('returns [] and never throws for junk input', () => {
    expect(realCatalog.search('<script>')).toEqual([]);
    expect(realCatalog.search('   ')).toEqual([]);
    expect(realCatalog.search('')).toEqual([]);
  });

  it('honours the default limit of 8 and the max of 50', () => {
    expect(realCatalog.search('a').length).toBeLessThanOrEqual(8);
    expect(realCatalog.search('a', 3).length).toBeLessThanOrEqual(3);
    expect(realCatalog.search('a', 9999).length).toBeLessThanOrEqual(50);
  });

  it('supports byId and citiesInZone', () => {
    expect(realCatalog.byId('1796236')?.name).toBe('Shanghai');
    expect(realCatalog.byId('nope')).toBeUndefined();
    const mumbai = realCatalog.citiesInZone('Asia/Kolkata');
    expect(mumbai.some((c) => c.name === 'Mumbai')).toBe(true);
    expect(realCatalog.citiesInZone('Nowhere/Zone')).toEqual([]);
  });

  it('is fast enough: median of 50 searches under 5 ms', () => {
    const queries = ['kolkata', 'new york', 'sao paulo', 'sha', 'l', 'a', 'london', 'ameri'];
    // Warm up.
    for (const q of queries) realCatalog.search(q);
    const times: number[] = [];
    for (let i = 0; i < 50; i++) {
      const q = queries[i % queries.length] ?? 'a';
      const t0 = performance.now();
      realCatalog.search(q);
      times.push(performance.now() - t0);
    }
    times.sort((a, b) => a - b);
    const median = times[Math.floor(times.length / 2)] ?? Infinity;
    expect(median).toBeLessThan(5);
  });
});

// The bundled GeoNames extract is population-filtered and contains no
// "Portland" and only one "London", so same-name disambiguation is exercised
// with a small synthetic catalog instead.
const syntheticCities: City[] = [
  {
    id: 'p-or',
    name: 'Portland',
    asciiName: 'Portland',
    admin1: 'Oregon',
    countryCode: 'US',
    country: 'United States',
    timeZone: 'America/Los_Angeles',
    lat: 45.52,
    lon: -122.68,
    population: 652_503,
  },
  {
    id: 'p-me',
    name: 'Portland',
    asciiName: 'Portland',
    admin1: 'Maine',
    countryCode: 'US',
    country: 'United States',
    timeZone: 'America/New_York',
    lat: 43.66,
    lon: -70.26,
    population: 66_318,
  },
  {
    id: 'l-gb',
    name: 'London',
    asciiName: 'London',
    admin1: 'England',
    countryCode: 'GB',
    country: 'United Kingdom',
    timeZone: 'Europe/London',
    lat: 51.51,
    lon: -0.13,
    population: 9_787_426,
  },
  {
    id: 'l-ca',
    name: 'London',
    asciiName: 'London',
    admin1: 'Ontario',
    countryCode: 'CA',
    country: 'Canada',
    timeZone: 'America/Toronto',
    lat: 42.98,
    lon: -81.25,
    population: 543_000,
  },
];
const synthetic = createCatalog(syntheticCities, ['America/New_York', 'Europe/London']);

describe('createCatalog: same-name disambiguation (synthetic)', () => {
  it('distinguishes Portland US-OR from Portland US-ME via detail', () => {
    const results = synthetic.search('portland');
    expect(results).toHaveLength(2);
    expect(idsOf(results)).toEqual(['p-or', 'p-me']); // population desc
    const details = new Set(results.map((r) => (r.kind === 'city' ? r.detail : '')));
    expect(details.size).toBe(2);
    expect(results[0]).toMatchObject({
      kind: 'city',
      detail: 'Oregon, United States · America/Los_Angeles',
    });
    expect(results[1]).toMatchObject({
      kind: 'city',
      detail: 'Maine, United States · America/New_York',
    });
  });

  it('distinguishes London GB from London CA and prefers population order', () => {
    const results = synthetic.search('london');
    expect(idsOf(results)).toEqual(['l-gb', 'l-ca']);
    expect(results[0]).toMatchObject({
      kind: 'city',
      detail: 'England, United Kingdom · Europe/London',
    });
  });

  it('surfaces a zone result when it outscores the cities in that zone', () => {
    // Query matches zone id exactly; no city matches "america/new york" text.
    const results = synthetic.search('America/New_York');
    expect(results[0]).toMatchObject({ kind: 'zone', id: 'America/New_York', label: 'New York' });
  });

  it('surfaces a zone result for a non-IANA query when no city matches the zone', () => {
    const catalog = createCatalog(syntheticCities, ['America/Toronto']);
    const results = catalog.search('toronto');
    expect(results[0]).toMatchObject({ kind: 'zone', id: 'America/Toronto', label: 'Toronto' });
  });

  it('omits empty admin1 from the detail', () => {
    const noAdmin = createCatalog(
      [
        {
          ...syntheticCities[0]!,
          admin1: '',
        },
      ],
      [],
    );
    const results = noAdmin.search('portland');
    expect(results[0]).toMatchObject({
      kind: 'city',
      detail: 'United States · America/Los_Angeles',
    });
  });
});

describe('createCatalog: robustness', () => {
  it('never throws on arbitrary string input (fuzz)', () => {
    fc.assert(
      fc.property(fc.string(), fc.string(), (q1, q2) => {
        for (const q of [q1, q2, '', '   ', '<script>', 'a/b/../..']) {
          const results = realCatalog.search(q);
          expect(Array.isArray(results)).toBe(true);
          expect(results.length).toBeLessThanOrEqual(8);
        }
      }),
      { numRuns: 200 },
    );
  });
});
