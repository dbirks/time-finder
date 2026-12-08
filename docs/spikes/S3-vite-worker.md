# Spike S3: Vite React SPA + Cloudflare Worker in one project

## Goal

Prove the delivery shape in [docs/DEPLOYMENT.md](../DEPLOYMENT.md) ("Cloudflare approach"): a single Vite + `@cloudflare/vite-plugin` project providing one `dev` command with React HMR, unified `build` and `preview` under `workerd`, `/healthz` and `/mcp*` routed to the Worker (never returning SPA HTML), and static assets / SPA fallback served by Cloudflare Assets without invoking the Worker.

## Package versions

Verified via `pnpm list --depth=0` in `spikes/s3-vite-worker` (Node `v26.13.1`, pnpm `12.23.0`):

| Package | Version | Notes |
| --- | --- | --- |
| `vite` | `8.4.2` | Supported by `@cloudflare/vite-plugin@1.72.1` (`^6.1.0 \|\| ^7.0.0 \|\| ^8.0.0`) |
| `@vitejs/plugin-react` | `6.3.1` | Supports `vite ^8.0.0` |
| `@cloudflare/vite-plugin` | `1.72.1` | Stable v1; peerDependency `wrangler: ^4.171.0` |
| `wrangler` | `4.171.1` | Generates `worker-configuration.d.ts` and runs dry-run deploy |
| `react` / `react-dom` | `19.3.1` | Client SPA |
| `@types/react` / `@types/react-dom` | `19.3.3` / `19.3.0` | Strict TS client types |
| `typescript` | `5.9.3` | `tsc -b` project references (`tsconfig.app.json` + `tsconfig.worker.json`) |

## Project layout (`spikes/s3-vite-worker`)

- `vite.config.ts`: `plugins: [react(), cloudflare()]`.
- `wrangler.jsonc`: `name: "time-finder"`, `main: "worker/index.ts"`, `compatibility_date: "2026-12-01"`, `assets: { binding: "ASSETS", not_found_handling: "single-page-application", run_worker_first: ["/mcp", "/mcp/*", "/healthz"] }`.
- `worker/index.ts`:
  - `/healthz` -> `200` `{"ok":true,"build":"s3"}` with `cache-control: no-store`.
  - `/mcp` or `/mcp/*` -> `501` `{"error":"not_implemented"}` with `cache-control: no-store`.
  - fallback -> `env.ASSETS.fetch(request)`.
- `src/App.tsx`: React SPA with heading `Time Finder spike`, counter button, `fetch('/healthz')` display, and `/` vs `/about` client routing via `window.location.pathname` + `history.pushState`.

## Verification outputs

### 1. Typecheck (`pnpm typecheck`)

```text
$ tsc -b
(exit code 0)
```

### 2. Dev server (`pnpm dev --port 9512`) & HMR

Server startup:

```text
$ vite --port 9512
  VITE v8.4.2  ready in 2251 ms

  ➜  Local:   http://localhost:9512/
  ➜  Debug:   http://localhost:9512/__debug
```

Endpoint curls against `http://localhost:9512`:

```text
=== GET / ===
HTTP/1.1 200 OK
content-type: text/html
...
    <title>Time Finder spike</title>
    <script type="module" src="/src/main.tsx"></script>

=== GET /about ===
HTTP/1.1 200 OK
content-type: text/html
...
    <title>Time Finder spike</title>
    <script type="module" src="/src/main.tsx"></script>

=== GET /healthz ===
HTTP/1.1 200 OK
cache-control: no-store
content-type: application/json; charset=utf-8

{"ok":true,"build":"s3"}

=== GET /mcp ===
HTTP/1.1 501 Not Implemented
cache-control: no-store
content-type: application/json; charset=utf-8

{"error":"not_implemented"}

=== GET /mcp/x ===
HTTP/1.1 501 Not Implemented
cache-control: no-store
content-type: application/json; charset=utf-8

{"error":"not_implemented"}
```

HMR verification: editing `<h1>Time Finder spike</h1>` in `src/App.tsx` to `<h1>Time Finder spike (HMR updated)</h1>` while `vite --port 9512` ran logged:

```text
3:16:17 AM [vite] (client) hmr update /src/App.tsx
```

Playwright viewport screenshots before and after the edit confirmed the heading updated live without a reload, then the heading was reverted.

### 3. Production build (`pnpm build`)

```text
$ vite build
vite v8.4.2 building time_finder environment for production...
✓ 4 modules transformed.
dist/time_finder/wrangler.json  1.43 kB │ gzip: 0.72 kB
dist/time_finder/index.js       0.65 kB │ gzip: 0.39 kB
✓ built in 24ms

vite v8.4.2 building client environment for production...
✓ 15 modules transformed.
dist/client/.assetsignore               0.02 kB
dist/client/index.html                  0.32 kB │ gzip:  0.23 kB
dist/client/assets/index-DNP6tr5Q.js  220.65 kB │ gzip: 69.09 kB
✓ built in 96ms
```

Built `dist` files and byte sizes (`stat -c '%s %n' $(find dist -type f | sort)`):

