/**
 * Pure geometry, snapping, label-visibility and bracket math for the time bar
 * (design/handoff/README.md "The time bar", ADR-0022 item 2).
 *
 * Fixed drawing: viewBox `0 0 362 110`, 25 beads on the viewer's day, a ball
 * ring, a rating bubble, hour labels, a grey "now" marker and Best / OK /
 * Least-bad brackets. The height never changes with the content, so adding the
 * second zone changes what is drawn, not the layout.
 *
 * No React, no DOM, no Date.now(), no host Intl.
 */

export const BEADS_VIEWBOX_WIDTH = 362;
/** Fixed height: room for the brackets is kept even before they appear. */
export const BEADS_VIEWBOX_HEIGHT = 110;
export const BEADS_X0 = 22;
export const BEADS_X1 = BEADS_VIEWBOX_WIDTH - 22; // 340
export const BEADS_SPAN = BEADS_X1 - BEADS_X0; // 318
export const BEADS_CY = 56;
export const BEADS_LABEL_Y = 107;
export const BEADS_RING_R = 16.5;
export const BEADS_RING_STROKE = 3.2;
export const BEADS_BEAD_STROKE = 2;

export const BEADS_BUBBLE_WIDTH_PLAIN = 146;
export const BEADS_BUBBLE_WIDTH_RATED = 206;
export const BEADS_BUBBLE_Y = 1;
export const BEADS_BUBBLE_HEIGHT = 27;
export const BEADS_BUBBLE_RADIUS = 13.5;
/** The bubble stays this far inside each end of the bar. */
export const BEADS_BUBBLE_EDGE = 4;
export const BEADS_BUBBLE_TEXT_Y = 20;

export const BRACKET_TOP_Y = 70;
export const BRACKET_DROP = 6;
export const BRACKET_LABEL_Y = 90;
/** Narrower brackets are widened to this, centred. */
export const BRACKET_MIN_WIDTH = 24;
/** Neighbouring brackets are cut at the midpoint to leave this much gap. */
export const BRACKET_GAP = 5;
/** Every label is at least this many units clear of the previous one. */
export const BRACKET_LABEL_CLEAR = 8;
/** Labels are clamped this far inside the bar. */
export const BRACKET_LABEL_EDGE = 2;

export const NOW_WORD_Y = 37;
export const NOW_POINTER_TOP_Y = 39.5;
export const NOW_POINTER_WIDTH = 9;
export const NOW_POINTER_HEIGHT = 5.5;
/** The "now" word fades out while the ball is this close to it. */
export const NOW_FADE_UNITS = 26;
/** A raw pointer time this close to now snaps onto it exactly. */
export const NOW_SNAP_MINUTES = 10;
/** "Least bad" shows in the bubble within this many minutes of a least-bad start. */
export const LEAST_BAD_BUBBLE_WINDOW = 30;

export const MINUTES_PER_DAY = 1440;
export const BEAD_SNAP_MINUTES = 15;
export const BEAD_KEY_STEP_MINUTES = 15;
export const BEAD_KEY_SHIFT_MINUTES = 60;

export const FIXED_HOUR_LABELS: readonly { hour: number; text: string }[] = [
  { hour: 0, text: '12 am' },
  { hour: 6, text: '6 am' },
  { hour: 12, text: 'noon' },
  { hour: 18, text: '6 pm' },
  { hour: 24, text: '12 am' },
];

/**
 * The round-22 hour names (README "The time bar"), lower-cased per ADR-0024
 * item 1: 'noon' at 12, otherwise '10 am' / '3 pm' / '12 am'. am and pm are
 * always spelled out, never "a"/"p". `shortHour` stays for the map badges;
 * this helper is the bar's own.
 */
export function hourName(hour: number): string {
  const h = ((Math.round(hour) % 24) + 24) % 24;
  if (h === 12) return 'noon';
  const suffix = h < 12 ? 'am' : 'pm';
  const display = h % 12 === 0 ? 12 : h % 12;
  return `${display} ${suffix}`;
}

