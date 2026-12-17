# Time Finder: design history (rounds 1–20)

> **This is history, not the spec.** The final design is in [`README.md`](README.md). This file is the handoff as it stood at the end of round 20: each round's changes, the decisions log and the old open questions, kept so you can see why something is the way it is. Where it disagrees with `README.md`, `README.md` wins. Links in it to `prototype/index.html` meant the rounds 10–11 prototype, which is now `explorations/round10-11.html`.


Last updated: 2026-12-12 (round 20). Owner: David. Repo: `dbirks/time-finder` (specs in `docs/`).

This file is the living handoff. It records what the UI should look like and how it should behave, as decided so far in the design sessions. Where it differs from `docs/DESIGN_BRIEF.md` or `docs/PRODUCT_SPEC.md`, the difference is called out and marked as a design decision. The scheduling semantics in `docs/SCHEDULER_SPEC.md` still rule.

## Links

- **Round 20 prototype (newest, start here; phone and desktop):** https://claude.ai/artifact/F7kAfBxJL3Fy3NVgb4iTgP. Below 980 px wide it is the round-19 phone design; at 980 px and up it switches to the desktop layout (resize the window to see both). Same hashes (`#intro`, `#demo`). Committed as `explorations/round20.html`.
- **Round 19 phone prototype:** https://claude.ai/artifact/NzK3QXZg6j1Ttz3r4eq4N6. Same hashes (`#intro`, `#demo`). Committed as `explorations/round19.html`.
- **Round 18 phone prototype:** https://claude.ai/artifact/A5TZA6V3EqLvHYhuVGY2zw. Same hashes (`#intro`, `#demo`). Committed as `explorations/round18.html`.
- **Round 17 phone prototype:** https://claude.ai/artifact/S4d7PvjKNiE6uiHpz2cLPD. Same hashes as round 16 (`#intro`, `#demo`). Committed as `explorations/round17.html`.
- **Round 16 phone prototype:** https://claude.ai/artifact/AvmmcCzmG2VyqaFqyHMWrz. Shows the first-visit intro once (append `#intro` to force it, `#demo` to skip it and load the PST/EST/IST example). Committed as `explorations/round16.html`.
- **One-screen phone prototype (round 15):** https://claude.ai/artifact/2Bg8Ew1tB7MzAgScQDWMtJ. Phone only. Append `#demo` for the Mon 7 Dec 2026 PST/EST/IST example. Committed as `explorations/one-screen.html`.
- **Sky beads phone prototype (round 14):** https://claude.ai/artifact/6kSt1gK6ugB5XHNipnB2aJ. Phone only. The switch at the top picks where the beads live (A / B / C, see Sky beads). Append `#demo-a`, `#demo-b` or `#demo-c` for the Mon 7 Dec 2026 PST/EST/IST example; `#a`/`#b`/`#c` start from your own zone. Committed as `explorations/sky-beads.html`.
- **Working prototype (rounds 10–11, phone and desktop):** https://claude.ai/artifact/WdPrLDkA3SScDkQmkFPNvS
  - Append `#demo-lined` to jump to the Mon 7 Dec 2026 PST/EST/IST example in the timeline view, or `#demo` for the same zones on the add screen.
  - Shared links (`?zones=…`, see Sharing) work when the file is opened locally; the claude.ai host only passes plain `#name` hashes.
  - Single self-contained HTML file (also committed here as `prototype/index.html`). It is a reference for look, flow and behaviour, not production code.
- **Design canvas (all rounds):** https://claude.ai/artifact/6CMazr6Q16mocKHcKSHQbH
  - Round 6 = current visual direction (landing, lined up, phone, details).
  - Round 7 = decisions Q1–Q7 (answered in round 8, see the log).
  - Round 8 = phone map ideas, slice highlight v2, share link, hours / half hours (answered in round 9).
  - Round 9 = prototype state at round 9 (implemented in the app as ADR-0012, then changed by ADR-0013).
  - Round 10 = simpler phone, Add to calendar, logo options, questions.
  - Round 11 = clean-up from David's notes on round 10, sky colours A/B, gradient-wheel logo. Page `round11`.
  - Round 12 = five ways to put a day slider at the bottom of the phone (sun arc, gradient rail, mini lanes, day wheel, horizon), with the globe turning as you slide. Page `round12`; live version: https://claude.ai/artifact/Md3zz4HZqWrqYwHTcQPgbm (`explorations/day-slider.html`). Exploration only, not yet a decision.
  - Round 13 = "one bar, one ball": David's single horizontal bar with dots (bigger at midnight, 6 AM, noon, 6 PM) in seven variants, A–D his idea and E–G alternatives. The map stays fixed and only the night shadow moves. Page `round13`; live version: https://claude.ai/artifact/6RKjGoqg3JaNCTGTMzXtHw (`explorations/bar-and-ball.html`). Exploration only.
  - Round 14 = David picked **B · Sky beads**; three ways to fit them into the real phone flow. Page `round14`.
  - Round 15 = one screen: search takes over the screen, no zone tray, no length picker, date chip, pull-up panel with everyone's beads. Page `round15`.
  - Round 16 = not a drawer: page-level bottom, round search button, intro, share copies at once, Best/OK styles, full-screen Everyone's day. Page `round16`.
  - Round 17 = polish: intro wording, trash icons, calmer map taps, half-hour labels, no layout jump, Compare time zones with drag to close. Page `round17`.
  - Round 18 = calmer: fixed 30 min, intro leads with the purpose, no night shading, settings = theme, no answer line, date chip top left, quiet now, gliding sun, brackets + Least bad, labels that dodge. Page `round18`.
  - Round 19 = grab the sun: drag the sun, snappier motion, now above its pointer, Least bad everywhere, hint fades after the first tap, Compare scrolls, calendar text. Page `round19`.
  - Round 20 = desktop: the one-screen design on a wide screen. Page `round20`.
  - Append `#demo-skya` or `#demo-lined-skya` to the prototype to see the round-10 sky colours for comparison.

## Files in this folder

