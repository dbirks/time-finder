/**
 * Pure layout/geometry helpers for the day-bars visual (port of the handoff
 * prototype's `barGeom`, `X`, `barMin`, `onDrag` snapping and local-time marks).
 *
 * Slots are 15-minute indexes of the reference day: 0 = reference midnight,
 * 96 = next midnight. Everything here is pure (no DOM, no clock).
 */

export const SLOTS = 96;
export const SLOTS_PER_HOUR = 4;

export interface BarGeom {
  /** viewBox width */
  W: number;
  /** left label gutter width */
  LW: number;
  /** right end-label gutter width */
  EW: number;
}

export interface BarGeomOptions {
  compact?: boolean;
  phone?: boolean;
}

/** Desktop W=1000 (LW 130 / 92 compact); phone W=380 (round 9: near 1:1 on a
 *  390px screen so 13–15px text stays readable), LW 50, tiny right gutter. */
export function barGeom(opts: BarGeomOptions = {}): BarGeom {
  if (opts.phone) return { W: 380, LW: 50, EW: 6 };
  return { W: 1000, LW: opts.compact ? 92 : 130, EW: opts.compact ? 92 : 112 };
}

/** Usable bar span (pixels between the label gutters). */
export function barSpan(g: BarGeom): number {
  return g.W - g.LW - g.EW;
}

/** Reference slot index (fractional allowed) -> x pixel. */
export function slotToX(slot: number, g: BarGeom): number {
  return g.LW + (slot / SLOTS) * barSpan(g);
}

/** x pixel -> reference slot index (fractional, unclamped). */
export function xToSlot(x: number, g: BarGeom): number {
  return ((x - g.LW) / barSpan(g)) * SLOTS;
}

/** Clamp a start slot so the meeting fits inside the reference day. */
export function clampStart(startSlot: number, durationSlots: number): number {
  const max = SLOTS - durationSlots;
  return Math.min(max, Math.max(0, startSlot));
}

/**
 * Snap to the slot grid and clamp; the handle's canonical position. `snapSlots`
 * is the snap granularity in 15-minute slots. Round 11 "Snapping": the view's
 * block size — 4 (whole hours; Hours view and phone) or 2 (half hours).
 */
export function snapStart(rawSlot: number, durationSlots: number, snapSlots: number = 4): number {
  // Clamp on the grid too: the last start is the latest grid point that still
  // fits, so a drag past the end never lands off-grid (round 11 "Snapping").
  const maxOnGrid = Math.floor((SLOTS - durationSlots) / snapSlots) * snapSlots;
  return Math.min(maxOnGrid, Math.max(0, Math.round(rawSlot / snapSlots) * snapSlots));
}

/**
 * Round 10 (ADR-0015, "Fixes for the live app" #3): the handle frame covers
 * the whole blocks the meeting touches — start rounded down to the block
 * size, end rounded up — so the frame always sits centred on the pills.
 * `blockSlots` is the block size in 15-minute slots (4 = hours, 2 = half
 * hours). Returns whole-slot [from, to) bounds on the axis.
 */
export function frameRange(
  startSlot: number,
  durationSlots: number,
  blockSlots: number,
): { from: number; to: number } {
  const clamped = Math.max(0, startSlot);
  return {
    from: Math.floor(clamped / blockSlots) * blockSlots,
    to: Math.ceil((clamped + durationSlots) / blockSlots) * blockSlots,
  };
}

/**
 * Reference-slot clock label for pill titles: slot 40 -> '10:00 AM',
 * slot 96 -> '12:00 AM'. Pure slot arithmetic, no clock.
 */
export function slotTimeLabel(slot: number): string {
  const totalMinutes = slot * 15;
  const h24 = Math.floor(totalMinutes / 60) % 24;
  const m = totalMinutes % 60;
  const h12 = ((h24 + 11) % 12) + 1;
  return `${h12}:${String(m).padStart(2, '0')} ${h24 < 12 ? 'AM' : 'PM'}`;
}

/** Rating kinds shared with the DayBars `everyone` track. */
export type SlotRating = 'best' | 'ok' | 'none';

/**
 * Best kind among slots [from, to) of a rating track: 'best' wins over 'ok',
 * which wins over 'none'. Used to rate each Everyone pill.
 */
export function bestKindIn(kinds: readonly SlotRating[], from: number, to: number): SlotRating {
  let out: SlotRating = 'none';
  for (let i = from; i < to && i < kinds.length; i++) {
    const kind = kinds[i];
    if (kind === 'best') return 'best';
    if (kind === 'ok') out = 'ok';
  }
  return out;
}

/**
 * First slot where `localHours` crosses the target local clock hour
 * (mod 24), by interpolating between the 15-minute samples. Returns a
 * fractional slot, or null when the day never reaches that hour.
 */
export function localMarkSlot(localHours: readonly number[], targetHour: number): number | null {
  if (localHours.length < 2) return null;
  const wrap = (v: number): number => ((v % 24) + 24) % 24;
  const target = wrap(targetHour);
  let prev = localHours[0] as number;
  for (let i = 1; i < localHours.length; i++) {
    // Unwrap so a sample series that crosses midnight stays monotonic.
    const raw = localHours[i] as number;
    let d = raw - prev;
    while (d > 12) d -= 24;
    while (d < -12) d += 24;
    const cur = prev + d;
    const lo = Math.min(prev, cur);
    const hi = Math.max(prev, cur);
    // Test the target and its daily repeats (the day may exceed 24h or be negative).
    const first = Math.floor(lo / 24) - 1;
    for (let k = first; k <= first + 2; k++) {
      const cross = target + 24 * k;
      if (cross >= lo && cross < hi) {
        const frac = cur === prev ? 0 : (cross - prev) / (cur - prev);
        const slot = i - 1 + frac;
        if (slot >= 0 && slot < SLOTS) return slot;
      }
    }
    prev = cur;
  }
  return null;
}

/** Short local hour label: 0 -> '12a', 7 -> '7a', 12 -> '12p', 19 -> '7p'. */
export function hourLabel(hour: number): string {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  return h === 0 ? '12a' : h === 12 ? '12p' : `${((h + 11) % 12) + 1}${h < 12 ? 'a' : 'p'}`;
}

/** Merge a 0..96 slot kind track into contiguous [startSlot, endSlot) runs. */
export function runsOf<T>(kinds: readonly T[]): { start: number; end: number; kind: T }[] {
  const out: { start: number; end: number; kind: T }[] = [];
  for (let i = 0; i < kinds.length; i++) {
    const kind = kinds[i] as T;
    const last = out[out.length - 1];
    if (last && last.kind === kind && last.end === i) last.end = i + 1;
    else out.push({ start: i, end: i + 1, kind });
  }
  return out;
}
