# @time-finder/timezones

Concrete `TzProvider` implementation over [@js-joda/core](https://js-joda.github.io/js-joda/)
with pinned IANA data from [@js-joda/timezone](https://github.com/js-joda/js-joda/tree/main/packages/timezone).
The pure engine depends only on the `TzProvider` interface in `src/types.ts`; this package is
the only place that touches zone data.

## Data bundle choice

`@js-joda/timezone` 3.2.1 ships several range bundles (README table, uncompressed/minified sizes):

| Bundle                                      | Coverage      | ESM size  |
| ------------------------------------------- | ------------- | --------- |
| `js-joda-timezone.esm.js` (full)            | all history   | 742 KB    |
| `js-joda-timezone-300-year-range.esm.js`    | 1876–2176     | 356 KB    |
| `js-joda-timezone-lifetime-range.esm.js`    | 1906–2041     | 190 KB    |
| **`js-joda-timezone-60-year-range.esm.js`** | **1996–2056** | **98 KB** |
| `js-joda-timezone-10-year-range.esm.js`     | 2021–2031     | 42 KB     |
| `js-joda-timezone-4-year-range.esm.js`      | 2024–2028     | 39 KB     |

We import the **60-year-range** ESM bundle: it is the smallest bundle that completely covers
the supported range 2000-01-01T00:00Z … 2041-01-01T00:00Z (verified empirically: transitions
exist from 1996 through Nov 2056). Outside a bundle's range js-joda silently returns wrong
offsets, so the provider rejects every instant outside `supportedRange` instead
(`TzRangeError`, never extrapolation).

The package has **no `exports` map**, so the deep subpath import
`@js-joda/timezone/dist/js-joda-timezone-60-year-range.esm.js` is permitted by Node/bundler
resolution (verified against the installed 3.2.1 `package.json`).

## tzdb version

IANA tzdb **2026f** (matches `fixtures/tz-reference.json`, generated from system zoneinfo 2026f).
The bundle does not export its data version programmatically (`ZoneRulesProvider` exposes no
`getDataVersions`), so `provider.ts` hard-codes `TZDB_VERSION = '2026f'`.
`provider.test.ts` reads the installed bundle file and asserts the hard-coded value equals the
`var version = "…"` string embedded in it (the bundle also carries the banner
`@js-joda/timezone - 3.2.1-2026f-60-year-range`). Update both together when bumping the
dependency; CI should diff the version on every `@js-joda/timezone` update.

## Aliases and canonical ids

IANA backward-compatibility links are materialized by the js-joda builder as full zones with
the target's rules, so e.g. `Asia/Calcutta` and `Asia/Kolkata` are separate zone ids in the
data. `src/zones.ts` carries an explicit alias table: all 253 `L` records from the system
`tzdata.zi` (tzdb 2026f), filtered to ids present in the bundle. Historical divergences of a
link from its target fall outside the supported range and do not affect results inside it.

One deliberate override versus the backward file: `UTC` and `Etc/UTC` canonicalize to `UTC`
(the backward file links UTC → Etc/UTC; the package spec pins `UTC` as canonical).

`zoneIds()` returns canonical, sorted ids: alias keys, `Etc/GMT±N` and legacy `SystemV/*`
entries are excluded (`SystemV/*` are not present in the bundle anyway); `UTC` and `Etc/GMT`
(no ±N suffix) are included.

## Behaviour notes

- All methods taking epoch ms throw `TzRangeError` outside `[2000-01-01T00:00Z, 2041-01-01T00:00Z)`;
  `instantsForLocal`/`startOfLocalDay` also throw if the _result_ would be outside.
- `instantsForLocal` uses `ZoneRules.validOffsets`: `[]` (gap), `[a]` (normal), `[a, b]`
  ascending (fold).
- `startOfLocalDay` returns the first valid instant of the civil date. If midnight is in a gap
  (e.g. Asia/Beirut 2027-03-28, Lebanon starts DST at 00:00) it returns the transition instant;
  if the whole date is skipped (Pacific/Apia 2011-12-30) it throws `TzSkippedDateError`.
- js-joda's `ZoneRules.nextTransition(instant)` is **exclusive** (strictly after), unlike
  java.time's "at or after". The provider wraps it (querying `ms - 1`) so `nextTransition` and
  `transitionsBetween` ([startMs, endMs) half-open) have inclusive-at-start semantics.
- ZoneId/ZoneRules lookups are cached in module-level Maps; `createProvider()` is safe to call
  repeatedly. No `Date.now()`, no host `Intl`, no hidden current time.

## Licenses

Package code: Apache-2.0. @js-joda/core and @js-joda/timezone: BSD 3-Clause; the bundled tz data
is derived from the IANA time zone database (public domain) via @js-joda/tzdb-builder, with the
packed format originating from moment-timezone (MIT). See the dependency `LICENSE` files.
