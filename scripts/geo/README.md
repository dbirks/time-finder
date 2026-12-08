# Geo data build scripts

Generate the static data files under `packages/geo/data/`:

- `cities.json` — city/zone search catalog (GeoNames, CC BY 4.0)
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

Selection from `cities15000.txt`:

1. every city with population >= 750,000
2. every national capital (feature code `PPLC`)
3. for every IANA zone in the file's `timezone` column that still has no
   selected city, that zone's most populous city

Rows are sorted by population desc, then name, then id. JSON is compact
(`separators=(",",":")`), `ensure_ascii=False`, stable key order — byte-identical
across runs for the same inputs. Rows with an empty timezone column are dropped.
`alt` holds up to 5 printable-ASCII alternate names that differ from the
primary/ascii name; omitted when none qualify.

Current output: 978 rows, all 356 IANA zones present in the source file
(253,204 bytes raw, 66,425 bytes gzip).

### build_land.sh

Uses `pnpx -y mapshaper` (mapshaper 0.8.21 at build time). mapshaper cannot
read the `.zip` directly, so the `.shp` is extracted to a temp dir first:

```sh
pnpx -y mapshaper ne_110m_land.shp -simplify 30% keep-shapes \
  -o packages/geo/data/land-110m.json format=topojson quantization=1e5
```

Current output: 33,996 bytes raw, 9,758 bytes gzip (target < 120 KB raw).

## 3. Verify reproducibility

```sh
sha256sum packages/geo/data/cities.json packages/geo/data/land-110m.json
# re-run both build commands, hashes must be identical
```

Notes on known gaps:

- `Pacific/Chatham` (Waitangi) and `Australia/Lord_Howe` do not appear in the
  source file at all — both settlements are far below the 15,000 population
  cutoff of `cities15000` — so they have no catalog rows. The app must treat
  these zones as zone-only (no city marker), which is already supported.
