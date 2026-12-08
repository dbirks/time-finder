# Spike S2 — minimal stateless MCP server on Workers

Status: **passed locally** (workerd via `wrangler dev`), 2026-12-08.
Deploy + live-URL smoke is the orchestrator's job (ADR-0001).

## Goal

Prove `/mcp` on workerd with the official MCP TypeScript SDK v2: two
read-only tools (`get_metadata`, `convert_time`), a fresh server instance
per request (stateless), pre-SDK request guards (body size, Origin,
content-type), and a scripted SDK-client + raw-fetch smoke test that
accepts any base URL.

## Result: PASS

All smoke checks pass against local `wrangler dev`. Bundle:
**Total Upload: 1223.81 KiB / gzip: 210.84 KiB**
(`wrangler deploy --dry-run --outdir dist`, wrangler 4.171.0).
**`nodejs_compat` was NOT needed** — the SDK ships workerd shims resolved
via the `workerd` module condition that wrangler sets
(`@modelcontextprotocol/server` dist includes `_shims/workerd` and a
`validators/cf-worker` schema validator; nothing in the import graph
required `node:` builtins at runtime on workerd).

## Pinned versions (from `spikes/s2-mcp/pnpm-lock.yaml`)

| Package | Version |
|---|---|
| `@modelcontextprotocol/server` | 2.4.0 |
| `@modelcontextprotocol/client` | 2.4.0 |
| `@modelcontextprotocol/core` (transitive) | 2.4.0 |
| `zod` | 4.6.7 |
| `typescript` | 5.9.3 |
| `wrangler` | 4.171.0 |
| `workerd` (local runtime) | 1.20261201.1 |
| `esbuild` (transitive) | 0.28.2 |
| Node (smoke host) | 26.13.1 |

## SDK API actually used (read from installed dist, not memory)

- `createMcpHandler(factory, { legacy: 'stateless', maxRequestBodySize })`
  → returns `McpHttpHandler` with web-standard `fetch(request, options?)`.
  The factory `McpServerFactory = (ctx: McpRequestContext) => McpServer |
  Server` is invoked **once per HTTP request** — this is the confirmed
  per-request/fresh-instance design from RESEARCH.md.
- `McpServer.registerTool(name, { title?, description?, inputSchema,
  outputSchema, annotations }, cb)` — v2 config-object form (the v1
  positional form is gone; a raw-shape overload exists but is
  `@deprecated`). `annotations: { readOnlyHint: true, destructiveHint:
  false, openWorldHint: false }` is honoured and visible in `tools/list`.
