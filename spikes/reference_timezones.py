#!/usr/bin/env python3
"""Independent sanity fixtures; uses host zoneinfo, not the proposed JS engine."""
from datetime import datetime, timezone, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo, TZPATH

UTC = timezone.utc

def tz_version():
    for p in TZPATH:
        f = Path(p) / 'tzdata.zi'
        if f.is_file():
            return f.open().readline().strip()
    try:
        import tzdata
        return tzdata.IANA_VERSION
    except ImportError:
        return 'unknown'

def local(instant, zone):
    return datetime.fromisoformat(instant.replace('Z', '+00:00')).astimezone(ZoneInfo(zone)).isoformat(timespec='minutes')

def possible_instants(wall, zone):
    naive = datetime.fromisoformat(wall)
    z = ZoneInfo(zone)
    return sorted({candidate for fold in (0, 1)
                   if (candidate := naive.replace(tzinfo=z, fold=fold).astimezone(UTC)).astimezone(z).replace(tzinfo=None) == naive})

def day_hours(day, zone):
    start = datetime.fromisoformat(day)
    a = possible_instants(start.isoformat(), zone)[0]
    b = possible_instants((start + timedelta(days=1)).isoformat(), zone)[0]
    return (b-a).total_seconds()/3600

checks = [
    ('winter Pacific', local('2026-12-07T15:00Z', 'America/Los_Angeles'), '2026-12-07T07:00-08:00'),
    ('winter Eastern', local('2026-12-07T15:00Z', 'America/New_York'), '2026-12-07T10:00-05:00'),
    ('winter India', local('2026-12-07T15:00Z', 'Asia/Kolkata'), '2026-12-07T20:30+05:30'),
    ('summer Pacific anchor', local('2027-07-07T14:00Z', 'America/Los_Angeles'), '2027-07-07T07:00-07:00'),
    ('summer India', local('2027-07-07T14:00Z', 'Asia/Kolkata'), '2027-07-07T19:30+05:30'),
    ('Nepal quarter hour', local('2026-12-07T15:00Z', 'Asia/Kathmandu'), '2026-12-07T20:45+05:45'),
    ('next local day', local('2026-12-08T00:00Z', 'Asia/Kolkata'), '2026-12-08T05:30+05:30'),
    ('spring gap', len(possible_instants('2027-03-14T02:30', 'America/Los_Angeles')), 0),
    ('autumn fold', len(possible_instants('2027-11-07T01:30', 'America/Los_Angeles')), 2),
    ('23h day', day_hours('2027-03-14', 'America/Los_Angeles'), 23),
    ('25h day', day_hours('2027-11-07', 'America/Los_Angeles'), 25),
    ('Lord Howe 30m gap', len(possible_instants('2027-10-03T02:15', 'Australia/Lord_Howe')), 0),
    ('Samoa skipped date', len(possible_instants('2011-12-30T12:00', 'Pacific/Apia')), 0),
]
print('Host time-zone data:', tz_version())
for name, actual, expected in checks:
    assert actual == expected, (name, actual, expected)
    print(f'PASS {name}: {actual}')
print(f'{len(checks)}/{len(checks)} checks passed. JS provider/Workers not tested.')
