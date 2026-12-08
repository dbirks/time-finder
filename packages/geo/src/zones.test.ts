import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import type { Country, ZoneNames } from './zones';
import { createZoneNames } from './zones';

// Load the generated data the same way catalog.test.ts does: readFileSync
// keeps tsc happy regardless of import-attribute support for JSON modules.
function load<T>(file: string): T {
  const path = fileURLToPath(new URL(`../data/${file}`, import.meta.url));
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

const zoneNames = load<ZoneNames>('zone-names.json');
const countries = load<Country[]>('countries.json');
const api = createZoneNames(zoneNames, countries);

describe('createZoneNames: std/dst data (tzdb 2026f + CLDR)', () => {
  it('Los Angeles: PST/PDT with Pacific Standard/Daylight Time', () => {
    const la = api.info('America/Los_Angeles');
    expect(la).toBeDefined();
    expect(la?.std).toEqual({ code: 'PST', offset: -480, name: 'Pacific Standard Time' });
    expect(la?.dst).toEqual({ code: 'PDT', offset: -420, name: 'Pacific Daylight Time' });
    expect(api.label('America/Los_Angeles', false)).toEqual({
      code: 'PST',
      name: 'Pacific Standard Time',
    });
    expect(api.label('America/Los_Angeles', true)).toEqual({
      code: 'PDT',
      name: 'Pacific Daylight Time',
    });
  });

  it('Kolkata: IST India Standard Time with no DST', () => {
    const kk = api.info('Asia/Kolkata');
    expect(kk?.std).toEqual({ code: 'IST', offset: 330, name: 'India Standard Time' });
    expect(kk?.dst).toBeNull();
    expect(kk?.metazone).toBe('India');
    expect(api.label('Asia/Kolkata', false)).toEqual({ code: 'IST', name: 'India Standard Time' });
  });

  it('Jerusalem: IST/IDT Israel Standard/Daylight Time', () => {
    const je = api.info('Asia/Jerusalem');
    expect(je?.std).toEqual({ code: 'IST', offset: 120, name: 'Israel Standard Time' });
    expect(je?.dst).toEqual({ code: 'IDT', offset: 180, name: 'Israel Daylight Time' });
    expect(api.label('Asia/Jerusalem', true)).toEqual({
      code: 'IDT',
      name: 'Israel Daylight Time',
    });
  });

  it('Dublin: tzdb negative DST — std GMT, dst IST (data as generated)', () => {
    // tzdb implements Irish winter time as *negative* DST: at 2026-01-15 the
    // abbreviation is GMT with dst() = -3600, and at 2026-07-15 it is IST
    // with dst() = 0. The generator's rule is "std = the state with the
    // smaller offset" (winter/standard time in every current zone), so Dublin
    // comes out std GMT/0 and dst IST/+60 — the caller's isDst computation
    // (offset != std.offset) then labels winter GMT and summer IST correctly.
    const du = api.info('Europe/Dublin');
    expect(du?.std).toEqual({ code: 'GMT', offset: 0, name: 'Greenwich Mean Time' });
    expect(du?.dst).toEqual({ code: 'IST', offset: 60, name: 'Irish Standard Time' });
    expect(api.label('Europe/Dublin', false)).toEqual({
      code: 'GMT',
      name: 'Greenwich Mean Time',
    });
    expect(api.label('Europe/Dublin', true)).toEqual({ code: 'IST', name: 'Irish Standard Time' });
  });

  it('Kathmandu: numeric abbreviation -> null code, UTC+5:45 label', () => {
    const km = api.info('Asia/Kathmandu');
    expect(km?.std.code).toBeNull();
    expect(km?.std.offset).toBe(345);
    expect(km?.std.name).toBe('Nepal Time');
    expect(api.label('Asia/Kathmandu', false)).toEqual({ code: 'UTC+5:45', name: 'Nepal Time' });
    // Half-hour and quarter-hour shapes in the fallback renderer.
    expect((api.info('Pacific/Chatham')?.std.offset ?? 0) % 60).toBe(45);
  });

  it('UTC has its own CLDR zone-section name and no countries', () => {
    expect(api.info('UTC')?.std).toEqual({
      code: 'UTC',
      offset: 0,
      name: 'Coordinated Universal Time',
    });
    expect(api.info('UTC')?.countries).toEqual([]);
  });

  it('unknown zone falls back to the city part of the id', () => {
    expect(api.label('Nowhere/Nope', false)).toEqual({ code: 'Nope', name: 'Nope' });
    expect(api.info('Nowhere/Nope')).toBeUndefined();
  });
});

describe('createZoneNames: byCode (ambiguous codes)', () => {
  it('IST lists every meaning, most populous first', () => {
    const hits = api.byCode('IST');
    expect(hits.length).toBeGreaterThanOrEqual(3);
    // Handoff: IST -> India, then Israel, then Irish summer time. Popularity
    // order from the catalog: Kolkata (147.9M) > Dublin (1.0M) > Jerusalem.
    expect(hits[0]?.zone).toBe('Asia/Kolkata');
    expect(hits[0]?.isDst).toBe(false);
    expect(hits.map((h) => h.zone)).toEqual(['Asia/Kolkata', 'Europe/Dublin', 'Asia/Jerusalem']);
    const dublin = hits.find((h) => h.zone === 'Europe/Dublin');
    expect(dublin?.isDst).toBe(true);
    expect(dublin?.name).toBe('Irish Standard Time');
  });

  it('unknown code returns no hits', () => {
    expect(api.byCode('ZZZ')).toEqual([]);
  });
});

describe('createZoneNames: countries', () => {
  it('AU has its zones with Sydney (biggest catalog city) first', () => {
    const au = api.country('AU');
    expect(au).toBeDefined();
    expect(au?.name).toBe('Australia');
    expect(au?.zones.length).toBeGreaterThanOrEqual(5);
    expect(au?.zones[0]).toBe('Australia/Sydney');
    // Primary-country attribution: Tokyo is JP-only (the zone1970.tab JP,AU
    // row is the Eyre Bird Observatory curio), Asia/Singapore is SG-only.
    expect(au?.zones).not.toContain('Asia/Tokyo');
    expect(api.country('JP')?.zones).toContain('Asia/Tokyo');
  });

  it('looks up by code or name, case-insensitively', () => {
    expect(api.country('au')?.code).toBe('AU');
    expect(api.country('Australia')?.code).toBe('AU');
    expect(api.country('XX')).toBeUndefined();
    expect(api.country('')).toBeUndefined();
  });

  it('countries are sorted by name', () => {
    const names = api.countries().map((c) => c.name);
    expect([...names].sort()).toEqual(names);
  });
});

describe('createZoneNames: representative', () => {
  const stdOffset = (zone: string): number => api.info(zone)?.std.offset ?? 0;

  it('New York represents -300 when not DST', () => {
    expect(
      api.representative(
        -300,
        () => false,
        (zone) => (zone === 'America/New_York' ? -300 : stdOffset(zone)),
      ),
    ).toBe('America/New_York');
  });

  it('prefers the handoff list over population', () => {
    // +540: Tokyo is on the preferred list; Asia/Shanghai etc. follow the list.
    expect(api.representative(540, () => false, stdOffset)).toBe('Asia/Tokyo');
    // +330: only Kolkata among the preferred list.
    expect(api.representative(330, () => false, stdOffset)).toBe('Asia/Kolkata');
    // 0: London precedes Reykjavik/Algiers by population anyway, but the
    // preferred list decides: Europe/London is first at offset 0.
    expect(api.representative(0, () => false, stdOffset)).toBe('Europe/London');
  });

  it('falls back to a DST match when nothing is on standard time', () => {
    // -300 in July: New York is on EDT, Chicago on CDT. Neither is on its
    // std offset, so pass 2 picks the most populous exact match (New York).
    expect(
      api.representative(
        -300,
        () => true,
        (zone) =>
          zone === 'America/New_York' || zone === 'America/Chicago' ? -300 : stdOffset(zone),
      ),
    ).toBe('America/New_York');
  });

  it('no zone at the offset -> undefined', () => {
    expect(api.representative(99999, () => false, stdOffset)).toBeUndefined();
  });
});
