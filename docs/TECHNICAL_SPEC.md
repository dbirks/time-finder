# Technical specification

## Architecture

One pure TypeScript engine, used by browser and MCP. pnpm workspace; no Nx/Turborepo initially. React + Vite + Zustand; strict TS, Zod schemas, SVG/D3 geo/shape, custom view icons, generic Lucide optional; styling tokens and CSS, Tailwind optional pending design. Vitest, fast-check, Playwright; CI lockfile, lint/typecheck/build/test. Pin Node LTS and pnpm via packageManager, use reproducible builds. Apache-2.0 project code; preserve third-party licenses and data attribution. No backend dependency for routine UI actions.

```
apps/web/               # React SPA; optional CF Vite worker entry
apps/server/            # portable HTTP adapter, Cloudflare and Node entrypoints
packages/core/          # pure scheduling and recommendation engine
packages/timezones/     # pinned tzdb provider and metadata
packages/contracts/     # validation, request/result types, error codes
packages/mcp/           # registration and tool handlers, no runtime bindings
packages/geo/           # location catalog and optional daylight calculation
packages/ui/            # design tokens, icons and visualization components
scripts/                # tzdb and geo dataset build/check scripts
fixtures/               # independent reference cases
infra/                  # Cloudflare config, Dockerfile/Kubernetes examples
```

Keep UI components out of core; provider interface exposes offset at instant, local fields, possible instants for wall time, next transition, zone catalog, version and supported range. Pure core receives explicit time and provider; no hidden Date.now or global browser timezone. Inject now at UI boundary. For public tool calls require explicit dates. Browser vs server parity must be byte-equivalent after canonical serialization, excluding timing metadata. Share only validated data contracts, not Zustand state.

## Timezone provider spike

Leading candidate @js-joda/core + @js-joda/timezone; research confirms current upstream supports bundled IANA data, next/previous transitions and new range bundles. Evaluate against Moment Timezone bundled data or another maintained provider if necessary; avoid relying on Intl/Temporal alone for offsets because host tzdb can differ. No custom calendar arithmetic library. Validate source artifact version against IANA, exact installed version in lockfile, explicit supported horizon, alias resolution (Kolkata/Calcutta, Kyiv/Kiev), and behavior outside packaged transition range (reject, never silently extrapolate). Proposed public range 2000–2040 inclusive, shrink or extend according to verified bundle coverage; scheduler search cap independent of this. Need compressed/uncompressed bundle sizes and cold/warm runtime metrics. Audit license. Check new IANA release daily in CI, compare data version, open update PR, run regression and parity, publish after approval. If upstream lags, investigate upstream builder before custom tooling. Footer exposes actual loaded version, not latest fetched separately. Store schema and tzdb versions in shared profiles. Avoid stale service-worker caching in MVP; use immutable hashed assets and version compatibility warnings.

## Location catalog

IANA zone IDs alone have only representative locations; city lookup requires a separate dataset. Proposed local catalog: Natural Earth land geometry (public domain), GeoNames curated city extract (CC BY, attribution and version required), or a curated IANA-backed sample for P0. Include city, region, country, zone ID, coordinates, alternate names when available. Search by city or IANA ID offline; distinguish same-named cities. Zone-only profiles may not have geographic marker or sunrise; do not invent coordinates. Map rendering can use simplified land polygons and city markers; no need for tiles/API keys. Exact time-zone polygons deferred (Timezone Boundary Builder output ODbL). Political borders may be contentious; prefer neutral land geometry and provenance. Version all generated data and include source attribution in app, repository and distribution. Daylight is location/instant dependent, not scheduling availability. Use a vetted solar algorithm after checking polar day/night and source license; no timezone-derived location inference.

## Privacy and state

Zustand store with schema-versioned local persistence, migration and reset. Configuration export/import JSON; share link via URL fragment where feasible (not sent as normal HTTP request, but still visible to browser history, extensions, pasted recipients). No secrets/individual calendar events in links, warn before including names and limit size; recommend sanitized labels. Never fetch shared URLs automatically. Handle malformed, future-version, oversized imports safely; no HTML injection. No telemetry by default, no user-identifying logs, no accounts. Browser may display current zone without geolocation. Worker processes only supplied inputs, no saved teams. Host infrastructure may retain basic metadata; document actual logging settings and retention. A private/offline use path is ordinary SPA; service worker/offline reload optional later.

## Performance

Use precomputed availability intervals per profile in UTC within search horizon, intersect intervals or sweep boundaries. Avoid nested per-minute conversions per candidate. For MVP 32 profiles, 7-day find horizon and 5-min step would be ~2,016 starts; cap total candidate/profile work and benchmark actual transition handling. Local UI runs in Web Worker if expensive; keep drag preview responsive, debounce full rerank. Map data loaded lazily; timeline and rings render without geography. Use deterministic algorithm independent of UI frame rate.
