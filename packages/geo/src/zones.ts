/**
 * Zone code / long-name lookups for @time-finder/geo.
 *
 * Pure module: no I/O, no clock, no Intl. The generated data
 * (`data/zone-names.json`, `data/countries.json`, produced by
 * `scripts/geo/build_zone_names.py`: IANA tzdata via PyPI tzdata for
 * abbreviations/offsets, CLDR English for long names) arrives as arguments;
 * the curated common-code table (`data/common-codes.json`, ADR-0007) is a
 * static import with an injection point for tests.
 *
 * Conventions:
 * - `std`/`dst` offsets are minutes east of UTC; `std` is the smaller-offset
 *   (winter/standard) state. Callers compute `isDst` from the tz provider as
 *   `offset != std.offset`.
 * - A `null` code means the abbreviation is numeric in tzdb ("+0545", "-03").
 *   `label` then falls back, in ADR-0007 order: a curated common code from
 *   `data/common-codes.json` (BRT, GST, ICT, ...), then a short offset
 *   ('+7', '−3', '+5:45', U+2212 minus). `codeSource` records which one won.
 * - `byCode` powers the ambiguous-code search ("IST" -> India, Israel,
 *   Irish...): zones whose code is also the CLDR English short metazone
 *   name (`cldrShort`, e.g. America/Los_Angeles for PST, not Asia/Manila)
 *   rank first, then catalog population (`pop`), most first. Curated common
 *   codes match too ("BRT" -> America/Sao_Paulo).
 */

import commonCodesData from '../data/common-codes.json';

export interface ZoneName {
  code: string | null;
  offset: number;
  name: string | null;
  /**
   * True when the tzdb code equals the CLDR English short metazone name for
   * this state (`short.standard` / `short.daylight`). Zones sharing a code
   * that are not their metazone's short-named zone (Asia/Manila under PST)
   * rank behind the short-named ones in `byCode`.
   */
  cldrShort?: boolean;
}

export interface Country {
  code: string;
  name: string;
  zones: string[];
}

export interface ZoneEntry {
  std: ZoneName;
  dst: ZoneName | null;
  metazone: string | null;
  countries: string[];
  pop: number;
  /** CLDR exemplar city, when the generator found one. */
  exemplar?: string;
}

export interface ZoneNames {
  tzdb: string;
  cldr: string;
  zones: Record<string, ZoneEntry>;
}

/** Where a zone's display code came from (ADR-0007). */
export type ZoneCodeSource = 'tzdb' | 'common' | 'offset';

/**
 * One curated common-code entry: conventional English codes, not official
 * tzdb data. `dst` is null when the zone has no DST or both states share the
 * code. Entries exist only for zones whose tzdb abbreviation is numeric.
 */
export interface CommonZoneCode {
  std: string;
  dst: string | null;
}

/** The `data/common-codes.json` file (ADR-0007). */
export interface CommonCodes {
  source?: string;
  note?: string;
  zones: Record<string, CommonZoneCode>;
}

export interface ZoneLabel {
  code: string;
  /**
   * Provenance of `code` (ADR-0007): the alphabetic tzdb abbreviation, a
   * curated common code, or the short-offset fallback. Omitted only for zone
   * ids unknown to the data, where `code` is the city part of the id.
   */
  codeSource?: ZoneCodeSource;
  name: string;
  /**
   * Short display name for chips/tooltips ("EST · Eastern", "CET · Central
   * Europe"): the CLDR name without its trailing time-kind words, or a
   * fallback (exemplar city, first country, id tail) when there is no name.
   */
  short: string;
}

export interface ZoneCodeHit {
  zone: string;
  isDst: boolean;
  name: string;
}

export interface ZoneNamesApi {
  info(zone: string): ZoneEntry | undefined;
  /** Code + long name in effect, given whether DST is active. */
  label(zone: string, isDst: boolean): ZoneLabel;
  /**
   * Every zone using this code in either std or dst, CLDR-short-named zones
   * first, then most popular.
   */
  byCode(code: string): ZoneCodeHit[];
  /**
   * Curated common code (ADR-0007) for the zone's effective state, or null
   * when the zone is unknown, its tzdb abbreviation is alphabetic (the table
   * never overrides one), or no curated code exists.
   */
  commonCode(zone: string, isDst: boolean): string | null;
  /**
   * Representative zone for a whole UTC offset, preferring the handoff list
   * (São Paulo, London, Berlin, New York, Chicago, Denver, Los Angeles,
   * Kolkata, Tokyo, Shanghai, Sydney, Dubai) in that order, then zones whose
   * current abbreviation (std or dst, per `isDstActiveFor`) is a real
   * alphabetic tzdb code, then a curated common code (ADR-0007), then
   * catalog population (`pop`). Offsets with no code anywhere keep the most
   * populous zone; the label renders the short offset ('+7', '−3') there.
   * `offsetOf` is evaluated at the caller's instant; among matches, zones
   * that are not currently in DST are preferred (their offset is the
   * standard one, a more stable representative).
   */
  representative(
    offsetMinutes: number,
    isDstActiveFor: (zone: string) => boolean,
    offsetOf: (zone: string) => number,
  ): string | undefined;
  countries(): Country[];
  country(codeOrName: string): Country | undefined;
}

