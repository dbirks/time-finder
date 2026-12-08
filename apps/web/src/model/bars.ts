/**
 * Day-bar rows: one per zone, sampled per *instant*, never per day.
 *
 * Axis convention (see the header of `day.ts`): axis slot `i` is the real
 * instant `day.startMs + i * SLOT_MS` — 96 elapsed quarter-hours, which is what
 * DayBars' fixed axis, its 15-minute snap grid and its handle clamp assume.
 *
 * `localHours[i]` is that instant's local wall-clock hour in the row's zone,
 * shifted by whole days so the series stays near the axis and comparable across
 * rows:
 *
 * ```
 * value = hourOfDay + 24 * (civilDayNumber(local date at the instant)
 *                          - civilDayNumber(local date at day.startMs))
 * ```
 *
 * One `tz.localFields` call per slot: no per-day offset sample, no host `Intl`,
 * no assumption that the day is 24 hours long. Consequences, all of which the
 * component already tolerates (`sky()` wraps colours mod 24 and
 * `geometry.localMarkSlot` re-unwraps between samples):
 *
 * - spring-forward day: the anchor row jumps forward an hour at the transition
 *   (Los Angeles 2027-03-14: `localHours[7] === 1.75`, `localHours[8] === 3`)
 *   and reaches exactly 24 at the day's last slot (92);
 * - fall-back day: the anchor row steps *backwards* once (Los Angeles
 *   2027-11-07: `localHours[7] === 1.75`, `localHours[8] === 1`). The backwards
 *   step is the physical fold — the repeated hour is drawn where it really
 *   happens. The previous unwrapping added a full 24 h at that point, so the
 *   series ran from 1.75 straight to 25 and reached 47 by slot 96;
 * - zones on :30/:45 offsets keep their fraction (India 10:30, Newfoundland
 *   15:45, Chatham 10:45) instead of being rounded to the nearest half hour.
 *
 * `dateLabel` / `localDate` carry the row's own local date, which across the
 * date line differs from the anchor's on the same instant (Kiritimati 2027-06-01
 * next to Honolulu 2027-05-31). `DayBars` has no slot for it yet — see the
 * worker report; the field is additive, so components can adopt it unchanged.
 */

import { TzError } from '@time-finder/timezones';
import type { TzProvider } from '@time-finder/timezones';
import { civilDayNumber, resolveRefDay } from './day';
import { formatTime, offsetLabel } from './format';
import { labelAt } from './labels';
import { SLOT_MS, type ModelInput, type ZoneNamesService } from './types';

/** Matches the DayBars component's BarRow prop type, plus additive date fields. */
export interface BarRow {
  id: string;
  code: string;
  name: string;
  /** 'UTC−5' (real minus sign) / 'UTC+5:30' at the selected instant. */
  offsetLabel: string;
  /** Length 97: local clock hour (fractional) at each 15-min step. */
  localHours: number[];
  /** Local time at the selected start, e.g. '8:30 PM'. */
  endLabel: string;
  /** Row's local date at the selected start, 'YYYY-MM-DD'. */
  localDate: string;
  /** Same date as `dateLabel`-worthy display text, e.g. 'Mon 31 May'. */
  dateLabel: string;
  /** True when this row's local date differs from the anchor zone's. */
  dateDiffersFromAnchor: boolean;
}

/** 97 local-clock hours (fractional) at each axis slot of the reference day. */
export function sampleLocalHours(tz: TzProvider, zone: string, startMs: number): number[] {
  const out: number[] = new Array<number>(97);
  const base = tz.localFields(zone, startMs);
  const baseDay = civilDayNumber(base.year, base.month, base.day);
  for (let i = 0; i <= 96; i++) {
    const fields = tz.localFields(zone, startMs + i * SLOT_MS);
    const hourOfDay = fields.hour + fields.minute / 60 + fields.second / 3600;
    const dayShift = 24 * (civilDayNumber(fields.year, fields.month, fields.day) - baseDay);
    out[i] = hourOfDay + dayShift;
  }
  return out;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
const MONTHS = [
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

/** 'YYYY-MM-DD' from provider local fields (no host clock, no `Intl`). */
export function isoLocalDate(fields: { year: number; month: number; day: number }): string {
  return `${String(fields.year).padStart(4, '0')}-${String(fields.month).padStart(2, '0')}-${String(
    fields.day,
  ).padStart(2, '0')}`;
}

/** 'Mon 31 May' from provider local fields. */
export function localDateLabel(fields: {
  month: number;
  day: number;
  isoWeekday: 1 | 2 | 3 | 4 | 5 | 6 | 7;
}): string {
  return `${WEEKDAYS[fields.isoWeekday - 1]} ${fields.day} ${MONTHS[fields.month - 1]}`;
}

/**
 * Bar rows for every zone, or `[]` when there is no zone or the day cannot be
 * resolved (unknown zone, skipped date, a date outside the pinned tzdb range).
 * `startSlot` is the selected 15-minute slot (or `null` when nothing is
 * selected yet — the day start is used for labels). Code/name/offset/end label
 * are evaluated at that selected instant, per zone.
 */
export function barRows(
  state: ModelInput,
  tz: TzProvider,
  names: ZoneNamesService,
  startSlot: number | null,
): BarRow[] {
  const resolved = resolveRefDay(state, tz);
  if (!resolved.ok) return [];
  const { day } = resolved;
  const selectedMs = day.startMs + Math.max(0, startSlot ?? 0) * SLOT_MS;
  const anchorDate = isoLocalDate(tz.localFields(day.anchorZone, selectedMs));
  return state.zones.map((zone) => {
    const fields = tz.localFields(zone.timeZone, selectedMs);
    const localDate = isoLocalDate(fields);
    let code: string;
    let name: string;
    let offset: string;
    try {
      const label = labelAt(names, tz, zone.timeZone, selectedMs);
      code = label.code;
      name = label.short;
      offset = offsetLabel(tz.offsetMinutesAt(zone.timeZone, selectedMs));
    } catch (error) {
      if (!(error instanceof TzError)) throw error;
      // Zone valid enough to list but unusable at this instant (outside the
      // pinned range): keep the row, show no offset instead of crashing.
      code = zone.timeZone.split('/').pop() ?? zone.timeZone;
      name = zone.timeZone;
      offset = 'UTC?';
    }
    return {
      id: zone.id,
      code,
      name,
      offsetLabel: offset,
      localHours: sampleLocalHours(tz, zone.timeZone, day.startMs),
      endLabel: formatTime(fields),
      localDate,
      dateLabel: localDateLabel(fields),
      dateDiffersFromAnchor: localDate !== anchorDate,
    };
  });
}
