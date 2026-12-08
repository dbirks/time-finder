/**
 * Unified zone search for @time-finder/geo (design/handoff/README.md "Search").
 *
 * One query string, four kinds of hit: time zone codes ('IST'), UTC offsets
 * ('+5:30', 'UTC-3', 'GMT+1', '-0300'), cities ('sao paulo'), countries
 * ('aus'), IANA ids ('Asia/Kathmandu'). Codes are grouped apart from places so
 * the UI can label them; cities, countries and IANA zone hits are ranked
 * together as "places".
 *
 * Rules implemented here (handoff §Search, prototype src.html search()):
 * - an exact code match puts codes first and lists every zone using that
 *   code, CLDR-short-named zones first then most populous (PST -> Los
 *   Angeles, not Manila); a code that is not in effect on the chosen date
 *   says so and the zone's live code is named instead;
 * - an offset query returns the zones currently at that offset, one hit per
 *   distinct abbreviation, most populous first;
 * - IANA ids and last segments match ('Asia/Kolkata', 'kolkata');
 * - places rank exact > prefix > word prefix > substring > fuzzy subsequence,
 *   with a small boost for countries ('aus' finds Australia before Austin);
 * - diacritics are ignored; a throw from any dependency is swallowed and the
 *   result degrades to whatever could be computed.
 *
 * Pure module: no I/O, no clock, no Intl. Everything (catalog, zone names,
 * provider, instant) arrives through `deps`, so the same search can be pinned
 * to any date. `SearchTzProvider` is the structural subset of
 * `@time-finder/timezones` TzProvider this module needs; the concrete provider
 * satisfies it without geo depending on the package.
 */

import type { Catalog, PlaceResult } from './catalog';
import type { Country, ZoneNamesApi } from './zones';

/** Country sub-hit: one zone inside a multi-zone country. */
export interface CountryZoneHit {
  timeZone: string;
  /** 'AEDT · Sydney' — abbreviation plus the zone's city part. */
  title: string;
  /** 'UTC+11 · Australia/Sydney'. */
  subtitle: string;
  /** Offset at the search instant, for the UI's mini globe. */
  offsetMinutes?: number;
}

export type SearchHit =
  | {
      kind: 'code';
      key: string;
      code: string;
      /** 'IST · India Standard Time'. */
      title: string;
      /** 'UTC+5:30 · Asia/Kolkata' or 'Not in use on this date · GMT now (UTC+0)'. */
      subtitle: string;
      timeZone: string;
      inUse: boolean;
      /** Offset of the zone at the search instant, when the provider answered. */
      offsetMinutes?: number;
    }
  | {
      kind: 'city';
      key: string;
      title: string;
      /** 'Türkiye · TRT UTC+3'. */
      subtitle: string;
      timeZone: string;
      cityId: string;
      offsetMinutes?: number;
    }
  | {
      kind: 'country';
      key: string;
      title: string;
      /** 'Australia · 5 zones on this date · pick one'. */
      subtitle: string;
      zones: CountryZoneHit[];
    }
  | {
      kind: 'zone';
      key: string;
      /** IANA id. */
      title: string;
      subtitle: string;
      timeZone: string;
      offsetMinutes?: number;
    };

export interface SearchGroups {
  codes: SearchHit[];
  places: SearchHit[];
}

export interface SearchResult {
  /** Codes lead only when the query is exactly a zone code; otherwise places lead. */
  order: 'codes-first' | 'places-first';
  groups: SearchGroups;
}

/** Structural subset of `@time-finder/timezones` TzProvider used by the search. */
export interface SearchTzProvider {
  offsetMinutesAt(zone: string, ms: number): number;
  zoneIds(): readonly string[];
}

export interface ZoneSearchDeps {
  catalog: Catalog;
  names: ZoneNamesApi;
  tz: SearchTzProvider;
  /** Chosen date, noon in the reference zone (epoch ms). Offsets read here. */
  instantMs: number;
}

export interface ZoneSearch {
  search(q: string, limit?: number): SearchResult;
}

/** U+2212 MINUS SIGN, matching apps/web/model/format.ts. */
const MINUS = '\u2212';