- `isJsonContentType(header)` — used for the pre-SDK 415 check.
- `legacy: 'stateless'` (the default) — 2025-era traffic is served by the
  SDK's built-in stateless fallback, implemented with
  `sessionIdGenerator: undefined` (verified in the type docs).
  `enableJsonResponse` / `sessionIdGenerator` exist only on the low-level
  `WebStandardStreamableHTTPServerTransport`; they are **not** needed with
  `createMcpHandler`. Per MCP_SPEC ("Start with JSON response mode only if
  confirmed … otherwise use SDK default") we kept the SDK default: legacy
  responses are SSE streams.
- SDK-enforced behaviours we relied on: `405 "Method not allowed."` (JSON,
  JSON-RPC-framed) for bodyless GET/DELETE in stateless mode; `406` JSON
  error when `Accept` does not include both `application/json` and
  `text/event-stream`; `-32700` parse error for malformed JSON.
- `DEFAULT_MAX_REQUEST_BODY_SIZE` is 4 MiB; we override to 65,536.

`wrangler.jsonc`: name `time-finder-s2`, main `src/worker.ts`,
`compatibility_date "2026-12-01"`, no `compatibility_flags`.

## Design of `src/worker.ts`

Route table on the worker `fetch` handler, in order:

1. `GET /healthz` → 200 `{"ok":true,"engine":"spike","tzdb":"n/a"}`,
   `cache-control: no-store`.
2. Any path other than `/mcp` → 404 JSON.
3. `Origin` header present and not in allowlist → 403 JSON. Allowlist is
   the literal array `["http://localhost",
   "https://time-finder.<anything>.workers.dev"]`; entries with
   `<anything>` are matched as regex `time-finder\.[a-z0-9-]+\.workers\.dev`
   (account-name segment), others by prefix (`http://localhost:PORT`
   matches). Absent Origin passes (CLI clients omit it).
4. `POST /mcp`:
   - non-JSON content-type → 415 JSON;
   - body read from the **stream with a byte counter** (Content-Length
     never trusted); > 65,536 bytes → 413 JSON. The counted body is then
     replayed into `mcp.fetch` (original `content-length` stripped) so the
     SDK's own `maxRequestBodySize: 65536` applies as belt-and-braces.
5. `POST/GET/DELETE /mcp` → `mcp.fetch(...)`.

Tools:

- `get_metadata` (no input) → `structuredContent
  {engine:"spike-0", schema:"0", ranking:"0", tzdb:"host-intl"}` plus one
  text block.
- `convert_time` `{instant: string (ISO Z), timeZones: string[] 1..20}`
  (zod 4) → `structuredContent { instant, zones: [{timeZone, localDate
  "YYYY-MM-DD", localTime "HH:mm", offset "+HH:MM"}] }`. Offsets come from
  `Intl.DateTimeFormat` `timeZoneName: "longOffset"` (`GMT+05:30` →
  `+05:30`, UTC → `+00:00`); dates/times from `formatToParts` with
  `hourCycle: "h23"`. Invalid zone → tool error (`isError: true`,
  `structuredContent.code: "invalid_time_zone"`); non-Z/invalid instant →
  `invalid_instant`.
  **Spike-only note:** host `Intl` is used here deliberately; production
  must use a pinned versioned tzdb (RESEARCH.md: "Do not rely on host Intl
  for canonical results"). No `Date.now()`/`new Date()` without explicit
  input: `convert_time` only operates on the supplied instant.

## Observed behaviours (raw requests, verbatim from smoke)

- Malformed JSON POST (with proper `Accept`) → `400` JSON-RPC
  `{"code":-32700,"message":"Parse error: Invalid JSON"}` — not HTML.
- 70,000-byte chunked body (`ReadableStream` + `duplex:"half"`, no
  Content-Length) → `413` (caught by our stream counter).
- `Origin: https://evil.example` → `403` JSON.
- `GET /mcp` → `405` JSON-RPC `{"code":-32000,"message":"Method not
  allowed."}` — stateless mode, as documented; never HTML.
- `POST /mcp` with `Content-Type: text/plain` → `415`.
- Legacy 2025-03-26 `initialize` (raw fetch, no session id) → `200`
  `text/event-stream` with `data: {"result":{"protocolVersion":
  "2025-03-26",…},"id":1}`, **no `MCP-Session-Id` header** (stateless, by
  design).
- Legacy `tools/list` without session id → `200` SSE, both tools listed.
- Legacy POST **without** the spec-required `Accept` header → `406`
  ("Client must accept both application/json and text/event-stream").
- 20 independent clients in parallel (connect + `convert_time`) → 20/20
  correct; no shared state observable.
- Modern v2 client (SDK 2.4.0, 2026-07-28 envelope path) initializes,
  lists, calls both tools correctly; modern single-exchange responses come
  back as JSON to a JSON-accepting client.

This exercises the legacy routing area that RESEARCH.md flagged (issue
#3159, legacy routing failures with certain `_meta` version claims): our
claim-less legacy requests route correctly. The specific `_meta`-claim
edge from #3159 was not reproduced here.

## Reproduce

```sh
cd spikes/s2-mcp
pnpm install --ignore-workspace
pnpm exec tsc --noEmit                 # typecheck (strict)
PORT=<random free 9000-9999>
pnpm exec wrangler dev --port $PORT &  # keep PID, kill $PID afterwards
node --experimental-strip-types scripts/smoke.ts http://127.0.0.1:$PORT
pnpm exec wrangler deploy --dry-run --outdir dist   # sizes only
```

Smoke exits non-zero on any failure; it accepts any base URL so the
orchestrator can re-run it against the live `*.workers.dev` URL after
deploy.

## Open issues / follow-ups

- Host `Intl` offset answers depend on the runtime's tzdb (workerd's
  current IANA data); the `get_metadata` `tzdb: "host-intl"` value makes
  this visible to clients. Production needs the pinned versioned tzdb
  spike (S1) and a stable `tzdb` version string.
- The modern (2026-07-28) path was exercised by the SDK client; raw
  modern envelope requests were not hand-crafted in the smoke.
- No rate limiting, no Host-header allowlist beyond Origin (spec lists
  Host validation; the SDK provides `hostHeaderValidationResponse` /
  `localhostAllowedHostnames` for production), no caching headers beyond
  `no-store` on healthz — all deferred to the real `packages/mcp` worker.
- Legacy stateless fallback responds SSE by default; if JSON-only
  responses are ever confirmed necessary, that is a transport-level
  setting on the low-level path, not on `createMcpHandler`.
- `pnpm install` in the spike required approving build scripts for
  `workerd`/`esbuild` (`pnpm approve-builds workerd esbuild`), recorded in
  `pnpm-workspace.yaml` `onlyBuiltDependencies`.

## Live deployment (orchestrator, 2026-12-08)

`pnpm exec wrangler deploy` → `https://time-finder-s2.pig.workers.dev` (version 37ee3ce9, gzip 210.84 KiB). First smoke run hit Cloudflare error 1042 (new workers.dev hostname not yet propagated); after ~10 s `/healthz` returned 200 and the scripted smoke passed against the live URL with the same PASS set as local:

```
PASS client initialize — {"name":"time-finder-s2","version":"0.0.0"}
PASS listTools returns 2 tools — ["convert_time","get_metadata"]
PASS tool annotations read-only/non-destructive — [{"readOnlyHint":true,"destructiveHint":false,"openWorldHint":false},{"readOnlyHint":true,"destructiveHint":fa
PASS callTool get_metadata — {"engine":"spike-0","schema":"0","ranking":"0","tzdb":"host-intl"}
PASS convert_time via SDK client — {"la":{"timeZone":"America/Los_Angeles","localDate":"2026-12-07","localTime":"07:00","offset":"-08:00"},"ist":{"timeZone":"As
PASS convert_time invalid zone -> tool error — {"isError":true,"structuredContent":{"code":"invalid_time_zone","timeZone":"Not/AZone","instant":"2026-12-07T15:0
PASS POST malformed JSON -> JSON-RPC parse error (not HTML) — status=400 ct=application/json body={"jsonrpc":"2.0","error":{"code":-32700,"message":"Parse error
PASS POST 70,000-byte chunked body -> 413 — status=413
PASS Origin https://evil.example -> 403 — status=403
PASS GET /mcp -> non-HTML (record behaviour) — status=405 ct=application/json body={"jsonrpc":"2.0","error":{"code":-32000,"message":"Method not allowed."},"id"
PASS GET /healthz -> 200 JSON — {"ok":true,"engine":"spike","tzdb":"n/a"}
PASS GET /nope -> 404 JSON — status=404 ct=application/json
PASS POST text/plain -> 415 — status=415
PASS legacy POST without Accept header (record behaviour) — status=406 body={"jsonrpc":"2.0","error":{"code":-32000,"message":"Not Acceptable: Client must accep
PASS legacy initialize 2025-03-26 (record behaviour) — status=200 ct=text/event-stream body={"result":{"protocolVersion":"2025-03-26","capabilities":{"tools":{"
PASS legacy tools/list without session id (record behaviour) — status=200 ct=text/event-stream body={"result":{"tools":[{"name":"get_metadata","title":"Get meta
PASS convert_time concurrent — {"la":{"timeZone":"America/Los_Angeles","localDate":"2026-12-07","localTime":"07:00","offset":"-08:00"},"ist":{"timeZone":"Asia/K
PASS convert_time concurrent — {"la":{"timeZone":"America/Los_Angeles","localDate":"2026-12-07","localTime":"07:00","offset":"-08:00"},"ist":{"timeZone":"Asia/K
PASS convert_time concurrent — {"la":{"timeZone":"America/Los_Angeles","localDate":"2026-12-07","localTime":"07:00","offset":"-08:00"},"ist":{"timeZone":"Asia/K
PASS convert_time concurrent — {"la":{"timeZone":"America/Los_Angeles","localDate":"2026-12-07","localTime":"07:00","offset":"-08:00"},"ist":{"timeZone":"Asia/K
PASS convert_time concurrent — {"la":{"timeZone":"America/Los_Angeles","localDate":"2026-12-07","localTime":"07:00","offset":"-08:00"},"ist":{"timeZone":"Asia/K
PASS convert_time concurrent — {"la":{"timeZone":"America/Los_Angeles","localDate":"2026-12-07","localTime":"07:00","offset":"-08:00"},"ist":{"timeZone":"Asia/K
PASS convert_time concurrent — {"la":{"timeZone":"America/Los_Angeles","localDate":"2026-12-07","localTime":"07:00","offset":"-08:00"},"ist":{"timeZone":"Asia/K
PASS convert_time concurrent — {"la":{"timeZone":"America/Los_Angeles","localDate":"2026-12-07","localTime":"07:00","offset":"-08:00"},"ist":{"timeZone":"Asia/K
PASS convert_time concurrent — {"la":{"timeZone":"America/Los_Angeles","localDate":"2026-12-07","localTime":"07:00","offset":"-08:00"},"ist":{"timeZone":"Asia/K
PASS convert_time concurrent — {"la":{"timeZone":"America/Los_Angeles","localDate":"2026-12-07","localTime":"07:00","offset":"-08:00"},"ist":{"timeZone":"Asia/K
PASS convert_time concurrent — {"la":{"timeZone":"America/Los_Angeles","localDate":"2026-12-07","localTime":"07:00","offset":"-08:00"},"ist":{"timeZone":"Asia/K
PASS convert_time concurrent — {"la":{"timeZone":"America/Los_Angeles","localDate":"2026-12-07","localTime":"07:00","offset":"-08:00"},"ist":{"timeZone":"Asia/K
PASS convert_time concurrent — {"la":{"timeZone":"America/Los_Angeles","localDate":"2026-12-07","localTime":"07:00","offset":"-08:00"},"ist":{"timeZone":"Asia/K
PASS convert_time concurrent — {"la":{"timeZone":"America/Los_Angeles","localDate":"2026-12-07","localTime":"07:00","offset":"-08:00"},"ist":{"timeZone":"Asia/K
PASS convert_time concurrent — {"la":{"timeZone":"America/Los_Angeles","localDate":"2026-12-07","localTime":"07:00","offset":"-08:00"},"ist":{"timeZone":"Asia/K
PASS convert_time concurrent — {"la":{"timeZone":"America/Los_Angeles","localDate":"2026-12-07","localTime":"07:00","offset":"-08:00"},"ist":{"timeZone":"Asia/K
PASS convert_time concurrent — {"la":{"timeZone":"America/Los_Angeles","localDate":"2026-12-07","localTime":"07:00","offset":"-08:00"},"ist":{"timeZone":"Asia/K
PASS convert_time concurrent — {"la":{"timeZone":"America/Los_Angeles","localDate":"2026-12-07","localTime":"07:00","offset":"-08:00"},"ist":{"timeZone":"Asia/K
PASS convert_time concurrent — {"la":{"timeZone":"America/Los_Angeles","localDate":"2026-12-07","localTime":"07:00","offset":"-08:00"},"ist":{"timeZone":"Asia/K
PASS convert_time concurrent — {"la":{"timeZone":"America/Los_Angeles","localDate":"2026-12-07","localTime":"07:00","offset":"-08:00"},"ist":{"timeZone":"Asia/K
PASS 20 concurrent convert_time calls all correct — 20/20
SMOKE OK
```
