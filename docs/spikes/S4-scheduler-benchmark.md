# Spike S4 — interval-based scheduler prototype + benchmark

Status: complete. Spike lives in `spikes/s4-bench/` (standalone pnpm project, not part of the root workspace).

## Goal

Prove the interval-overlap scheduling approach (docs/TECHNICAL_SPEC.md "Performance") is correct and cheap
enough for the Cloudflare Workers free plan (10 ms CPU per request), and derive proposed MCP limits from
measurements (docs/MCP_SPEC.md "Proposed limits").

## Approach

- `src/availability.ts` — per profile, weekly local windows (preferred / acceptable / blocked;
  `Window = {startMinute, endMinute, endDayOffset 0|1}`, weekday ISO 1–7) are converted to sorted, merged
  UTC half-open intervals `[startMs, endMs)` covering the search range ± 2 days. Every local boundary goes
  through `@js-joda` (`ZonedDateTime.ofInstant`); no host `Intl`, no hidden clocks.
  - Each anchor day is split into constant-offset segments (transition discovery by bisection on offset
    changes; transitions resolve to whole milliseconds). A window's wall-clock range is intersected with
    each segment's wall-clock range, so:
    - **Gap**: a boundary inside a DST gap resolves to the first valid instant at/after it — the window
      start snaps to the post-transition wall time, which is exactly that instant (verified: LA 2027-03-14,
      window 02:30–06:00 → physical start 10:00Z = 03:00 PDT, the first valid instant at/after 02:30).
    - **Fold**: one emitted interval per constant-offset segment, so both physical occurrences are covered
      by wall-time membership (verified: LA 2027-11-07, window 00:30–01:30 → [07:30Z,08:30Z) ∪ [09:00Z,09:30Z)).
  - Output per profile: `preferred`, `stretch` (acceptable − preferred), `blocked`, and `rest` (complement
    of acceptable ∪ blocked). Precedence per SCHEDULER_SPEC: blocked wins over preferred/stretch.
- `src/find.ts` — `find(req)` with candidates on a grid anchored to `searchStartMs`, end ≤ `searchEndMs`.
  Per-profile minutes by binary search + short sweep over merged intervals (no per-minute loops).
  Eligible iff blocked = 0 for all profiles and (rest = 0 for all unless `includeRest`). Ranking exactly per
  SCHEDULER_SPEC "Ranking" (preferred sum desc, max stretch asc, total stretch asc, earliest start asc;
  with `includeRest`: rest-free first, then fewer total rest minutes).
- `src/oracle.ts` — deliberately naive: every minute of every candidate converted to local fields with
  js-joda and classified by wall-time membership. Tests only.
- `src/bench-profiles.ts` — deterministic profile generation shared by bench and worker.
- `test/find.test.ts` — see below. `bench/bench.ts` — Node benchmark. `worker/` — workerd bench cell.

## Versions (from `spikes/s4-bench/pnpm-lock.yaml`)

| Package | Version |
|---|---|
| Node / pnpm | v26.13.1 / 12.23.0 |
| @js-joda/core | 6.3.2 |
| @js-joda/timezone | 3.2.1 |
| vitest | 3.2.7 |
| fast-check | 4.11.0 |
| esbuild | 0.28.2 |
| wrangler | 4.171.0 |
| typescript | 5.9.3 |
| @types/node | 24.19.4 |

Note: `@js-joda/timezone` 3.2.1 does not state its IANA data release in the package; verify against IANA
in the S1 provider spike before production use.

## Correctness (tests)

`pnpm test` → **14 passed** (ran repeatedly; fast-check uses fresh random seeds each run):

1. Spec worked example — 2026-12-07T15:00Z–15:15Z, LA/NY/Kolkata, 09–17 preferred, 07–21 acceptable,
   Mon–Fri: preferred total 15 (NY), stretch total 30 (LA 15 + Kolkata 15), max stretch 15, per-profile
   numbers asserted; full day of candidates equals the naive oracle.
2. DST gap day 2027-03-14 (LA): gap-resolved interval asserted exactly; candidate at 10:00Z fully
   preferred, candidate at 09:00Z fully rest; oracle agrees on all candidates.
3. DST fold day 2027-11-07 (LA): both occurrence intervals asserted exactly; minutes inside each
   occurrence preferred, in-between rest; oracle agrees.
4. Overnight window 22:00 → 02:00 (`endDayOffset: 1`): Tuesday early morning is stretch (spilled from
   Monday); oracle agrees.
5. Blocked window in the middle invalidates the candidate; neighbours eligible; oracle agrees.
6. fast-check property (40 runs): 1–4 profiles from 12 zones incl. Asia/Kathmandu, Pacific/Chatham,
   Australia/Lord_Howe, America/St_Johns, Pacific/Apia; random windows on a 15-min grid (day + overnight,
   preferred ⊆ acceptable, random blocked); random ranges ≤ 6 h anchored at real transition dates
   (2027-03-14, 2027-11-07, 2027-04-04, 2027-09-26, …). For **every** candidate: `find` metrics and
   eligibility equal `oracle`; per-profile minutes sum to duration.
7. fast-check property (20 runs): ranked output obeys the spec comparator and `limit ≤ 25`.

`pnpm exec tsc --noEmit` (strict) → clean.

## Benchmark (Node)

