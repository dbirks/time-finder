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
    expect(la?.std).toEqual({
      code: 'PST',
      offset: -480,
      name: 'Pacific Standard Time',
      cldrShort: true,
    });
    expect(la?.dst).toEqual({
      code: 'PDT',
      offset: -420,
      name: 'Pacific Daylight Time',
      cldrShort: true,
    });
    expect(api.label('America/Los_Angeles', false)).toEqual({
      code: 'PST',
      name: 'Pacific Standard Time',
      short: 'Pacific',
    });
    expect(api.label('America/Los_Angeles', true)).toEqual({
      code: 'PDT',
      name: 'Pacific Daylight Time',
      short: 'Pacific',
    });
  });

  it('Kolkata: IST India Standard Time with no DST', () => {
    const kk = api.info('Asia/Kolkata');
    expect(kk?.std).toEqual({
      code: 'IST',
      offset: 330,
      name: 'India Standard Time',
      cldrShort: false,
    });
    expect(kk?.dst).toBeNull();
    expect(kk?.metazone).toBe('India');
    expect(api.label('Asia/Kolkata', false)).toEqual({
      code: 'IST',
      name: 'India Standard Time',
      short: 'India',
    });
  });

  it('Jerusalem: IST/IDT Israel Standard/Daylight Time', () => {
    const je = api.info('Asia/Jerusalem');
    expect(je?.std).toEqual({
      code: 'IST',
      offset: 120,
      name: 'Israel Standard Time',
      cldrShort: false,
    });
    expect(je?.dst).toEqual({
      code: 'IDT',
      offset: 180,
      name: 'Israel Daylight Time',
      cldrShort: false,
    });
    expect(api.label('Asia/Jerusalem', true)).toEqual({
      code: 'IDT',
      name: 'Israel Daylight Time',
      short: 'Israel',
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
    expect(du?.std).toEqual({
      code: 'GMT',
      offset: 0,
      name: 'Greenwich Mean Time',
      cldrShort: true,
    });
    expect(du?.dst).toEqual({
      code: 'IST',
      offset: 60,
      name: 'Irish Standard Time',
      cldrShort: false,
    });
    expect(api.label('Europe/Dublin', false)).toEqual({
      code: 'GMT',
      name: 'Greenwich Mean Time',
      short: 'Greenwich',
    });
    expect(api.label('Europe/Dublin', true)).toEqual({
      code: 'IST',
      name: 'Irish Standard Time',
      short: 'Irish',
    });
  });

  it('Kathmandu: numeric abbreviation -> null code, UTC+5:45 label', () => {
    const km = api.info('Asia/Kathmandu');
    expect(km?.std.code).toBeNull();
    expect(km?.std.offset).toBe(345);
    expect(km?.std.name).toBe('Nepal Time');
    expect(api.label('Asia/Kathmandu', false)).toEqual({
      code: 'UTC+5:45',
      name: 'Nepal Time',
      short: 'Nepal',
    });
    // Half-hour and quarter-hour shapes in the fallback renderer.
    expect((api.info('Pacific/Chatham')?.std.offset ?? 0) % 60).toBe(45);
  });

  it('UTC has its own CLDR zone-section name and no countries', () => {
    expect(api.info('UTC')?.std).toEqual({
      code: 'UTC',
      offset: 0,
      name: 'Coordinated Universal Time',
      cldrShort: false,
    });
    expect(api.info('UTC')?.countries).toEqual([]);
  });

  it('unknown zone falls back to the city part of the id', () => {
    expect(api.label('Nowhere/Nope', false)).toEqual({ code: 'Nope', name: 'Nope', short: 'Nope' });
    expect(api.info('Nowhere/Nope')).toBeUndefined();
  });

  it('short strips time-kind words in std and dst (winter/summer pairs)', () => {
    expect(api.label('America/New_York', false).short).toBe('Eastern');
    expect(api.label('America/New_York', true).short).toBe('Eastern');
    expect(api.label('Europe/Berlin', false).short).toBe('Central Europe');
    expect(api.label('Europe/Berlin', true).short).toBe('Central Europe');
    expect(api.label('Europe/London', false).short).toBe('Greenwich');
    expect(api.label('Europe/London', true).short).toBe('British');
  });

  it('short covers the prototype zones (chips "EST Eastern", "PST Pacific", "IST India")', () => {
    expect(api.label('America/Los_Angeles', false).short).toBe('Pacific');
    expect(api.label('Asia/Kolkata', false).short).toBe('India');
    expect(api.label('Asia/Dubai', false).short).toBe('Gulf');
    expect(api.label('America/Sao_Paulo', false).short).toBe('Brasilia');
    expect(api.label('Asia/Kathmandu', false).short).toBe('Nepal');
    expect(api.label('Pacific/Chatham', false).short).toBe('Chatham');
    expect(api.label('Pacific/Chatham', true).short).toBe('Chatham');
    expect(api.label('Australia/Lord_Howe', false).short).toBe('Lord Howe');
    expect(api.label('Australia/Lord_Howe', true).short).toBe('Lord Howe');
  });

  it('short falls back without a CLDR name: exemplar, then country, then id tail', () => {
    // Pacific/Chuuk: no name, has exemplar.
    expect(api.label('Pacific/Chuuk', false).short).toBe('Chuuk');
    // Antarctica/Palmer: no name, no metazone, exemplar city.
    expect(api.info('Antarctica/Palmer')?.metazone).toBeNull();
    expect(api.label('Antarctica/Palmer', false).short).toBe('Palmer Land');
    // Asia/Amman: no name, no metazone, no exemplar -> first country's name.
    expect(api.info('Asia/Amman')?.metazone).toBeNull();
    expect(api.label('Asia/Amman', false).short).toBe('Jordan');
    // Asia/Damascus likewise.
    expect(api.label('Asia/Damascus', false).short).toBe('Syria');
  });

  it('UTC keeps its section name', () => {
    expect(api.label('UTC', false)).toEqual({
      code: 'UTC',
      name: 'Coordinated Universal Time',
      short: 'Coordinated Universal',
    });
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

  it('cldrShort marks the CLDR English short metazone name (data shape)', () => {
    // PST: Los Angeles carries America_Pacific's CLDR short name; Manila
    // (metazone "Philippines", no CLDR short name) does not.
    expect(api.info('America/Los_Angeles')?.std.cldrShort).toBe(true);
    expect(api.info('America/Los_Angeles')?.dst?.cldrShort).toBe(true);
    expect(api.info('Asia/Manila')?.std.cldrShort).toBe(false);
    // China Standard Time: metazone "China" has no CLDR short name.
    expect(api.info('Asia/Shanghai')?.std.cldrShort).toBe(false);
    // Greenwich Mean Time: London's metazone ("British") has no short name,
    // but the shared long name earns the flag so "gmt" resolves to London.
    expect(api.info('Europe/London')?.std.cldrShort).toBe(true);
    expect(api.info('Australia/Sydney')?.std.cldrShort).toBe(false);
  });

  it('PST ranks Los Angeles first (not Manila)', () => {
    const hits = api.byCode('PST');
    expect(hits.length).toBeGreaterThanOrEqual(4);
    expect(hits[0]?.zone).toBe('America/Los_Angeles');
    expect(hits[0]?.isDst).toBe(false);
    // Manila's "PST" ranks in the population group, after the short-named
    // Pacific zones (Tijuana, Vancouver) despite its larger population.
    const manila = hits.findIndex((h) => h.zone === 'Asia/Manila');
    expect(manila).toBeGreaterThan(2);
    expect(hits[manila]?.name).toBe('Philippine Standard Time');
  });

  it('CST ranks CLDR short-named America_Central zones before China', () => {
    const hits = api.byCode('CST');
    const chicago = hits.findIndex((h) => h.zone === 'America/Chicago');
    const china = hits.findIndex((h) => h.zone === 'Asia/Shanghai');
    expect(chicago).toBeGreaterThanOrEqual(0);
    expect(china).toBeGreaterThan(chicago);
    // Every hit ahead of China Standard Time is a cldrShort zone.
    for (const hit of hits.slice(0, china)) {
      const entry = zoneNames.zones[hit.zone];
      const state = hit.isDst ? entry?.dst : entry?.std;
      expect(state?.cldrShort, hit.zone).toBe(true);
    }
  });

  it('EST ranks New York first', () => {
    const hits = api.byCode('EST');
    expect(hits[0]?.zone).toBe('America/New_York');
  });

  it('GMT ranks London first', () => {
    const hits = api.byCode('GMT');
    expect(hits[0]?.zone).toBe('Europe/London');
    expect(hits[0]?.isDst).toBe(false);
  });

  it('HST and AKST keep their canonical zones first', () => {
    expect(api.byCode('HST')[0]?.zone).toBe('Pacific/Honolulu');
    expect(api.byCode('AKST')[0]?.zone).toBe('America/Anchorage');
  });

  it('AEST is unchanged (no CLDR short name): population order, Sydney first', () => {
    const hits = api.byCode('AEST');
    expect(hits[0]?.zone).toBe('Australia/Sydney');
    const pops = hits.map((h) => zoneNames.zones[h.zone]?.pop ?? 0);
    const sorted = [...pops].sort((a, b) => b - a);
    expect(pops).toEqual(sorted);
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

  // Offsets/DST at 2026-12-07 (mid-December): Sydney is its DST state, the
  // Northern Hemisphere zones around the offsets under test are on standard
  // time, and Brazil's zones no longer observe DST.
  const dec7 = {
    isDst: (zone: string): boolean => zone === 'Australia/Sydney',
    offsetOf: (zone: string): number => {
      const entry = api.info(zone);
      if (entry === undefined) return 0;
      return zone === 'Australia/Sydney' && entry.dst !== null
        ? entry.dst.offset
        : entry.std.offset;
    },
  };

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

  it('prefers an alphabetic current code over a numeric one, then population', () => {
    // -240 in December: several zones sit at -4h; the numeric-code ones
    // (Caracas, La Paz, Manaus, ...) have far larger populations but the
    // AST zones win, and among them the most populous.
    const at = api.representative(-240, dec7.isDst, dec7.offsetOf);
    expect(api.info(at!)?.std.code).toBe('AST');
    const astAt240 = Object.entries(zoneNames.zones)
      .filter(([, e]) => e.std.offset === -240 && e.std.code !== null)
      .map(([z, e]) => [z, e.pop] as const);
    expect(astAt240.length).toBeGreaterThan(1);
    const biggest = astAt240.reduce((a, b) => (b[1] > a[1] ? b : a));
    expect(at).toBe(biggest[0]);
    expect(api.label(at!, false).code).toBe('AST');
  });

  it('whole offsets at 2026-12-07 keep the handoff list, then real codes', () => {
    // +60 in December: Berlin (CET) from the handoff preferred list.
    const berlin = api.representative(60, dec7.isDst, dec7.offsetOf);
    expect(berlin).toBe('Europe/Berlin');
    expect(api.label(berlin!, false).code).toBe('CET');
    // -180 in December: the preferred list wins over the larger numeric-code
    // zones; its label renders the offset.
    const sp = api.representative(-180, dec7.isDst, dec7.offsetOf);
    expect(sp).toBe('America/Sao_Paulo');
    expect(api.label(sp!, false).code).toBe('UTC-3');
    // +330: only Kolkata (IST) — preferred list and code agree.
    const kk = api.representative(330, dec7.isDst, dec7.offsetOf);
    expect(kk).toBe('Asia/Kolkata');
    expect(api.label(kk!, false).code).toBe('IST');
  });
});
