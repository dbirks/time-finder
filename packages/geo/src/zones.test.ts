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
      codeSource: 'tzdb',
      name: 'Pacific Standard Time',
      short: 'Pacific',
    });
    expect(api.label('America/Los_Angeles', true)).toEqual({
      code: 'PDT',
      codeSource: 'tzdb',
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
      codeSource: 'tzdb',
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
      codeSource: 'tzdb',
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
      codeSource: 'tzdb',
      name: 'Greenwich Mean Time',
      short: 'Greenwich',
    });
    expect(api.label('Europe/Dublin', true)).toEqual({
      code: 'IST',
      codeSource: 'tzdb',
      name: 'Irish Standard Time',
      short: 'Irish',
    });
  });

  it('Kathmandu: numeric tzdb abbreviation -> curated common code NPT', () => {
    const km = api.info('Asia/Kathmandu');
    expect(km?.std.code).toBeNull();
    expect(km?.std.offset).toBe(345);
    expect(km?.std.name).toBe('Nepal Time');
    expect(api.label('Asia/Kathmandu', false)).toEqual({
      code: 'NPT',
      codeSource: 'common',
      name: 'Nepal Time',
      short: 'Nepal',
    });
    // A zone with neither a tzdb nor a curated code falls back to the short
    // offset, including the quarter-hour shape.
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
      codeSource: 'tzdb',
      name: 'Coordinated Universal Time',
      short: 'Coordinated Universal',
    });
  });
});

