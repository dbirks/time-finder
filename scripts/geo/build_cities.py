#!/usr/bin/env python3
"""Build packages/geo/data/cities.json (tier 1) and cities-more.json (tier 2)
from GeoNames dump files.

Sources (downloaded into scripts/geo/.cache/, gitignored):
  - cities15000.zip        (cities with population >= 15000, tab-separated)
  - countryInfo.txt        (ISO code -> country name)
  - admin1CodesASCII.txt   (admin1 fccode -> name)

Selection rules (tier 1, cities.json):
  1. every city with population >= 750,000
  2. every national capital (feature code PPLC)
  3. for every IANA zone present in the file's timezone column that still has
     no selected city, that zone's most populous city

Selection rules (tier 2, cities-more.json, lazy-loaded by the app):
  - every remaining city with population >= 100,000 (same row shape)

Outputs: compact deterministic JSON arrays sorted by population desc, then
name, then id.

Usage:  uv run --no-project python scripts/geo/build_cities.py
Standard library only.
"""

from __future__ import annotations

import hashlib
import json
import re
import zipfile
from datetime import datetime, timezone
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
CACHE_DIR = REPO_ROOT / "scripts" / "geo" / ".cache"
OUT_PATH = REPO_ROOT / "packages" / "geo" / "data" / "cities.json"
OUT_MORE_PATH = REPO_ROOT / "packages" / "geo" / "data" / "cities-more.json"
META_PATH = REPO_ROOT / "packages" / "geo" / "data" / "meta.json"

POP_THRESHOLD = 750_000
POP_MORE_THRESHOLD = 100_000
LATIN_RE = re.compile(r"^[ -~]+$")  # printable ASCII only


def fail(msg: str) -> None:
    raise SystemExit(f"build_cities: {msg}")


