/**
 * Candidate explanation: per-profile impacts (input order, for display),
 * best-fit / most-disrupted sets and stable explanation codes. Shared by
 * findMeetingTimes and evaluateMeetingTime.
 */

import {
  type Candidate,
  type ExplanationCode,
  msToIso,
  type ProfileImpact,
} from '@time-finder/contracts';
import { type LocalFields, type TzProvider } from '@time-finder/timezones';
import { cachedLocalFields, cachedTransitionsBetween } from './availability';
import {
  formatCivilDate,
  formatOffset,
  type NormalizedProfile,
  preferredDistanceMinutes,
} from './windows';

/** Per-profile minute accounting for one candidate (one evaluation unit of
 *  the work limit: candidates x profiles). */
export interface ProfileMinuteRecord {
  profileId: string;
  preferredMinutes: number;
  stretchMinutes: number;
  restMinutes: number;
  blockedMinutes: number;
}

const pad2 = (n: number): string => String(n).padStart(2, '0');

/** `YYYY-MM-DDTHH:mm` from provider local fields. */
export function formatLocalDateTime(f: LocalFields): string {
  return `${String(f.year).padStart(4, '0')}-${pad2(f.month)}-${pad2(f.day)}T${pad2(f.hour)}:${pad2(
    f.minute,
  )}`;
}

/** `YYYY-MM-DD` from provider local fields. */
function formatLocalDate(f: LocalFields): string {
  return formatCivilDate({ year: f.year, month: f.month, day: f.day });
}

/** Lexicographic compare of the per-profile fit tuple (blocked, rest,
 *  stretch): ascending = best fit, descending = most disrupted. */
function compareFitTuple(
  a: ProfileMinuteRecord,
  b: ProfileMinuteRecord,
  ascending: boolean,
): number {
  const ta: [number, number, number] = [a.blockedMinutes, a.restMinutes, a.stretchMinutes];
  const tb: [number, number, number] = [b.blockedMinutes, b.restMinutes, b.stretchMinutes];
  for (let i = 0; i < 3; i++) {
    if (ta[i] !== tb[i]) {
      const diff = ta[i]! - tb[i]!;
      return ascending ? diff : -diff;
    }
  }
  return 0;
}

/** Ids of the profiles at the tuple extreme, ties included; sorted so the
 *  output is deterministic regardless of input profile order (parity via
 *  canonicalJson). */
function idsAtExtreme(perProfile: readonly ProfileMinuteRecord[], ascending: boolean): string[] {
  let extreme = perProfile[0]!;
  for (const record of perProfile) {
    if (compareFitTuple(record, extreme, ascending) < 0) extreme = record;
  }
  return perProfile
    .filter((record) => compareFitTuple(record, extreme, ascending) === 0)
    .map((record) => record.profileId)
    .sort();
}

export interface BuildCandidateInput {
  startMs: number;
  endMs: number;
  eligible: boolean;
  durationMinutes: number;
  /** Input order (display order for impacts). */
  profiles: readonly NormalizedProfile[];
  /** Same order as `profiles`. */
  perProfile: readonly ProfileMinuteRecord[];
}

function crossesDstTransition(
  tz: TzProvider,
  profiles: readonly NormalizedProfile[],
  startMs: number,
  endMs: number,
): boolean {
  const seen = new Set<string>();
  for (const normalized of profiles) {
    if (seen.has(normalized.zone)) continue;
    seen.add(normalized.zone);
    if (cachedTransitionsBetween(tz, normalized.zone, startMs, endMs).length > 0) return true;
  }
  return false;
}

/** Build the full Candidate (impacts, best/most-disrupted, explanation
 *  codes) from one evaluation. Never mutates its inputs. */
export function buildCandidate(tz: TzProvider, input: BuildCandidateInput): Candidate {
  const { startMs, endMs, eligible, durationMinutes, profiles, perProfile } = input;

  const endFieldsList: LocalFields[] = new Array(profiles.length);
  const impacts: ProfileImpact[] = profiles.map((normalized, i) => {
    const startFields = cachedLocalFields(tz, normalized.zone, startMs);
    const endFields = cachedLocalFields(tz, normalized.zone, endMs);
    endFieldsList[i] = endFields;
    const record = perProfile[i]!;
    const distance = preferredDistanceMinutes(
      normalized,
      startFields.year,
      startFields.month,
      startFields.day,
      startFields.isoWeekday,
      startFields.hour * 60 + startFields.minute,
    );
    return {
      profileId: normalized.id,
      timeZone: normalized.zone,
      localStart: formatLocalDateTime(startFields),
      localEnd: formatLocalDateTime(endFields),
      startOffset: formatOffset(startFields.offsetMinutes),
      endOffset: formatOffset(endFields.offsetMinutes),
      preferredMinutes: record.preferredMinutes,
      stretchMinutes: record.stretchMinutes,
      restMinutes: record.restMinutes,
      blockedMinutes: record.blockedMinutes,
      minutesBeforePreferred: distance.minutesBeforePreferred,
      minutesAfterPreferred: distance.minutesAfterPreferred,
    };
  });

  const sum = (pick: (r: ProfileMinuteRecord) => number): number =>
    perProfile.reduce((total, record) => total + pick(record), 0);
  const maxStretch = perProfile.reduce((max, r) => Math.max(max, r.stretchMinutes), 0);

  const bestFitIds = idsAtExtreme(perProfile, true);
  const mostDisruptedIds = idsAtExtreme(perProfile, false);

  const allPreferred = perProfile.every((r) => r.preferredMinutes === durationMinutes);
  // Exclusive end: the last included instant is endMs - 1 ms, so an end
  // exactly at local 00:00 does not count as crossing midnight. endMs - 1
  // lies on the end's local date unless endMs is exactly local midnight,
  // which only the explicit probe below has to resolve.
  const crossesMidnight = profiles.some((normalized, i) => {
    const startStr = impacts[i]!.localStart.slice(0, 10);
    const endFields = endFieldsList[i]!;
    if (endFields.hour !== 0 || endFields.minute !== 0 || endFields.second !== 0) {
      return formatLocalDate(endFields) !== startStr;
    }
    const lastMinute = cachedLocalFields(tz, normalized.zone, endMs - 1);
    return formatLocalDate(lastMinute) !== startStr;
  });
  const crossesDst = crossesDstTransition(tz, profiles, startMs, endMs);

  // Codes in EXPLANATION_CODES order for deterministic output.
  const explanationCodes: ExplanationCode[] = [];
  if (allPreferred) explanationCodes.push('all_preferred');
  if (sum((r) => r.stretchMinutes) > 0) explanationCodes.push('some_stretch');
  if (sum((r) => r.restMinutes) > 0) explanationCodes.push('includes_rest');
  if (sum((r) => r.blockedMinutes) > 0) explanationCodes.push('blocked');
  if (crossesMidnight) explanationCodes.push('crosses_local_midnight');
  if (crossesDst) explanationCodes.push('crosses_dst_transition');
  if (bestFitIds.length > 1) explanationCodes.push('tie_best_fit');
  if (mostDisruptedIds.length > 1) explanationCodes.push('tie_most_disrupted');

  return {
    start: msToIso(startMs),
    end: msToIso(endMs),
    eligible,
    metrics: {
      preferredMinutes: sum((r) => r.preferredMinutes),
      stretchMinutes: sum((r) => r.stretchMinutes),
      restMinutes: sum((r) => r.restMinutes),
      blockedMinutes: sum((r) => r.blockedMinutes),
      maxStretchMinutes: maxStretch,
    },
    impacts,
    bestFitIds,
    mostDisruptedIds,
    explanationCodes,
  };
}