/** Handoff "The map" slice-code bullet: representative zone per offset. */
const PREFERRED_REPRESENTATIVES: readonly string[] = [
  'America/Sao_Paulo',
  'Europe/London',
  'Europe/Berlin',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Asia/Kolkata',
  'Asia/Tokyo',
  'Asia/Shanghai',
  'Australia/Sydney',
  'Asia/Dubai',
];

function lastSegment(zone: string): string {
  const idx = zone.lastIndexOf('/');
  return idx === -1 ? zone : zone.slice(idx + 1);
}

/** City part of a zone id: "Asia/Kathmandu" -> "Kathmandu". */
function cityPart(zone: string): string {
  return lastSegment(zone).replace(/_/g, ' ');
}

/**
 * CLDR long name -> short display name: drop a trailing " Standard Time",
 * " Daylight Time", " Summer Time" or " Time" ("Eastern Standard Time" ->
 * "Eastern", "Nepal Time" -> "Nepal"). "(Central|Eastern|Western) European"
 * becomes "… Europe" per the prototype tooltip ("CET · Central Europe"), and
 * "Greenwich Mean" (from "Greenwich Mean Time") becomes "Greenwich". Returns
 * '' if nothing is left, so the caller can fall back further.
 */
function shortFromName(name: string): string {
  let s = name;
  for (const suffix of [' Standard Time', ' Daylight Time', ' Summer Time', ' Time']) {
    if (s.endsWith(suffix)) {
      s = s.slice(0, -suffix.length);
      break;
    }
  }
  if (s.endsWith(' European')) s = `${s.slice(0, -' European'.length)} Europe`;
  if (s === 'Greenwich Mean') s = 'Greenwich';
  return s;
}

/** U+2212 MINUS SIGN, as used by the rest of the UI ('UTC−5'). */
const MINUS = '\u2212';

/**
 * Short-offset fallback code (ADR-0007): '+7', '−3', '+5:45' — no 'UTC'
 * prefix, real minus sign, unpadded hours, minutes only when non-zero.
 */
function shortOffset(offsetMinutes: number): string {
  const total = Math.round(offsetMinutes);
  const sign = total < 0 ? MINUS : '+';
  const abs = Math.abs(total);
  const hours = Math.floor(abs / 60);
  const minutes = abs % 60;
  return minutes === 0 ? `${sign}${hours}` : `${sign}${hours}:${String(minutes).padStart(2, '0')}`;
}

function compareZones(a: string, b: string, popOf: (zone: string) => number): number {
  const dp = popOf(b) - popOf(a);
  if (dp !== 0) return dp;
  if (a !== b) return a < b ? -1 : 1;
  return 0;
}

