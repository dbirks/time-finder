#!/usr/bin/env python3
"""Generate independent timezone reference fixtures using Python zoneinfo.

Uses the PyPI ``tzdata`` package (not the host /usr/share/zoneinfo) by
forcing ``PYTHONTZPATH=""`` before importing zoneinfo. Run with:

    uv run --no-project --with tzdata python scripts/reference/gen_fixtures.py

Output: fixtures/tz-reference.json (sorted keys, 2-space indent, trailing newline).
"""
import json
import os
import platform
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

# Force zoneinfo to fall back to the PyPI tzdata package, never the host db.
os.environ["PYTHONTZPATH"] = ""

import tzdata  # noqa: E402  (must come after PYTHONTZPATH is set)
from zoneinfo import ZoneInfo  # noqa: E402

UTC = timezone.utc

REPO_ROOT = Path(__file__).resolve().parents[2]
OUTPUT = REPO_ROOT / "fixtures" / "tz-reference.json"

CONVERSION_INSTANTS = [
    "2026-12-07T15:00Z",
    "2027-07-07T15:00Z",
    "2027-07-07T14:00Z",
    "2027-03-14T10:30Z",
    "2027-11-07T08:30Z",
    "2027-11-07T09:30Z",
    "2027-03-28T01:30Z",
    "2027-10-31T01:30Z",
]

CONVERSION_ZONES = [
    "America/Los_Angeles",
    "America/New_York",
    "America/Denver",
    "America/Phoenix",
    "America/St_Johns",
    "Europe/London",
    "Europe/Berlin",
    "Europe/Kyiv",
    "Asia/Kolkata",
    "Asia/Kathmandu",
    "Asia/Tokyo",
    "Australia/Sydney",
    "Australia/Lord_Howe",
    "Pacific/Chatham",
    "Pacific/Auckland",
    "Pacific/Kiritimati",
    "Pacific/Honolulu",
    "America/Sao_Paulo",
    "Africa/Johannesburg",
    "UTC",
]

LOCAL_TO_INSTANT = [
    ("America/Los_Angeles", "2027-03-14T02:30"),   # spring gap -> 0
    ("America/Los_Angeles", "2027-11-07T01:30"),   # autumn fold -> 2
    ("America/Los_Angeles", "2027-06-01T09:00"),   # normal -> 1
    ("Europe/London", "2027-03-28T01:30"),         # gap -> 0
    ("Europe/London", "2027-10-31T01:30"),         # fold -> 2
    ("Australia/Lord_Howe", "2027-04-04T01:45"),   # 30-min DST gap -> 0
    ("Australia/Lord_Howe", "2027-10-03T02:15"),   # 30-min DST fold -> 2
    ("Australia/Sydney", "2027-04-04T02:30"),      # southern fold -> 2
    ("Pacific/Chatham", "2027-04-04T03:00"),       # 45-min offset shift, wall time exists
    ("America/St_Johns", "2027-03-14T02:30"),      # Newfoundland gap -> 0
]

DAY_LENGTH_DATES = [
    ("America/Los_Angeles", "2027-03-14"),  # 23 h
    ("America/Los_Angeles", "2027-11-07"),  # 25 h
    ("America/Los_Angeles", "2027-06-01"),  # 24 h
    ("Europe/London", "2027-03-28"),        # 23 h
    ("Europe/London", "2027-10-31"),        # 25 h
    ("Australia/Lord_Howe", "2027-04-04"),  # 23.5 h
    ("Australia/Lord_Howe", "2027-10-03"),  # 24.5 h
]

TRANSITION_ZONES = [
    "America/Los_Angeles",
    "Europe/London",
    "Australia/Sydney",
    "Australia/Lord_Howe",
    "Pacific/Chatham",
    "America/St_Johns",
]


def zulu(dt: datetime) -> str:
    """Format an aware datetime as ...Z at minute precision."""
    return dt.astimezone(UTC).strftime("%Y-%m-%dT%H:%MZ")


def offset_minutes(dt: datetime) -> int:
    return int(dt.utcoffset().total_seconds()) // 60


def parse_instant(instant: str) -> datetime:
    return datetime.fromisoformat(instant.replace("Z", "+00:00"))