Matrix: profiles {3, 10, 32} × horizon {1, 7 days} × step {5, 15 min}, duration 60 min, 16 windows/day/profile,
32 zones incl. many DST-transition zones (US/Canada, St_Johns, Lord_Howe, Chatham, Adelaide, Kathmandu, …).
Reference start 2027-03-13T12:00Z so the 2027-03-14 US spring-forward falls inside every horizon.
Cold = first run (JIT warm-up; tz-data + module load measured separately: **144.4 ms**, one-time).
Warm = median of 20 runs. CPU ms = `process.cpuUsage()` delta.

```
profiles  horizon  step  candidates  cold wall  cold CPU  warm wall (med)  warm CPU (med)
--------  -------  ----  ----------  ---------  ---------  ---------------  --------------
3         1d       5m    277         7.71       17.01      1.47             2.90
3         1d       15m   93          1.78       3.74       0.70             0.92
3         7d       5m    2005        1.63       1.78       1.29             2.58
3         7d       15m   669         0.81       0.81       0.82             0.81
10        1d       5m    277         1.33       1.32       1.31             1.28
10        1d       15m   93          1.16       1.13       1.16             1.14
10        7d       5m    2005        2.49       2.44       2.54             2.51
10        7d       15m   669         1.78       1.72       1.82             1.79
32        1d       5m    277         2.51       3.51       3.24             3.93
32        1d       15m   93          1.91       1.89       1.96             2.00
32        7d       5m    2005        5.86       5.70       6.57             6.52
32        7d       15m   669         3.64       3.63       4.48             4.36
```

All times in ms. Earlier runs of the same script on the same machine gave warm CPU 9.87 ms and 11.71 ms
for 32×7d×5m (machine load varies; the cell is consistently above 5 ms and can reach/exceed 10 ms under
load). Breakdown for 32 profiles × 7 d: availability build ≈ 3.2 ms, candidate sweep ≈ 3–8 ms.

## workerd (`wrangler dev`, local)

`worker/index.ts` runs one configurable cell per request (`?p=32&days=7&step=5`). Observed wall times
(5 repeats, warm): 32×7d×5m → 16–21 ms; 3×1d×5m → 2–3 ms; candidate counts match Node (2005 / 277).

**Caveat: wall time in workerd is not CPU time.** workerd exposes no standard per-request CPU clock, and
local `wrangler dev` adds HTTP/runtime overhead. Treat these as upper-bound noise; the Node CPU numbers
above are the budget evidence.

## Bundle size

`wrangler deploy --dry-run` (worker importing the full scheduler + `@js-joda/timezone`):
**Total Upload: 1183.50 KiB / gzip: 108.44 KiB**. The tz data dominates; the scheduler code itself is a
small fraction. (A range-limited tz bundle could shrink this — S1 spike scope.)

## Conclusion

Work per request ≈ (candidates × profiles) interval evaluations, plus a one-time-per-request availability
build (~0.1 ms/profile at 11 local days). Measured warm CPU (median of 20):

- Fits comfortably under ~5 ms CPU (half the free budget): anything with ≲ 20,000 candidate×profile
  evaluations — e.g. 32 profiles × 1 d × 5 m (3.9 ms), 10 profiles × 7 d × 5 m (2.5 ms), 3 × 7 d × 5 m (2.6 ms).
- **32 profiles × 7 d × 5 m does NOT fit**: ~64,000 evaluations → 6.5–11.7 ms CPU across runs, i.e. above
  the ~5 ms target and reaching the full 10 ms free budget under load. 32 × 7 d × 15 m is borderline
  (~4.4–5.5 ms).

Proposed MCP limits (supersedes the "~65,000 candidate/profile evaluations" bound in docs/MCP_SPEC.md —
record here for the spec owners, not changed by this spike):

- Keep: max 32 profiles, horizon ≤ 7 days, minimum grid step 5 min, duration 1–240 min, ≤ 25 returned candidates.
- Add/replace the evaluation bound: **candidates × profiles ≤ 20,000** (measured ≤ ~5 ms CPU with headroom
  under the 10 ms budget, including the ~3 ms availability build at 32 profiles). Enforce by rounding the
  step up to the next multiple of 5 min (or rejecting with a clear work-limit error) when the requested
  step would exceed the bound. Examples: 32 × 7 d requires step ≥ 20 min; 10 × 7 d allows step 5 min;
  32 × 1 d allows step 5 min.
- Follow-ups: cache/reuse availability per profile set if requests repeat; consider a range-limited tz
  bundle for size; verify the IANA release inside @js-joda/timezone 3.2.1; re-measure on deployed workerd
  with the orchestrator's deploy pipeline.

## Limitations

- Transition discovery assumes at most a couple of transitions inside the ~80 h per-profile-day segment
  window (true for real tzdb data); resolved to whole milliseconds.
- Overnight spill and gap/fold semantics are implemented and tested for single-transition days; zones with
  skipped civil dates (e.g. Pacific/Apia 2011) are handled naturally by the segment math but are not
  separately asserted here (S1 fixture covers the provider side).
- `preferred ⊆ acceptable` is assumed, not validated (spec says validate; do it in the contracts layer).
- Bench "worst case" uses 16 windows/day/profile with no blocked windows; blocked windows do not change
  the work, only eligibility.
- pnpm 12 quirk: `pnpm install --ignore-workspace` ignores this project's build-script allowlist and exits
  non‑zero on a cold node_modules ("Ignored build scripts: esbuild, workerd"), even though esbuild/workerd
  work fine without their postinstall scripts (platform binaries come from optional deps). After a cold
  install run `pnpm approve-builds esbuild workerd` once; subsequent installs exit 0. The committed tree
  already has node_modules approved.