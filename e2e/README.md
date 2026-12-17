# e2e — Playwright browser tests

Browser tests for the shipped product flow, plus axe accessibility checks and
API-shape checks. They run locally against a `vite preview` of `apps/web` and
against the live deployment.

## Layout

- `playwright.config.ts` — two projects (`desktop` 1440×1000, `phone` 390×844
  with mobile/touch), deterministic browser context (`timezoneId:
America/New_York`, `locale: en-US`), webServer, live-mode switch. Every spec
  runs on both projects; a spec that only makes sense at one width guards
  itself with `test.skip(testInfo.project.name !== …)` (see `phone.spec`,
  `desktop.spec`, `compare.spec`, `picker.spec`, `tablet.spec`) or sets its own
  viewport (`tablet.spec` at 820×900).
- `tests/helpers.ts` — not a spec: the share links the suite pins (worked
  example, least-bad, one zone, viewer-not-in-meeting), `skipIntro` /
  `pinClock`, locators for the time bar, its bubble, the status line, the date
  chip, the picker and the Compare page, `openWorkedExample`, `addZoneFromSearch`,
  `expectNoPageScroll`, geometry for the map and the sun, and the sun drag.

### Specs

Every entry says which projects it runs on.

- `tests/onescreen.spec.ts` — the one screen (ADR-0022 items 1–5, ADR-0024
  item 1): the worked example renders the bar, the timed pills and no console
  errors; nothing of the removed parts (answer line, night shading, rim hours,
  sky ring, Now chip, hover tooltip, Quick add) is left; the document never
  scrolls and the map keeps the room between the header and the status line;
  no visible text on the screen, the Compare surface or the calendar menu
  contains an upper-case AM or PM; the date chip sits top-left; a shared link
  keeps its URL, shows no notice banner, and the picker/panel reports three
  zones. Both projects.
- `tests/timebar.spec.ts` — the time bar (item 2, README "The time bar"): 25
  beads, the 362×110 drawing, a rated bubble, a solid Best and a dotted OK
  bracket, the grey "now" word on today's date only (fading under the ball), the
  10-minute snap onto now and the 15-minute snap elsewhere, the symmetric
  "now" pointer centred on now (ADR-0024 item 7), the one-zone bar
  (146-unit, time-only bubble; a second zone changes content, not layout), the
  "Least bad" brackets, and the keyboard (15 min, Shift an hour, Home/End). Both
  projects.
