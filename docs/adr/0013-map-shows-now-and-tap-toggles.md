# 0013. The map opens on the current time, and a tap adds or removes a zone

- Status: Accepted; item 4 outline and fill, and item 3 status wording, superseded by [ADR-0015](0015-handoff-round-10.md)
- Date: 2026-12-08
- Supersedes: [ADR-0012](0012-handoff-round-9.md) "Q1/Q7" (the 10px rim with rounded corners) and the phone tap card from round 9 (R9 "phone disc with tap card")

## Context

After trying round 9 on a phone in the evening (US Eastern), the maintainer reported:

- The landing map showed early morning over the eastern US although it was night there. The landing map drew the instant of the day's suggested meeting time, not the current time.
- Tapping a slice opened a card with Add or Remove, which was one step too many.
- The highlight on a tapped or added slice hid the slice's code, and its very round, thick rim no longer matched the slice underneath.
- On the phone the landing page could be dragged up a long way for no reason.

## Decision

1. **The landing map shows now.** Before "Find a time", the map draws the current instant, with the sun, night and twilight for that instant, and moves forward once a minute. The results map still draws the selected meeting time. Night is computed from the sun's elevation at that instant, so the shape of day and night follows the date and the season in both hemispheres.
2. **Current time comes from the site's own clock when it can.** On start the app reads the `Date` header of a `HEAD /healthz` request to its own origin. If that differs from the device clock by more than two seconds, the app adds the difference to every reading of the device clock. If the request fails, it uses the device clock. No third-party time service is contacted and nothing is sent. `apps/web/src/clock.ts` remains the only place that reads the time.
3. **A tap adds or removes.** A tap or click on a slice that is not added adds it. A tap or click on an added slice removes the zones that slice shows. There is no tap card and no "already in" toast. On the phone, a line under the map names the slice last tapped and its offset, for example "Added MT · Mountain Time · UTC−7".
4. **Highlights match the slice.** Hover, tap and added highlights follow the slice's own wedge, with small rounded corners of about 3 units in the map's coordinate system, instead of the thick round stroke. Slice codes and chips are drawn above every highlight, so they stay readable.
5. **The phone landing page does not slide.** When its content fits on the screen, the phone landing page does not scroll and does not overscroll.
