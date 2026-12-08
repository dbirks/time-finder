# Time Finder: design handoff for the coding agent

Last updated: 2026-12-08 (round 7). Owner: David. Repo: `dbirks/time-finder` (specs in `docs/`).

This file is the living handoff. It records what the UI should look like and how it should behave, as decided so far in the design sessions. Where it differs from `docs/DESIGN_BRIEF.md` or `docs/PRODUCT_SPEC.md`, the difference is called out and marked as a design decision. The scheduling semantics in `docs/SCHEDULER_SPEC.md` still rule.

## Links

- **Working prototype (start here):** https://claude.ai/artifact/WdPrLDkA3SScDkQmkFPNvS
  - Append `#demo-lined` to jump to the Mon 7 Dec 2026 PST/EST/IST example in the timeline view, or `#demo` for the same zones on the add screen.
  - Single self-contained HTML file (also committed here as `prototype/index.html`). It is a reference for look, flow and behaviour, not production code.
- **Design canvas (all rounds):** https://claude.ai/artifact/6CMazr6Q16mocKHcKSHQbH
  - Round 6 = current visual direction (landing, lined up, phone, details).
  - Round 7 = open decisions Q1–Q7 (see below). The outlined option on each board is what the prototype does.

## Files in this folder

| Path | What it is |
|---|---|
| `README.md` | This handoff. Kept in sync with the copy in the claude.ai "dev" project (`claude/time-finder-design-handoff.md`). |
| `prototype/index.html` | The working prototype, one self-contained page. Open it directly in a browser; add `#demo` or `#demo-lined` for the example. |
| `prototype/src.html` | Same page with `__LAND__` in place of the map path. Edit this, then run `python3 prototype/build_prototype.py`. |
| `prototype/screenshots/` | 01–10: add zones, search (ist, aus), slice hover, lined up, bigger map, light theme, phone. |
| `tokens.css`, `tokens.json` | Editable colour, sky-gradient, type and size tokens (dark default, light via `[data-theme="light"]`). |
| `icons/*.svg` | Original 24px stroke icons used by the prototype (`currentColor`). |
| `map/land-polar.json` | Baked land path and projection parameters for the polar map. |
| `map/build-polar-land.cjs`, `map/package.json` | Reference tooling that regenerates `land-polar.json` (`npm install && node build-polar-land.cjs`). Pinned d3-geo, d3-shape, topojson-client, topojson-simplify, world-atlas. |
| `canvas-generators/` | The scripts that produced the design-canvas boards (rounds 1–7). Reference only: paths are hard-coded to the design session's workspace. |

Everything under `design/handoff/` is reference material: it is ignored by Prettier (`design/` already is) and by ESLint, and it is not part of the pnpm workspace. Data credit: Natural Earth (public domain) via the `world-atlas` package (ISC).

## Product flow (current best guess)

1. **Landing / add zones.** Headline "Add everyone's time zones". One search box (codes, cities, countries, offsets). The device's zone is pre-added as a chip ("· your device"). A big polar map below; every slice is labelled with its common zone code and is clickable to add. Primary button **Line them up →** (disabled until 2 zones); Enter in an empty search box with ≥2 zones does the same.
2. **Lined up (timeline view).** Search box (full width) + zone chips (wrap to 2 rows on desktop, then scroll with a bottom fade; on phone, one row that scrolls sideways with a right-edge fade). Controls: Date, Length (default **30 min**), Check a time. Headline states the result in words ("10:00 AM EST works for everyone"). Big day bars on the left; on the right: Best times, then a small map card with a **Bigger map** button (corners-out icon).
3. **Bigger map (swap).** Map big in the centre, best times beside it, day bars docked compact at the bottom. Button flips back ("Bigger timeline"). On phone (<700px) this swap is replaced by a full-screen map sheet; see [ADR-0009](../../docs/adr/0009-phone-app-layout.md).
4. **Output.** Copy summary; copy/export a one-time `.ics`. Back to adding zones.

