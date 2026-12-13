/**
 * Map view models (handoff "The map", slice codes bullet).
 *
 * The base ring has 24 nominal 15° wedges, UTC−11 … UTC+12. An extra wedge
 * centred on an added zone's own offset is added only when that offset is not
 * already a base slice: half/quarter-hour zones (e.g. IST +5:30, Kathmandu
 * +5:45, Chatham +12:45) and +13/+14/−12 date-line zones (e.g. Auckland in
 * December +13, Tonga, Kiritimati +14, Baker Island −12).
 *
 * Emitting −12/+13/+14 in the base ring would overlap −12/+12, −11/+13 and
 * −10/+14 on the 360° map; emitting them on demand for added zones ensures a
 * date-line zone still has a slice to light up and its added marker matches.
 * Codes/names come from @time-finder/geo zone names via a representative zone
 * per offset; local times are pure arithmetic on the UTC instant (no host
 * Intl, no per-offset zone needed for the clock label).
 */

import type { TzProvider } from '@time-finder/timezones';
import { msToIso } from '@time-finder/contracts';
import { formatTime, offsetLabel, shortTime } from './format';
import { labelAt } from './labels';
import type { ModelInput, ZoneNamesService } from './types';

/** Matches the PolarMap component's MapSlice prop type. */
export interface MapSlice {
  offsetMinutes: number;
  /**
   * Zone abbreviation ('EST', 'IST'), or the full UTC offset ('UTC−9', 'UTC')
   * when the catalogue has no code for this slice (ADR-0007 tier 2, round 19 fix #2).
   */
  code: string;
  /** Place name ('Eastern', 'Gambier'); equals `code` on fallback slices. */
  name: string;
  /** Local time at the given instant for this offset, e.g. '4:00 PM'. */
  timeLabel: string;
  /**
   * Representative IANA id for this slot, i.e. what adding the slot adds.
   * Absent only for offsets with no catalog zone at all.
   */
  zone?: string | undefined;
}

/**
 * Pickable half-hour tolerance (handoff "The map"): a touch within ±12 minutes
 * (±3°) of a half-hour slot picks that slot, otherwise the nearest whole hour.
 */
export const HALF_SLOT_TOLERANCE_MINUTES = 12;

/** Matches the PolarMap component's MapAdded prop type. */
export interface MapAdded {
  id: string;
  offsetMinutes: number;
  /** 'EST 10a' — current code + short local hour. */
  badge: string;
}

/** 24 nominal whole-hour offsets −11 h … +12 h in minutes, ascending. */
const WHOLE_OFFSETS: readonly number[] = Object.freeze(
  Array.from({ length: 24 }, (_, i) => (i - 11) * 60),
);

/** True for a slot on an offset that is not a whole hour (e.g. IST +5:30). */
export function isHalfSlot(offsetMinutes: number): boolean {
  return ((Math.round(offsetMinutes) % 60) + 60) % 60 !== 0;
}

/**
 * The prototype's half-hour zones (design/handoff/prototype/src.html,
 * `EXTRA_ZONES`): only these six get half-hour slots on the map, at their
 * actual offset on the date (handoff work-list item 13: NST, IRST, AFT, IST,
 * MMT, ACST/ACDT). Every other non-hour zone — Marquesas −9:30, Lord Howe
 * +10:30, Darwin +9:30, Chatham +12:45 — keeps resolving to its nearest hour
 * slice in the hit test, exactly as the prototype's `slotAtLon` does. The
 * offsets themselves are still computed from the provider for the instant,
 * never hard-coded: Adelaide is ACDT in December and ACST in July, St
 * John's NST/NDT.
 */
const EXTRA_HALF_ZONES: readonly string[] = Object.freeze([
  'Asia/Tehran',
  'Asia/Kabul',
  'Asia/Kolkata',
  'Asia/Yangon',
  'Australia/Adelaide',
  'America/St_Johns',
]);

/**
 * Distinct non-whole-hour offsets the prototype's six zones sit on at
 * `instantMs`, ascending. An offset already on a whole hour would not get a
 * slot (the prototype's `if (o % 60 …)` guard), and two zones on the same
 * offset yield one slot.
 */
export function halfHourOffsets(instantMs: number, tz: TzProvider): readonly number[] {
  const found: number[] = [];
  for (const zone of EXTRA_HALF_ZONES) {
    const offset = tz.offsetMinutesAt(zone, instantMs);
    if (offset % 60 === 0) continue;
    if (!found.includes(offset)) found.push(offset);
  }
  return Object.freeze(found.sort((a, b) => a - b));
}

/**
 * Hit test (handoff "The map"): the slice under a longitude. `lon` is degrees
 * east (offsetMinutes / 4). Within ±12 minutes of a half-hour slot that slot
 * wins (the nearest when two are close); otherwise the nearest whole hour, the
 * −11…+12 ring wrapping at the date line.
 */
