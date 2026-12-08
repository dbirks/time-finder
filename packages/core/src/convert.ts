/**
 * Convert one instant to local fields in several zones (display data only;
 * authoritative offsets always come from the TzProvider).
 */

import {
  type ConvertRequest,
  type ConvertResult,
  ConvertRequestSchema,
  isoToMs,
} from '@time-finder/contracts';
import type { TzProvider } from '@time-finder/timezones';
import { EngineError, guardTz, parseInput } from './errors';
import { canonicalZone, formatOffset } from './windows';
import { versions } from './version';

const pad2 = (n: number): string => String(n).padStart(2, '0');

export function convertTime(input: ConvertRequest, tz: TzProvider): ConvertResult {
  return guardTz(() => {
    const req = parseInput(ConvertRequestSchema, input, 'convertTime');
    const instantMs = isoToMs(req.instant);
    const supported = tz.supportedRange;
    if (instantMs < supported.startMs || instantMs >= supported.endMs) {
      throw new EngineError(
        'out_of_supported_range',
        'instant is outside the provider supported range',
      );
    }

    const results = req.timeZones.map((zone, i) => {
      const canonical = canonicalZone(tz, zone, ['timeZones', i]);
      const fields = tz.localFields(canonical, instantMs);
      return {
        timeZone: canonical,
        localDate: `${String(fields.year).padStart(4, '0')}-${pad2(fields.month)}-${pad2(fields.day)}`,
        localTime: `${pad2(fields.hour)}:${pad2(fields.minute)}`,
        offset: formatOffset(fields.offsetMinutes),
        isoWeekday: fields.isoWeekday,
      };
    });

    return { instant: req.instant, results, versions: versions(tz) };
  });
}
