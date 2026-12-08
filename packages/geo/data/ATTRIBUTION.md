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
