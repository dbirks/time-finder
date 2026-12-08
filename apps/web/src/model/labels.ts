/** Zone code/name resolution against the zone-names service. */

import type { TzProvider } from '@time-finder/timezones';
import type { ZoneLabel } from '@time-finder/geo';
import type { ZoneNamesService } from './types';

/**
 * Whether DST is active for `zone` at `ms`: the current offset differs from
 * the zone's standard offset (per zone-names data). The provider stays the
 * authoritative offset source; the service only supplies names.
 */
export function isDstAt(
  names: ZoneNamesService,
  tz: TzProvider,
  zone: string,
  ms: number,
): boolean {
  const info = names.info(zone);
  if (info === undefined) return false;
  return tz.offsetMinutesAt(zone, ms) !== info.std.offset;
}

/** Code + long name in effect at `ms` (label falls back to the zone city part). */
export function labelAt(
  names: ZoneNamesService,
  tz: TzProvider,
  zone: string,
  ms: number,
): ZoneLabel {
  return names.label(zone, isDstAt(names, tz, zone, ms));
}
