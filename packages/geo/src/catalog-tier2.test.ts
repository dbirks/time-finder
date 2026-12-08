/**
 * Lazy tier-2 merge (apps/web loads data/cities-more.json on idle/first keystroke
 * and pushes it through `catalog.addCities`). Uses the real generated data files
 * so a schema drift in tier 2 breaks here rather than in the browser.
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import type { City } from './catalog';
import { createCatalog } from './catalog';

function load(name: string): City[] {
  const p = fileURLToPath(new URL(`../data/${name}`, import.meta.url));
  return JSON.parse(readFileSync(p, 'utf8')) as City[];
}

const tier1 = load('cities.json');
const tier2 = load('cities-more.json');

/** Zone ids the app would pass (a superset is fine for these assertions). */
const zoneIds = [...new Set([...tier1, ...tier2].map((c) => c.timeZone))];

function idsOf(results: { id: string }[]): string[] {
  return results.map((r) => r.id);
}

const PORTLAND_ID = '5746545'; // Portland, Oregon, US — tier 2 only

describe('catalog.addCities (tier-2 lazy merge)', () => {
  it('ships Portland in tier 2 only', () => {
    expect(tier1.some((c) => c.id === PORTLAND_ID)).toBe(false);
    expect(tier2.some((c) => c.id === PORTLAND_ID)).toBe(true);
  });

  it('finds tier-1 cities before the merge and tier-2 cities after it', () => {
    const catalog = createCatalog(tier1, zoneIds);
    expect(idsOf(catalog.search('portland', 50))).not.toContain(PORTLAND_ID);
    expect(idsOf(catalog.search('tokyo', 50))).toContain('1850147'); // Tokyo, tier 1

    expect(catalog.addCities(tier2)).toBe(tier2.length);

    const results = catalog.search('portland', 50);
    expect(idsOf(results)).toContain(PORTLAND_ID);
    const portland = results.find((r) => r.id === PORTLAND_ID);
    expect(portland).toMatchObject({
      kind: 'city',
      timeZone: 'America/Los_Angeles',
      label: 'Portland',
    });
    expect(portland?.detail).toContain('Oregon');
    // Tier-1 results keep working after the merge.
    expect(idsOf(catalog.search('tokyo', 50))).toContain('1850147');
  });

  it('is idempotent by id and leaves the first tier untouched on repeats', () => {
    const catalog = createCatalog(tier1, zoneIds);
    expect(catalog.addCities(tier2)).toBe(tier2.length);
    expect(catalog.addCities(tier2)).toBe(0);
    expect(catalog.addCities(tier1)).toBe(0);
    expect(idsOf(catalog.search('portland', 50))).toContain(PORTLAND_ID);
  });

  it('exposes merged cities through byId and citiesInZone', () => {
    const catalog = createCatalog([], zoneIds);
    catalog.addCities(tier2);
    expect(catalog.byId(PORTLAND_ID)?.name).toBe('Portland');
    expect(catalog.citiesInZone('America/Los_Angeles').some((c) => c.id === PORTLAND_ID)).toBe(
      true,
    );
  });

  it('ignores malformed input', () => {
    const catalog = createCatalog(tier1, zoneIds);
    expect(catalog.addCities(undefined as unknown as City[])).toBe(0);
    expect(catalog.addCities([null as unknown as City, tier2[0]!])).toBe(1);
  });
});
