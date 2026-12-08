#!/usr/bin/env python3
"""Generate independent solar reference fixtures using Python ``astral``.

Astral's solar series is an independent (Meeus-based) implementation; we use
its low-level ``time_of_transit`` with ``with_refraction=False`` so the event
definition matches the NOAA convention used by packages/geo/src/solar.ts:
the geometric centre of the sun at zenith 90.833° (elevation -0.833°), with
no refraction applied.

Event selection mirrors sunTimes(): the sunrise and sunset that occur within
[UTC midnight of the date, +24h). Candidates are computed from anchors
date-1, date, date+1 (each anchor iterates astral's own solar parameters at
the event instant); the event landing inside the window is recorded. Polar
day/night is where astral raises (acos domain error); the kind is classified
by the geometric elevation at astral's solar noon for that date.

Run with:

    uv run --no-project --with astral python scripts/reference/gen_solar.py

Output: fixtures/solar-reference.json (sorted keys, 2-space indent, trailing
newline). Output is deterministic: no timestamps, only the astral version is
recorded in meta.
"""

import json
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import astral
from astral import Observer
from astral.sun import SunDirection, elevation, noon, time_of_transit

UTC = timezone.utc

REPO_ROOT = Path(__file__).resolve().parents[2]
OUTPUT = REPO_ROOT / "fixtures" / "solar-reference.json"

# Zenith of the geometric sun centre for sunrise/sunset: 90.833° means the
# sun's centre is 0.833° below the geometric horizon (refraction NOT applied).
EVENT_ZENITH = 90.833

# Cities: (name, latitude, longitude). Coordinates as specified in the task.
CITIES = [
    ("Los Angeles", 34.05, -118.24),
    ("New York", 40.71, -74.01),
    ("Kolkata", 22.57, 88.36),
    ("Tromsø", 69.65, 18.96),
    ("Svalbard Longyearbyen", 78.22, 15.65),
    ("Quito", -0.18, -78.47),
    ("Sydney", -33.87, 151.21),
    ("McMurdo", -77.85, 166.67),
]

DATES = [
    date(2026, 12, 7),
    date(2027, 3, 20),
    date(2027, 6, 21),
    date(2027, 9, 23),
    date(2027, 12, 21),
]

# Instant (UTC) at which the geometric solar elevation is recorded.
ELEVATION_INSTANT_HOUR = 12


def iso_seconds(dt: datetime) -> str:
    """ISO-8601 UTC with whole seconds, e.g. 2026-12-07T14:45:27Z."""
    ts = round(dt.astimezone(UTC).timestamp())
    return datetime.fromtimestamp(ts, UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def event_in_window(observer: Observer, d: date, direction) -> datetime | None:
    """First sunrise/sunset within [UTC midnight of d, +24h), or None.

    Uses astral's time_of_transit anchored at d-1, d and d+1 (an event can
    belong to the neighbouring UTC day depending on longitude), each with
    refraction disabled so the event altitude is the geometric -0.833°.
    Raises ValueError propagates as 'not found' for that anchor; if every
    anchor raises, the caller treats it as polar.
    """
    day_start = datetime(d.year, d.month, d.day, tzinfo=UTC)
    window_end = day_start + timedelta(days=1)
    for dd in (d - timedelta(days=1), d, d + timedelta(days=1)):
        try:
            ev = time_of_transit(
                observer, dd, EVENT_ZENITH, direction, with_refraction=False
            )
        except ValueError:
            continue
        ev = ev.astimezone(UTC)
        if day_start <= ev < window_end:
            return ev
    return None


def classify_polar(observer: Observer, d: date) -> str:
    """polar_day / polar_night from the geometric elevation at solar noon."""
    solar_noon = noon(observer, d, UTC)
    elev = elevation(observer, solar_noon, with_refraction=False)
    return "polar_day" if elev > -0.833 else "polar_night"


def build_case(name: str, lat: float, lon: float, d: date) -> dict:
    observer = Observer(lat, lon)
    try:
        rise = event_in_window(observer, d, SunDirection.RISING)
        setting = event_in_window(observer, d, SunDirection.SETTING)
    except ValueError:
        # acos domain error: the sun never crosses the event zenith.
        rise = setting = None

    if rise is not None and setting is not None:
        kind = "normal"
        sunrise_iso = iso_seconds(rise)
        sunset_iso = iso_seconds(setting)
    elif rise is None and setting is None:
        kind = classify_polar(observer, d)
        sunrise_iso = sunset_iso = None
    else:
        raise AssertionError(
            f"inconsistent events for {name} {d}: rise={rise} set={setting}"
        )

    noon_instant = datetime(
        d.year, d.month, d.day, ELEVATION_INSTANT_HOUR, 0, 0, tzinfo=UTC
    )
    elev_deg = round(
        elevation(observer, noon_instant, with_refraction=False), 4
    )

    return {
        "city": name,
        "date": d.isoformat(),
        "elevationDegAt12Z": elev_deg,
        "kind": kind,
        "lat": lat,
        "lon": lon,
        "sunset": sunset_iso,
        "sunrise": sunrise_iso,
    }


def main() -> None:
    cases = [build_case(name, lat, lon, d) for name, lat, lon in CITIES for d in DATES]
    doc = {
        "cases": cases,
        "meta": {
            "astralVersion": astral.__version__,
            "elevationNote": (
                "Geometric solar elevation (refraction NOT applied) at "
                "12:00:00Z, degrees."
            ),
            "eventsNote": (
                "Sunrise/sunset are the geometric sun-centre crossings of "
                "zenith 90.833° (elevation -0.833°, refraction not applied) "
                "occurring within [UTC midnight of the date, +24h). "
                "Computed with astral.sun.time_of_transit(with_refraction="
                "False); polar cases are where astral raises."
            ),
            "source": "https://github.com/sunearth/astral (PyPI: astral)",
        },
    }
    OUTPUT.write_text(json.dumps(doc, indent=2, sort_keys=True) + "\n", "utf-8")
    print(f"wrote {OUTPUT} ({len(cases)} cases, astral {astral.__version__})")


if __name__ == "__main__":
    main()