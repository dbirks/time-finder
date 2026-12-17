# MCP specification

## Transport and lifecycle

Confirmed public anonymous rate-limited Streamable HTTP endpoint `/mcp`. No stdio, WebMCP, auth, sessions, Durable Objects, WebSockets, sampling, elicitation or tools that write external state. Official v2 `@modelcontextprotocol/server` `createMcpHandler` is preferred; factory creates fresh server per request and legacy stateless fallback remains enabled. Runtime-independent `registerSchedulingTools` maps tools to the same pure core as UI. Start with JSON response mode only if confirmed by pinned SDK and client interoperability; otherwise use SDK default. Streamable HTTP does not imply long-lived streams. No handwritten protocol implementation. Validate current published package version, tagged APIs and legacy client behavior before locking. A stateless GET/DELETE may correctly return 405 according to transport behavior; verify rather than forcing SSE. Never let SPA return HTML for `/mcp`.

## Tools

| Name | Input | Output |
|---|---|---|
| `find_meeting_times` | FindRequest | Result incl. candidate impacts, version, no-fit explanation |
| `evaluate_meeting_time` | profiles, ISO start, duration, includeRest | single Candidate + versions |
| `convert_time` | ISO instant, IANA zone list | per-zone local date/time/offset |
| `list_timezones` | query, bounded limit | supported IDs and optional representative city metadata |
| `get_timezone_transitions` | zone, UTC range | offset transition instants, old/new offsets |
| `get_metadata` | empty | engine/schema/ranking/tzdb versions, range and limits |
| `preview_recurring_meeting` | explicit anchor, local time/UTC, rule subset, occurrence count, profiles | occurrence dates, impacts, warnings; P1 |

Return structuredContent and concise human-readable content with appropriate tool schemas; versioned contract. Mark all tools read-only and non-destructive using supported annotations; errors distinguish invalid inputs, work limits and normal no-fit result. Tool descriptions must state schedule preferences are not real calendar free/busy. No PII required; no external calls or remote calendar modifications. Stable tool names after launch.

## Proposed limits; tune from benchmarks

- Request body <= 64 KiB (enforce on actual stream, not Content-Length alone; use SDK limit if available), result <= 25 candidates; max 32 profiles, max 16 windows/profile/day, max 64 overrides/profile.
- Find horizon <= 7 days, minimum grid step 5 min, duration 1–240 min; <= 65,000 candidate/profile evaluations and additional bound on interval complexity. Recurrence <= 90 occurrences or 90 days initially; transition range <= 2 years, bounded zones/results.
- Rate limit all MCP requests by trusted platform client IP, proposed 60/min/IP and tighter tool-call limits if needed; return 429 and Retry-After where supportable. Cloudflare binding is approximate per location, not global; do not trust arbitrary forwarded headers on Kubernetes. WAF or reverse proxy and spending cap provide additional defense.
- Validate Origin when present against an explicit allowlist, reject malformed/opaque origins; CLI clients commonly omit Origin. Validate Host/authority against configured public and local hosts. No permissive browser CORS by default. Follow SDK guidance and protocol requirements. TLS mandatory outside localhost. Validate body/media type, HTTP methods and schema; do not log request bodies. No cache for tool calls or responses containing team data. Set CPU/memory/concurrency limits. Distinguish protocol errors from domain errors.

## Smoke test

1. `pnpm install --frozen-lockfile`, import server SDK cleanly, typecheck.
2. Local workerd: discovery/init, list, call, malformed input, legacy/modern client; run concurrent requests and ensure no shared mutable state.
3. Scripted MCP SDK client (modern and legacy-style requests) against local workerd and the deployed URL, run in GitHub Actions. Record client/SDK/protocol versions and results. Manual VS Code / Inspector checks optional (ADR-0001).
4. Verify unauthorized Origin, unknown Host, malformed JSON, oversized/chunked body, over-budget computation, rate limiting, `/mcp` never SPA fallback.
5. Browser and MCP must return identical result for same input and tzdb version.

## VS Code example (placeholder domain)

```json
{"servers":{"time-finder":{"type":"http","url":"https://time-finder.example/mcp"}}}
```

Reference: https://ts.sdk.modelcontextprotocol.io/v2/serving/web-standard ; https://github.com/modelcontextprotocol/typescript-sdk/releases ; https://github.com/modelcontextprotocol/typescript-sdk/issues/3159 .

## Implementation status

This section records what `packages/mcp` + `apps/server` actually implement
(today); it lists differences from the spec text above without rewriting it.

### Tools

