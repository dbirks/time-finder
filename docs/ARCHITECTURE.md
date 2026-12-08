# Architecture contract (implementation)

Status: v0.2, 2026-12-08 (UI per ADR-0003). This is the shared contract every worker codes against. Specs in `docs/*_SPEC.md` say *what*; this file says *where and with which signatures*. Changes go through the orchestrator; decisions that change it get an ADR.

## Package graph

```
contracts  <- (zod schemas + types + error codes; no runtime deps besides zod)
timezones  <- contracts            (TzProvider implementation over the pinned tz data)
core       <- contracts, timezones-interface only (pure engine; provider injected)
mcp        <- contracts, core, timezones   (tool registration, no runtime bindings)
geo        <- contracts            (city catalog, land geometry, solar calc)
ui         <- contracts            (tokens, icons, presentational React components)
apps/web   <- all of the above     (React SPA, Zustand store, Web Worker for find)
apps/server<- mcp, timezones       (workerd fetch entry: /mcp, /healthz, assets)
```

Rule: `core` never imports a concrete provider, React, `Date.now`, or host `Intl`. `mcp` never imports Cloudflare types. Only `apps/server` knows about workerd/env bindings.

## Time representation

- Instants: `number` epoch ms internally; ISO-8601 with `Z` at every external boundary (MCP, export, share links).
- Zones: IANA ids, canonicalised by the provider (`Asia/Calcutta` -> `Asia/Kolkata`).
- Intervals: half-open `[startMs, endMs)`; `type Interval = readonly [number, number]`.
- Minutes: integers in contracts; engine may carry fractional minutes only at transitions and must round consistently (`Math.round(ms/60000*1000)/1000`).

## packages/timezones — `TzProvider`

```ts
export interface LocalFields { year:number; month:number; day:number; hour:number; minute:number; second:number; isoWeekday:1|2|3|4|5|6|7; offsetMinutes:number }
export interface Transition { at:number; offsetBefore:number; offsetAfter:number }
export interface TzProvider {
  readonly tzdbVersion: string;                 // e.g. "2026f"
  readonly supportedRange: { startMs:number; endMs:number }; // outside -> throws TzRangeError
  isValidZone(zone:string): boolean;
  canonicalId(zone:string): string;             // throws TzZoneError if unknown
  zoneIds(): readonly string[];                 // canonical ids, sorted
  offsetMinutesAt(zone:string, ms:number): number;
  localFields(zone:string, ms:number): LocalFields;
  instantsForLocal(zone:string, y:number, mo:number, d:number, h:number, mi:number): number[]; // [] gap, 1 normal, 2 fold asc
  startOfLocalDay(zone:string, y:number, mo:number, d:number): number; // first valid instant of that civil date; throws TzSkippedDateError if date skipped
  nextTransition(zone:string, ms:number): Transition | null;
  transitionsBetween(zone:string, startMs:number, endMs:number): Transition[];
}
export function createProvider(): TzProvider;   // the pinned implementation (chosen in S1)
```

Errors are classes with a `code` string: `tz_unknown_zone`, `tz_out_of_range`, `tz_skipped_date`.

## packages/contracts

Zod 4 schemas + inferred types for: `Window`, `DaySchedule`, `Profile`, `FindRequest`, `EvaluateRequest`, `ConvertRequest`, `Candidate`, `ProfileImpact`, `FindResult`, `EvaluateResult`, `Versions`, `ShareConfig` (versioned app config for import/export/links), plus `LIMITS` constant and `ErrorCode` union. Shapes are exactly those in `docs/SCHEDULER_SPEC.md` "Contracts" with these clarifications:

- `Window = { startMinute:int 0..1440, endMinute:int 0..1440, endDayOffset: 0|1 }`; `endDayOffset:1` means end is on the following day; `{0,0,1}` = all day.
- `Profile.weekly`: array of `{ weekday:1..7, preferred:Window[], acceptable:Window[], blocked?:Window[] }`; missing weekday = all rest.
- `Profile.overrides`: `{ date:"YYYY-MM-DD", preferred, acceptable, blocked? }` replaces that civil date including inherited overnight portions.
- `FindRequest.searchStart/searchEnd`: ISO Z strings. `stepMinutes` ∈ {5,10,15,30,60}. `durationMinutes` 1..240.
- `explanationCodes` values (stable): `all_preferred`, `some_stretch`, `includes_rest`, `blocked`, `crosses_local_midnight`, `crosses_dst_transition`, `tie_best_fit`, `tie_most_disrupted`.
- `FindResult.status`: `ok` | `no_preferred_overlap` (eligible candidates exist but none is fully preferred for everyone) is a *warning* code, status stays `ok`; `no_eligible_slots` when none eligible, with `reasons: {code, count}[]`.
- `LIMITS` (MCP-facing, tuned by S4): maxProfiles 32, maxWindowsPerDay 16, maxOverrides 64, maxHorizonDays 7, minStep 5, maxResults 25, maxEvaluations 65000.

