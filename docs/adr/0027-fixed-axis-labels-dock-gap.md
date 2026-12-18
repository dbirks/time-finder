# ADR-0027: The time bar always shows 12 am, 6 am, noon, 6 pm, 12 am; more room above the buttons

- Status: accepted (2026-12-17)
- Supersedes: the "strong hour label" of the time bar (design/handoff/README.md "The time bar", ADR-0022
  item 2 as lower-cased by ADR-0024 item 1), and the 8 px gap of the phone dock

## Context

Under the beads the bar showed fixed labels at 12 am, 6 am, noon, 6 pm and 12 am, but put a bold label
for the chosen hour (say "7 pm") in their place and hid any fixed label within two hours of it. The axis
then read "12 am, 6 am, noon, 7 pm": uneven steps that are hard to read as a scale. The chosen time is
already shown exactly in the bubble above the beads. On the phone the labels also sat tight against the
Compare time zones and Add time zone buttons.

## Decision

1. The five fixed labels are always shown, never hidden, in the regular label style. There is no bold
   chosen-hour label any more; the bubble carries the chosen time.
2. On the phone the dock's gap between the time bar and the buttons goes from 8 px to 16 px.

## Consequences

`isFixedLabelVisible` and the `.tf-beads__label--strong` text are removed, with their tests updated.
