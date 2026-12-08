#!/usr/bin/env python3
"""Independent tie-breaker for the S1 drift script: print the offset the system
tzdata gives for the zone/instant pairs listed on stdin (one "<zone> <isoUtc>"
per line). Not part of the application - it uses whatever tzdata the host has.
"""
import sys
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

for line in sys.stdin:
    line = line.strip()
    if not line:
        continue
    zone, iso = line.split()
    instant = datetime.fromisoformat(iso.replace('Z', '+00:00'))
    offset = instant.astimezone(ZoneInfo(zone)).utcoffset()
    minutes = int(offset.total_seconds() // 60)
    print(f'{minutes}')