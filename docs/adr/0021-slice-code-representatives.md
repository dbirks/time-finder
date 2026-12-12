# 0021: Slice codes pick the same representative zone as the round-16 prototype

Status: Accepted (2026-12-12).

## Context

The handoff's "The map" section gives the rule for the code on each hour slice: prefer São Paulo, London, Berlin, New York, Chicago, Denver, Los Angeles, Kolkata, Tokyo, Shanghai, Sydney and Dubai, then any zone with that offset.

The app's `representative()` (packages/geo) added two things that are not in that rule:
- a first pass that prefers zones currently on standard time;
- a fallback order by code tier and population.

Two consequences:
- On a December date, Sydney is on UTC+11 (AEDT). The app skipped it and labelled the +11 slice "NCT", and labelled the +10 slice "AEST" from a non-preferred zone.
- The fallback order chose different zones from the prototype for +12, +7, +3, +2 and −1: FJT, WIB, MSK, SAST and CVT, where the prototype shows PETT, ICT, TRT, EET and AZOT.

An element-by-element comparison of the live phone app against the round-16 prototype found these six codes as the only slice-label differences.

## Decision

`representative()` follows the prototype's `repZoneForOffset` (design/handoff/explorations/round16.html, the `PRIORITY` list and `ZONES` catalogue near lines 315–500):

1. The handoff priority list, in order, matched on the zone's **actual** offset at the given instant, with daylight time included. Sydney in December therefore represents +11 (AEDT).
2. Then the prototype catalogue's zones in catalogue order. The app's catalogue order replaces this only for zones the prototype does not list.
3. Then the existing fallback: a code tier, then population, then a plain offset label (ADR-0007; "UTC−9" fallbacks unchanged).

## Consequences

- The map's slice codes match the prototype on the same date.
- Codes on a few slices can change when the date crosses a DST boundary. This is what the prototype does, and it is how people name those offsets that week.
