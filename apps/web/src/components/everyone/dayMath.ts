/**
 * Pure geometry, snapping and formatting helpers for "Compare time zones"
 * (`CompareZones`, `CompareBars`, and `DateChip`, ADR-0022 items 19–25).
 *
 * The page is bars-only: the round-16 Beads switch and `BeadLanes` geometry
 * left the design with ADR-0022, so this module keeps just the day bars plus
 * the grab-bar drag values.
 *
 * No React, no DOM, no Date.now(), no host Intl.
 */

export interface DayZoneRow {
  id: string;
  code: string;
  name: string;
  offsetLabel: string;
  timeLabel: string;
  /**
   * Local-day offset vs. the reference day. Kept for callers that still build
   * rows with it; ADR-0022 item 23 drops the "+1" from the drawing, so
   * `CompareBars` never renders this field.
   */
  daySuffix?: '' | ' +1' | ' −1';
  /** 49 stops, every 30 min of the reference day, already `sky()` colours of that zone's local time. */
  hourColors: readonly string[];
}

export const MINUTES_PER_DAY = 1440;

// CompareBars geometry (prototype src.html: ZW=362, ZX0=6, ZX1=356, ZRH=58, ZTOP=24)
export const BARS_VIEWBOX_WIDTH = 362;
export const BARS_X0 = 6;
export const BARS_X1 = 356;
export const BARS_ROW_HEIGHT = 58;
export const BARS_TOP = 24;
export const BARS_BOTTOM_PAD = 2;
/**
 * Round 22 (work-list item 8): with 2+ zones the hour labels repeat under the
 * Everyone row, 20 units below the bottom of its pills, and the drawing grows
 * by this much. One zone keeps the top labels only, old height.
 */
export const BARS_BOTTOM_LABEL_BAND = 22;
export const BARS_BOTTOM_LABEL_GAP = 20;
export const BARS_PILL_HEIGHT = 26;
export const BARS_PILL_RX = 7;
export const BARS_OUTLINE_HEIGHT = 34;
export const BARS_OUTLINE_RX = 11;
export const BARS_OUTLINE_STROKE = 2.6;
export const BARS_STEP_MINUTES = 60;
export const BARS_ZONE_NAME_MAX = 20;

/**
 * ADR-0022 item 22: dragging the grab bar closes the page past 90 px and
 * springs back below it.
 */
export const GRAB_CLOSE_THRESHOLD_PX = 90;
/** The slide-away timing of ADR-0022 item 22 ("translateY(100%), 0.22 s"). */
export const CLOSE_ANIMATION_MS = 220;
/** Movement below which a grab-bar press is still treated as a tap, not a drag. */
export const GRAB_DRAG_MIN_PX = 3;

/**
 * The word on the right of the Everyone row (ADR-0022 item 24 / handoff "The
 * bars drawing"): only Best, OK or Least bad. "Least bad" appears when the
 * chosen start sits within 30 minutes of a least-bad start.
 */
export type BarsWord = 'Best' | 'OK' | 'Least bad';

/** Pointer / keyboard ratings of one hour on the Everyone row. */
export type BarsHourRating = 'best' | 'ok' | 'down' | null;

export const DAY_AXIS_LABELS: readonly {
  hour: number;
  text: string;
  anchor: 'start' | 'middle' | 'end';
}[] = [
  { hour: 0, text: '12 am', anchor: 'start' },
  { hour: 6, text: '6 am', anchor: 'middle' },
  { hour: 12, text: 'noon', anchor: 'middle' },
  { hour: 18, text: '6 pm', anchor: 'middle' },
  { hour: 24, text: '12 am', anchor: 'end' },
];

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

function normalizeZero(value: number): number {
  return value === 0 ? 0 : value;
}

/** Round to 1 decimal place for crisp SVG coordinates (matches reference `f1`). */
export function round1(value: number): number {
  return normalizeZero(Math.round(value * 10) / 10);
}