```text
24 dist/client/.assetsignore
220659 dist/client/assets/index-DNP6tr5Q.js
328 dist/client/index.html
657 dist/time_finder/index.js
1439 dist/time_finder/wrangler.json
```

### 4. Preview server (`pnpm preview --port 9513`)

Curls against `http://localhost:9513`:

```text
=== GET / ===
HTTP/1.1 200 OK
cache-control: public, max-age=0, must-revalidate
cf-cache-status: HIT
content-length: 328
content-type: text/html; charset=utf-8
etag: "6e83278d7bd06de82b953460192bc100"

=== GET /about ===
HTTP/1.1 200 OK
cache-control: public, max-age=0, must-revalidate
cf-cache-status: HIT
content-length: 328
content-type: text/html; charset=utf-8
etag: "6e83278d7bd06de82b953460192bc100"

=== GET /healthz ===
HTTP/1.1 200 OK
cache-control: no-store
content-length: 24
content-type: application/json; charset=utf-8

{"ok":true,"build":"s3"}

=== GET /mcp ===
HTTP/1.1 501 Not Implemented
cache-control: no-store
content-length: 27
content-type: application/json; charset=utf-8

{"error":"not_implemented"}

=== GET /mcp/x ===
HTTP/1.1 501 Not Implemented
cache-control: no-store
content-length: 27
content-type: application/json; charset=utf-8

{"error":"not_implemented"}

=== HEAD /assets/index-DNP6tr5Q.js ===
HTTP/1.1 200 OK
cache-control: public, max-age=0, must-revalidate
cf-cache-status: HIT
content-type: text/javascript; charset=utf-8
etag: "02f2cf0e9a49da4f93aabc6e2a11358f"
```

Preview screenshot of `/`: [s3-preview.png](img/s3-preview.png).

### 5. Wrangler dry-run (`pnpm exec wrangler deploy --dry-run`)

`@cloudflare/vite-plugin` writes `.wrangler/deploy/config.json` pointing to `dist/time_finder/wrangler.json`, so `wrangler deploy --dry-run` automatically uses the generated build config:

```text
 ⛅️ wrangler 4.171.1
────────────────────
Using redirected Wrangler configuration.
 - Configuration being used: "dist/time_finder/wrangler.json"
 - Original user's configuration: "wrangler.jsonc"
 - Deploy configuration file: ".wrangler/deploy/config.json"

✨ Read 4 files from the assets directory /home/david/dev/time-finder/spikes/s3-vite-worker/dist/client
Total Upload: 0.64 KiB / gzip: 0.39 KiB
Your Worker has access to the following bindings:
Binding            Resource
env.ASSETS         Assets

--dry-run: exiting now.
```

## Routing findings & caveats

1. **Both `"/mcp"` and `"/mcp/*"` are required in `assets.run_worker_first`.**
   - Wrangler's `config-schema.json` confirms `run_worker_first` accepts `string[] | boolean`.
   - Miniflare's asset router (`router.worker.js`, `generateGlobOnlyRuleRegExp`) converts each rule to an anchored regex (`^...$` with `*` -> `.*`). `"/mcp"` matches only `/mcp` (`^\/mcp$`), while `"/mcp/*"` matches `/mcp/` and `/mcp/x` (`^\/mcp\/.*$`) and does **not** match `/mcp`.
   - `@cloudflare/vite-plugin`'s `validateStaticRoutingRules` validates `["/mcp", "/mcp/*"]` as non-redundant. Using `"/mcp*"` instead would match unintended sibling routes such as `/mcp-docs`.
   - `docs/DEPLOYMENT.md` currently illustrates `["/mcp", "/healthz"]` and notes reserving `"/mcp/*"` explicitly; production config must include both `"/mcp"` and `"/mcp/*"` so subpaths never fall back to `index.html`.
2. **Static assets and SPA routes bypass the User Worker.**
   - In `router.worker.js`, requests not matching `run_worker_first` check `ASSET_WORKER.unstable_canFetch`. Under `not_found_handling: "single-page-application"`, `/`, `/about`, and `/assets/index-*.js` are served directly by the Asset Worker (`cf-cache-status: HIT`, `etag`, `public, max-age=0, must-revalidate`) without invoking the User Worker.
3. **Note on `wrangler types` output:**
   - With `compatibility_date: "2026-12-01"`, `wrangler types` generated `worker-configuration.d.ts` and logged a hint to install `@types/node`; because the Worker uses only Web Standard APIs (`Request`, `Response`, `URL`, `Fetcher`), `tsc -b` passes cleanly without `@types/node` or `nodejs_compat`.

## Live deployment (orchestrator, 2026-12-08)

`pnpm build && pnpm exec wrangler deploy` from `spikes/s3-vite-worker` → `https://time-finder.pig.workers.dev` (version f30be815). Verified with curl and playwright-cli:

```
/        200 text/html
/about   200 text/html (SPA fallback)
/healthz 200 application/json {"ok":true,"build":"s3"}
/mcp     501 application/json {"error":"not_implemented"}
/mcp/x   501 application/json {"error":"not_implemented"}
```
Screenshot of the live page shows the app rendering and fetching `/healthz` from the browser.
