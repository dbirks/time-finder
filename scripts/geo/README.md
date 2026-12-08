# Geo data build scripts

Generate the static data files under `packages/geo/data/`:

- `cities.json` — city/zone search catalog, tier 1 (GeoNames, CC BY 4.0)
- `cities-more.json` — tier 2 catalog: mid-size cities (population ≥ 100,000)
  not in tier 1, same row shape, lazy-loaded by the app
- `zone-names.json` — per-zone std/dst codes, offsets, CLDR English long names,
  metazone, countries, catalog population (IANA tzdatabase + CLDR)
- `countries.json` — country -> zones, with GeoNames country names
- `land-110m.json` — world land polygons as TopoJSON (Natural Earth, public domain)
- `meta.json` — source URLs, licenses, download dates, file sha256, tool versions
- `ATTRIBUTION.md` — license attribution (must ship with the data)

## Requirements

- Python 3 (standard library only) via `uv`
- Node/pnpm; `mapshaper` is fetched on demand with `pnpx -y mapshaper` (no repo dependency)

## 1. Download source files (cache, gitignored)

The raw downloads live in `scripts/geo/.cache/` (gitignored; only `.gitignore` is tracked):

```sh
mkdir -p scripts/geo/.cache
curl -fL -o scripts/geo/.cache/cities15000.zip \
  https://download.geonames.org/export/dump/cities15000.zip
curl -fL -o scripts/geo/.cache/countryInfo.txt \
  https://download.geonames.org/export/dump/countryInfo.txt
curl -fL -o scripts/geo/.cache/admin1CodesASCII.txt \
  https://download.geonames.org/export/dump/admin1CodesASCII.txt
curl -fL -o scripts/geo/.cache/ne_110m_land.zip \
  https://naciscdn.org/naturalearth/110m/physical/ne_110m_land.zip
```

## 2. Build

```sh
uv run --no-project python scripts/geo/build_cities.py
bash scripts/geo/build_land.sh
```

### build_cities.py

Builds `cities.json` (tier 1) and `cities-more.json` (tier 2) from
`cities15000.txt`.

Tier 1 selection:

1. every city with population >= 750,000
2. every national capital (feature code `PPLC`)
3. for every IANA zone in the file's `timezone` column that still has no
   selected city, that zone's most populous city

Tier 2 selection: every remaining city with population >= 100,000 (same row
shape, same conventions). The app loads tier 1 eagerly and tier 2 lazily so
mid-size cities stay searchable without bloating first load.

Rows are sorted by population desc, then name, then id. JSON is compact
(`separators=(",",":")`), `ensure_ascii=False`, stable key order — byte-identical
across runs for the same inputs. Rows with an empty timezone column are dropped.
`alt` holds up to 5 printable-ASCII alternate names that differ from the
primary/ascii name; omitted when none qualify. The script also reports the
number of (name, admin1, country) collisions across both tiers (rows sharing
that triple are still distinguishable by `id`; current count: 10 keys / 20
rows).

Current output: tier 1 978 rows, all 356 IANA zones present in the source file
(253,204 bytes raw, 66,425 bytes gzip); tier 2 5,411 rows (1,353,347 bytes
raw, 336,892 bytes gzip; target < 400 KB gzip, if it grows past the target
raise `POP_MORE_THRESHOLD` to 150,000 and rebuild). Same-named cities are
distinguished by admin1 where the source allows it - note Portland (Maine,
population 66,881 in the source) falls below the tier 2 threshold, so only
Portland (Oregon) has a row in either tier.

### build_land.sh

Uses `pnpx -y mapshaper` (mapshaper 0.8.21 at build time). mapshaper cannot
read the `.zip` directly, so the `.shp` is extracted to a temp dir first:

```sh
pnpx -y mapshaper ne_110m_land.shp -simplify 30% keep-shapes \
  -o packages/geo/data/land-110m.json format=topojson quantization=1e5
```

Current output: 33,996 bytes raw, 9,758 bytes gzip (target < 120 KB raw).

### build_zone_names.py

