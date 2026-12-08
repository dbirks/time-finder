# @time-finder/ui

The visual system for Time Finder, taken from the round-7 design handoff
(`design/handoff/`, ADR-0003). Replaces the earlier Mochi placeholder
(`design/placeholder/`).

## Files

- `src/tokens.css` — `--tf-*` custom properties. Dark is the default
  (`:root`, `[data-theme="dark"]`); light applies with
  `[data-theme="light"]` and, when no explicit theme is set, via
  `@media (prefers-color-scheme: light)`. Includes the sky stops
  (`--tf-sky-*`), which deliberately avoid green, plus spacing, radii,
  touch target, pop shadow and duration tokens. `--tf-duration` is `0ms`
  under `@media (prefers-reduced-motion: reduce)`.
- `src/fonts.css` — self-hosted **Nunito** variable font via
  `@fontsource-variable/nunito` (OFL-1.1). No Google Fonts / third-party
  requests; all woff2 files are bundled locally. Sets
  `--tf-font-family: 'Nunito Variable', Nunito, system-ui, sans-serif;`.
- `src/base.css` — minimal reset (box-sizing, html/body bg/ink/font,
  font inheritance on form controls, `:focus-visible` ring, `button`
  cursor, `.tf-sr` visually-hidden utility).
- `src/icons/` — the 14 handoff stroke icons (24px grid, `currentColor`),
  mirrored as `.svg` files and exported as inline strings from
  `src/icons/index.ts`. Each root svg is `aria-hidden="true"` /
  `focusable="false"`.
- `src/index.ts` — re-exports the icons and the package name.

## Usage

Import the CSS in order (tokens → fonts → base) so the self-hosted font
family wins over the token fallback:

```css
@import '@time-finder/ui/tokens.css';
@import '@time-finder/ui/fonts.css';
@import '@time-finder/ui/base.css';
```

Icons are inline SVG strings:

```ts
import { icons, iconSvg } from '@time-finder/ui';

icons.search; // '<svg …>' at the icon's authored size
iconSvg('search', 32); // width/height rewritten to 32
```

## Theme

Set `data-theme="light"` (or `"dark"`) on `<html>`. With no explicit
attribute the app follows the system colour scheme (dark default, light
under `prefers-color-scheme: light`).