- `tests/map.spec.ts` — the map (item 3, README "The map", "The sun", "Touch and
  mouse on the map"): the sun outside the rim drags the time and never jumps —
  a fast scrub of the time bar keeps every frame inside the follower's limit
  (ADR-0024 item 6), and under reduced motion it is at its place at once; the
  removed layers are not drawn, taps stay calm (no name on a quick tap, the
  name after a 250 ms hold) and the hint goes for good after the first tap.
  Both projects.
- `tests/map-labels.spec.ts` — added-zone labels (item 10): code labels are gone
  from the disc, each added zone gets one pill with its code and local time, the
  pill width follows the code and not the digits, and labels dodge each other
  across five rings. Both projects.
- `tests/map-south.spec.ts` — the South Pole view after item 31: no Map centre
  control in Settings, so only the stored `pole: 'south'` reaches it; the app
  reads it, keeps it after a reload, and ignores stale keys (`rimHours`,
  `night`, …) instead of honouring them. Both projects, with the picker-list and
  badge-count cases on phone.
- `tests/picker.spec.ts` — the zone picker (item 4, README "Zone picker
  (phone)"): the header row and list, trash buttons, Clear all only with zones,
  the Undo toast, grouped results, no Quick add row anywhere, the FAB badge
  style, Done/×/Escape closing, and that re-adding an existing zone only toasts.
  Phone project only.
- `tests/compare.spec.ts` — Compare time zones (item 5, README "Compare time
  zones"): the grab bar that closes past 90 px, hour pills on one gradient per
  zone, one outlined pill per row, the Everyone row with dotted least-bad pills,
  and rows that never shrink. Phone project only (the desk copy of the same
  drawing is in `desktop.spec`).
- `tests/phone.spec.ts` — the phone layout (README "Phone layout"): the 56 px
  header, the map area with the date chip and the search FAB, the status line,
  the dock with the bar and two buttons, and the fewer-than-two-zones rules
  (Compare disabled, "Add time zone" as the primary button). Phone project only.
- `tests/desktop.spec.ts` — the desktop layout (README "Desktop layout", item 1):
  two columns, the left one map + status + bar, the right one the side panel
  with search, zone chips, the Compare bars, Good times to meet and a sticky Add to
  calendar. Desktop project only.
- `tests/tablet.spec.ts` — the tablet column (README "Tablet 700–979 px"): the
  phone layout centred in a 430 px column on the page colour with no frame, and
  the picker and Compare inside that same column. Sets 820×900 inside each test
  and skips the desktop project.
- `tests/intro.spec.ts` — the first-visit intro (item 8, README "First-visit
  intro", ADR-0024 item 4): the promise headline leads, then the name (22 px),
  then the sub line and the four steps; the dialog is named "timezone pie"; it
  fits 390×844 and 375×667 without scrolling; closed by Get started or
  Escape, never shown again on that device, reopened from Settings › About.
  Both projects.
- `tests/settings.spec.ts` — Settings (item 7, README "Settings"): the popover
  holds Theme (one segmented control) and "About timezone pie" and nothing else; an outside tap closes it
  and does nothing else. Both projects.
- `tests/theme.spec.ts` — the theme (item 7): System (default, follows
  `prefers-color-scheme`), Light and Dark set `html[data-theme]`, the choice
  persists across a reload, the tokens follow the theme and the sky tint does
  not. Both projects.
- `tests/share.spec.ts` — share links (ADR-0011, README "Share", ADR-0024
  item 2): the header Share button is icon-only and appears with one zone or
  more, a tap copies and toasts, the popover fallback copies what it shows, the
  address carries `at` as the first zone's wall time, parameters are accepted
  after a hash, unknown zone ids are dropped, a DST-gap wall time resolves to
  the first valid instant, the "Opened from a shared link" notice is gone (the
  link still opens the same zones and time and the address is untouched),
  `/app?zones=…` answers 200 with no redirect and keeps its query (ADR-0023
  stage 1), and the page title is "timezone pie". Both projects.
- `tests/calendar.spec.ts` — Add to calendar (items 6, 27–29, 32, README "Add to
  calendar", ADR-0024 item 3): the five-row split-button menu, the tail centred
  under the button, the event titled "Meeting", the event text is only the date
  line and the zone lines — no "Planned with" footer and no "minutes", in
  Google, both Outlooks, the .ics and Copy — while the start and end times still
  carry the length, Outlook `<br>` between the lines, the links opening in a new
  tab with nothing written anywhere, "Copy as text", ArrowDown/Escape keyboard,
  an outside tap closing the menu, and "Add time zone" in that button's place
  below two zones. Phone cases drive the same menu from the Compare page. Both
  projects; six cases are `test.fixme`d against known app bugs and name the
  file to fix.
- `tests/viewer-day.spec.ts` — the day belongs to the viewer (ADR-0019 item 2,
  kept by ADR-0022): bar, bubble, Compare axis, Good-times-to-meet titles and the
  calendar description all speak the viewer's clock even when the viewer's zone
  is not in the meeting, a shared link lands on the same instant everywhere, and
  the Good-times-to-meet rows exclude the viewer's own zone (item 34). Both projects.
- `tests/a11y.spec.ts` — axe (wcag2a, wcag2aa, wcag21aa) with a one-entry
  known-violation ratchet that fails when a second gap shows up (the shared-link
  banner's "region" gap ended with ADR-0024 item 2), axe on the zone picker, the
  roles and names the design promises, every map slice a keyboard button naming
  the zone and its local time, Escape returning focus, Tab reaching everything
  with nothing trapped, reduced motion changing timing not layout, and 200 %
  text still not scrolling. Two keyboard cases (the sun's value, Enter on a
  focused slice) are `test.fixme`d app bugs. Both projects.
- `tests/api.spec.ts` — the served API: `GET /healthz` JSON with tzdb `2026f`,
  `GET /mcp` served by the worker (not HTML), and an unknown path falling back
  to the SPA HTML. Project-independent (uses the `request` fixture).

## Round 22 (ADR-0023)

- `tests/pwa-window.spec.ts` — the installed app's header: clear of the status
  bar in standalone, draggable with clickable buttons under Window Controls
  Overlay. Chromium cannot emulate `display-mode`, so the spec switches those
  media conditions on in the served CSS.
- `tests/pwa.spec.ts` — the installable app: `/manifest.webmanifest` is served
  as `application/manifest+json`, parses, and has no `shortcuts`; the service
  worker registers only on localhost (and once the domain exists, on
  timezonepie.com), while a workers.dev host answers `/manifest.webmanifest`
  and `/sw.js` with 404; the Settings install row appears with a faked
  `beforeinstallprompt` and opens the iPhone steps for an iPhone user agent;
  offline, the three website calendar rows read "Needs to be online" and do
  nothing; the update notice is one line of the status line, not a toast.
  Both projects.
- `tests/domain.spec.ts` — the domain move (ADR-0023 stage two,
  docs/DEPLOYMENT.md "Moving to timezonepie.com"): the legacy workers.dev
  host and the `www.` alias answer 301 to `https://timezonepie.com` with
  path and query kept, `/healthz` and an MCP `initialize` POST answer 200
  on every host without a redirect, the manifest, `/sw.js` and `og-image.png`
  serve on the canonical host, plain `http://` upgrades to `https`, and the
  service worker becomes active on the real domain. Runs only when
  `E2E_BASE_URL=https://timezonepie.com`; every other run skips the file.

Round-22 rules the whole suite follows (design/handoff/README.md, ADR-0023),
as amended by ADR-0024:

- The name is **timezone pie**, lower case, everywhere a person sees it: header
  (32 px logo), intro, page title, manifest, calendar text. Never "Time Finder".
- am and pm are **lower case** everywhere (ADR-0024 item 1, replacing round
  22's "AM/PM"), and always spelled out, never "a"/"p": map pills read
  "EST 10:00 am"; the time bar and the Compare hour labels read "12 am",
  "6 am", "noon", "6 pm", "12 am"; the Compare hour row repeats under the
  Everyone row with 2+ zones (`data-testid="compare-bottom-axis"`). `onescreen.spec`
  checks that no visible text on the screen, the Compare surface or the calendar
  menu contains an upper-case AM or PM.
- "When it works" is now **"Good times to meet"**; "Least bad times" stays.
- The calendar text is only the date line and the zone lines (ADR-0024 item 3):
  no "Planned with timezone pie" footer and no "minutes" in Google, both
  Outlooks, the .ics or Copy; the event's start and end still carry the length.
- The "Opened from a shared link" notice is gone (ADR-0024 item 2); the share
  link still opens the same zones, date, length and time, and the address is
  never rewritten.
- Stage 2 of the domain move (ADR-0023): `CANONICAL_HOST` is set, so the
  workers.dev host and the `www.` alias answer 301 to timezonepie.com
  (except `/mcp`, `/mcp/*` and `/healthz`); `/app?zones=…` on the canonical
  host — and on localhost in local runs — still answers 200 with no
  redirect and keeps the query in the address bar (see `domain.spec`).

## Round 24 (ADR-0024)

- am/pm lower case everywhere, checked on the main screen, the Compare surface
  and the calendar menu (`onescreen.spec`).
- The intro leads with the promise headline, then the 22 px name, then the sub
  line; the dialog stays named "timezone pie"; it fits 390×844 and 375×667
  without scrolling (`intro.spec`).
- The "now" pointer is a symmetric triangle centred on now (`timebar.spec`).
- The sun never jumps: a fast scrub keeps every sampled frame inside the
  rAF follower's limit (a quarter of the distance still to go, scaled by the
  frame's time difference, plus 2°), and reduced motion puts it at its place
  at once (`map.spec`).
- The shared-link banner is gone and the calendar text lost its footer and
  length (`share.spec`, `calendar.spec`, `viewer-day.spec`).

## Determinism

- Each test pins the clock before navigation:
  `page.clock.setFixedTime(new Date('2026-12-07T15:00:00Z'))`
  (10:00 AM EST, Mon 7 Dec 2026), via `pinClock()` in `tests/helpers.ts`.
  `pinClock` also stubs `HEAD /healthz` with that instant's `Date` header,
  because the app syncs its clock from it (ADR-0013) and a live server time
  would look like a huge skew against the pinned browser clock.
- The browser context uses `timezoneId: 'America/New_York'` so the device zone
  is EST, matching the SCHEDULER_SPEC worked example, and `locale: 'en-US'`.
- Fresh storage state per test (Playwright default), with `tf-intro-seen` set by
  `skipIntro()` unless the spec is about the intro.
- Worked-example truth (docs/SCHEDULER_SPEC): Best 10:00 AM EST (15:00Z),
  OK 8:30 PM EST; the `.ics` for the 30-minute meeting is
  `DTSTART:20261207T150000Z` / `DTEND:20261207T153000Z`. Tests assert these
  exact values — if the app disagrees, the test is right.
- Zones are added through the real search box and picked by option name, never
  by ranking position: "pst" can also match Philippine Standard Time, so the PST
  test picks the option named "Pacific". At phone width the search box lives in
  the picker overlay, so open it with the search FAB first
  (`addWorkedZones(page, desktop)` does exactly that).

## Running

```sh
# local: builds apps/web and serves it with `vite preview` on :4173
pnpm e2e

# one spec, both projects
pnpm exec playwright test -c e2e/playwright.config.ts e2e/tests/timebar.spec.ts

# live: runs the same suite against the deployed site (no local server)
pnpm e2e:live
# equivalent to: E2E_BASE_URL=https://timezonepie.com playwright test -c e2e/playwright.config.ts
```

Browsers: `pnpm exec playwright install chromium` (CI: `--with-deps`).

Notes:

- Local preview is served by the Cloudflare Vite plugin (workerd boots), so
  `/healthz` and `/mcp` behave the same as in production. `--bypass-lock` is
  passed to `vite preview` so a second worker iterating on `apps/web` doesn't
  block the e2e webServer.
- Selectors target user-visible roles, text and `data-testid`s (see the product
  flow in `design/handoff/README.md`); CSS classes are used only for the SVG
  drawings (the time bar, the map) that have no test ids inside them.
- Artifacts on failure: `e2e/playwright-report/` (CI) and
  `e2e/test-results/` (traces/screenshots, both git-ignored).
