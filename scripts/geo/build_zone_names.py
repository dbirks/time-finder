#!/usr/bin/env python3
"""Build packages/geo/data/zone-names.json and countries.json.

Pinned sources (no host Intl, no host zoneinfo):
  - PyPI ``tzdata`` (IANA timezone database): the zone list + country codes
    come from its ``zone1970.tab``/``zone.tab``; abbreviations and offsets
    come from ``zoneinfo`` with ``PYTHONTZPATH=""`` so the host database is
    never consulted.
  - CLDR (unicode-org/cldr-json, latest release tag resolved via the GitHub
    API): English long names (``timeZoneNames.json``) and the zone ->
    metazone mapping (``metaZones.json``). Downloads are cached under
    ``scripts/geo/.cache/cldr/<tag>/``.
  - GeoNames ``countryInfo.txt`` (country names, CC BY 4.0), cached under
    ``scripts/geo/.cache/`` (see scripts/geo/README.md step 1).
  - ``packages/geo/data/cities.json`` (built by build_cities.py) for the
    per-zone population sums and the country zone ordering.

std/dst rule: std = the sampled state with the smaller UTC offset (winter/
standard time in every current zone: positive DST raises the offset, and
tzdb's "negative DST" for Europe/Dublin keeps the winter offset lower).
dst = the other sampled state when its code/offset differ, else null.

cldrShort rule: a state's ``cldrShort`` is true when its tzdb code equals
the CLDR en short metazone name (``short.standard`` for std,
``short.daylight`` for dst). Zones sharing a code but not carrying their
metazone's CLDR short name (e.g. Asia/Manila under "PST", whose metazone
Philippines has no short name) are false, so consumers rank the zone people
expect (America/Los_Angeles for PST) first. Exception: CLDR gives the
"GMT" short name to the GMT metazone, but the canonical Greenwich zone
sits under the "British" metazone, which has no short name — a zone whose
long standard name is "Greenwich Mean Time" also counts, so "gmt" resolves
to London, not West Africa.

Usage:  uv run --no-project --with tzdata python scripts/geo/build_zone_names.py
"""

from __future__ import annotations

import gzip
import hashlib
import json
import os
import re
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

# Force zoneinfo to fall back to the PyPI tzdata package, never the host db.
os.environ["PYTHONTZPATH"] = ""

import tzdata  # noqa: E402  (must come after PYTHONTZPATH is set)
from zoneinfo import ZoneInfo  # noqa: E402

REPO_ROOT = Path(__file__).resolve().parents[2]
CACHE_DIR = REPO_ROOT / "scripts" / "geo" / ".cache"
CLDR_CACHE = CACHE_DIR / "cldr"
DATA_DIR = REPO_ROOT / "packages" / "geo" / "data"
ZONE_NAMES_PATH = DATA_DIR / "zone-names.json"
COUNTRIES_PATH = DATA_DIR / "countries.json"
CITIES_PATH = DATA_DIR / "cities.json"
META_PATH = DATA_DIR / "meta.json"
COUNTRY_INFO = CACHE_DIR / "countryInfo.txt"

# Four samples a year apart at solstice-adjacent noon UTC: two "winter" and
# two "summer" instants, so a rule change between 2026 and 2027 is visible.
SAMPLE_INSTANTS = [
    "2026-01-15T12:00:00+00:00",
    "2026-07-15T12:00:00+00:00",
    "2027-01-15T12:00:00+00:00",
    "2027-07-15T12:00:00+00:00",
]

# Abbreviations that are just numbers ("+05", "-03", "+0545") are not codes.
NUMERIC_RE = re.compile(r"^[+-]?\d")

CLDR_API = "https://api.github.com/repos/unicode-org/cldr-json/releases/latest"
CLDR_RAW = "https://raw.githubusercontent.com/unicode-org/cldr-json/{tag}/cldr-json"
CLDR_FILES = {
    "timeZoneNames.json": "cldr-dates-full/main/en/timeZoneNames.json",
    "metaZones.json": "cldr-core/supplemental/metaZones.json",
}

