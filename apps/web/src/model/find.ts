/**
 * The find/score view model: a FindRequestInput for the reference day and the
 * derived timeline data (everyone row, bracket windows, best-times list).
 *
 * All candidates come from the real engine: `evaluateGrid` gives every grid
 * start (for the windows and the duration-independent Everyone row),
 * `findMeetingTimes` gives the engine-ranked, diversified top candidates.
 *
 * DST correctness here is mostly inherited from the engine (interval-based,
 * per-instant offsets), plus the axis rules documented in `day.ts`: the axis is
 * a fixed 96 slots, so on a 25-hour day starts past slot 95 are counted in
 * `offAxisStarts` instead of being listed as pickable times, and window
 * brackets are clamped to the axis. Fewer than two zones (or a day that cannot
 * be resolved at all) yields an empty view model with `issue` set instead of
 * throwing.
 */

import {
  type Candidate,
  type DaySchedule,
  type FindRequestInput,
  type FindResult,
  isoToMs,
  msToIso,
  type Profile,
} from '@time-finder/contracts';
import { EngineError, evaluateGrid, findMeetingTimes, versions } from '@time-finder/core';
import type { TzProvider } from '@time-finder/timezones';
import { AXIS_SLOTS, refDay, resolveRefDay, type DayIssue } from './day';
import { formatTime } from './format';
import { labelAt } from './labels';
import { SLOT_MS, type ModelInput, type ZoneNamesService, type ZoneEntry } from './types';

/** Zones needed before "works for everyone" means anything. */
export const MIN_ZONES = 2;

/** Timeline slot rating (DayBars contract). */
export type SlotKind = 'best' | 'ok' | 'none';

/** A bracket over maximal runs of eligible starts. `endSlot` is the slot
 *  where the LAST meeting of the run ends (= last start slot + durationSlots),
 *  clamped to the visible axis. */
export interface BarWindow {
  startSlot: number;
  endSlot: number;
  kind: 'best' | 'ok';
}

/** One engine-ranked best-time entry, mapped for the UI. */
export interface BestItem {
  /** 15-minute slot index of the meeting start on the reference day. */
  startSlot: number;
  kind: SlotKind;
  /** '10:00 AM EST' — reference-zone time + current code. */
  title: string;
  /** 'Everyone awake · 1 of 3 at work' / '… nobody at work'. */
  detail: string;
}

export interface ScoreDay {
  /** Engine result for the chosen duration (ranked, diversified, limit 25). */
  result: FindResult;
  /** Length 96: rating of each 15-minute slot, judged by a 15-minute
   *  meeting so it is independent of the chosen duration. Slots past the end of
   *  a short DST day are 'none' (no such instants are in the reference day). */
  everyone: SlotKind[];
  /** Maximal runs of eligible starts for the chosen duration. */
  windows: BarWindow[];
  /** Engine-ranked candidates mapped for the Best-times list. */
  best: BestItem[];
  /** Set when nothing could be scored (0/1 zone, unresolvable day, engine
   *  limit): the view model is empty rather than an exception. */
  issue?: DayIssue | undefined;
  /** Eligible starts on the real day that fall past the 96-slot axis (only
   *  possible on a >24-hour day), i.e. times the handle can never reach. */
  offAxisStarts: number;
}

/** Default schedule every zone gets (handoff: work 09–17, awake 07–21). */
function defaultWeek(): DaySchedule[] {
  const preferred = [{ startMinute: 9 * 60, endMinute: 17 * 60, endDayOffset: 0 as const }];
  const acceptable = [{ startMinute: 7 * 60, endMinute: 21 * 60, endDayOffset: 0 as const }];
  return [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, preferred, acceptable }));
}

/** One contracts Profile per zone: default schedule, all 7 days. */
export function profilesFor(zones: readonly ZoneEntry[]): Profile[] {
  return zones.map((zone) => ({
    id: zone.id,
    label: zone.label ?? zone.timeZone,
    timeZone: zone.timeZone,
    weekly: defaultWeek(),
  }));
}

/** FindRequestInput for the reference civil day. Step 15, includeRest false,
 *  limit 25; duration defaults to the state's. Day bounds are the anchor zone's
 *  real start-of-day and next start-of-day (23/25-hour days included). */
export function buildFind(
  state: ModelInput,
  tz: TzProvider,
  durationMinutes: number = state.durationMinutes,
): FindRequestInput {
  const day = refDay(state, tz);
  return {
    profiles: profilesFor(state.zones),
    searchStart: msToIso(day.startMs),
    searchEnd: msToIso(day.endMs),
    durationMinutes,
    stepMinutes: 15,
    includeRest: false,
    limit: 25,
  };
}

function emptyResult(tz: TzProvider, reason: string): FindResult {
  return {
    status: 'no_eligible_slots',
    candidates: [],
    evaluatedCount: 0,
    versions: versions(tz),
    warnings: [],
    reasons: [{ code: reason, count: 0 }],
  };
}

