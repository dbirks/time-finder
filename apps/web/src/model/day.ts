/**
 * The reference ("anchor") civil day: the selected date in the reference zone
 * (`state.referenceZone`, ADR-0019 — falling back to the first zone, zones[0]),
 * bounded by real zone transitions, never by `+24 h`.
 *
 * ## The fixed 96-slot axis (why the pill count cannot follow the day length)
 *
 * DayBars is built on a hard 96-slot axis (`SLOTS = 96` in
 * `apps/web/src/components/bars/geometry.ts`): exactly 24 hour pills at slots
 * `4h…4h+4`, one gradient stop per quarter hour, a 15-minute drag/keyboard grid
 * and `clampStart(start, durationSlots)` with `max = 96 - durationSlots`. The
 * component cannot draw 23 or 25 pills, and the handle cannot travel to slot 97.
 * So the axis stays "96 elapsed quarter-hours from the first instant of the
 * anchor civil day" and the day's *real* length is carried next to it:
 *
 * - 24-hour day: slots 0…95 are exactly the anchor civil day (`slots === 96`).
 * - 23-hour day (spring forward; America/Los_Angeles 2027-03-14): the anchor day
 *   ends at slot 92. The engine's search range is the civil day, so there are no
 *   candidate starts past it and `everyone` stays 'none' for slots 92…95; the
 *   last hour of pills shows the next local day's real sky (a real instant, not
 *   a stretched one).
 * - 25-hour day (fall back; America/Los_Angeles 2027-11-07): the day is 100
 *   slots and only the first 96 fit the axis. The off-scale tail is the day's
 *   final local hour, which is outside the anchor's own 07:00–21:00 acceptable
 *   window, so no eligible start is lost in practice; anything that still lands
 *   there is counted in `ScoreDay.offAxisStarts` instead of pointing at a slot
 *   the handle can never reach.
 * - Labels skip/repeat instead of the geometry: `dayAxisLabels()` renders the
 *   anchor's local clock at each tick, so a spring-forward day reads …1a, 4a…
 *   (2 AM never happens) and a transition inside the visible window gets its own
 *   `1a→3a` / `1a→1a` tick.
 * - `maxSelectableSlot()` gives the honest handle limit for the real day,
 *   because `clampStart` and App's `maxStart` both assume 24 hours.
 */

import { addDaysCivil } from '@time-finder/core';
import { TzError } from '@time-finder/timezones';
import type { TzProvider } from '@time-finder/timezones';
import { shortHour } from './format';
import { SLOT_MS, type ModelInput } from './types';

/** Slots on the visible axis — mirrors `SLOTS` in components/bars/geometry.ts. */
export const AXIS_SLOTS = 96;

export interface RefDay {
  /** First instant of the reference civil day (epoch ms). */
  startMs: number;
  /** First instant of the NEXT reference civil day (exclusive end). */
  endMs: number;
  /** Anchor zone the day is measured in (state.referenceZone ?? zones[0]). */
  anchorZone: string;
  /** 15-minute slots in the real local day: 96 normally, 92/98/100 on DST days. */
  slots: number;
  /** Real length of the local day in hours (23/24/25; 24.5 for Lord Howe). */
  hours: number;
  /** Set when slots !== AXIS_SLOTS (a DST day): a human-readable note for the UI. */
  dstNote?: string;
}

/** Why the model could not score the requested day (never thrown). */
export type DayIssueCode =
  | 'no_zones'
  | 'too_few_zones'
  | 'invalid_date'
  | 'unknown_zone'
  | 'out_of_range'
  | 'skipped_date'
  | 'engine_error';

export interface DayIssue {
  code: DayIssueCode;
  /** Short sentence usable as a headline; already user-facing. */
  message: string;
}

export type DayResolution = { ok: true; day: RefDay } | { ok: false; issue: DayIssue };

/** Days in a civil month, leap-aware (no `Date`, no `Intl`). */
export function daysInMonth(year: number, month: number): number {
  if (month === 2) return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 29 : 28;
  return month === 4 || month === 6 || month === 9 || month === 11 ? 30 : 31;
}

