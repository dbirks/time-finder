/**
 * Headline text + the best-times fallback (round 11, ADR-0016 item 3).
 *
 * With a picked start (or the engine's top candidate when nothing was
 * picked) the headline names it: "10:00 AM EST works for everyone" (Best),
 * "10:00 AM EST: everyone awake, nobody at work" (OK), or — a bad pick while
 * good times exist — "Someone's asleep at 3:00 AM. Try 10:00 AM" (the pick's
 * time in the reference zone; "Try" is the best start). With nothing
 * eligible the headline leads with the least-bad group — "No great time.
 * Least bad: around 8:00 PM PST" — and `sub` carries the remaining groups
 * plus the total time outside 7 AM–9 PM, in hours and minutes.
 *
 * The function never throws: a day the model could not resolve (fewer than
 * two zones, unknown zone, skipped date, a date outside the pinned tzdb
 * range) turns into the empty `HeadlineResult` whose text explains it.
 */

import { evaluateGrid } from '@time-finder/core';
import type { TzProvider } from '@time-finder/timezones';
import { buildFind, type BestItem, type ScoreDay } from './find';
import { AXIS_SLOTS, resolveRefDay } from './day';
import { formatTime } from './format';
import { labelAt } from './labels';
import { SLOT_MS, type ModelInput, type ZoneNamesService } from './types';
import { formatDuration, leastBadGroups, type LeastBadGroup } from './windows';

export interface HeadlineResult {
  /** One sentence shown above the day bars. */
  text: string;
  /** Round 11: the line under the headline in the "nothing works" case —
   *  the remaining least-bad groups and the total minutes outside the awake
   *  window. Undefined for every other case. */
  sub?: string;
  /** Best-times list: engine order, or least-bad starts when none is eligible. */
  best: BestItem[];
}

/** How many least-bad starts to show in the list when nothing is eligible. */
const MAX_LEAST_BAD = 5;

/** Plain "No great time" when even the least-bad ranking cannot run. */
const NO_GREAT_TIME = 'No great time';

/** Suffixes removed from a zone's long name for viewer-zone headlines. */
const LONG_NAME_SUFFIXES = [' Standard Time', ' Daylight Time', ' Summer Time', ' Time'] as const;

function shortZoneName(name: string): string {
  for (const suffix of LONG_NAME_SUFFIXES) {
    if (name.endsWith(suffix)) {
      const stripped = name.slice(0, -suffix.length);
      if (stripped !== '') return stripped;
    }
  }
  return name;
}

/**
 * The headline for the reference day. `pick` is the start the user picked
 * (reference-day slot index); without it the headline names the engine's top
 * candidate. When `viewerZone` is given, times and labels use that zone
 * (`"8:30 PM Eastern (EST) looks like the best time"`); without it, the
 * reference-zone copy is kept for MCP and other callers. Pure; no clock, no Intl.
 */
