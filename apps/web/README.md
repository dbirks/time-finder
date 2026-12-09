# @time-finder/web

Time Finder React SPA bundled with `@cloudflare/vite-plugin` and `apps/server/src/worker.ts`.

## Commands

- `pnpm dev`: starts the Vite dev server with React HMR and the Cloudflare Worker runtime.
- `pnpm build`: builds both the worker (`dist/time_finder`) and static client (`dist/client`).
- `pnpm preview`: previews the built bundle under local `workerd`.
- `pnpm typecheck`: typechecks `src` and `vite.config.ts`.

## Screenshots

UI screenshots live in `docs/img/`:

- `app-01-landing.png` … `app-11-half-hours.png`, `app-11-phone-map-sheet.png`:
  landing, search, lined-up, bigger map, phone views.
- `app-12-south-pole.png`: the map centred on the South Pole (ADR-0014).
- `app-13-phone-tap-slice.png`, `app-16-map-without-ring.png`: phone tap and
  the sky-ring-off settings state.
- `map-*.png`, `bars-*.png`, `search-*.png`, `shell-*.png`: component and
  shell shots in light and dark themes.
