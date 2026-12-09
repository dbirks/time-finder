# e2e — Playwright browser tests

Browser tests for the shipped product flow, plus axe accessibility checks and
API-shape checks. They run locally against a `vite preview` of `apps/web` and
against the live deployment.

## Layout

- `playwright.config.ts` — projects (`desktop` 1440×1000, `phone` 390×844 with
  mobile/touch), deterministic browser context (`timezoneId: America/New_York`,
  `locale: en-US`), webServer, live-mode switch.
- `tests/landing.spec.ts` — landing page: heading, search combobox, device
  chip ("Eastern · your device"), disabled "Find a time", map group of
  slice buttons, and one-click toggle: clicking a slice adds it, clicking an
  added slice removes it (ADR-0013, no tap card).
- `tests/flow.spec.ts` — the worked example (Mon 7 Dec 2026, EST reference,
  IST + PST): add zones through the search combobox, line up, headline, best
  times, start slider, length changes, bigger-map swap.
- `tests/share.spec.ts` — share links (ADR-0011): the header Share button and
  popover, the `?zones=…&date=…&len=…&at=…` link format, opening a link
  restores zones/date/length/at and shows the "opened from a shared link"
  banner.
- `tests/output.spec.ts` — "Copy summary" clipboard content and the downloaded
  `.ics` (exact UTC DTSTART/DTEND).
- `tests/calendar.spec.ts` — round-10 "Add to calendar" menu button on the
  results screen: click and keyboard navigation (ArrowDown/Escape), Google
  Calendar compose link href, `.ics` download, and "Copy as text" clipboard.
- `tests/theme.spec.ts` — theme toggle and settings night-shading control.
- `tests/phone.spec.ts` — phone project only (ADR-0009): fixed header and
  action bar, one-row controls, no bigger-map/bigger-timeline buttons, the
  full-screen map sheet (dialog, Escape, width, 2× zoom, badges inside the
  viewport, one tap toggles add/remove with a status line, ADR-0013) and
  day-bar dragging that does not scroll the page.
- `tests/phone-scroll.spec.ts` — phone project only (ADR-0013 item 5):
  non-scrolling landing at 390×844 and 375×667, inner middle-region scroll on
  tight screens, and fixed header/bottom bar flush with the viewport on results.
- `tests/a11y.spec.ts` — axe (wcag2a, wcag2aa, wcag21aa) on landing and
  lined-up views (zones added via the map slice buttons), dark and light:
  zero violations.
- `tests/api.spec.ts` — `/healthz` JSON (tzdb), `/mcp` is not HTML, unknown
  paths fall back to the SPA HTML.

## Determinism

- Each test pins the clock before navigation:
  `page.clock.setFixedTime(new Date('2026-12-07T15:00:00Z'))`
  (10:00 AM EST, Mon 7 Dec 2026).
- The browser context uses `timezoneId: 'America/New_York'` so the device
  zone is EST, matching the SCHEDULER_SPEC worked example, and `locale:
'en-US'`.
- Fresh storage state per test (Playwright default).
- Worked-example truth (docs/SCHEDULER_SPEC): Best 10:00 AM EST (15:00Z),
  OK 8:30 PM EST; the `.ics` for the 30-minute meeting is
  `DTSTART:20261207T150000Z` / `DTEND:20261207T153000Z`. Tests assert these
  exact values — if the app disagrees, the test is right.
- Zones are added through the real search combobox and picked by option
  name, never by ranking position: "pst" can also match Philippine
  Standard Time, so the PST test picks the option named "Pacific".

## Running

```sh
# local: builds apps/web and serves it with `vite preview` on :4173
pnpm e2e

# live: runs the same suite against the deployed site (no local server)
pnpm e2e:live
# equivalent to: E2E_BASE_URL=https://time-finder.pig.workers.dev playwright test -c e2e/playwright.config.ts
```

Browsers: `pnpm exec playwright install chromium` (CI: `--with-deps`).

Notes:

- Local preview is served by the Cloudflare Vite plugin (workerd boots), so
  `/healthz` and `/mcp` behave the same as in production. `--bypass-lock` is
  passed to `vite preview` so a second worker iterating on `apps/web` doesn't
  block the e2e webServer.
- Selectors target user-visible roles and text (see the product flow in
  `design/handoff/README.md`), not CSS classes.
- Artifacts on failure: `e2e/playwright-report/` (CI) and
  `e2e/test-results/` (traces/screenshots, both git-ignored).