/** Parse 'YYYY-MM-DD' into pure calendar fields; throws for a date that cannot exist. */
export function parseCivilDate(date: string): { year: number; month: number; day: number } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) throw new RangeError(`expected YYYY-MM-DD date, got: ${date}`);
  const parsed = { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
  if (parsed.month < 1 || parsed.month > 12 || parsed.day < 1) {
    throw new RangeError(`month out of range: ${date}`);
  }
  if (parsed.day > daysInMonth(parsed.year, parsed.month)) {
    throw new RangeError(`day out of range: ${date}`);
  }
  return parsed;
}

/**
 * Days since 1970-01-01 for a civil date (Howard Hinnant's `days_from_civil`).
 * Pure integer arithmetic: no clock, no `Intl`, no time zone involved.
 */
export function civilDayNumber(year: number, month: number, day: number): number {
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 100);
  const yearOfEra = y - era * 100;
  const dayOfYear = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1;
  const dayOfEra =
    yearOfEra * 365 + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100) + dayOfYear;
  return era * 146097 + dayOfEra - 719468;
}

/** Friendly, stable wording for a provider failure while resolving the day. */
function issueFromError(error: unknown, zone: string, date: string): DayIssue {
  if (error instanceof TzError) {
    if (error.code === 'tz_skipped_date') {
      return { code: 'skipped_date', message: `${date} does not exist in ${zone}` };
    }
    if (error.code === 'tz_unknown_zone') {
      return { code: 'unknown_zone', message: `${zone} is not a known time zone` };
    }
    return { code: 'out_of_range', message: `${date} is outside the supported range` };
  }
  return { code: 'engine_error', message: `Could not score ${date}: ${(error as Error).message}` };
}

/**
 * Non-throwing day resolution: returns a {@link DayIssue} instead of an
 * exception for an unknown zone, a date outside the pinned tzdb range or a
 * civil date that the anchor zone skipped entirely (Samoa 2011-12-30).
 */
export function resolveRefDay(state: ModelInput, tz: TzProvider): DayResolution {
  const anchorZone = state.referenceZone ?? state.zones[0]?.timeZone;
  if (anchorZone === undefined) {
    return { ok: false, issue: { code: 'no_zones', message: 'Add everyone’s time zones' } };
  }
  let civil: { year: number; month: number; day: number };
  try {
    civil = parseCivilDate(state.date);
  } catch {
    return { ok: false, issue: { code: 'invalid_date', message: `${state.date} is not a date` } };
  }
  let startMs: number;
  let endMs: number;
  try {
    const next = addDaysCivil(civil, 1);
    startMs = tz.startOfLocalDay(anchorZone, civil.year, civil.month, civil.day);
    endMs = tz.startOfLocalDay(anchorZone, next.year, next.month, next.day);
  } catch (error) {
    return { ok: false, issue: issueFromError(error, anchorZone, state.date) };
  }
  const elapsedMs = endMs - startMs;
  const slots = Math.round(elapsedMs / SLOT_MS);
  const hours = elapsedMs / 3_600_000;
  const day: RefDay = { startMs, endMs, anchorZone, slots, hours };
  if (slots !== AXIS_SLOTS) {
    day.dstNote =
      hours < 24
        ? `Daylight-saving day in ${anchorZone}: ${hours} hours (${slots} quarter-hour slots). ` +
          `The timeline is fixed to 24 hours, so its last ${AXIS_SLOTS - slots} slots are already ` +
          `the next local day.`
        : `Daylight-saving day in ${anchorZone}: ${hours} hours (${slots} quarter-hour slots). ` +
          `The timeline shows the first ${AXIS_SLOTS} slots; the day's last ` +
          `${slots - AXIS_SLOTS} slots are off-scale.`;
  }
  return { ok: true, day };
}

/**
 * The anchor civil day. Throws for the cases `resolveRefDay()` reports as a
 * DayIssue (kept throwing so existing callers keep their behaviour); the
 * scoring view models use the non-throwing resolver.
 */
export function refDay(state: ModelInput, tz: TzProvider): RefDay {
  const resolved = resolveRefDay(state, tz);
  if (resolved.ok) return resolved.day;
  throw new RangeError(resolved.issue.message);
}

