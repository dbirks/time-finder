/**
 * Candidate ranking — the single source of ordering (docs/SCHEDULER_SPEC.md
 * "Ranking", versioned as RANKING_VERSION 'fit-1').
 *
 * Default: descending sum of preferred minutes, then ascending maximum
 * stretch minutes per profile, then ascending total stretch minutes, then
 * earliest UTC start. With the rest opt-in: rest-free windows first, then
 * fewer total rest minutes, then the ordinary comparator.
 */

import { type Candidate, isoToMs } from '@time-finder/contracts';

/** The fields of a candidate that the ranking comparator reads. */
export interface RankKey {
  preferredMinutes: number;
  maxStretchMinutes: number;
  stretchMinutes: number;
  restMinutes: number;
  startMs: number;
}

export function compareRankKeys(a: RankKey, b: RankKey, includeRest: boolean): number {
  if (includeRest) {
    // Rest opt-in: rest-free windows first, then fewer total rest minutes.
    const aFree = a.restMinutes === 0 ? 0 : 1;
    const bFree = b.restMinutes === 0 ? 0 : 1;
    if (aFree !== bFree) return aFree - bFree;
    if (a.restMinutes !== b.restMinutes) return a.restMinutes - b.restMinutes;
  }
  if (a.preferredMinutes !== b.preferredMinutes) return b.preferredMinutes - a.preferredMinutes;
  if (a.maxStretchMinutes !== b.maxStretchMinutes) return a.maxStretchMinutes - b.maxStretchMinutes;
  if (a.stretchMinutes !== b.stretchMinutes) return a.stretchMinutes - b.stretchMinutes;
  return a.startMs - b.startMs;
}

/** Order two fully built candidates per the spec ranking. `includeRest`
 *  enables the rest opt-in comparison mode. */
export function compareCandidates(a: Candidate, b: Candidate, includeRest: boolean): number {
  return compareRankKeys(toRankKey(a), toRankKey(b), includeRest);
}

function toRankKey(c: Candidate): RankKey {
  return {
    preferredMinutes: c.metrics.preferredMinutes,
    maxStretchMinutes: c.metrics.maxStretchMinutes,
    stretchMinutes: c.metrics.stretchMinutes,
    restMinutes: c.metrics.restMinutes,
    startMs: isoToMs(c.start),
  };
}
