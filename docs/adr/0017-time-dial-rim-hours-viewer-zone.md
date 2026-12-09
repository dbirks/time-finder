# 0017 — Time dial on the start screen, rim hours, answer in the viewer's zone

Status: Accepted (2026-12-09). Extends ADR-0013 item 1 (map shows now) and ADR-0016 item 3 (headline); neither is superseded.

## Context

User feedback after round 11: the start screen should let you slide through a 24-hour day and watch day and night move across the map, so you can see at a glance that "about midday works, India is asleep" before going to the results. The rim should say what time it is around the world ("3P, 4P…"), moving as you slide. On the results screen the answer should read in the viewer's own zone ("8:30 PM Eastern (EST) looks like the best time") with a tap-to-open list of everyone's times.

## Decision

1. **Time dial (start screen).** A horizontal "tuning dial" strip sits in the dock above the zone tray. A fixed centre needle marks the shown instant; the strip of hours (device zone, sky-palette colours, ticks every hour, labels every 3 h: `12A 3A 6A 9A 12P 3P 6P 9P`) slides under it as you drag. It spans now − 12 h to now + 24 h (clamped). The needle shows the time ("8:30 PM EST") and a sun or moon glyph for the device zone's hour.
   - **Now detent:** a "Now" notch on the strip. Within ±20 minutes of now the dial sticks to now (rubber-band: finger travel inside the detent moves the value by 0 until you pass it). Released elsewhere it rests at the nearest 5 minutes. A "Now" button appears when the dial is off now and returns to it.
   - **Keyboard:** `role="slider"`, arrows ±15 min, PageUp/PageDown ±1 h, Home = now; `aria-valuetext` = "8:30 PM EST, in 2 hours".
   - **Motion:** a short sunrise of the needle glyph on first show; none under `prefers-reduced-motion`. The map instant is never animated, so pinned-clock tests stay exact.
   - The dial stores an offset from now (`null` = live now), so "now" keeps ticking.
   - The map, night shading, slice times and status line all read the dial's instant. "Find a time" does not take the dial's time; the results screen keeps its own date/start controls.
2. **Rim hours.** Whole-hour labels sit outside the map rim at the longitude where mean solar time (UTC + lon/15) is that hour, so they move continuously with the instant and need not line up with slice edges. Desktop keeps the sky ring and moves its hour labels to these positions; phone gets compact labels every 3 h (`3P`) just outside the rim, without the ring band.
3. **Answer in the viewer's zone.** The headline formats its time in the device zone (`deviceZone()` in clock.ts, the one allowed host-Intl read), with the zone's long name and code: "8:30 PM Eastern (EST) looks like the best time". The engine's reference day is unchanged (first zone). Under the headline, a "Times for everyone ▾" button opens a popover with an up-arrow listing every zone: long name, code, local start–end range ("8:30 – 9:30 PM", with the weekday when it differs from the viewer's day), the viewer's own zone first marked "You", and a last row in UTC. A length of 0 shows a single time.

## Consequences

- The start screen dock grows by one ~56 px row; the map gives up that height on phone. The no-scroll rule (ADR-0013) still holds.
- Headline copy changes; e2e tests that match headline text pin the device zone through Playwright's `timezoneId`.
