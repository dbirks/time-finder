# Data attribution

## cities.json — GeoNames

Contains data from GeoNames (https://www.geonames.org/), licensed under CC BY 4.0.

Extract: `cities15000` (cities with population >= 15000), supplemented with
`countryInfo.txt` (country names) and `admin1CodesASCII.txt` (first-level admin
names). Downloaded 2026-12-08 (see `meta.json` for URLs and file hashes).

## land-110m.json — Natural Earth

Made with Natural Earth. Free vector and raster map data @ naturalearthdata.com.

Dataset: 1:110m physical land (`ne_110m_land`), public domain. Simplified to
30% and converted to TopoJSON with mapshaper (see `meta.json`).

## zone-names.json — IANA tzdatabase + Unicode CLDR

Zone abbreviations and UTC offsets from the IANA Time Zone Database
distributed by the PyPI `tzdata` package (2026f), under the BSD-3-Clause-style
tz database license (https://www.iana.org/copyright).

English long names ("Pacific Standard Time", …) and the zone -> metazone
mapping are derived from the Unicode Common Locale Data Repository (CLDR),
Copyright 1991–2026 Unicode, Inc. and its licensors, licensed under the
Unicode License v3 (https://www.unicode.org/licenses/cldr/). Source files:
`cldr-dates-full/main/en/timeZoneNames.json` and
`cldr-core/supplemental/metaZones.json` from release 49.0.0 of
`unicode-org/cldr-json` (file hashes in `meta.json`).

## countries.json — GeoNames + IANA tzdatabase

Country names from GeoNames (https://www.geonames.org/), licensed under
CC BY 4.0, extract `countryInfo.txt` (downloaded 2026-12-08). The zone ->
country mapping comes from the tzdata `zone1970.tab`/`zone.tab` files (see
`zone-names.json` above and `scripts/geo/README.md`).
