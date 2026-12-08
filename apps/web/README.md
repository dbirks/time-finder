# @time-finder/web

Time Finder React SPA bundled with `@cloudflare/vite-plugin` and `apps/server/src/worker.ts`.

## Commands

- `pnpm dev`: starts the Vite dev server with React HMR and the Cloudflare Worker runtime.
- `pnpm build`: builds both the worker (`dist/time_finder`) and static client (`dist/client`).
- `pnpm preview`: previews the built bundle under local `workerd`.
- `pnpm typecheck`: typechecks `src` and `vite.config.ts`.