Builds `zone-names.json` and `countries.json` from pinned sources — no host
`Intl`, no host `/usr/share/zoneinfo`:

```sh
uv run --no-project --with tzdata python scripts/geo/build_zone_names.py
```

(`PYTHONTZPATH=""` is set inside the script so the PyPI `tzdata` wheel —
not the host db — is authoritative; tzdata 2026f at time of writing.)

Inputs:

1. **tzdata tab files** (`zone1970.tab` + `zone.tab`, plus `UTC`): the zone
   list and each zone's country code. Only the _first_ code of a row is kept:
   zone1970.tab lists the most-populous country first, and the secondary
   codes on multi-country rows are curio/research-station entries (e.g.
   `JP,AU … Asia/Tokyo … Eyre Bird Observatory` — a Nullarbor observatory
   that unofficially keeps Tokyo time). The country set is unchanged: every
   country is the primary code on at least one row.
2. **Abbreviations/offsets** via `zoneinfo` at 2026-01-15T12:00Z,
   2026-07-15T12:00Z and the same two in 2027. `std` = the state with the
   smaller UTC offset (winter/standard time in every current zone: positive
   DST raises the offset, and tzdb's "negative DST" for Europe/Dublin keeps
   the winter offset lower — Dublin therefore comes out `std` GMT/0,
   `dst` IST/+60, which is the semantically correct pairing for callers that
   compute `isDst = offset != std.offset`). `dst` = the other state when its
   code/offset differ, else `null`. Numeric abbreviations (`+05`, `-03`,
   `+0545`) become `code: null`; `packages/geo/src/zones.ts` renders
   `UTC±H[:MM]` from the offset instead.
3. **CLDR English long names**: `timeZoneNames.json` (metazone `long` names)
   and `metaZones.json` (zone -> metazone) from the latest `unicode-org/cldr-json`
   release tag (resolved via the GitHub API; at time of writing 49.0.0).
   Downloads are cached under `scripts/geo/.cache/cldr/<tag>/`; tag + file
   sha256s are recorded in `meta.json`. Zone -> metazone resolution: the
   CLDR mapZone list when unambiguous, else `metazoneInfo` (the entry
   without `_to` = current; zones whose whole history is stale, e.g.
   Asia/Amman since 2022, get no metazone), with a small legacy-alias table
   (Asia/Kolkata -> Asia/Calcutta, America/Nuuk -> America/Godthab, …).
   Long names: `std` = `long.standard` (fallback `long.generic`); `dst` =
   `long.daylight` (fallback `generic`, then `standard`). `UTC` has its own
   zone-section entry (`Etc/UTC` -> "Coordinated Universal Time"). Each zone
   also gets an optional `exemplar` (the zone-section `exemplarCity`, e.g.
   "São Paulo"); `zones.ts` ignores it — it is display metadata.
4. **Populations** from `cities.json`: `pop` = sum of catalog city
   populations in the zone (popularity ranking for ambiguous codes like IST).
5. **Country names** from GeoNames `countryInfo.txt` (CC BY 4.0, cached in
   step 1). `countries.json` rows are sorted by name; each country's `zones`
   are ordered by the zone's biggest catalog city population (desc), then id.

Output is deterministic JSON (sorted keys, compact separators,
`ensure_ascii=False`, no trailing newline — same convention as
`cities.json`). Current output: zone-names.json 73,878 bytes raw / 9,981
bytes gzip (419 zones); countries.json 18,558 bytes raw / 5,134 bytes gzip
(247 countries).

Verify (run twice, hashes must be identical):

```sh
sha256sum packages/geo/data/zone-names.json packages/geo/data/countries.json
```

## 3. Verify reproducibility

```sh
sha256sum packages/geo/data/cities.json packages/geo/data/cities-more.json packages/geo/data/land-110m.json
# re-run both build commands, hashes must be identical
```

Notes on known gaps:

- `Pacific/Chatham` (Waitangi) and `Australia/Lord_Howe` do not appear in the
  source file at all — both settlements are far below the 15,000 population
  cutoff of `cities15000` — so they have no catalog rows. The app must treat
  these zones as zone-only (no city marker), which is already supported.
