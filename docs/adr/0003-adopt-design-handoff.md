# 0003. Adopt the round-7 design handoff as the UI source of truth

- Status: Accepted; item 6, Q6 (no share link) superseded by [0011](0011-share-links-query-parameters.md); item 6, Q1–Q5 and Q7 superseded by [0012](0012-handoff-round-9.md)
- Date: 2026-12-08
- Supersedes: ADR-0002 item 5 (Mochi placeholder styling)

## Context

A separate design process (seven rounds) produced a working prototype, tokens, icons and polar-map data, committed under `design/handoff/` with a living `README.md`. It differs from `docs/DESIGN_BRIEF.md` in several places.

## Decision

1. `design/handoff/README.md` is the source of truth for look, layout and interaction. `docs/SCHEDULER_SPEC.md` still rules scheduling semantics; the prototype's simplified ranking, Intl offsets, noon-sampled offsets and hand-made catalogs are not copied.
2. The UI follows the flow (add zones on a polar map → lined-up day bars → optional bigger map) with no view tabs. Rings, globe and flat-map views from the brief are deferred; the polar map replaces them for now. This supersedes the five-view switcher and the Phase 2 view list.
3. Visual system: handoff tokens (dark default, light via `[data-theme="light"]`), Nunito, sky-colour gradient for every time-of-day element, no green, handoff icons. The Mochi placeholder tokens and icons in `packages/ui` are replaced.
4. Every zone uses one default schedule (preferred 09:00–17:00, acceptable 07:00–21:00, all days) until per-zone schedule editing is designed. The engine contracts keep full per-profile schedules.
5. Default meeting length is 30 minutes (the product spec proposed 15).
6. Open round-7 questions take the prototype's current answer (option A for Q1–Q7): vivid rim for added slices, faint night with a Settings toggle, hour pills with gradient, shrug for OK, button + Enter to line up, no share link (copy summary and `.ics` only), flat selected slice with rim.
7. "Best" = eligible with at least one zone's preferred minutes; "OK" = eligible with none. Order within the list comes from the engine comparator, with diversification.

## Consequences

- The share-link feature (ShareConfig in contracts) stays in the engine contracts but has no UI for now.
- Later design rounds update the handoff README; changes that alter these decisions get a new ADR.