def offset_at(dt_utc: datetime, zone: ZoneInfo) -> int:
    return offset_minutes(dt_utc.astimezone(zone))


def build_conversions() -> list[dict]:
    rows = []
    for instant in CONVERSION_INSTANTS:
        dt = parse_instant(instant)
        for zone in CONVERSION_ZONES:
            local = dt.astimezone(ZoneInfo(zone))
            rows.append(
                {
                    "instant": instant,
                    "timeZone": zone,
                    "local": local.strftime("%Y-%m-%dT%H:%M"),
                    "offsetMinutes": offset_minutes(local),
                    "isoWeekday": local.isoweekday(),
                }
            )
    return rows


def possible_instants(zone: str, wall: str) -> list[datetime]:
    """UTC instants whose local rendering in `zone` equals the wall time.

    Builds fold=0 and fold=1 candidates, keeps those that round-trip, dedupes.
    """
    naive = datetime.fromisoformat(wall)
    z = ZoneInfo(zone)
    found = set()
    for fold in (0, 1):
        candidate = naive.replace(tzinfo=z, fold=fold).astimezone(UTC)
        if candidate.astimezone(z).replace(tzinfo=None) == naive:
            found.add(candidate)
    return sorted(found)


def build_local_to_instant() -> list[dict]:
    rows = []
    for zone, wall in LOCAL_TO_INSTANT:
        rows.append(
            {
                "timeZone": zone,
                "local": wall,
                "instants": [zulu(t) for t in possible_instants(zone, wall)],
            }
        )
    return rows


def build_day_lengths() -> list[dict]:
    rows = []
    for zone, day in DAY_LENGTH_DATES:
        start = possible_instants(zone, day + "T00:00")[0]
        next_day = (datetime.fromisoformat(day) + timedelta(days=1)).strftime("%Y-%m-%dT00:00")
        end = possible_instants(zone, next_day)[0]
        hours = (end - start).total_seconds() / 3600
        rows.append({"timeZone": zone, "date": day, "hours": hours})
    return rows


def find_transition(lo: datetime, hi: datetime, zone: ZoneInfo) -> dict:
    """Bisect to the minute between lo and hi where the zone offset changes."""
    before = offset_at(lo, zone)
    after = offset_at(hi, zone)
    while hi - lo > timedelta(minutes=1):
        mid = lo + (hi - lo) / 2
        if offset_at(mid, zone) == before:
            lo = mid
        else:
            hi = mid
    return {
        "timeZone": zone.key,
        "at": zulu(hi),
        "offsetBefore": offset_at(lo, zone),
        "offsetAfter": offset_at(hi, zone),
    }


def build_transitions() -> list[dict]:
    window_start = datetime(2026, 1, 1, tzinfo=UTC)
    window_end = datetime(2028, 1, 1, tzinfo=UTC)
    rows = []
    for key in TRANSITION_ZONES:
        zone = ZoneInfo(key)
        # Coarse hourly scan to bracket each offset change.
        t = window_start
        prev_offset = offset_at(t, zone)
        while t < window_end:
            t += timedelta(hours=1)
            offset = offset_at(t, zone)
            if offset != prev_offset:
                row = find_transition(t - timedelta(hours=1), t, zone)
                row["offsetBefore"] = prev_offset
                rows.append(row)
                prev_offset = offset
    return rows


def main() -> None:
    data = {
        "generator": "python-zoneinfo",
        "python": platform.python_version(),
        "tzdb": tzdata.IANA_VERSION,
        "conversions": build_conversions(),
        "localToInstant": build_local_to_instant(),
        "dayLengths": build_day_lengths(),
        "transitions": build_transitions(),
    }
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps(data, sort_keys=True, indent=2) + "\n")
    print(f"wrote {OUTPUT} (tzdb {tzdata.IANA_VERSION}, python {platform.python_version()})")
    print(f"conversions={len(data['conversions'])} localToInstant={len(data['localToInstant'])} "
          f"dayLengths={len(data['dayLengths'])} transitions={len(data['transitions'])}", file=sys.stderr)


if __name__ == "__main__":
    main()