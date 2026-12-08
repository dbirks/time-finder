# 0010. The landing button says "Find a time"

- Status: Accepted
- Date: 2026-12-08
- Changes: the landing button label in `design/handoff/README.md` ("Line them up →"); ADR-0003 stays the source of truth for everything else

## Context

The handoff labels the button that moves from adding zones to the results screen "Line them up →". The maintainer found the phrasing odd on first use (2026-12-08) and chose "Find a time" from the proposed options.

## Decision

The button reads **"Find a time →"**, with the same accessible name. Help text that names the button uses the same words. The stage names in code (`add`, `lined`) stay as they are.

## Consequences

- The UI and tests use "Find a time". The handoff README and prototype screenshots keep the old label as historical design input.
