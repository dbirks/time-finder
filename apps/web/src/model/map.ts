/**
 * Map view models (handoff "The map", slice codes bullet).
 *
 * Slices cover every whole UTC offset the pinned tzdb actually uses, −12 h …
 * +14 h (Baker Island … Kiritimati), plus any half/quarter-hour offset currently
 * in use by added zones (e.g. IST +5:30, Kathmandu +5:45, Chatham +12:45).
 * Codes/names come from @time-finder/geo zone names via a representative
 * zone per offset; local times are pure arithmetic on the UTC instant (no
 * host Intl, no per-offset zone needed for the clock label).
 *
 * The range matters: with only −11…+12, a zone added at +13/+14 (Tonga, Samoa in
 * summer, Kiritimati all year round) had no slice to light up, and the added
 * marker next to it silently matched nothing.
 */

import type { TzProvider } from '@time-finder/timezones';
import { msToIso } from '@time-finder/contracts';
import { formatTime, offsetLabel, shortHour } from './format';
import { labelAt } from './labels';
import type { ModelInput, ZoneNamesService } from './types';

/** Matches the PolarMap component's MapSlice prop type. */
export interface MapSlice {
  offsetMinutes: number;
  code: string;
  name: string;
  /** Local time at the given instant for this offset, e.g. '4:00 PM'. */
  timeLabel: string;
}

/** Matches the PolarMap component's MapAdded prop type. */
export interface MapAdded {
  id: string;
  offsetMinutes: number;
  /** 'EST 10a' — current code + short local hour. */
  badge: string;
}

/** Whole offsets −12 h … +14 h in minutes, ascending (the tzdb span). */
const WHOLE_OFFSETS: readonly number[] = Object.freeze(
  Array.from({ length: 27 }, (_, i) => (i - 12) * 60),
);

/** Number of whole-hour slices drawn by default. */
export const WHOLE_SLICE_COUNT = WHOLE_OFFSETS.length;

/** {hour, minute} of the UTC instant, from epoch ms arithmetic only. */
function utcClockAt(ms: number): { hour: number; minute: number } {
  const iso = msToIso(ms); // 'YYYY-MM-DDTHH:mm:ss[.SSS]Z'
  const hour = Number(iso.slice(11, 13));
  const minute = Number(iso.slice(14, 16));
  return { hour, minute };
}

/** Local clock at `offsetMinutes` for the given UTC instant. */
function localTimeAtOffset(
  utc: { hour: number; minute: number },
  offsetMinutes: number,
): { hour: number; minute: number } {
  const total = (((utc.hour * 60 + utc.minute + offsetMinutes) % 1440) + 1440) % 1440;
  return { hour: Math.floor(total / 60), minute: total % 60 };
}

/**
 * Map slices at `instantMs`. `addedZones` are the IANA ids of the zones already
 * added; their non-whole offsets get their own slices.
 */
export function mapSlices(
  instantMs: number,
  tz: TzProvider,
  names: ZoneNamesService,
  addedZones: readonly string[] = [],
): MapSlice[] {
  const offsetOf = (zone: string): number => tz.offsetMinutesAt(zone, instantMs);
  const isDstActiveFor = (zone: string): boolean => {
    const info = names.info(zone);
    return info !== undefined && offsetOf(zone) !== info.std.offset;
  };

  const offsets = new Set<number>(WHOLE_OFFSETS);
  for (const zone of addedZones) {
    const offset = offsetOf(zone);
    if (offset % 60 !== 0) offsets.add(offset);
  }

  const utc = utcClockAt(instantMs);
  const slices: MapSlice[] = [];
  for (const offsetMinutes of [...offsets].sort((a, b) => a - b)) {
    const representative = names.representative(offsetMinutes, isDstActiveFor, offsetOf);
    let code: string;
    let name: string;
    if (representative !== undefined) {
      const label = names.label(representative, isDstActiveFor(representative));
      code = label.code;
      name = label.name;
    } else {
      // Offset with no catalog zone (e.g. UTC+13 in winter): neutral label.
      code = offsetLabel(offsetMinutes);
      name = code;
    }
    slices.push({
      offsetMinutes,
      code,
      name,
      timeLabel: formatTime(localTimeAtOffset(utc, offsetMinutes)),
    });
  }
  return slices;
}

/** Added-zone markers for the map: rim id, current offset, 'EST 10a' badge. */
export function mapAdded(
  state: ModelInput,
  instantMs: number,
  tz: TzProvider,
  names: ZoneNamesService,
): MapAdded[] {
  return state.zones.map((zone) => {
    const label = labelAt(names, tz, zone.timeZone, instantMs);
    const fields = tz.localFields(zone.timeZone, instantMs);
    return {
      id: zone.id,
      offsetMinutes: tz.offsetMinutesAt(zone.timeZone, instantMs),
      badge: `${label.code} ${shortHour(fields.hour)}`,
    };
  });
}