| Tool | Status |
| --- | --- |
| `find_meeting_times` | implemented |
| `evaluate_meeting_time` | implemented |
| `convert_time` | implemented |
| `list_timezones` | implemented |
| `get_timezone_transitions` | implemented |
| `get_metadata` | implemented |
| `preview_recurring_meeting` | deferred (P1 recurrence); not registered |

All six registered tools are read-only/non-destructive/idempotent/closed-world
via annotations, return `structuredContent` plus a text summary, and end their
description with the working-hours caveat. Tool names are stable. `list_timezones`
returns canonical ids only (no representative city metadata yet); it never
computes a "now".

### Differences from the spec text above

- **Work budget:** the spec's 65,000 candidate×profile evaluations is the
  contracts `LIMITS.maxEvaluations` (still enforced by the browser app and
  reported by `get_metadata`). The MCP adapter enforces its own
  `MCP_LIMITS.maxEvaluations = 6000` (ADR-0004, value lowered by ADR-0006 after
  live CPU measurement on the free Workers plan) for `find_meeting_times` and
  returns tool error `work_limit_exceeded` above it. Some schema-valid
  FindRequests are therefore accepted by the web app but rejected by MCP.
- **Response mode:** the SDK default (JSON or SSE stream, per Accept header)
  is used with the built-in stateless legacy fallback (`legacy: 'stateless'`);
  JSON-response-only mode was not enabled, since interoperability was not
  confirmed as required. Responses may be SSE-framed; clients must parse both.
- **GET/DELETE on `/mcp`** pass the guards and are answered by the SDK (the
  stateless handler does not serve them); no SSE GET stream is offered.
  `OPTIONS` returns 204 with CORS allow headers only for allowed origins.
- **Result cap:** `find_meeting_times` takes `limit` (default 10, max 25);
  the spec's "result <= 25 candidates" is the maximum, not the default.
- **No per-tool rate limits** beyond the platform IP limit (none were needed).

### Actual limits

- Request body ≤ 64 KiB (65,536 bytes), counted on the actual body stream
  (Content-Length is a fast path only); oversize → HTTP 413
  `payload_too_large`. The SDK handler is configured with the same bound.
- Rate limit 60 requests per 60 s per client, keyed on the Cloudflare
  `CF-Connecting-IP` only (never `X-Forwarded-For`), via the wrangler
  `MCP_RATE_LIMITER` binding (`apps/web/wrangler.jsonc`); exceeded → HTTP 429
  `rate_limited` with `Retry-After: 60`.
- Contracts limits (also reported by `get_metadata`): 32 profiles, 16
  windows/profile/day, 64 overrides/profile, 7-day horizon, step ∈
  {5, 10, 15, 30, 60} min, duration 1–240 min, ≤ 25 results, 20 convert
  zones, 731-day transition range.
- `MCP_LIMITS.maxEvaluations = 6000` for `find_meeting_times` (ADR-0004,
  value lowered by ADR-0006).

### Host/origin allowlist

- Hosts: `CANONICAL_HOST` (`timezonepie.com`) and its `www` alias,
  `time-finder.*.workers.dev`, `localhost:<port>`, `127.0.0.1:<port>`,
  plus exact hosts from the `PUBLIC_HOSTS` wrangler var → else HTTP 421
  `misdirected_request`.
- Origins (when present): `https://` + `CANONICAL_HOST` and its `www` alias,
  `https://time-finder.*.workers.dev`,
  `http(s)://localhost:<port>`, `http(s)://127.0.0.1:<port>`, and
  `PUBLIC_HOSTS` origins; opaque (`null`) or malformed origins are rejected
  → HTTP 403 `forbidden_origin`. Absent Origin is allowed (CLI clients).
- No permissive browser CORS: `OPTIONS` exposes allow headers only for
  allowed origins.

### Error codes

HTTP guard errors (JSON `{ error: { code, message } }`, before the MCP
handler): `payload_too_large` (413), `unsupported_media_type` (415),
`misdirected_request` (421), `forbidden_origin` (403), `rate_limited` (429),
`method_not_allowed` (405), `not_found` (404 for `/mcp/*`; never SPA HTML),
`internal_error` (500, opaque).

Tool errors are MCP results with `isError: true` and
`structuredContent.error = { code, message, details? }`: `invalid_input`
(zod failures), `work_limit_exceeded` (ADR-0004 / ADR-0006 budget), contracts
`ErrorCode`s (`invalid_time_zone`, `invalid_instant`, `invalid_range`,
`range_too_large`, `too_many_profiles`, `duplicate_profile_id`,
`too_many_windows`, `invalid_window`, `preferred_not_within_acceptable`,
`out_of_supported_range`, `unsupported_schema_version`), and `internal_error`.
A no-fit find is not an error: status `no_eligible_slots` with reasons.
