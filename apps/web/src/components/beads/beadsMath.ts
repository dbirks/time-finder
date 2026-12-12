/**
 * Pure geometry, snapping, label-visibility, and bubble/Now-chip placement math
 * for the SkyBeads time control (ADR-0018 item 2, round 16 reference).
 *
 * No React, no DOM, no Date.now(), no host Intl.
 */

export const BEADS_VIEWBOX_WIDTH = 362;
export const BEADS_VIEWBOX_HEIGHT = 88;
export const BEADS_VIEWBOX_HEIGHT_BRACKETS = 104;
export const BEADS_X0 = 22;
export const BEADS_X1 = BEADS_VIEWBOX_WIDTH - 22; // 340
export const BEADS_CY = 50;
export const BEADS_RING_R = 16.5;
export const BEADS_RING_STROKE = 3.2;
export const BEADS_BUBBLE_WIDTH_PLAIN = 146;
export const BEADS_BUBBLE_WIDTH_RATED = 236;
export const BEADS_NOW_CHIP_WIDTH = 58;
export const BEADS_NOW_CHIP_MARGIN = 4;
export const BEADS_NOW_CHIP_GAP = 6;

export const MINUTES_PER_DAY = 1440;
export const BEAD_SNAP_MINUTES = 15;
export const BEAD_KEY_STEP_MINUTES = 15;
export const BEAD_KEY_SHIFT_MINUTES = 60;

export const FIXED_HOUR_LABELS: readonly { hour: number; text: string }[] = [
  { hour: 0, text: '12a' },
  { hour: 6, text: '6a' },
  { hour: 12, text: 'noon' },
  { hour: 18, text: '6p' },
  { hour: 24, text: '12a' },
];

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
  return BEADS_X0 + ((BEADS_X1 - BEADS_X0) * minute) / MINUTES_PER_DAY;
}

/** Convert an SVG x coordinate to an unclamped reference-day minute. */
export function xToMinute(x: number): number {
  if (!Number.isFinite(x)) return 0;
  return normalizeZero(((x - BEADS_X0) / (BEADS_X1 - BEADS_X0)) * MINUTES_PER_DAY);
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
  const max = Math.max(0, MINUTES_PER_DAY - Math.max(0, lengthMinutes));
  return normalizeZero(Math.max(0, Math.min(max, minute)));
}

/** Snap to the nearest 15 minutes and clamp to `[0, 1440 - lengthMinutes]`. */
export function snapStartMinute(minute: number, lengthMinutes = 30): number {
  return clampStartMinute(snapTo15(minute), lengthMinutes);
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

/** True when `nowMinute` is present and at least 15 minutes away from `startMinute`. */
export function shouldShowNowChip(
  startMinute: number,
  nowMinute: number | null,
  lengthMinutes = 30,
): boolean {
  if (nowMinute === null || !Number.isFinite(nowMinute)) return false;
  return Math.abs(startMinute - snapStartMinute(nowMinute, lengthMinutes)) >= BEAD_SNAP_MINUTES;
}

/** Side of the row for the Now chip: always the far side from the ball/bubble. */
export function nowChipSide(startMinute: number): 'left' | 'right' {
  return minuteToX(startMinute) > BEADS_VIEWBOX_WIDTH / 2 ? 'left' : 'right';
}

/** Left x coordinate of the 58-unit-wide Now chip. */
export function nowChipX(side: 'left' | 'right'): number {
  return side === 'left'
    ? BEADS_NOW_CHIP_MARGIN
    : BEADS_VIEWBOX_WIDTH - BEADS_NOW_CHIP_MARGIN - BEADS_NOW_CHIP_WIDTH;
}

/** Clamped centre x coordinate of the readout bubble above the beads. */
export function bubbleCenterX(opts: {
  startMinute: number;
  rated: boolean;
  showNow: boolean;
  nowSide: 'left' | 'right';
}): number {
  const bw = opts.rated ? BEADS_BUBBLE_WIDTH_RATED : BEADS_BUBBLE_WIDTH_PLAIN;
  const lo =
    BEADS_NOW_CHIP_MARGIN +
    (opts.showNow && opts.nowSide === 'left' ? BEADS_NOW_CHIP_WIDTH + BEADS_NOW_CHIP_GAP : 0);
  const hi =
    BEADS_VIEWBOX_WIDTH -
    BEADS_NOW_CHIP_MARGIN -
    (opts.showNow && opts.nowSide === 'right' ? BEADS_NOW_CHIP_WIDTH + BEADS_NOW_CHIP_GAP : 0);
  const x = minuteToX(opts.startMinute);
  return Math.max(lo + bw / 2, Math.min(hi - bw / 2, x));
}

/**
 * Keyboard step for `role="slider"`:
 * Left/Down = -15, Right/Up = +15, Shift = +-60, Home = 0, End = max.
 * Returns `null` when `key` is not handled.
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
      return clampStartMinute(MINUTES_PER_DAY - lengthMinutes, lengthMinutes);
    default:
      return null;
  }
}
