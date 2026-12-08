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
