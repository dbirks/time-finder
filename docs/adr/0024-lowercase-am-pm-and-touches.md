# 0024: Lower-case am/pm, no shared-link notice, plainer calendar text, smoother map

Status: Accepted (2026-12-17).

Supersedes the parts of ADR-0022 and ADR-0023 named below. The design handoff still shows the older versions; this ADR wins where they differ.

## Context

David used the round 22 build and asked for these changes.

## Decision

1. **am and pm are lower case everywhere**: "10:00 am EST", "EST 10:00 am", "6 pm". This changes ADR-0023's "AM/PM". "noon" stays.
2. **The "Opened from a shared link" notice is removed.** The link still opens the same zones and time, and the app still does not rewrite the address. This replaces item 5 of ADR-0011.
3. **The calendar event text is only the date and the zone lines.** The "Planned with timezone pie" footer and the length ("30 minutes") are gone from Google, Outlook, .ics and Copy. The event's start and end times still carry the length.
4. **The intro card leads with the promise**: "Find a good time to meet with your team.", then the name, then "A top-down view of the world…", then the steps.
5. **The map's sky has no visible lines.** The wedges overlap, so the background never shows between them, and the steps are finer.
6. **The sun never jumps.** It always moves from where it is drawn now, also when the direction changes or a drag starts in the middle of a glide.
7. **The "now" pointer is a symmetric triangle** centred on now. The old path had a sign error.

## Consequences

- Text comparisons with the prototype differ on am/pm, the intro and the notice.
- Links made by older builds still work; the share format is unchanged.
