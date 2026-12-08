# 0008. Font: Nunito, self-hosted; the prototype screenshots show a fallback

- Status: Accepted
- Date: 2026-12-08

## Context

The handoff names Nunito 600–900 from Google Fonts (`design/handoff/README.md`, "Visual system"), and the prototype links it. The prototype screenshots in `design/handoff/prototype/screenshots/` were rendered inside the claude.ai artifact sandbox, which did not load Google Fonts, so the text fell back to `system-ui`: SF Pro on the machine that took them. Side by side, the live app's headings (real Nunito, rounded terminals) differ in shape and width (about 5% narrower) from the screenshots' SF Pro (square terminals, raised colon between digits).

Until 2026-12-08 the app itself also fell back to `system-ui`, because the font token named "Nunito" while the bundle registers "Nunito Variable". That was fixed in commit 7359de1.

## Decision

1. Time Finder uses Nunito, as the handoff text says (maintainer decision, 2026-12-08). It is self-hosted (`@fontsource-variable/nunito` or a static `@fontsource/nunito` build, weights 600–900, latin subset); no font CDN (CSP `font-src 'self'`).
2. Screenshot comparisons against the prototype judge layout, size, weight, colour and spacing, not letterforms or exact text widths, which come from SF Pro there.

## Consequences

- Text in the app is rounder and slightly narrower than in the screenshots; line wraps can differ by a word at boundary widths.
- No visual work should try to imitate SF Pro metrics.