/** The only bubble words the time bar shows (ADR-0022 item 2). */
export type RatingWord = 'Best' | 'OK' | 'Least bad';

export type BracketKind = 'best' | 'ok' | 'least-bad';

/** Measured label widths in drawing units, used to push labels apart. */
export const BRACKET_LABEL_WIDTH: Record<RatingWord, number> = {
  Best: 28,
  OK: 18,
  'Least bad': 54,
};

/** A run of same-rated good starts, in minutes of the viewer's day. */
export interface BeadWindow {
  startMinute: number;
  lastStartMinute: number;
  rating: 'best' | 'ok';
}

/** A drawn bracket: start/end x, the label and where the label sits. */
export interface Bracket {
  kind: BracketKind;
  label: RatingWord;
  x0: number;
  x1: number;
  labelX: number;
}

function normalizeZero(value: number): number {
  return value === 0 ? 0 : value;
}

/** Round to 1 decimal place for crisp SVG coordinates (matches reference `f1`). */
export function round1(value: number): number {
  return normalizeZero(Math.round(value * 10) / 10);
}

/** Convert a reference-day minute [0..1440] to an SVG x coordinate [22..340]. */
export function minuteToX(minute: number): number {
  if (!Number.isFinite(minute)) return BEADS_X0;
  return BEADS_X0 + (BEADS_SPAN * minute) / MINUTES_PER_DAY;
}

/** Convert an SVG x coordinate to an unclamped reference-day minute. */
export function xToMinute(x: number): number {
  if (!Number.isFinite(x)) return 0;
  return normalizeZero(((x - BEADS_X0) / BEADS_SPAN) * MINUTES_PER_DAY);
}

/** Raw reference-day minute under an SVG x coordinate (the bar's own mapping). */
export function pointerMinute(x: number): number {
  return Math.max(0, Math.min(MINUTES_PER_DAY, xToMinute(x)));
}

/**
 * Mac-dock bead radius: `5.4 + 6 * exp(-d^2 / 3.2)` where `d` is distance in
 * hours from the chosen start time.
 */
export function beadRadius(distanceHours: number): number {
  if (!Number.isFinite(distanceHours)) return 5.4;
  return 5.4 + 6 * Math.exp(-(distanceHours * distanceHours) / 3.2);
}

/** Snap a raw minute value to the nearest 15-minute step. */
export function snapTo15(minute: number): number {
  if (!Number.isFinite(minute)) return 0;
  return normalizeZero(Math.round(minute / BEAD_SNAP_MINUTES) * BEAD_SNAP_MINUTES);
}

/** Clamp a start minute into `[0, 1440 - lengthMinutes]`. */
export function clampStartMinute(minute: number, lengthMinutes = 30): number {
  if (!Number.isFinite(minute)) return 0;
  const max = maxStartMinute(lengthMinutes);
  return normalizeZero(Math.max(0, Math.min(max, minute)));
}

/** Latest start the bar can hold: `1440 − lengthMinutes` (1410 at 30 minutes). */
export function maxStartMinute(lengthMinutes = 30): number {
  return Math.max(0, MINUTES_PER_DAY - Math.max(0, lengthMinutes));
}

/** Snap to the nearest 15 minutes and clamp to `[0, 1440 - lengthMinutes]`. */
export function snapStartMinute(minute: number, lengthMinutes = 30): number {
  return clampStartMinute(snapTo15(minute), lengthMinutes);
}

/**
 * The time a pointer gives: snap to 15 minutes and clamp, except that on
 * today's date a raw time within 10 minutes of now snaps onto now exactly.
 * `nowMinute` is null (or omitted) when the chosen date is not today.
 */
export function startMinuteFromPointer(
  rawMinute: number,
  opts: { lengthMinutes?: number; nowMinute?: number | null } = {},
): number {
  const lengthMinutes = opts.lengthMinutes ?? 30;
  const now = opts.nowMinute;
  if (typeof now === 'number' && Number.isFinite(now)) {
    const exact = clampStartMinute(Math.round(now), lengthMinutes);
    if (Math.abs(rawMinute - exact) < NOW_SNAP_MINUTES) return exact;
  }
  return snapStartMinute(rawMinute, lengthMinutes);
}

