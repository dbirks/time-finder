# Data update runbook

How to regenerate every generated data file with the documented commands. Verified reproducible on 2026-12-08.

## When to update

- **IANA tzdb release**: the `tzdb check` workflow (`.github/workflows/tzdb-check.yml`,
  daily 06:17 UTC) opens or comments on a `tzdb`-labelled issue when the bundled
  tzdb is older than `https://data.iana.org/time-zones/tzdb/version`. Update
  `@js-joda/timezone`, `TZDB_VERSION` in `packages/timezones/src/provider.ts`,
  the version strings in `packages/timezones/README.md`, then the fixtures (step 4).
- **GeoNames / Natural Earth / CLDR refresh**: optional, when catalog data or
  country names go stale. Re-run steps 1–3 and update `meta.json` dates.
- Never edit generated files by hand; regenerate them.

## Reviewing `packages/geo/data/common-codes.json`

`common-codes.json` is hand-curated (not generated): conventional English
letter codes for zones whose tzdb abbreviation is numeric (ADR-0007). After
every tzdb bump, re-check each entry against the new release — drop entries
for zones that gained an alphabetic tzdb code (the table must never shadow
one) and consider adding widely used conventional codes — then run
`pnpm exec vitest run packages/geo`, which asserts no entry overrides an
alphabetic tzdb code.

## Prerequisites

`uv` (Python stdlib + PyPI packages via `uv run`), `pnpm`/`pnpx` (mapshaper is
fetched on demand). Downloads land in the gitignored cache `scripts/geo/.cache/`.

## 1. Download source files (cache)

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

Record each URL and its `sha256sum` in `packages/geo/data/meta.json` (build scripts update most of it automatically).

## 2. Geo data (`packages/geo/data/`)

```sh
uv run --no-project python scripts/geo/build_cities.py        # cities.json, cities-more.json
uv run --no-project --with tzdata python scripts/geo/build_zone_names.py  # zone-names.json, countries.json
bash scripts/geo/build_land.sh                                # land-110m.json (+ meta.json land section)
```

The scripts print row counts, byte/gzip sizes and collision counts; compare
against the numbers recorded in `scripts/geo/README.md`. `build_zone_names.py`
resolves the latest CLDR release tag via the GitHub API and caches it under
`scripts/geo/.cache/cldr/<tag>/`; the tag and file hashes go into `meta.json`.

## 3. Polar land paths (`apps/web/src/components/map/land-polar.json`, `land-polar-south.json`)

Baked by reference tooling in `design/handoff/map/` (not a repo dependency):

```sh
cd design/handoff/map && npm install && node build-polar-land.cjs           # north view
node build-polar-land-south.cjs                                             # south view (ADR-0014)
```

Both scripts draw the same Natural Earth land with the same simplification and
smoothing; the south script projects the mirrored south-pole view
(`r = R·((90+lat)/152)^0.74`, angle `90°+lon`) and checks its projection
against the recorded formula at build time. Copy each script's output over the
committed file in `apps/web/src/components/map/`.

Known quirk: the scripts write compact `JSON.stringify(pkg)` while the committed
files are pretty-printed (2-space indent); the content is identical, only
whitespace differs. If byte-identity matters, run the output through
`pnpm exec prettier --write` before committing.

## 4. Reference fixtures (`fixtures/`) — after any tzdb bump

```sh
uv run --no-project --with tzdata python scripts/reference/gen_fixtures.py  # tz-reference.json
uv run --no-project --with astral  python scripts/reference/gen_solar.py    # solar-reference.json
```

Both are deterministic and record their tool versions (`tzdb`, `python`,
`astralVersion`) in the output. Regenerate `gen_fixtures.py` output whenever the
bundled tzdb changes; `gen_solar.py` only when `astral` is bumped.

## 5. Check afterwards

```sh
pnpm test          # engine tests + fixture parity tests (TZ engine vs tz-reference.json)
pnpm lint && pnpm exec prettier --check .
node scripts/tzdb/check.mjs   # must report outdated: false after a tzdb bump
```

Also verify the scripts print the expected row/byte counts (step 2) and `meta.json` dates/hashes match your downloads.

## Licences and attribution

- GeoNames data is CC BY 4.0; Natural Earth is public domain; zone
  abbreviations/offsets are IANA tzdatabase (BSD-3-Clause-style); long names
  are Unicode CLDR (Unicode License v3). Attribution text lives in
  `packages/geo/data/ATTRIBUTION.md` — keep it in sync with `meta.json`.
- When bumping `@js-joda/timezone` or CLDR/tzdata versions, update the version
  strings in `ATTRIBUTION.md` and `meta.json` to match.

## Reproducibility verification (2026-12-08)

Every generator above was run with the documented commands and compared to the
committed files with `cmp`:

| Output | Command | Result |
| --- | --- | --- |
| cities.json / cities-more.json | `build_cities.py` | byte-identical |
| zone-names.json / countries.json | `build_zone_names.py` | byte-identical |
| land-110m.json | `build_land.sh` (mapshaper 0.8.21) | byte-identical |
| land-polar.json | `build-polar-land.cjs` | identical content; committed file is pretty-printed |
| land-polar-south.json | `build-polar-land-south.cjs` (added 2026-12-09, ADR-0014) | identical content; committed file is pretty-printed |
| tz-reference.json | `gen_fixtures.py` (tzdata 2026.6 / tzdb 2026f) | byte-identical |
| solar-reference.json | `gen_solar.py` (astral 3.2) | byte-identical |

Source downloads were re-fetched on 2026-12-08 and matched the `meta.json`
sha256s exactly, so upstream had not moved.

### Version pins (proposed)

The commands above are not fully pinned; these versions were used and should be
pinned for strict reproducibility:

- PyPI `tzdata==2026.6` (IANA tzdb 2026f) — pin in the `--with` spec.
- PyPI `astral==3.2` — pin in the `--with` spec.
- `mapshaper@0.8.21` — `pnpx -y mapshaper` resolves to 0.8.21 today; pin `mapshaper@0.8.21` to survive upstream releases.
- CLDR release tag is resolved dynamically (49.0.0 at verification time);
  `meta.json` records the tag and hashes, which is the audit trail.
- Python 3.13.16 (uv-managed), uv 0.13.10, Node 26, pnpm 12.23.0.