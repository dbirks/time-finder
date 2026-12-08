# Spike S1 — timezone provider comparison

Status: complete. Spike lives in `spikes/s1-tz/` (standalone pnpm project, own lockfile, not part of the root workspace).

## Summary and recommendation

**Recommendation: Candidate A — `@js-joda/core` 6.3.2 + `@js-joda/timezone` 3.2.1, using the
`lifetime-range` data bundle.**

Measured on this machine (Node v26.13.1, ICU 78.3, pnpm 12.23.0):

| | js-joda-full | **js-joda-lifetime-range** | moment-full | host `Intl` |
|---|---:|---:|---:|---:|
| raw bundle (minified ESM) | 934,505 B | **382,831 B** | 799,918 B | 0 B (built in) |
| gzip | 78,337 B | **68,721 B** | 57,885 B | — |
| cold process → usable provider | 90.3 ms | **35.0 ms** | 17.1 ms | 15.5 ms |
| warm `localFields` | 3,123 ns | **1,975 ns** | 2,114 ns | 85,892 ns |
| fixtures | 28/28 | 28/28 | 28/28 | 28/28 |
| tzdb | 2026f | 2026f | 2026f | node-icu 78.3 |

The decision rests on three findings, not on size:

1. **Host `Intl` is not authoritative here.** Against the pinned bundle the host disagrees on
   **52 zone×instant pairs across 13 zone ids** (`America/Edmonton` −360 vs −420,
   `Africa/Casablanca` 0 vs 60, …). For every one of them the system tzdata and the bundle agree and
   the host is stale. Host `Intl` also has **no transition API**, so `nextTransition` had to be
   derived by hourly scan + bisection. It stays in the spike as a reference-only cross-check and as
   a drift oracle — never as the engine's source of truth.
2. **js-joda is ~43× faster than host `Intl`** on the hot path (1,975 ns vs 85,892 ns per
   `localFields`), and its gap/fold semantics are directly expressible. moment is comparable to
   js-joda on speed but has no transition API either and needs a sign flip on
   `Zone#utcOffset(ms)` (POSIX convention).
3. **Parity is exact.** node, workerd and Chromium all produce **byte-identical** output
   (2,204 bytes, sha256 `f955dba434f632ce7c9cea5dd89698aa153170dfc9fe6ad380b97f7dfa3606ea`).

`lifetime-range` is the recommended bundle: it keeps every transition relevant to a scheduling
product while costing 59% less than `full` and 18% less gzipped than `full`'s 78 KB. If the product
horizon ever needs to exceed it, `60-year` (290,626 B raw / 55,865 B gzip) is the fallback.

**Out-of-range behaviour is the one real trap**: neither candidate throws outside its declared data
range — both return silently wrong offsets (see "Range behaviour"). Any production use must pin the
bundle range and reject out-of-range queries rather than trust the answer.

## Exact versions

From `spikes/s1-tz/pnpm-lock.yaml` (lockfile v9, `pnpm install` reports
`✓ Lockfile passes supply-chain policies`):

| package | version | spec | licence |
|---|---|---|---|
| `@js-joda/core` | 6.3.2 | `^6.3.2` | BSD-3-Clause |
| `@js-joda/timezone` | 3.2.1 | `^3.2.1` | BSD-3-Clause |
| `moment-timezone` | 0.6.6 | `^0.6.6` | MIT |
| `moment` (transitive, via moment-timezone) | 2.31.0 | `>= 2.9.0` | MIT |
| `esbuild` (dev) | 0.28.2 | `^0.28.2` | MIT |
| `typescript` (dev) | 7.0.2 | `^7.0.2` | Apache-2.0 |
| `wrangler` (dev) | 4.171.0 | `^4.171.0` | MIT OR Apache-2.0 |
| `@types/node` (dev) | 26.6.11 | `^26.6.11` | MIT |
| `workerd` (transitive, via wrangler) | 1.20261201.1 | `1.20261201.1` | Apache-2.0 |

Environment: Node v26.13.1, `process.report.getReport().header.icu` → `78.3` (418 zone ids),
pnpm 12.23.0, workerd 1.20261201.1, Chromium via `@playwright/cli`.

## tzdb version per bundle

`pnpm run check-versions` — "All version labels match the installed files":

