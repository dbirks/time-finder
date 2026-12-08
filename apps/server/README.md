# @time-finder/server

Cloudflare Workers fetch handler for Time Finder.

## Routes

- `GET /healthz`: returns `{ ok, build, engine, schema, ranking, tzdb }` with `Cache-Control: no-store`.
- `/mcp`, `/mcp/*`: returns `501` `{ error: "not_implemented" }` with `Cache-Control: no-store` until `@time-finder/mcp` is wired in.
- Everything else: delegated to `env.ASSETS.fetch(request)`.

## Development & Build

Built and previewed together with `apps/web` via `@cloudflare/vite-plugin` (`apps/web/wrangler.jsonc` points `main` to `../server/src/worker.ts`).
