# 0018 — One screen: sky beads, full-screen zone picker, Everyone's day (handoff rounds 12–16)

Status: Accepted (2026-12-11). On phone it supersedes ADR-0017 items 1 and 3, ADR-0010 (Find a time button), and the parts of ADR-0015/0016 that describe the results screen, the zone tray and the answer card; desktop keeps those until handoff question W is decided. ADR-0017 item 2 (rim hours), ADR-0011 (share links), ADR-0013 (map opens on now, tap toggles) and ADR-0014 (South Pole option) stay in force.

## Context

Design rounds 12–16 (`design/handoff/README.md`, prototype `design/handoff/prototype/index.html`, canvas pages R12–R16) replaced the two-screen flow. David tried five day sliders (R12), then "one bar, one ball" (R13), and picked **sky beads** (R14). In R14 he chose layout B: one screen and no results page. R15 collapsed search into a button that opens a full-screen picker, dropped the zone tray and the length picker, made the date a small chip, and added an "Everyone's day" view. R16 made the bottom of the screen stop looking like a drawer, moved search to a round button under the header, added a first-visit intro, made Share copy at once, offered three Best/OK markings, and made Everyone's day a full-screen page.

## Decision

1. **One screen on phone.** Below 700 px the page has a header, the map, a status line and a dock. There is no results screen and no "Find a time" step: once two zones are in, the answer is live.
   - Header: logo and "Time Finder", then Share (only when at least one zone is in) and Settings.
   - Map: fills the space that is left. A round 56 px **search button** sits at the top right over the map, with a badge showing the zone count. It opens the zone picker (item 4).
   - Status line under the map: one line, fixed height, as before (hover, scrub, "Added IST · India").
   - Dock: this is not a card and has no handle.
     - The answer line (item 3) and the date chip.
     - The sky beads (item 2).
     - Two buttons side by side: **Everyone's day** (ghost style, shown once a zone exists) and **Add to calendar** (primary style, two or more zones). With fewer zones, the primary button reads "Add time zones" or "Add another zone" and opens the picker.
     - Swiping up on the answer row opens Everyone's day; swiping down there closes it.
   - **Desktop (700 px and up) keeps the round-11 layout** (ADR-0016 and ADR-0017: start screen, Find a time, results screen with day bars) until handoff question W is decided. Shared model pieces (answer line, windows, pickable slices, map labels, rim sun) apply to both.
2. **Sky beads replace the time dial** (supersedes ADR-0017 item 1).
   - A row of 25 beads, one per hour from midnight to midnight of the reference day. Each bead has the sky colour for its hour.
   - Beads near the chosen time swell like the Mac dock: radius 5.4 + 6·e^(−d²/3.2), where d is the distance in hours.
   - A ring marks the chosen time. A small triangle above the row marks now.
   - A bubble above the ring reads "10:15 AM EST · Best", "· OK" or "· someone's asleep". It is filled for Best, outlined for OK and grey for asleep, and it is clamped inside the row.
   - When the chosen time is 15 minutes or more from now, a **Now** chip appears on the far side of the bubble and returns the time to now.
   - Labels under the row: 12a, 6a, noon, 6p and 12a. The chosen hour is shown in strong type, and the fixed labels within 2 h of it are hidden.
   - Dragging or tapping anywhere on the row snaps to 15 minutes, within 0 to 1440 − length.
   - The beads start at the current time, snapped to 15 minutes.
   - Keyboard: `role="slider"`; ←/→ ±15 min, Shift ±60, Home/End.
   - During a drag, only the beads, the map, the answer line and any open Everyone's day are redrawn.
   - **Best/OK marks** under the beads, chosen in Settings:
     - Brackets (default): a bracket under each window labelled "Best", or dashed and labelled "OK".
     - Band: a capsule behind the beads, solid for Best and dashed for OK.
     - Dots: one per hour, a dot for Best and a ring for OK.
   - **Length is fixed at 30 minutes** and has no picker. A share link's `len` is still honoured.
   - **Date chip:** reads "Today" or "Dec 14". It opens the native date picker and is highlighted when the date is not today.