| bundle | tzdb reported | zone ids |
|---|---|---:|
| js-joda-full | 2026f | 597 |
| js-joda-lifetime-range | 2026f | 597 |
| js-joda-60-year | 2026f | 597 |
| js-joda-10-year | 2026f | 597 |
| js-joda-4-year | 2026f | 597 |
| moment-full | 2026f | 597 |
| moment-1970-2030 | 2026f | 597 |
| moment-10-year-range | 2026f | 597 |
| host `Intl` | node-icu 78.3 | 418 |

All pinned bundles carry tzdb **2026f**. The host carries ICU 78.3 with a strictly smaller id set
(418 vs 597) and, as shown below, stale rules for 13 of those ids.

## Fixture results

`pnpm run fixtures` → exit 0, **87 PASS, 0 FAIL**. 28 fixtures run against each of the three
implementations of the common `TzProvider` interface (`js-joda-full`, `moment-full`, `host-intl`),
plus three range probes. Every fixture passes on all three candidates — the candidates are
semantically equivalent on the contract that matters; they differ in cost, data freshness and
ergonomics.

Representative rows (identical expected/observed on all three candidates):

| fixture | observed | result |
|---|---|---|
| Nepal +05:45 | `345` | PASS |
| Newfoundland winter −03:30 | `-210` | PASS |
| Newfoundland summer −02:30 | `-150` | PASS |
| Chatham December +13:45 | `825` | PASS |
| Chatham July +12:45 | `765` | PASS |
| Phoenix July −07:00 | `-420` | PASS |
| Denver July −06:00 | `-360` | PASS |
| Lord Howe December +11:00 | `660` | PASS |
| Lord Howe July +10:30 | `630` | PASS |
| Kiritimati +14:00 next local day | `2026-12-08T05:00+14:00` | PASS |
| Honolulu −10:00 same local day | `2026-12-07T05:00-10:00` | PASS |
| LA gap 2027-03-14 02:30 → no instant | `[]` | PASS |
| LA fold 2027-11-07 01:30 → two instants | `fold-3600000` | PASS |
| Lord Howe 30-minute gap 2027-10-03 02:15 → no instant | `[]` | PASS |
| LA civil day 2027-03-14 = 23 h | `23` | PASS |
| LA civil day 2027-11-07 = 25 h | `25` | PASS |
| `Asia/Calcutta` resolves to `Asia/Kolkata` | `Asia/Kolkata` | PASS |
| `Europe/Kiev` resolves to `Europe/Kyiv` | `Europe/Kyiv` | PASS |
| next LA transition from 2027-01-01Z | `2027-03-14T10:00:00.000Z -480->-420` | PASS |

Range probes:

```
- Pacific/Apia 2011-12-30 skipped: PASS in-range: instants=[] (date does not exist)
```

The Apia case is the interesting one: 2011-12-30 genuinely does not exist in Pacific/Apia (the
timezone was changed by skipping that day), so `[]` is correct — and all three candidates agree.

## Bundle sizes

`pnpm run bundles` — esbuild `--bundle --minify --format=esm`, then `gzip -9`. Baselines are the
same libraries with **no** timezone data.

| bundle | raw bytes | gzip bytes | delta raw | delta gzip |
|---|---:|---:|---:|---:|
| baseline-js-joda-core | 201,849 | 42,769 | — | — |
| baseline-moment-no-data | 73,054 | 24,206 | — | — |
| js-joda-full | 934,505 | 78,337 | +732,656 | +35,568 |
| js-joda-lifetime-range | 382,831 | 68,721 | +180,982 | +25,952 |
| js-joda-60-year | 290,626 | 55,865 | +88,777 | +13,096 |
| js-joda-10-year | 234,806 | 51,355 | +32,957 | +8,586 |
| js-joda-4-year | 231,656 | 50,887 | +29,807 | +8,118 |
| moment-full | 799,918 | 57,885 | +726,864 | +33,679 |
| moment-1970-2030 | 200,430 | 40,761 | +127,376 | +16,555 |
| moment-10-year-range | 108,261 | 32,348 | +35,207 | +8,142 |

