# Architecture decision records

One file per decision: `NNNN-short-title.md`, numbered in order. Sections: Status, Date, Context, Decision, Consequences.

ADRs are append-only. Never rewrite an accepted ADR. When a decision changes, write a new ADR that supersedes it, and change only the old one's Status line to `Superseded by NNNN`.

| ADR | Title | Status |
|---|---|---|
| [0001](0001-hosting-and-delivery.md) | Hosting, deploy approval and delivery workflow | Accepted |
| [0002](0002-build-process.md) | Build process: orchestrated workers, trunk-based, local deploys | Accepted |
| [0003](0003-adopt-design-handoff.md) | Adopt the round-7 design handoff as the UI source of truth | Accepted; Q6 (no share link) superseded by 0011 |
| [0004](0004-mcp-work-budget.md) | MCP work budget for the free Workers plan | Item 1 superseded by 0006 |
| [0005](0005-timezone-data-bundle.md) | Time zone data: js-joda 60-year-range bundle with a hard range guard | Accepted |
| [0006](0006-mcp-work-budget-measured.md) | MCP work budget lowered to 6,000 after live measurement | Accepted |
| [0007](0007-zone-codes-and-labels.md) | Zone codes: tzdb letter codes, then common codes, then a short offset | Accepted |
| [0008](0008-font-nunito.md) | Font: Nunito, self-hosted; the prototype screenshots show a fallback | Accepted |
| [0009](0009-phone-app-layout.md) | Phone layout behaves like an app, not a long page | Accepted |
| [0010](0010-find-a-time-button.md) | The landing button says "Find a time" | Accepted; superseded on phone by 0018 |
| [0011](0011-share-links-query-parameters.md) | Share links use readable query parameters | Accepted |
| [0012](0012-handoff-round-9.md) | Adopt handoff rounds 8–9 (open questions take the prototype defaults) | Accepted; rim and tap card superseded by 0013; items 1–3 partly superseded by 0015 |
| [0013](0013-map-shows-now-and-tap-toggles.md) | The map opens on the current time, and a tap adds or removes a zone | Accepted; item 4 outline partly superseded by 0015 |
| [0014](0014-south-pole-map-option.md) | A Settings option centres the map on the South Pole | Accepted; UI parts superseded by 0022 |
| [0015](0015-handoff-round-10.md) | Adopt handoff round 10 (open questions take option A) | Accepted; parts superseded by 0016 |
| [0016](0016-handoff-round-11.md) | Adopt handoff round 11 (wheel logo, palette B, +N tray, grid snap, no-great-time wording) | Accepted; tray, answer card and results screen superseded by 0018 |
| [0017](0017-time-dial-rim-hours-viewer-zone.md) | Time dial on the start screen, moving rim hours, answer in the viewer's zone | Accepted; items 1 and 3 superseded by 0018, item 2 default changed by 0020; UI parts superseded by 0022 |
| [0018](0018-one-screen-round-16.md) | One screen: sky beads, full-screen zone picker, Everyone's day (rounds 12–16) | Accepted; desktop clause and reference day superseded by 0019; UI parts superseded by 0022 |
| [0019](0019-one-screen-everywhere-viewer-day.md) | One screen on desktop too; the day and every time are in the viewer's zone | Accepted; UI parts superseded by 0022 |
| [0020](0020-rim-hours-setting.md) | Hours around the map become a setting, off by default | Accepted; UI parts superseded by 0022 |
| [0021](0021-slice-code-representatives.md) | Slice codes pick the same representative zone as the round-16 prototype | Accepted |
| [0022](0022-final-design.md) | Final design (after round 20): two-column desktop, no answer line, sun outside the rim, Compare time zones, theme-only Settings | Accepted; logo and copy parts superseded by 0023; light-mode FAB halo superseded by 0026; strong hour label superseded by 0027; now-marker fade superseded by 0028 |
| [0023](0023-timezone-pie.md) | timezone pie: name, logo, domain in two stages, installable app, round 22 touches | Accepted; AM/PM and calendar footer superseded by 0024 |
| [0024](0024-lowercase-am-pm-and-touches.md) | Lower-case am/pm, no shared-link notice, plainer calendar text, smoother map and sun | Accepted; item 4 superseded by 0025 |
| [0025](0025-intro-order.md) | Intro card order: the promise first, then the logo | Accepted |
| [0026](0026-light-fab-shadow.md) | The search button in light mode has a shadow, not a halo | Accepted |
| [0027](0027-fixed-axis-labels-dock-gap.md) | The time bar always shows 12 am, 6 am, noon, 6 pm, 12 am; more room above the buttons | Accepted |
| [0028](0028-now-pointer-fades.md) | The "now" pointer fades with the word | Accepted |
