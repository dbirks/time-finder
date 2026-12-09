# 0015. Adopt handoff round 10

- Status: Accepted; logo, per-zone answer list, scrolling tray, 15-minute snap, least-bad list and palette A superseded by [ADR-0016](0016-handoff-round-11.md)
- Date: 2026-12-09
- Supersedes: [ADR-0012](0012-handoff-round-9.md) item 2 (phone results map banner), item 3 (black chips with a White labels setting) and item 1's Settings toggle (the sky ring itself stays on the desktop start screen); [ADR-0013](0013-map-shows-now-and-tap-toggles.md) item 4's thin outline and low fill (the wedge shape with small corners stays) and the wording of item 3's status line; [ADR-0009](0009-phone-app-layout.md) item 2 (the compact Date/Length/Check a time row: "Check a time" is removed)

## Context

The design session published round 10 of `design/handoff/` (README "Product flow", "The map", "Day bars", "When it works", "Settings", "Fixes for the live app", screenshots 01–15). It comes from the maintainer's walk-through of the live site on a phone at `d1191b3`. The maintainer asked for work to continue without questions. Round 10 leaves four questions and the logo open. The prototype does option A for each.

## Decision

Implement `design/handoff/README.md` as of round 10. Where a question is open, ship the prototype's option A:

1. **Q1, current time on the first screen:** the start map shows now (ADR-0013 item 1), and the time is shown only in the status line.
2. **Q2, lifting after a drag:** lifting the finger toggles the slot under it (add if missing, remove if present). Sliding off the map cancels.
3. **Q3, brackets over the day bars:** removed. The Everyone row and the "When it works" ranges carry the rating.
4. **Q4, half-hour zones on the map:** every half-hour zone on the chosen date is a pickable slot, but only IST is labelled. The others are named in the status line.
5. **Logo:** option A ("lit slices", `design/handoff/icons/logo-a.svg`).

Settled by round 10:

- The start screen fits the viewport and does not scroll. It has a slim header with no theme button (theme moves into Settings as System / Light / Dark), a 56 px search, the map filling the space between them, and a fixed-height one-line status line. A bottom dock holds the zone tray and the Find a time button. The tray has a fixed height, Clear all with an Undo toast, and the button text says what is missing.
- Map highlights keep the slice's wedge with small corners. Added slices get a vivid fill at 62% and a lighter vivid border, 9 units on the phone and 7 on desktop. Slice codes are white, bigger and nearer the rim. Added labels are white pills; the label-colour setting and the sky-ring setting are removed.
- Results put the answer first: a "‹ Zones" row, an answer card with every zone's local time, the date and the length, and a mini map disc that opens the map sheet on the phone (a small map card on desktop). Then the day bars, "When it works" as up to three ranges, and one **Add to calendar** button. The phone results banner and the "Check a time" input are removed.
- **Add to calendar** opens a menu with Google Calendar, Outlook (work or school), Outlook.com, a downloaded `.ics`, and Copy as text. The web entries are plain links the user opens, carrying the meeting as UTC instants. The app writes to no calendar, stores nothing and sends nothing itself. The "no calendar writes" rule (AGENTS.md) is unchanged.
- The day-bar handle frame covers the whole pills the meeting touches.

## Consequences

- The fix list in the handoff (IST tap bug, layout shift, off-centre handle, overlapping labels, 15-minute repeats) is closed by this round.
- The map setting values `skyRing` and `labelTone` stored before this ADR are ignored when read.
- Named teams with their own hours remain the largest missing PRODUCT_SPEC feature and are out of scope here.