# Zones missing from CLDR's mapZone list whose metazoneInfo entry lives under
# a legacy city name (zone -> metazoneInfo path).
METAZONE_INFO_ALIASES = {
    "Africa/Asmara": "Africa/Asmera",
    "America/Atikokan": "America/Coral_Harbour",
    "America/Nuuk": "America/Godthab",
    "Atlantic/Faroe": "Atlantic/Faeroe",
    "Asia/Ho_Chi_Minh": "Asia/Saigon",
    "Asia/Kathmandu": "Asia/Katmandu",
    "Asia/Kolkata": "Asia/Calcutta",
    "Asia/Yangon": "Asia/Rangoon",
    "Europe/Kyiv": "Europe/Kiev",
    "Pacific/Kanton": "Pacific/Enderbury",
}


def fail(msg: str) -> None:
    raise SystemExit(f"build_zone_names: {msg}")


def sha256_of(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def http_get(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "time-finder-build"})
    with urllib.request.urlopen(req, timeout=60) as resp:  # noqa: S310 (fixed URLs)
        return resp.read()


def norm(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", s.lower()).strip()


def tab_zones() -> tuple[list[str], dict[str, set[str]]]:
    """Zone list and primary ISO country code per zone from the tab files.

    zone1970.tab lists the most-populous country first in column 1; the
    secondary codes on multi-country rows are curio/research-station entries
    (e.g. Asia/Tokyo under AU via the Eyre Bird Observatory, Pacific/Auckland
    under AQ). Only the first code is kept so each zone is attributed to its
    primary country; the country set is unchanged (every country is primary
    on at least one row).
    """
    base = Path(tzdata.__file__).parent / "zoneinfo"
    zones = {"UTC"}
    countries: dict[str, set[str]] = {}
    for name in ("zone1970.tab", "zone.tab"):
        path = base / name
        if not path.is_file():
            fail(f"{path} not found in tzdata {tzdata.IANA_VERSION}")
        for line in path.read_text(encoding="utf-8").splitlines():
            if not line.strip() or line.startswith("#"):
                continue
            cols = line.split("\t")
            if len(cols) < 3:
                continue
            codes, zone = cols[0], cols[2]
            zones.add(zone)
            if codes != "-":
                first = next((c.strip() for c in re.split(r"[;,]", codes) if c.strip()), None)
                if first:
                    countries.setdefault(zone, set()).add(first)
    return sorted(zones), countries


def zone_states(zone: str) -> list[tuple[str, int, int]]:
    """Deduped (abbrev, offset-minutes, dst-minutes) states across samples."""
    zi = ZoneInfo(zone)
    states: list[tuple[str, int, int]] = []
    seen: set[tuple[str, int]] = set()
    for iso in SAMPLE_INSTANTS:
        local = datetime.fromisoformat(iso).astimezone(zi)
        key = (local.tzname() or "", int(local.utcoffset().total_seconds()) // 60)
        if key in seen:
            continue
        seen.add(key)
        states.append((key[0], key[1], int(local.dst().total_seconds()) // 60))
    if not states:
        fail(f"no samples for {zone}")
    return states


def std_dst(states: list[tuple[str, int, int]]) -> tuple[
    tuple[str, int, int], tuple[str, int, int] | None
]:
    """std = smaller offset; dst = the other state if it differs, else None."""
    std = min(states, key=lambda s: (s[1], s[0]))
    others = [s for s in states if (s[0], s[1]) != (std[0], std[1])]
    dst = max(others, key=lambda s: abs(s[1] - std[1])) if others else None
    return std, dst


def cldr_files() -> tuple[str, dict[str, Path], dict[str, str]]:
    """Latest CLDR release tag + cached file paths + their sha256s."""
    try:
        tag = str(json.loads(http_get(CLDR_API))["tag_name"])
    except Exception as exc:  # network/API problem: fall back to any cache
        existing = sorted(p.name for p in CLDR_CACHE.glob("*") if p.is_dir()) if CLDR_CACHE.is_dir() else []
        if not existing:
            fail(f"cannot resolve CLDR tag and no cache: {exc}")
        tag = existing[-1]
        print(f"warning: CLDR API unreachable, using cached tag {tag}", file=sys.stderr)
    out_dir = CLDR_CACHE / tag
    out_dir.mkdir(parents=True, exist_ok=True)
    paths: dict[str, Path] = {}
    hashes: dict[str, str] = {}
    for name, rel in CLDR_FILES.items():
        f = out_dir / name
        if not f.is_file():
            f.write_bytes(http_get(CLDR_RAW.format(tag=tag) + "/" + rel))
        paths[name] = f
        hashes[name] = sha256_of(f)
    return tag, paths, hashes


def flatten_metazone_info(info: object) -> dict[tuple[str, ...], str]:
    """metazoneInfo -> {zone path tuple: current metazone}.

    Current = the usesMetazone entry without ``_to``. Zones whose whole
    history is stale (no open-ended entry, e.g. Asia/Amman since 2022) get no
    metazone rather than a misleading old one.
    """
    out: dict[tuple[str, ...], str] = {}

    def walk(d: dict, prefix: tuple[str, ...]) -> None:
        for key, val in d.items():
            if isinstance(val, dict):
                walk(val, prefix + (key,))
            elif isinstance(val, list):
                current = [
                    e["usesMetazone"]["_mzone"]
                    for e in val
                    if isinstance(e, dict) and "_to" not in e["usesMetazone"]
                ]
                if current:
                    out[prefix + (key,)] = current[0]

    if isinstance(info, dict):
        walk(info, ())
    return out


def build_exemplar_index(zone_section: dict) -> dict[str, str]:
    """norm(city key or exemplarCity) -> exemplarCity, from the zone section."""
    idx: dict[str, str] = {}

    def walk(d: dict) -> None:
        for key, val in d.items():
            if isinstance(val, dict) and "exemplarCity" in val:
                idx.setdefault(norm(key), val["exemplarCity"])
                idx.setdefault(norm(str(val["exemplarCity"])), val["exemplarCity"])
            elif isinstance(val, dict):
                walk(val)

    walk(zone_section)
    return idx


def zone_section_long(zone_section: dict, zone: str) -> str | None:
    """long.standard for a zone with its own zone-section entry (Etc/UTC)."""
    if zone == "UTC":
        entry = zone_section.get("Etc", {}).get("UTC")
        if isinstance(entry, dict):
            long = entry.get("long")
            if isinstance(long, dict) and isinstance(long.get("standard"), str):
                return long["standard"]
    return None


def resolve_metazone(
    zone: str,
    map_zones: dict[str, set[str]],
    info_paths: dict[tuple[str, ...], str],
) -> str | None:
    """Current metazone id for a zone, or None.

    1. The CLDR mapZone list, when the zone maps to exactly one metazone.
    2. Otherwise metazoneInfo (exact path, legacy alias, then last-segment
       match against legacy city keys such as America/Indianapolis).
    """
    cands = sorted(map_zones.get(zone, ()))
    if len(cands) == 1:
        return cands[0]
    path = tuple(zone.split("/"))
    if cands:
        via_info = info_paths.get(path)
        return via_info if via_info in cands else cands[0]
    alias = METAZONE_INFO_ALIASES.get(zone, zone)
    via_alias = info_paths.get(tuple(alias.split("/")))
    if via_alias:
        return via_alias
    last = zone.rsplit("/", 1)[-1]
    matches = sorted(p for p in info_paths if p[-1] == last)
    if matches:
        return info_paths[matches[0]]
    return None


def long_name(metazones: dict, mzid: str | None, kind: str) -> str | None:
    """English long name: standard for std, daylight (fallback generic) for dst."""
    if not mzid:
        return None
    entry = metazones.get(mzid)
    if not isinstance(entry, dict):
        return None
    long = entry.get("long")
    if not isinstance(long, dict):
        return None
    if kind == "std":
        name = long.get("standard") or long.get("generic")
    else:
        name = long.get("daylight") or long.get("generic") or long.get("standard")
    return name if isinstance(name, str) else None


def cldr_short(metazones: dict, mzid: str | None, kind: str, code: str | None) -> bool:
    """True when `code` is the CLDR en short metazone name for this state.

    kind "std" compares against ``short.standard`` and "dst" against
    ``short.daylight`` of the zone's metazone (see module docstring for the
    Greenwich/GMT exception).
    """
    if not code:
        return False
    entry = metazones.get(mzid) if mzid else None
    if isinstance(entry, dict):
        short = entry.get("short")
        if isinstance(short, dict):
            name = short.get("standard" if kind == "std" else "daylight")
            if isinstance(name, str) and name == code:
                return True
    return code == "GMT" and long_name(metazones, mzid, "std") == "Greenwich Mean Time"


def load_country_names(path: Path) -> dict[str, str]:
    """ISO alpha-2 -> English country name from GeoNames countryInfo.txt."""
    if not path.is_file():
        fail(f"{path} missing; download it first (scripts/geo/README.md step 1)")
    names: dict[str, str] = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        if not line or line.startswith("#"):
            continue
        parts = line.rstrip("\r\n").split("\t")
        if len(parts) > 4 and parts[0] and parts[4]:
            names[parts[0]] = parts[4]
    return names


def load_city_stats() -> tuple[dict[str, int], dict[str, int]]:
    """(sum of city populations per zone, biggest city population per zone)."""
    if not CITIES_PATH.is_file():
        fail(f"{CITIES_PATH} missing; run build_cities.py first")
    sums: dict[str, int] = {}
    biggest: dict[str, int] = {}
    for city in json.loads(CITIES_PATH.read_text(encoding="utf-8")):
        zone = city["timeZone"]
        pop = int(city["population"])
        sums[zone] = sums.get(zone, 0) + pop
        if pop > biggest.get(zone, 0):
            biggest[zone] = pop
    return sums, biggest


def main() -> None:
    zones, zone_countries = tab_zones()
    tag, cldr_paths, cldr_hashes = cldr_files()

    tzn = json.loads(cldr_paths["timeZoneNames.json"].read_text(encoding="utf-8"))
    mzt = json.loads(cldr_paths["metaZones.json"].read_text(encoding="utf-8"))
    dates = tzn["main"]["en"]["dates"]["timeZoneNames"]
    metazones = dates["metazone"]
    zone_section = dates["zone"]
    sup = mzt["supplemental"]["metaZones"]

    map_zones: dict[str, set[str]] = {}
    for entry in sup["metazones"]:
        m = entry["mapZone"]
        map_zones.setdefault(m["_type"], set()).add(m["_other"])
    info_src = sup["metazoneInfo"]
    if isinstance(info_src, dict) and "timezone" in info_src:
        info_src = info_src["timezone"]
    info_paths = flatten_metazone_info(info_src)
    exemplars = build_exemplar_index(zone_section)

    country_names = load_country_names(COUNTRY_INFO)
    pop_sum, pop_biggest = load_city_stats()

    zone_rows: dict[str, dict] = {}
    missing_metazone_names: set[str] = set()
    for zone in zones:
        std, dst = std_dst(zone_states(zone))
        mzid = resolve_metazone(zone, map_zones, info_paths)
        if mzid and mzid not in metazones:
            missing_metazone_names.add(mzid)
        std_name = long_name(metazones, mzid, "std") or zone_section_long(zone_section, zone)
        dst_name = long_name(metazones, mzid, "dst") if dst else None
        std_code = None if NUMERIC_RE.match(std[0]) else std[0]
        dst_code = None if dst is None or NUMERIC_RE.match(dst[0]) else dst[0]
        row: dict = {
            "std": {
                "code": std_code,
                "offset": std[1],
                "name": std_name,
                "cldrShort": cldr_short(metazones, mzid, "std", std_code),
            },
            "dst": None
            if dst is None
            else {
                "code": dst_code,
                "offset": dst[1],
                "name": dst_name,
                "cldrShort": cldr_short(metazones, mzid, "dst", dst_code),
            },
            "metazone": mzid,
            "countries": sorted(zone_countries.get(zone, ())),
            "pop": pop_sum.get(zone, 0),
        }
        exemplar = exemplars.get(norm(zone.rsplit("/", 1)[-1]))
        if exemplar:
            row["exemplar"] = exemplar
        zone_rows[zone] = row

    zone_names_payload = json.dumps(
        {"tzdb": tzdata.IANA_VERSION, "cldr": tag, "zones": zone_rows},
        sort_keys=True,
        separators=(",", ":"),
        ensure_ascii=False,
    )

    by_country: dict[str, set[str]] = {}
    for zone, codes in zone_countries.items():
        for code in codes:
            by_country.setdefault(code, set()).add(zone)
    country_rows = [
        {
            "code": code,
            "name": country_names.get(code, code),
            "zones": sorted(
                by_country[code], key=lambda z: (-pop_biggest.get(z, 0), z)
            ),
        }
        for code in sorted(by_country)
    ]
    country_rows.sort(key=lambda r: (r["name"], r["code"]))
    countries_payload = json.dumps(
        country_rows, separators=(",", ":"), ensure_ascii=False
    )

    ZONE_NAMES_PATH.write_text(zone_names_payload, encoding="utf-8")
    COUNTRIES_PATH.write_text(countries_payload, encoding="utf-8")

    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    if META_PATH.is_file():
        try:
            old_meta = json.loads(META_PATH.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            fail(f"existing {META_PATH} is not valid JSON")
    else:
        old_meta = {}
    meta = old_meta
    meta["zoneNames"] = {
        "source": "IANA tzdatabase via PyPI tzdata + CLDR English long names",
        "tzdb": tzdata.IANA_VERSION,
        "cldr": tag,
        "cldrUrls": [CLDR_RAW.format(tag=tag) + "/" + rel for rel in CLDR_FILES.values()],
        "cldrSha256": cldr_hashes,
        "license": "tzdatabase (BSD-3-Clause-style) + CLDR (Unicode License v3)",
        "downloaded": today,
        "count": len(zones),
    }
    meta["countries"] = {
        "source": "tzdata zone1970.tab/zone.tab country codes + GeoNames countryInfo.txt names",
        "url": "https://download.geonames.org/export/dump/countryInfo.txt",
        "license": "CC BY 4.0",
        "downloaded": today,
        "count": len(country_rows),
    }
    # Keep the existing "downloaded" date when the source data is unchanged
    # (same source, hashes and counts), so the dates only move when the data
    # actually changed.
    for section, identity in (
        ("zoneNames", ("source", "license", "count", "tzdb", "cldr", "cldrSha256")),
        ("countries", ("source", "license", "count", "url")),
    ):
        old = old_meta.get(section)
        if isinstance(old, dict) and all(
            old.get(key) == meta[section].get(key) for key in identity
        ):
            meta[section]["downloaded"] = old["downloaded"]
    META_PATH.write_text(
        json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )

    for label, payload in (("zone-names.json", zone_names_payload), ("countries.json", countries_payload)):
        raw = len(payload.encode("utf-8"))
        gz = len(gzip.compress(payload.encode("utf-8"), compresslevel=9))
        print(f"{label}: {raw} bytes raw, {gz} bytes gzip")
    if missing_metazone_names:
        print(
            f"warning: metazone ids missing from en timeZoneNames: {sorted(missing_metazone_names)}",
            file=sys.stderr,
        )
    print(f"zones: {len(zones)} (tzdb {tzdata.IANA_VERSION}, CLDR {tag})")
    print(f"countries: {len(country_rows)}")
    print(f"wrote {ZONE_NAMES_PATH}")
    print(f"wrote {COUNTRIES_PATH}")
    print(f"wrote {META_PATH}")


if __name__ == "__main__":
    main()