| Path | What it is |
|---|---|
| `README.md` | This handoff. Kept in sync with the copy in the claude.ai "dev" project (`claude/time-finder-design-handoff.md`). |
| `prototype/index.html` | The working prototype, one self-contained page. Open it directly in a browser; add `#demo` or `#demo-lined` for the example. |
| `prototype/src.html` | Same page with `__LAND__` in place of the map path. Edit this, then run `python3 prototype/build_prototype.py`. |
| `prototype/screenshots/` | Round 10 set: 01–07 desktop (start, hover, search "ist", results, half hours, calendar menu, settings); 08–15 phone (empty, added, dragging on IST, results, results scrolled, calendar menu, map sheet, light theme); 16–22 round 11 (seven zones with "+3", the all-zones list, no great time, least-bad list, old palette on phone, old and new palette on the bars). Older rounds' shots are in git history. |
| `tokens.css`, `tokens.json` | Editable colour, sky-gradient, type and size tokens (dark default, light via `[data-theme="light"]`). |
| `icons/*.svg` | Original 24px stroke icons used by the prototype (`currentColor`). Round 9: `ok-tilde.svg` replaces `ok-shrug.svg`; `share-link.svg` added. Round 11: `logo-wheel.svg` (the logo). Round 10: `logo-a.svg` (superseded) plus `calendar.svg`, `copy.svg`, `download.svg`, `back.svg`. |
| `map/land-polar.json` | Baked land path and projection parameters for the polar map. |
| `map/build-polar-land.cjs`, `map/package.json` | Reference tooling that regenerates `land-polar.json` (`npm install && node build-polar-land.cjs`). Pinned d3-geo, d3-shape, topojson-client, topojson-simplify, world-atlas. |
| `explorations/day-slider.html` | Round 12 exploration: five live phone mockups of a bottom day slider; "Globe turns" rotates the map so the subsolar longitude stays at the top (rotate by `sunLon − 180°`, labels kept upright); "Shadow moves" keeps north fixed. `day-slider.src.html` has `__HELPERS__`/`__LAND__` placeholders. |
| `explorations/bar-and-ball.html` | Round 13 exploration: seven live phone mockups of a single dotted day bar at the bottom (A dot track, B sky beads, C pick up the meeting, D dots that rate, E ball stays and the day moves, F everyone's clock, G stretch to set the length). "Shadow moves" is the default; "Globe turns" is kept as a switch for comparison. Map labels are fixed width with tabular figures so they do not jiggle while the time changes. `bar-and-ball.src.html` has the same placeholders. |
| `explorations/sky-beads.html` | Round 14 working phone prototype: the round-10/11 prototype with the sky beads added, phone layout only, layout switch A/B/C at the top. `sky-beads.src.html` has `__LAND__` in place of the map path (build like `prototype/`). Screenshots in `prototype/screenshots/round14/`. |
| `explorations/one-screen.html` | Round 15 working phone prototype (the current direction for phone): one screen, full-screen zone picker, pull-up panel. `one-screen.src.html` has `__LAND__` in place of the map path. Screenshots in `prototype/screenshots/round15/`. |
| `explorations/round16.html` | Round 16 working phone prototype (current direction for phone). `round16.src.html` has `__LAND__` in place of the map path. Screenshots in `prototype/screenshots/round16/`. |
| `explorations/round17.html` | Round 17 working phone prototype (current direction for phone). `round17.src.html` has `__LAND__` in place of the map path. Screenshots in `prototype/screenshots/round17/`. |
| `explorations/round18.html` | Round 18 working phone prototype (current direction for phone). `round18.src.html` has `__LAND__` in place of the map path. Screenshots in `prototype/screenshots/round18/`. |
| `explorations/round19.html` | Round 19 working phone prototype (current direction for phone). `round19.src.html` has `__LAND__` in place of the map path. Screenshots in `prototype/screenshots/round19/`. |
| `explorations/round20.html` | Round 20 working prototype: phone (round 19) below 980 px, desktop layout above. `round20.src.html` has `__LAND__` in place of the map path. Screenshots in `prototype/screenshots/round20/`. |
| `canvas-generators/` | The scripts that produced the design-canvas boards (rounds 1–20). Reference only: paths are hard-coded to the design session's workspace. |

Everything under `design/handoff/` is reference material: it is ignored by Prettier (`design/` already is) and by ESLint, and it is not part of the pnpm workspace. Data credit: Natural Earth (public domain) via the `world-atlas` package (ISC).

## Round 20: desktop (current best guess for wide screens)

David: the phone design is set ("I think we've got it set"); show the desktop. At **980 px and wider** the same one-screen app lays out side by side. Below 980 px it is exactly the phone design. This replaces the round-10/11 desktop layout (open question W).

- **Header** (64 px): logo + "Time Finder" on the left; Share and Settings on the right. No search button in the header.
- **Left: map and time.**
  - The date chip sits at the top left of the map area (same quiet style as the phone).
  - The map disc fills the remaining height: the same disc as the phone, with codes, white labels that dodge each other, and the sun just outside the rim that you can drag.
  - The one-line status line sits under the map.
  - The **time bar** is centred under the map at up to 500 px wide (the phone's 362-unit drawing scaled about 1.4×). Same behaviour: drag or click, 15-minute snaps, snaps to now, brackets, keyboard. After a mouse drag it does not show a focus ring.
- **Right: a panel** (380–440 px wide, card colour, 28 px corners) that scrolls on its own. Everything the phone hides behind the search button and the Compare page is visible at once:
  1. "Time zones" with a count badge (white on `#3D7BD9`) and **Clear all** (trash).
  2. The **search box** with its results dropping down under it (the round-10 dropdown, not the full-screen picker). Picking a result keeps the box focused, so you can type the next one.
  3. The zones as **chips** (mini globe, code, name, ×), wrapping.
  4. **Compare time zones:** the same per-zone bars as the phone's Compare page (one hour pill highlighted, Everyone row with Best / OK / Least bad), always visible.
  5. **When it works** (or Least bad times), with soft shadows on the rows.
  6. **Add to calendar**, pinned to the bottom of the panel; its menu opens above it. With fewer than two zones the button reads "Add time zone" and focuses the search box.
- No zone picker overlay, no Compare button and no full-screen Compare on desktop. The intro card, the settings popover, the share copy and the toasts work the same.
- **Sun timing (both layouts):** the sun now turns with the same 0.15 s linear timing as the slice colours, so it keeps step with them (David: it should follow the animations more closely).

## Round 19 changes (phone; read with rounds 18–15 below)

- **Intro:**
  - "Time Finder", then "Find a good time to meet with your team." (lead), then "A top-down view of the world, with the time zones spread out like slices of a pie."
  - Steps: 1 Add everyone's time zones. Tap the map, or use search. · 2 Slide the time bar at the bottom to try different times. · 3 Compare time zones for a closer look. · 4 Pick a time and add it to your calendar.
- **Grab the sun.** The sun is a second way to change the time: drag it round the map.
  - The pointer's angle round the centre gives the longitude where it should be noon. The time moves by the difference from the sun's current longitude (15° = 1 hour, east = earlier), wrapped within the day.
  - It snaps to 15 minutes, or onto now within 10 minutes of it.
  - Hit area: a 34-unit circle round the sun. While dragging, the sun follows the finger with no transition.
- **Snappier motion:** the sun's glide is 0.18 s and the tint fade 0.15 s (were 0.4 s and 0.35 s).
- **Now:** the word "now" sits **above** its small pointer. It fades out (0.25 s) while the ball is within 26 units, and fades back in. The marker group is kept between redraws so the fade runs. The time bar is 110 units tall (beads at y 56).
- **Bubble words:** only Best, OK or Least bad. **"someone's asleep" is gone** everywhere (time bar and Compare's Everyone row): a bad time just shows the time.
- **Every least-bad time is labelled "Least bad"** (labels are pushed apart so they never overlap).
- **Hint:** "Tap the map to add or remove time zones." (or "Tap the map or search to add time zones." with fewer than two). After the first tap on the map it fades out for good; it is remembered in `localStorage` (`tf-hint-gone`). Added/Removed messages still show for 2 s.
- **Softer chrome:**
  - Date chip: 55% card colour with a thin line and no shadow.
  - Search button: a soft 6 px halo in the page colour, plus its shadow.
  - Compare time zones and Add to calendar: a soft shadow. Compare's When it works / Least bad rows: a soft shadow.
- **Compare time zones:**
  - The Everyone row marks the least-bad hours with dotted pills when nothing is Best or OK, with "Least bad" on the right when the chosen time is one of them.
  - No "+1" after a zone's time.
  - Rows never shrink: with many zones the page scrolls (`flex-shrink: 0` on the page's children).
- **Calendar event:**
  - Title "Meeting".
  - Description, one line each: "Monday, December 7, 30 minutes", a blank line, one line per zone ("4:55 PM  EST · Eastern", plus " (next day)" / " (day before)" where it applies), a blank line, "Planned with Time Finder". No colons.
  - Google gets real line breaks. Outlook's compose link gets `<br>` between lines, because its body is read as HTML. The .ics and Copy as text use the same text.

## Round 18 changes (read with rounds 17, 16 and 15 below)

- **Meeting length is fixed at 30 minutes** (David: "not overwhelmed with decisions that don't matter"). There is no length control anywhere. Share links still carry `len=30`.
- **Intro.**
  - Lead (21 px, 900): "Find a good time to meet with your team, wherever you all are."
  - Under it (16 px, muted): "A top-down view of the world, with the time zones spread out like slices of a pie."
  - Steps:
    1. **Add everyone's time zones.** Tap the map, or use search.
    2. **Slide the time bar** at the bottom to try different times.
    3. **Compare time zones** for a closer look at everyone's day.
    4. **Pick a time** and add it to your calendar.
  - It still shows on the first visit only (Settings › About opens it again).
- **No night shading** on the map (David: distracting, does not help). The sky tint per slice stays.
- **Settings is just Theme** (System / Light / Dark) plus the "About Time Finder" link. The night toggle, the Best/OK style switch and the awake/work hours note are gone.
- **Tapping anywhere outside an open popover** (Settings, the share fallback, the calendar menu) closes it and does nothing else: the tap does not also add a zone or move the time.
- **No answer row.** The line with "Best ›", "JST 6:15 AM too early" etc. is removed from the main screen and from Compare. The bubble on the time bar already says Best / OK / someone's asleep / Least bad, and the brackets show where the good times are.
- **Date chip at the top left of the map area** (40 px pill, card colour with a shadow; hi colour when it is not today), mirroring the search button at the top right. Compare keeps its own date chip in the top bar.
- **Bottom of the main screen:** only the time bar, then Compare time zones + Add to calendar / Add time zone.
- **Now:**
  - No Now button. A small grey pointer (label colour) above the time bar marks the current time, with the word "now" (10.5 px, 800, grey) beside it. The word hides while the ball is within 30 units of it.
  - While dragging, the ball **snaps onto now** when the finger is within 10 minutes of it. The time then shows to the minute ("4:41 PM EST"); otherwise it snaps to 15 minutes. Tapping the pointer also goes to now.
  - The app opens at the exact current time.
- **The sun** sits just outside the rim (centre at R + 30, radius 13, short rays). It is drawn once and turned with `transform: rotate()`, so a CSS transition (0.4 s) **glides it round** as the time changes. Each slice's sky tint fades to its new colour (0.35 s).
  - To make that possible, the live map is patched in place while dragging rather than replaced: the tint group and the sun group are kept and updated, and everything else is redrawn.
  - Unwrap the rotation (add or subtract 360°) so it never spins the long way round.
  - Phone map viewBox `10 10 780 780` so the sun fits.
- **Brackets under the time bar** (the only Best/OK style now):
  - They span the good **start** times (not start + length), so neighbouring windows never overlap. Each is at least 24 units wide. Where two meet, both are cut at the midpoint with a 5-unit gap.
  - Labels are pushed apart left to right (at least 8 units between them), so "OK" and "Best" never squash together.
  - Best = solid 2.4 px. OK = **dotted** (round caps, dash `0.1 5`, 2.8 px).
  - **Least bad:** when no time is Best or OK, the least-bad times get dotted grey brackets (label colour). Only the least bad of them is labelled "Least bad", and the bubble says "· Least bad" there instead of "someone's asleep".
- **Map labels dodge each other.** Each added zone's pill ("EST 4:41p") tries 0.64R, then 0.79R, 0.49R, 0.9R and 0.38R along its own slice, and takes the first spot that does not overlap a pill already placed (zones in offset order). Neighbours such as EST and CST, or IST and PKT, end up one further in and one further out.
- **Search:** mini globes a touch bigger (42 px in results, 44 px in the zone list).

## Round 17 changes (read with rounds 16 and 15 below)

- **Words.**
  - Intro lead: "A top-down view of the world, with the time zones spread out like slices of a pie, to help you find a good time to meet with anyone around the world."
  - Intro steps: "**Add everyone's time zones.** Tap the map, or use search." · "**Slide the time bar** at the bottom to try different times." · "**Pick a good time** and add it to your calendar."
  - The "Nothing you enter leaves your device…" line is gone.
  - The bottom control is called **the time bar** in user-facing text and its aria-label, never "beads"; "sky beads" stays as the design name.
- **Bottom buttons:** **Compare time zones** (rows icon; greyed out at 42% and disabled until there are two zones) and, next to it, **Add to calendar**, or **Add time zone** (search icon) with fewer than two zones. The buttons share the row equally, at 14.5 px text with an 18 px icon, and fit at 360 px wide.
- **Nothing jumps.** The time bar is always 104 units tall (room for the brackets is kept even before they appear), the answer row is always one line and the button row always has two buttons. Adding the second zone changes content, not layout. New Best/OK marks fade in (0.35 s), and status messages slide in (0.25 s). Honour `prefers-reduced-motion`.
- **Calmer map taps.**
  - A quick tap no longer flashes the zone's name: the probe highlight shows at once, but the name appears in the status line only if the finger stays down for 250 ms or moves onto another slice.
  - The name line drops "now" and "lift to add/remove": "IST · India · UTC+5:30".
  - "Added …" / "Removed …" messages fade out after 2 s, and the idle hint comes back.
- **All half-hour zones are labelled** on the map: NST, IRST, AFT, IST, MMT, ACST/ACDT (only a handful). They are drawn at 0.82 × code size and further in (R − 3.3 × code size) than the hour codes, on the gutter between their two hour slices.
- **Search picker:** each zone row ends with a **trash can**, so the × at the top only means close. The **Quick add** chips are removed.
- **Badge:** white number on `#3D7BD9` (was navy on light blue).
- **Compare time zones** (was Everyone's day):
  - Title "Compare time zones". **Bars only**: the Bars/Beads switch is gone.
  - A grab bar sits at the top. **Drag the top down**: the page follows the finger, and past 90 px it slides away (0.22 s); otherwise it springs back.
  - The chevron and Escape close it with the same slide.
- **Date chip:** on touch screens the phone's own picker opens. The extra `showPicker()` call now runs only for a mouse, because it made a second tap misbehave.
- **Bug fixed:** in round 16 the time bar did not move when dragged (a line that set the time had been swallowed by a code comment). The time bar, the bars and Now all work again.

## Round 16 changes to the one screen (read with the round 15 section below)

- **The bottom is not a drawer.** David: a permanently slid-up drawer is counterintuitive. The bottom area now sits directly on the page. There is no card background, no rounded top and no grab handle, and the bead row has no card behind it either. It holds:
  1. The answer row and the date chip.
  2. The beads.
  3. Two buttons side by side: **Everyone's day** (secondary, card colour, a "rows" icon) and **Add to calendar** (primary). With no zones there is only "Add time zones".
  - A swipe up on the answer row still opens Everyone's day, but nothing on screen looks pullable.
- **Everyone's day is a full screen.** It slides up over the map (0.28 s), on the page background.
  - Top bar: a round **chevron-down** button (back to the map), the title "Everyone's day" and the date chip. The top bar is sticky; a swipe down on it, or Escape, goes back.
  - Below that: the answer row, then "3 zones · EST day" with the **Bars | Beads** switch, the chosen view and When it works. **Add to calendar** is sticky at the bottom.
- **One hour pill at a time in Bars.** The meeting outline is always exactly one hour pill (the hour that contains the start). Dragging on the bars picks the whole hour under the finger, so the start snaps to :00. Arrow keys move ±1 hour. The beads keep 15-minute steps; a :15 start shows the outline on its hour.
- **Search is a round button under the header.** It is no longer in the nav bar: a 56 px circle, filled hi colour with a dark shadow, at the top right of the map area, with the count badge. David wanted it to read as "search for time zones". The picker grows out of it (transform origin at the button). The header keeps logo, title, Share and Settings.
- **First-visit intro.** On the first visit a centred card sits over frosted glass:
  - The logo wheel (92 px), "Time Finder", and "A top-down view of the world, coloured like the sky at each place's time of day, to help you find a good time to meet."
  - Three steps: add everyone's time zones (tap the map, or use search); slide the beads to try a time; pick a good time and add it to your calendar.
  - "Nothing you enter leaves your device. Find this again under Settings › About." and a **Get started** button.
  - It is remembered in `localStorage` (`tf-intro-seen`) when available. **Settings › About Time Finder** opens it again.
- **Share copies at once.** Tapping the link button copies the share link and shows the toast "Link copied". The popover appears only if the browser blocks the clipboard. It is titled "Copy this link" and shows the address and a Copy button, without the explanatory text ("No time picked yet…", "Edit the address by hand…").
- **Best and OK on the beads: three styles** to compare, switched in Settings ("Best and OK on the beads"):
  - **Brackets** (default, David's idea): under each good window a bracket (2.4 px, hi colour; dashed for OK) labelled "Best" or "OK" (12 px, 900). Windows shorter than 28 units get a 28-unit bracket centred on them. Hour labels move down (row height 104 instead of 88).
  - **Band:** a soft capsule behind the beads of each window: Best = hi colour at 20% with a solid outline, OK = dashed outline only.
  - **Dots:** round 15's dot or ring under each hour.
- Status line hint with zones: "Tap or drag on the map to add or remove zones." (shorter, no ellipsis).

## Product flow on phone (round 15: one screen; the bottom panel and search button changed in round 16)

David chose layout B from round 14 and simplified it: the app is **one screen** on phone. No results page, no zone tray, no length picker.

1. **Header** (56 px): logo + "Time Finder", then three round buttons: **Search** (filled hi colour, with a **count badge** of the zones added, e.g. "3"), Share and Settings.
2. **Map** fills the space between the header and the bottom panel (start-screen map rules, see The map). It shows the chosen time, not "now": tint, night shadow, rim sun and the "EST 10:15a" labels all follow the beads. Tap or drag on the map still adds and removes zones. The one-line status line stays under the map for map feedback ("Added GMT · UK").
3. **Bottom panel** (card colour, 28 px top corners):
   - A grab handle at the top. Tap it, or swipe up on the handle or the answer row, to expand; tap the dimmed map, the handle, or swipe down to collapse.
   - **Answer row:** with two or more zones, "👍 **Best** 10:00–10:30 AM EST" inside a good window (tilde + **OK** for OK windows), or who is out of hours ("**JST** 9:15 PM too late +1"), plus a **Best ›** / **Least bad ›** link that jumps the ball. One line, ellipsis. With fewer zones: "Add one more zone to find a time".
   - **Date chip** at the right of the answer row: calendar icon + "Today", or "Jun 15" (with the year when it is not this year), filled hi colour when it is not today. The whole chip is the date input, so a tap opens the native date picker.
   - **Sky beads** (see Sky beads), rated once there are two zones.
   - Main button: **Add to calendar** (menu as in round 10) with two or more zones; otherwise "Add time zones" / "Add another zone", which opens the zone picker.
4. **Expanded panel: everyone's day.** The panel slides up to 112 px from the top, over a dim scrim; its content scrolls, with the handle and the button sticky.
   - The same answer row and date chip, then **"Everyone's day"** with a small **Bars | Beads** switch (Bars by default).
   - **Bars (the multi-zone view, David: "when sliding it up, we need the multi time zone view to show"):** one block per zone, full width.
     - A label line: code (15, 900), then name · offset (12, muted, cut at 20 characters), and on the right the zone's time at the chosen moment ("8:30 PM", tabular, "+1" / "−1" when it is another day there).
     - Under it, 24 rounded hour pills (26 tall, rx 7), shaded from one gradient of that zone's local sky.
     - An **Everyone** row at the bottom: solid pill = Best, outlined = OK, empty otherwise, with "Best" / "OK" / "someone's asleep" on the right.
     - The meeting is a rounded outline (2.6, ink) on every row, covering the whole hour pills it touches, so it sits centred on them.
     - Drag or tap anywhere to move the time: same snapping, keyboard and live-redraw rules as the beads. Geometry: viewBox 362 wide, x = 6 to 356, rows 58 tall.
   - **Beads:** the bead lanes, one string of 25 beads per zone, each bead in **that zone's own sky colour** at that reference hour.
     - Left column: code (14, 900) and its local time ("8:30p", tabular).
     - An **All** row with a rating pill per hour (solid = Best, outlined = OK, a faint dot otherwise), hour labels on top, and the meeting as a rounded frame across all rows.
     - Geometry: lanes from x = 64 to 352, rows 36 tall.
   - Below: **When it works** (the round-10 windows list, or Least bad times).
5. **Zone picker (search takes over):** tapping Search grows a full-screen layer out of the button (scale from the button's corner, 0.24 s) over **frosted glass**: `backdrop-filter: blur(18px) saturate(1.3)` on navy at 58% (light theme: pale blue at 62%).
   - At the top: the search box (56 px, same rules as before) and a round × button (Done).
   - With an empty query:
     - "3 zones" with a **Clear all** button (trash icon + words; toast with Undo).
     - A list of the zones: mini globe, code, name · offset, the zone's time at the chosen moment, and a round × (an SVG icon centred in a 36 px circle, which fixes David's note that the × sat low).
     - **Quick add** chips for common zones not yet added (EST, PST, GMT, CET, IST, JST, AEDT, BRT): code in bold and the place name small, both vertically centred in the 40 px pill.
   - While typing: the grouped results inline (not a dropdown).
   - **Picking a result adds it and clears the box for the next one; the picker stays open** until Done, ×, Escape with an empty box, or Enter with an empty box. Closing shrinks it back into the button (0.17 s), and the badge shows the new count.
6. **Meeting length:** the picker is gone (David: a 15- vs 45-minute meeting barely changes the answer). The prototype uses a fixed 30 minutes. Keep `len` in share links for compatibility. Whether to keep a length setting anywhere (e.g. in Settings) is open (question M).

Desktop is not redesigned yet; the round-10/11 desktop layout below still stands there.

## Product flow (round 10–11; phone superseded by round 15)

1. **Start / add zones.** One screen that fits the viewport and does not scroll (phone and desktop):
   - Slim header (56 px phone, 64 px desktop): logo + "Time Finder", then Share (icon, only once a zone exists) and Settings. **No separate theme button**: theme is inside Settings (System / Light / Dark).
   - Search box, 56 px tall, 2.5 px accent ring, 24 px search icon vertically centred, 18 px text, a clear (×) button when there is text. 14 px of space above it. Desktop adds the title "Add everyone's time zones" above the search.
   - The map fills the space between the search and the dock (it scales to the height left over).
   - A one-line **status line** under the map (fixed height, never wraps, so the map never moves). Idle: "Tap a slice, or drag across the map to see each zone." While touching or hovering: "IST · India · UTC+5:30 · 9:12 AM now · lift to add". After a change: "Added IST · India · UTC+5:30" / "Removed PST · Pacific".
   - **Dock** at the bottom: the **zone tray** and the **Find a time** button, centred, full width up to 420 px, 56 px tall. The button text says what is missing ("Add two or more zones", "Add one more zone") until two zones are in.
   - **Zone tray:** a card with "3 zones" and **Clear all** on top, then compact chips (mini globe, code, ×; desktop adds the zone name). The chip area has a **fixed height** (two rows on phone, one row on desktop), so adding or removing a zone never shifts the layout. **When the chips do not fit, no scrolling (round 11):** show the chips that fit and then a solid **"+N"** chip. Tapping or clicking it opens a list above the tray ("All 7 zones", Done) with every zone (mini globe, code, name · offset) and × to remove each. Measure after layout and hide chips from the end until the "+N" chip fits on the last row. Empty state is a dashed box: "Tap or drag across the map, or search." Clear all shows a toast "Cleared 3 zones · Undo" for 4 s.
   - Enter in an empty search box with ≥2 zones still means Find a time (ADR-0010).
2. **Results.** Answer first, map out of the way:
   - Top row: "‹ Zones" (back to the start screen; replaces the old Back button at the bottom) and the zones as small chips, **each with ×** (round 11). Removing below two zones goes back to the start screen.
   - **Answer card (round 11):** rating badge (thumb / tilde; none when nothing is good), the headline, and Date and Length inline. **The per-zone time list is removed** (too busy); per-zone times live in the ranges below. Headlines:
     - "10:00 AM EST works for everyone" (Best) · "10:00 AM EST: everyone awake, nobody at work" (OK) · "Someone's asleep at 3:00 AM. Try 10:00 AM" (a bad pick when good times exist).
     - **Nothing works:** "No great time. Least bad: around 8:00 PM PST", with a line under it: "Or around 3:00 PM PST. Everyone stays between 7 AM and 9 PM except for 3 hours in total, added up across everyone." (Replaces "No time keeps everyone awake" and the moon icon.)
     - Date: a click anywhere on the field opens the calendar picker (`showPicker()`). Length: custom chevron 16 px in from the right edge (the native arrow sat too far right). On phone a 52 px **mini map disc** sits in the card's corner; tapping it opens the **map sheet** (bottom sheet with the full disc at the meeting time and a close button). On desktop a small map card stays in the right column.
   - Day bars, then **When it works** (ranges, see Day bars), then the dock with one primary button: **Add to calendar**.
   - "Check a time" input is gone: dragging the handle or tapping a range sets the time.
3. **Add to calendar** (replaces "Copy summary" + "Download .ics" buttons): one button opens a menu (popover above the button; on phone it reads as a sheet):
   - Google Calendar — `https://calendar.google.com/calendar/render?action=TEMPLATE&text=…&dates=YYYYMMDDTHHMMSSZ/YYYYMMDDTHHMMSSZ&details=…`
   - Outlook · work or school (Microsoft 365) — `https://outlook.office.com/calendar/0/deeplink/compose?path=/calendar/action/compose&rru=addevent&subject=…&startdt=ISO&enddt=ISO&body=…`
   - Outlook.com (personal) — same path on `outlook.live.com`
   - Apple Calendar & others — downloads the one-time `.ics` (also what desktop Outlook uses)
   - Copy as text — the summary with every zone's time
   - Times are sent as UTC instants. The body includes the per-zone summary and "Planned with Time Finder". Known limit: Microsoft's compose links open the web app and may not hand off to the Outlook mobile app; keep the `.ics` option for that. Nothing is sent anywhere by the app itself; these are plain links the user opens.
4. **Share** stays in the header (ADR-0011 format).

There are **no Map/Timeline tabs**: the layout follows the flow.

## Visual system

### Theme tokens

| Token | Dark (default) | Light |
|---|---|---|
| bg | `#0D1530` | `#E8F1FB` |
| card | `#16224A` | `#FFFFFF` |
| card2 | `#1D2B5A` | `#F2F7FD` |
| ink | `#EAF1FF` | `#1D3557` |
| muted | `#A8B8D8` | `#4A6283` |
| line | `#2A3A6E` | `#D2E2F4` |
| accent (focus, search ring) | `#9CC2FF` | `#3D7BD9` |
| chip | `#22315F` | `#E8F1FB` |
| hi (selected, "Best") | `#FFFFFF` on `#0D1530` | `#1D3557` on `#FFFFFF` |
| map ocean | `#30477F` | `#CFE2F7` |
| map land | `#101B3E`, coast `#C9DBFF` 1.8px | `#1D3557`, coast same |

Font: **Nunito** 600–900 (Google Fonts). Shapes are soft and rounded ("blue mochi"): cards 28–32px radius, pills 999px, controls ≥44px tall.

**No green anywhere** (David: "the sky is never green"). Success is shown with white/ink plus icons, not colour.

### Sky colours (the core idea)

Everything that represents a time of day is coloured like the sky at that local hour: map slices, the ring, chips' mini-globes, day bars, the logo. Stops (local hour → colour), linear RGB interpolation.

**Palette B (round 11, prototype default; David's idea: sunrise goes from dark to dark blue to yellow, dusk keeps orange into purple):**

```
0 #141B3D · 4.5 #1A2454 · 5.6 #25356F · 6.3 #4C64A8 (blue dawn) · 6.8 #A9A2C9 (soft lavender) · 7.3 #F3D27C (yellow sunrise) · 8.3 #F8E2A2 · 9.5 #F3E6D6
10.4 #DCE6F3 (haze) · 12 #A9D3F2 (sky) · 14.5 #9CCAEE · 15.8 #DCE3F1 · 16.6 #F7D3A1 · 17.4 #F4A462 (golden hour)
18.1 #E9725A (sunset) · 18.9 #B4507F · 19.8 #6A4598 (dusk) · 21 #34307A · 22.5 #1B2150 · 24 #141B3D
```

The lavender step sits between blue and yellow so the blend does not pass through grey or green. Round 12 fix: the 9.5 h stop is now `#F3E6D6` (was `#F1EBD3`), and `bright()` treats near-grey colours (HSL saturation < 0.12) as sky blue (hue 0.58): the pale haze around 10 AM has almost no hue, and boosting its saturation turned a 10 AM highlight green. Palette A (rounds 4–10, dawn rose → orange) for comparison:

```
0 #141B3D · 4.5 #1F275C · 5.6 #4A3B7A · 6.4 #C9607E (dawn rose) · 7 #F08A5D (sunrise) · 8 #F7B871 · 9.3 #FAD9A8
10.4 #DCE6F3 (haze) · 12 #A9D3F2 (sky) · 14.5 #9CCAEE · 15.8 #DCE3F1 · 16.6 #F7D3A1 · 17.4 #F4A462 (golden hour)
18.1 #E9725A (sunset) · 18.9 #B4507F · 19.8 #6A4598 (dusk) · 21 #34307A · 22.5 #1B2150 · 24 #141B3D
```

In both palettes the day goes gold → pale haze → blue, so no green appears between yellow and blue.

**Highlights are a vivid variant of the element's own sky colour, never white.** Vivid = HSL with saturation `min(1, s*1.5+0.35)` and lightness clamped to 0.60–0.74 (+lift). Used for added-slice rims, the tapped slice on phone and hover. Labels on the map are **not** vivid: they are white pills (round 10), see The map.

### Icons (custom, stroke, 24px grid)

**Logo (round 11):** a **wheel of the day's sky colours** (David: "just show a gradient wheel of our times"). 96 wedges coloured with the sky palette, **noon at the top, midnight at the bottom**, mornings on the left, with a thin light rim (1.4/32, 90%). `icons/logo-wheel.svg`; variants without the rim and with a centre dot are on canvas round 11. The round-10 marks A–D are superseded. Wordmark: "Time Finder" in Nunito 900, slight negative tracking. Map = top-down circle with three slice lines and two land blobs; Timeline = staggered bars with a marker line; Bigger map = four corner arrows out (Bigger timeline = corners in); Best = thumbs up; **OK = a bold tilde `~`** (round 9, replaces the shrugging figure); Share = two chain links; sunrise/sunset = half sun on a horizon with up/down arrow. Paths are in the prototype source (`ic` object). No emoji.

## The map

- **Projection:** north-pole-centred azimuthal, radial distance `r = R * ((90 - lat) / 152) ^ 0.74` (north enlarged, south compressed, clipped at ~62°S so South America and Africa are whole). Angle: longitude 0 points down, east is counter-clockwise (`x = C + r cos(90° - lon)`, `y = C + r sin(90° - lon)`). Prototype uses C=400, R=330 in an SVG viewBox padded 112.
- **Land:** Natural Earth 110m land, merged, simplified (topojson-simplify planar weight 0.5) and smoothed with Catmull-Rom (d3-shape `curveCatmullRomClosed`, alpha 0.5), then dropped tiny islands. One dark silhouette with a light coastline. **No country borders and no highlighted countries** (an earlier dotted US/India outline was removed as favouritism; this also matches the tech spec's "neutral land geometry"). Attribution: Natural Earth (public domain) via world-atlas.
- **Slices:** 24 nominal 15° wedges (UTC−11 … UTC+12), separated by 3px gaps in the page background colour. They are nominal hours, not legal zone borders; say so somewhere in the UI. Half-hour zones (IST +5:30) get a 15° wedge centred on their own offset.
- **Mini globes** (chips, search rows, all-zones list): the zone's slice is drawn 18° wide in its **vivid** colour with a white outline, so it is visible even when it is night there (it was invisible for IST at night).
- **Slice tint:** each 1.25° sub-wedge is filled with the sky colour for its local time at the selected instant (opacity 0.75 dark / 0.85 light), so the ocean carries the sky and the land stays a silhouette.
- **Slice codes (round 10):** every slice shows the common code for its offset on the chosen date in **white**, Nunito 900, with a dark navy halo (stroke ≈ 0.28 × font size, 85% opacity), **bigger** (24 units on the phone disc ≈ 12 px; 22 units on desktop) and **pushed out towards the rim** (centre at R − 1.15 × font size). Hidden for added slices (they get a white label instead) and for the two hour slices next to an added half-hour zone. Representative zone per offset: prefer São Paulo, London, Berlin, New York, Chicago, Denver, Los Angeles, Kolkata, Tokyo, Shanghai, Sydney, Dubai, then any zone with that offset.
- **Half-hour zones are pickable (round 10, fixes the IST bug):** besides the 24 hour slots, the map has slots for zones that are not on a whole hour: Iran +3:30, Afghanistan +4:30, **India +5:30**, Myanmar +6:30, central Australia +9:30/+10:30, Newfoundland −3:30/−2:30 (offsets for the chosen date). Hit test: convert the touch angle to minutes; if it is within **±12 minutes (±3°)** of a half-hour slot, that slot wins (nearest if two are close); otherwise the nearest whole hour. The highlight for a half-hour zone is a 15° wedge centred on its offset (straddling the gutter). **Only IST is labelled** on the map (at 0.9 × code size, a bit further in, on the gutter between PKT and BST); the others are named in the status line when touched. Nepal +5:45 is search-only.
- **Every hour slice is pickable all year (round 15).** David found UTC−9 empty in June: Alaska is on −8 in summer, and the only places left on −9 are the Gambier Islands (Pacific/Gambier, no DST, about 1,600 people) and, in summer, the western Aleutians (America/Adak, HDT). The slice's zone is chosen from a priority list, then the catalogue (which now includes Pacific/Gambier, America/Adak and Asia/Kamchatka). If nobody in the catalogue is on that offset that day, the slice falls back to a plain offset zone (`Etc/GMT+9`, shown as "UTC−9"), so a slice never says "no common zone here". Note the inverted sign in the `Etc/GMT` names.
- **States (round 10):** idle · probe (finger down or mouse hover) · added. All highlights follow the slice's own wedge with **small corners** (3 units outer, 1.5 inner; ADR-0013):
  - **Added:** fill = vivid sky colour at **62%**, border = a lighter vivid (`bright(c, +0.14)`) **9 units on phone / 7 on desktop**. Brighter and thicker than ADR-0013's current look, as David asked ("light up bright with a bright, kind of thick border").
  - **Probe:** same shape, fill 85% (50% for a hover on desktop), so you can see exactly which slice the finger is on.
  - Codes and labels are always drawn above highlights.
  - **Added label (white labels only, round 10):** white pill, navy text and 2.4-unit navy border. On the start screen it shows just the code, at R − 1.7 × code size. On result maps it shows "EST 10a" at 0.64R. The black/white label setting is gone.
- **Touch: drag to explore.** Finger down on the map starts a probe; moving updates the probe and the status line live (including half-hour slots); **lifting toggles** the slot under the finger (add if missing, remove if present). Sliding off the map cancels. A plain tap is a short drag, so it behaves as ADR-0013 says (tap adds or removes). The map needs `touch-action: none`; the page does not scroll on this screen. Desktop: hover = probe + label ("Click to add GMT · UK · UTC+0"); click toggles. **The label is anchored, not attached to the pointer (round 11):** centred on the point `pt(lon, R + 96)` just outside the hovered slice and the ring, so it sits still while the pointer moves within the slice.
- **Sky ring:** desktop start screen only (never on phone, not on result maps). The "Sky ring around the map" setting is **removed** (David: it changed nothing on the phone). Outside the map, 144 arc pieces (2.5° each) coloured by local time; thin notches at slice boundaries; hour labels outside. Four marker pills replace those labels: **7 AM morning** (sunrise glyph), **noon**, **7 PM evening** (sunset glyph), **midnight**. Pills are filled with their own sky colour.
- **Night:** computed from the real sun position for the selected instant (NOAA approximation; subsolar point from declination + GMST). For each **1°** of longitude the dark part is a single radial interval; bisect for the boundary latitude where solar altitude = −0.833° (sunrise/sunset), −6°, −12°, −18° and layer four translucent fills. **Draw each run of dark columns as one smooth polygon** (outer edge forward, inner edge back), not as separate wedges: the stepped wedges looked blocky (round 11). The sky tint uses 1.25° sub-wedges (was 5°) for the same reason. Changes correctly with season and time. Default **faint**, fainter in round 8: fill opacities for the four bands are 0.16 / 0.07 / 0.07 / 0.08 (dark) and 0.10 / 0.04 / 0.04 / 0.05 (light). Toggle in Settings.
- The map is a picker and a context view. Time is not dragged on the map (the round-5 clock handle was rejected).
- **When the time changes (round 13, David):** the map stays where it is (north-up, same orientation) and **only the night shadow and the sky tint move**. This is how the sky looks from the ground: the sun crosses the sky while the land stays put. Turning the globe so the sun stays at the top was tried in round 12 and dropped. Optional: a small sun marker on the rim at the subsolar longitude.
- **No jiggle while scrubbing (round 13):** anything that shows a time and updates live (map labels such as "EST 10:00a", the headline, chips) uses **tabular figures** (`font-variant-numeric: tabular-nums`) and a **fixed width** sized for the longest value ("12:30p"), with the text centred inside. The pill must not resize as digits change, or neighbouring labels shift back and forth.
- **Phone map (round 10):** the simple disc, edge to edge with ~10 px to spare (viewBox `40 40 720 720`), centred in whatever height is left between the search and the status line. No ring, no hour labels, no hover. On results there is **no banner** any more (round 9's banner is dropped): the map is the mini disc in the answer card and opens as a sheet. This changes ADR-0012 item 2 (phone result order); record it in a new ADR when implementing.
- **Which moment the start-screen map shows:** right now (ADR-0013). Whether the first screen should show the current time at all is open (Q1 below).

## Sky beads (round 14, David's pick from round 13)

The time control at the bottom of the phone screen. Behaviour is the same in every layout; only where it sits changes (open question D).

- **Row:** 25 beads, one per hour from midnight to midnight in the reference zone (the first zone, or the device zone when none is added). Each bead is filled with the sky colour of that hour (`sky(h)`) and has a 2-unit outline in the page background colour. SVG viewBox 362 × 88 (round 15; was 112), beads on y = 50 between x = 22 and 340.
- **Magnify:** each bead's radius is `5.4 + 6 · exp(−d² / 3.2)`, where d is its distance in hours from the chosen time, so the beads near the thumb swell like the Mac dock. Round 15: bigger at rest (5.4, was 4.2; David found the small ones hard to see) and a smaller swell (+6, was +9), so the row reads as a string of beads and takes less height.
- **Ball:** a 16.5-unit ring (3.2 units, ink colour; round 15, was 21) at the chosen time, between beads when the time is not on the hour.
- **Input:** press anywhere on the row to jump there, then drag. Snaps to **15 minutes**. One continuous drag, no second touch (David did not like lifting the finger twice in round 13's E). `touch-action: none`; the pointer is captured on the row, and while dragging only the parts that change are redrawn (map, labels, answer, beads), never the row itself. Keyboard: `role="slider"`, arrows ±15 min, Shift ±1 hour, Home/End.
- **Starts at the current time** in the reference zone, rounded down to 15 minutes (David: "start on the person's current time"). A small ink triangle above the row marks now. A **Now** pill appears in the bubble row when the ball is away from now, and taps back to it. On a results screen the ball starts on the best time instead.
- **Bubble:** above the ball, "10:15 AM EST", plus " · Best", " · OK" or " · someone's asleep" once there are two zones and ratings are shown. Its width is fixed (146 units, or 236 with a rating) and the digits are tabular, so it never changes size while you drag. Best = solid hi colour; OK = card colour with a hi outline; asleep = empty colour. It slides along with the ball but stays inside the row and clear of the Now pill.
- **Rating dots:** with two or more zones (on the results screen, or always in layout B), a small mark sits under each hour, between its two beads: a solid dot when some start in that hour is Best, a ring when the best one is OK, nothing otherwise. This is round 13's D ("dots that rate") folded into the beads.
- **Hour labels:** 12a, 6a, noon, 6p, 12a in the label colour, and the hour nearest the ball in strong ink. Big labels within two hours of the ball are hidden so they never overlap.
- **What follows the beads:** the map's sky tint and night shadow (the map never turns, see The map), a small sun on the rim at the subsolar longitude, the map labels ("EST 10:15a": fixed width for the code, tabular digits), the chips' mini globes, the answer, the day bars' handle (layout A) and the windows.

**Layouts (round 14 prototype switch; David chose B, which round 15 turns into the one-screen flow above):**

- **A · Both screens:** the start screen's dock is the zone tray (one row of chips, "+N" beyond), the beads and Find a time. The beads let you explore the light before finding a time; they are not rated there. The results screen keeps everything from round 11 (answer card with the mini map, day bars, When it works) and adds the rated beads above Add to calendar. The day-bar handle still works too, and follows the beads.
- **B · One screen:** no results page. Once two zones are in, the beads are rated, the tray head gets the length and date controls, the status line under the map becomes the answer line, and the button becomes **Add to calendar**. The answer line is "👍 **Best** any time 10:00–10:30 AM EST" inside a good window, or names who is out ("**IST** 11:00 PM too late · **EST** 6:45 AM too early"), with a **Best ›** (or **Least bad ›**) link that jumps the ball. The bubble on the beads already says Best / OK / asleep, so the line says why.
- **C · Results only:** the start screen stays as in round 11 (map at the current time, no beads). The results screen drops the day bars: answer card, a big map that fills the space, the windows as a row of chips ("👍 10:00–10:30 AM", "~ 8:30–9:00 PM"), then the rated beads and Add to calendar. The screen is fixed and does not scroll.

Not decided yet: what David meant by "press next to the page" (round 14 notes). Read here as how you get from one screen to the next; B removes that step.

## Day bars (timeline)

- X axis: the reference zone's civil day, midnight → midnight (reference = first zone, i.e. the device zone).
- One row per zone: code (19px 900) + name · UTC offset; **24 rounded blocks, one per hour**, all filled from one horizontal gradient of that zone's local sky colours, so the blocks show slices of a continuous gradient (Q3). **Desktop has a segmented toggle "Hours | Half hours"** under the bars (48 blocks, 1.6px gaps, smaller radius); default Hours. Phone always shows hours. Local-time marks inside the row at 12a, 7a, 12p, 7p. Right end: the zone's local time at the selected start.
- **Everyone row (round 9):** the same pills as the zone rows (one per hour, or per half hour when that toggle is on). Each pill is rated by the best meeting start inside it: **Best** = solid white (ink in light) pill with a thumbs-up inside; **OK** = outlined pill (3px white) with a tilde inside; anything else = empty pill. Icons are drawn only when the pill is at least 12 units wide (not on phone). Each pill has a title, e.g. "10:00 AM: Best".
- **No brackets (round 10).** The Best/OK brackets above the rows are removed: they overlapped and David found them odd. The Everyone row and the "When it works" ranges carry the rating. Hour labels move up accordingly (rows start 44 units from the top).
- **Snapping (round 11):** in the Hours view the handle moves by **whole hours**, in the Half-hours view by **half hours** (arrow keys too; Shift = 1 hour). Phone = hours. Switching views rounds the start to the new grid if that keeps it a good time. Tapping a range picks its first start that sits on the grid. So the frame never straddles two blocks; for more precision, switch to half hours.
- **Handle (round 10 fix):** the frame covers **the whole pills the meeting touches** (from the start rounded down to the block size to the end rounded up), so it always sits centred on the pills; before, a 30-minute meeting at :30 covered half a pill and looked off-centre. The exact time is in the headline. Outline frame, grip with three vertical lines below the bars. Drag anywhere on the bars (snaps to the block grid, see Snapping), keyboard: arrows ± one block, Shift ±60, Home/End. `role="slider"` with aria-valuetext.
- Phone (<700px): viewBox 380 wide so the SVG renders near 1:1 on a 390px screen (text stays 13–15px; it was ~8px at 520), labels every 6h, "All" instead of "Everyone", no right-end times.

## Sharing (rounds 8–9)

David reversed round 7's "no link": a **Share** button sits in the header (link icon + "Share"; icon only on phone) as soon as one zone is in, **whether or not a time is picked**. It opens a popover: the full address in a monospace box (selectable, broken before `?` and `&` and after commas), one line of explanation, **Copy link**.

```
https://time-finder.pig.workers.dev/app?zones=America/New_York,America/Los_Angeles,Asia/Kolkata&date=2026-12-07&len=30&at=10:00
```

- **Query parameters** (round 9, David's call), recorded in [ADR-0011](../../docs/adr/0011-share-links-query-parameters.md), which supersedes TECHNICAL_SPEC's "URL fragment" clause. Readers also accept the same parameters after `#`. `/` and `,` stay unescaped so the link reads plainly.
- `zones` = IANA ids, comma-separated, in chip order; the **first is the reference zone**. Unknown ids are dropped; duplicates removed.
- `date` = `YYYY-MM-DD` in the reference zone. `len` = minutes (15/30/45/60/90). `at` = `HH:MM` start in the reference zone, **only when a time has been picked** (lined-up view). No `at` → open the lined-up view on the best time.
- No names, schedules or labels in the link (the spec warns about names in links). Never fetch anything because of a link.
- Opening a link shows a dismissible banner "Opened from a shared link. Change anything; it's only on your screen." Nothing is stored server-side.
- `at=10:00` is wall time in the reference zone, for readability; readers also accept an ISO instant with `Z` (ADR-0011). Query strings reach the Worker, so it must not log them (ADR-0011 consequences).

## When it works (best times as ranges, round 10)

Instead of one row per 15-minute start ("2:30, 3:00, 3:30 … all thumbs up"), list **one row per window**: a run of consecutive good starts with the same rating.

- Title: the span from the first start to the last start + length, in the reference zone: "10:00–10:30 AM EST" (drop the first AM/PM when both ends share it).
- Line 2: "Best" or "OK · everyone awake, nobody at work", plus "any 30 min inside" when the window is longer than the meeting.
- Line 3: the same span in the other zones: "PST 7:00–7:30 AM · IST 8:30–9:00 PM".
- Order: Best windows first, then by most work-hours minutes, then earliest. At most three rows. Tapping a row moves the handle to its first start (or keeps the current start if it is already inside). The selected row is solid.
- No window at all (round 11): "Least bad times", **grouped**: take the starts within an hour of the smallest total, join starts less than an hour apart into one group, and show one row per group: "Around 8:00 PM PST", then "3 hours outside 7 AM–9 PM, added up across everyone", then the other zones' times. Durations in hours and minutes ("1 hour 30 min"), not raw minutes. At most three rows; the first is also in the headline.
- The engine's ranking still follows SCHEDULER_SPEC; windows are a presentation of its candidates.

## Settings (round 10)

Popover from the sliders icon: **Theme** (System · Light · Dark, System by default), **Night shading on the map** (on), **Map centre** North/South Pole (ADR-0014, already in the app; not in the prototype), and the fixed hours note. Removed: the theme toggle button in the header, Black/White labels (white only), Sky ring (desktop always has it, phone never).

## Search

One box. Results grouped and labelled with type icons: **zone codes** (mini globe showing the slice), **cities** (pin), **countries** (flag). Each row: title, small subtitle (full zone name / country / offset / IANA ID), and the time there now on the right.

- An exact code match puts codes first and lists every meaning, most used first (IST → India, then Israel, then Irish summer time). Codes not in use on the chosen date say so ("Not in use on this date · GMT now"); full names come from `Intl … timeZoneName: 'long'`.
- Otherwise cities and countries are ranked together by match quality: exact > prefix > word prefix > substring > fuzzy subsequence; countries get a small boost ("aus" → Australia first). Multi-zone countries expand into their zones ("Australia · 5 zones on this date · pick one").
- Offsets ("+5:30", "UTC-3") and IANA names ("Asia/Kolkata") match too. Keyboard: ↑/↓, Enter adds, Esc closes. Diacritics ignored.
- Real implementation: use the location catalog from TECHNICAL_SPEC (GeoNames extract) and distinguish same-named cities.

## Scoring shown in the UI

Awake (acceptable) 07:00–21:00, work (preferred) 09:00–17:00 local, every zone. For each 15-minute start over the reference day:

- eligible = every zone's whole meeting is inside 07–21 local;
- **Best** = eligible and at least one zone has preferred minutes; **OK** = eligible with zero preferred minutes.
- Prototype order: Best before OK, then preferred minutes (desc), then earliest. **The engine must use the SCHEDULER_SPEC comparator** (preferred minutes desc → max per-profile stretch asc → total stretch asc → earliest UTC) and diversify the list; the prototype's simplification is not the spec.
- No eligible start: "No great time. Least bad: around …" and the grouped least-bad times (see When it works), clearly labelled (spec: never present rest as availability).

Worked example (spec): Mon 7 Dec 2026, EST reference, PST/EST/IST, 15 min → 10:00 and 10:15 AM EST are Best; 8:30 and 8:45 PM EST are OK (India Tue 7:00 AM). With 30 min → 10:00 AM is Best, 8:30 PM OK.

## Decisions log (what David asked for, by round)

- R1: four directions; liked mochi + smoky glass ideas.
- R2: wanted the **top-down polar map with pie-slice time zones**, blue mochi look, medium-blue stencil outlines, day/night, add list on the right that lights up slices.
- R3: orange mornings / purple evenings; chunkier, rounder continents; type zone codes (EST, IST…) to light whole slices; bigger midnight→noon→midnight slider.
- R4: natural sky gradient instead of category colours; map front and centre, not in a card; full map to Antarctica; the flow starts with zones, not a time.
- R5: no green in the sky or for success; clear 7 AM / 7 PM markers; thumbs ratings; three grip lines; Map + Timeline only; clickable slices with codes; rich search dropdown.
- R6: no tabs (layout follows the flow); dark land, sky in the ocean; hover = bolder rounded own colour; no sideways thumb, no thumbs-down line; no handle on the map; one chunk per hour on phone.
- R7: highlights = vivid own colour (not white), rounded; **remove dotted country outlines**; one pill per hour with gradient inside; **default length 30 min** (spec default is 15: design decision); lighter/optional night; shrug for OK; probably **no share link** for now.
- R8: Q1 → vivid rim at rim thickness but **on the slice edge**, rounded; badge is a **solid black or white chip** with the opposite border (not orange). Q2 → faint, **even fainter**. Q3 → hour pills with gradient; **Hours/Half hours toggle on desktop, hours only on phone**. Q4 → shrug figure. Q5 → **"Find a time →"** (ADR-0010) + Enter in an empty box. Q6 → **share link in the header, even before a time is picked**, readable editable parameters. Q7 → vivid rim + **bigger badge**. Phone: the map is too small with tiny text → simpler phone map; best guess "simple disc", more ideas on the canvas.
- R9: phone disc **lower** (centred in the free space), **with slice codes**, a little more padding; map **banner** on the results screen, made to fit with the bars. Highlight: option C's thick rim, **more rounding**, and **the same thick rim and big chip on every added slice** (no single "selected" one). Day bars: hour pills, and **show which pill is Best and which is OK**. Share stays in the header; **query parameters, not a fragment** (ADR-0011). **OK mark = tilde.** David also said "I don't think we need the extra little segment apart, and then the outside there"; read as the outer sky ring and its gap (open question R9-1).
- R10 (from David's walk-through of the live site on a phone): logo is a placeholder, needs real options; theme belongs in Settings, not its own button; **white labels only**, drop the option; the sky ring setting did nothing on phone, drop it; **Find a time at the bottom, centred**, clearly the next step; chips row was unclear and **adding a zone shifted the layout**; search icon too high and too small, search too tight to the top; **IST could not be tapped or removed on the map** (bug); wants to **drag a finger across the map** and see each zone named, including half-hour ones; selected slices should **light up bright with a thick bright border**; codes **white, a bit bigger, pushed out**, they overlapped; unsure whether showing the **current time** fits; results should put **"works for everyone" up front** and get the map out of the way with a way back to it; the bar handle looked **off-centre**; brackets looked odd; **best times as ranges** instead of every 15 minutes; an **export to calendar** button with Outlook / Google / .ics choices; the result screen is busy, simplify; a way to **clear all zones** and start fresh.
- R11 (this round, notes on round 10): logo = **gradient wheel of our sky colours**; desktop hover label should **sit still** at a spot by the slice, not follow the mouse; **night shading looked blocky**; more space under the desktop title; with many zones show **"+3"** you can open to see and remove the rest, **no scrolling** on phone or desktop; handle should **not straddle** blocks: hours view = whole hours, half-hours view = half hours; "No time keeps everyone awake" makes no sense and the moon icon is unclear → **"No great time"** with the least-bad time up front ("around 10 AM, or 3 PM"); least-bad rows grouped and in **hours**, not "180 min"; length dropdown arrow further left; **clicking the date opens the calendar**; remove the busy per-zone time list from the answer; × on the result chips; IST's mini globe showed no lit slice; try a **sunrise of dark blue into yellow**, keep orange and purple for dusk. Liked: IST in the middle, the prototype overall, hours/half hours.
- R12 (David's ask): a day slider at the very bottom for the thumb, a sun or dot slid from midnight to midnight, with the globe showing the light change; five options shown (sun arc, gradient rail, mini lanes, day wheel, horizon).
- R13 (notes on round 12): none of the five was quite what he pictured; wants **a single horizontal bar with small dots** (e.g. at 6 AM, noon, 6 PM) and variations: **one ball you slide**, or **one bar you pick up and drag**. **Keep the globe fixed and let the shadow move.** Labels and pills **must not vibrate** as the time changes. The **day wheel** and **horizon** from round 12 were the most fun to play with. Asked for more imaginative ideas beyond his own.
- R14 (notes on round 13): **picked B · Sky beads** ("looks nice… pretty cool"); the beads should **start at the person's current time**; 15-minute steps are fine. On the other variants: A's sun could rise between orange mountains with a yellow sun (an idea, not a decision); D's rating dots are interesting ("you can almost do the whole thing here"; sleeping zones are real, so the asleep mark stays); E: does not like lifting the finger twice; F interesting; G not needed. Asked for a working phone prototype with the beads in the normal design, and for a round 14 if there are different ways to fit them in.
- R15 (notes on round 14, mostly on layout B): **it becomes a one-page app**. Resting beads were too small to see; the bead panel can be a bit smaller. The × in the zone chips sat low. **Remove the meeting length picker** (15 vs 45 min barely changes the answer). The **date** is still useful (e.g. planning for March or June, where the night changes) but should be tucked away, e.g. a small calendar bubble. **Search collapses to a button at the top right** with a count chip; tapping it **slides out a full-screen search over frosted, smoky glass** that shows the current zones, lets you **add several without it closing**, has a **Clear all with a trash icon**, and collapses back with ×. That removes the zone tray and lets the map fill the screen. UTC−9 could not be picked in June ("does no one live in UTC−9?"): make every slice selectable, naming it "UTC−9" if needed. The answer line ("Best any time 7 AM–2 PM") may be all you need; wants the bottom part to **expand upward** to show what the results screen had, maybe with **the beads drawn for every zone** so everyone's gradients are easy to see.
  - Follow-up (same day): when the panel slides up it must show **the multi-time-zone view** (each zone's labelled day, as on the old results screen); the quick-add chip text needs vertical centring. Both are done: Bars view by default.
- R16 (notes on round 15): the slid-up panel reads as **a drawer left open**, which is counterintuitive; make the bottom not look like a drawer. Try **a round magnifying-glass button under the nav bar** rather than in it, so it reads as searching for time zones. Add **a simple intro on first visit** ("a top-down view of the world that you can use to find a good time to meet") and an **About** link in Settings to open it again. **Share should just copy** and say "Link copied", without the extra wording. Show **Best and OK** better on the beads, maybe **brackets** labelled OK/Best. Likes the slid-up view showing each zone's time; it could be **full screen**. In Bars, the highlight should cover **one bar at a time**. Still undecided between **bars and beads**.
- R17 (notes on round 16): intro wording ("time zones spread out like pieces of a pie… find a good time to meet with anyone around the world"); don't call the control "beads"; skip the "nothing leaves your device" line. In search, the per-zone × clashes with the close ×: use a **trash icon**; **remove Quick add** (noisy). A quick tap on a slice **flashes** the zone note ("lift to…"): don't; **clear Added/Removed messages after about 2 s**; make it less jumpy. **Label the half-hour zones** in the middle of the map. Adding the second zone made the bottom **jump**: use smooth animations so things slide. The time slider **broke** (bug, fixed). Button wording: **Add time zone** with the search icon. **Everyone's day → Compare time zones**, greyed out with fewer than two zones; **bars only** there. The dark number on the blue badge should be **white**. Be able to **grab the top of Compare to slide it down**. "I'm liking this a lot."
- R18 (notes on round 17): **keep meeting length fixed at 30 minutes**. Reword the intro to lead with what it is for ("find a good time to meet with your team, wherever you all are"), then the pie view; steps: add zones, slide the time bar, compare time zones, add to calendar; show it only the first time. Move the **sun a little off the circle** and make it, and the map, **animate smoothly**. **Remove the night shading**. Settings: **just the theme**; tapping outside closes it. **No Now chip** jumping around: a small grey "now" with a pointer, and the slider **snaps to now**. The extra answer line (Best link, "too early / too late") says Best too much: **remove it**; maybe move the date to the top left. Show **Least bad** below the bar when nothing works. **Map label chips for neighbouring zones must not overlap** (one in, one out). Compare: drag down works. Search globes **a bit bigger**. Brackets only; **OK and Best must not squash**; OK lines **more dotted**.
- R19 (notes on round 18): intro: title "Time Finder", "Find a good time to meet with your team", then the pie sentence; step 3 just "Compare time zones for a closer look". **Grab the sun to slide the time** as well as the bar; make things **snappier**. "now" **above** its arrow, and have it **disappear with a fade** under the ball. **Remove "someone's asleep"**; only Best / OK labels. Keep the awake hours as they are. **Label every Least bad** (two least-bad times showed one label). Hint: "Tap the map to add or remove time zones", fading away after the first tap. **Less background on the date chip**; a **touch of background behind the search button** and **the bottom buttons**, and **a little shadow on Compare's time rows**. Compare: **show Least bad** on the Everyone row, **drop "+1"**, and with many zones **don't shrink, scroll**. Calendar: title **"Meeting"**, the zone times **on separate lines** in the description, no odd colons. "This is coming together really well."
- R20 (notes on round 19): the way it works now is "really good"; Compare "all looks really good"; grabbing the sun "looks really nice". The sun could **follow the animations a little more closely**. Asked to **see the desktop view**; "I think we've got it set".
- Final (notes on round 20, 2026-12-12): the desktop side panel "looks great… this looks really solid". The Add to calendar menu could have **an arrow pointing down at the button**. "Wrap up the prototypes" and hand off to the coding agent with a **really detailed** handoff. Done in the final prototype: the calendar arrow; the day follows the viewer's zone as ADR-0019 decided (the round-20 prototype still used the first zone); the now marker only on today's date; the tablet column on the page colour; When it works lists every zone except the viewer's.
- R21 (2026-12-16): going with the domain **timezonepie.com** ("I'm not positive though"); "might be time to go for a new logo"; asked for an installable app (PWA) and "everything we would need for that". Five logo directions (A served slice recommended), the PWA design and the app files are in README › Round 21.
- R22 (2026-12-17, final): "When it works" sounds like AI speak (now "Good times to meet"); AM/PM spelled out everywhere ("12 AM", "10:00 AM"); map labels must never overlap, sit close with a small gap and slide back nicely; Compare hour labels also at the bottom from 2 zones; OK hours on the Everyone row get lines; frosted glass behind Add to calendar; logo A ("served slice"), with the pie's circle centred; lower-case "timezone pie"; update notice somewhere calmer (now the status line); offline "Needs to be online"; no shortcuts. "Excellent work… I think we're good to go."

## Open questions (rounds 11–20)

| # | Question | Options | Prototype now |
|---|---|---|---|
| P | Sky palette | A round 10 (rose/orange dawn) · B dark blue → yellow dawn | B |
| L | Logo wheel details | rim · no rim · centre dot | rim |
| Q1 | Should the first screen show the current time? (still open from round 10) | A now, quietly · B "Now · 10:40 PM" label · C no time, flat colours · D noon in your zone | A |
| D | Where the sky beads go | Settled in round 15: one screen (round 14's B), beads in the bottom panel, pull up for everyone's lanes | done |
| M | Meeting length | Settled in round 18: fixed at 30 min | fixed 30 |
| E | Compare time zones style | Settled in round 17: bars only | bars |
| B | Best / OK on the time bar | Settled in round 18: brackets (dotted OK, Least bad) | brackets |
| S | Search button | round button under the header (round 16) · in the header (round 15) | under the header |
| W | Desktop for the one-screen idea | Round 20 proposal: map and time bar left, side panel right (search, zones, Compare, When it works, Add to calendar) | side panel (awaiting David) |
| ? | "We can remove the second bar" | which bar was meant: the status line under the map, the Everyone row, or the zone tray? The tray is gone in round 15 | probably moot |

**Changes against ADR-0015 (round 10 as adopted):** the logo is now the wheel (not A), the answer card drops the per-zone time list, the zone tray uses "+N" instead of scrolling, the handle snaps to the block grid, the no-good-time headline and least-bad list change, and palette B replaces A. Record these in a new ADR when implementing.

Round 10's other questions: drag-to-explore (lift toggles), no brackets and IST-only half-hour labels stand as built; David did not object. Settled earlier and still in force: share links (ADR-0011), round 8–9 answers (ADR-0012, 0013), map centre setting (ADR-0014). Still open from before: named teams with their own hours (the biggest missing feature from PRODUCT_SPEC's P0 list).

## Fixes for the live app (from David's phone walk-through, 2026-12-08; still open unless the app has caught up)

Reproduced on `main` at `d1191b3`, phone 390×844:

1. **IST cannot be added or removed by tapping the map.** A tap at India's offset (82.5°) adds PKT, because the hit test only knows whole-hour slices. Once IST is added by search, tapping its slice removes PKT/BST instead. Fix: half-hour slots, as described under The map.
2. **Adding the first zone pushes the map down.** The chip row appears and shifts the layout. Fix: fixed-height tray in the bottom dock.
3. **The day-bar handle looks off-centre** on the hour pills (a 30-minute meeting at :30 covers half a pill). Fix: frame snaps to whole pills.
4. **Map labels overlap** where chips for neighbouring zones meet (e.g. PKT, BST and IST chips stack on the results map). Fix: start screen labels are codes only; result labels sit at 0.64R; hour codes next to an added half-hour zone are hidden.
5. Least-bad / best lists repeat every 15 minutes. Fix: windows as ranges.

Also keep the status line to one line with a fixed height: in the prototype a wrapping status line moved the map between taps.

## Prototype simplifications (do not copy into production)

- Offsets come from the browser's `Intl` time zone data. The tech spec requires a pinned tzdb provider (js-joda candidate) and says not to rely on Intl for authoritative offsets.
- Per-zone offset is sampled once at noon of the chosen date, not per instant; DST transitions inside the day are not handled.
- Small hand-made catalog of ~55 zones, ~70 cities, ~45 countries; codes come from a hand-made std/dst table.
- Ranking is simplified (see Scoring). No blocked/rest opt-in, no per-zone schedules, no recurrence.
- `.ics` is copied to the clipboard because the hosting sandbox blocks downloads; production should download a file.
- Whole-app re-render on each change (string templates). Fine for a prototype; use React components and memoise the map layers (land, ring) in production.
- Map geometry is precomputed for this projection (land path baked into the HTML).

## How to keep this file current

Each design round updates: the decisions log, the open-questions table and any token or behaviour change above. Prototype and canvas links stay the same; the prototype is republished in place.
