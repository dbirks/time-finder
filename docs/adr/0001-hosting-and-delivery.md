# 0001. Hosting, deploy approval and delivery workflow

- Status: Accepted
- Date: 2026-12-08

## Context

The spec bundle left hosting open (Cloudflare Workers first, Kubernetes as a portable target), required maintainer approval before any production deploy, and asked for manual MCP Inspector / VS Code checks. The maintainer has now decided these points.

## Decision

1. Host on Cloudflare Workers with Static Assets, on the `*.workers.dev` subdomain, free plan. No custom domain yet.
2. Production deploys are pre-approved. Agents deploy once CI gates pass and must verify the live URL (routing, `/healthz`, `/mcp`, SPA) before reporting it deployed.
3. Kubernetes, the Node HTTP adapter and the container image are deferred and not built. The core stays runtime-independent so they can be added later.
4. MCP verification uses a scripted MCP SDK client (modern and legacy-style requests) against local workerd and the deployed URL, run in GitHub Actions. Manual Inspector / VS Code checks are optional.
5. Visual designs from a separate design agent land in `design/`. Until then the implementation uses placeholder styling built on tokens, so the design can be swapped in without touching the engine or state.

## Consequences

- The scheduler and MCP workload must fit the free plan's 10 ms CPU per invocation; spike S4 measures it, and the limits are tightened if it does not fit.
- Free-plan rate-limit binding and Workers limits apply; the static app must keep working if MCP compute is limited.
- Deploy credentials (Cloudflare API token, account ID) are needed as GitHub Actions secrets for CI deploys.