/** Nearest whole hour [0..24] to `startMinute`, used for label emphasis/hiding. */
export function nearestBeadHour(startMinute: number): number {
  if (!Number.isFinite(startMinute)) return 0;
  return Math.max(0, Math.min(24, Math.round(startMinute / 60)));
}

/**
 * Fixed axis labels (`12a`, `6a`, `noon`, `6p`, `12a`) within 2 hours of the
 * chosen hour are hidden so they never collide with the strong hour label.
 */
export function isFixedLabelVisible(fixedHour: number, startMinute: number): boolean {
  return Math.abs(fixedHour - nearestBeadHour(startMinute)) > 2;
}

/** Bubble width: 206 units with a rating (2+ zones), 146 without. */
export function bubbleWidth(rated: boolean): number {
  return rated ? BEADS_BUBBLE_WIDTH_RATED : BEADS_BUBBLE_WIDTH_PLAIN;
}

/** Bubble centre x: on the ball, but kept 4 units inside each end of the bar. */
export function bubbleCenterX(startMinute: number, rated: boolean): number {
  const bw = bubbleWidth(rated);
  const x = minuteToX(clampStartMinute(startMinute));
  return Math.max(
    BEADS_BUBBLE_EDGE + bw / 2,
    Math.min(BEADS_VIEWBOX_WIDTH - BEADS_BUBBLE_EDGE - bw / 2, x),
  );
}

/** Style variant for the bubble: fill/ink pair (see beads.css). */
export function bubbleVariant(
  rating: 'best' | 'ok' | 'down' | null,
): 'best' | 'ok' | 'bad' | 'plain' {
  if (rating === null) return 'plain';
  if (rating === 'best') return 'best';
  if (rating === 'ok') return 'ok';
  return 'bad';
}

/**
 * The bubble's rating word: "Best" / "OK" from the chosen start's rating;
 * "Least bad" only when nothing is Best or OK (no windows at all) and the ball
 * sits within 30 minutes of a least-bad start. A bad time shows no word.
 */
export function bubbleWord(opts: {
  rating: 'best' | 'ok' | 'down' | null;
  windows: readonly BeadWindow[];
  leastBadMinutes: readonly number[];
  startMinute: number;
}): RatingWord | null {
  const { rating, windows, leastBadMinutes, startMinute } = opts;
  if (rating === 'best') return 'Best';
  if (rating === 'ok') return 'OK';
  if (rating !== 'down' || windows.length > 0) return null;
  return leastBadMinutes.some(
    (m) => Number.isFinite(m) && Math.abs(m - startMinute) <= LEAST_BAD_BUBBLE_WINDOW,
  )
    ? 'Least bad'
    : null;
}

/** True while the ball covers the "now" marker, so its word fades out. */
export function nowWordFaded(startMinute: number, nowMinute: number | null): boolean {
  if (nowMinute === null || !Number.isFinite(nowMinute)) return false;
  return Math.abs(minuteToX(startMinute) - minuteToX(nowMinute)) < NOW_FADE_UNITS;
}

/**
 * Down-pointing triangle under the "now" word: 9 wide, y 39.5 → 45, centred
 * on now (ADR-0024 item 7). The tip sits exactly at `minuteToX(nowMinute)`
 * (to the 1-decimal rounding the bar uses elsewhere), the two corners are the
 * same distance from it, and the third segment goes left (`l-4.5 5.5`), not
 * right — the old path drew it right and skewed the triangle.
 */
export function nowPointerPath(nowMinute: number): string {
  const tip = round1(minuteToX(nowMinute));
  const x = round1(tip - NOW_POINTER_WIDTH / 2);
  return `M${x} ${NOW_POINTER_TOP_Y}h${NOW_POINTER_WIDTH}l${-NOW_POINTER_WIDTH / 2} ${NOW_POINTER_HEIGHT}z`;
}

