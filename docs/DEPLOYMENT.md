# Deployment specification

Hosting choice remains open. Preferred first spike: Cloudflare Workers with Static Assets and the stable Cloudflare Vite plugin. Preserve a portable Node HTTP adapter and container image for self-hosted Kubernetes. The static UI can also be served independently from S3/CloudFront or other CDN; MCP requires compute separately. No Durable Objects, database, R2 or KV needed in initial architecture.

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

## Kubernetes approach

One OCI multi-stage Docker image serving compiled SPA + `/mcp` via Node HTTP adapter (`@modelcontextprotocol/node` `toNodeHandler` if supported by pinned version) or fetch-native supported runtime. Avoid Cloudflare-specific imports in shared entry; isolate bindings/rate limiting. Non-root runtime, read-only filesystem, resource limits, readiness/liveness endpoint, graceful termination, horizontal replicas without sticky sessions. Ingress TLS, request/body/time limits, trusted proxy config and rate limit; no persistent volumes. Provide Docker Compose example and minimal Deployment, Service, Ingress examples; do not hardcode cluster/domain. Node and Workers must share same package lock and tzdb artifact. Use same origin routing by default; permit split origins as deployment override without changing core.

## CI/CD

GitHub Actions: frozen install, format/lint/typecheck, unit/property/integration, production builds and size reports, Playwright, dependency and license checks, container smoke. PR previews where practical; deploy main only after gates. Pin action revisions and minimal permissions. Production secrets kept in deployment environment. Health response reports build/engine/tzdb versions only. Publish versioned releases and container tags; rollback previous artifact and data together. Daily IANA update check creates PR, not uncontrolled auto-deploy. Public endpoint monitoring via minimal synthetic calls (no team data). Validate budgets, CORS/Origin, routing and request rejection in actual deployment.
