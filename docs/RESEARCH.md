# Technical research notes — 2026-12-07

## Findings

- Official MCP TypeScript SDK v2 stable line supports fetch-native `createMcpHandler`, per-request server factory, and default stateless compatibility fallback for older clients. No need for Durable Objects or Agents SDK for a pure calculator. Public v2 `@modelcontextprotocol/server` 2.4.0 observed in release listing; pin a tested release, not blindly latest. Issue #3159 reports legacy request routing failure with certain `_meta` version claims; test real clients. Issue #3166 initially claimed missing ESM files but author resolved it by clearing npx cache; not evidence of a known broken tarball. Direct handler requires Host/Origin middleware; don't copy bare documentation sample to public production. Legacy stateless path does not support session features; intentional.
- Cloudflare Vite plugin v1 documented stable; v2 beta exists. Official React SPA + API tutorial shows selective `run_worker_first`. Static-only routing can serve SPA without invoking Worker; CPU cap on free tier 10 ms. Rate limit binding counts approximately per location, not strict global quota. Use bounded inputs, CPU caps and budget alerts. No need for Worker to serve normal frontend calculations.
- IANA 2026f released October 27, 2026, latest at research time. js-joda upstream changelog reports timezone 3.2.1 and core 6.3.2 on October 31 and 2026f update; verify actual installed artifact version, range and size. Newer provider supports offset transition methods and additional range bundles. Do not rely on host Intl for canonical results. No package install or benchmark performed during research.
- Natural Earth data public domain. GeoNames data CC BY; retain attribution. Timezone Boundary Builder output ODbL; defer actual legal boundary polygons. Project Apache-2.0 does not relicense third-party data.

## Primary sources

- https://ts.sdk.modelcontextprotocol.io/v2/serving/web-standard
- https://ts.sdk.modelcontextprotocol.io/v2/api/@modelcontextprotocol/server/server/createMcpHandler.html
- https://github.com/modelcontextprotocol/typescript-sdk/releases
- https://github.com/modelcontextprotocol/typescript-sdk/issues/3159
- https://github.com/modelcontextprotocol/typescript-sdk/issues/3166
- https://github.com/cloudflare/agents/blob/main/docs/agents/mcp-servers.md
- https://developers.cloudflare.com/workers/vite-plugin/
- https://developers.cloudflare.com/workers/vite-plugin/tutorial/
- https://developers.cloudflare.com/workers/static-assets/binding/
- https://developers.cloudflare.com/workers/platform/limits/
- https://developers.cloudflare.com/workers/platform/pricing/
- https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/
- https://www.iana.org/time-zones/releases
- https://github.com/js-joda/js-joda/blob/main/CHANGELOG.md
- https://www.naturalearthdata.com/about/
- https://www.geonames.org/export
- https://github.com/evansiroky/timezone-boundary-builder
- https://www.rfc-editor.org/rfc/rfc5545

## Open decisions (not implementation blockers)

- Final aesthetic, wordmark, domain and name clearance (Time Finder is a working name).
- Default ranking nuance: current proposal measures actual stretch minutes; optional distance-from-preferred metric or alternative ranking may be useful. Never claim the objectively fairest slot. Confirm after interactive usability testing.
- Scope of first launch: geographic views designed immediately but sequenced after rings/timeline; recurrence preview P1, no fairness ledger. Confirm when allocating milestones.
- Hosting: choose after workerd benchmark and actual budget; Cloudflare primary spike, Kubernetes portable target. No cloud account/deploy credentials used.
- Exact versioned tzdb library, data range and update cadence; actual SDK version and legacy fallback; final public request limits. All require executable spikes.