export interface AxisLabel {
  slot: number;
  text: string;
}
export interface AxisLabelOptions {
  /** Tick spacing in slots (default 12 = every 3 hours, like the prototype). */
  everySlots?: number;
  /** Tick at the end of the axis too (default true). */
  endTick?: boolean;
  /** Spell out 00:00/12:00 as 'midnight'/'noon' (default true; DayBars' phone
   *  branch already rewrites 'midnight' to '12a'). */
  spellOut?: boolean;
  /** Add a tick at every DST transition inside the axis (default true). */
  transitions?: boolean;
}

/** '12a' / '3p' / '4:45a' for an anchor-local time, with 'midnight'/'noon' spelled out. */
function tickText(hour: number, minute: number, spellOut: boolean): string {
  const h = ((hour % 24) + 24) % 24;
  if (minute !== 0) {
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:${String(minute).padStart(2, '0')}${h < 12 ? 'a' : 'p'}`;
  }
  if (spellOut) {
    if (h === 0) return 'midnight';
    if (h === 12) return 'noon';
  }
  return shortHour(h);
}

/**
 * Highest meeting-start slot the *real* anchor day contains, for a length in
 * slots: `min(96, day.slots) - durationSlots`. DayBars clamps the handle to
 * `96 - durationSlots` (geometry.clampStart) and App derives `maxStart` from
 * `1440 - durationMinutes`, both of which assume a 24-hour day: on a
 * spring-forward day they let the handle reach instants that belong to the next
 * civil day. Use this for `aria-valuemax` / `End` instead (2027-03-14 with a
 * 30-minute meeting: 90, not 94).
 */
export function maxSelectableSlot(day: RefDay, durationSlots: number): number {
  return Math.max(0, Math.min(AXIS_SLOTS, day.slots) - Math.max(1, durationSlots));
}

/**
 * DST-aware axis labels for the visible axis: the *anchor* zone's local clock
 * at each elapsed-time tick, so on a spring-forward day the vanished hour is
 * skipped (…1a, 4a…) and on a fall-back day the repeated hour is visible. A
 * transition inside the axis gets a dedicated tick naming both sides of it
 * (`1a→3a` spring forward, `1a→1a` fall back).
 *
 * `App.tsx` currently passes hard-coded midnight…midnight labels; this is the
 * drop-in replacement (same `{slot,text}[]` shape `DayBars.axisLabels` expects).
 */
export function dayAxisLabels(
  state: ModelInput,
  tz: TzProvider,
  options: AxisLabelOptions = {},
): AxisLabel[] {
  const resolved = resolveRefDay(state, tz);
  if (!resolved.ok) return [];
  const { day } = resolved;
  const every = options.everySlots ?? 12;
  const spellOut = options.spellOut ?? true;
  const ticks: AxisLabel[] = [];
  const seen = new Set<number>();
  const push = (slot: number, text: string): void => {
    const rounded = Math.round(slot);
    if (rounded < 0 || rounded > AXIS_SLOTS || seen.has(rounded)) return;
    seen.add(rounded);
    ticks.push({ slot: rounded, text });
  };
  const lastTick = (options.endTick ?? true) ? AXIS_SLOTS : AXIS_SLOTS - 1;
  for (let slot = 0; slot <= lastTick; slot += every) {
    const f = tz.localFields(day.anchorZone, day.startMs + slot * SLOT_MS);
    push(slot, tickText(f.hour, f.minute, spellOut));
  }
  if (options.transitions ?? true) {
    const limit = Math.min(day.endMs, day.startMs + AXIS_SLOTS * SLOT_MS);
    for (const transition of tz.transitionsBetween(day.anchorZone, day.startMs, limit)) {
      const slot = (transition.at - day.startMs) / SLOT_MS;
      if (slot <= 0 || slot >= AXIS_SLOTS) continue;
      const before = tz.localFields(day.anchorZone, transition.at - 1000);
      const after = tz.localFields(day.anchorZone, transition.at);
      push(slot, `${shortHour(before.hour)}\u2192${shortHour(after.hour)}`);
    }
  }
  return ticks.sort((a, b) => a.slot - b.slot);
}
