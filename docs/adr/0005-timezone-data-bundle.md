# 0005. Time zone data: js-joda 60-year-range bundle with a hard range guard

- Status: Accepted
- Date: 2026-12-08

## Context

Spike S1 (`docs/spikes/S1-timezone-provider.md`) compared js-joda, moment-timezone and host `Intl`. It recommends js-joda (`@js-joda/core` 6.3.2 + `@js-joda/timezone` 3.2.1, tzdb 2026f) and names the `lifetime-range` bundle as the default, with `60-year` as a fallback. It also found that no candidate rejects instants outside its data range: they silently return wrong offsets. Host `Intl` drifted from tzdb 2026f on 52 zone×instant pairs on this machine.

`packages/timezones` was built in parallel with the spike. It uses the `60-year-range` bundle (1996–2056) and supports 2000-01-01T00:00Z to 2041-01-01T00:00Z, half-open.

## Decision

1. The provider is js-joda. Host `Intl` is never used for authoritative offsets. This confirms S1.
2. The data bundle is `js-joda-timezone-60-year-range`, not S1's `lifetime-range`. It fully covers the supported range and is smaller: 290,626 B raw and 55,865 B gzip, against 382,831 B and 68,721 B.
3. `createProvider()` rejects every instant and local date outside the supported range with `TzRangeError`. The library's silent out-of-range answers never reach callers.
4. Extending the supported range beyond 2041 needs a new ADR, a bundle check and new fixtures.

## Consequences

- Browser and Worker bundles carry about 13 KB less gzip than S1's recommendation.
- Dates outside 2000–2040 are refused by the UI and MCP with a range error instead of returning wrong times.
- The tzdb update workflow (`scripts/tzdb/check.mjs`) must keep the 60-year bundle and the fixtures on the same tzdb release.
