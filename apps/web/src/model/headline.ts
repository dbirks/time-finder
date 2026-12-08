/**
 * Headline text + the best-times fallback.
 *
 * With an eligible start: name the top engine-ranked candidate. Without one:
 * "No time keeps everyone between 7 AM and 9 PM" plus the least-bad starts by
 * total minutes outside the awake window, clearly labelled (never presented
 * as availability — handoff "Scoring shown in the UI").
 *
 * The function never throws: a day the model could not resolve (fewer than two
 * zones, unknown zone, skipped date, a date outside the pinned tzdb range) turns
 * into the empty `HeadlineResult` whose text explains the situation.
 */

import { evaluateGrid } from '@time-finder/core';
import type { TzProvider } from '@time-finder/timezones';
import { buildFind, type BestItem, type ScoreDay } from './find';
import { AXIS_SLOTS, resolveRefDay } from './day';
import { formatTime } from './format';
import { labelAt } from './labels';
import { SLOT_MS, type ModelInput, type ZoneNamesService } from './types';

export interface HeadlineResult {
  /** One sentence shown above the day bars. */
  text: string;
  /** Best-times list: engine order, or least-bad starts when none is eligible. */
  best: BestItem[];
}

/** How many least-bad starts to show when nothing is eligible. */
const MAX_LEAST_BAD = 5;

const NO_TIME_TEXT = 'No time keeps everyone between 7 AM and 9 PM';

export function headline(
  state: ModelInput,
  tz: TzProvider,
  names: ZoneNamesService,
  score: ScoreDay,
): HeadlineResult {
  if (score.issue !== undefined) {
    return { text: score.issue.message, best: [] };
  }
  const first = score.best[0];
  if (first !== undefined) {
    const text =
      first.kind === 'best'
        ? `${first.title} works for everyone`
        : `${first.title} is OK for everyone (nobody at work)`;
    return { text, best: score.best };
  }

  const resolved = resolveRefDay(state, tz);
  if (!resolved.ok) return { text: resolved.issue.message, best: [] };
  const day = resolved.day;
  const refZone = day.anchorZone;

  // No eligible start: rank ineligible grid starts by total minutes outside
  // the awake window (rest minutes), earliest first; label them as least-bad.
  // Only on-axis starts are offered — the handle cannot reach past slot 95.
  let records: ReturnType<typeof evaluateGrid>;
  try {
    records = evaluateGrid(buildFind(state, tz), tz);
  } catch {
    return { text: NO_TIME_TEXT, best: [] };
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

  return { text: NO_TIME_TEXT, best };
}