/**
 * Build the brackets from the windows (start times, never start + length, so
 * neighbours never overlap), or from the least-bad starts when there is no
 * window at all. Then: widen anything under 24 units, cut neighbours that come
 * within 5 units of each other at their midpoint, and place every label so it
 * is at least 8 units clear of the previous one and inside the bar.
 */
export function buildBrackets(
  windows: readonly BeadWindow[],
  leastBadMinutes: readonly number[] = [],
): Bracket[] {
  const items: { kind: BracketKind; label: RatingWord; a: number; b: number }[] =
    windows.length > 0
      ? windows.map((w) => ({
          kind: w.rating === 'best' ? ('best' as const) : ('ok' as const),
          label: (w.rating === 'best' ? 'Best' : 'OK') as RatingWord,
          a: w.startMinute,
          b: Math.min(MINUTES_PER_DAY, w.lastStartMinute + BEAD_SNAP_MINUTES),
        }))
      : leastBadMinutes
          .filter((m) => Number.isFinite(m))
          .map((m) => ({
            kind: 'least-bad' as const,
            label: 'Least bad' as RatingWord,
            a: m,
            b: Math.min(MINUTES_PER_DAY, m + BEAD_SNAP_MINUTES),
          }));

  const brackets: Bracket[] = items
    .sort((p, q) => p.a - q.a)
    .map((item) => {
      let x0 = minuteToX(item.a);
      let x1 = minuteToX(item.b);
      if (x1 - x0 < BRACKET_MIN_WIDTH) {
        const centre = (x0 + x1) / 2;
        x0 = centre - BRACKET_MIN_WIDTH / 2;
        x1 = centre + BRACKET_MIN_WIDTH / 2;
      }
      return { kind: item.kind, label: item.label, x0, x1, labelX: (x0 + x1) / 2 };
    });

  for (let i = 1; i < brackets.length; i++) {
    const prev = brackets[i - 1]!;
    const cur = brackets[i]!;
    if (prev.x1 + BRACKET_GAP > cur.x0) {
      const mid = (prev.x1 + cur.x0) / 2;
      prev.x1 = mid - BRACKET_GAP / 2;
      cur.x0 = mid + BRACKET_GAP / 2;
    }
  }

  let right = Number.NEGATIVE_INFINITY;
  for (const bracket of brackets) {
    const lw = BRACKET_LABEL_WIDTH[bracket.label];
    const centre = (bracket.x0 + bracket.x1) / 2;
    let lx = Math.max(centre, right + BRACKET_LABEL_CLEAR + lw / 2);
    lx = Math.min(
      BEADS_VIEWBOX_WIDTH - BRACKET_LABEL_EDGE - lw / 2,
      Math.max(BRACKET_LABEL_EDGE + lw / 2, lx),
    );
    bracket.labelX = lx;
    right = lx + lw / 2;
  }

  return brackets;
}

/** Bracket path `M x0 70 v6 h(x1 − x0) v−6` with 1-decimal coordinates. */
export function bracketPath(bracket: Pick<Bracket, 'x0' | 'x1'>): string {
  const width = Math.max(0, bracket.x1 - bracket.x0);
  return `M${round1(bracket.x0)} ${BRACKET_TOP_Y}v${BRACKET_DROP}h${round1(width)}v-${BRACKET_DROP}`;
}

/**
 * Keyboard step for `role="slider"`:
 * Left/Down = -15, Right/Up = +15, Shift = +-60, Home = 0, End = max.
 * The keyboard never snaps to now. Returns `null` when `key` is not handled.
 */
export function stepStartMinute(
  startMinute: number,
  key: string,
  shiftKey: boolean,
  lengthMinutes = 30,
): number | null {
  const step = shiftKey ? BEAD_KEY_SHIFT_MINUTES : BEAD_KEY_STEP_MINUTES;
  switch (key) {
    case 'ArrowRight':
    case 'ArrowUp':
      return snapStartMinute(startMinute + step, lengthMinutes);
    case 'ArrowLeft':
    case 'ArrowDown':
      return snapStartMinute(startMinute - step, lengthMinutes);
    case 'Home':
      return 0;
    case 'End':
      return maxStartMinute(lengthMinutes);
    default:
      return null;
  }
}