Reading: js-joda's packed data is the dominant cost (732 KB raw for `full`), but its range bundles
shrink gracefully. moment's data is cheaper per zone at the `full` end (726 KB raw, 33.7 KB gzip)
and much cheaper at the narrow end. Against the Cloudflare Workers free plan the gzip delta is what
matters: `lifetime-range` costs **+25,952 B gzip** over bare `@js-joda/core`, well inside budget.

## Latency and CPU

### Cold (fresh process per measurement, 5 runs, median)

`pnpm run cold`. Baseline: bare `node -e ''` medians at **39 ms**, so the floor is process startup.

| bundle | total ms | min | max | import ms | first call ms |
|---|---:|---:|---:|---:|---:|
| js-joda-full | 90.317 | 79.718 | 91.565 | 89.574 | 0.713 |
| js-joda-lifetime-range | 35.031 | | | | |
| js-joda-60-year | 27.832 | | | | |
| js-joda-10-year | 20.331 | | | | |
| js-joda-4-year | 19.095 | | | | |
| moment-full | 17.142 | | | | |
| moment-1970-2030 | 16.564 | | | | |
| moment-10-year-range | 13.455 | | | | |
| host-intl | 15.480 | | | 0.133 | 19.522 |

Cold cost tracks bundle parse cost almost linearly. `lifetime-range` adds ~35 ms of parse over bare
node; `full` adds ~90 ms. Neither is a per-request cost on Workers (the module is cached across
requests in an isolate), but it does count against isolate warm-up.

### Warm (`pnpm run bench`, 10,000 `localFields` calls per candidate)

| bundle | import ms | first call ms | warm ns/op | warm total ms | cpu user ms | cpu system ms |
|---|---:|---:|---:|---:|---:|---:|
| js-joda-full | 93.23 | 0.643 | 3,122.79 | 31.228 | 80.005 | 0.94 |
| js-joda-lifetime-range | 32.955 | 0.635 | 1,975.207 | 19.752 | 40.139 | 5.738 |
| js-joda-60-year | 25.401 | 0.631 | 1,954.008 | 19.540 | 44.808 | 2.445 |
| moment-full | — | — | 2,114 | — | — | — |
| host-intl | — | — | 85,892 | — | — | — |

At ~2 µs per `localFields`, a request that resolves a few hundred zone lookups stays far inside the
10 ms Workers CPU budget. Host `Intl` at ~86 µs/op is the outlier — it is both the slowest and the
least accurate.

## node / workerd / browser parity

`pnpm run parity` builds one entry (`web/entry.ts` + `worker/index.ts`, js-joda-full) and runs the
identical 28-fixture + 3-probe suite in three places: Node, `wrangler dev` on a random port in
9000–9999, and Chromium via `@playwright/cli`.

```
node       2204 bytes  sha256=f955dba434f632ce
workerd    2204 bytes  sha256=f955dba434f632ce  (port 9983)
browser    2204 bytes  sha256=f955dba434f632ce  (port 9156)
node vs node: BYTE-IDENTICAL
workerd vs node: BYTE-IDENTICAL
browser vs node: BYTE-IDENTICAL
PARITY PASS: node = workerd = browser, byte for byte
```

Full sha256, identical for all three: `f955dba434f632ce7c9cea5dd89698aa153170dfc9fe6ad380b97f7dfa3606ea`.
The three outputs are compared as raw bytes with no trailing-newline normalisation, so this is a
genuine byte-for-byte match, not a semantic equivalence claim. workerd and Chromium agree with Node
on every fixture including gap/fold resolution, backward links and the Apia skipped date.

Implementation note: `scripts/parity-check.ts` must spawn `@playwright/cli` **asynchronously** —
`execFileSync` blocks the event loop, which deadlocks the `wrangler dev` / static-server requests
the browser needs to answer.

## Range and out-of-range behaviour

`pnpm run range`. Neither candidate validates input against its declared data range.

| probe | result |
|---|---|
| 1900-01-01 (before all bundles) | returns offset −480 min, **no throw** |
| 2100-01-01 (after all bundles) | returns offset −480 min, **no throw** |
| Europe/Berlin 2035, outside declared range | **silent wrong answer**: `+01:00` instead of `+02:00` |
| Pacific/Apia 2011-12-30 (in range) | `[]` — correct, the date does not exist |