export function slotAtLon(lon: number, slots: readonly MapSlice[]): MapSlice | undefined {
  const minutes = lon * 4;
  let bestHalf: MapSlice | undefined;
  let bestHalfDistance = Infinity;
  for (const slot of slots) {
    if (!isHalfSlot(slot.offsetMinutes)) continue;
    const distance = Math.abs(minutes - slot.offsetMinutes);
    if (distance <= HALF_SLOT_TOLERANCE_MINUTES && distance < bestHalfDistance) {
      bestHalf = slot;
      bestHalfDistance = distance;
    }
  }
  if (bestHalf !== undefined) return bestHalf;

  let hours = Math.round(minutes / 60);
  if (hours < -11) hours += 24;
  if (hours > 12) hours -= 24;
  return slots.find((slot) => !isHalfSlot(slot.offsetMinutes) && slot.offsetMinutes === hours * 60);
}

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

/** Plain fixed-offset IANA zone for a whole-hour offset (note inverted Etc/GMT sign). */
function etcGmtZone(offsetMinutes: number): string {
  const hours = Math.round(offsetMinutes / 60);
  if (hours === 0) return 'Etc/GMT';
  return hours > 0 ? `Etc/GMT-${hours}` : `Etc/GMT+${-hours}`;
}

/**
 * Slice code for a fallback slice (round 19 fix #2): a bare '−9' reads like a
 * zone code on the map, so wherever the label would fall back to the short
 * offset (ADR-0007) the slice says 'UTC−9' / 'UTC+13', and plain 'UTC' at zero.
 */
function fallbackOffsetCode(offsetMinutes: number): string {
  return Math.round(offsetMinutes) === 0 ? 'UTC' : offsetLabel(offsetMinutes);
}

/** True when `zone` is one of the synthetic fixed-offset fallback zones. */
function isFallbackZone(zone: string | undefined): boolean {
  return zone === undefined || zone.startsWith('Etc/GMT');
}

/**
 * Map slots at `instantMs`: the 24 whole-hour slices, plus the six prototype
 * half-hour zones' slots at their offset on the instant (see
 * EXTRA_HALF_ZONES), plus any added zone's own offset when that is not
 * already a slot (+13/+14/−12, Nepal +5:45).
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

  const offsets = new Set<number>([...WHOLE_OFFSETS, ...halfHourOffsets(instantMs, tz)]);
  // A half-hour slot belongs to the prototype's extra zone that put it there
  // (the prototype's slots() carries that zone as the slot's iana).
  const halfZoneByOffset = new Map<number, string>();
  for (const zone of EXTRA_HALF_ZONES) {
    const offset = offsetOf(zone);
    if (offset % 60 !== 0 && !halfZoneByOffset.has(offset)) halfZoneByOffset.set(offset, zone);
  }
  const extraZoneByOffset = new Map<number, string>();
  for (const zone of addedZones) {
    const offset = offsetOf(zone);
    offsets.add(offset);
    if (!WHOLE_OFFSETS.includes(offset) && !extraZoneByOffset.has(offset)) {
      extraZoneByOffset.set(offset, zone);
    }
  }

  const utc = utcClockAt(instantMs);
  const slices: MapSlice[] = [];
  for (const offsetMinutes of [...offsets].sort((a, b) => a - b)) {
    const representative =
      extraZoneByOffset.get(offsetMinutes) ??
      halfZoneByOffset.get(offsetMinutes) ??
      names.representative(offsetMinutes, isDstActiveFor, offsetOf);
    let code: string;
    let name: string;
    let zone = representative;
    if (representative !== undefined && !isFallbackZone(representative)) {
      const label = names.label(representative, isDstActiveFor(representative));
      // ADR-0007 tier 2 (round 19 fix #2): zones with no tzdb or curated code
      // label as a bare short offset ('−9' for Pacific/Gambier). On the map that
      // reads as a broken code, so the code gets its 'UTC' prefix here while the
      // place name stays.
      code = label.codeSource === 'offset' ? fallbackOffsetCode(offsetMinutes) : label.code;
      name = label.short;
    } else {
      // Whole-hour slices without a catalog representative stay pickable via Etc/GMT±N.
      if (!isHalfSlot(offsetMinutes)) {
        zone = etcGmtZone(offsetMinutes);
      }
      code = fallbackOffsetCode(offsetMinutes);
      name = code;
    }
    slices.push({
      offsetMinutes,
      code,
      name,
      timeLabel: formatTime(localTimeAtOffset(utc, offsetMinutes)),
      zone,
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
      badge: `${label.code} ${shortTime(fields.hour, fields.minute)}`,
    };
  });
}
