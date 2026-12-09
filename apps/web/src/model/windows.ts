/**
 * "When it works" (design/handoff round 10, ADR-0015): turn the engine's
 * grid-rated starts into **windows** — runs of consecutive eligible starts
 * with the same rating — instead of one row per 15 minutes (handoff "Fixes
 * for the live app" #5).
 *
 * The engine's ranking is untouched: `evaluateGrid` rates every 15-minute
 * start of the reference day (eligible = every zone's whole meeting inside
 * 07:00–21:00 local; Best = eligible with at least one zone's preferred
 * minutes, OK = eligible with none). This module only groups those records,
 * orders the groups (Best first, then most work-hours minutes, then
 * earliest), caps them at three and formats each span from provider local
 * fields — no host `Intl`, no clock, no offset arithmetic.
 *
 * With no window at all the caller keeps the "Least bad times" list
 * (see `headline`), which this module does not produce.
 */

import { evaluateGrid } from '@time-finder/core';
import type { TzProvider } from '@time-finder/timezones';
import { AXIS_SLOTS, resolveRefDay } from './day';
import { buildFind, MIN_ZONES, type SlotKind } from './find';
import { formatTime } from './format';
import { labelAt } from './labels';
import { SLOT_MS, type ModelInput, type ZoneNamesService } from './types';

/** A "When it works" row: one run of consecutive same-rated good starts. */
export interface WorksWindow {
  kind: Exclude<SlotKind, 'none'>;
  /** Minute-of-day of the first start in the run (reference zone). */
  startMinute: number;
  /** Minute-of-day of the last start in the run (reference zone). */
  lastStartMinute: number;
  /** Last start + duration: the meeting's end, minute of the reference day. */
  endMinute: number;
  /** Most preferred minutes among the run's starts (ordering input). */
  preferredMinutes: number;
  /** '10:00–10:30 AM EST' — the span in the reference zone; the first
   *  AM/PM is dropped when both ends share it. */
  title: string;
  /** 'Best' or 'OK · everyone awake, nobody at work', plus
   *  ' · any 30 min inside' when the window is longer than the meeting. */
  rating: string;
  /** 'PST 7:00–7:30 AM · IST 8:30–9:00 PM' — the same span in the other
   *  zones, in chip order. Empty when there is only one zone. */
  others: string;
}

/** At most three rows (handoff "When it works"). */
export const MAX_WORKS_WINDOWS = 3;

const OK_RATING = 'OK · everyone awake, nobody at work';

/** A grid record as far as window grouping cares. */
interface GridRating {
  eligible: boolean;
  preferredMinutes: number;
}

/** One run of consecutive same-rated eligible starts (slot indexes). */
export interface StartRun {
  kind: Exclude<SlotKind, 'none'>;
  /** First slot of the run. */
  first: number;
  /** Last slot of the run (inclusive). */
  last: number;
  /** Max preferred minutes among the run's starts. */
  pref: number;
}

/**
 * Group the reference day's grid records into runs of consecutive eligible
 * starts with the same rating, then order them: Best before OK, then most
 * work-hours minutes, then earliest. Pure; slots are 15-minute indexes.
 */
export function groupStartRuns(records: readonly GridRating[]): StartRun[] {
  const runs: StartRun[] = [];
  for (let slot = 0; slot < records.length; slot++) {
    const record = records[slot]!;
    if (!record.eligible) continue;
    const kind: Exclude<SlotKind, 'none'> = record.preferredMinutes > 0 ? 'best' : 'ok';
    const prev = runs[runs.length - 1];
    if (prev !== undefined && prev.kind === kind && prev.last === slot - 1) {
      prev.last = slot;
      prev.pref = Math.max(prev.pref, record.preferredMinutes);
    } else {
      runs.push({ kind, first: slot, last: slot, pref: record.preferredMinutes });
    }
  }
  runs.sort(
    (a, b) =>
      (a.kind === b.kind ? 0 : a.kind === 'best' ? -1 : 1) || b.pref - a.pref || a.first - b.first,
  );
  return runs;
}

/**
 * '10:00–10:30 AM' — the span between two instants in one zone; the first
 * AM/PM is dropped when both ends share it (handoff "When it works").
 */
function spanText(tz: TzProvider, zone: string, startMs: number, endMs: number): string {
  const start = formatTime(tz.localFields(zone, startMs));
  const end = formatTime(tz.localFields(zone, endMs));
  const shared = start.slice(-3) === end.slice(-3);
  return `${shared ? start.slice(0, -3) : start}\u2013${end}`;
}

/**
 * The "When it works" windows for the state's day and duration: at most
 * `MAX_WORKS_WINDOWS`, Best first. Empty when the day cannot be resolved,
 * the engine cannot run, or no start is eligible — the caller then shows
 * "Least bad times" instead.
 */
export function worksWindows(
  state: ModelInput,
  tz: TzProvider,
  names: ZoneNamesService,
): WorksWindow[] {
  const resolved = resolveRefDay(state, tz);
  if (!resolved.ok) return [];
  // "When it works" means "works for everyone": fewer than two zones is not
  // a meeting (same guard as `scoreDay`).
  if (state.zones.length < MIN_ZONES) return [];
  const day = resolved.day;
  const refZone = day.anchorZone;
  const durationSlots = Math.max(1, Math.round(state.durationMinutes / 15));

  let records: ReturnType<typeof evaluateGrid>;
  try {
    records = evaluateGrid(buildFind(state, tz), tz);
  } catch {
    return [];
  }

  // Only on-axis starts are offered — the handle cannot reach past slot 95
  // on a long DST day (same rule as `headline`/`scoreDay`).
  const runs = groupStartRuns(records.slice(0, AXIS_SLOTS)).slice(0, MAX_WORKS_WINDOWS);

  return runs.map((run) => {
    const startMs = day.startMs + run.first * SLOT_MS;
    const endMs = day.startMs + (run.last + durationSlots) * SLOT_MS;
    const refCode = labelAt(names, tz, refZone, startMs).code;
    const others = state.zones
      .slice(1)
      .map((zone) => {
        const code = labelAt(names, tz, zone.timeZone, startMs).code;
        return `${code} ${spanText(tz, zone.timeZone, startMs, endMs)}`;
      })
      .join(' \u00b7 ');
    const longer = run.last > run.first;
    return {
      kind: run.kind,
      startMinute: run.first * 15,
      lastStartMinute: run.last * 15,
      endMinute: (run.last + durationSlots) * 15,
      preferredMinutes: run.pref,
      title: `${spanText(tz, refZone, startMs, endMs)} ${refCode}`,
      rating:
        (run.kind === 'best' ? 'Best' : OK_RATING) +
        (longer ? ` \u00b7 any ${state.durationMinutes} min inside` : ''),
      others,
    };
  });
}
