# @time-finder/mcp

The timezone pie MCP server: runtime-independent tool registration over the
pure core engine (docs/MCP_SPEC.md "Tools"), served as a **stateless
Streamable HTTP** endpoint. No authentication, no sessions, no user data is
stored anywhere — every request is answered with a fresh server instance and
the response is never cached. Only tools backed by the pinned tzdb data are
exposed: all offsets, transitions and local times come from the same
`TzProvider` the browser app uses, never from host `Intl` or a hidden "now".

**Endpoint:** `https://timezonepie.com/mcp`
(health check: `https://timezonepie.com/healthz`)

## Connect a client

### Claude Code

```sh
claude mcp add --transport http time-finder https://timezonepie.com/mcp
```

### Claude Desktop, VS Code and other JSON-config clients

Add an entry with `"type": "http"` and the URL:

```json
{
  "mcpServers": {
    "time-finder": {
      "type": "http",
      "url": "https://timezonepie.com/mcp"
    }
  }
}
```

### MCP TypeScript SDK

Minimal client using `Client` + `StreamableHTTPClientTransport` (SDK 2.4.0,
as in `scripts/mcp-smoke.ts`):

```ts
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';

const client = new Client({ name: 'my-client', version: '1.0.0' });
await client.connect(new StreamableHTTPClientTransport(new URL('https://timezonepie.com/mcp')));
const tools = await client.listTools();
const result = await client.callTool({
  name: 'convert_time',
  arguments: { instant: '2026-12-07T15:00:00Z', timeZones: ['Asia/Kolkata'] },
});
await client.close();
```

## Profiles (input for find/evaluate tools)

`find_meeting_times` and `evaluate_meeting_time` take an array of 1–32
profiles (unique ids). Each profile:

