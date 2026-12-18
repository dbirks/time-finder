# ADR-0026: The search button in light mode has a shadow, not a halo

- Status: accepted (2026-12-17)
- Supersedes: the light-mode part of the "Map area" FAB halo in design/handoff/README.md, carried by ADR-0022 item 4

## Context

The round search button over the map has a 6 px halo in the page colour, then a drop shadow. On the dark
theme the halo melts into the map. On the light theme it shows as a pale ring around the button, which
reads as a mistake rather than depth.

## Decision

In light mode the button has no halo. It keeps only a soft navy shadow, `0 6px 18px rgba(29, 53, 87, 0.18)`,
the same family as the other light-mode buttons (`.dock-btns .go`). Dark mode is unchanged.

## Consequences

The prototype still draws the halo in both themes; the comparison checks position and size, not shadow, so
it is unaffected.
