/**
 * Evaluate one specific meeting time (docs/SCHEDULER_SPEC.md "Contracts":
 * "A specific time evaluation returns ineligible impacts without silently
 * changing the time.").
 */

import {
  type EvaluateRequest,
  EvaluateRequestSchema,
  type EvaluateRequestInput,
  type EvaluateResult,
  isoToMs,
} from '@time-finder/contracts';
import type { TzProvider } from '@time-finder/timezones';
import { type ProfileAvailability, availabilityFromNormalized } from './availability';
import { buildCandidate, type ProfileMinuteRecord } from './explain';
import { EngineError, guardTz, parseInput } from './errors';
import { overlapMinutes } from './availability';
import { versions } from './version';
import { normalizeProfiles } from './windows';

export function evaluateMeetingTime(input: EvaluateRequestInput, tz: TzProvider): EvaluateResult {
  return guardTz(() => {
    const req: EvaluateRequest = parseInput(EvaluateRequestSchema, input, 'evaluateMeetingTime');
    const startMs = isoToMs(req.start);
    const supported = tz.supportedRange;
    const endMs = startMs + req.durationMinutes * 60_000;
    if (startMs < supported.startMs || endMs > supported.endMs) {
      throw new EngineError(
        'out_of_supported_range',
        'evaluation instant is outside the provider supported range',
      );
    }

    const profiles = normalizeProfiles(req.profiles, tz);
    const availability: ProfileAvailability[] = profiles.map((normalized) =>
      availabilityFromNormalized(normalized, startMs, endMs, tz),
    );

    const perProfile: ProfileMinuteRecord[] = profiles.map((normalized, i) => {
      const a = availability[i]!;
      const preferred = overlapMinutes(startMs, endMs, a.preferred);
      const stretch = overlapMinutes(startMs, endMs, a.stretch);
      const blocked = overlapMinutes(startMs, endMs, a.blocked);
      const rest = req.durationMinutes - preferred - stretch - blocked;
      return {
        profileId: normalized.id,
        preferredMinutes: preferred,
        stretchMinutes: stretch,
        restMinutes: rest,
        blockedMinutes: blocked,
      };
    });

    const anyBlocked = perProfile.some((r) => r.blockedMinutes > 0);
    const anyRest = perProfile.some((r) => r.restMinutes > 0);
    const eligible = !anyBlocked && !(anyRest && !req.includeRest);

    const candidate = buildCandidate(tz, {
      startMs,
      endMs,
      eligible,
      durationMinutes: req.durationMinutes,
      profiles,
      perProfile,
    });

    return { candidate, versions: versions(tz), warnings: [] };
  });
}