export function headline(
  state: ModelInput,
  tz: TzProvider,
  names: ZoneNamesService,
  score: ScoreDay,
  pick?: { startSlot: number },
  viewerZone?: string,
): HeadlineResult {
  if (score.issue !== undefined) {
    return { text: score.issue.message, best: [] };
  }
  const resolved = resolveRefDay(state, tz);
  if (!resolved.ok) return { text: resolved.issue.message, best: [] };
  const day = resolved.day;
  const refZone = day.anchorZone;

  let viewer: string | undefined;
  if (viewerZone !== undefined && viewerZone !== '') {
    try {
      viewer = tz.canonicalId(viewerZone);
    } catch {
      viewer = 'UTC';
    }
  }

  const displayZone = viewer ?? refZone;
  const timeAt = (ms: number) => formatTime(tz.localFields(displayZone, ms));
  const viewerLabelAt = (ms: number) => {
    const lbl = labelAt(names, tz, displayZone, ms);
    return `${timeAt(ms)} ${shortZoneName(lbl.name)} (${lbl.code})`;
  };
  const titleAt = (slot: number) => {
    const ms = day.startMs + slot * SLOT_MS;
    return viewer !== undefined
      ? viewerLabelAt(ms)
      : `${timeAt(ms)} ${labelAt(names, tz, refZone, ms).code}`;
  };
  const bestCopy = (title: string) =>
    viewer !== undefined ? `${title} looks like the best time` : `${title} works for everyone`;
  const okCopy = (title: string) =>
    viewer !== undefined
      ? `${title} works: everyone awake, nobody at work`
      : `${title}: everyone awake, nobody at work`;

  const first = score.best[0];

  if (pick === undefined) {
    if (first !== undefined) {
      const title = viewer !== undefined ? titleAt(first.startSlot) : first.title;
      const text = first.kind === 'best' ? bestCopy(title) : okCopy(title);
      return { text, best: score.best };
    }
  } else {
    const slot = pick.startSlot;
    const kind = slot >= 0 && slot < AXIS_SLOTS ? score.everyone[slot] : undefined;
    if (kind === 'best') {
      return { text: bestCopy(titleAt(slot)), best: score.best };
    }
    if (kind === 'ok') {
      return { text: okCopy(titleAt(slot)), best: score.best };
    }
    if (first !== undefined) {
      return {
        text: `Someone\u2019s asleep at ${timeAt(day.startMs + slot * SLOT_MS)}. Try ${timeAt(
          day.startMs + first.startSlot * SLOT_MS,
        )}`,
        best: score.best,
      };
    }
  }

  // Nothing is eligible. The grouped least-bad rows come from windows.ts
  // (the same data the "Least bad times" list shows); the headline leads
  // with the first group and puts the rest, plus the total time outside the
  // awake window, on the sub-line.
  const groups = leastBadGroups(state, tz, names);
  if (groups.length === 0) return { text: NO_GREAT_TIME, best: [] };

  const lead = groups[0]!;
  const rest = groups.slice(1);
  // windows.ts titles a group 'Around 8:00 PM PST'; the headline leads with
  // "Least bad: around 8:00 PM PST" (or in viewerZone when provided).
  const groupTime = (g: LeastBadGroup) =>
    viewer !== undefined
      ? viewerLabelAt(day.startMs + g.startMinute * 60_000)
      : g.title.replace(/^Around /, '');
  const text = `${NO_GREAT_TIME}. Least bad: around ${groupTime(lead)}`;
  let sub = '';
  if (rest.length > 0) {
    sub += `Or around ${rest.map(groupTime).join(', or ')}. `;
  }
  sub += `Everyone stays between 7 AM and 9 PM except for ${formatDuration(
    lead.outsideMinutes,
  )} in total, added up across everyone.`;

  // The legacy per-start "Least bad times" rows (kept for callers that do
  // not use the grouped `leastBad` prop): earliest first by total minutes
  // outside, capped.
  let records: ReturnType<typeof evaluateGrid>;
  try {
    records = evaluateGrid(buildFind(state, tz), tz);
  } catch {
    return { text, sub, best: [] };
  }
  const leastBad = [...records]
    .filter((r) => Math.round((r.startMs - day.startMs) / SLOT_MS) < AXIS_SLOTS)
    .sort((a, b) => a.restMinutes - b.restMinutes || a.startMs - b.startMs)
    .slice(0, MAX_LEAST_BAD);

  const best: BestItem[] = leastBad.map((record) => {
    const startSlot = Math.round((record.startMs - day.startMs) / SLOT_MS);
    const label = labelAt(names, tz, refZone, record.startMs);
    return {
      startSlot,
      kind: 'none',
      title: `${formatTime(tz.localFields(refZone, record.startMs))} ${label.code}`,
      detail: `Least-bad · ${record.restMinutes} min outside 7 AM–9 PM`,
    };
  });

  return { text, sub, best };
}