/** Clamp a start minute into `[0, 1440 - lengthMinutes]`. */
export function clampStartMinute(minute: number, lengthMinutes = 30): number {
  if (!Number.isFinite(minute)) return 0;
  const max = Math.max(0, MINUTES_PER_DAY - Math.max(0, lengthMinutes));
  return normalizeZero(Math.max(0, Math.min(max, minute)));
}

/**
 * Total SVG height for CompareBars (`rowCount` zone rows + 1 Everyone row):
 * `24 + (zones + 1) × 58 + 2`, plus 22 for the bottom hour labels once there
 * are 2 or more zones (round 22, work-list item 8).
 */
export function barsHeight(rowCount: number): number {
  const safeCount = Math.max(0, Math.floor(rowCount));
  const bottomBand = safeCount >= 2 ? BARS_BOTTOM_LABEL_BAND : 0;
  return BARS_TOP + (safeCount + 1) * BARS_ROW_HEIGHT + BARS_BOTTOM_PAD + bottomBand;
}

/**
 * y of the repeated bottom hour-label row (round 22): 20 units below the
 * bottom of the Everyone row's pills. Only drawn with 2+ zones.
 */
export function barsBottomLabelY(rowCount: number): number {
  const safeCount = Math.max(0, Math.floor(rowCount));
  return BARS_TOP + safeCount * BARS_ROW_HEIGHT + 22 + BARS_PILL_HEIGHT + BARS_BOTTOM_LABEL_GAP;
}

/** Convert a reference-day minute `[0..1440]` to a CompareBars SVG x `[6..356]`. */
export function barsMinuteToX(minute: number): number {
  if (!Number.isFinite(minute)) return BARS_X0;
  return BARS_X0 + ((BARS_X1 - BARS_X0) * minute) / MINUTES_PER_DAY;
}

/** Convert a CompareBars SVG x coordinate to an unclamped reference-day minute. */
export function barsXToMinute(x: number): number {
  if (!Number.isFinite(x)) return 0;
  return normalizeZero(((x - BARS_X0) / (BARS_X1 - BARS_X0)) * MINUTES_PER_DAY);
}

/** Latest whole-hour start minute `[0..1380]` that fits `lengthMinutes`. */
export function barsMaxStartMinute(lengthMinutes = 30): number {
  const maxAllowed = Math.max(0, MINUTES_PER_DAY - Math.max(0, lengthMinutes));
  return normalizeZero(Math.floor(maxAllowed / BARS_STEP_MINUTES) * BARS_STEP_MINUTES);
}

/** Snap a raw minute on CompareBars to the whole hour pill under the pointer (`h * 60`). */
export function barsSnapHour(minute: number, lengthMinutes = 30): number {
  if (!Number.isFinite(minute)) return 0;
  const maxHour = barsMaxStartMinute(lengthMinutes);
  const hourMinute = Math.floor(minute / BARS_STEP_MINUTES) * BARS_STEP_MINUTES;
  return normalizeZero(Math.max(0, Math.min(maxHour, hourMinute)));
}

/** Zero-based hour index `[0..23]` whose pill contains `startMinute`. */
export function barsHourIndex(startMinute: number): number {
  if (!Number.isFinite(startMinute)) return 0;
  return Math.max(0, Math.min(23, Math.floor(startMinute / BARS_STEP_MINUTES)));
}

/** Outline rectangle geometry covering exactly the single hour pill containing `startMinute`. */
export function barsOutlineRect(startMinute: number): { x: number; width: number } {
  const pillWidth = (BARS_X1 - BARS_X0) / 24;
  const hour = barsHourIndex(startMinute);
  const x = barsMinuteToX(hour * BARS_STEP_MINUTES) - 1;
  return { x, width: pillWidth + 2 };
}

/**
 * Keyboard step for CompareBars (`role="slider"`):
 * Left/Down = -60, Right/Up = +60, Home = 0, End = latest whole hour.
 */