## packages/core (pure)

```ts
export const ENGINE_VERSION: string; export const RANKING_VERSION = "fit-1";
export function buildAvailability(profile:Profile, rangeStartMs:number, rangeEndMs:number, tz:TzProvider): ProfileAvailability; // UTC intervals: preferred, stretch, blocked
export function findMeetingTimes(req:FindRequest, tz:TzProvider): FindResult;
export function evaluateMeetingTime(req:EvaluateRequest, tz:TzProvider): EvaluateResult;
export function convertTime(instantMs:number, zones:string[], tz:TzProvider): ConvertResult;
export function compareCandidates(a:Candidate, b:Candidate): number; // spec ranking, deterministic
export function canonicalJson(value:unknown): string; // sorted keys, used for browser/MCP parity
```

Algorithm per S4: precompute UTC intervals per profile, then sweep candidates. A slow oracle lives in `packages/core/test/oracle.ts` and is used in fast-check property tests.

## packages/mcp

`registerSchedulingTools(server:McpServer, deps:{ tz:TzProvider; limits:typeof LIMITS }): void` — registers the tools in `docs/MCP_SPEC.md` with zod input/output schemas from `contracts`. `createServer(deps)` returns a fresh `McpServer` (one per request).

## apps/server (workerd)

`src/worker.ts`: `/mcp` -> guards (Origin allowlist, Host check, 64 KiB streamed body limit, content-type, rate-limit binding) -> SDK web-standard handler with `createServer`; `/healthz` -> `{ok, build, engine, schema, ranking, tzdb}` no-store; other paths -> `env.ASSETS`. Built together with `apps/web` via `@cloudflare/vite-plugin` (shape proven in S3).

## apps/web (flow per design/handoff, ADR-0003)

- Stages: `add` (landing: search + hero polar map, zone chips, "Line them up →") → `lined` (search + chips + controls, headline, DayBars, Best times, small map card) ⇄ `bigmap` (big map + best times, DayBars compact at the bottom). No view tabs.
- Zustand store `useAppStore`, persisted to localStorage `time-finder:v2` (schema-versioned; invalid → defaults): `{ zones: {id, timeZone, via:'device'|'search'|'map', label?: string}[], date:'YYYY-MM-DD', durationMinutes (default 30), startMinute|null (minutes from reference midnight, 15-min grid), stage, theme:'system'|'light'|'dark', night:'faint'|'off' }`. Reference zone = zones[0] (device zone pre-added on first run). Every zone maps to a contracts `Profile` with the default schedule (preferred 09–17, acceptable 07–21, all 7 days).
- `src/model/` (pure, tested): builds a `FindRequest` for the reference civil day (start = provider.startOfLocalDay(ref, date), end = next day start, step 15, includeRest false) and derives view models: `BarRow[]`, `everyone: SlotKind[96]`, `BarWindow[]`, best-times list (engine order; label Best if any preferred minutes, OK otherwise), headline text, map slices (codes/names/time labels from `@time-finder/geo` zone names), summary + ICS inputs. Times are formatted from provider local fields, never host Intl.
- Heavy work (findMeetingTimes) runs synchronously for ≤ 32 zones/1 day (fast); move to a Web Worker only if profiling demands it.
- `now` is read once in `src/clock.ts`; host `Intl` is used only to detect the device zone.
- Components: `components/map/PolarMap`, `components/bars/DayBars`, `components/search/ZoneSearch`, `components/chips`, `components/best`, `components/controls`, `components/settings`, `components/header`; layouts in `src/layouts/{Landing,LinedUp,BigMap}.tsx`.

## packages/ui

Handoff tokens (`src/tokens.css`, dark default, light via `[data-theme="light"]`), self-hosted Nunito (`src/fonts.css`), handoff icons (`src/icons`), and `src/sky.ts` (`sky(localHour)`, `vivid(hex)`). Components are presentational, receive data via props, and expose `data-testid`s.
