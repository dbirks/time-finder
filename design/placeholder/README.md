Superseded by design/handoff (ADR-0003).

# Placeholder Design — Mochi Direction

Visual foundation for Time Finder until the final design handoff arrives (`docs/DESIGN_BRIEF.md`, `docs/adr/0002-build-process.md` item 5).

## Files

- `../../packages/ui/src/tokens.css` — Light (`:root`, `[data-theme="light"]`) and dark (`[data-theme="dark"]` plus `@media (prefers-color-scheme: dark)`) CSS custom properties, `--tf-pattern-blocked` diagonal hatch, and `@media (prefers-reduced-motion: reduce)` motion reset.
- `../../packages/ui/src/base.css` — Minimal reset, token-backed body typography and colours, 2px `:focus-visible` ring, `.tf-visually-hidden`, and `>= 44px` (`--tf-touch`) interactive control sizing.
- `../../packages/ui/src/icons/{rings,polar,globe,map,timeline}.svg` & `index.ts` — Five original 24×24 SVG icons (`stroke="currentColor"`, `stroke-width="1.75"`, round caps/joins) exported as inline string constants (`viewIcons`).
- `preview.html` — Side-by-side light and dark preview of all tokens, a 24-segment team availability bar, button states, and icons at 16/24/48 px.
- `contrast.mjs` — Contrast checker parsing `packages/ui/src/tokens.css`.

## Contrast Verification

Run `node design/placeholder/contrast.mjs`:

| Pair                                        | Role                         |   Target |   Light |    Dark | Status |
| ------------------------------------------- | ---------------------------- | -------: | ------: | ------: | ------ |
| `--tf-text` / `--tf-bg`                     | Text on page bg              | >= 4.5:1 | 14.65:1 | 15.90:1 | PASS   |
| `--tf-text` / `--tf-surface`                | Text on surface              | >= 4.5:1 | 15.82:1 | 14.48:1 | PASS   |
| `--tf-text` / `--tf-surface-raised`         | Text on raised surface       | >= 4.5:1 | 16.35:1 | 12.94:1 | PASS   |
| `--tf-text` / `--tf-surface-sunken`         | Text on sunken surface       | >= 4.5:1 | 13.17:1 | 16.58:1 | PASS   |
| `--tf-text-muted` / `--tf-bg`               | Muted text on page bg        | >= 4.5:1 |  6.76:1 |  8.42:1 | PASS   |
| `--tf-text-muted` / `--tf-surface`          | Muted text on surface        | >= 4.5:1 |  7.30:1 |  7.67:1 | PASS   |
| `--tf-text-muted` / `--tf-surface-raised`   | Muted text on raised surface | >= 4.5:1 |  7.54:1 |  6.85:1 | PASS   |
| `--tf-text-muted` / `--tf-surface-sunken`   | Muted text on sunken surface | >= 4.5:1 |  6.08:1 |  8.77:1 | PASS   |
| `--tf-text-inverse` / `--tf-accent`         | Inverse text on accent       | >= 4.5:1 |  6.18:1 |  8.43:1 | PASS   |
| `--tf-text` / `--tf-color-preferred-soft`   | Text on preferred-soft       | >= 4.5:1 | 13.74:1 | 11.14:1 | PASS   |
| `--tf-text` / `--tf-color-stretch-soft`     | Text on stretch-soft         | >= 4.5:1 | 13.36:1 | 11.69:1 | PASS   |
| `--tf-text` / `--tf-color-rest-soft`        | Text on rest-soft            | >= 4.5:1 | 13.31:1 | 11.60:1 | PASS   |
| `--tf-text` / `--tf-color-blocked-soft`     | Text on blocked-soft         | >= 4.5:1 | 12.80:1 | 12.52:1 | PASS   |
| `--tf-color-preferred` / `--tf-surface`     | Preferred on surface         | >= 3.0:1 |  5.25:1 |  7.43:1 | PASS   |
| `--tf-color-stretch` / `--tf-surface`       | Stretch on surface           | >= 3.0:1 |  4.89:1 |  7.39:1 | PASS   |
| `--tf-color-rest` / `--tf-surface`          | Rest on surface              | >= 3.0:1 |  5.24:1 |  6.42:1 | PASS   |
| `--tf-color-blocked` / `--tf-surface`       | Blocked on surface           | >= 3.0:1 |  5.55:1 |  5.68:1 | PASS   |
| `--tf-color-blocked-hatch` / `--tf-surface` | Blocked hatch on surface     | >= 3.0:1 |  8.26:1 |  3.35:1 | PASS   |
| `--tf-color-selected` / `--tf-surface`      | Selected on surface          | >= 3.0:1 | 14.00:1 | 14.74:1 | PASS   |
| `--tf-color-day` / `--tf-surface`           | Day on surface               | >= 3.0:1 |  4.71:1 |  7.34:1 | PASS   |
| `--tf-color-night` / `--tf-surface`         | Night on surface             | >= 3.0:1 | 11.46:1 |  5.21:1 | PASS   |
| `--tf-accent` / `--tf-surface`              | Accent on surface            | >= 3.0:1 |  6.18:1 |  7.67:1 | PASS   |
| `--tf-focus-ring` / `--tf-surface`          | Focus ring on surface        | >= 3.0:1 |  7.31:1 |  8.47:1 | PASS   |
| `--tf-danger` / `--tf-surface`              | Danger on surface            | >= 3.0:1 |  5.89:1 |  5.90:1 | PASS   |
| `--tf-warning` / `--tf-surface`             | Warning on surface           | >= 3.0:1 |  5.29:1 |  7.62:1 | PASS   |

## Previews

- Desktop (`1280×900`): `img/preview-desktop.png`
- Mobile (`390×844`): `img/preview-mobile.png`
