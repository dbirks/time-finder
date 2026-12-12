# 0020 — Hours around the map become a setting, off by default

Status: Accepted (2026-12-12). Changes ADR-0017 item 2 (rim hours always shown) and answers ADR-0018 open question D2.

## Context

The round-16 prototype that the phone app must match has no hour labels around the phone map. Its only time cues on the map are the slice tint, the night shadow, the "EST 10:15a" labels and the rim sun. ADR-0017 had added moving rim hour labels at David's request in the previous round. Question D2 (keep them?) was not answered.

## Decision

- The rim hour labels stay in the app as a Settings option, "Hours around the map".
- The option is **off by default**, so the default phone screen matches round 16.
- With the option off, the phone disc uses the larger viewBox.
- The desktop sky ring keeps its own hour labels and its 7 AM / noon / 7 PM / midnight markers, unchanged.
- The setting is stored on the device like the map-centre option (ADR-0014).

## Consequences

- One tap brings back what ADR-0017 built. If David wants the hours shown by default again, only the default flips.
- rim-hours e2e turns the setting on first; the one-screen e2e asserts that the phone map has no rim hour labels by default.
