/**
 * Pure geometry, snapping, and formatting helpers for Everyone's day
 * (`ZoneDayBars`, `BeadLanes`, and `DateChip`, ADR-0018 item 5, round 16).
 *
 * No React, no DOM, no Date.now(), no host Intl.
 */

export interface DayZoneRow {
  id: string;
  code: string;
  name: string;
  offsetLabel: string;
  timeLabel: string;
  daySuffix: '' | ' +1' | ' −1';
  /** 49 stops, every 30 min of the reference day, already `sky()` colours of that zone's local time. */
  hourColors: readonly string[];
}

export const MINUTES_PER_DAY = 1440;

// ZoneDayBars geometry (round16.html: ZW=362, ZX0=6, ZX1=356, ZRH=58, ZTOP=24)
export const BARS_VIEWBOX_WIDTH = 362;
export const BARS_X0 = 6;
export const BARS_X1 = 356;
export const BARS_ROW_HEIGHT = 58;
export const BARS_TOP = 24;
export const BARS_BOTTOM_PAD = 2;
export const BARS_PILL_HEIGHT = 26;
export const BARS_PILL_RX = 7;
export const BARS_OUTLINE_HEIGHT = 34;
export const BARS_OUTLINE_RX = 11;
export const BARS_OUTLINE_STROKE = 2.6;
export const BARS_STEP_MINUTES = 60;
export const BARS_ZONE_NAME_MAX = 20;

// BeadLanes geometry (round16.html: LW=362, LX0=64, LX1=352, LRH=36, LTOP=30)
export const LANES_VIEWBOX_WIDTH = 362;
export const LANES_X0 = 64;
export const LANES_X1 = 352;
export const LANES_ROW_HEIGHT = 36;
export const LANES_TOP = 30;
export const LANES_BOTTOM_PAD = 6;
export const LANES_SNAP_MINUTES = 15;
export const LANES_SHIFT_MINUTES = 60;

export const DAY_AXIS_LABELS: readonly {
  hour: number;
  text: string;
  anchor: 'start' | 'middle' | 'end';
}[] = [
  { hour: 0, text: '12a', anchor: 'start' },
  { hour: 6, text: '6a', anchor: 'middle' },
  { hour: 12, text: 'noon', anchor: 'middle' },
  { hour: 18, text: '6p', anchor: 'middle' },
  { hour: 24, text: '12a', anchor: 'end' },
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

/** Total SVG height for ZoneDayBars (`rows.length` zone rows + 1 Everyone row). */
export function barsHeight(rowCount: number): number {
  const safeCount = Math.max(0, Math.floor(rowCount));
  return BARS_TOP + (safeCount + 1) * BARS_ROW_HEIGHT + BARS_BOTTOM_PAD;
}

/** Convert a reference-day minute `[0..1440]` to a ZoneDayBars SVG x `[6..356]`. */
export function barsMinuteToX(minute: number): number {
  if (!Number.isFinite(minute)) return BARS_X0;
  return BARS_X0 + ((BARS_X1 - BARS_X0) * minute) / MINUTES_PER_DAY;
}

/** Convert a ZoneDayBars SVG x coordinate to an unclamped reference-day minute. */
export function barsXToMinute(x: number): number {
  if (!Number.isFinite(x)) return 0;
  return normalizeZero(((x - BARS_X0) / (BARS_X1 - BARS_X0)) * MINUTES_PER_DAY);
}

/** Latest whole-hour start minute `[0..1380]` that fits `lengthMinutes`. */
export function barsMaxStartMinute(lengthMinutes = 30): number {
  const maxAllowed = Math.max(0, MINUTES_PER_DAY - Math.max(0, lengthMinutes));
  return normalizeZero(Math.floor(maxAllowed / BARS_STEP_MINUTES) * BARS_STEP_MINUTES);
}

/** Snap a raw minute on ZoneDayBars to the whole hour pill under the pointer (`h * 60`). */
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
 * Keyboard step for ZoneDayBars (`role="slider"`):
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

/** Total SVG height for BeadLanes (`rows.length` zone rows + 1 All row). */
export function lanesHeight(rowCount: number): number {
  const safeCount = Math.max(0, Math.floor(rowCount));
  return LANES_TOP + (safeCount + 1) * LANES_ROW_HEIGHT + LANES_BOTTOM_PAD;
}

/** Convert a reference-day minute `[0..1440]` to a BeadLanes SVG x `[64..352]`. */
export function lanesMinuteToX(minute: number): number {
  if (!Number.isFinite(minute)) return LANES_X0;
  return LANES_X0 + ((LANES_X1 - LANES_X0) * minute) / MINUTES_PER_DAY;
}

/** Convert a BeadLanes SVG x coordinate to an unclamped reference-day minute. */
export function lanesXToMinute(x: number): number {
  if (!Number.isFinite(x)) return 0;
  return normalizeZero(((x - LANES_X0) / (LANES_X1 - LANES_X0)) * MINUTES_PER_DAY);
}

/** Dock-style bead radius for BeadLanes: `5 + 3.4 * exp(-d^2 / 2.4)`. */
export function laneBeadRadius(distanceHours: number): number {
  if (!Number.isFinite(distanceHours)) return 5;
  return 5 + 3.4 * Math.exp(-(distanceHours * distanceHours) / 2.4);
}

/** Snap a raw minute on BeadLanes to the nearest 15-minute step within `[0, 1440 - lengthMinutes]`. */
export function snapLanesMinute(minute: number, lengthMinutes = 30): number {
  if (!Number.isFinite(minute)) return 0;
  const snapped = Math.round(minute / LANES_SNAP_MINUTES) * LANES_SNAP_MINUTES;
  return clampStartMinute(snapped, lengthMinutes);
}

/**
 * Keyboard step for BeadLanes (`role="slider"`):
 * Left/Down = -15, Right/Up = +15, Shift = +-60, Home = 0, End = max.
 */
export function stepLanesMinute(
  startMinute: number,
  key: string,
  shiftKey: boolean,
  lengthMinutes = 30,
): number | null {
  const step = shiftKey ? LANES_SHIFT_MINUTES : LANES_SNAP_MINUTES;
  switch (key) {
    case 'ArrowRight':
    case 'ArrowUp':
      return snapLanesMinute(startMinute + step, lengthMinutes);
    case 'ArrowLeft':
    case 'ArrowDown':
      return snapLanesMinute(startMinute - step, lengthMinutes);
    case 'Home':
      return 0;
    case 'End':
      return clampStartMinute(MINUTES_PER_DAY - lengthMinutes, lengthMinutes);
    default:
      return null;
  }
}

/** Local-day offset suffix relative to the reference day: `' +1'`, `' −1'`, or `''`. */
export function localDaySuffix(localMinute: number): '' | ' +1' | ' −1' {
  if (!Number.isFinite(localMinute)) return '';
  if (localMinute >= MINUTES_PER_DAY) return ' +1';
  if (localMinute < 0) return ' \u22121';
  return '';
}

/** Cut zone display names above 20 characters with an ellipsis (`…`). */
export function truncateZoneName(name: string, maxLength = BARS_ZONE_NAME_MAX): string {
  if (name.length <= maxLength) return name;
  return `${name.slice(0, Math.max(0, maxLength - 1))}\u2026`;
}

/** Convert `'8:30 PM'` / `'10:15 AM'` into compact `'8:30p'` / `'10:15a'` for BeadLanes. */
export function compactClockLabel(timeLabel: string): string {
  return timeLabel.replace(/\s+AM$/i, 'a').replace(/\s+PM$/i, 'p');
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