export function createZoneNames(
  data: ZoneNames,
  countries: Country[],
  commonCodes: CommonCodes = commonCodesData as unknown as CommonCodes,
): ZoneNamesApi {
  const zones = data.zones;
  const commonTable = commonCodes.zones;
  const popOf = (zone: string): number => zones[zone]?.pop ?? 0;
  const sortedCountries = [...countries].sort((a, b) =>
    a.name !== b.name ? (a.name < b.name ? -1 : 1) : a.code < b.code ? -1 : 1,
  );
  const countryNameByCode = new Map(countries.map((c) => [c.code, c.name]));
  const preferredSet = new Set(PREFERRED_REPRESENTATIVES);

  function info(zone: string): ZoneEntry | undefined {
    return typeof zone === 'string' ? zones[zone] : undefined;
  }

  /**
   * Curated common code for a zone's effective state (ADR-0007 tier 2), or
   * null. The table only lists zones whose tzdb abbreviation is numeric; the
   * `eff.code !== null` guard keeps an alphabetic tzdb code winning even if
   * the table ever grew such an entry.
   */
  function commonCodeFor(zone: string, isDst: boolean, entry: ZoneEntry): string | null {
    const common = commonTable[zone];
    if (common === undefined) return null;
    const eff = isDst && entry.dst !== null ? entry.dst : entry.std;
    if (eff.code !== null) return null;
    return isDst && entry.dst !== null ? (common.dst ?? common.std) : common.std;
  }

  function label(zone: string, isDst: boolean): ZoneLabel {
    const city = cityPart(zone);
    const entry = info(zone);
    if (entry === undefined) return { code: city, name: city, short: city };
    const eff = isDst && entry.dst !== null ? entry.dst : entry.std;
    const rest = { name: eff.name ?? city, short: shortFor(zone, entry, eff, city) };
    if (eff.code !== null) return { code: eff.code, codeSource: 'tzdb', ...rest };
    const common = commonCodeFor(zone, isDst, entry);
    if (common !== null) return { code: common, codeSource: 'common', ...rest };
    return { code: shortOffset(eff.offset), codeSource: 'offset', ...rest };
  }

  function shortFor(zone: string, entry: ZoneEntry, eff: ZoneName, city: string): string {
    const name = eff.name;
    if (name !== null && name !== '') {
      const s = shortFromName(name);
      if (s !== '') return s;
    }
    if (entry.exemplar !== undefined && entry.exemplar !== '') return entry.exemplar;
    const firstCountry = entry.countries[0];
    const countryName =
      firstCountry !== undefined ? countryNameByCode.get(firstCountry) : undefined;
    if (countryName !== undefined) return countryName;
    return city;
  }

  function hitName(zone: string, entry: ZoneName): string {
    return entry.name ?? cityPart(zone);
  }

  function isCldrShort(hit: ZoneCodeHit): boolean {
    const entry = zones[hit.zone];
    if (entry === undefined) return false;
    const state = hit.isDst ? entry.dst : entry.std;
    return state?.cldrShort === true;
  }

  function byCode(code: string): ZoneCodeHit[] {
    if (typeof code !== 'string') return [];
    const want = code.trim().toUpperCase();
    if (want === '') return [];
    const hits: ZoneCodeHit[] = [];
    for (const [zone, entry] of Object.entries(zones)) {
      if (entry.std.code === want)
        hits.push({ zone, isDst: false, name: hitName(zone, entry.std) });
      if (entry.dst !== null && entry.dst.code === want) {
        hits.push({ zone, isDst: true, name: hitName(zone, entry.dst) });
      }
      // Curated common codes (ADR-0007), only where the tzdb abbreviation is
      // numeric so an alphabetic tzdb code is never overridden.
      const common = commonTable[zone];
      if (common !== undefined) {
        if (entry.std.code === null && common.std === want) {
          hits.push({ zone, isDst: false, name: hitName(zone, entry.std) });
        }
        if (
          entry.dst !== null &&
          entry.dst.code === null &&
          common.dst !== null &&
          common.dst === want
        ) {
          hits.push({ zone, isDst: true, name: hitName(zone, entry.dst) });
        }
      }
    }
    hits.sort((a, b) => {
      // The zone people expect: CLDR-short-named zones first (PST ->
      // Los Angeles, not Manila), then catalog population.
      const sa = isCldrShort(a) ? 0 : 1;
      const sb = isCldrShort(b) ? 0 : 1;
      if (sa !== sb) return sa - sb;
      return compareZones(a.zone, b.zone, popOf);
    });
    return hits;
  }

  function representative(
    offsetMinutes: number,
    isDstActiveFor: (zone: string) => boolean,
    offsetOf: (zone: string) => number,
  ): string | undefined {
    if (typeof offsetMinutes !== 'number' || !Number.isFinite(offsetMinutes)) return undefined;
    // Code tier of a zone's current state (ADR-0007): 0 = alphabetic tzdb
    // abbreviation, 1 = curated common code, 2 = neither (short offset).
    const codeTier = (zone: string): number => {
      const entry = zones[zone];
      if (entry === undefined) return 2;
      const dstActive = isDstActiveFor(zone);
      const eff = dstActive && entry.dst !== null ? entry.dst : entry.std;
      if (eff.code !== null) return 0;
      return commonCodeFor(zone, dstActive, entry) === null ? 2 : 1;
    };
    const preferred = PREFERRED_REPRESENTATIVES.filter((z) => zones[z] !== undefined);
    const rest = Object.keys(zones)
      .filter((z) => !preferredSet.has(z))
      .sort((a, b) => {
        const tier = codeTier(a) - codeTier(b);
        if (tier !== 0) return tier;
        return compareZones(a, b, popOf);
      });
    const candidates = [...preferred, ...rest];
    // Pass 1: exact offset match while the zone is on standard time; pass 2:
    // any exact match (e.g. a DST offset like CDT -300 in July).
    for (const wantDst of [false, true]) {
      for (const zone of candidates) {
        if (offsetOf(zone) !== offsetMinutes) continue;
        if (isDstActiveFor(zone) !== wantDst) continue;
        return zone;
      }
    }
    return undefined;
  }

  function commonCode(zone: string, isDst: boolean): string | null {
    const entry = zones[zone];
    if (entry === undefined) return null;
    return commonCodeFor(zone, isDst === true, entry);
  }

  return {
    info,
    label,
    commonCode,
    byCode,
    representative,
    countries(): Country[] {
      return [...sortedCountries];
    },
    country(codeOrName: string): Country | undefined {
      if (typeof codeOrName !== 'string') return undefined;
      const q = codeOrName.trim().toLowerCase();
      if (q === '') return undefined;
      return sortedCountries.find((c) => c.code.toLowerCase() === q || c.name.toLowerCase() === q);
    },
  };
}
