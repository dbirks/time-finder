Spike write-ups (spike code itself lives in `spikes/<id>/`).

- **S1 — timezone provider comparison**: report [S1-timezone-provider.md](S1-timezone-provider.md), code [`spikes/s1-tz/`](../../spikes/s1-tz/). Status: complete (standalone pnpm project, own lockfile, not part of the root workspace).
- **S2 — minimal stateless MCP server on Workers**: report [S2-mcp.md](S2-mcp.md), code [`spikes/s2-mcp/`](../../spikes/s2-mcp/). Status: passed locally (workerd via `wrangler dev`) and live on workers.dev, 2026-12-08; superseded by the production `/mcp` (`packages/mcp`, `apps/server`).
- **S3 — Vite React SPA + Cloudflare Worker in one project**: report [S3-vite-worker.md](S3-vite-worker.md), code [`spikes/s3-vite-worker/`](../../spikes/s3-vite-worker/). Status: no explicit status line; the report carries full local verification outputs (typecheck, dev/HMR, build, preview under workerd, dry-run) plus a live deployment on 2026-12-08.
- **S4 — interval-based scheduler prototype + benchmark**: report [S4-scheduler-benchmark.md](S4-scheduler-benchmark.md), code [`spikes/s4-bench/`](../../spikes/s4-bench/). Status: complete (standalone pnpm project, not part of the root workspace).
