# Deployment specification

Hosting: Cloudflare Workers with Static Assets and the stable Cloudflare Vite plugin, on the `*.workers.dev` subdomain, free plan; deploys are pre-approved once CI gates pass (ADR-0001). The Node adapter, container image and Kubernetes manifests are not built; keep the core runtime-independent so they can be added later. The static UI can also be served independently from S3/CloudFront or other CDN; MCP requires compute separately. No Durable Objects, database, R2 or KV needed in initial architecture.

## Moving to timezonepie.com (ADR-0023, stage two, done 2026-12-17)

- **`https://timezonepie.com`** is the canonical address. It is a Workers custom domain on the same Worker; `apps/web/wrangler.jsonc` holds the routes and `CANONICAL_HOST`.
- `www.timezonepie.com`, plain `http://` and the old `time-finder.*.workers.dev` address answer 301 to it, with the path and query kept, so old share links still open on the same instant.
- `/mcp` and `/healthz` answer on both hosts over https without a redirect, because MCP clients may not follow one on POST.
- The manifest and the service worker are served on the canonical address only.
- DNS is on Cloudflare; the domain is registered at Porkbun, which also forwards its email (MX and SPF records in the Cloudflare zone; keep them).
- Check after a deploy: `E2E_BASE_URL=https://timezonepie.com pnpm exec playwright test -c e2e/playwright.config.ts e2e/tests/domain.spec.ts`.

`CANONICAL_HOST` must never name a domain that does not answer: every page on the old address would redirect to nothing. To go back, remove the variable and deploy; browsers keep a redirect for up to an hour.

## Cloudflare approach (illustrative, not compiled)

Vite config: React plugin followed by `cloudflare()` from `@cloudflare/vite-plugin`. Use plugin-generated client/worker build; no manual copying artifacts. Worker entry routes `/mcp` to official SDK handler after security middleware, `/healthz` to static health metadata (no participant details), other allowed paths to assets. Explicit route patterns prevent SPA fallback for APIs and let static assets bypass invocation. Verify local preview behavior and exact plugin version in spike.

```json
{
  "name": "time-finder",
  "main": "src/worker.ts",
  "compatibility_date": "2026-12-07",
  "assets": {
    "binding": "ASSETS",
    "not_found_handling": "single-page-application",
    "run_worker_first": ["/mcp", "/healthz"]
  }
}
```

Adjust paths to actual workspace layout. Reject unexpected MCP subpaths or reserve `/mcp/*` explicitly if supported. Pin compatible SDK/plugin/wrangler versions. Do not set nodejs_compat unless dependency or runtime requires it. Use official SDK web-standard fetch transport directly rather than Cloudflare Agents unless spike demonstrates need. Add rate-limit binding and limits from docs after validating syntax. Config contains no credentials. Cloudflare free CPU budget currently 10ms/invocation; benchmark cold/warm workloads and measure CPU (not just wall time). If not safely below free limit, restrict workload or use paid Workers with CPU/spend limits. Static app should remain usable if MCP compute limit reached. Configure no-cache for MCP and health, immutable hashed assets, HTML revalidation, TLS, minimal logs.

## Kubernetes approach (deferred alternative, not built — ADR-0001)

One OCI multi-stage Docker image serving compiled SPA + `/mcp` via Node HTTP adapter (`@modelcontextprotocol/node` `toNodeHandler` if supported by pinned version) or fetch-native supported runtime. Avoid Cloudflare-specific imports in shared entry; isolate bindings/rate limiting. Non-root runtime, read-only filesystem, resource limits, readiness/liveness endpoint, graceful termination, horizontal replicas without sticky sessions. Ingress TLS, request/body/time limits, trusted proxy config and rate limit; no persistent volumes. Provide Docker Compose example and minimal Deployment, Service, Ingress examples; do not hardcode cluster/domain. Node and Workers must share same package lock and tzdb artifact. Use same origin routing by default; permit split origins as deployment override without changing core.

## CI/CD

GitHub Actions: frozen install, format/lint/typecheck, unit/property/integration, production builds and size reports, Playwright, dependency and license checks, scripted MCP client smoke against local workerd and the deployed URL. PR previews where practical; deploy main only after gates. Pin action revisions and minimal permissions. Production secrets kept in deployment environment. Health response reports build/engine/tzdb versions only. Publish versioned releases and container tags; rollback previous artifact and data together. Daily IANA update check creates PR, not uncontrolled auto-deploy. Public endpoint monitoring via minimal synthetic calls (no team data). Validate budgets, CORS/Origin, routing and request rejection in actual deployment.