| Field       | Type                                         | Meaning                                                                                                                                                                                                                                             |
| ----------- | -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`        | string (1–64, `[A-Za-z0-9_-]`)               | unique profile id                                                                                                                                                                                                                                   |
| `label`     | string ≤ 80                                  | optional display name                                                                                                                                                                                                                               |
| `timeZone`  | IANA id                                      | e.g. `America/Los_Angeles`                                                                                                                                                                                                                          |
| `weekly`    | array                                        | one entry per weekday (`weekday` 1–7): `preferred` and `acceptable` windows, optional `blocked`. Windows are half-open `[startMinute, endMinute)` minute-of-day; `endDayOffset: 1` means the end falls on the next day. Missing weekday = all rest. |
| `overrides` | array ≤ 64                                   | optional per-date replacements (`date`, same window fields)                                                                                                                                                                                         |
| `location`  | `{latitude, longitude, city?, countryCode?}` | optional                                                                                                                                                                                                                                            |

Example profile (preferred 09:00–17:00, acceptable 07:00–21:00, every day):

```json
{
  "id": "la",
  "label": "Los Angeles",
  "timeZone": "America/Los_Angeles",
  "weekly": [
    {
      "weekday": 1,
      "preferred": [{ "startMinute": 540, "endMinute": 1020, "endDayOffset": 0 }],
      "acceptable": [{ "startMinute": 420, "endMinute": 1260, "endDayOffset": 0 }]
    }
  ]
}
```

## Tools

All tools are annotated read-only / non-destructive / idempotent /
closed-world. Every description ends with the caveat that schedules are
stated working hours, not real calendar availability. Each result carries a
short human-readable text summary plus the full payload in
`structuredContent`.

### `get_metadata`

Engine/schema/ranking/tzdb versions, build id, supported instant range and
the numeric limits of this endpoint. Input: `{}` (empty).

```jsonc
// call: get_metadata {}
// text: "engine 0.1.0, schema 1, ranking fit-1, tzdb 2026f (build dev)"
{
  "versions": { "engine": "0.1.0", "schema": "1", "ranking": "fit-1", "tzdb": "2026f" },
  "build": "dev",
  "supportedRange": { "start": "2000-01-01T00:00:00Z", "end": "2041-01-01T00:00:00Z" },
  "limits": {
    "maxProfiles": 32,
    "maxHorizonDays": 7,
    "maxResults": 25,
    "maxEvaluations": 65000,
    "mcpMaxEvaluations": 6000,
  },
  // trimmed; full limits via the tool
}
```

### `convert_time`

Convert one explicit UTC instant to local date, time and offset in up to 20
zones. Input: `instant` (ISO 8601 `...Z`), `timeZones` (1–20 IANA ids).

```jsonc
// call: convert_time {
//   "instant": "2026-12-07T15:00:00Z",
//   "timeZones": ["America/Los_Angeles", "America/New_York", "Asia/Kolkata"]
// }
// text:
//   2026-12-07T15:00:00Z
//   America/Los_Angeles: 2026-12-07 07:00 (UTC-08:00)
//   America/New_York: 2026-12-07 10:00 (UTC-05:00)
//   Asia/Kolkata: 2026-12-07 20:30 (UTC+05:30)
{
  "instant": "2026-12-07T15:00:00Z",
  "results": [
    {
      "timeZone": "America/Los_Angeles",
      "localDate": "2026-12-07",
      "localTime": "07:00",
      "offset": "-08:00",
      "isoWeekday": 1,
    },
    {
      "timeZone": "America/New_York",
      "localDate": "2026-12-07",
      "localTime": "10:00",
      "offset": "-05:00",
      "isoWeekday": 1,
    },
    {
      "timeZone": "Asia/Kolkata",
      "localDate": "2026-12-07",
      "localTime": "20:30",
      "offset": "+05:30",
      "isoWeekday": 1,
    },
  ],
  "versions": { "engine": "0.1.0", "schema": "1", "ranking": "fit-1", "tzdb": "2026f" },
}
```

### `list_timezones`

List canonical IANA ids supported by the pinned tz data, filtered by a
case-insensitive substring query (`_` matches space in both directions, so
"new york" finds `America/New_York`). Never reports current offsets.
Input: `query?` (≤ 64 chars), `limit?` (1–100, default 25).

```jsonc
// call: list_timezones { "query": "los angeles", "limit": 5 }
// text: "1 zone(s); showing 1 matching \"los angeles\""
{ "timeZones": [{ "id": "America/Los_Angeles" }], "total": 1 }
```

### `get_timezone_transitions`

UTC clock transitions for one zone within an explicit range (max 731 days),
each with the offset before and after. Input: `timeZone` (IANA id), `start`,
`end` (ISO 8601 `...Z`).

```jsonc
// call: get_timezone_transitions {
//   "timeZone": "America/New_York",
//   "start": "2026-10-25T00:00:00Z",
//   "end": "2026-11-08T00:00:00Z"
// }
// text:
//   America/New_York: 1 transition(s)
//   2026-11-01T06:00:00Z: UTC-04:00 -> UTC-05:00
{
  "timeZone": "America/New_York",
  "transitions": [
    { "at": "2026-11-01T06:00:00Z", "offsetBefore": "-04:00", "offsetAfter": "-05:00" },
  ],
}
```

### `evaluate_meeting_time`

Evaluate one explicit UTC start and duration against the given profiles:
per-profile local times, ranked-fit metrics and explanation codes. Input:
`profiles` (1–32), `start` (ISO `...Z`), `durationMinutes` (1–240),
`includeRest?` (default false). The work budget (ADR-0004 / ADR-0006) applies to
the request as a whole (see `find_meeting_times`).

```jsonc
// call: evaluate_meeting_time {
//   "profiles": [ /* la, ny, kol profiles from above */ ],
//   "start": "2026-12-07T15:00:00Z",
//   "durationMinutes": 15
// }
// text:
//   2026-12-07T15:00:00Z -> 2026-12-07T15:15:00Z
//   eligible: yes (la 07:00 -08:00, ny 10:00 -05:00, kol 20:30 +05:30)
//   preferred 15m, stretch 30m, rest 0m, blocked 0m
{
  "candidate": {
    "start": "2026-12-07T15:00:00Z",
    "end": "2026-12-07T15:15:00Z",
    "eligible": true,
    "metrics": {
      "preferredMinutes": 15,
      "stretchMinutes": 30,
      "restMinutes": 0,
      "blockedMinutes": 0,
      "maxStretchMinutes": 15,
    },
    "impacts": [
      {
        "profileId": "la",
        "timeZone": "America/Los_Angeles",
        "localStart": "2026-12-07T07:00",
        "localEnd": "2026-12-07T07:15",
        "startOffset": "-08:00",
        "endOffset": "-08:00",
        "preferredMinutes": 0,
        "stretchMinutes": 15,
        "restMinutes": 0,
        "blockedMinutes": 0,
        "minutesBeforePreferred": 120,
        "minutesAfterPreferred": null,
      },
      {
        "profileId": "ny",
        "timeZone": "America/New_York",
        "localStart": "2026-12-07T10:00",
        "localEnd": "2026-12-07T10:15",
        "startOffset": "-05:00",
        "endOffset": "-05:00",
        "preferredMinutes": 15,
        "stretchMinutes": 0,
        "restMinutes": 0,
        "blockedMinutes": 0,
        "minutesBeforePreferred": null,
        "minutesAfterPreferred": null,
      },
      {
        "profileId": "kol",
        "timeZone": "Asia/Kolkata",
        "localStart": "2026-12-07T20:30",
        "localEnd": "2026-12-07T20:45",
        "startOffset": "+05:30",
        "endOffset": "+05:30",
        "preferredMinutes": 0,
        "stretchMinutes": 15,
        "restMinutes": 0,
        "blockedMinutes": 0,
        "minutesBeforePreferred": null,
        "minutesAfterPreferred": 210,
      },
    ],
    "bestFitIds": ["ny"],
    "mostDisruptedIds": ["kol", "la"],
    "explanationCodes": ["some_stretch", "tie_most_disrupted"],
  },
  "versions": { "engine": "0.1.0", "schema": "1", "ranking": "fit-1", "tzdb": "2026f" },
  "warnings": [],
}
```

### `find_meeting_times`

Find ranked candidate meeting intervals for up to 32 profiles across a
search range (max 7 days). Input: `profiles` (1–32), `searchStart` /
`searchEnd` (ISO `...Z`, range ≤ 7 days), `durationMinutes` (1–240),
`stepMinutes` (one of 5, 10, 15, 30, 60), `includeRest?` (default false),
`limit?` (1–25, default 10).

**Work budget (ADR-0004, value set by ADR-0006):** grid candidates × profiles
must stay ≤ 6,000 evaluations or the tool returns `work_limit_exceeded` — use
a larger step, a shorter range or fewer profiles. Examples that fit: 3
profiles × 7 days × 10 min (3,024), 10 × 2 days × 15 min (1,920), 5 × 7 days
× 15 min (3,360). The budget is 6,000 because the free Workers plan allows
10 ms of CPU per request and live measurement (ADR-0006) put 10,080
evaluations at 6–13 ms warm.

A no-fit find is **not** an error: it returns status `no_eligible_slots`
with per-reason counts.

```jsonc
// call: find_meeting_times {
//   "profiles": [ /* la, ny, kol profiles from above */ ],
//   "searchStart": "2026-12-07T00:00:00Z",
//   "searchEnd": "2026-12-08T00:00:00Z",
//   "durationMinutes": 15,
//   "stepMinutes": 15,
//   "limit": 3
// }
// text:
//   Found 3 candidate(s); evaluated 96.
//   - 2026-12-07T15:00:00Z (la 07:00 -08:00, ny 10:00 -05:00, kol 20:30 +05:30)
//   - 2026-12-07T15:15:00Z (la 07:15 -08:00, ny 10:15 -05:00, kol 20:45 +05:30)
//   - 2026-12-07T01:30:00Z (la 17:30 -08:00, ny 20:30 -05:00, kol 07:00 +05:30)
{
  "status": "ok",
  "candidates": [
    {
      "start": "2026-12-07T15:00:00Z",
      "end": "2026-12-07T15:15:00Z",
      "eligible": true,
      "metrics": {
        "preferredMinutes": 15,
        "stretchMinutes": 30,
        "restMinutes": 0,
        "blockedMinutes": 0,
        "maxStretchMinutes": 15,
      },
      "impacts": [/* one per profile, same shape as evaluate_meeting_time */],
      "bestFitIds": ["ny"],
      "mostDisruptedIds": ["kol", "la"],
      "explanationCodes": ["some_stretch", "tie_most_disrupted"],
    },
    // ... up to `limit` candidates (2 more in this example)
  ],
  "evaluatedCount": 96,
  "versions": { "engine": "0.1.0", "schema": "1", "ranking": "fit-1", "tzdb": "2026f" },
  "warnings": ["no_preferred_overlap"],
}
```

## Limits and errors

Request-level (HTTP status + JSON `{ "error": { "code", "message } }`,
before the MCP handler runs; see `apps/server/src/guards.ts`):

| Condition                                                     | Status | Code                                 |
| ------------------------------------------------------------- | ------ | ------------------------------------ |
| Body over 64 KiB (65,536 bytes, counted on the actual stream) | 413    | `payload_too_large`                  |
| Content-Type not `application/json`                           | 415    | `unsupported_media_type`             |
| Host not in the allowlist                                     | 421    | `misdirected_request`                |
| Origin present, malformed/opaque or not allowed               | 403    | `forbidden_origin`                   |
| Rate limit exceeded (60 requests/min per client IP)           | 429    | `rate_limited` (+ `Retry-After: 60`) |
| Method other than POST/GET/DELETE/OPTIONS                     | 405    | `method_not_allowed`                 |
| Unknown `/mcp/*` path                                         | 404    | `not_found` (never SPA HTML)         |

- **Host allowlist:** `timezonepie.com` and its `www` alias (`CANONICAL_HOST`),
  `time-finder.*.workers.dev`, `localhost:<port>`, `127.0.0.1:<port>`, plus any hosts configured via the `PUBLIC_HOSTS` var.
- **Origin allowlist:** `https://timezonepie.com` and its `www` alias,
  `https://time-finder.*.workers.dev`,
  `http(s)://localhost:<port>`, `http(s)://127.0.0.1:<port>` and `PUBLIC_HOSTS`
  origins. An absent Origin header is allowed (CLI clients commonly omit it).
- **Rate limiting** keys on the Cloudflare-injected `CF-Connecting-IP` only
  (never `X-Forwarded-For`), via the wrangler `MCP_RATE_LIMITER` binding:
  60 requests per 60 s per client.

Tool-level failures are MCP tool results (`isError: true`) with text
`<code>: <message>` and `structuredContent.error = { code, message, details?
}` — never thrown exceptions or stack traces. Codes:

- `invalid_input` — schema validation failed (`details.issues` lists them).
- Contracts `ErrorCode`s from the engine: `invalid_time_zone`,
  `invalid_instant`, `invalid_range`, `range_too_large`, `too_many_profiles`,
  `duplicate_profile_id`, `too_many_windows`, `invalid_window`,
  `preferred_not_within_acceptable`, `out_of_supported_range`,
  `unsupported_schema_version`, …
- `work_limit_exceeded` — find budget over `MCP_LIMITS.maxEvaluations`.
- `internal_error` — unexpected failure, deliberately opaque.

Example: 7 profiles × 7 days × 5-min step (2,014 grid candidates × 7 = 14,098
evaluations, over the 6,000 budget) →

```jsonc
// text: "work_limit_exceeded: work limit exceeded: 2014 candidates x 7 profiles > 6000 evaluations; use a larger step, a shorter range or fewer profiles"
{
  "error": {
    "code": "work_limit_exceeded",
    "message": "work limit exceeded: 2014 candidates x 7 profiles > 6000 evaluations; use a larger step, a shorter range or fewer profiles",
    "details": { "candidateCount": 2014, "profileCount": 7, "maxEvaluations": 6000 },
  },
}
```

All responses carry `cache-control: no-store` (tool responses may contain
team data). No request bodies are logged.

## Package exports

- `MCP_LIMITS` — `{ maxEvaluations: 6000 }` (ADR-0004, value set by ADR-0006):
  grid candidates × profiles for `find_meeting_times`. Above it the tool returns
  `work_limit_exceeded`.
- `ToolDeps` — `{ tz: TzProvider; build: string }`.
- `registerSchedulingTools(server: McpServer, deps: ToolDeps): void`
- `createServer(deps: ToolDeps): McpServer` — fresh
  `McpServer({ name: 'time-finder', version: ENGINE_VERSION })` with all
  tools registered (one per request in the stateless adapter).

## Rules

- No `Date.now()` / `new Date()` without explicit input; no host `Intl` for
  authoritative offsets (all offsets come from the pinned `TzProvider`).
- Text content is a short human summary; the full result rides
  `structuredContent` (identical to what core/browser produce for the same
  input and tzdb).

## Local development and tests

```sh
pnpm install --frozen-lockfile

# Unit/integration tests (official v2 client over InMemoryTransport)
pnpm exec vitest run packages/mcp

# Local Worker + smoke test
pnpm --filter @time-finder/web build
pnpm --filter @time-finder/web exec wrangler dev --local --port 9411 --ip 127.0.0.1
node --experimental-strip-types scripts/mcp-smoke.ts http://127.0.0.1:9411
```

The smoke test checks discovery, all six tools against the spec example
(Los Angeles / New York / Kolkata on 2026-12-07), the work budget (ADR-0004 /
ADR-0006),
guards (origin, body size, media type), `/healthz` and 20 concurrent
clients. Full spec-vs-implementation notes: docs/MCP_SPEC.md
"Implementation status".
