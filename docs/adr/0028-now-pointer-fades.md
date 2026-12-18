# ADR-0028: The "now" pointer fades with the word

- Status: accepted (2026-12-17)
- Supersedes: the "now" marker fade of ADR-0022 item 5 (design/handoff/README.md "The time bar"), which
  faded only the word

## Context

When the ball slides within 26 units of now, the grey "now" word fades out so the ball can cover it, but
the small grey pointer under it stayed. A lone arrow next to the ball looked like a leftover.

## Decision

The pointer fades out and back in together with the word: same condition (`nowWordFaded`), same 0.25 s
opacity transition, no transition under reduced motion. The marker stays clickable and keeps its DOM node.
