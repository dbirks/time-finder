/**
 * Per-hour ratings for the 24 reference-day hours (ADR-0018 item 2 / 5):
 * `'best'` if any 15-minute start inside hour `h` (with `start + len <= endOfDay`)
 * is Best, else `'ok'` if any is OK, else `null`.
 *
 * Pure module over `@time-finder/core`'s `evaluateGrid`. No host `Intl`, no
 * `Date.now()`.
 */

import { evaluateGrid } from '@time-finder/core';
import type { TzProvider } from '@time-finder/timezones';
import { resolveRefDay } from './day';
import { buildFind, MIN_ZONES } from './find';
import type { ModelInput, ZoneNamesService } from './types';

export type HourRating = 'best' | 'ok' | null;

const HOURS_IN_DAY = 24;
const SLOTS_PER_HOUR = 4;

function emptyHourRatings(): HourRating[] {
  return new Array<HourRating>(HOURS_IN_DAY).fill(null);
}

/**
 * 24-element array of hour ratings for the reference day (`[0..23]`).
 * Fewer than 2 zones or an unresolvable day yields 24 `null` entries.
 */
export function hourRatings(
  state: ModelInput,
  tz: TzProvider,
  _names: ZoneNamesService,
): HourRating[] {
  if (state.zones.length < MIN_ZONES) return emptyHourRatings();
  const resolved = resolveRefDay(state, tz);
  if (!resolved.ok) return emptyHourRatings();

  let records: ReturnType<typeof evaluateGrid>;
  try {
    records = evaluateGrid(buildFind(state, tz), tz);
  } catch {
    return emptyHourRatings();
  }

  const out = emptyHourRatings();
  for (let h = 0; h < HOURS_IN_DAY; h++) {
    let rating: HourRating = null;
    const base = h * SLOTS_PER_HOUR;
    for (let q = 0; q < SLOTS_PER_HOUR; q++) {
      const record = records[base + q];
      if (record === undefined) break;
      if (!record.eligible) continue;
      if (record.preferredMinutes > 0) {
        rating = 'best';
        break;
      }
      rating = 'ok';
    }
    out[h] = rating;
  }
  return out;
}
