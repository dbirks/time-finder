/**
 * Offline city/zone catalog search for @time-finder/geo.
 *
 * Pure module: no I/O, no clock, no Intl. Normalisation strips diacritics and
 * collapses punctuation/whitespace so "sao paulo" finds "Sao Paulo" and
 * "st johns" finds "St. John's". Ranking: exact name match > prefix of
 * name/alt > prefix of any word > substring; ties by population desc, then
 * name. Zone-only results are derived from the caller-supplied zone id list.
 */

export interface City {
  id: string;
  name: string;
  asciiName: string;
  admin1: string;
  countryCode: string;
  country: string;
  timeZone: string;
  lat: number;
  lon: number;
  population: number;
  alt?: string[];
}

export type PlaceResult =
  | {
      kind: 'city';
      id: string;
      label: string;
      detail: string;
      timeZone: string;
      lat: number;
      lon: number;
      city: City;
    }
  | { kind: 'zone'; id: string; label: string; detail: string; timeZone: string };

export interface Catalog {
  search(query: string, limit?: number): PlaceResult[];
  byId(id: string): City | undefined;
  citiesInZone(zone: string): City[];
  /**
   * Merge more cities into this catalog and report how many were indexed. Used
   * for the lazily loaded tier-2 data file (`data/cities-more.json`): callers
   * keep the same `search`/`byId`/`citiesInZone` object, so results widen as
   * soon as the extra rows arrive. Cities with an id already present are
   * ignored (re-loading is cheap and idempotent); everything else is indexed
   * exactly like the cities passed to `createCatalog`.
   */
  addCities(cities: readonly City[]): number;
}

const DEFAULT_LIMIT = 8;
const MAX_LIMIT = 50;