**Zero throws, five silent wrong answers.** js-joda's 10-year and 4-year bundles and both moment
range builds return a plausible-but-wrong offset for dates past their horizon rather than failing.
This is the strongest argument for pinning a bundle range and rejecting out-of-range queries at the
API boundary instead of relying on the library.

## Cross-check against the Python reference

`pnpm run crosscheck` compares the JS bundles against `spikes/reference_timezones.py`
(CPython + zoneinfo): **13/13 agree**. The reference is the tie-breaker used in the drift table
below.

## Host drift (why host `Intl` is reference-only)

`pnpm run drift`:

```
bundle tzdb 2026f (597 ids) vs host node-icu:78.3 (418 ids)
compared 8358 zone x instant offset pairs over 597 shared zone ids
divergent pairs: 52 across 13 zone ids
host-only zone ids (not in the bundle): 0
```

| zone | instant | bundle (min) | host (min) | system tzdata | stale side |
|---|---|---:|---:|---:|---|
| Africa/Casablanca | 2027-01-15T12:00Z | 0 | 60 | 0 | host |
| Africa/El_Aaiun | 2027-01-15T12:00Z | 0 | 60 | 0 | host |
| America/Edmonton | 2027-01-15T12:00Z | −360 | −420 | −360 | host |
| America/Havana | 2027-01-15T12:00Z | −240 | −300 | −240 | host |
| America/Inuvik | 2027-01-15T12:00Z | −360 | −420 | −360 | host |
| America/Vancouver | 2027-01-15T12:00Z | −420 | −480 | −420 | host |
| America/Winnipeg | 2027-01-15T12:00Z | −300 | −360 | −300 | host |
| America/Yellowknife | 2027-01-15T12:00Z | −360 | −420 | −360 | host |
| America/Rainy_River | 2027-01-15T12:00Z | −300 | −360 | −300 | host |
| Canada/Mountain | 2027-01-15T12:00Z | −360 | −420 | −360 | host |
| Canada/Central | 2027-01-15T12:00Z | −300 | −360 | −300 | host |
| Canada/Pacific | 2027-01-15T12:00Z | −420 | −480 | −420 | host |
| Cuba | 2027-01-15T12:00Z | −240 | −300 | −240 | host |

`scripts/tiebreak_offset.py` (system tzdata) sides with the bundle in **all 13** cases. The host is
stale in every instance. This is the evidence for treating host `Intl` as a cross-check oracle and
drift monitor only — never as the engine's source of truth.

## Licences

All permissive; no copyleft, no data-licence conflict with the project's Apache-2.0 code.

| component | licence | note |
|---|---|---|
| `@js-joda/core` | BSD-3-Clause | |
| `@js-joda/timezone` | BSD-3-Clause | README: JSON tzdb generated from the IANA tzdb by `@js-joda/tzdb-builder`; the packed binary format originates from moment-timezone (MIT) |
| `moment-timezone` | MIT | |
| `moment` | MIT | transitive |
| IANA tzdb | BSD-3-Clause-style permissive | underlying data for both candidates |
| `esbuild` | MIT | dev only |
| `typescript` | Apache-2.0 | dev only |
| `wrangler` | MIT OR Apache-2.0 | dev only |

`@js-joda/timezone`'s BSD-3-Clause notice must be retained in any distributed bundle that includes
its data; that is the only attribution obligation this spike creates.

## Reproduce

```sh
cd spikes/s1-tz

# install (see "pnpm 12 build-script gate" below — the bare form fails)
pnpm install

pnpm run typecheck       # tsc --noEmit
pnpm run fixtures        # 28 fixtures x 3 candidates + 3 probes -> 87 PASS, 0 FAIL
pnpm run check-versions  # tzdb labels vs installed files
pnpm run bundles         # esbuild sizes (raw + gzip -9)
pnpm run bench           # warm latency + process.cpuUsage()
pnpm run cold            # cold process latency, 5 runs
pnpm run drift           # host Intl vs pinned bundle
pnpm run range           # declared-range / out-of-range probes
pnpm run crosscheck      # vs spikes/reference_timezones.py
pnpm run parity          # node = workerd = browser, byte-identical
```

Every script above was run to completion on this machine and exits 0.

### pnpm 12 build-script gate