export function stepBarsMinute(
  startMinute: number,
  key: string,
  lengthMinutes = 30,
): number | null {
  const maxHour = barsMaxStartMinute(lengthMinutes);
  const currentHour =
    barsHourIndex(clampStartMinute(startMinute, lengthMinutes)) * BARS_STEP_MINUTES;
  switch (key) {
    case 'ArrowRight':
    case 'ArrowUp':
      return normalizeZero(Math.min(maxHour, currentHour + BARS_STEP_MINUTES));
    case 'ArrowLeft':
    case 'ArrowDown':
      return normalizeZero(Math.max(0, currentHour - BARS_STEP_MINUTES));
    case 'Home':
      return 0;
    case 'End':
      return maxHour;
    default:
      return null;
  }
}

/**
 * True when the day has no window at all, so the Everyone row may show the
 * dotted least-bad pills (ADR-0022 item 24). A window always leaves at least
 * one rated hour behind, so an all-`null` hour list is the bars' view of "no
 * windows".
 */
export function barsHasWindows(hourRatings: readonly BarsHourRating[]): boolean {
  return hourRatings.some((rating) => rating === 'best' || rating === 'ok');
}

/**
 * Hour indices `[0..23]` holding a least-bad start, in ascending order without
 * duplicates. Least-bad hours only count when nothing is Best or OK (item 24).
 */
export function barsLeastBadHours(
  leastBad: readonly { startMinute: number }[],
  hourRatings: readonly BarsHourRating[],
): number[] {
  if (leastBad.length === 0 || barsHasWindows(hourRatings)) return [];
  const hours = new Set<number>();
  for (const group of leastBad) {
    if (!Number.isFinite(group?.startMinute)) continue;
    hours.add(barsHourIndex(group.startMinute));
  }
  return [...hours].sort((a, b) => a - b);
}

/**
 * The Everyone row's right-hand word, or `null` for nothing:
 * Best / OK when the chosen start is rated, otherwise Least bad when it sits
 * within 30 minutes of a least-bad start. Under two zones there is no word.
 */
export function barsEveryoneWord(options: {
  rating: BarsHourRating;
  zoneCount: number;
  startMinute: number;
  hourRatings: readonly BarsHourRating[];
  leastBad: readonly { startMinute: number }[];
}): BarsWord | null {
  const { rating, zoneCount, startMinute, hourRatings, leastBad } = options;
  if (zoneCount < 2) return null;
  if (rating === 'best') return 'Best';
  if (rating === 'ok') return 'OK';
  if (barsHasWindows(hourRatings) || leastBad.length === 0) return null;
  return leastBad.some(
    (group) =>
      Number.isFinite(group?.startMinute) && Math.abs(group.startMinute - startMinute) <= 30,
  )
    ? 'Least bad'
    : null;
}

/** Cut zone display names above 20 characters with an ellipsis (`…`). */
export function truncateZoneName(name: string, maxLength = BARS_ZONE_NAME_MAX): string {
  if (name.length <= maxLength) return name;
  return `${name.slice(0, Math.max(0, maxLength - 1))}\u2026`;
}

/** Format `YYYY-MM-DD` for `DateChip`: `'Today'`, `'Dec 14'`, or `'Jan 5, 2027'`. */
export function formatDateChipLabel(date: string, today: string): string {
  if (date === today) return 'Today';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return date;
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  const day = Number(match[3]);
  const month = SHORT_MONTHS[monthIndex];
  if (!month || !Number.isFinite(day) || day < 1 || day > 31) return date;
  const todayYear = Number(today.slice(0, 4));
  if (Number.isFinite(todayYear) && year !== todayYear) {
    return `${month} ${day}, ${year}`;
  }
  return `${month} ${day}`;
}

/**
 * The grab-bar drag: `0` below the start, and the page follows the finger down
 * only (`translateY(max(0, dy))`, handoff "Phone page").
 */
export function grabDragOffset(startClientY: number, clientY: number): number {
  if (!Number.isFinite(startClientY) || !Number.isFinite(clientY)) return 0;
  return Math.max(0, clientY - startClientY);
}

/** Whether a grab-bar release past the threshold closes the page (item 22). */
export function grabCloses(offsetPx: number): boolean {
  return offsetPx > GRAB_CLOSE_THRESHOLD_PX;
}