/** Lowercase, strip diacritics and apostrophes, collapse punctuation/whitespace to single spaces. */
function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/['\u2019\u02BC]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Exact > prefix > word prefix > substring, or 0 for no match. */
function scoreString(field: string, query: string): number {
  if (field === query) return 4;
  if (field.startsWith(query)) return 3;
  return 0;
}

function scoreCityFields(fields: readonly string[], query: string): number {
  let best = 0;
  for (const f of fields) {
    best = Math.max(best, scoreString(f, query));
    if (best === 4) break;
  }
  if (best < 2) {
    // Prefix of any individual word ("san" -> "san francisco").
    outer: for (const f of fields) {
      for (const w of f.split(' ')) {
        if (w.startsWith(query)) {
          best = Math.max(best, 2);
          break outer;
        }
      }
    }
  }
  if (best < 1) {
    for (const f of fields) {
      if (f.includes(query)) {
        best = 1;
        break;
      }
    }
  }
  return best;
}

function scoreZoneVariants(variants: readonly string[], query: string): number {
  let best = 0;
  for (const v of variants) {
    best = Math.max(best, scoreString(v, query));
    if (best === 4) break;
  }
  if (best === 0) {
    for (const v of variants) {
      if (v.includes(query)) {
        best = 1;
        break;
      }
    }
  }
  return best;
}

function cityLabel(city: City): string {
  return city.name;
}

/** "admin1, country · Zone/Id" (admin1 omitted when empty). */
function cityDetail(city: City): string {
  const place = city.admin1 ? `${city.admin1}, ${city.country}` : city.country;
  return `${place} · ${city.timeZone}`;
}

function cityResult(city: City): PlaceResult {
  return {
    kind: 'city',
    id: city.id,
    label: cityLabel(city),
    detail: cityDetail(city),
    timeZone: city.timeZone,
    lat: city.lat,
    lon: city.lon,
    city,
  };
}

function lastSegment(zoneId: string): string {
  const idx = zoneId.lastIndexOf('/');
  return idx === -1 ? zoneId : zoneId.slice(idx + 1);
}

interface CityEntry {
  city: City;
  fields: string[];
  countryCode: string; // lowercased, exact match only
}

interface ZoneEntry {
  zoneId: string;
  variants: string[]; // normalised full id and last segment (deduped)
  label: string; // last segment with '_' -> space
}

interface Scored {
  result: PlaceResult;
  score: number;
  population: number;
  name: string;
}

function byRank(a: Scored, b: Scored): number {
  if (a.score !== b.score) return b.score - a.score;
  if (a.population !== b.population) return b.population - a.population;
  if (a.name !== b.name) return a.name < b.name ? -1 : 1;
  return 0;
}

export function createCatalog(cities: readonly City[], zoneIds: readonly string[]): Catalog {
  const byId = new Map<string, City>();
  const entries: CityEntry[] = [];

  /** Index one city; false when it is malformed or its id is already known. */
  function indexCity(city: City): boolean {
    if (typeof city !== 'object' || city === null || typeof city.id !== 'string') return false;
    if (byId.has(city.id)) return false;
    byId.set(city.id, city);
    const fields: string[] = [];
    const name = normalize(city.name);
    if (name) fields.push(name);
    const ascii = normalize(city.asciiName);
    if (ascii && ascii !== name) fields.push(ascii);
    if (city.alt) {
      for (const a of city.alt) {
        const n = normalize(a);
        if (n && !fields.includes(n)) fields.push(n);
      }
    }
    const admin1 = normalize(city.admin1);
    if (admin1) fields.push(admin1);
    const country = normalize(city.country);
    if (country) fields.push(country);
    entries.push({ city, fields, countryCode: String(city.countryCode ?? '').toLowerCase() });
    return true;
  }

  for (const city of cities) indexCity(city);

  const zones: ZoneEntry[] = [];
  const seenZones = new Set<string>();
  for (const id of zoneIds) {
    if (seenZones.has(id)) continue;
    seenZones.add(id);
    const last = lastSegment(id);
    const variants: string[] = [];
    for (const v of [normalize(id), normalize(last)]) {
      if (v && !variants.includes(v)) variants.push(v);
    }
    zones.push({ zoneId: id, variants, label: last.replace(/_/g, ' ') });
  }

  function search(query: string, limit: number = DEFAULT_LIMIT): PlaceResult[] {
    if (typeof query !== 'string') return [];
    const q = normalize(query);
    if (!q) return [];
    const lim = Number.isFinite(limit)
      ? Math.min(MAX_LIMIT, Math.max(1, Math.trunc(limit)))
      : DEFAULT_LIMIT;
    const ianaLike = query.includes('/');

    // Best city score per zone, for zone-result suppression.
    const bestCityScoreInZone = new Map<string, number>();
    const cityScored: Scored[] = [];
    for (const e of entries) {
      const score = Math.max(scoreCityFields(e.fields, q), e.countryCode === q ? 4 : 0);
      if (score === 0) continue;
      cityScored.push({
        result: cityResult(e.city),
        score,
        population: e.city.population,
        name: e.city.name,
      });
      const prev = bestCityScoreInZone.get(e.city.timeZone) ?? 0;
      if (score > prev) bestCityScoreInZone.set(e.city.timeZone, score);
    }
    cityScored.sort(byRank);

    const zoneScored: Scored[] = [];
    for (const z of zones) {
      const score = scoreZoneVariants(z.variants, q);
      if (score === 0) continue;
      if (!ianaLike && (bestCityScoreInZone.get(z.zoneId) ?? 0) >= score) continue;
      zoneScored.push({
        result: {
          kind: 'zone',
          id: z.zoneId,
          label: z.label,
          detail: z.zoneId,
          timeZone: z.zoneId,
        },
        score,
        population: 0,
        name: z.label,
      });
    }
    zoneScored.sort(byRank);

    const ordered = ianaLike
      ? [...zoneScored, ...cityScored]
      : [...zoneScored, ...cityScored].sort(byRank);
    return ordered.slice(0, lim).map((s) => s.result);
  }

  return {
    search,
    byId(id: string): City | undefined {
      return typeof id === 'string' ? byId.get(id) : undefined;
    },
    citiesInZone(zone: string): City[] {
      if (typeof zone !== 'string') return [];
      const out: City[] = [];
      for (const e of entries) {
        if (e.city.timeZone === zone) out.push(e.city);
      }
      return out;
    },
    addCities(cities: readonly City[]): number {
      if (!Array.isArray(cities)) return 0;
      let added = 0;
      for (const city of cities) {
        if (indexCity(city)) added += 1;
      }
      return added;
    },
  };
}