function emptyScore(tz: TzProvider, issue: DayIssue): ScoreDay {
  return {
    result: emptyResult(tz, issue.code),
    everyone: new Array<SlotKind>(AXIS_SLOTS).fill('none'),
    windows: [],
    best: [],
    issue,
    offAxisStarts: 0,
  };
}

function issueFromEngine(error: unknown): DayIssue {
  if (error instanceof EngineError) {
    if (error.code === 'work_limit_exceeded') {
      return {
        code: 'engine_error',
        message: 'Too many zones to search at 15-minute steps on this date',
      };
    }
    if (error.code === 'invalid_time_zone') {
      return { code: 'unknown_zone', message: error.message };
    }
    if (error.code === 'out_of_supported_range') {
      return { code: 'out_of_range', message: error.message };
    }
    return { code: 'engine_error', message: error.message };
  }
  throw error;
}

function ratingOf(record: { eligible: boolean; preferredMinutes: number }): SlotKind {
  if (!record.eligible) return 'none';
  return record.preferredMinutes > 0 ? 'best' : 'ok';
}

export function scoreDay(state: ModelInput, tz: TzProvider, names: ZoneNamesService): ScoreDay {
  const resolved = resolveRefDay(state, tz);
  if (!resolved.ok) return emptyScore(tz, resolved.issue);
  if (state.zones.length < MIN_ZONES) {
    return emptyScore(tz, {
      code: 'too_few_zones',
      message:
        state.zones.length === 0
          ? 'Add everyone’s time zones'
          : 'Add one more time zone to find a shared time',
    });
  }
  const day = resolved.day;
  const durationSlots = Math.max(1, Math.round(state.durationMinutes / 15));

  try {
    // Everyone row: a 15-minute evaluation, independent of the meeting length.
    // A short DST day yields fewer records; the array is always 96 long.
    const mini = evaluateGrid(buildFind(state, tz, 15), tz);
    const everyone: SlotKind[] = new Array<SlotKind>(AXIS_SLOTS).fill('none');
    for (let i = 0; i < Math.min(mini.length, AXIS_SLOTS); i++) {
      everyone[i] = ratingOf(mini[i]!);
    }

    // Windows: maximal runs of eligible starts at the chosen duration. Grid
    // records start at day.startMs with a 15-minute step, so the grid index IS
    // the axis slot index. Starts past the axis are counted, not bracketed.
    const full = evaluateGrid(buildFind(state, tz), tz);
    const windows: BarWindow[] = [];
    let runStart = -1;
    let runEnd = -1;
    let runHasBest = false;
    let offAxisStarts = 0;
    const flushRun = (): void => {
      if (runStart >= 0) {
        windows.push({
          startSlot: runStart,
          endSlot: Math.min(runEnd + durationSlots, AXIS_SLOTS),
          kind: runHasBest ? 'best' : 'ok',
        });
      }
      runStart = -1;
      runEnd = -1;
      runHasBest = false;
    };
    full.forEach((record, slot) => {
      const onAxis = slot < AXIS_SLOTS;
      if (record.eligible && !onAxis) offAxisStarts++;
      if (record.eligible && onAxis) {
        if (runStart < 0) runStart = slot;
        runEnd = slot;
        if (record.preferredMinutes > 0) runHasBest = true;
      } else {
        flushRun();
      }
    });
    flushRun();

    const result = findMeetingTimes(buildFind(state, tz), tz);
    // Candidates can only be highlighted/dragged to if their start is on the
    // visible axis; on a 25-hour day the tail of the day is off-scale.
    const best: BestItem[] = result.candidates
      .map((candidate: Candidate) => bestItemOf(candidate, state, tz, names, day.startMs))
      .filter((item) => item.startSlot >= 0 && item.startSlot < AXIS_SLOTS);

    return { result, everyone, windows, best, offAxisStarts };
  } catch (error) {
    return emptyScore(tz, issueFromEngine(error));
  }
}

function bestItemOf(
  candidate: Candidate,
  state: ModelInput,
  tz: TzProvider,
  names: ZoneNamesService,
  dayStartMs: number,
): BestItem {
  const startMs = isoToMs(candidate.start);
  const startSlot = Math.round((startMs - dayStartMs) / SLOT_MS);
  const kind: SlotKind = candidate.metrics.preferredMinutes > 0 ? 'best' : 'ok';
  const label = labelAt(names, tz, state.zones[0]!.timeZone, startMs);
  const title = `${formatTime(tz.localFields(state.zones[0]!.timeZone, startMs))} ${label.code}`;
  const atWork = candidate.impacts.filter((impact) => impact.preferredMinutes > 0).length;
  const total = candidate.impacts.length;
  const workText =
    atWork === 0
      ? 'nobody at work'
      : atWork === total
        ? `all ${total} at work`
        : `${atWork} of ${total} at work`;
  return { startSlot, kind, title, detail: `Everyone awake · ${workText}` };
}