3. **Answer line** (supersedes the answer card, the headline copy of ADR-0016 and ADR-0017 item 3, and the "Times for everyone" popover).
   - When the time is Best or OK: a thumb or tilde, then "**Best** 9–11 AM EST" with the range of the window the time is in.
   - When someone is asleep: "**IST** 2:00 AM too early" or "… too late" for the first zone out of hours, then "+N" for the others.
   - A "Best ›" or "Least bad ›" link jumps to the top window (on the grid) or the top least-bad time. It is hidden when the time is already in that window.
   - With fewer than two zones: "Add one more zone to find a time" or "Add time zones to find a time".
   - The engine's reference day stays the first zone's. The device's zone is added first on a first visit, so the two usually match. The line carries a `title` with the UTC time.
4. **Full-screen zone picker** (replaces the zone tray, the chips, "+N", the inline search and ADR-0010).
   - It opens from the search button as a frosted overlay that grows from the button.
   - Top: the search box (same search model as now) and a close button.
   - While the box is empty:
     - "N zones" and **Clear all**. Clear all shows the toast "Cleared 3 zones · Undo" for 4 s.
     - One row per zone: mini globe in its sky colour at the chosen time, code, name · offset, local time at the chosen time, and ×.
     - **Quick add**: chips for up to 8 popular zones not yet added.
   - Picking a match adds it, clears the box and keeps the picker open. **Done** is sticky at the bottom.
   - Esc, or Enter in an empty box, closes the picker.
5. **Everyone's day** (replaces the day bars, "When it works" and the results screen).
   - A full-screen page that slides up over the map. The chevron, a swipe down or Esc closes it.
   - Top row: the chevron, "Everyone's day" and the date chip. Under it, the answer line, then "N zones · EST day" and a Bars/Beads switch.
   - **Bars** (default): one row per zone.
     - The code with "name · offset", and the local time at the chosen time on the right (+1/−1 when the day differs).
     - 24 hour pills filled with that zone's sky gradient.
     - Every row outlines **exactly one hour pill**, the hour of the chosen time.
     - A last row, **Everyone**, shows a solid pill for Best, a ring for OK and grey otherwise, with the rating word on the right.
     - Tapping or dragging picks whole hours; the keyboard moves ±60 min.
   - **Beads:** one bead string per zone, coloured by that zone's own sky, with the meeting as a frame across them and an All row.
   - Below the view: "When it works" (up to 3 windows) or "Least bad times", then Add to calendar.
6. **Map.**
   - Every hour slice can be picked. When no catalogue zone sits on that offset on the date, the slice picks a far-off zone that does (Gambier for UTC−9 in June) or a plain offset (`Etc/GMT+9`, shown as "UTC−9").
   - Added zones are labelled "EST 10:15a" at the chosen time. The labels have a fixed width and tabular digits, so they never jiggle.
   - A small sun on the rim at the subsolar longitude moves with the time. The map itself never turns.
   - Rim hours (ADR-0017 item 2) stay.
7. **First visit.**
   - A card shows the wheel logo, "Time Finder", one lead sentence, three steps and "Get started". The copy is in the prototype's `introHTML()`.
   - It is shown once per device: `tf-intro-seen` in localStorage, which stays on the device.
   - Settings › About opens it again.
8. **Share** copies the link at once and shows the toast "Link copied". If the clipboard is blocked, it shows the panel with the URL. With two or more zones the link always carries `at=HH:MM` (ADR-0011).
9. **Settings:** Theme, Best/OK marks (Brackets/Band/Dots), the map centre (ADR-0014) and About.
10. **Removed on phone** (desktop keeps them until W):
    - the results screen and the LinedUp layout;
    - the Find a time button;
    - the zone tray, chips and "+N";
    - the length picker;
    - the Hours/Half hours toggle (hours only);
    - the answer card and the "Times for everyone" popover;
    - the map sheet and the mini disc;
    - the TimeDial;
    - the phone results screen.

## Consequences

- The scheduling engine, MCP tools and share-link format do not change. The share link's `at` is now always written when there are two or more zones.
- Most web e2e specs (flow, share, phone, time-dial, everyone-times) are rewritten around the one screen. Tests that need a quiet first screen set `tf-intro-seen` before the page loads.
- Open questions for David:
  - **D1 (= handoff W):** the desktop layout for the one-screen idea: keep round 11, a side panel, or the same column centred.
  - **D2:** keep the rim hours (built in ADR-0017, not in the R16 prototype)?
  - **D3:** the reference zone is the first zone, not always the viewer's zone. Is that OK?