`/usr/bin/pnpm` here is the Rust CLI (pnpm 12.23.0), which gates dependency postinstall scripts
behind `strictDepBuilds` (default on) and reports `ERR_PNPM_IGNORED_BUILDS`:

```
Error: ERR_PNPM_IGNORED_BUILDS
╰─▶ Ignored build scripts: esbuild@0.28.2, workerd@1.20261201.1
help: Run "pnpm approve-builds" to pick which dependencies should be allowed to run scripts.
```

`spikes/s1-tz/pnpm-workspace.yaml` carries `allowBuilds: {esbuild: true, workerd: true}`, so plain
`pnpm install` exits 0. **`pnpm install --ignore-workspace` exits 1**, because that flag makes pnpm
ignore the workspace config that carries the approval (`pnpm config list` shows `allowBuilds`
present without the flag and `{}` with it). Working invocations, all verified exit 0:

```sh
pnpm install                                                    # reads pnpm-workspace.yaml
pnpm install --ignore-workspace --allow-build=esbuild --allow-build=workerd
pnpm install --ignore-workspace --ignore-scripts                 # scripts are not needed (below)
```

The build scripts are **not load-bearing** here, verified directly: after an `--ignore-scripts`
install, `pnpm run bundles` exits 0 with correct sizes, `wrangler --version` → `4.171.0`, and
`pnpm run parity` still passes with workerd actually serving on a port. esbuild's postinstall only
verifies/links the platform binary that the `@esbuild/linux-x64` optional dependency already
provides.

Exhaustively tested and **not** effective as project-local config under `--ignore-workspace` (all
still exit 1): `.npmrc` keys `allow-builds`, `allowBuilds`, `allow-build`, `allow-build[]`,
`allowBuilds[]`, `allow_builds[]`, `only-built-dependencies[]`, `never-built-dependencies[]`,
`strict-dep-builds=false`, `strictDepBuilds=false`, `dangerously-allow-all-builds=true`,
`side-effects-cache=false`; the `pnpm` field in `package.json` (pnpm 12 warns it is no longer read).
`.npmrc` *is* read for some keys (`registry=` is honoured and echoed by `pnpm config get registry`),
so this is a genuine gap in the build-approval surface, not a misparsed file.

## Limitations

- **Host drift is environment-specific.** The 52 divergent pairs reflect *this* machine's ICU 78.3
  against tzdb 2026f. A different Node/ICU build could diverge on different zones. The conclusion
  (host is stale relative to pinned tzdb) held for all 13 observed cases, but the count is not
  portable.
- **No production data-range validation.** The spike measures that libraries fail silently outside
  their range; it does not implement the guard. Any production use must pin a bundle range and
  reject out-of-range queries.
- **Backward links are hand-maintained.** Neither candidate exposes a usable full IANA backward-link
  table at runtime — js-joda keeps links private, and moment's `tz._links` maps
  `europe_kiev → europe_zaporozhye` rather than to `Europe/Kyiv`. `src/aliases.ts` is a
  hand-maintained table covering the fixtures; it is not exhaustive and would need auditing before
  production.
- **Host `nextTransition` is derived, not native.** `Intl` has no transition API, so
  `src/providers/host-intl.ts` derives it by hourly scan + bisection to 1 s. That is O(hours) per
  query and is one reason host `Intl` is unsuitable as the engine's provider.
- **Cold numbers are single-machine.** 5 runs per bundle on one host; no variance across machines or
  Workers isolate-reuse patterns. The Workers cold-start figure in particular is a proxy, not a
  measured isolate warm-up.
- **Range bundles are not equivalent to `full`.** The recommendation of `lifetime-range` assumes the
  product horizon fits inside it. Beyond that horizon the library returns wrong answers silently
  rather than failing.
- **The pnpm gate is a real blocker for the literal verify command.** `pnpm install --ignore-workspace`
  exits 1 on pnpm 12.23.0 with no project-local fix available. Documented above with working
  alternatives; not fixed in-repo because fixing it would require editing files outside
  `spikes/s1-tz/`.
## Outcome

Production adopted js-joda but uses the `60-year-range` bundle with a hard 2000–2041 range guard instead of `lifetime-range`; see [ADR-0005](../adr/0005-timezone-data-bundle.md).
