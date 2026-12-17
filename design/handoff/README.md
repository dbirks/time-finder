# timezone pie: final design handoff

Last updated: 2026-12-17 (round 22, final). Owner: David. Repo: `dbirks/time-finder`. Live: https://timezonepie.com once the domain is set up (today `time-finder.pig.workers.dev`).

> **New since ADR-0022 (rounds 21–22, all decided):** the app is now **timezone pie** at **timezonepie.com**, with logo A (the served slice), installable as an app (PWA), plus a handful of screen changes. Your work list is [What changed since ADR-0022](#what-changed-since-adr-0022-rounds-2122); the app details are in [Name, logo and the installable app](#name-logo-and-the-installable-app). Everything else in this file is the full spec, updated to match.

**Status: the design is final.** David signed off on the phone design in round 19 ("I think we've got it set"), the desktop in round 20 ("this looks solid") and the name, logo and app in round 22 ("excellent work… I think we're good to go. Make the final last round of stuff").

This file is the complete spec, written for the coding agent. It describes one design, the final one. It does not describe a history of rounds; that is in [`HISTORY.md`](HISTORY.md), and you should only need it to answer "why".

The working prototype is the reference for anything this file does not pin down. Where this file and the prototype disagree, tell David; until he answers, follow this file. `docs/SCHEDULER_SPEC.md` still rules the scheduling semantics (see Scoring).

## Start here

1. Open the prototype and use it for five minutes, on a phone-sized window and on a wide one:
   - Live: https://claude.ai/artifact/Dr6d2kPnsyiYi1uwiuw8wQ
   - In the repo: `design/handoff/prototype/index.html`. It is one self-contained file; open it straight in a browser, no server needed.
   - Hashes: `#demo` loads the worked example (Mon 7 Dec 2026, EST/PST/IST, viewer pretended to be in New York, no intro). `#intro` forces the first-visit card.
   - Below 980 px wide you get the phone layout; at 980 px and up, the desktop layout. Resize the window to switch.
2. Look at the screenshots in `prototype/screenshots/final/` (list below).
3. Read **What to change in the app**, which is the delta from what `apps/web` has today (ADR-0018 to ADR-0021, about round 16). It is your work list.
4. Use the rest of this file as the reference while you build. Every size, colour, string and timing is here.
5. Write one ADR for the whole change (suggested: `docs/adr/0022-final-design.md`). It supersedes the UI parts of ADR-0018, ADR-0019 item 1 (centred desktop column), ADR-0014's and ADR-0020's Settings entries, and ADR-0017 item 2 (rim hours). The engine, the MCP tools and the share-link format do not change.
6. **Rounds 21–22** (after ADR-0022): build [What changed since ADR-0022](#what-changed-since-adr-0022-rounds-2122) and [Name, logo and the installable app](#name-logo-and-the-installable-app). The app files are in `app/`. Write one ADR for both (suggested ADR-0023).

### Final screenshots (`prototype/screenshots/final/`)

| File | What it shows |
|---|---|
| `00-phone-first-open.png` | Phone, first open after the intro: the device zone (EST) added, time bar at now, "Add time zone" button, Compare greyed out. |
| `01-phone-intro.png` | The first-visit intro card over frosted glass. |
| `02-phone-dark.png` | Phone, EST/PST/IST at 10:00 AM EST: bubble "10:00 AM EST · Best", Best and OK brackets, map labels, sun outside the rim. |
| `03-phone-search.png` | The full-screen zone picker with three zones and trash buttons. |
| `04-phone-search-typing.png` | The picker while typing "tok": grouped results. |
| `05-phone-calendar.png` | The Add to calendar menu with its arrow pointing at the button. |
| `06-phone-compare.png` | Compare time zones: hour labels above and below, one row of hour pills per zone, the Everyone row (hatched OK hour), Good times to meet. |
| `07-phone-light.png` | Phone, light theme. |
| `08-desktop-dark.png`, `09-desktop-light.png` | Desktop, 1440 × 900: map and time bar on the left, the side panel on the right. |
| `10-desktop-search.png` | Desktop search with the results dropdown. |
| `11-desktop-calendar.png` | Desktop Add to calendar menu with its arrow. |
| `12-desktop-intro.png` | Desktop intro card. |
| `13-phone-install-row.png` | Settings with the Install app row (Chromium, before install). |
| `14-phone-iphone-steps.png` | The iPhone and iPad Add to Home Screen steps. |
| `15-phone-update-ready.png` | "A new version is ready · Reload" in the status line. |
| `16-phone-offline-calendar.png` | Offline: the web calendar rows read "Needs to be online". |
| `17-desktop-app-window.png` | Installed on a computer, header as the title bar (window buttons faked). |
| `18-phone-twelve-zones.png` | Twelve zones: every label clear of the others, with leaders where pushed off their slice. |

## Links

- **Final prototype (round 22):** https://claude.ai/artifact/Dr6d2kPnsyiYi1uwiuw8wQ (repo: `prototype/index.html`; source with the map path left out: `prototype/src.html`). App states: add `#demo+pwa-android` (install row), `+pwa-ios` (iPhone steps), `+pwa-update`, `+pwa-offline`, `+pwa-window` (desktop title bar) or `+pwa-standalone`.
- Round 21 prototype (history): https://claude.ai/artifact/HZZhSqVCn6xUdQszdEtUqT (`explorations/round21.html`); round 22 snapshot: `explorations/round22.html`.
- **Design canvas, every round:** https://claude.ai/artifact/6CMazr6Q16mocKHcKSHQbH. Pages `round11` … `round22`; `round20` is the desktop; `round21` has the five logo directions and the app (PWA) board; `round22` shows the final touches.
- Earlier prototypes, kept for history only: round 20 https://claude.ai/artifact/F7kAfBxJL3Fy3NVgb4iTgP · round 19 https://claude.ai/artifact/NzK3QXZg6j1Ttz3r4eq4N6 · round 18 https://claude.ai/artifact/A5TZA6V3EqLvHYhuVGY2zw · round 17 https://claude.ai/artifact/S4d7PvjKNiE6uiHpz2cLPD · round 16 https://claude.ai/artifact/AvmmcCzmG2VyqaFqyHMWrz · round 15 https://claude.ai/artifact/2Bg8Ew1tB7MzAgScQDWMtJ · round 14 https://claude.ai/artifact/6kSt1gK6ugB5XHNipnB2aJ · rounds 10–11 https://claude.ai/artifact/WdPrLDkA3SScDkQmkFPNvS

## Files in this folder

| Path | What it is |
|---|---|
| `README.md` | This spec. Kept in sync with the claude.ai "dev" project doc `claude/time-finder-design-handoff.md`. |
| `HISTORY.md` | The handoff as it stood through round 20: every round's changes, the decisions log (R1–R22) and the old open questions. History only. |
| `prototype/index.html` | **The final prototype (round 22).** One self-contained page. Before the final round this path held the rounds 10–11 prototype, which is now `explorations/round10-11.html`. Older ADRs (0007, 0008, 0018) and `packages/geo/data/common-codes.json` cite the old path; its zone table is unchanged in the final file. |
| `prototype/src.html` | The same page with `__LAND__` in place of the land path. Edit this, then run `python3 prototype/build_prototype.py`. |
| `prototype/screenshots/final/` | The final screenshots (table above). Other folders under `screenshots/` are earlier rounds. |
| `tokens.css`, `tokens.json` | Final colour, sky, size and motion tokens (dark default, light via `[data-theme="light"]`). Updated to the final values: palette B, `--tf-pop`, badge colour. |
| `icons/*.svg` | 24 px stroke icons (`currentColor`), plus `logo-wheel.svg`. The prototype's own icon paths are in the `ic` object in `prototype/src.html` and are the final set. |
| `map/land-polar.json` | Baked land path and projection parameters for the polar map. |
| `map/build-polar-land.cjs`, `map/package.json` | Regenerates `land-polar.json` (`npm install && node build-polar-land.cjs`). |
| `explorations/` | Every earlier prototype: `round10-11.html` (was `prototype/index.html`), `day-slider`, `bar-and-ball`, `sky-beads`, `one-screen` (round 15), `round16` … `round20`. ADR-0021 cites `round16.html`; it is unchanged. |
| `app/` | **App files** (final): `manifest.webmanifest`, the icon set for logo A with the pie centred (SVG masters and PNGs), install-dialog screenshots, the link-preview image `og-image.png`, and `sw.reference.js` (a reference service worker, not wired in). `app/generator/` rebuilds every icon from `logos.py` (all five directions). |
| `explorations/round21.html`, `round22.html` | Rounds 21 and 22 snapshots. Screenshots in `prototype/screenshots/round21/` and `round22/`. |
| `canvas-generators/` | Scripts that drew the design-canvas boards. Reference only. |

Everything under `design/handoff/` is reference material. It is ignored by Prettier and ESLint and is not in the pnpm workspace. Data credit: Natural Earth (public domain) via `world-atlas` (ISC).

## The product in one paragraph

**timezone pie** helps a team find a good time to meet across time zones. It is **one screen**. A top-down map of the world, seen from above the North Pole, shows the time zones as pie slices, each tinted like the sky at that place right now (or at the chosen time). You add everyone's time zones by tapping slices or by searching. A **time bar** of 25 sky-coloured beads at the bottom picks the meeting time. As you slide it, the map's colours and a small sun move round, and brackets under the bar show where the **Best** and **OK** times are. **Compare time zones** shows each zone's day as a row of hour pills. **Add to calendar** creates the event. The meeting length is fixed at 30 minutes. Times are shown in the viewer's own time zone.

## What changed since ADR-0022 (rounds 21–22)

`apps/web` matches the final design as of round 20 (ADR-0022). This is everything rounds 21 and 22 add or change. Write one ADR for it (suggested ADR-0023). Each item links to its section.

**Name, logo and app**
1. **Domain move to timezonepie.com** first, then everything else. → [Do the domain move first](#do-the-domain-move-first)
2. **Rename to "timezone pie"**, lower case, with the wordmark in the header and intro. → [The logo and wordmark](#the-logo-and-wordmark)
3. **Logo A** (served slice, pie centred) everywhere: header, intro, favicon, app icons, link-preview image. → [Files to add](#files-to-add-designhandoffapp--appswebpublic)
4. **Installable app:** manifest, icons, service worker, install row in Settings, iPhone steps, installed-app safe areas and title bar, update notice, offline rows. No shortcuts. → [Name, logo and the installable app](#name-logo-and-the-installable-app)

**Screen changes (round 22)**
5. **Times say AM and PM.** Map labels read "EST 10:00 AM" (not "10:00a"); the time bar and Compare hour labels read "12 AM", "6 AM", "noon", "6 PM", "12 AM"; the bold hour under the ball reads "10 AM". → [Time bar](#the-time-bar), [Added-zone labels](#added-zone-labels)
6. **Map labels never overlap.** They settle side by side with a 5-unit gap, as close to their own slice as they can, with a leader line when pushed off it, and slide to their new spot when zones come and go (new ones grow in, removed ones shrink away). → [Added-zone labels](#added-zone-labels)
7. **"When it works" is renamed "Good times to meet"** (David: "When it works" sounds like AI speak). "Least bad times" stays. → [Good times to meet](#good-times-to-meet-and-least-bad-times)
8. **Compare time zones:** the hour labels repeat **under** the Everyone row once there are 2 or more zones. → [The bars drawing](#the-bars-drawing)
9. **OK hours on the Everyone row get diagonal lines** inside the outlined pill, so OK reads as "partly". → [The bars drawing](#the-bars-drawing)
10. **Add to calendar opens over frosted glass**, like search. → [Add to calendar](#add-to-calendar)
11. **Update notice in the status line**, not a toast. → [Update notice](#update-notice)
12. **Offline calendar rows read "Needs to be online"**. → [Offline](#offline)

## Name, logo and the installable app

**Decided (David, rounds 21–22):**

| Item | Decision |
|---|---|
| Domain | **timezonepie.com** |
| Name | **timezone pie**, written in lower case everywhere it appears: header, intro, page title, manifest, calendar text. In the wordmark, "pie" is sunset orange. |
| Logo | **A, "served slice"**, with the pie's circle centred. The icon files in `app/` are final. |
| Installable app (PWA) | As below. No home-screen shortcuts. |

### Do the domain move first

An installed web app belongs to the address it was installed from. If people install from `time-finder.pig.workers.dev`, those installs do not move to `timezonepie.com`. So ship the manifest and service worker **only on timezonepie.com**, in this order:

1. **Domain on Cloudflare.**
   - David adds `timezonepie.com` to his Cloudflare account and points the registrar's nameservers at Cloudflare. This is David's step.
   - Then `apps/web/wrangler.jsonc` gets custom-domain routes:

     ```jsonc
     "routes": [
       { "pattern": "timezonepie.com", "custom_domain": true },
       { "pattern": "www.timezonepie.com", "custom_domain": true }
     ]
     ```

   - Custom domains work on the free plan. Keep `workers_dev` on, so the old address still answers and can redirect.
2. **One canonical host.**
   - In `apps/server/src/worker.ts`, before anything else, answer every request whose host is `www.timezonepie.com` or `time-finder.pig.workers.dev` with a **301 to `https://timezonepie.com` + the same path + the same query** (and hash, if any).
   - **Exception:** `/mcp`, `/mcp/*` and `/healthz` are served on every host, because MCP clients may not follow a redirect on POST. The docs name the new MCP URL as the one to use.
   - The redirect has to run in the Worker, so add `"/*"` to `assets.run_worker_first` for those hosts, or check the host first in the Worker for every request.
3. **Share links keep their format** (ADR-0011): `https://timezonepie.com/app?zones=…&date=…&len=30&at=…`.
   - The origin comes from the deployment, so nothing changes in `shareLink.ts` except the doc comment.
   - Old links redirect with their query intact.
4. **Rename** "Time Finder" → "timezone pie" (lower case) in everything a person sees:
   - `apps/web/index.html` (title, description);
   - `Header.tsx` and `Intro.tsx` (the wordmark, see below), `SettingsPopover.tsx` ("About timezone pie");
   - `calendarLinks.ts` / `export.ts` ("Planned with timezone pie");
   - `packages/core/src/export/ics.ts` (`PRODID:-//timezone pie//EN`; UID domain `timezonepie.com`);
   - `packages/ui/src/icons` (the logo);
   - MCP tool descriptions that say "Time Finder endpoint".

   Keep the repo, package names and the MCP server id as they are; they are not user-facing. Write an ADR (suggested ADR-0023) for the domain, the name and the PWA.

### The logo and wordmark

- **Logo A, "served slice":**
  - The day as a pie of 12 two-hour slices, each with its own little sky gradient (palette B, noon at the top, afternoon clockwise).
  - Thin gutters in the page colour.
  - The 4–6 PM sunset slice is pulled out by 26 units with a white 11-unit outline, like a zone added on the map.
- **The pie's circle is centred** in every square: header, intro, icons and splash. The served slice pokes out to the right; the composition is not re-centred around it (David: "make sure that the circle is centered and not the circle plus the pie slice").
- **In the app:**
  - The header logo (32 px), the intro logo (92 px), favicon and app icons.
  - In the header and intro, the gutters take the page colour (`.gut{stroke:var(--bg)}`, `.gutf{fill:var(--bg)}`), so the logo works on both themes.
  - The prototype's `LOGO_PIE` string is the exact drawing; show it with viewBox `44 44 424 424` (pie centre 256,256).
  - `app/icon.svg` is the master for every icon.
- **Wordmark:** "timezone pie", lower case, Nunito 900, letter-spacing −0.02em.
  - "pie" is `#F4A462` in dark and `#C2581A` in light (the sunset slice's colour; the darker one keeps contrast on the light page).
  - It is used in the header (18 px), the intro title (30 px) and the link-preview image.
  - In running text (Settings, the iPhone sheet, calendar text) the name is plain lower-case text in the surrounding colour: "About timezone pie".

### Files to add (`design/handoff/app/` → `apps/web/public/`)

| File | Goes to | Notes |
|---|---|---|
| `manifest.webmanifest` | `/manifest.webmanifest` | Final content below. Serve as `application/manifest+json`. |
| `favicon.svg` | `/favicon.svg` (replaces today's) | Logo A on a small rounded navy tile. |
| `favicon-32.png` | `/favicon-32.png` | For browsers without SVG favicons. |
| `apple-touch-icon.png` (180 × 180) | `/apple-touch-icon.png` | Opaque, square, no rounded corners (iOS rounds them). |
| `icon.svg`, `icon-192.png`, `icon-512.png` | `/icons/` | `purpose: any`: the rounded navy tile with the logo. |
| `icon-maskable-192.png`, `icon-maskable-512.png` | `/icons/` | `purpose: maskable`: full-bleed navy, logo inside the central 80% circle (Android crops it to any shape). |
| `icon-monochrome-512.png` | `/icons/` | `purpose: monochrome`: white silhouette on transparent, with the gutters cut out (Android themed icons). |
| `screenshot-narrow.png` (780 × 1688), `screenshot-wide.png` (1440 × 900) | `/icons/` | Used by Chrome's richer install dialog. Retake from the real app once it is renamed. |
| `og-image.png` (1200 × 630) | `/og-image.png` | Link preview when a share link is pasted into Slack, Teams, iMessage and so on. |
| `sw.reference.js` | becomes `/sw.js` | Reference only. Adapt it as described under Service worker. |

### index.html head

Add to `apps/web/index.html`:

```html
<title>timezone pie</title>
<meta name="description" content="Find a good time to meet with your team. A top-down view of the world, with the time zones spread out like slices of a pie." />
<link rel="manifest" href="/manifest.webmanifest" />
<link rel="icon" type="image/svg+xml" href="/favicon.svg" />
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png" />
<link rel="apple-touch-icon" href="/apple-touch-icon.png" />
<meta name="apple-mobile-web-app-title" content="timezone pie" />
<meta name="theme-color" content="#0d1530" media="(prefers-color-scheme: dark)" />
<meta name="theme-color" content="#e8f1fb" media="(prefers-color-scheme: light)" />
<meta property="og:title" content="timezone pie" />
<meta property="og:description" content="Find a good time to meet with your team." />
<meta property="og:image" content="https://timezonepie.com/og-image.png" />
<meta property="og:url" content="https://timezonepie.com/" />
<meta name="twitter:card" content="summary_large_image" />
```

Keep `viewport-fit=cover` (already there). `apple-mobile-web-app-capable` is not needed: iOS 26 opens every Home Screen site as a web app by default and reads the manifest.

**Boot splash:** paint the opening screen before the code loads, so no platform flashes white.

- Inline in `index.html`: `html{background:#0D1530}`, and `@media (prefers-color-scheme: light){html{background:#E8F1FB}}` unless a stored theme says otherwise.
- `#root` holds the logo SVG (120 px, centred, gutters in the page colour). React replaces it on mount.
- This is the iPhone and desktop splash. Android draws its own from the manifest (icon on `background_color`).
- The CSP already allows inline styles.

### manifest.webmanifest

The file is `app/manifest.webmanifest`. Field by field:

- `id: "/"`, `start_url: "/"`, `scope: "/"`. The id is permanent: never change it after launch.
- `name` and `short_name`: "timezone pie". At 12 characters it fits under icons on iOS and Android.
- `display: "standalone"` and `display_override: ["window-controls-overlay", "standalone"]`. On desktop, Chrome and Edge let the header become the title bar (see Installed app).
- `background_color` and `theme_color`: `#0D1530`. The manifest takes one value. The page's `theme-color` meta tags still follow the theme while the app runs.
- `launch_handler: { client_mode: ["navigate-existing", "auto"] }`. Opening a share link while the app is open reuses the window, which navigates to the link and applies it.
- **No `shortcuts`** (David, round 22: they don't fit the app).
- `screenshots`: one narrow and one wide. `categories`: productivity, business, utilities.
- No `share_target`, `protocol_handlers`, `file_handlers`, push or badging. They have no job yet.

### Service worker

Hand-written. No Workbox and no new runtime dependency (AGENTS.md: minimal dependencies). Start from `app/sw.reference.js`.

- **Build step:** a small Vite plugin, or a post-build script, writes `/sw.js`. It replaces `__BUILD_HASH__` with the build id and fills `PRECACHE` from Vite's manifest:
  - `index.html`;
  - the entry JS and CSS and the vendor chunks;
  - the four Nunito **woff2** files (never the `.woff` fallbacks);
  - the manifest, `favicon.svg` and `icon-192.png`.

  That is about 1.3 MB raw, or about 330 KB over the wire. Leave out `cities-more-*.js` (1.35 MB) and the `#demo` chunks.
- **Strategies:**
  - Navigations: network-first with a 3 s timeout, then the cached shell. Any path works, including `/app?zones=…`.
  - `/assets/*` and `/icons/*`: cache-first.
  - The city catalogue is cached on its first fetch.
  - Never touch `/mcp` or `/healthz`, and ignore non-GET and cross-origin requests.
- **Offline completeness:** in the installed app, once the page is idle after the first launch, fetch `cities-more-*.js` once (`requestIdleCallback`) so city search works offline.
- **Storage:** when running installed, call `navigator.storage.persist()` quietly, so the saved zones (localStorage) are not evicted.
- **Updates:**
  - Register `/sw.js` (scope `/`) after the first render.
  - Check for an update when the page becomes visible, at most every 30 minutes (`registration.update()`).
  - When a new worker is **waiting**, show the update toast (below).
  - **Reload** posts `{type: 'SKIP_WAITING'}` and reloads on `controllerchange`. If nobody taps it, the new version starts on the next launch.
- **Headers** (`apps/web/public/_headers`):
  - `/sw.js`: `Cache-Control: no-cache`.
  - `/manifest.webmanifest`: `Content-Type: application/manifest+json` and `Cache-Control: public, max-age=3600`.
  - `/icons/*`: `Cache-Control: public, max-age=86400`.
  - Add `manifest-src 'self'; worker-src 'self'` to the CSP on `/` and `/index.html`.
- The service worker makes no other network requests: no push, no background sync, no analytics. The app stays local-first.

### Installing (Settings)

These are the prototype's `canInstall()` and `iosSheet()`.

- **Settings › Install app** is a row under Theme, separated by a 1 px `line` rule:
  - a 34 px icon square with a phone-with-arrow icon;
  - title "Install app" (15 px 900);
  - subtitle "Opens in its own window, works offline" (12 px 700 `muted`), or "Add it to your Home Screen" on iPhone and iPad.
- **When the row shows:** only when **not** running installed, and either:
  - the browser fired `beforeinstallprompt` (Chrome, Edge, Samsung Internet; Android and desktop); or
  - the device is an iPhone or iPad in Safari. Detect with the user agent, or `MacIntel` plus touch points, for iPadOS.

  It never shows otherwise, so there is no install banner anywhere.
- **`beforeinstallprompt`:**
  - Call `preventDefault()` and keep the event. This suppresses Chrome's mini-infobar on Android: no nagging.
  - The row calls `event.prompt()`. On `appinstalled`, or an accepted `userChoice`, hide the row.
- **iPhone and iPad:** the row opens a bottom sheet over frosted glass.
  - Card: 28 px radius, max 430 px wide; it slides up 40 px and fades in over 0.28 s.
  - Header: logo 44 px, then "Add timezone pie to your Home Screen" (20 px 900).
  - Three numbered steps (26 px number circles), with small key icons inline:
    1. "Tap ⋯ next to the address bar, then **Share**".
    2. "Scroll down and tap **Add to Home Screen**".
    3. "Leave **Open as Web App** on and tap **Add**".
  - Button: **Got it**.
  - These match Safari on iOS 26, which hides Share behind the ⋯ button in its default compact layout and adds the Open as Web App switch, on by default.
- **Desktop Chrome and Edge** also show their own install button in the address bar. Nothing to build for it.

### Installed app

- **Detecting it:** `matchMedia('(display-mode: standalone)')`, `(display-mode: window-controls-overlay)`, or `navigator.standalone` (iOS).
- **Safe areas:** in standalone, the header gets `padding-top: env(safe-area-inset-top)` and grows by the same amount. The dock already uses `safe-area-inset-bottom`.
- **Window Controls Overlay** (desktop Chrome and Edge, when the user turns it on):
  - The header becomes the title bar: `app-region: drag` on the header, `no-drag` on its buttons and popovers.
  - Left padding `max(28px, env(titlebar-area-x))`; right padding `max(28px, 100vw − titlebar-area-x − titlebar-area-width)`, so Share and Settings sit clear of the window buttons.
  - The prototype's `#…+pwa-window` fakes the window buttons to show this.
- The install row is hidden. The rest of the app is identical: same zones (they are in localStorage), same share links.

### Update notice

When a new version is waiting, the **status line under the map** reads: "A new version is ready · **Reload**". It is not a toast (David found a toast "looks weird everywhere"); the status line is the app's one place for small news, never covers anything, and sits in the same spot on phone and desktop.

- **Reload** is an inline link-style button: refresh icon 14 px, then "Reload", 900, `ink`, underlined (offset 3 px).
- **Priority** in the status line: a probe name while a finger is held on the map, then a fresh Added/Removed message, then the update notice, then the hint. So it steps aside for two seconds while you add a zone and comes back.
- It stays until Reload is tapped or the app restarts with the new version.
- `role="status"` (the line's own).

### Offline

The app needs no network after the first load: the map, search (once the catalogue has been fetched), the time bar, Compare, the .ics file, Copy as text and Share (copies a link) all work offline.

The only exceptions are the three **Add to calendar** rows that open a website: Google Calendar, Outlook · work or school, and Outlook.com.

- While `navigator.onLine` is false, those rows have `aria-disabled="true"` and 45% opacity, and their subtitle reads **"Needs to be online"**. Tapping them does nothing.
- They come back on the `online` event.
- There is no offline banner and no other change.

### Copy (name and app)

- "timezone pie" (wordmark and name).
- "About timezone pie".
- "Install app" · "Opens in its own window, works offline" · "Add it to your Home Screen".
- "Add timezone pie to your Home Screen" · the three iPhone steps above · "Got it".
- "A new version is ready · Reload".
- "Needs to be online".
- "Planned with timezone pie".

### Acceptance checks (name and app)

1. `https://time-finder.pig.workers.dev/app?zones=…&at=…` answers 301 to `https://timezonepie.com/app?zones=…&at=…`, and the app opens on the same instant. `/mcp` answers on both hosts without a redirect.
2. `/manifest.webmanifest` is served as `application/manifest+json` and parses. Chrome DevTools › Application shows no manifest errors and the app is installable, with icons for any, maskable and monochrome.
3. After the first load, `context.setOffline(true)` and a reload still render the app with the saved zones. Searching a city works offline after the idle prefetch. The Google and Outlook calendar rows are disabled and read "Needs to be online"; .ics and Copy work.
4. With the install row:
   - Chromium with a faked `beforeinstallprompt` shows the row, and it calls `prompt()`.
   - A plain browser without the event, and the installed app, do not show it.
   - An iPhone user agent shows the iPhone sheet.
5. Deploying a new build while a page is open shows "A new version is ready · Reload" in the status line. Reload switches to the new version, and old `tzpie-*` caches are deleted.
6. The manifest has no `shortcuts`.
7. In `display-mode: standalone` the header clears the status bar. With Window Controls Overlay the header drags the window, and its buttons stay clickable.
8. No new network requests appear in the HAR beyond the app's own files.

### Answered (round 22)

| # | Question | Answer |
|---|---|---|
| N1 | Which logo? | A, served slice, with the pie centred |
| N2 | Spelling? | "timezone pie", lower case |
| N3 | Redirect from time-finder.pig.workers.dev? | Yes, 301, except MCP (suggested; David did not object) |
| N4 | Domain DNS on Cloudflare | David's step |

## What ADR-0022 changed (built)

**Status: built** (ADR-0022, commit dd5f683, 2026-12-12). Kept as the record of what the final design changed from round 16. Where an item below says otherwise than rounds 21–22 (for example "Planned with Time Finder"), rounds 21–22 win.

`apps/web` today matches roughly round 16 (ADR-0018 to ADR-0021). Here is everything that differs in the final design, grouped by component. Each item links to the section with the details.

**Layout**
1. **Desktop (≥ 980 px) becomes two columns:** map and time bar on the left, a side panel on the right. The panel holds search with a dropdown, zone chips, the Compare bars, When it works, and Add to calendar. There is no zone-picker overlay and no full-screen Compare on desktop. This replaces ADR-0019 item 1 (the centred 560 px column). → [Desktop layout](#desktop-layout-980-px-and-wider)
2. **700–979 px** shows the phone layout in a centred 430 px column on the page colour, with no dark frame around it. → [Tablet](#tablet-700979-px)
3. **The phone layout below the map** is only the time bar and two buttons. The answer line is removed (`AnswerLine.tsx`): no "Best 9–11 AM EST", no "IST 2:00 AM too early", no "Best ›" / "Least bad ›" link. → [Phone layout](#phone-layout-below-980-px)
4. **Date chip** moves to the top left of the map area, mirroring the search button at the top right. → [Date chip](#date-chip)

**Time bar** (`SkyBeads.tsx`)
5. **No Now chip.** "now" is a small grey word above a small grey pointer. The word fades under the ball. Dragging within 10 minutes of now snaps onto now exactly. The marker shows only when the date is today. → [Time bar](#the-time-bar)
6. **Bubble words are only Best, OK or Least bad.** "someone's asleep" is gone everywhere. The bubble is 206 units wide when rated and 146 when not.
7. **Brackets are the only Best/OK marking.**
   - Remove Band, Dots and the "Best and OK" setting.
   - Brackets span the good start times. OK is dotted.
   - When nothing is Best or OK, each least-bad time gets a dotted grey bracket labelled "Least bad".
   - Labels never squash together.
8. **Fixed height (110 units) and no layout jump** when the second zone arrives. New brackets fade in.

**Map** (`PolarMap.tsx`, layers)
9. **The sun sits just outside the rim.**
   - Centre at R + 30, radius 13, eight short rays.
   - It glides with a 0.15 s linear transition, the same timing as the slice tint fade.
   - **It can be dragged round to change the time.** → [The sun](#the-sun)
10. **No night shading.** Remove `NightLayer` from the default rendering and from Settings.
11. **No hour labels or sky ring around the map**, on phone or desktop. Remove `RimHoursLayer` and `SkyRingLayer` from the rendering and from Settings ("Hours around the map" goes away; ADR-0020).
12. **Labels for added zones dodge each other** by trying radii 0.64R, 0.79R, 0.49R, 0.9R and 0.38R in turn. → [Added-zone labels](#added-zone-labels)
13. **Every half-hour zone is labelled:** NST, IRST, AFT, IST, MMT and ACST/ACDT.
14. **Calmer taps:**
    - A quick tap does not flash the zone's name. The name shows only after a 250 ms hold, or when the finger moves to another slice.
    - "Added / Removed" messages clear after 2 s.
    - The hint line goes away for good after the first map tap (`tf-hint-gone`): that tap's message replaces it, and the line stays empty once the message clears. → [Status line](#status-line-and-hint)

**Zone picker** (`ZonePicker.tsx`, `SearchFab.tsx`)
15. Each zone row ends with a **trash** button, not ×.
16. **Remove Quick add.**
17. The search button gets a soft 6 px halo in the page colour.
18. The badge is a white number on `#3D7BD9`.

**Compare time zones** (`EveryoneDay.tsx`, `ZoneDayBars.tsx`; was "Everyone's day")
19. **Rename** it "Compare time zones" everywhere.
20. **Bars only:** remove the Bars/Beads switch and `BeadLanes.tsx`.
21. Remove the answer row and the "N zones · EST day" line.
22. A **grab bar** sits at the top. Dragging the top down follows the finger and closes the page past 90 px.
23. No "+1" after a zone's time.
24. On the Everyone row, **least-bad hours get dotted pills** when nothing is Best or OK.
25. Rows never shrink. With many zones the page scrolls.

**Buttons**
26. The bottom row is **Compare time zones** (secondary; disabled with fewer than 2 zones) and **Add to calendar** (primary). With fewer than 2 zones the primary button reads **Add time zone** with a search icon and opens search.

**Add to calendar** (`AddToCalendar.tsx`, `calendarLinks.ts`, `export.ts`)
27. The event title is **"Meeting"**.
28. The description is plain lines: date and length, a blank line, one line per zone, a blank line, "Planned with Time Finder". No colons.
29. Outlook compose links get `<br>` between lines.
30. **The menu has an arrow pointing down at the button.** Its colour is raised (`--pop`) and it has a 1 px outline. → [Add to calendar](#add-to-calendar)

**Settings** (`SettingsPopover.tsx`)
31. **Only Theme (System / Light / Dark) and "About Time Finder".**
    - Remove Night shading, Best/OK marks, Hours around the map and Map centre.
    - David asked for "just the theme" (round 18). The South Pole option (ADR-0014) can stay in the code but has no control.
32. Tapping outside any popover closes it and does nothing else.

**Intro** (`Intro.tsx`)
33. Use the final copy: title, lead, sub and **four** steps. → [Intro](#first-visit-intro)

**Model**
34. "When it works" rows list the other zones as **every zone except the viewer's own** (not "all but the first"), because the first line is already in the viewer's zone. → [When it works](#when-it-works-and-least-bad-times)

## Breakpoints

| Width | Layout |
|---|---|
| < 700 px | Phone layout, full width, 14 px side padding. |
| 700–979 px | Phone layout in a centred column, max 430 px wide (402 px of content), on the page background. Overlays (zone picker, Compare, intro) use the same 430 px column. |
| ≥ 980 px | Desktop layout (body class `desk` in the prototype). |

The layout is chosen on every render and on window resize (debounced 120 ms). Use a media query or a width hook. Do not keep the phone overlay states (`search`, `expanded`) open when switching to desktop: desktop has no such overlays.

The page never scrolls on either layout: `height: 100svh; overflow: hidden; overscroll-behavior: none`. Only the zone picker, Compare (phone) and the desktop side panel scroll inside themselves.

## Phone layout (below 980 px)

From top to bottom, in one 100svh column with 14 px side padding:

### Header (56 px)

- 1 px bottom border in `line`, full bleed (margin −14 px, padding 14 px).
- Left: the logo (32 px, the pie centred) and the wordmark "timezone **pie**" (18 px, 900, letter-spacing −0.02em; "pie" in `#F4A462` dark / `#C2581A` light), gap 10 px.
- Right, gap 6 px:
  - **Share** (link icon). Shown only once at least one zone exists.
  - **Settings** (sliders icon).
  - Both are 44 × 44 px buttons, 14 px radius, `card` background, 20 px icons.

### Map area (`.pick`, fills the remaining height, padding-top 6 px)

- **Date chip**, absolute, top 16 px, left 0 → [Date chip](#date-chip).
- **Search button (FAB)**, absolute, top 8 px, right 0:
  - 56 px circle, filled `hi` with a `hiInk` 26 px search icon.
  - Shadow `0 0 0 6px color-mix(bg 55%, transparent), 0 8px 22px rgba(0,0,0,.28)`. The first part is a soft halo in the page colour.
  - **Badge** at top −3 px, right −3 px when there are zones:
    - min 20 × 20 px, padding 0 5 px, fully rounded;
    - `#3D7BD9` background, white 12 px 900 number;
    - a 2 px ring in the page colour.
  - aria-label: "Time zones (N added): search and add".
  - It opens the zone picker.
- **The map disc** fills the space (`flex: 1`; the SVG sits absolutely in it with `preserveAspectRatio` meet, so it is centred and as large as fits). It uses viewBox `10 10 780 780`, which leaves room for the sun outside the rim. → [The map](#the-map)
- **Status line** under the map, one line, 22 px tall, 14 px 700 `muted`, centred, ellipsis. → [Status line](#status-line-and-hint)

### Dock (bottom, no card, no handle)

The dock is not a card or a drawer: no background, no rounded top, no grab handle. Gap 8 px. Padding: 4 px top, `12px + env(safe-area-inset-bottom)` bottom.

1. **Time bar** at full column width → [Time bar](#the-time-bar).
2. **Two buttons** side by side, each `flex: 1 1 0`, gap 8 px. Both fit at 360 px wide with no overflow.
   - Both buttons:
     - 52 px tall, fully rounded, 14.5 px 900 text, letter-spacing −0.01em;
     - 18 px icon, gap 5 px, padding 0 8 px;
     - shadow `0 6px 18px rgba(0,0,0,.22)` in dark, `rgba(29,53,87,.16)` in light.
   - **Compare time zones**:
     - rows icon, `card` background, `ink` text;
     - disabled at 42% opacity with fewer than 2 zones (title "Add two or more zones to compare").
   - With 2 or more zones: **Add to calendar** (calendar icon, `hi` background, `hiInk` text). It opens the menu → [Add to calendar](#add-to-calendar).
   - With fewer than 2 zones: **Add time zone** (search icon, primary style). It opens the zone picker.

### Overlays on phone

- Zone picker → [Zone picker](#zone-picker-phone).
- Compare time zones → [Compare time zones](#compare-time-zones).
- Intro → [First-visit intro](#first-visit-intro).
- Popovers (Settings, share fallback, calendar menu) and toasts.

## Tablet (700–979 px)

This is the phone layout exactly, in a centred column 430 px wide. The page background around the column is `bg`, with no frame, border or shadow. The header's bottom border spans the column only. The picker, Compare and intro use the same 430 px inner width.

## Desktop layout (980 px and wider)

### Header (64 px)

Same as phone, but 64 px tall with 28 px side padding. The page also has 28 px side padding.

### Grid

- Below the header, a CSS grid: `grid-template-columns: minmax(0, 1fr) minmax(380px, 440px)`.
- Gap 28 px. Padding 18 px top, 22 px bottom.
- The grid fills the rest of the viewport height (`flex: 1; min-height: 0`).

### Left column: map and time (`.dmain`, column, gap 6 px)

1. **Map wrap** (`flex: 1; min-height: 0`, relative):
   - The date chip, absolute at top 0, left 0 → [Date chip](#date-chip).
   - The map disc fills the wrap. It is the same disc as phone (viewBox `10 10 780 780`, codes, labels, sun). It shrinks to fit the height.
   - No hover tooltip and no sky ring: the map behaves as on phone. A click toggles a slice. A press-and-drag explores (status line names the slice) and toggles on release.
2. **Status line** (same as phone, one line).
3. **Time bar**, centred, `width: min(100%, 500px)`, so it renders at about 1.38× the phone drawing. It has no card behind it. After a mouse drag it takes focus without showing a focus ring (`focus({ preventScroll: true, focusVisible: false })`). Keyboard focus still shows the ring.

### Right column: the side panel (`aside.dside`)

- `card` background, 28 px radius, padding 20 px (top and sides; no bottom padding).
- It scrolls on its own (`overflow: auto`). Column, gap 14 px; children do not shrink.

From top to bottom:

1. **Head row:**
   - "Time zones" (18 px 900), then a count badge: 24 px tall, min 24 px wide, padding 0 7 px, `#3D7BD9`, white 13 px.
   - Right: **Clear all** (trash icon + "Clear all", `card2` background, 34 px tall, 13 px 900). Shown only with zones.
2. **Search box** → [Search](#search). Placeholder "Add another zone, city or country". Results drop down under it (absolute, over the panel).
3. **Zone chips**, wrapping, gap 6 px (`role="list"`). Each chip (`card2`, 40 px tall, fully rounded, padding 0 5 px 0 7 px, gap 7 px) holds:
   - the mini globe (26 px) → [Mini globe](#mini-globe);
   - the code (15 px 900);
   - the zone name (12 px 700 `muted`), plus " · your device" for the device zone;
   - a 26 px round × button (`card` background, 13 px × icon), aria-label "Remove {name}".
   - With no zones, instead: "Type a code, a city or a country, or click a slice on the map." (14 px 700 `muted`).
4. **"Compare time zones"** (18 px 900), then the Compare bars (the same drawing as the phone Compare page, at the panel's width) when there is at least one zone.
5. **Good times to meet** (or **Least bad times**) with 2 or more zones. Rows use `card2` with shadow `0 4px 14px rgba(0,0,0,.16)`. Otherwise: "Add another zone to see when it works for everyone." (one zone) or "Add two or more zones to see when it works for everyone." (none).
6. **Add to calendar**, full width, sticky at the bottom of the panel:
   - The sticky bar has a `card` background and padding 14 px top, 20 px bottom, `margin-top: auto`.
   - Button shadow `0 6px 18px rgba(0,0,0,.22)`.
   - With fewer than 2 zones it reads **Add time zone** and focuses the search box.

What desktop does not have: the search FAB, the zone-picker overlay, the Compare button and the full-screen Compare page. Everything they hold is in the panel.

Toasts on desktop sit 40 px from the bottom, centred.

## The map

### Projection and geometry

- North-pole-centred azimuthal projection with the north enlarged.
  - Radial distance: `r = R · ((90 − lat) / 152) ^ 0.74`. It is clipped at about 62° S, so South America and Africa are whole.
  - Angle: longitude 0 points **down**, east goes counter-clockwise: `x = C + r·cos(90° − lon)`, `y = C + r·sin(90° − lon)`.
- C = 400, R = 330.
- The phone and desktop disc both use viewBox `10 10 780 780`.
- **Land:** Natural Earth 110 m land, merged, simplified, smoothed, baked as one path in `map/land-polar.json` (key `land`).
  - Fill `map-land`, stroke `map-coast` (1.8 dark / 1.6 light), round joins.
  - No country borders and no highlighted countries.

### Layers, bottom to top

1. Ocean: a circle of radius R in `map-ocean`.
2. **Sky tint** (`<g id="tint">`):
   - 288 sub-wedges of 1.25°, each slightly overlapped (`l − 0.04` to `l + 1.29`) so no seams show.
   - Each is filled with `sky(utcHour + lon/15)` at the middle of the wedge, at opacity 0.75 dark / 0.85 light. This is mean solar time by longitude, so the colour runs smoothly round the map.
   - Each path has `transition: fill .15s linear`, so colours fade as the time changes.
3. Land.
4. **Gutters:**
   - Lines at longitudes `15k + 7.5` (k = −12…11) from r = 22 to R, 3 units wide, in `map-gutter` (the page colour).
   - A gutter-coloured circle of radius 22 at the centre.
   - The slices are therefore 15° wedges centred on `15k`, which is UTC+k.
5. **Highlights**, one per added zone, plus the probe while the finger is down:
   - Shape: a rounded sector from lon −6.6° to +6.6° round the zone's offset/4, radius 26 to R − 5. Corners: 3 units outer, 1.5 inner.
   - Colour: `c = sky(local hour at that longitude)`.
     - Fill `vivid(c)`: 62% opacity for added zones, 85% for the probe.
     - Stroke `vivid(c, +0.14)`, 9 units wide, round joins.
   - `vivid` is defined under [Sky colours](#sky-colours).
   - Half-hour zones use the same 13.2° wedge centred on their own offset, so it straddles the gutter.
6. **Slice codes**: see the next section.
7. **Added-zone labels**: see below.
8. **The sun**: see below.
9. A transparent hit circle of radius R, `cursor: pointer`.

### Slice codes

- Every hour slice shows the common code for its offset on the chosen date, for example EST, GMT, IST.
  - White, Nunito 900, 24 units.
  - Halo: stroke `#0D1530` at 85% opacity, `0.28 × size` wide, `paint-order: stroke`.
  - Centred at radius R − 1.15 × 24, at the slice's centre longitude. The text baseline is offset by `0.36 × size`.
- Half-hour zones are labelled the same way at 0.82 × 24 units and radius R − 3.3 × 24, on the gutter between their two hour slices. They are NST, IRST, AFT, IST, MMT and ACST/ACDT (and NDT on DST dates).
- Hidden:
  - for slices that have an added zone (they get a label instead);
  - for the hour slices within 30 minutes of an added half-hour zone (for example PKT and BST next to an added IST).
- The representative zone per offset follows ADR-0021 (`representative()` in `packages/geo`). Already built.

### Pickable slots and hit test

- 24 hour slots (UTC−11 … UTC+12) and the half-hour slots of Tehran, Kabul, Kolkata, Yangon, Adelaide and St John's, using their offsets on the chosen date.
- **Hit test:**
  - Ignore points closer than 18 units to the centre or farther than R + 6.
  - Convert the angle to minutes (lon × 4).
  - If it is within **±12 minutes** of a half-hour slot, that slot wins (the nearest if two are close).
  - Otherwise use the nearest whole hour, wrapped into −11…+12.
- **Every hour slice is pickable on every date.**
  - The slice's zone is the representative zone.
  - If no catalogue zone is on that offset that day, use a far-off one that is (Pacific/Gambier for UTC−9 in June).
  - Failing that, use `Etc/GMT±N`, shown as "UTC−9". The `Etc` sign is inverted.

### Touch and mouse on the map

- **Pointer down on the map** starts a probe on the slot under it. Use `touch-action: none` and capture the pointer.
  - The probe highlight shows at once.
  - The slot's name appears in the status line ("IST · India · UTC+5:30") only after **250 ms** held, or as soon as the pointer moves onto another slot. A quick tap therefore never flashes the name.
- **Moving** updates the probe and the status line live.
- **Pointer up** toggles the slot under it: it adds the zone if it is not in, or removes it if it is.
  - A plain tap is a short drag, so it also toggles.
  - Moving off the map (null slot) cancels.
- The first toggle ever hides the hint for good (`tf-hint-gone` → [Status line](#status-line-and-hint)).
- Adding from the map uses the slot's zone, with its display name. The status line then says "Added **EST** · Eastern · UTC−5".
- Removing says "Removed **EST** · Eastern".

### Added-zone labels

- A white pill per added zone, showing the code and the zone's local time at the chosen meeting start, with AM/PM spelled out: **"EST 10:00 AM"**.
- Pill:
  - fill `#FFFFFF`;
  - stroke `#0D1530`, `2.4 × s/15` wide;
  - text `#0D1530`, 900, tabular figures;
  - fully rounded. The same in both themes.
- Font size `s = 24 × 0.95 = 22.8` units. Width `(18 + (code length + 9) × 8.6) × s/15`. Height `30 × s/15`.
  - The width depends only on the code length, never on the time, so the pill does not jiggle while you slide.
- **Placement: labels never overlap** (David, round 22: "some sort of nearest best effort… they all sit bumped up next to each other… with a tiny bit of gap… they all can coexist… and flip back nicely to the best spot"). This is `settleLabels()`:
  - Each label's home is on its own slice at radius **0.62R**.
  - Start every label at home, then run up to 260 rounds:
    - for every overlapping pair (boxes plus a **5-unit gap**), push both apart by half the overlap along the axis with the smaller overlap (so neighbours on the left and right of the map stack vertically, and those at the top and bottom sit side by side);
    - in the first 200 rounds, pull each label 6% of the way back to its home (a spring);
    - keep each label inside the disc: no farther than `0.9R − max(w, h)/4` from the centre and no closer than 0.2R;
    - the last rounds have no spring, so the result never overlaps. Stop early once nothing moves.
  - It is deterministic and depends only on which zones are added (not the time), so labels hold still while you slide.
  - **Leader line:** when the slice's centre line no longer passes through the pill, draw a 3-unit white line from the pill's centre to a dot on the slice (radius 5, white with a 2-unit `#0D1530` stroke) at the pill's distance from the centre, clamped to 0.3R–0.93R. The line sits under the pill.
  - With 12 zones on a phone (EST, CST, MST, PST, GMT, CET, EET, IST, BST, JST, KST, AEDT) every label is clear of the others (screenshot `18-phone-twelve-zones.png`).
- **Motion** (`animateLabels()`), keyed by zone id so it survives re-renders:
  - A label whose spot changes slides there: `transform` 0.38 s `cubic-bezier(.2,.8,.2,1)` (FLIP: draw it at its old spot, then at its new one).
  - A new label grows in: scale 0.4 → 1 and fade in, 0.26 s.
  - A removed label shrinks away: fade out, 0.22 s, then it is gone.
  - When a zone goes, the others glide back toward their homes.
  - Reduced motion: no animation.
  - In React: one `<g>` per label with a stable key, positioned with `style.transform: translate(xpx, ypx)`; keep the last positions in a ref to do the FLIP, and keep removed labels for 0.22 s (for example with a small exit list).

### The sun

- Drawn only for the live map (always, in the final design).
- **Shape:**
  - A disc of radius 13 at distance R + 30 from the centre: fill `#F3D27C`, stroke `map-gutter` 4 units.
  - 8 rays from 18 to 24 units out, 4 wide, round caps, `#F3D27C`.
  - A transparent hit circle of radius 34 round it.
- **Position:** the subsolar longitude at the meeting instant (NOAA approximation; `sun()` in the prototype). That is where it is noon. The map itself never turns.
- **Motion:**
  - Draw it once at longitude 0 (straight down) and rotate the group with CSS: `transform-origin: 400px 400px; transform: rotate(−sunLon deg)`.
  - Use `transition: transform .15s linear`, the same timing as the tint, so the sun keeps step with the colours.
  - **Unwrap the angle:** add or subtract 360° so it always takes the short way round, even across midnight. Keep the last angle in state.
  - The group must be kept between redraws, not recreated, or the transition does not run.
- **Dragging the sun changes the time:**
  - Pointer down on the sun captures the pointer and adds class `dragging`, which turns the transition off so it follows the finger.
  - The pointer's angle round the centre gives a longitude: `lon = 90 − atan2(dy, dx)` in degrees.
  - Take the difference from the sun's current longitude, `d`, wrapped to −180…180.
  - The new start is `start − d × 4` minutes, wrapped within the day.
  - Then snap as the time bar does: onto now within 10 minutes when the date is today, otherwise to 15 minutes.
  - On release, remove `dragging`.
  - `role="slider"`, aria-label "Drag the sun to change the time".

### Mini globe

This is the small disc in chips, search results and the picker's zone list.

- The same projection, viewBox `40 40 720 720`: the ocean and the land.
- The zone's slice is drawn **18° wide** in `vivid(sky(the zone's local hour at the chosen time))`, with a white outline 22 units wide.
- A 30-unit ring in `card` colour.
- Sizes: 26 px in chips, 42 px in search results, 44 px in the picker's zone list.

## The time bar

The control at the bottom (David's name for it in the UI is "the time bar"; the design name is "sky beads"). It is an SVG with viewBox `0 0 362 110` at full width, with the following parts.

| Part | Spec |
|---|---|
| Track | 25 beads, one per hour from midnight to midnight of the **viewer's day**. Positions run from x = 22 to x = 340 (`x = 22 + 318 × minutes / 1440`). y = 56. |
| Bead | Fill `sky(h)`, stroke `map-gutter` 2 units. Radius `5.4 + 6·exp(−d²/3.2)`, where d is the bead's distance in hours from the chosen time, so beads near the ball swell like the Mac dock. |
| Ball | A ring of radius 16.5 at the chosen time, stroke `map-label-strong`, 3.2 units, no fill. It sits between beads when the time is not on the hour. |
| Bubble | A pill above the ball: y 1, height 27, rx 13.5. Width **206** when rated (2+ zones), **146** otherwise. Centred on the ball but kept 4 units inside each end. Text: 14 px 900, tabular, centred at y 20. |
| Bubble text | "10:15 AM EST", plus " · Best", " · OK" or " · Least bad" when rated. Nothing else: "someone's asleep" is gone, and a bad time just shows the time. "Least bad" shows only when nothing is Best or OK and the ball is within 30 min of a least-bad time. |
| Bubble colours | Best, or not rated: fill `hi`, text `hiInk`. OK: fill `card`, 2.5 stroke `hi`, text `map-label-strong`. Bad or Least bad: fill `empty`, text `map-label-strong`. |
| Hour labels | "12 AM", "6 AM", "noon", "6 PM", "12 AM" at their hours, y 107, 12 px 800 `map-label`. The hour nearest the ball is shown in 13 px 900 `map-label-strong` with the same style of name ("10 AM", "noon", "3 PM"). Fixed labels within 2 hours of it are hidden. AM and PM are always spelled out (round 22), never "a"/"p". |
| Now marker | Only when the chosen date is today. The word "now" (10.5 px 800, `map-label`) centred at y 37, above a small triangle pointing down (9 wide, from y 39.5 to 45, `map-label`) at now's x. The word fades out (opacity 0, `transition: opacity .25s ease`) while the ball is within 26 units of it. The marker group is kept between redraws so the fade runs. Clicking it moves the time to now. |
| Brackets | See below. They fade in (opacity 0.35 s) when they first appear (going from 1 to 2 zones). |

The height is always 110 units, with room for the brackets kept even before they appear. Adding the second zone changes content, not layout.

### Brackets (Best / OK / Least bad)

These show only with 2 or more zones.

1. Build the items:
   - A **window** is a run of consecutive 15-minute starts with the same rating (Best or OK). Each window becomes a bracket from its first start to its last start + 15 minutes. It spans the start times, not start + length, so neighbouring windows never overlap.
   - If there are no windows, each **least-bad** time (see below) becomes a bracket from its start to its start + 15 minutes, labelled "Least bad".
2. Sort by start. Any bracket narrower than 24 units is widened to 24, centred.
3. Where two brackets would come within 5 units of each other, both are cut at the midpoint, leaving a 5-unit gap.
4. Draw each as a path `M x0 70 v6 h(x1−x0) v−6`, round caps and joins:
   - **Best:** solid, 2.4 wide, `hi`.
   - **OK:** dotted (`stroke-dasharray: 0.1 5`), 2.8 wide, `hi`.
   - **Least bad:** dotted, 2.8 wide, `map-label` grey.
5. The label ("Best", "OK" or "Least bad") is 12 px 900 at y 90, in the bracket's colour.
   - Labels are pushed apart left to right: each is at least 8 units clear of the previous one, using widths of 28 / 18 / 54 units.
   - They are clamped inside the bar.
   - **Every** least-bad bracket is labelled.

### Input

- **Pointer:**
  - Press anywhere on the bar to jump there, then drag. Capture the pointer; `touch-action: none`.
  - The time is `minutes = (x − 22) / 318 × 1440`. **Snap to 15 minutes**, clamped to 0 … 1440 − 30.
  - If the date is today and the raw time is within **10 minutes of now**, snap to now exactly (to the minute; the bubble then shows "4:41 PM EST").
- **Keyboard:**
  - `role="slider"`, `tabindex="0"`, aria-label "Time bar: meeting time, midnight to midnight EST", aria-valuemin 0, aria-valuemax 1410, aria-valuenow, aria-valuetext "10:15 AM EST".
  - ←/↓ −15 min, →/↑ +15 min. Shift makes it ±60. Home goes to 0, End to 1410.
  - The keyboard snaps to 15 minutes; it does not snap to now.
- **While dragging,** redraw only what changes:
  - the bar's own children, keeping `#nowmk`;
  - the map, keeping `#tint` and `#sun` and updating their attributes so their transitions run;
  - the Compare bars and Good times to meet when visible;
  - the chips' mini globes.

  Never replace the bar element under the finger. Batch with `requestAnimationFrame`.
- **Opening state:** the current time in the viewer's zone (not rounded), on today's date. A shared link opens at its `at` instead.

## Compare time zones

On phone this is a full-screen page. On desktop, the same drawing sits in the side panel.

### Phone page

- It opens from the **Compare time zones** button.
  - It slides up from the bottom: `translateY(100%) → 0`, 0.3 s `cubic-bezier(.2,.8,.2,1)`.
  - `position: fixed; inset: 0`, page background, shadow `0 −10px 40px rgba(0,0,0,.3)`.
  - Content in a centred column at most 430 px wide, padding 8 px 14 px 0, gap 12 px. It scrolls. Children never shrink (`flex-shrink: 0`), so with many zones it scrolls instead of squashing.
  - `role="dialog"`, `aria-modal`, aria-label "Compare time zones".
- **Top (sticky, page background):**
  - A grab bar (44 × 5 px, `line` colour, centred).
  - A row with:
    - a 44 px round **chevron-down** button (aria-label "Back to the map");
    - the title "Compare time zones" (20 px 900, flex 1);
    - the date chip.
- **Drag to close:**
  - Pointer down on the top area (not on a button or the date chip) captures the pointer.
  - The page follows the finger down: `translateY(max(0, dy))` with no transition.
  - On release past **90 px** it slides away (`translateY(100%)`, 0.22 s `cubic-bezier(.4,0,1,1)`) and closes.
  - Otherwise it springs back (`transform .2s ease-out`).
  - Swallow the click that follows a drag.
- The chevron and **Escape** close it with the same slide.
- **Body:**
  1. the bars (below);
  2. Good times to meet / Least bad times. With one zone: "Add another zone to see when it works for everyone."
  3. Add to calendar, sticky at the bottom (page background, padding 8 px 0 `14px + safe area`).

### The bars drawing

- SVG with viewBox width 362. Pills run from x = 6 to x = 356, so each hour is 350/24 ≈ 14.58 units.
- Height `24 + (zones + 1) × 58 + 2`, plus 22 when there are 2 or more zones (for the bottom hour labels).
- **Hour labels** at y 13: "12 AM" (start-anchored), "6 AM", "noon" (900), "6 PM", "12 AM" (end-anchored). 12 px 800 `map-label`.
- **The same labels repeat under the Everyone row** once there are **2 or more zones** (David, round 22), 20 units below the bottom of its pills, so a long list is readable without scrolling back up.
- **One block per zone** (block top `y0 = 24 + i × 58`):
  - A label line at y0 + 14:
    - code (15 px 900 `map-label-strong`);
    - 7 units of space, then "name · offset" (12 px 700 `map-label`, the name cut to 19 characters plus "…" when it is over 20);
    - on the right, the zone's local time at the chosen start, "8:30 PM" (15 px 900, tabular). No "+1".
  - 24 hour pills at y0 + 22: height 26, rx 7, width `14.58 − 2.4`, inset 1.2.
    - All are filled from **one horizontal gradient** of that zone's local sky across the viewer's day (49 stops, every 30 minutes, `gradientUnits="userSpaceOnUse"` from x 6 to 356). The pills therefore show slices of one continuous gradient.
    - In dark, each pill has a 1.2 stroke `rgba(255,255,255,.14)`.
- **Everyone row** (last block), title "Everyone". On the right, "Best", "OK" or "Least bad" (14 px 900) when the chosen time is one; nothing otherwise.
  - Each hour pill is rated by the best 15-minute start inside that hour (`hourRating`):
    - **Best**: solid `hi` pill.
    - **OK**: `card` fill, inset 1.2, 2.4 stroke `hi`, **with diagonal lines inside** (round 22): a 45° pattern of 2-unit `hi` lines every 5 units at 60% opacity, drawn over the `card` fill. It reads as "partly good", between the solid Best pill and the plain empty pill.
    - **Least-bad hour** (only when there are no windows at all): `card` fill, inset 1.2, 2.6 stroke `map-label` dotted (`0.1 4.6`, round caps).
    - Otherwise: `empty` fill.
- **The meeting outline:** on every row, a rounded rectangle around **exactly one hour pill**, the hour containing the start.
  - x from `pillX(hour) − 1`, width `14.58 + 2`, y from `row y − 4`, height 34, rx 11.
  - No fill; 2.6 stroke `map-label-strong`.
- **Input:**
  - Tap or drag anywhere: the start becomes **the whole hour under the finger** (`floor(minutes/60) × 60`, 0…1380).
  - Keyboard: `role="slider"`, ±60 min per arrow (Shift also 60), Home and End.
  - The time bar's 15-minute start still shows on its hour here.

## Good times to meet and Least bad times

### Good times to meet

- Heading **"Good times to meet"** (16 px 900). It was "Good times to meet" until round 22 (David: it "sounds really AI speak").
- One row per **window** (a run of good starts with the same rating), at most **3** rows.
  - Order: Best windows first, then by most work-hours minutes, then earliest.
  - Row: a button, full width, min 60 px tall, padding 12 px 14 px, 20 px radius, gap 12 px. Background: `card` on the phone Compare page, `card2` on desktop. Shadow `0 4px 14px rgba(0,0,0,.2)` (light: `rgba(29,53,87,.12)`).
  - Inside the row:
    1. The thumb icon (Best) or tilde icon (OK), 22 px.
    2. Title (18 px 900): the span from the window's first start to its last start + 30 min, in the **viewer's zone**, for example "10:00–10:30 AM EST". Drop the first AM/PM when both ends share it.
    3. Line 2 (13 px 700, 85% opacity): "Best" or "OK · everyone awake, nobody at work", plus " · any 30 min inside" when the window is longer than the meeting.
    4. Line 3: the same span in **every zone except the viewer's own**, joined with " · ", for example "PST 7:00–7:30 AM · IST 8:30–9:00 PM". If the viewer's zone is not in the meeting, all zones are listed.
  - Tapping a row moves the start to the window's first start on a whole hour, if it has one, otherwise its first start. If the start is already inside the window, it stays.
  - The row containing the current start is **pressed**: `hi` background, `hiInk` text, `aria-pressed="true"`.

### Least bad times

When there is no window at all, the heading is "Least bad times".

- Take every start whose "outside" total (see Scoring) is within 60 minutes of the smallest.
- Group starts that are less than an hour apart.
- In each group, pick the start with the smallest total, preferring one on a whole hour.
- Show at most 3 groups, sorted by total and then earliest.
- Each row reads:
  - "Around 8:00 PM EST";
  - "3 hours outside 7 AM–9 PM, added up across everyone". Durations are in hours and minutes ("1 hour 30 min"), never raw minutes.
  - The other zones' times.
- The same least-bad starts drive the "Least bad" brackets and the dotted Everyone pills.

## Zone picker (phone)

- **Opening:** from the search FAB or the "Add time zone" button.
  - A full-screen layer grows out of the FAB: the inner column scales from 0.35 to 1 in 0.24 s `cubic-bezier(.2,.8,.2,1)`, with `transform-origin` at the FAB (`calc(100% − 42px) 92px`). The backdrop fades in over 0.2 s.
  - Closing reverses it: 0.17 s ease-in, scale to 0.35, fade out.
  - Popovers close when it opens.
- **Frosted glass:** `backdrop-filter: blur(18px) saturate(1.3)` over `rgba(9,15,38,.58)`, or `rgba(232,241,251,.62)` in light.
- **Column:** max 430 px, padding 12 px 14 px `16px + safe area`, gap 14 px. It scrolls.
- **Top row** (gap 8 px):
  - The search box (focused on open). Placeholder "Search: EST, Tokyo, India, +5:30".
  - A 52 px round **×** button (`card`), aria-label "Done".
- **With an empty query:**
  - "3 zones" (15 px 900), or "No zones yet". On the right, **Clear all** (trash icon + "Clear all", `card`, 38 px tall, 14 px 900), shown only with zones.
  - A list (`card`, 24 px radius, padding 6 px). One row per zone (padding 8 px 6 px 8 px 8 px, gap 12 px):
    - mini globe 44 px;
    - code (17 px 900) over "name · offset" (13 px 700 `muted`, ellipsis);
    - the zone's time at the chosen start on the right (15 px 900, tabular);
    - a 36 px round **trash** button (`chip` background, 18 px trash icon), aria-label "Remove {name}".
  - With no zones: "Type a code, a city or a country. You can add as many as you like."
  - There is no Quick add.
- **While typing:** the grouped results (see Search), inline, not as a floating dropdown.
- **Picking a result** adds it, clears the box and keeps the picker open with focus in the box, so you can add the next one.
- **Done**, a full-width primary button, sticky at the bottom.
- **Closing:** Done, ×, Escape with an empty box, or Enter with an empty box. Escape with text in the box only clears the box.
- The FAB's badge shows the new count.

## Search

The same search model on phone (in the picker) and desktop (in the panel).

- **Box:**
  - 56 px tall, fully rounded, `card` background.
  - Inset ring `0 0 0 2.5px accent`.
  - A 24 px search icon, vertically centred, 18 px from the left.
  - Input 18 px 800 `ink`.
  - A 36 px round clear (×) button on the right when there is text.
- **Results**, grouped, with these group headers (11 px 900 uppercase, letter-spacing .08em, `muted`):
  - **Time zone codes:** mini globe 42 px; "IST · India Standard Time"; "UTC+5:30 · Asia/Kolkata", or "Not in use on this date · GMT now (UTC+0)" for a code not in force on the date.
  - **Cities:** pin icon in a 34 px `chip` square with 12 px radius; "Tokyo"; "Japan · JST UTC+9".
  - **Countries:** flag icon.
    - One-zone countries: "India", "One zone · IST UTC+5:30".
    - Multi-zone countries: a header row "Australia", "5 zones on this date · pick one", then their zones indented 28 px.
  - Each row: title 15 px 900, subtitle 12 px 700 `muted`, and on the right the time there at the chosen start (13 px 900).
  - Rows are 16 px radius, padding 8 px 12 px. The active row has a `chip` background.
- **Ranking:**
  - An exact code match puts codes first and lists every meaning (IST → India, Israel, Irish summer time).
  - Otherwise groups are ordered by their best score.
  - Matches: exact 100 > prefix 80 > word prefix 70 > substring 50 > fuzzy subsequence 20 (3+ letters). Countries get a small boost.
  - Offsets ("+5:30", "UTC-3") and IANA names match. Diacritics are ignored.
  - At most 6 codes, 5 cities and 3 countries.
- **Keyboard:** ↑/↓ move the active row; Enter adds it; Esc as above.
  - `role="combobox"`, `aria-controls`, `aria-activedescendant`. The list is `role="listbox"` with `role="option"` rows.
- **No match:** "No match for "xyz". Try a city, a country, a code like CET, or an offset like +5:30."
- **Adding a city** keeps the city as the zone's display name ("Tokyo"). Adding a code or country uses the zone name.
- **Adding a zone that is already in** shows the toast "IST is already in".
- **Desktop dropdown:** absolute under the box (top 100% + 8 px), `card`, 22 px radius, padding 6 px, shadow `0 14px 40px rgba(0,0,0,.3)`, max height `min(420px, 60svh)`, scrolls.
- **Desktop focus:** picking a result keeps focus in the box.
- **Real implementation:** use the app's existing catalogue and search (`ZoneSearch.tsx`, GeoNames extract). The prototype's catalogue is a small hand-made list.

## Zones: adding, removing, clearing

- **First visit:** the device's own zone is added first, marked "· your device" on its desktop chip.
  - If the device zone is not in the catalogue, use a catalogue zone with the same current offset, else UTC.
- **Order:** zones keep the order they were added. The first zone is the share link's anchor (see Share). It is not the reference for display; the viewer's zone is.
- **Removing:** the trash in the picker, the × on a desktop chip, or a tap on the slice. Removing below 2 zones turns the brackets and ratings off and greys out Compare.
- **Clear all:** removes every zone and shows the toast "Cleared 3 zones" with an **Undo** button for 4 s. Undo restores the list.
- **Status messages:** "Added **EST** · Eastern" (from the map, plus " · UTC−5") and "Removed **EST** · Eastern".
  - They slide in: 0.25 s, opacity plus a 4 px rise.
  - They clear after **2 s** with a 0.2 s fade.

## Status line and hint

One line under the map, 22 px tall, 14 px 700 `muted`, centred, ellipsis, never wraps (the map must never move).

- **Priority:**
  1. The probe name while the finger is held on the map ("**IST** · India · UTC+5:30").
  2. A fresh Added/Removed message.
  3. "A new version is ready · **Reload**" when an update is waiting. → [Update notice](#update-notice)
  4. The hint.
- **Hint:**
  - "Tap the map to add or remove time zones." with 2 or more zones.
  - "Tap the map or search to add time zones." with fewer.
- **The hint goes away for good after the first map tap:**
  - the tap's "Added …" / "Removed …" message takes its place;
  - when that message clears after 2 s (0.2 s fade), the line stays empty;
  - `localStorage['tf-hint-gone'] = '1'` is set on that first tap, so the hint never comes back on that device;
  - from then on the line shows only probe names and messages.
- `role="status"`.

## Date chip

- **Phone:** absolute at the top left of the map area (top 16 px). **Desktop:** top left of the map wrap.
  - 40 px tall, padding 0 14 px, 14 px 900, fully rounded, calendar icon 16 px, gap 6 px.
  - Quiet background `color-mix(card 55%, transparent)`, a 1 px border `color-mix(line 70%, transparent)`, no shadow.
- **In the Compare top bar:** 34 px tall, padding 0 12 px, 13 px 900, `card2` background.
- **Label:** "Today", or "Dec 7", with the year when it is not this year ("Mar 3, 2027").
  - When the date is not today the chip is filled `hi` with `hiInk` text, so it reads as "not today".
- **Interaction:** the whole chip is a native `<input type="date">` stretched over it at opacity 0. A tap opens the platform date picker.
  - With a mouse only (`pointer: fine`), also call `showPicker()`. On touch it is not needed, and it made a second tap misbehave.
  - aria-label "Date"; title "Change the date".
- **Changing the date** keeps the time of day and recomputes every offset for that date. The now marker hides unless the new date is today.

## Add to calendar

- **Button** opens a menu above it, **over frosted glass** (round 22; `calOverlay()`):
  - The whole screen behind goes frosty, like search: a fixed layer at `z-index` 66 with `backdrop-filter: blur(14px) saturate(1.2)` over `rgba(9,15,38,.42)` (light: `rgba(232,241,251,.5)`), fading in over 0.18 s.
  - Above it, at the button's exact spot (measured when it opens), sits a sharp copy of the Add to calendar button with the menu and its arrow. In React this is a portal.
  - Tapping the frost closes the menu and does nothing else; tapping the button copy closes it too. Resizing the window closes it.
  - The menu lines up with the button's right edge when the button is the right-hand half of a row (phone dock), its left edge for a left-hand half, and is centred otherwise.
- The menu is a `role="menu"` panel with five `role="menuitem"` rows:

| Row | Title | Subtitle | Action |
|---|---|---|---|
| 1 | Google Calendar | Opens a new event in your browser | Open the Google link in a new tab (`noopener`). |
| 2 | Outlook · work or school | Microsoft 365, opens in the browser | Open the Outlook link on `outlook.office.com`. |
| 3 | Outlook.com | Personal Microsoft account | Open the Outlook link on `outlook.live.com`. |
| 4 | Apple Calendar & others | Downloads an .ics file | Download the .ics (also what desktop Outlook uses). |
| 5 | Copy as text | Times for every zone | Copy the summary text; toast "Summary copied". |

- **Menu look:**
  - Width `min(380px, 100vw − 24px)`, padding 8 px, gap 2 px, 20 px radius.
  - Background **`pop`** (dark `#1D2B5A`, light `#FFFFFF`), so it stands off the panel behind it.
  - 1 px border `line`, shadow `0 16px 44px rgba(0,0,0,.4)`.
  - Rows: 16 px radius, padding 10 px, gap 12 px. A 34 px icon square (`chip` background, 12 px radius) holds the calendar, download or copy icon. Title 15 px 900, subtitle 12 px 700 `muted`. Hover or focus gives the row a `chip` background.
- **The arrow (tail)** points down at the middle of the button (David, final round):
  - A square rotated 45°, `pop` fill, with a 1 px `line` border on its two lower edges only and a 4 px radius on the bottom corner.
  - It is drawn **above** the menu's bottom edge in the menu's colour, so menu and tail read as one speech bubble.
  - It fades in over 0.16 s (none under reduced motion).
  - It is horizontally centred on the button, whatever the menu's own position.
  - Phone: the menu's bottom is 18 px above the button and the tail is 22 px with its tip about 3 px above the button. The menu lines up with the **right edge** of the button row (`right: 0`), so it never runs off screen.
  - Desktop: the same as phone (22 px tail), since the menu now floats over the frost rather than inside the panel.
  - Compare page: the menu is centred on the button.
  - The menu and the button copy sit above the frost (`z-index` 67).
- **Event:**
  - Title **"Meeting"**.
  - Start = the chosen instant, end = start + 30 min. Both are sent as UTC instants.
  - **Description** (the same text for Google, Outlook, .ics and Copy as text):

    ```
    Monday, December 7, 30 minutes

    10:00 AM  EST · Eastern
    7:00 AM  PST · Pacific
    8:30 PM  IST · India

    Planned with timezone pie
    ```

    - The first line is the weekday, month and day of the viewer's date, then the length.
    - One line per zone in zone order: the local time, **two spaces**, the code, " · ", the zone's display name.
    - Add " (next day)" or " (day before)" when the zone's date differs from the viewer's.
    - No colons anywhere.
- **Links:**
  - **Google:** `https://calendar.google.com/calendar/render?action=TEMPLATE&text=Meeting&dates=20261207T150000Z/20261207T153000Z&details=<url-encoded text with \n>`.
  - **Outlook:** `https://outlook.office.com/calendar/0/deeplink/compose?path=%2Fcalendar%2Faction%2Fcompose&rru=addevent&subject=Meeting&startdt=2026-12-07T15:00:00Z&enddt=2026-12-07T15:30:00Z&body=<url-encoded HTML>`. The same path is used on `outlook.live.com`.
    - The body is the text with `&` and `<` escaped and the lines joined with **`<br>`**, because Outlook reads the compose body as HTML and drops plain newlines.
  - **.ics:**
    - `BEGIN:VCALENDAR`, `VERSION:2.0`, `PRODID`, one `VEVENT` with `UID`, `DTSTAMP`, `DTSTART`/`DTEND` in UTC (`…Z`), `SUMMARY:Meeting`, and `DESCRIPTION` with `\n` escapes. CRLF line ends.
    - Production should **download a file** (`text/calendar`, for example `meeting.ics`), escape `,` `;` `\` per RFC 5545, and fold lines at 75 octets.
    - The prototype copies the .ics text to the clipboard because its sandbox blocks downloads.
- Known limit: Microsoft's compose links open the web app and may not hand off to the Outlook mobile app. The .ics row covers that.

## Share

- **The link button** (header) copies the share link at once and shows the toast **"Link copied"**.
- If the clipboard is blocked, a popover opens under the button (`role="dialog"`, `card`, 20 px radius, width `min(420px, 100vw − 28px)`) with:
  - "Copy this link" (16 px 900);
  - the address in a monospace box (13 px, `card2`, selectable, with line breaks allowed before `?` and `&` and after commas);
  - a **Copy link** button.
  - There is no explanatory text.
- **Format** (ADR-0011, ADR-0019; unchanged apart from the domain): `https://timezonepie.com/app?zones=America/New_York,America/Los_Angeles,Asia/Kolkata&date=2026-12-07&len=30&at=10:00`
  - `zones`: IANA ids in zone order.
  - With 2 or more zones, `date` and `at` are the **wall date and time in the first zone** at the chosen instant. With fewer, `date` is the viewer's date and there is no `at`.
  - `len=30` is always written.
- **Reading a link:**
  - Take the first zone's wall time `at` on `date`, convert it to an instant (two passes for DST), then to the **viewer's** date and time, snapped to 15 min.
  - A link opened in Tokyo therefore lands on the same instant: in the prototype, at=10:00 EST on Dec 7 opens at 12:00 AM JST on Dec 8, and London gets 3:00 PM GMT. Re-sharing gives back the same link.
  - Without `at`, open on the top window's start.
- Readers also accept the same parameters after `#`. Never fetch anything because of a link.
- The app's existing "Opened from a shared link" banner (`ShareLinkBanner.tsx`) is not in the prototype. See Open questions.

## Settings

- The sliders button opens a popover under the header buttons:
  - right-aligned, top 52 px;
  - `card`, 20 px radius, padding 14 px 16 px, min width 280 px, shadow `0 14px 40px rgba(0,0,0,.35)`;
  - `role="dialog"`, aria-label "Settings".
- It contains:
  1. **Theme** (15 px bold label), then a segmented control **System · Light · Dark** (`role="radiogroup"`; the pressed one is `hi`). System follows `prefers-color-scheme` and is the default.
  2. **Install app** (only when the browser can install, or on iPhone/iPad Safari, and never inside the installed app), under a 1 px rule. → [Installing](#installing-settings)
  3. **About timezone pie**, a link button that opens the intro card again.
- Nothing else: no night shading, no Best/OK style, no hours around the map, no map centre.

### Popovers in general

Settings, the share fallback and the calendar menu follow the same rules:

- At most one is open at a time.
- **Tapping anywhere outside an open popover closes it and does nothing else.** That tap must not also add a zone, move the time or press a button.
  - In the prototype this is a capture-phase `pointerdown` listener on `document`. It closes the popover, calls `preventDefault()` and `stopPropagation()`, and swallows the next click within 400 ms.
  - Taps on the popover itself, or on the button that opened it, are let through.

## First-visit intro

- **When:** on the first visit only. `localStorage['tf-intro-seen']` is set when you press Get started.
- **Again:** Settings › About timezone pie opens it again.
- **Look:**
  - A centred card over the same frosted glass as the picker (padding 20 px round it).
  - Card: `min(100%, 400px)` wide, 32 px radius, padding 28 px 22 px 22 px, gap 14 px, centred text, shadow `0 30px 80px rgba(0,0,0,.35)`.
  - It scales in from 0.35 over 0.3 s.
- **Content:**
  1. The logo, 92 px (pie centred).
  2. The wordmark **timezone pie** (h1, 30 px, letter-spacing −0.02em, "pie" in sunset orange).
  3. Lead (21 px 900, line-height 1.3): **"Find a good time to meet with your team."**
  4. Sub (16 px 700 `muted`): "A top-down view of the world, with the time zones spread out like slices of a pie."
  5. Numbered steps, left-aligned (15 px 700 `muted`, with the bold part in `ink`):
     1. **Add everyone's time zones.** Tap the map, or use search.
     2. **Slide the time bar** at the bottom to try different times.
     3. **Compare time zones** for a closer look.
     4. **Pick a time** and add it to your calendar.
  6. **Get started**: a full-width primary button, 52 px.
- **Behaviour:** Escape also closes it. `role="dialog"`, `aria-modal`, `aria-labelledby` the title. Tests that need a quiet first screen set `tf-intro-seen` before load (as today).

## States (empty, error, DST)

| State | What shows |
|---|---|
| No zones (only possible after Clear all) | The map with no highlights; hint "Tap the map or search to add time zones."; time bar unrated (bubble "7:00 PM EST"); Compare disabled; the primary button reads "Add time zone"; the Share button is hidden; picker "No zones yet" with the empty text; desktop empty notes. |
| One zone | As above, plus that zone's highlight and label; the Share button is shown; Compare shows one zone row plus an all-empty Everyone row and the one-zone note. |
| Two or more zones, no good time | No Best/OK brackets; a dotted grey "Least bad" bracket under each least-bad time; the bubble adds " · Least bad" near them; the Compare Everyone row has dotted pills on those hours; "Least bad times" rows. |
| Date not today | The date chip is filled `hi`; there is no now marker and no snap to now; every offset, code and slice representative is recomputed for that date. |
| DST dates | Codes follow the date (EDT in July, AEDT in December). A half-hour slot moves with its zone (NDT −2:30 in summer). A code not in force on the date is still searchable and says "Not in use on this date · GMT now (UTC+0)". Production must use the offset at the instant, so a meeting across a DST switch shows the right local times. |
| UTC−9 in June and similar | The slice is still pickable (Gambier, or `Etc/GMT+9` shown as "UTC−9"). |
| Clipboard blocked | Share shows the popover with the address and Copy link. Copy as text shows the toast "Copy blocked here; summary is in the .ics". |
| Shared link with an unknown zone | Unknown ids are dropped, and duplicates are removed. With fewer than 2 zones left, the link opens without `at`. |
| Zone already added | The toast "IST is already in"; nothing else changes. |
| Search with no match | The no-match line with examples. |

## Toasts

- Centred, fully rounded, padding 12 px 18 px, `hi` background, `hiInk` 900 text, shadow `0 10px 30px rgba(0,0,0,.3)`, `role="status"`.
- Position: phone `bottom: 240px + safe area`, above the dock; desktop 40 px.
- They show for 1.8 s, except "Cleared N zones · Undo", which shows for 4 s.

## Time model

- **The day belongs to the viewer** (ADR-0019, already built).
  - The reference day, midnight to midnight, is the **viewer's device zone** on the chosen date.
  - That zone and its code are used for: the time bar, the bubble, the hour labels, the Compare pills' x axis, Good times to meet titles, the Least bad titles and the aria-valuetext.
  - The viewer's zone does not have to be one of the meeting's zones.
- **Instant** = viewer's midnight on the date + minutes.
- **Each zone's local time** = its offset at that instant. The prototype samples offsets at noon of the date, which is a simplification; production should use the offset at the actual instant.
- **"Today"** is computed in the viewer's zone. The now marker and snap-to-now apply only when the date is today.
- **Meeting length is fixed at 30 minutes.** There is no control anywhere. A shared link's `len` is still read, for compatibility.
- **Snapping:**
  - Time bar and sun: 15 minutes, or now within 10 minutes (today only).
  - Compare bars: whole hours.

## Scoring

What the UI shows:

- **Hours:** awake (acceptable) 07:00–21:00 and work (preferred) 09:00–17:00 local, for every zone.
- **For each 15-minute start in the viewer's day:**
  - **eligible** = every zone's whole meeting is inside 07–21 local;
  - **Best** = eligible, and at least one zone has some minutes inside 09–17;
  - **OK** = eligible, with zero preferred minutes;
  - otherwise not rated (no word).
- **outside** = minutes outside 07–21, added up across all zones. It is used for Least bad.
- **The engine must use the SCHEDULER_SPEC comparator** (preferred minutes desc → max per-profile stretch asc → total stretch asc → earliest UTC) and diversify its candidates. Windows, brackets and the Everyone row are a presentation of its per-start ratings.
- **Worked example:** Mon 7 Dec 2026, viewer in EST, zones EST/PST/IST:
  - 10:00–10:30 AM EST is Best (bracket and window "10:00–10:30 AM EST");
  - 8:30–9:00 PM EST is OK (India Tue 7:00 AM);
  - everything else is unrated.
  - The phone screenshot `02-phone-dark.png` shows exactly this.

## Sky colours

**Palette B** maps a local hour to a colour, with linear RGB interpolation between stops. These values are in `tokens.json`.

```
0 #141B3D · 4.5 #1A2454 · 5.6 #25356F · 6.3 #4C64A8 · 6.8 #A9A2C9 · 7.3 #F3D27C · 8.3 #F8E2A2 · 9.5 #F3E6D6
10.4 #DCE6F3 · 12 #A9D3F2 · 14.5 #9CCAEE · 15.8 #DCE3F1 · 16.6 #F7D3A1 · 17.4 #F4A462
18.1 #E9725A · 18.9 #B4507F · 19.8 #6A4598 · 21 #34307A · 22.5 #1B2150 · 24 #141B3D
```

- **No green anywhere** (David: "the sky is never green"). Success is shown with `hi` and icons, not colour.
- **`vivid(c, lift = 0)`** is used for slice highlights and mini-globe slices:
  1. Convert to HSL.
  2. If saturation < 0.12, set hue to 0.58 (sky blue), so the pale 10 AM haze never turns green.
  3. Saturation becomes `min(1, s × 1.5 + 0.35)`.
  4. Lightness becomes `clamp(l + 0.08, 0.60, 0.74) + lift`.
- **Logo:** direction A, the served slice (12 slices with their own sky gradients, noon at the top). See [The logo and wordmark](#the-logo-and-wordmark), `app/icon.svg` and `LOGO_PIE`. The old sky wheel (`icons/logo-wheel.svg`, `logoWheel()`) is retired.

## Theme tokens

The full set is in `tokens.css` / `tokens.json`; the core values are:

| Token | Dark (default) | Light |
|---|---|---|
| bg | `#0D1530` | `#E8F1FB` |
| card | `#16224A` | `#FFFFFF` |
| card2 | `#1D2B5A` | `#F2F7FD` |
| pop (calendar menu and arrow) | `#1D2B5A` | `#FFFFFF` |
| ink | `#EAF1FF` | `#1D3557` |
| muted | `#A8B8D8` | `#4A6283` |
| line | `#2A3A6E` | `#D2E2F4` |
| accent (focus ring, search ring) | `#9CC2FF` | `#3D7BD9` |
| chip | `#22315F` | `#E8F1FB` |
| hi / hiInk (selected, Best, primary buttons) | `#FFFFFF` / `#0D1530` | `#1D3557` / `#FFFFFF` |
| badge / badge ink | `#3D7BD9` / `#FFFFFF` | same |
| empty (unrated pills, bad bubble) | `#22315F` | `#E1E8F2` |
| map ocean / land / coast | `#30477F` / `#101B3E` / `#C9DBFF` 1.8 | `#CFE2F7` / `#1D3557` / `#1D3557` 1.6 |
| map gutter | `#0D1530` | `#E8F1FB` |
| map tint opacity | 0.75 | 0.85 |
| map label / label strong | `#A8B8D8` / `#FFFFFF` | `#4A6283` / `#1D3557` |

- **Type:** **Nunito** 600–900 (ADR-0008). Every time that changes while you slide uses `font-variant-numeric: tabular-nums`.
- **Shapes:** soft and rounded. Cards 28 px radius, the intro 32 px, popovers 20 px, pills 999 px. Controls are at least 44 px tall.
- **Focus:** `:focus-visible` shows a 3 px `accent` outline with a 2 px offset (the time bar adds a 16 px radius).

## Motion

| What | Timing |
|---|---|
| Slice tint colour change | `fill .15s linear` |
| Sun turning | `transform .15s linear` (none while dragging) |
| "now" word fade | `opacity .25s ease` |
| Status message in / out | 0.25 s ease-out (opacity, 4 px rise) / 0.2 s fade |
| Brackets appearing (2nd zone) | opacity 0.35 s ease-out |
| Zone picker open / close | 0.24 s `cubic-bezier(.2,.8,.2,1)` scale 0.35→1 from the FAB, backdrop fade 0.2 s / 0.17 s ease-in |
| Compare open / close / spring back | 0.3 s `cubic-bezier(.2,.8,.2,1)` from `translateY(100%)` / 0.22 s `cubic-bezier(.4,0,1,1)` to 100% / 0.2 s ease-out |
| Intro in | 0.3 s `cubic-bezier(.2,.8,.2,1)` scale 0.35→1 |
| Calendar arrow in | opacity 0.16 s ease-out |
| Calendar frost in | opacity 0.18 s ease-out |
| Map label moves (FLIP) | `transform` 0.38 s `cubic-bezier(.2,.8,.2,1)` |
| Map label in / out | scale 0.4→1 and fade, 0.26 s / fade out 0.22 s |
| iPhone install sheet in | 0.28 s, 40 px rise and fade |

- `prefers-reduced-motion: reduce` turns every animation and transition off.
- **For the tint and sun transitions to run, those DOM nodes must persist across renders.** In React, keep `#tint` paths and the sun `<g>` as stable elements (stable keys) and change only their attributes and styles. Do not remount the map on every time change. The prototype does this by hand (`patchKeep`).
- Memoise the static map layers (land, gutters, codes).

## Accessibility

- **Map:**
  - `role="img"` with a label that names the time and the added zones: "Map seen from above the North Pole at 10:00 AM EST. Pie slices are hourly time zones, shaded like the sky there. Added: EST, PST, IST."
  - It is not the only way to add zones: search does everything the map does.
- **Sliders:** the time bar, the Compare bars and the sun are `role="slider"` with live aria-valuetext ("10:15 AM EST").
- **Status line and toasts:** `role="status"`.
- **Dialogs:** the picker, Compare and the intro are `role="dialog"` with `aria-modal`. Settings and share are `role="dialog"`. The calendar menu is `role="menu"`.
- **Labels:**
  - The FAB: "Time zones (3 added): search and add".
  - The remove buttons: "Remove {name}".
  - The Compare back button: "Back to the map".
- **Escape:** closes the intro or Compare; in the picker, it clears text, then closes.
- **Touch targets:** 44 px minimum everywhere except the 26–28 px × on desktop chips (mouse only).

## localStorage keys

| Key | Meaning |
|---|---|
| `tf-intro-seen` | `'1'` after Get started. The intro then no longer shows on load. |
| `tf-hint-gone` | `'1'` after the first map tap. The hint then never shows again. |
| theme | The app's existing stored theme preference (System / Light / Dark). |

Nothing else is stored, and nothing leaves the device except through the links the user opens.

## Copy deck (every user-facing string)

- **Header:**
  - "timezone pie" (wordmark).
  - Button labels: "Share link", "Settings".
- **Search:**
  - Placeholders: "Search: EST, Tokyo, India, +5:30" (phone picker), "Add another zone, city or country" (desktop).
  - Group headers: "Time zone codes", "Cities", "Countries".
  - Code and country rows: "Not in use on this date · GMT now (UTC+0)", "One zone · IST UTC+5:30", "5 zones on this date · pick one".
  - No match: "No match for "…". Try a city, a country, a code like CET, or an offset like +5:30."
- **Picker:**
  - "3 zones" / "1 zone" / "No zones yet", "Clear all", "Done".
  - Empty: "Type a code, a city or a country. You can add as many as you like."
- **Desktop panel:**
  - "Time zones", "Clear all", "Compare time zones".
  - Empty states: "Type a code, a city or a country, or click a slice on the map.", "Add another zone to see when it works for everyone.", "Add two or more zones to see when it works for everyone."
  - Chip suffix: "· your device".
- **Status line:**
  - Hints: "Tap the map to add or remove time zones." / "Tap the map or search to add time zones."
  - Probe: "IST · India · UTC+5:30".
  - Messages: "Added EST · Eastern · UTC−5", "Removed EST · Eastern".
- **Time bar:**
  - Bubble: "10:15 AM EST", " · Best", " · OK", " · Least bad".
  - Labels: "now", "12 AM", "6 AM", "noon", "6 PM", "12 AM", "10 AM" (the hour under the ball), "Best", "OK", "Least bad".
- **Map labels:** "EST 10:00 AM".
- **Buttons:** "Compare time zones", "Add to calendar", "Add time zone", "Get started", "Copy link".
- **Compare:**
  - "Compare time zones", "Everyone", "Best", "OK", "Least bad".
  - One zone: "Add another zone to see when it works for everyone."
- **Good times to meet:**
  - Headings: "Good times to meet", "Least bad times".
  - Line 2: "Best", "OK · everyone awake, nobody at work", " · any 30 min inside".
  - Least bad rows: "Around 8:00 PM EST", "3 hours outside 7 AM–9 PM, added up across everyone".
- **Calendar menu:** see the table under Add to calendar.
  - Toasts: "Summary copied", and "Copy blocked here; summary is in the .ics" when the copy fails.
- **Share fallback:** "Copy this link", "Copy link".
- **Toasts:** "Link copied", "Cleared 3 zones" + "Undo", "IST is already in".
- **Settings:** "Theme", "System", "Light", "Dark", "Install app", "About timezone pie".
- **App:** see [Copy (name and app)](#copy-name-and-app).
- **Intro:** see First-visit intro.
- **Unit words:** "1 hour", "3 hours", "1 hour 30 min", "45 min". The en dash "–" is used in ranges; "−" is the minus in offsets.

## Decisions that must not regress

- No green, anywhere.
- No night shading. The sky tint and the sun carry the day.
- The map never turns. Only the colours and the sun move.
- Labels, pills and bubbles never change size while you slide: fixed widths and tabular digits.
- Nothing jumps when zones are added or removed: fixed heights for the status line, the time bar and the button row.
- No "someone's asleep", no "too early / too late" line, no Now chip, no length picker.
- One hour pill outlined in Compare, never a half pill.
- A quick tap on the map never flashes text.
- Tapping outside a popover only closes it.
- Times are in the viewer's zone. The share link anchors on the first zone.
- No country borders and no favoured countries on the map.
- Map labels never overlap each other; times always say AM/PM.
- The name is always lower case: "timezone pie".
- No install banners, no update toasts, no home-screen shortcuts.

## Acceptance checks (suggested e2e)

Each line is something the prototype does that a test can pin. Pin the clock and the `timezoneId`.

1. **First load** (no storage, viewer EST, 2026-12-12 19:00): the intro shows. After Get started: one zone (EST, "· your device"), the bubble reads "7:00 PM EST", "now" is hidden under the ball, Compare is disabled, and the primary button reads "Add time zone".
2. **`#demo`** (or the same zones by link) at 10:00 AM EST:
   - the bubble reads "10:00 AM EST · Best";
   - there is a Best bracket under 10:00 and a dotted OK bracket under 8:30 PM;
   - map labels read "EST 10:00 AM", "PST 7:00 AM" and "IST 8:30 PM", and none overlap.
3. **Dragging the bar** to within 10 min of now snaps to now exactly; elsewhere it snaps to 15 min. On a date other than today there is no now marker and no snap to now.
4. **Dragging the sun** a quarter turn moves the time by about 6 hours. While dragging, the sun has no transition.
5. **Tapping a slice** adds that zone. Tapping it again removes it. A quick tap shows no name in the status line. After the first tap the hint is gone, and stays gone after reload.
6. **Tapping India's slice** (82.5°) adds IST, not PKT or BST.
7. **Compare** shows one block per zone plus Everyone, and one outlined pill per row. Dragging picks whole hours. Dragging the top down past 90 px closes it. With 10 zones the page scrolls and the rows keep their height.
8. **Add to calendar** opens the menu with its arrow over the middle of the button. On a 360 px phone it does not overflow the screen. Google's URL has `text=Meeting` and the description lines. Outlook's body contains `%3Cbr%3E`.
9. **Share** copies a link with `at` in the first zone's wall time. Opening that link with `timezoneId: Asia/Tokyo` shows 12:00 AM JST on Dec 8 (see Share).
10. **Settings** has only Theme and About. Tapping outside closes it without adding a zone.
11. **At 1440 × 900:**
    - the desktop layout is used;
    - typing "tok" and pressing Enter adds Tokyo and keeps focus in the box;
    - a mouse drag on the time bar updates the Compare bars;
    - no search FAB or picker is shown.
    - At 979 px the phone layout is used.
12. **No layout shift** when the second zone is added: the map's bounding box is unchanged.
13. **Labels:** with the twelve zones of `18-phone-twelve-zones.png` on a 390 px phone, no two label boxes intersect. Adding a zone next to existing ones moves them to new spots without overlap; removing it brings them back to the same spots as before.
14. **Compare** with 2+ zones shows the hour labels both above and below; with 1 zone only above. An OK hour on the Everyone row has the diagonal pattern.
15. **Add to calendar** shows the frost behind the menu; a tap on the frost closes it without changing anything else.

## Prototype code map

Use this to find any behaviour in `prototype/src.html`.

| Area | Functions / ids |
|---|---|
| Projection, sun | `rLat`, `pt`, `sector`, `rsector`, `sun` |
| Sky colours, highlights | `SKY_B`, `sky`, `bright` (= vivid) |
| Zone catalogue, offsets, codes | `ZONES`, `CITIES`, `COUNTRIES`, `offsetMin`, `codeAt`, `fmtOff`, `fmtTime`, `clock` |
| Viewer's day | `S.dev`, `dayStartUTC`, `refOff`, `refCode`, `localMin`, `instant`, `isToday`, `nowTod` |
| Scoring | `evalStart`, `allStarts`, `windows`, `bestWindows`, `onGrid`, `leastBad`, `hourRating` |
| Map | `slots`, `slotAtLon`, `repZoneForOffset`, `mapSVG`, `mapOffAt`, `toggleOff`, `setFromSun` |
| Time bar | `beadsInner`, `beadsHTML`, `setFromBeads`, `snapStart` |
| Compare | `zonesDayInner`, `zonesDayHTML`, `fullDay`, `closeFull` |
| Good times to meet | `bestHTML`, `rangeText`, `fmtDur` |
| Search and picker | `search`, `scoreText`, `searchBlock`, `zonesOverlay`, `openSearch`, `closeSearch` |
| Desktop | `desk`, `deskHTML`, `chipsHTML` |
| Header, settings, share | `header`, `shareURL`, `copyLink` |
| Calendar | `calMenu`, `calBtn`, `calLinks`, `summary`, `downloadIcs`, `copySummary` |
| Intro, status, date | `introHTML`, `statusLine`, `flashMsg`, `dateChip` |
| Map labels (round 22) | `settleLabels`, `animateLabels`, `LAB` |
| Frosted calendar | `calOverlay`, `S.calRect` |
| App (PWA) states | `canInstall`, `iosSheet`, `S.pwa`, the `#…+pwa-*` hashes in `init` |
| Live redraw | `renderLive`, `patchMap`, `patchKeep`, `syncNode` |
| Startup, links | `init` (end of file) |

**Dead code in the prototype:** these are left over from earlier rounds and are never shown. Do not port them.

- `trayHTML`, `moreList`, `fitTray` (zone tray)
- `answerCard`, `answerHead`, `headline`, `miniDisc`, `mapSheet` (results screen)
- `barsSVG`, `barGeom`, `barMin`, `onDrag` (old day bars)
- `lanesHTML`, `lanesInner`, `viewSeg` (bead lanes)
- `answerLine`, `sheetAns`, `rangesHTML` (answer line)
- `goLined` and the `S.view` / `S.layout` switches
- `nightPath` (night is off)
- the sky ring branch in `mapSVG` (never drawn)
- the desktop hover tooltip (`#tip`, never shown)
- `QUICK` (Quick add)
- `SKY_A` (`#demo-skya`), `logoWheel` (old logo)
- the `data-mark` / `data-xview` / `data-gran` handlers

## Prototype simplifications (do not copy into production)

- Offsets come from the browser's `Intl` data and are sampled once at noon of the date. Production uses the pinned tzdb provider and the offset at the actual instant (TECHNICAL_SPEC).
- The zone, city and country catalogue is a small hand-made list, and codes come from a hand-made std/dst table. Use the app's catalogue.
- The ranking is simplified (see Scoring).
- The .ics is copied to the clipboard instead of downloaded.
- The whole app re-renders from string templates, with hand-written DOM patching for the transitions. Use React components with stable keys.
- The map geometry is precomputed for this projection.

## Open questions (small; the design does not wait on them)

| # | Question | Prototype now | Suggested default |
|---|---|---|---|
| O1 | Keep the app's "Opened from a shared link" banner? | Not shown | Keep it, one line, dismissible. It is a privacy reassurance and is already built. |
| O2 | Keep the South Pole map option (ADR-0014) anywhere now that Settings is only Theme? | Not shown | Keep the code; no control. |
| O3 | Should the first screen show the current time? (open since round 10) | Yes, quietly (now marker, live tint) | As built |
| O4 | Named teams with their own hours (PRODUCT_SPEC P0) | Not designed | Next design round |

## How to keep this file current

This file describes the final design only. If David changes something:

1. Update the section it belongs to and the work list.
2. Add a line to the decisions log in `HISTORY.md`.
3. Republish the prototype in place (`prototype/index.html`, and the live artifact).
4. Sync the claude.ai project doc `claude/time-finder-design-handoff.md`.