There are **no Map/Timeline tabs**: the layout follows the flow. (Design decision; the brief's view switcher of five views is deferred. Globe and flat map can come later.)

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

Everything that represents a time of day is coloured like the sky at that local hour: map slices, the ring, chips' mini-globes, day bars. Stops (local hour → colour), linear RGB interpolation:

```
0 #141B3D · 4.5 #1F275C · 5.6 #4A3B7A · 6.4 #C9607E (dawn rose) · 7 #F08A5D (sunrise) · 8 #F7B871 · 9.3 #FAD9A8
10.4 #DCE6F3 (haze) · 12 #A9D3F2 (sky) · 14.5 #9CCAEE · 15.8 #DCE3F1 · 16.6 #F7D3A1 · 17.4 #F4A462 (golden hour)
18.1 #E9725A (sunset) · 18.9 #B4507F · 19.8 #6A4598 (dusk) · 21 #34307A · 22.5 #1B2150 · 24 #141B3D
```

The stops deliberately go gold → pale haze → blue so no green appears between yellow and blue.

**Highlights are a vivid variant of the element's own sky colour, never white.** Vivid = HSL with saturation `min(1, s*1.5+0.35)` and lightness clamped to 0.60–0.74 (+lift). Used for added-slice rims, badge rings and hover.

### Icons (custom, stroke, 24px grid)

Map = top-down circle with three slice lines and two land blobs; Timeline = staggered bars with a marker line; Bigger map = four corner arrows out (Bigger timeline = corners in); Best = thumbs up; OK = small shrugging figure (stencil style); sunrise/sunset = half sun on a horizon with up/down arrow. Paths are in the prototype source (`ic` object). No emoji.

## The map

- **Projection:** north-pole-centred azimuthal, radial distance `r = R * ((90 - lat) / 152) ^ 0.74` (north enlarged, south compressed, clipped at ~62°S so South America and Africa are whole). Angle: longitude 0 points down, east is counter-clockwise (`x = C + r cos(90° - lon)`, `y = C + r sin(90° - lon)`). Prototype uses C=400, R=330 in an SVG viewBox padded 112.
- **Land:** Natural Earth 110m land, merged, simplified (topojson-simplify planar weight 0.5) and smoothed with Catmull-Rom (d3-shape `curveCatmullRomClosed`, alpha 0.5), then dropped tiny islands. One dark silhouette with a light coastline. **No country borders and no highlighted countries** (an earlier dotted US/India outline was removed as favouritism; this also matches the tech spec's "neutral land geometry"). Attribution: Natural Earth (public domain) via world-atlas.
- **Slices:** 24 nominal 15° wedges (UTC−11 … UTC+12), separated by 3px gaps in the page background colour. They are nominal hours, not legal zone borders; say so somewhere in the UI. Half-hour zones (IST +5:30) get a 15° wedge centred on their own offset.
- **Slice tint:** each 5° sub-wedge is filled with the sky colour for its local time at the selected instant (opacity 0.75 dark / 0.85 light), so the ocean carries the sky and the land stays a silhouette.
- **Slice codes:** every slice shows the common code for that offset on the chosen date (light blue `#AFC6F0`, 13px, 900, with a halo). Hidden for slices already added or within 1h of an added half-hour zone. Representative zone per offset: prefer São Paulo, London, Berlin, New York, Chicago, Denver, Los Angeles, Kolkata, Tokyo, Shanghai, Sydney, Dubai, then any zone with that offset.
- **States:** idle (code only) · hover (lifted 10px with a drop shadow, filled with the vivid sky colour, 14px rounded stroke, tooltip "Click to add CET · Central Europe · 4:00 PM") · added (vivid rim 7px, rounded corners, faint vivid fill, badge "EST 10a" with a vivid ring) · selected (open: Q7).
- **Sky ring:** outside the map, 144 arc pieces (2.5° each) coloured by local time; thin notches at slice boundaries; hour labels outside. Four marker pills replace those labels: **7 AM morning** (sunrise glyph), **noon**, **7 PM evening** (sunset glyph), **midnight**. Pills are filled with their own sky colour.
- **Night:** computed from the real sun position for the selected instant (NOAA approximation; subsolar point from declination + GMST). For each 2° of longitude the dark part is a single radial interval; bisect for the boundary latitude where solar altitude = −0.833° (sunrise/sunset), −6°, −12°, −18° and layer four translucent fills. Changes correctly with season and time. Default faint (open: Q2); user-toggleable in Settings.
- The map is a picker and a context view. Time is not dragged on the map (the round-5 clock handle was rejected).

## Day bars (timeline)

- X axis: the reference zone's civil day, midnight → midnight (reference = first zone, i.e. the device zone).
- One row per zone: code (19px 900) + name · UTC offset; **24 rounded blocks, one per hour**, all filled from one horizontal gradient of that zone's local sky colours, so the blocks show slices of a continuous gradient (Q3). Local-time marks inside the row at 12a, 7a, 12p, 7p. Right end: the zone's local time at the selected start.
- **Everyone row:** a rounded track at 15-minute precision; white (or ink) segments where everyone is in acceptable hours and at least one zone is in work hours; 45% white where everyone is awake but nobody is at work; empty otherwise.
- **Brackets** above the rows over each window, with a pill: **Best** (thumbs up, solid) or **OK** (shrug, outline). Nothing is shown for times when someone is asleep (no thumbs-down).
- **Handle:** outline frame spanning the meeting length, grip with three vertical lines below the bars. Drag anywhere on the bars (15-minute snap), keyboard: arrows ±15 min, Shift ±60, Home/End. `role="slider"` with aria-valuetext.
- Phone (<700px): narrower viewBox (520), labels every 6h, "All" instead of "Everyone", no right-end times.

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
- No eligible start: show "No time keeps everyone between 7 AM and 9 PM" and the least-bad starts by total minutes outside, clearly labelled (spec: never present rest as availability).

Worked example (spec): Mon 7 Dec 2026, EST reference, PST/EST/IST, 15 min → 10:00 and 10:15 AM EST are Best; 8:30 and 8:45 PM EST are OK (India Tue 7:00 AM). With 30 min → 10:00 AM is Best, 8:30 PM OK.

## Decisions log (what David asked for, by round)

- R1: four directions; liked mochi + smoky glass ideas.
- R2: wanted the **top-down polar map with pie-slice time zones**, blue mochi look, medium-blue stencil outlines, day/night, add list on the right that lights up slices.
- R3: orange mornings / purple evenings; chunkier, rounder continents; type zone codes (EST, IST…) to light whole slices; bigger midnight→noon→midnight slider.
- R4: natural sky gradient instead of category colours; map front and centre, not in a card; full map to Antarctica; the flow starts with zones, not a time.
- R5: no green in the sky or for success; clear 7 AM / 7 PM markers; thumbs ratings; three grip lines; Map + Timeline only; clickable slices with codes; rich search dropdown.
- R6: no tabs (layout follows the flow); dark land, sky in the ocean; hover = bolder rounded own colour; no sideways thumb, no thumbs-down line; no handle on the map; one chunk per hour on phone.
- R7 (this round): highlights = vivid own colour (not white), rounded; **remove dotted country outlines**; one pill per hour with gradient inside; **default length 30 min** (spec default is 15: design decision); lighter/optional night; shrug for OK; probably **no share link** for now.

## Open questions (round 7 boards)

| # | Question | Options | Prototype now |
|---|---|---|---|
| Q1 | How an added slice stands out | A vivid rim · B vivid fill · C glow · D white rim | A |
| Q2 | Night on the map | A faint · B off · C sunrise/sunset line only · D strong | A (toggle in Settings) |
| Q3 | Day bar chunks | A hour pills with gradient · B half-hour pills · C one smooth bar · D hour pills flat | A |
| Q4 | "OK" mark | A shrug figure · B dashed thumb · C tilde · D word only | A |
| Q5 | Adding → timeline | A button + Enter · B automatic after 2nd zone · C both always visible · D 1-2-3 steps | A |
| Q6 | Sharing | A no link (copy summary + .ics) · B link on result only · C link in header · D copy text only | A |
| Q7 | Selected slice | A flat with rim · B lift · C lift + dim others · D bigger badge | A |

Also still open: land colour treatment (canvas round 6, T3: A dark land is current); whether profiles get names/schedules in this UI (the spec supports editable schedules; the design so far uses one default schedule for everyone).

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
