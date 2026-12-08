# Design agent brief

Design Time Finder as an approachable, visually distinctive global time instrument, not a generic SaaS dashboard. Explore two directions: soft Mochi-like rounded forms, warm neutral surfaces, tactile controls and restrained color; and smoky/frosted glass over a calm geographic or astronomical background. A hybrid may be best, but use opaque high-contrast surfaces behind text and chart labels. No reference product or final branding selected. Do not mimic another product's exact visual identity. Deliver editable design tokens, SVG assets and interaction/state annotations, not only hero mockups.

## Shared screen anatomy

- Header: Time Finder wordmark, view switcher, theme and settings. Custom original SVG icons for rings, polar, globe, flat map, timeline; visually distinct at 16/24px, accessible labels and focus rings.
- Main: visualization with a shared time selector, reference zone, selected date and duration. On desktop, optional adjacent compact team/impact panel; on mobile, stack panels and provide sticky essential controls.
- Teams: add/edit/remove/reorder, city/zone search, working schedule editor, multiple teams in same zone, labels and local day/time.
- Recommendations: suggested time(s) with start/end per team, preferred/acceptable/rest/blocked durations, best-fit and most-affected callouts including ties, clear reason text. No false certainty or opaque fairness score. Make “no common preferred time” and “no acceptable meeting” distinct. Explain schedule assumptions, not actual calendar availability.
- Accessible alternative: tabular/timeline controls for every essential interaction. No required dragging, color-only meaning or hover-only information. Screen-reader labels and keyboard controls with sensible order; WCAG AA contrast and reduced-motion mode. Touch targets 44px preferred.

## View behavior

All views represent the same absolute instant, duration, reference date/zone, profiles and recommendations. Switching never resets input. Changing camera orientation never changes meeting time. Selection of location marker can focus a team without altering time. Date rollover visibly labeled. Time slider and direct input always available.

1. Rings (primary): common reference-zone 24-hour dial; separate ring per team, ordered and labeled; color/pattern represents local schedule mapped to common absolute timeline. Selected meeting wedge shows full duration and crosses midnight gracefully. Highlight acceptable overlap and candidate starts. On DST days show skipped/repeated hours and offset choice, use timeline fallback for precision; never imply a nominal 24-hour diagram is authoritative. Handle many rings via grouping, scroll or collapse without hiding data silently. Clearly identify reference-zone clock labels.
2. Polar: azimuthal Earth centered on a pole, toggle pole or move camera if useful. Mark team cities; approximate meridians are not legal zone borders. If a full-world polar projection is too distorted, choose sensible clipping and explain. Geography view is not the rings view.
3. Globe: drag to rotate orthographic projection; zoom optional; backside markers indicated via list, never falsely drawn on visible face; optional reset and fit visible teams. Independent time control and daylight shading.
4. Flat map: Equal Earth or other neutral projection; all team locations, clustering at low zoom, day/night shading, antimeridian handling. No external map API required.
5. Timeline: readable horizontal rows with precise dates/times, selectable meeting window, DST gap/fold labels, print-friendly and keyboard-accessible.

## Visual semantics

Preferred = green/teal; stretch = amber; rest = muted slate; blocked = red plus pattern; selected = high-contrast outline. These are proposed semantic colors; design agent chooses accessible tokens for both themes. Daylight/night shading is independent and visually distinct from working/rest hours. Show legend and local time text. Do not infer work from sunrise/sunset. Missing coordinates omit daylight/marker and retain profile in lists.

## Deliverables

Desktop/mobile high-fidelity layouts; light/dark theme; original SVG view icons; full component variants; selection, loading, error, empty/no overlap, too many teams, DST ambiguity, long labels and no geography states; responsive layout; interaction prototype; token map and implementation notes. Start with rings and timeline, then map modes. Include comparison of Mochi and smoky-glass directions and explain contrast/performance tradeoffs. Design should work without WebGL and heavy backdrop-filter on all chart elements. Include static fallback for motion and low-power devices.
