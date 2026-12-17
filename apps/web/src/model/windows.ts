/**
 * "Good times to meet" (design/handoff round 10, ADR-0015): turn the engine's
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
 * With no window at all the caller shows "Least bad times" (handoff round
 * 11 / ADR-0016): `leastBadGroups` groups the starts tied at the smallest
 * total minutes outside 7 AM–9 PM into at most three "Around …"
 * rows, in hours and minutes instead of raw minutes.
 */

import { evaluateGrid } from '@time-finder/core';
import type { TzProvider } from '@time-finder/timezones';
import { AXIS_SLOTS, resolveRefDay } from './day';
import { buildFind, MIN_ZONES, type SlotKind } from './find';
import { formatTime } from './format';
import { labelAt } from './labels';
import { SLOT_MS, type ModelInput, type ZoneEntry, type ZoneNamesService } from './types';

/** A "Good times to meet" row: one run of consecutive same-rated good starts. */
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
  /** 'PST 7:00–7:30 AM · IST 8:30–9:00 PM' — the same span in every zone
   *  except the viewer's own (README item 34), in chip order. Empty when the
   *  meeting holds nothing besides the viewer's zone. */
  others: string;
}

/** At most three rows (handoff "Good times to meet"). */
export const MAX_WORKS_WINDOWS = 3;

/**
 * The viewer's own zone: `state.referenceZone` when set, else zones[0]
 * (ADR-0019). This is the zone the row's title already speaks.
 */
export function viewerZoneOf(state: ModelInput): string | undefined {
  return state.referenceZone ?? state.zones[0]?.timeZone;
}

/**
 * "Every zone except the viewer's own" (design/handoff README item 34):
 * the first line of a row is already in the viewer's zone, so the other
 * zones are all of them that are not it — **not** "all but the first", which
 * would be wrong whenever the viewer's zone is not zones[0] or is not in the
 * meeting at all (then every zone is listed). Pure; keeps chip order.
 */
export function otherZones(state: ModelInput): readonly ZoneEntry[] {
  const viewer = viewerZoneOf(state);
  return viewer === undefined
    ? state.zones
    : state.zones.filter((zone) => zone.timeZone !== viewer);
}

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
 * AM/PM is dropped when both ends share it (handoff "Good times to meet").
 */
function spanText(tz: TzProvider, zone: string, startMs: number, endMs: number): string {
  const start = formatTime(tz.localFields(zone, startMs));
  const end = formatTime(tz.localFields(zone, endMs));
  const shared = start.slice(-3) === end.slice(-3);
  return `${shared ? start.slice(0, -3) : start}\u2013${end}`;
}

/**
 * The "Good times to meet" windows for the state's day and duration: at most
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
  // "Good times to meet" means "works for everyone": fewer than two zones is not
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
    // README item 34: every zone except the viewer's own, not "all but the
    // first" (the title line is already in the viewer's zone).
    const others = otherZones(state)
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

/**
 * "1 hour 30 min" / "3 hours" / "30 min" / "0 min" — durations in hours and
 * minutes, not raw minutes (handoff round 11, "Good times to meet"). Pure
 * arithmetic on a whole-minute count.
 */
export function formatDuration(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  return `${h} hour${h > 1 ? 's' : ''}${m > 0 ? ` ${m} min` : ''}`;
}

/**
 * One "Least bad times" row (handoff round 11 / ADR-0016): a group of near
 * least-bad starts presented as a single "Around …" time.
 */
export interface LeastBadGroup {
  /** Minute-of-day of the group's representative start (reference zone). */
  startMinute: number;
  /** Total minutes outside 7 AM–9 PM, added up across everyone, at that start. */
  outsideMinutes: number;
  /** 'Around 8:00 PM PST' — the group's time in the reference zone. */
  title: string;
  /** '3 hours outside 7 AM–9 PM, added up across everyone'. */
  detail: string;
  /** 'IST 8:30 AM · AEDT 10:30 AM' — every zone except the viewer's own at
   *  that start (README item 34). */
  others: string;
}

/** At most three least-bad rows (handoff "Good times to meet", round 11). */
export const MAX_LEAST_BAD_GROUPS = 3;

/** Grid preference for a group representative: whole hours (README: "Around 8:00 PM"). */
const HOUR_MINUTES = 60;

