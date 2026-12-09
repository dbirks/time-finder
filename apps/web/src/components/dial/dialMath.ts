/**
 * Pure math for the 24-hour start-screen tuning dial (ADR-0017 item 1).
 * No React, no Date.now, no host Intl.
 */

export const DIAL_MIN_OFFSET_MINUTES = -12 * 60;
export const DIAL_MAX_OFFSET_MINUTES = 24 * 60;
export const DIAL_DETENT_MINUTES = 20;
export const DIAL_SNAP_MINUTES = 5;
export const DIAL_PX_PER_HOUR = 48;
export const DIAL_KEY_STEP_MINUTES = 15;
export const DIAL_PAGE_STEP_MINUTES = 60;

function normalizeZero(value: number): number {
  return value === 0 ? 0 : value;
}

/** Clamp an offset in minutes to [-12 h, +24 h]. */
export function clampDialOffset(minutes: number): number {
  if (!Number.isFinite(minutes)) return 0;
  return normalizeZero(
    Math.max(DIAL_MIN_OFFSET_MINUTES, Math.min(DIAL_MAX_OFFSET_MINUTES, minutes)),
  );
}

/** Convert an offset in minutes to strip pixels for `pxPerHour` px/hour. */
export function minutesToPx(minutes: number, pxPerHour = DIAL_PX_PER_HOUR): number {
  if (!Number.isFinite(minutes) || !Number.isFinite(pxPerHour)) return 0;
  return normalizeZero((minutes / 60) * pxPerHour);
}

/** Convert strip pixels to minutes for `pxPerHour` px/hour. */
export function pxToMinutes(px: number, pxPerHour = DIAL_PX_PER_HOUR): number {
  if (!Number.isFinite(px) || !Number.isFinite(pxPerHour) || pxPerHour === 0) return 0;
  return normalizeZero((px / pxPerHour) * 60);
}

/**
 * Now detent (ADR-0017 item 1): sticks to 0 while |raw| <= 20 min, and shifts
 * outside values toward 0 by 20 min so the transition at +-20 is continuous.
 */
export function applyDetent(rawOffsetMin: number): number {
  if (!Number.isFinite(rawOffsetMin)) return 0;
  if (Math.abs(rawOffsetMin) <= DIAL_DETENT_MINUTES) return 0;
  return rawOffsetMin > 0 ? rawOffsetMin - DIAL_DETENT_MINUTES : rawOffsetMin + DIAL_DETENT_MINUTES;
}

/** Inverse of `applyDetent`, used to anchor a drag starting off-now. */
export function invertDetent(offsetMin: number): number {
  if (!Number.isFinite(offsetMin) || offsetMin === 0) return 0;
  return offsetMin > 0 ? offsetMin + DIAL_DETENT_MINUTES : offsetMin - DIAL_DETENT_MINUTES;
}

/**
 * Map a pointer drag `deltaPx` from `startOffsetMin` to the clamped dial offset.
 * Dragging left (`deltaPx < 0`) pulls future hours under the fixed centre needle.
 */
export function dragToOffset(
  startOffsetMin: number,
  deltaPx: number,
  pxPerHour = DIAL_PX_PER_HOUR,
): number {
  const raw = invertDetent(startOffsetMin) - pxToMinutes(deltaPx, pxPerHour);
  return clampDialOffset(applyDetent(raw));
}

/** Snap a released dial offset to the nearest 5 minutes inside [-12 h, +24 h]. */
export function snapRest(offsetMin: number): number {
  if (!Number.isFinite(offsetMin)) return 0;
  const snapped = Math.round(offsetMin / DIAL_SNAP_MINUTES) * DIAL_SNAP_MINUTES;
  return clampDialOffset(snapped);
}

/**
 * Keyboard step for the dial slider (ADR-0017 item 1):
 * arrows +/-15 min, PageUp/PageDown +/-1 h, Home = 0 (now).
 * Returns `null` when `key` is not a dial navigation key.
 */
export function stepDialOffset(currentOffsetMin: number, key: string): number | null {
  const base = Number.isFinite(currentOffsetMin) ? currentOffsetMin : 0;
  switch (key) {
    case 'ArrowRight':
    case 'ArrowUp':
      return clampDialOffset(base + DIAL_KEY_STEP_MINUTES);
    case 'ArrowLeft':
    case 'ArrowDown':
      return clampDialOffset(base - DIAL_KEY_STEP_MINUTES);
    case 'PageUp':
      return clampDialOffset(base + DIAL_PAGE_STEP_MINUTES);
    case 'PageDown':
      return clampDialOffset(base - DIAL_PAGE_STEP_MINUTES);
    case 'Home':
      return 0;
    default:
      return null;
  }
}

/** Uppercase 3-hour dial tick label: '12A', '3A', ..., '12P', ..., '9P'. */
export function dialHourLabel(hour24: number): string {
  const h = ((Math.floor(hour24) % 24) + 24) % 24;
  if (h === 0) return '12A';
  if (h === 12) return '12P';
  return `${h % 12}${h < 12 ? 'A' : 'P'}`;
}

/** Relative offset phrase for aria-valuetext (e.g. 'now', 'in 2 hours', '15 minutes ago'). */
export function formatRelativeOffset(offsetMinutes: number): string {
  const rounded = Math.round(offsetMinutes);
  if (rounded === 0) return 'now';
  const abs = Math.abs(rounded);
  const hours = Math.floor(abs / 60);
  const mins = abs % 60;
  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours} ${hours === 1 ? 'hour' : 'hours'}`);
  if (mins > 0) parts.push(`${mins} ${mins === 1 ? 'minute' : 'minutes'}`);
  const phrase = parts.join(' ');
  return rounded > 0 ? `in ${phrase}` : `${phrase} ago`;
}