def sha256_of(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def load_country_names(path: Path) -> dict[str, str]:
    """ISO code -> country name from countryInfo.txt.

    Columns: 0 ISO alpha-2, 1 ISO alpha-3, 2 ISO numeric, 3 FIPS, 4 country name.
    """
    names: dict[str, str] = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        if not line or line.startswith("#"):
            continue
        parts = line.split("\t")
        if len(parts) >= 5 and len(parts[0]) == 2:
            names[parts[0]] = parts[4].strip()
    return names


def load_admin1_names(path: Path) -> dict[str, str]:
    """admin1 fccode (e.g. \"FR.11\") -> ascii name from admin1CodesASCII.txt.

    Columns: fccode, name, asciiname, geonameid.
    """
    names: dict[str, str] = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        if not line or line.startswith("#"):
            continue
        parts = line.split("\t")
        if len(parts) != 4:
            continue
        name = parts[2].strip() or parts[1].strip()
        names[parts[0].strip()] = name
    return names


def main() -> None:
    cache_zip = CACHE_DIR / "cities15000.zip"
    cache_cities = CACHE_DIR / "cities15000.txt"
    cache_country = CACHE_DIR / "countryInfo.txt"
    cache_admin1 = CACHE_DIR / "admin1CodesASCII.txt"
    for p in (cache_zip, cache_country, cache_admin1):
        if not p.is_file():
            fail(f"missing cache file {p}; download it first (see scripts/geo/README.md)")

    if not cache_cities.is_file():
        with zipfile.ZipFile(cache_zip) as zf:
            zf.extractall(CACHE_DIR)
    if not cache_cities.is_file():
        fail(f"{cache_cities} was not produced by extracting {cache_zip}")

    countries = load_country_names(cache_country)
    admin1s = load_admin1_names(cache_admin1)

    # Parse cities. Columns (0-based):
    # 0 geonameid 1 name 2 asciiname 3 alternatenames 4 lat 5 lon
    # 6 fclass 7 fcode 8 ccc 9 cc2 10 admin1 (local code) 11 admin2
    # 12 admin3 13 admin4 14 population 15 elevation 16 dem 17 timezone
    # 18 modificationdate
    cities: list[dict] = []
    with cache_cities.open(encoding="utf-8") as f:
        for lineno, line in enumerate(f, 1):
            parts = line.rstrip("\n").split("\t")
            if len(parts) < 18:
                fail(f"cities15000.txt line {lineno}: expected >= 18 columns, got {len(parts)}")
            tz = parts[17].strip()
            if not tz:
                continue
            try:
                lat = round(float(parts[4]), 4)
                lon = round(float(parts[5]), 4)
            except ValueError:
                fail(f"cities15000.txt line {lineno}: bad coordinates")
            pop_raw = parts[14].strip()
            pop = int(pop_raw) if pop_raw.isdigit() else 0
            cities.append(
                {
                    "id": parts[0].strip(),
                    "name_utf8": parts[1].strip(),
                    "name_ascii": parts[2].strip(),
                    "alternatenames": parts[3],
                    "fcode": parts[7].strip(),
                    "countryCode": parts[8].strip(),
                    "cc2": parts[9].strip(),
                    "admin1_code": parts[10].strip(),
                    "tz": tz,
                    "lat": lat,
                    "lon": lon,
                    "pop": pop,
                }
            )
    if not cities:
        fail("no city rows parsed")

    # Step 1+2: population threshold or national capital.
    selected_ids: set[str] = set()
    for c in cities:
        if c["pop"] >= POP_THRESHOLD or c["fcode"] == "PPLC":
            selected_ids.add(c["id"])

    # Step 3: cover every IANA zone that appears in the file.
    by_tz: dict[str, list[dict]] = {}
    for c in cities:
        by_tz.setdefault(c["tz"], []).append(c)
    for tz, members in by_tz.items():
        if any(c["id"] in selected_ids for c in members):
            continue
        most_populous = sorted(members, key=lambda c: (-c["pop"], c["id"]))[0]
        selected_ids.add(most_populous["id"])

    # Build output rows.
    def latin_alts(raw: str, primary: str, ascii_name: str) -> list[str] | None:
        alts: list[str] = []
        seen = {primary, ascii_name}
        for alt in raw.split(","):
            alt = alt.strip()
            if not alt or alt in seen or not LATIN_RE.match(alt):
                continue
            seen.add(alt)
            alts.append(alt)
            if len(alts) == 5:
                break
        return alts or None

    missing_country: set[str] = set()

    def make_row(c: dict) -> dict:
        name = c["name_ascii"] if c["name_ascii"] else c["name_utf8"]
        cc = c["countryCode"]
        if cc not in countries:
            missing_country.add(cc)
        admin1 = ""
        if c["admin1_code"]:
            admin1 = admin1s.get(f"{cc}.{c['admin1_code']}", "")
            if not admin1 and c["cc2"]:
                admin1 = admin1s.get(f"{c['cc2']}.{c['admin1_code']}", "")
        row = {
            "id": c["id"],
            "name": name,
            "asciiName": c["name_ascii"],
            "admin1": admin1,
            "countryCode": cc,
            "country": countries.get(cc, ""),
            "timeZone": c["tz"],
            "lat": c["lat"],
            "lon": c["lon"],
            "population": c["pop"],
        }
        alts = latin_alts(c["alternatenames"], c["name_utf8"], c["name_ascii"])
        if alts:
            row["alt"] = alts
        return row

    rows: list[dict] = [make_row(c) for c in cities if c["id"] in selected_ids]
    more_rows: list[dict] = [
        make_row(c)
        for c in cities
        if c["id"] not in selected_ids and c["pop"] >= POP_MORE_THRESHOLD
    ]

    if missing_country:
        fail(f"countryInfo.txt missing country codes: {sorted(missing_country)}")

    rows.sort(key=lambda r: (-r["population"], r["name"], r["id"]))
    more_rows.sort(key=lambda r: (-r["population"], r["name"], r["id"]))

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    payload = json.dumps(rows, ensure_ascii=False, separators=(",", ":"))
    OUT_PATH.write_text(payload, encoding="utf-8")
    payload_more = json.dumps(more_rows, ensure_ascii=False, separators=(",", ":"))
    OUT_MORE_PATH.write_text(payload_more, encoding="utf-8")

    # Update meta.json (preserve any other sections, e.g. "land").
    meta: dict = {}
    if META_PATH.is_file():
        try:
            meta = json.loads(META_PATH.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            fail(f"existing {META_PATH} is not valid JSON")
    meta["cities"] = {
        "source": "GeoNames cities15000",
        "url": "https://download.geonames.org/export/dump/cities15000.zip",
        "license": "CC BY 4.0",
        "downloaded": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        "sha256": sha256_of(cache_zip),
        "count": len(rows),
    }
    more_meta = {
        "source": "GeoNames cities15000",
        "url": "https://download.geonames.org/export/dump/cities15000.zip",
        "license": "CC BY 4.0",
        "downloaded": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        "sha256": sha256_of(cache_zip),
        "threshold": POP_MORE_THRESHOLD,
        "count": len(more_rows),
    }
    # Keep "citiesMore" directly after "cities" in the file.
    ordered: dict = {}
    for k, v in meta.items():
        if k == "citiesMore":
            continue
        ordered[k] = v
        if k == "cities":
            ordered["citiesMore"] = more_meta
    if "citiesMore" not in ordered:
        ordered["citiesMore"] = more_meta
    meta = ordered
    META_PATH.write_text(
        json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )

    import gzip

    gz = gzip.compress(payload.encode("utf-8"), compresslevel=9)
    gz_more = gzip.compress(payload_more.encode("utf-8"), compresslevel=9)
    print(f"rows: {len(rows)}")
    print(f"zones covered: {len({r['timeZone'] for r in rows})}")
    print(f"out bytes: {len(payload.encode('utf-8'))}")
    print(f"gzip bytes: {len(gz)}")
    print(f"more rows: {len(more_rows)} (population >= {POP_MORE_THRESHOLD}, not in tier 1)")
    print(f"more out bytes: {len(payload_more.encode('utf-8'))}")
    print(f"more gzip bytes: {len(gz_more)}")

    # Collision report: (name, admin1, country) must distinguish same-named cities.
    keys = {}
    for r in rows + more_rows:
        keys.setdefault((r["name"], r["admin1"], r["country"]), []).append(r["id"])
    colliding = {k: v for k, v in keys.items() if len(v) > 1}
    print(f"(name, admin1, country) collisions: {len(colliding)} keys, "
          f"{sum(len(v) for v in colliding.values())} rows")
    print(f"wrote {OUT_PATH}")
    print(f"wrote {OUT_MORE_PATH}")
    print(f"wrote {META_PATH}")


if __name__ == "__main__":
    main()
