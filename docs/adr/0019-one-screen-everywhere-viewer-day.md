# 0019 — One screen on desktop too; the day and every time are in the viewer's zone

Status: Accepted (2026-12-12). Answers ADR-0018 open questions D1 (handoff question W) and D3. It supersedes ADR-0018's desktop clause in item 1 and item 3's "reference day stays the first zone's". It also retires what was left of ADR-0010, ADR-0015 and ADR-0016 (the results screen, tray and answer card) and ADR-0017 item 1 (time dial) on desktop.

## Context

David's answers to the round-16 questions, after the phone one screen shipped (2857842):
- **D1:** "Do desktop."
- **D3:** show times in the viewer's own zone, not the first zone's.

## Decision

1. **Desktop uses the one screen** (ADR-0018 items 1–9), so there is a single layout at every width.
   - At 700 px and up, the map takes the height left between the header and the dock. It keeps the desktop extras: the sky ring with its marker pills, and the anchored hover label ("Click to add GMT · UK · UTC+0").
   - The dock (answer line, date chip, beads, buttons) is a centred column at most 560 px wide.
   - Everyone's day stays full screen, with its content in a centred column at most 560 px wide.
   - The zone picker's column stays 430 px wide.
   - Removed everywhere:
     - Landing, LinedUp and the results stage;
     - the Find a time button;
     - the zone tray, chips and "+N";
     - the length picker and the Hours/Half hours toggle;
     - the answer card and the "Times for everyone" popover;
     - the map sheet and the mini disc;
     - the TimeDial;
     - the two-column desktop layout.
2. **The day belongs to the viewer.**
   - The reference day, which sets midnight to midnight for the beads, the bars and the windows, is the viewer's device zone: `deviceZone()` in clock.ts, the one allowed host-Intl read.
   - Every time the UI shows in "reference" terms uses that zone and its code:
     - the bead bubble and labels;
     - the answer line;
     - "EST day" in Everyone's day;
     - the "When it works" titles;
     - the calendar summary's first line.
   - The device zone does not have to be one of the meeting's zones.
   - The model takes an explicit `referenceZone` in `ModelInput`. Without it, it falls back to the first zone, so MCP and the engine are unchanged.
3. **Share links keep their format** (ADR-0011): `at=HH:MM` is still the wall time in the link's **first zone**. The app converts on write (pick instant → first zone's wall time) and on read (first zone's wall time on `date` → instant → the viewer's day). So a link opened in another zone lands on the same instant.

## Consequences

- One layout to test. The desktop e2e specs move to the one-screen flow.
- Pinned-clock e2e tests fix the viewer's zone with Playwright `timezoneId`.
- A viewer whose own zone is far from everyone (for example, planning a London–Tokyo call from New York) sees the day from their own midnight, so good windows can wrap across midnight. Windows are still cut at the day's edges, as before.
