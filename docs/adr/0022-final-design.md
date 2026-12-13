# 0022: Final design (after round 20)

Status: Accepted (2026-12-12).

Supersedes:
- the UI parts of ADR-0018;
- ADR-0019 item 1 (the centred desktop column);
- ADR-0017 item 2 (rim hours);
- ADR-0020 (the rim-hours setting);
- the Settings entries of ADR-0014.

Unchanged: ADR-0019 item 2 (every time in the viewer's zone), ADR-0021 (slice representatives), the engine, the MCP tools and the share-link format.

## Context

David signed off on the final design: the phone in round 19 and the desktop in round 20. The spec is `design/handoff/README.md` (fd6c3fd); the reference is `design/handoff/prototype/index.html`, the same page as https://claude.ai/artifact/Dr6d2kPnsyiYi1uwiuw8wQ. The README's section "What to change in the app" (items 1–34) is the delta from the app as of ADR-0021.

## Decision

Implement the README as written. Where the README and the prototype disagree, follow the README and record the difference for David.

1. **Layout.**
   - Below 700 px: the phone layout.
   - 700–979 px: the phone layout in a centred 430 px column.
   - 980 px and up: two columns. Map, status line and time bar on the left; a side panel on the right with search, zone chips, Compare bars, When it works, and a sticky Add to calendar.
   - The page never scrolls.
   - The answer line is removed. The date chip sits at the top left of the map.
2. **Time bar.**
   - No Now chip: a grey "now" word and pointer instead, with a 10-minute snap.
   - Bubble words are only Best, OK or Least bad.
   - Brackets are the only Best/OK marking, and "Least bad" brackets show when nothing is Best or OK.
   - Fixed height.
3. **Map.**
   - The sun sits outside the rim (R + 30) and can be dragged to change the time.
   - Night shading, rim hours and the sky ring are gone.
   - Added-zone labels dodge each other.
   - Every half-hour zone is labelled.
   - Taps are calmer, and the hint goes away for good after the first tap (`tf-hint-gone`).
4. **Zone picker.** Trash buttons, no Quick add, the FAB halo, and a `#3D7BD9` badge.
5. **Compare time zones** replaces Everyone's day. It shows bars only, with a grab bar and dotted least-bad pills.
6. **Add to calendar.**
   - Title "Meeting".
   - Plain-line description ending "Planned with Time Finder"; `<br>` in Outlook links.
   - The menu has an arrow pointing at the button.
7. **Settings** keeps only Theme and About. The South Pole code stays, but without a control.
8. **Intro** uses the final copy with four steps.
9. **When it works** rows list every zone except the viewer's own.
10. **Tokens and icons** take the final values from `design/handoff/tokens.*` and `icons/`.

## Consequences

- `AnswerLine`, `BeadLanes`, `NightLayer`, `RimHoursLayer` and `SkyRingLayer` leave the default rendering. Their settings go away; stored values are ignored.
- The e2e suite is rewritten around the final screens.
- An element-level comparison against the prototype's `#demo` state, on phone (390 × 844) and desktop (1440 × 900), is the acceptance check.
