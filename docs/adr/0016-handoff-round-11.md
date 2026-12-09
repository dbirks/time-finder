# 0016. Adopt handoff round 11

- Status: Accepted
- Date: 2026-12-09
- Supersedes: in [ADR-0015](0015-handoff-round-10.md), the logo choice (A), the per-zone time list in the answer card, the scrolling zone tray, the 15-minute handle snap, the "Least bad times" presentation and the round-10 sky palette (A)

## Context

The design session published round 11 of `design/handoff/` (README "Decisions log" R11, "Open questions (round 11)", screenshots 16–22). It cleans up round 10 from the maintainer's notes. The handoff asks for the changes against ADR-0015 to be recorded in a new ADR. The maintainer asked for work to continue without questions. Where a question is open, the prototype's current choice ships.

## Decision

Implement `design/handoff/README.md` as of round 11:

1. **Logo:** the wheel of the day's sky colours (`design/handoff/icons/logo-wheel.svg`): noon at the top, midnight at the bottom, mornings on the left, with the thin light rim (open question L takes the rim).
2. **Sky palette B:** the dawn goes from dark blue through a soft lavender into yellow, and dusk keeps orange into purple (open question P takes B). Every element that shows a time of day uses it.
3. **Answer card:** rating badge, headline, Date and Length; the per-zone time list is removed. The headlines are:
   - Best: "10:00 AM EST works for everyone".
   - OK: "10:00 AM EST: everyone awake, nobody at work".
   - Bad pick when good times exist: "Someone's asleep at 3:00 AM. Try 10:00 AM".
   - Nothing works: "No great time. Least bad: around 8:00 PM PST", with the second group and the total hours outside 7 AM–9 PM on the line under it. There is no moon icon.

   A click anywhere on the date field opens the date picker. The length chevron sits 16 px in from the right edge.
4. **Result chips** each have a ×. Removing a zone so that fewer than two remain returns to the start screen.
5. **Zone tray:** no scrolling. It shows the chips that fit, then a solid "+N" chip that opens the list of all zones, where each zone has a ×.
6. **Handle snap:** whole hours in the Hours view, half hours in the Half hours view and on the phone hours. The arrow keys move one block, and Shift moves an hour. Switching views rounds the start to the new grid when that keeps a good time. Tapping a range picks its first start on the grid.
7. **Least bad times:** starts are grouped (within an hour of the smallest total, joined when less than an hour apart). Each row reads "Around 8:00 PM PST" with the time outside 7 AM–9 PM in hours and minutes. There are at most three rows.
8. **Map:**
   - Mini globes draw the zone's slice 18° wide in its vivid colour with a white outline.
   - The desktop hover label is anchored just outside the hovered slice.
   - Night is drawn as smooth polygons from 1° columns, and the sky tint uses 1.25° sub-wedges.
9. **Spacing:** the desktop title gets more space under it.

The open question about removing "the second bar" stays unanswered. The status line, the Everyone row and the zone tray all stay until the maintainer says which one was meant. Q1 (current time on the first screen) stays as ADR-0015 item 1.

## Consequences

- The South Pole view (ADR-0014), share links (ADR-0011) and the current-time start map (ADR-0013) must keep working in every changed view.
- Palette changes move every sky colour, so any test that pins a colour value changes with it.