/** README: "within 60 minutes of the smallest" outside total joins the pool. */
const NEAR_MINUTES = 60;

/**
 * The first start inside [startMinute, lastStartMinute] that sits on the
 * `gridMinutes` grid; the window's own start when none does (handoff round
 * 11: "tapping a range picks its first start on the grid"). Pure minutes.
 */
export function firstStartOnGrid(
  startMinute: number,
  lastStartMinute: number,
  gridMinutes: number = HOUR_MINUTES,
): number {
  const snapped = Math.ceil(startMinute / gridMinutes) * gridMinutes;
  return snapped <= lastStartMinute ? snapped : startMinute;
}

/**
 * "Least bad times" groups for the state's day (handoff round 11 / ADR-0016,
 * final design README "Least bad times"): take every start whose outside
 * total is within an hour of the smallest, join starts less than an hour
 * apart into one group, pick the group's least-outside start (preferring one
 * on the hour grid), order by smallest outside total then earliest, and keep
 * at most three. The representative of a group is that start.
 * Pure; returns [] when the day cannot be resolved or the engine cannot run.
 * Only show these when no start is eligible — the engine's ranking still rules.
 */
export function leastBadGroups(
  state: ModelInput,
  tz: TzProvider,
  names: ZoneNamesService,
): LeastBadGroup[] {
  const resolved = resolveRefDay(state, tz);
  if (!resolved.ok) return [];
  if (state.zones.length < MIN_ZONES) return [];
  const day = resolved.day;
  const refZone = day.anchorZone;

  let records: ReturnType<typeof evaluateGrid>;
  try {
    records = evaluateGrid(buildFind(state, tz), tz);
  } catch {
    return [];
  }

  // Only on-axis starts (the handle cannot reach past slot 95); each record's
  // restMinutes is its total outside the 7 AM–9 PM awake window.
  const axis = [...records]
    .filter((r) => Math.round((r.startMs - day.startMs) / SLOT_MS) < AXIS_SLOTS)
    .map((r) => ({ startMs: r.startMs, outsideMinutes: r.restMinutes }));
  if (axis.length === 0) return [];

  const min = Math.min(...axis.map((r) => r.outsideMinutes));
  // Pool: every start whose outside total is within NEAR_MINUTES of the
  // smallest (README "Least bad times"), earliest first.
  const pool = axis
    .filter((r) => r.outsideMinutes <= min + NEAR_MINUTES)
    .sort((a, b) => a.startMs - b.startMs);

  // Join starts less than an hour apart into one group (instants are ms).
  const groups: { startMs: number; outsideMinutes: number }[][] = [];
  for (const r of pool) {
    const g = groups[groups.length - 1];
    const last = g?.[g.length - 1];
    if (g && last !== undefined && r.startMs - last.startMs < HOUR_MINUTES * 60_000) g.push(r);
    else groups.push([r]);
  }

  return groups
    .map((g) => {
      const lo = Math.min(...g.map((r) => r.outsideMinutes));
      const cands = g.filter((r) => r.outsideMinutes === lo);
      // Prefer a representative on the hour grid ('Around 8:00 PM'), else the earliest.
      const rep =
        cands.find((r) => (r.startMs - day.startMs) % (HOUR_MINUTES * 60_000) === 0) ?? cands[0]!;
      return { startMs: rep.startMs, outsideMinutes: rep.outsideMinutes };
    })
    .sort((a, b) => a.outsideMinutes - b.outsideMinutes || a.startMs - b.startMs)
    .slice(0, MAX_LEAST_BAD_GROUPS)
    .map((g) => {
      const refCode = labelAt(names, tz, refZone, g.startMs).code;
      // README item 34 here too: every zone except the viewer's own.
      const others = otherZones(state)
        .map((zone) => {
          const code = labelAt(names, tz, zone.timeZone, g.startMs).code;
          return `${code} ${formatTime(tz.localFields(zone.timeZone, g.startMs))}`;
        })
        .join(' \u00b7 ');
      return {
        startMinute: Math.round((g.startMs - day.startMs) / 60000),
        outsideMinutes: g.outsideMinutes,
        title: `Around ${formatTime(tz.localFields(refZone, g.startMs))} ${refCode}`,
        detail: `${formatDuration(g.outsideMinutes)} outside 7 AM\u20139 PM, added up across everyone`,
        others,
      };
    });
}