const DEFAULT_LIMIT = 10;
const MAX_CODE_HITS = 6;
const MAX_PLACE_HITS = 8;
/** Below this many characters, fuzzy (subsequence) matching is pure noise. */
const FUZZY_MIN_QUERY = 3;
const COUNTRY_BOOST = 6;
/** Soft zone-name matches are allowed only this far into the codes group. */
const SOFT_CODE_FACTOR = 0.6;
/** Sub-zones listed for a multi-zone country. */
const MAX_COUNTRY_ZONES = 8;

interface CodeState {
  code: string | null;
  name: string | null;
  offset: number;
  isDst: boolean;
  /** `codeKey(code)`, or '' when the abbreviation is numeric. */
  abbrKey: string;
  /** CLDR long name, normalized; the zone's city part when the name is missing. */
  normName: string;
}

interface ZoneView {
  zone: string;
  pop: number;
  states: CodeState[];
  /** Normalized IANA id ('asia kolkata') and city part ('kolkata'). */
  iana: string;
  cityPart: string;
  /** Normalized metazone with spaces ('australia eastern'), '' when unset. */
  metazone: string;
  /** Display form of the city part ('Kathmandu'). */
  cityLabel: string;
  /** All searchable normalized fields joined once, for the pre-filter. */
  hay: string;
}

interface ScoredHit {
  hit: SearchHit;
  score: number;
  /** Ranking tie-break. */
  pop: number;
  name: string;
}

function byScoreThenPop(a: ScoredHit, b: ScoredHit): number {
  if (a.score !== b.score) return b.score - a.score;
  if (a.pop !== b.pop) return b.pop - a.pop;
  return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
}

const EMPTY: SearchResult = {
  order: 'places-first',
  groups: { codes: [], places: [] },
};

