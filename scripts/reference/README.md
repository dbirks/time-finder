# Reference timezone fixtures (scripts/reference)

`gen_fixtures.py` generates `fixtures/tz-reference.json`, an independent
reference baseline for the TypeScript scheduling engine's tests. It uses
Python `zoneinfo` backed by the PyPI `tzdata` package — an implementation
completely separate from the JS engine under test — so agreement between the
two cross-checks correctness (see docs/TEST_PLAN.md, "P0 correctness gates").

## Regenerate

```sh
uv run --no-project --with tzdata python scripts/reference/gen_fixtures.py
```

The script sets `PYTHONTZPATH=""` before importing `zoneinfo` so zone data
always comes from PyPI `tzdata`, never the host `/usr/share/zoneinfo` (which
may be older). The output records the database version in `tzdb`
(`tzdata.IANA_VERSION`) and the interpreter in `python`.

Output format: JSON, sorted keys, 2-space indent, trailing newline, with
sections `conversions`, `localToInstant`, `dayLengths`, `transitions`.
Generation is deterministic (no wall-clock dependency); two consecutive runs
produce byte-identical output.

## Versions used at generation time

- uv 0.13.10, Python 3.13.16 (uv-managed)
- `tzdata` PyPI package 2026.6, IANA tzdb **2026f** — current as of
  generation; no staleness limitation. If a future run reports an
  `IANA_VERSION` older than 2026f, note it here as a known limitation.

## Contents

- `conversions`: instant → local wall time, offset (minutes), ISO weekday,
  across 8 instants × 20 zones (winter/summer US/EU, quarter-hour offsets,
  half-hour zones, southern hemisphere, cross-date Pacific zones).
- `localToInstant`: wall time → sorted UTC instants; `[]` = gap, 2 entries =
  fold (US spring gap/autumn fold, Lord Howe 30-minute DST, Sydney,
  Chatham, St_Johns).
- `dayLengths`: civil-day length in hours (23/24/25 h; Lord Howe 23.5/24.5 h).
- `transitions`: every offset change for 6 zones within [2026-01-01Z,
  2028-01-01Z), found by hourly scan then bisected to the minute, with
  `offsetBefore`/`offsetAfter` in minutes.

## Notes

- The TS engine must consume this fixture as a pinned, versioned artifact;
  when tzdata is updated, regenerate and record the diff (see spike S6).
- `spikes/reference_timezones.py` remains the quick executable sanity check;
  this fixture is the richer, version-pinned baseline.
