# 0009. Phone layout behaves like an app, not a long page

- Status: Accepted; item 3 superseded by [0012](0012-handoff-round-9.md); item 2 superseded by [0015](0015-handoff-round-10.md)
- Date: 2026-12-08
- Changes: the phone arrangement in `design/handoff/README.md` and prototype screenshot 09 (ADR-0003 stays the source of truth for everything else)

## Context

On a 390×844 phone, the lined-up screen follows prototype screenshot 09:

- the date, length and check-a-time controls stack as three labelled rows (about 230 px) before the answer;
- the result headline and day bars start halfway down the screen;
- the page is about 1,500 px tall, and nothing stays in place while scrolling;
- "Bigger map" moves an already full-width map to the top without enlarging it, and "Bigger timeline" moves it back.

The maintainer tried it on a phone (2026-12-08) and asked for an app-like feel:

- the top bar stays in place;
- nothing slides around when swiping;
- the controls take less space;
- the bigger-map and bigger-timeline buttons, which do nothing useful on a phone, are removed or replaced with something intuitive.

## Decision

On narrow viewports (the existing phone breakpoint, ≤ 699 px):

1. **Fixed chrome.** The header (logo, theme, settings) stays at the top. On the lined-up screen, a bottom action bar holds Copy summary, Download .ics and Back, within the safe-area insets. Only the content between them scrolls. The page never scrolls sideways, and overscroll does not drag the whole app (`overscroll-behavior: none`).
2. **Compact controls.** Date, length and check-a-time sit in one row of compact pills, without the stacked labels. Each keeps an accessible name, and the time picker stays a native input.
3. **Answer first.** On the lined-up screen the order is: compact controls, then headline, then day bars, then best times, then the map.
4. **No swap buttons on phone.** "Bigger map" and "Bigger timeline" are hidden. Tapping the lined-up map opens it full-screen as a sheet, with a close button, Escape and back gesture support. In the sheet, slice taps add zones as on the landing. Desktop keeps the swap as designed.
5. **Gestures stay local.** Dragging the day-bar handle never scrolls the page (`touch-action` on the bars). The chips row scrolls sideways inside itself only (`overscroll-behavior-x: contain`). Double-tap zoom is off on controls (`touch-action: manipulation`).
6. **Touch wording.** On touch devices the slice tooltip says "Tap to add …" instead of "Click to add …".

Desktop layouts and both themes are unchanged.

## Consequences

- Phone screens no longer match prototype screenshot 09 pixel for pixel. The phone e2e tests follow this ADR instead.
- The bigger-map state does not exist on phone; the full-screen map sheet replaces it.