/** Lowercase, strip diacritics/apostrophes, collapse punctuation to spaces. */
function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/['\u2019\u02BC]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Spaced-free uppercase form used to compare abbreviations ('UTC+5:45' -> 'UTC545'). */
function codeKey(s: string): string {
  return normalize(s).replace(/ /g, '').toUpperCase();
}

function lastSegment(zone: string): string {
  const idx = zone.lastIndexOf('/');
  return idx === -1 ? zone : zone.slice(idx + 1);
}

function cityPart(zone: string): string {
  return lastSegment(zone).replace(/_/g, ' ');
}

/** 'UTC+5:30', 'UTC\u22123', 'UTC+0' — the full offset label (subtitles). */
function fmtOffset(offsetMinutes: number): string {
  const total = Math.round(offsetMinutes);
  const sign = total < 0 ? MINUS : '+';
  const abs = Math.abs(total);
  const hours = Math.floor(abs / 60);
  const minutes = abs % 60;
  return `UTC${sign}${hours}${minutes > 0 ? `:${String(minutes).padStart(2, '0')}` : ''}`;
}

/**
 * Fallback code when a zone has neither an alphabetic tzdb abbreviation nor
 * a curated common code (ADR-0007): the short offset '+7', '−3', '+5:45'.
 */
function shortOffset(offsetMinutes: number): string {
  const total = Math.round(offsetMinutes);
  const sign = total < 0 ? MINUS : '+';
  const abs = Math.abs(total);
  const hours = Math.floor(abs / 60);
  const minutes = abs % 60;
  return minutes === 0 ? `${sign}${hours}` : `${sign}${hours}:${String(minutes).padStart(2, '0')}`;
}

/** Does any word of `field` start with `q`? (no allocation) */
function wordPrefix(field: string, q: string): boolean {
  let idx = field.indexOf(q);
  while (idx !== -1) {
    if (idx === 0 || field[idx - 1] === ' ') return true;
    idx = field.indexOf(q, idx + 1);
  }
  return false;
}

/** Is `q` a subsequence of `field`? */
function subsequence(field: string, q: string): boolean {
  let i = 0;
  for (const ch of field) {
    if (ch === q[i]) {
      i += 1;
      if (i === q.length) return true;
    }
  }
  return false;
}

/**
 * Match quality of one normalized field against the normalized query:
 * 5 exact, 4 prefix, 3 word prefix, 2 substring, 1 fuzzy subsequence, 0 none.
 */
function tierOf(
  field: string,
  q: string,
  qWords: readonly string[],
  fuzzyAllowed: boolean,
): number {
  if (field === '' || q === '') return 0;
  if (field === q) return 5;
  if (field.startsWith(q)) return 4;
  if (wordPrefix(field, q)) return 3;
  if (field.includes(q)) return 2;
  if (qWords.length > 1) {
    // Multi-word queries ('sao paulo') match when EVERY query word starts one
    // of the field's words, so 'sao tome' stays out of a 'sao paulo' search.
    const parts = field.split(' ');
    if (qWords.every((w) => parts.some((p) => p.startsWith(w)))) return 3;
  }
  if (fuzzyAllowed && subsequence(field, q)) return 1;
  return 0;
}

const TIER_SCORE = [0, 20, 50, 70, 80, 100] as const;

/** 'new york' -> 'New York' (display form of a normalized city part). */
function titleCase(normalized: string): string {
  return normalized.replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Rank value of a match tier (0, 20, 50, 70, 80, 100). */
function tierScore(tier: number): number {
  return TIER_SCORE[tier] ?? 0;
}

/** Best tier over a set of normalized fields. */
function bestTier(
  fields: readonly string[],
  q: string,
  qWords: readonly string[],
  fuzzyAllowed: boolean,
): number {
  let best = 0;
  for (const f of fields) {
    const t = tierOf(f, q, qWords, fuzzyAllowed);
    if (t > best) best = t;
    if (best === 5) break;
  }
  return best;
}

/** '+5:30', 'UTC-3', 'GMT+1', '-0300', 'utc+545' -> minutes east, or null. */
function parseOffsetMinutes(raw: string): number | null {
  const m = /^(?:utc|gmt)?\s*([+-])\s*(\d{1,2})(?::?(\d{2}))?$/.exec(raw.trim().toLowerCase());
  if (m === null) return null;
  const sign = m[1] === '-' ? -1 : 1;
  const hours = Number(m[2]);
  const minutes = m[3] === undefined ? 0 : Number(m[3]);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
  if (hours > 14 || minutes > 59) return null;
  const total = sign * (hours * 60 + minutes);
  // Offsets outside UTC-12 … UTC+14 are never a zone's local time.
  if (total < -720 || total > 840) return null;
  return total;
}

interface CountryView {
  code: string;
  name: string;
  normName: string;
  /** Normalized name plus the ISO code, for the pre-filter. */
  hay: string;
  /** Highest population among the country's own zones (ranking tie-break). */
  pop: number;
  zones: string[];
}

interface LiveInfo {
  code: string;
  name: string;
  offset: number;
  isDst: boolean;
}

/** The tzdb state matching an observed offset (exact first, else the closest). */
function pickState(view: ZoneView, offset: number): CodeState | undefined {
  const exact = view.states.find((s) => s.offset === offset);
  if (exact !== undefined) return exact;
  let fallback: CodeState | undefined;
  for (const s of view.states) {
    if (
      fallback === undefined ||
      Math.abs(s.offset - offset) < Math.abs(fallback.offset - offset)
    ) {
      fallback = s;
    }
  }
  return fallback;
}

/**
 * 'TRT UTC+3', but just 'UTC+3' when the display code is the zone's own
 * offset (a numeric tzdb abbreviation with no curated common code, whose
 * short-offset code equals the offset), so the label never reads
 * 'UTC+5:45 · UTC+5:45'.
 */
function codeWithOffset(code: string, offsetMinutes: number): string {
  const off = fmtOffset(offsetMinutes);
  return code === off || code === shortOffset(offsetMinutes) ? off : `${code} ${off}`;
}

function popOf(names: ZoneNamesApi, zone: string): number {
  return names.info(zone)?.pop ?? 0;
}

/**
 * Build the unified search over a catalog, the zone-name service and a tz
 * provider pinned to one instant. All heavy lifting (normalisation, zone
 * universe, country rows) happens once here; `search` only compares strings.
 */
export function createZoneSearch(deps: ZoneSearchDeps): ZoneSearch {
  const { catalog, names, tz, instantMs } = deps;
  const useInstant = Number.isFinite(instantMs);

  // ---- one-time indexes -------------------------------------------------
  const views: ZoneView[] = [];
  const byZone = new Map<string, ZoneView>();
  for (const zone of tz.zoneIds()) {
    const entry = names.info(zone);
    if (entry === undefined) continue;
    const states: CodeState[] = [
      {
        code: entry.std.code,
        name: entry.std.name,
        offset: entry.std.offset,
        isDst: false,
        abbrKey: entry.std.code === null ? '' : codeKey(entry.std.code),
        normName: entry.std.name === null ? normalize(cityPart(zone)) : normalize(entry.std.name),
      },
    ];
    if (entry.dst !== null && entry.dst !== undefined) {
      states.push({
        code: entry.dst.code,
        name: entry.dst.name,
        offset: entry.dst.offset,
        isDst: true,
        abbrKey: entry.dst.code === null ? '' : codeKey(entry.dst.code),
        normName: entry.dst.name === null ? normalize(cityPart(zone)) : normalize(entry.dst.name),
      });
    }
    const view: ZoneView = {
      zone,
      pop: entry.pop,
      states,
      iana: normalize(zone),
      cityPart: normalize(cityPart(zone)),
      cityLabel: titleCase(cityPart(zone)),
      metazone: entry.metazone === null ? '' : normalize(entry.metazone.replace(/_/g, ' ')),
      hay: '',
    };
    view.hay = [
      view.iana,
      view.cityPart,
      view.metazone,
      ...states.map((st) => `${st.normName} ${st.abbrKey}`),
    ].join(' ');
    views.push(view);
    byZone.set(zone, view);
  }
  views.sort((a, b) => b.pop - a.pop);

  const countryViews: CountryView[] = names.countries().map((c: Country) => {
    const zones = c.zones.filter((z) => names.info(z) !== undefined);
    let pop = 0;
    for (const zone of zones) pop = Math.max(pop, popOf(names, zone));
    const normName = normalize(c.name);
    return {
      code: c.code,
      name: c.name,
      normName,
      hay: `${normName} ${c.code.toLowerCase()}`,
      pop,
      zones,
    };
  });

  // ---- provider lookups, cached per instant ----------------------------
  const offsetCache = new Map<string, number | null>();
  function offsetOf(zone: string): number | undefined {
    if (!useInstant) return undefined;
    if (offsetCache.has(zone)) {
      const hit = offsetCache.get(zone);
      return hit === null ? undefined : hit;
    }
    let value: number | null = null;
    try {
      value = tz.offsetMinutesAt(zone, instantMs);
    } catch {
      value = null; // unknown / out-of-range zone: degrade, never throw
    }
    offsetCache.set(zone, value);
    return value === null ? undefined : value;
  }

  /** Abbreviation and long name in effect at the search instant. */
  function live(view: ZoneView): LiveInfo | undefined {
    const offset = offsetOf(view.zone);
    if (offset === undefined) return undefined;
    const st = pickState(view, offset);
    if (st === undefined) return undefined;
    return {
      code: displayCode(view.zone, st),
      name: st.name ?? view.cityLabel,
      offset,
      isDst: st.isDst,
    };
  }

  /**
   * Display code for a zone state (ADR-0007): the alphabetic tzdb
   * abbreviation, then a curated common code, then the short offset.
   */
  function displayCode(zone: string, st: CodeState): string {
    return st.code ?? names.commonCode(zone, st.isDst) ?? shortOffset(st.offset);
  }

  function countryNameOf(code: string, fallback: string): string {
    for (const cv of countryViews) {
      if (cv.code === code) return cv.name;
    }
    return fallback;
  }

  // ---- hit builders ----------------------------------------------------
  function codeHit(view: ZoneView, state: CodeState, liveOffset: number | undefined): SearchHit {
    const code = displayCode(view.zone, state);
    const name = state.name ?? view.cityLabel;
    const inUse = liveOffset !== undefined && liveOffset === state.offset;
    const liveInfo = live(view);
    const subtitle =
      liveOffset === undefined
        ? `${fmtOffset(state.offset)} · ${view.zone}`
        : inUse
          ? `${fmtOffset(liveOffset)} · ${view.zone}`
          : `Not in use on this date · ${liveInfo?.code ?? fmtOffset(liveOffset)} now (${fmtOffset(liveOffset)})`;
    return {
      kind: 'code',
      key: `code:${view.zone}:${state.isDst ? 'dst' : 'std'}`,
      code,
      title: `${code} · ${name}`,
      subtitle,
      timeZone: view.zone,
      inUse,
      ...(liveOffset === undefined ? {} : { offsetMinutes: liveOffset }),
    };
  }

  function cityHit(result: Extract<PlaceResult, { kind: 'city' }>): SearchHit {
    const city = result.city;
    const view = byZone.get(city.timeZone);
    const liveInfo = view === undefined ? undefined : live(view);
    const country = countryNameOf(city.countryCode, city.country);
    // "Sydney, Nova Scotia" vs "Sydney, New South Wales": admin1 only when it
    // adds information (the prototype shows a bare country for Istanbul).
    const where =
      city.admin1 === '' || normalize(city.admin1) === normalize(city.name)
        ? country
        : `${city.admin1}, ${country}`;
    return {
      kind: 'city',
      key: `city:${city.id}`,
      title: city.name,
      subtitle:
        liveInfo === undefined
          ? `${where} · ${result.timeZone}`
          : `${where} · ${codeWithOffset(liveInfo.code, liveInfo.offset)}`,
      timeZone: city.timeZone,
      cityId: city.id,
      ...(liveInfo === undefined ? {} : { offsetMinutes: liveInfo.offset }),
    };
  }

  /** Zone sub-hits for a country: one per live abbreviation, most populous first. */
  function countryZones(zoneIds: readonly string[]): CountryZoneHit[] {
    const best = new Map<string, { view: ZoneView; info: LiveInfo }>();
    for (const zone of zoneIds) {
      if (popOf(names, zone) <= 0) continue;
      const view = byZone.get(zone);
      if (view === undefined) continue;
      const info = live(view);
      if (info === undefined) continue;
      const prev = best.get(info.code);
      if (prev === undefined || view.pop > prev.view.pop) best.set(info.code, { view, info });
    }
    const picked = [...best.values()].sort((a, b) => b.info.offset - a.info.offset);
    return picked.slice(0, MAX_COUNTRY_ZONES).map(({ view, info }) => ({
      timeZone: view.zone,
      title: `${info.code} · ${view.cityLabel}`,
      subtitle: `${fmtOffset(info.offset)} · ${view.zone}`,
      offsetMinutes: info.offset,
    }));
  }

  function liveOf(zone: string): LiveInfo | undefined {
    const view = byZone.get(zone);
    return view === undefined ? undefined : live(view);
  }

  function countryHit(cv: CountryView): SearchHit {
    const zones = countryZones(cv.zones);
    const first = zones[0];
    const firstInfo = zones.length === 1 ? liveOf(first?.timeZone ?? '') : undefined;
    const subtitle =
      zones.length === 0
        ? cv.name
        : firstInfo === undefined
          ? `${cv.name} · ${String(zones.length)} zones on this date · pick one`
          : `${cv.name} · 1 zone · ${codeWithOffset(firstInfo.code, firstInfo.offset)}`;
    return {
      kind: 'country',
      key: `country:${cv.code}`,
      title: cv.name,
      subtitle,
      zones,
    };
  }

  function zoneHit(view: ZoneView): SearchHit {
    const info = live(view);
    return {
      kind: 'zone',
      key: `zone:${view.zone}`,
      title: view.zone,
      subtitle:
        info === undefined ? view.zone : `${info.name} · ${codeWithOffset(info.code, info.offset)}`,
      timeZone: view.zone,
      ...(info === undefined ? {} : { offsetMinutes: info.offset }),
    };
  }

  // ---- the search ------------------------------------------------------
  function offsetCodeHits(want: number, cap: number): ScoredHit[] {
    const out: ScoredHit[] = [];
    const byAbbr = new Set<string>();
    for (const view of views) {
      const offset = offsetOf(view.zone);
      if (offset !== want) continue;
      const info = live(view);
      if (info === undefined) continue;
      if (byAbbr.has(info.code)) continue; // one hit per distinct abbreviation
      byAbbr.add(info.code);
      const state = pickState(view, offset);
      if (state === undefined) continue;
      out.push({
        hit: codeHit(view, state, offset),
        score: 90,
        pop: view.pop,
        name: view.zone,
      });
      if (out.length >= cap) break;
    }
    return out;
  }

  function exactCodeHits(compactUpper: string, cap: number): { hits: ScoredHit[]; exact: boolean } {
    const ordered = names.byCode(compactUpper);
    // byCode's order (CLDR-short-named zones first, then population) is the
    // tie-break inside a score tier, so "pst" keeps Los Angeles ahead of
    // Manila; the in-use bonus still leads across tiers.
    const rank = new Map(ordered.map((h, i) => [`${h.zone}:${h.isDst ? 'dst' : 'std'}`, i]));
    const rankOf = (hit: SearchHit): number =>
      hit.kind === 'code'
        ? (rank.get(hit.key.slice('code:'.length)) ?? Number.MAX_SAFE_INTEGER)
        : 0;
    const found: ScoredHit[] = [];
    const seen = new Set<string>();
    for (const hit of ordered) {
      const view = byZone.get(hit.zone);
      if (view === undefined) continue;
      const state = view.states.find((s) => s.isDst === hit.isDst);
      if (state === undefined) continue;
      const offset = offsetOf(view.zone);
      const built = codeHit(view, state, offset);
      if (seen.has(built.key)) continue;
      seen.add(built.key);
      const inUse = built.kind === 'code' && built.inUse;
      found.push({ hit: built, score: 100 + (inUse ? 1 : 0), pop: view.pop, name: view.zone });
      if (found.length >= cap) break;
    }
    found.sort((a, b) => {
      if (a.score !== b.score) return b.score - a.score;
      const ra = rankOf(a.hit);
      const rb = rankOf(b.hit);
      if (ra !== rb) return ra - rb;
      return byScoreThenPop(a, b);
    });
    return { hits: found, exact: found.length > 0 };
  }

  /**
   * One pass over the zone universe: IANA hits for id matches, plus soft code
   * hits (abbreviations, CLDR long names, metazones) discounted so that exact
   * code and offset matches always lead the group.
   */
  function zoneHits(
    q: string,
    qWords: readonly string[],
    codeCap: number,
    ianaCap: number,
  ): { codes: ScoredHit[]; zones: ScoredHit[] } {
    const fuzzy = q.length >= FUZZY_MIN_QUERY;
    const codes: ScoredHit[] = [];
    const zones: ScoredHit[] = [];
    for (const view of views) {
      if (!view.hay.includes(q) && !(fuzzy && subsequence(view.hay, q))) continue;
      const idTier = bestTier([view.iana, view.cityPart], q, qWords, fuzzy);
      let stateTier = 0;
      let state: CodeState | undefined;
      for (const st of view.states) {
        const t = bestTier([st.abbrKey, st.normName, view.metazone], q, qWords, fuzzy);
        if (t > stateTier) {
          stateTier = t;
          state = st;
        }
      }
      if (idTier >= 4) {
        zones.push({
          hit: zoneHit(view),
          score: tierScore(idTier),
          pop: view.pop,
          name: view.zone,
        });
      }
      const tier = Math.max(idTier, stateTier);
      if (tier === 0) continue;
      const offset = offsetOf(view.zone);
      const chosen = state ?? pickState(view, offset ?? view.states[0]?.offset ?? 0);
      if (chosen === undefined) continue;
      const built = codeHit(view, chosen, offset);
      codes.push({
        hit: built,
        score: tierScore(tier) * SOFT_CODE_FACTOR + (built.kind === 'code' && built.inUse ? 1 : 0),
        pop: view.pop,
        name: view.zone,
      });
    }
    codes.sort(byScoreThenPop);
    zones.sort(byScoreThenPop);
    return { codes: codes.slice(0, codeCap), zones: zones.slice(0, ianaCap) };
  }

  function cityHits(q: string, qWords: readonly string[], cap: number): ScoredHit[] {
    const out: ScoredHit[] = [];
    const fuzzy = q.length >= FUZZY_MIN_QUERY;
    const results = catalog.search(q, Math.min(50, cap * 4));
    for (const result of results) {
      if (result.kind !== 'city') continue;
      const city = result.city;
      // GeoNames alt names include 3-letter IATA codes ('AUS' for Austin);
      // only name-like aliases may carry an exact match.
      const fields = [
        normalize(city.name),
        normalize(city.asciiName),
        ...(city.alt ?? []).map((a) => normalize(a)).filter((a) => a.length >= 4),
      ];
      const tCity = bestTier(fields, q, qWords, fuzzy);
      const tCountry = bestTier([normalize(city.country)], q, qWords, false);
      // Require at least a word-prefix match somewhere: 'ist' should find
      // Istanbul, not every city whose alias merely contains the letters.
      if (tCity < 3 && tCountry < 3) continue;
      const score = Math.max(tierScore(tCity), tierScore(tCountry) * 0.5);
      const built = cityHit(result);
      out.push({ hit: built, score, pop: city.population, name: city.name });
    }
    return out.sort(byScoreThenPop).slice(0, cap);
  }

  function countryHits(q: string, qWords: readonly string[], cap: number): ScoredHit[] {
    const out: ScoredHit[] = [];
    const fuzzy = q.length >= FUZZY_MIN_QUERY;
    for (const cv of countryViews) {
      if (!cv.hay.includes(q) && !(fuzzy && subsequence(cv.hay, q))) continue;
      const fields = [cv.normName, cv.code.toLowerCase()];
      const tier = bestTier(fields, q, qWords, fuzzy);
      if (tier === 0) continue;
      out.push({
        hit: countryHit(cv),
        score: tierScore(tier) + COUNTRY_BOOST,
        pop: cv.pop,
        name: cv.name,
      });
    }
    out.sort(byScoreThenPop);
    return out.slice(0, cap);
  }

  function runSearch(raw: string, cap: number): SearchResult {
    if (typeof raw !== 'string') return EMPTY;
    const q = normalize(raw);
    if (q === '') return EMPTY;
    const qWords = q.split(' ');
    const want = parseOffsetMinutes(raw.replace(/\u2212/g, '-'));
    const codeCap = Math.min(MAX_CODE_HITS, cap);
    const placeCap = Math.min(MAX_PLACE_HITS, cap);

    let codes: ScoredHit[] = [];
    let places: ScoredHit[] = [];
    let exactCode = false;
    if (want !== null) {
      codes = offsetCodeHits(want, codeCap);
    } else {
      const compactUpper = codeKey(raw);
      if (compactUpper.length > 0) {
        const exact = exactCodeHits(compactUpper, codeCap);
        codes = exact.hits;
        exactCode = exact.exact;
      }
      const soft = !exactCode && q.length >= 2 ? zoneHits(q, qWords, codeCap, placeCap) : null;
      if (soft !== null) codes = soft.codes;
      places = [
        ...cityHits(q, qWords, placeCap),
        ...(soft?.zones ?? []),
        ...countryHits(q, qWords, 3),
      ]
        .sort(byScoreThenPop)
        .slice(0, placeCap);
    }

    return {
      order: exactCode ? 'codes-first' : 'places-first',
      groups: {
        codes: codes.slice(0, codeCap).map((scored) => scored.hit),
        places: places.map((scored) => scored.hit),
      },
    };
  }

  return {
    search(q: string, limit = DEFAULT_LIMIT): SearchResult {
      try {
        const cap = Number.isFinite(limit)
          ? Math.max(2, Math.min(40, Math.trunc(limit)))
          : DEFAULT_LIMIT;
        return runSearch(q, cap);
      } catch {
        return EMPTY; // the search never throws
      }
    },
  };
}
