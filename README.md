# timezone pie

Find meeting times across time zones: a local-first web app and a stateless MCP server, both on the same tzdb-pinned engine. Live at <https://time-finder.pig.workers.dev> (MCP endpoint: `/mcp`, see `packages/mcp/README.md`).

Research baseline: 2026-12-07. The specs below remain the source of truth; the UI follows `design/handoff/README.md` (ADR-0003).

## Read in this order

1. `docs/PRODUCT_SPEC.md` — confirmed direction, scope and acceptance criteria.
2. `docs/SCHEDULER_SPEC.md` — time model, fit ranking, examples and contracts.
3. `docs/TECHNICAL_SPEC.md` — architecture, data, privacy and portability.
4. `docs/MCP_SPEC.md` — public stateless Streamable HTTP tools and protections.
5. `docs/DESIGN_BRIEF.md` — design-agent instructions and visualization requirements.
6. `docs/DEPLOYMENT.md` — Cloudflare Workers deployment (Kubernetes section is an unbuilt alternative).
7. `docs/TEST_PLAN.md` — test gates and technical spikes.
8. `docs/RESEARCH.md` — dated evidence, risks and unresolved choices.
9. `AGENTS.md` — shared instructions and sequencing for agents.
10. `spikes/reference_timezones.py` — independent reference fixture checks using installed Python zoneinfo; not the production engine.

Privacy: where app state and share-link data live, and what the Worker does and does not log — `docs/privacy.md`.

## How to run

Prerequisites (versions pinned in the repo):

- Node **26** (`.node-version`; `engines` requires `>=24`)
- pnpm **12.23.0** (`packageManager` in `package.json`)

```sh
pnpm install --frozen-lockfile
```

Development — Vite dev server with React HMR plus the local Cloudflare Worker
(serves the SPA, `/healthz` and `/mcp` in one process):

```sh
cd apps/web
pnpm dev                      # http://localhost:5173 (or pass --port <port>)
curl -s http://localhost:5173/healthz
```

Quality gates (same commands CI runs, see `.github/workflows/ci.yml`):

```sh
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Local production Worker + MCP — build the app, preview it under local
`workerd`, and run the MCP smoke script against it:

```sh
cd apps/web
pnpm build
pnpm preview --port 9411      # any free port; serves dist/ with /healthz and /mcp
curl -s http://localhost:9411/healthz
```

```sh
# from the repo root, while the preview server is running:
node --experimental-strip-types scripts/mcp-smoke.ts http://localhost:9411
```

The smoke script prints a `PASS`/`FAIL` line per check and ends with
`SMOKE OK` (see `scripts/README.md`).

Playwright e2e (builds the app and serves it locally with `vite preview`;
`pnpm e2e:live` runs the same specs against the deployed origin instead):

```sh
pnpm e2e
```

See `e2e/README.md` for details.

## Deploy

Maintainer only — requires a local `wrangler login` (or `CLOUDFLARE_API_TOKEN`).
Production deploys are pre-approved per
[docs/adr/0001-hosting-and-delivery.md](docs/adr/0001-hosting-and-delivery.md);
agents deploy once the CI gates pass and must verify the live URL before
reporting it deployed.

```sh
cd apps/web
pnpm build
pnpm exec wrangler deploy --var BUILD:$(git rev-parse --short HEAD)
```

`/healthz` then reports that build id.

Live URL: <https://time-finder.pig.workers.dev>

Post-deploy checks:

```sh
curl -s https://time-finder.pig.workers.dev/healthz
node --experimental-strip-types scripts/mcp-smoke.ts https://time-finder.pig.workers.dev
```

## Data updates

- **tzdb**: `node scripts/tzdb/check.mjs` reports whether the bundled IANA
  tzdb is outdated (detection only). A daily GitHub workflow opens or updates a
  `tzdb`-labelled issue. See `scripts/tzdb/README.md`.
- **Geo data**: regenerate the static catalogs/land polygons with the scripts
  in `scripts/geo/` (Python 3 via `uv`, no repo dependencies). See
  `scripts/geo/README.md`.
- Full runbook (order, checks, licences): `docs/data-update.md`.

## Status vocabulary

- **Confirmed:** explicitly requested or agreed in the discussion.
- **Proposed:** useful default, can be changed without product approval unless it changes semantics.
- **Spike:** must be demonstrated with executable code before locking implementation.
- **Deferred:** not a launch dependency.

Confirmed: the name timezone pie (ADR-0023; the repo, packages and MCP server id stay `time-finder`); all distributed teams; React, Vite, TypeScript, pnpm, Zustand; Apache-2.0 (supersedes MIT); local-first and no accounts; meeting fit and recommendations rather than enforced fairness; public anonymous rate-limited Streamable HTTP MCP; no WebMCP or stdio; Cloudflare Workers on workers.dev, free plan, deploys pre-approved (ADR-0001; Kubernetes deferred); multiple synchronized views and custom view icons. Final branding is not locked. Decisions after this baseline are recorded in `docs/adr/`. All numerical defaults in these documents are proposals.