describe('createZoneNames: ADR-0007 display codes', () => {
  const common = load<{ zones: Record<string, { std: string; dst: string | null }> }>(
    'common-codes.json',
  );

  it('curated codes win where the tzdb abbreviation is numeric', () => {
    expect(api.label('America/Sao_Paulo', false)).toMatchObject({
      code: 'BRT',
      codeSource: 'common',
    });
    expect(api.label('Asia/Dubai', false)).toMatchObject({ code: 'GST', codeSource: 'common' });
    expect(api.label('Asia/Bangkok', false)).toMatchObject({ code: 'ICT', codeSource: 'common' });
    expect(api.label('Europe/Istanbul', false)).toMatchObject({
      code: 'TRT',
      codeSource: 'common',
    });
    expect(api.label('Pacific/Fiji', false)).toMatchObject({ code: 'FJT', codeSource: 'common' });
  });

  it('alphabetic tzdb codes are kept and never overridden', () => {
    expect(api.label('America/New_York', false)).toMatchObject({
      code: 'EST',
      codeSource: 'tzdb',
    });
    expect(api.label('America/New_York', true)).toMatchObject({
      code: 'EDT',
      codeSource: 'tzdb',
    });
    expect(api.label('Europe/Berlin', false)).toMatchObject({
      code: 'CET',
      codeSource: 'tzdb',
    });
    expect(api.label('Europe/Berlin', true)).toMatchObject({
      code: 'CEST',
      codeSource: 'tzdb',
    });
    // The table only lists zones whose tzdb abbreviation is numeric.
    for (const zone of Object.keys(common.zones)) {
      expect(api.info(zone)?.std.code, zone).toBeNull();
    }
  });

  it('a zone with neither code falls back to the short offset', () => {
    // Pacific/Chatham +12:45: no tzdb abbreviation, no curated code.
    expect(api.label('Pacific/Chatham', false)).toMatchObject({
      code: '+12:45',
      codeSource: 'offset',
    });
    // America/Caracas −4: real minus sign (U+2212), no 'UTC' prefix.
    expect(api.label('America/Caracas', false).code).toBe('\u22124');
    expect(api.label('America/Caracas', false).codeSource).toBe('offset');
    expect(api.commonCode('America/Caracas', false)).toBeNull();
  });

  it('byCode matches curated codes, case-insensitively', () => {
    expect(api.byCode('BRT')[0]?.zone).toBe('America/Sao_Paulo');
    expect(api.byCode('brt')[0]?.zone).toBe('America/Sao_Paulo');
    expect(api.byCode('GST')[0]?.zone).toBe('Asia/Dubai');
    expect(api.byCode('ICT')[0]?.zone).toBe('Asia/Bangkok');
    expect(api.byCode('TRT')[0]?.zone).toBe('Europe/Istanbul');
    expect(api.byCode('FJT')[0]?.zone).toBe('Pacific/Fiji');
    expect(api.byCode('AFT')[0]?.zone).toBe('Asia/Kabul');
    // Alphabetic tzdb codes still match as before.
    expect(api.byCode('EST')[0]?.zone).toBe('America/New_York');
  });

  it('representative prefers common codes over numeric-only zones', () => {
    const stdOffset = (zone: string): number => api.info(zone)?.std.offset ?? 0;
    const noDst = (): boolean => false;
    // −120 in December: America/Noronha (FNT, curated) outranks the
    // numeric-only zones at the same offset regardless of population.
    expect(api.representative(-120, noDst, stdOffset)).toBe('America/Noronha');
    expect(api.label('America/Noronha', false).code).toBe('FNT');
    // −180: the preferred list still leads (São Paulo), now with BRT.
    expect(api.representative(-180, noDst, stdOffset)).toBe('America/Sao_Paulo');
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

  it('falls back to a DST match when nothing is on standard time (ADR-0021)', () => {
    // -300 in July: New York is on EDT, Chicago on CDT. Both match the actual
    // offset, so the priority order decides (New York before Chicago).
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
    // ADR-0021 pass 3, on fabricated data: no prototype-listed zone exists in
    // this catalog, so the fallback ordering (code tier, then population) is
    // what decides. Alpha has a tzdb abbreviation and 900x less population,
    // so it still beats Numeric; Curated (no tzdb code, but a curated common
    // code) ranks between them.
    const data: ZoneNames = {
      tzdb: zoneNames.tzdb,
      cldr: zoneNames.cldr,
      zones: {
        'Fake/Numeric': {
          std: { code: null, offset: 780, name: 'Fake Numeric Time' },
          dst: null,
          metazone: null,
          countries: [],
          pop: 900000,
        },
        'Fake/Alpha': {
          std: { code: 'APT', offset: 780, name: 'Fake Alpha Time' },
          dst: null,
          metazone: null,
          countries: [],
          pop: 1000,
        },
        'Fake/Curated': {
          std: { code: null, offset: 780, name: 'Fake Curated Time' },
          dst: null,
          metazone: null,
          countries: [],
          pop: 500000,
        },
      },
    };
    const mini = createZoneNames(data, [], {
      zones: { 'Fake/Curated': { std: 'CTD', dst: null } },
    });
    const at = mini.representative(
      780,
      () => false,
      () => 780,
    );
    expect(at).toBe('Fake/Alpha');
    // With Alpha removed, the curated code wins the tier, then population.
    const without: ZoneNames = { ...data, zones: { ...data.zones } };
    delete without.zones['Fake/Alpha'];
    expect(
      createZoneNames(without, [], {
        zones: { 'Fake/Curated': { std: 'CTD', dst: null } },
      }).representative(
        780,
        () => false,
        () => 780,
      ),
    ).toBe('Fake/Curated');
    delete without.zones['Fake/Curated'];
    expect(
      createZoneNames(without, [], { zones: {} }).representative(
        780,
        () => false,
        () => 780,
      ),
    ).toBe('Fake/Numeric');
  });

  it('labels a real December +12 slice with the prototype’s PETT pick', () => {
    // ADR-0021 makes Asia/Kamchatka the +12 representative; its tzdb
    // abbreviation is the numeric '+12', so ADR-0007 tier 2 renders the
    // curated 'PETT' from data/common-codes.json, as the prototype does.
    const at = api.representative(720, () => false, stdOffset);
    expect(at).toBe('Asia/Kamchatka');
    expect(api.label(at!, false)).toMatchObject({ code: 'PETT', codeSource: 'common' });
    expect(api.byCode('PETT')[0]?.zone).toBe('Asia/Kamchatka');
  });

  it('ADR-0021: actual offsets at 2026-12-12 12:00Z give the prototype’s codes', () => {
    // Southern-summer DST states at the offsets under test; every other
    // catalog zone sits on its std offset that day (Australia/Lord Howe is
    // +11:00 and Pacific/Auckland +13:00, neither of which changes a pick
    // below: Sydney precedes Lord Howe in the priority list and Noumea has
    // no DST, while Auckland only competes at +13). The same instants are
    // asserted end to end against the pinned provider in
    // apps/web/src/model/map.test.ts.
    const dec: Record<string, number> = {
      'Australia/Sydney': 660, // AEDT
      'Australia/Adelaide': 630, // ACDT
      'Australia/Lord_Howe': 660,
      'Pacific/Auckland': 780, // NZDT
      'America/Santiago': -180, // CLST
    };
    const offsetOf = (zone: string): number => dec[zone] ?? api.info(zone)?.std.offset ?? 0;
    const isDst = (zone: string): boolean => offsetOf(zone) !== (api.info(zone)?.std.offset ?? 0);
    const codes = (off: number): [string, string] => {
      const zone = api.representative(off, isDst, offsetOf);
      expect(zone, `offset ${off}`).toBeDefined();
      return [zone!, api.label(zone!, isDst(zone!)).code];
    };
    expect(codes(720)).toEqual(['Asia/Kamchatka', 'PETT']);
    expect(codes(660)).toEqual(['Australia/Sydney', 'AEDT']);
    expect(codes(600)).toEqual(['Australia/Brisbane', 'AEST']);
    expect(codes(420)).toEqual(['Asia/Bangkok', 'ICT']);
    expect(codes(180)).toEqual(['Europe/Istanbul', 'TRT']);
    expect(codes(120)).toEqual(['Europe/Athens', 'EET']);
    expect(codes(-60)).toEqual(['Atlantic/Azores', 'AZOT']);
    expect(codes(-300)).toEqual(['America/New_York', 'EST']);
    expect(codes(330)).toEqual(['Asia/Kolkata', 'IST']);
  });

  it('ADR-0021: northern-summer offsets on 2026-07-01 12:00Z follow the DST states', () => {
    const jul: Record<string, number> = {
      'Australia/Sydney': 600, // AEST (winter)
      'Australia/Adelaide': 570,
      'Europe/London': 60, // BST
      'Europe/Dublin': 100, // IST (negative DST)
      'Europe/Lisbon': 60,
      'Europe/Berlin': 120, // CEST
      'Europe/Paris': 120,
      'Europe/Athens': 180, // EEST
      'Africa/Cairo': 180, // EEST
      'Atlantic/Azores': 0, // AZOST
      'America/Santiago': -240, // CLT
      'America/New_York': -240, // EDT
      'America/Chicago': -300, // CDT
      'America/Denver': -360, // MDT
      'America/Los_Angeles': -420, // PDT
      'America/Anchorage': -480, // AKDT
      'America/Halifax': -180, // ADT
      'America/St_Johns': -150, // NDT
    };
    const offsetOf = (zone: string): number => jul[zone] ?? api.info(zone)?.std.offset ?? 0;
    const isDst = (zone: string): boolean => offsetOf(zone) !== (api.info(zone)?.std.offset ?? 0);
    // Sydney is back on +10, so it represents AEST again.
    const sydney = api.representative(600, isDst, offsetOf);
    expect(sydney).toBe('Australia/Sydney');
    expect(api.label(sydney!, isDst(sydney!)).code).toBe('AEST');
    // London on BST takes +1 (the priority list matches its actual offset).
    const london = api.representative(60, isDst, offsetOf);
    expect(london).toBe('Europe/London');
    expect(api.label(london!, isDst(london!)).code).toBe('BST');
    // The Azores have moved to UTC+0, so -1 goes to the next catalogue zone.
    expect(api.representative(-60, isDst, offsetOf)).toBe('Atlantic/Cape_Verde');
  });

  it('whole offsets at 2026-12-07 keep the handoff list, then real codes', () => {
    // +60 in December: Berlin (CET) from the handoff preferred list.
    const berlin = api.representative(60, dec7.isDst, dec7.offsetOf);
    expect(berlin).toBe('Europe/Berlin');
    expect(api.label(berlin!, false).code).toBe('CET');
    // -180 in December: the preferred list wins over the larger numeric-code
    // zones; its label renders the curated common code.
    const sp = api.representative(-180, dec7.isDst, dec7.offsetOf);
    expect(sp).toBe('America/Sao_Paulo');
    expect(api.label(sp!, false).code).toBe('BRT');
    // +330: only Kolkata (IST) — preferred list and code agree.
    const kk = api.representative(330, dec7.isDst, dec7.offsetOf);
    expect(kk).toBe('Asia/Kolkata');
    expect(api.label(kk!, false).code).toBe('IST');
  });

  it('ADR-0021 pass 1: Anchorage and Gambier join the priority list', () => {
    // -540 in December: America/Anchorage (AKST) is now the first priority
    // entry that sits on -9, ahead of any catalogue zone at that offset.
    expect(api.representative(-540, dec7.isDst, dec7.offsetOf)).toBe('America/Anchorage');
    // In July Anchorage is on -420 (AKDT), so Pacific/Gambier takes -540. Its
    // label is the ADR-0007 offset fallback ('−9'); the map adds the 'UTC'
    // prefix (round 19).
    const july = (zone: string): number => (zone === 'America/Anchorage' ? -480 : stdOffset(zone));
    expect(api.representative(-540, () => false, july)).toBe('Pacific/Gambier');
    expect(api.label('Pacific/Gambier', false).codeSource).toBe('offset');
  });

  it('ADR-0021 pass 2: catalogue order beats population', () => {
    // +420: Asia/Bangkok (ICT) precedes Asia/Jakarta (WIB) in the prototype
    // catalogue even though Jakarta's catalog population is far larger.
    expect(api.representative(420, () => false, stdOffset)).toBe('Asia/Bangkok');
    expect(api.info('Asia/Jakarta')!.pop).toBeGreaterThan(api.info('Asia/Bangkok')!.pop);
    // -240: America/Halifax (AST) precedes the more populous Santo Domingo,
    // which the old code tier + population order picked.
    expect(api.representative(-240, dec7.isDst, dec7.offsetOf)).toBe('America/Halifax');
    expect(api.info('America/Santo_Domingo')!.pop).toBeGreaterThan(
      api.info('America/Halifax')!.pop,
    );
  });
});
