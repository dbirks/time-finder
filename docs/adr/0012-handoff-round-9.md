# 0012. Adopt handoff rounds 8–9

- Status: Accepted; "Q1/Q7" rim and the round-9 tap card superseded by [ADR-0013](0013-map-shows-now-and-tap-toggles.md); items 2, 3 and the item 1 setting superseded by [ADR-0015](0015-handoff-round-10.md)
- Date: 2026-12-08
- Supersedes: ADR-0003 item 6 for Q1–Q5 and Q7 (round-7 answers; Q6 is already superseded by [ADR-0011](0011-share-links-query-parameters.md)); [ADR-0009](0009-phone-app-layout.md) item 3 (phone result order)

## Context

The design session published rounds 8 and 9 of `design/handoff/` (README "Decisions log" R8–R9, prototype, screenshots 11–16). The maintainer asked for them to be implemented as they stand, without further questions. Round 9 leaves four questions open (R9-1, R9-2, Q1b, R9-3). The prototype already has a default for each.

## Decision

Implement `design/handoff/README.md` as of round 9. Where a question is open, ship the prototype's current behaviour:

1. **R9-1 sky ring:** kept on desktop, never on phone. Settings › "Sky ring around the map" turns it off.
2. **R9-2 phone results order:** zone chips, one row of compact controls, the **map banner** (the top of the disc with an icon-only Open map button), headline, day bars, best times. This replaces ADR-0009 item 3 ("answer first, map last"). The full-screen map sheet from ADR-0009 item 4 stays as what Open map opens.
3. **Q1b map chips:** black chip with a white border; Settings › "White labels" flips it.
4. **R9-3 half hours:** a desktop "Hours | Half hours" toggle under the day bars, Hours by default; phone always shows hours.

Settled round 8–9 answers that replace ADR-0003 item 6:

- **Q1/Q7:** every added slice has the same 10px vivid rim on its own edge with rounded corners, plus the big chip. There is no separate "selected" state.
- **Q2:** night shading is fainter.
- **Q3:** day bars use one pill per hour, with the gradient inside each pill.
- **Q4:** the OK mark is a tilde.
- **Q5:** the button reads "Find a time" (ADR-0010).

On phone, the landing map is the simple disc with slice codes, centred in the free space. Tapping a slice opens a bottom card with Add or Remove.

All other ADR-0009 items (fixed chrome, compact controls, local gestures, touch wording) still apply.

## Consequences

- Phone and desktop screens follow screenshots 11–16 and the round-9 README. The phone e2e tests follow this ADR.
- If the maintainer later settles R9-1 to R9-3 or Q1b differently, a new ADR records the change.
