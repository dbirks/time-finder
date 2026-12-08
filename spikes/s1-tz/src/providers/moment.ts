import { canonicalize } from '../aliases.ts';
import { resolveInstants } from '../instants.ts';
import type { LocalFields, Transition, TzProvider } from '../types.ts';

/** Binary search for the first entry of `untils` strictly greater than `ms`. */
function nextUntilIndex(z: any, ms: number): number {
  const untils: number[] = z.untils;
  let lo = 0;
  let hi = untils.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (untils[mid] > ms) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

/**
 * The caller supplies the moment-timezone instance so this one provider can
 * wrap the full data build or any range-limited build under
 * `moment-timezone/builds/`.
 */
export function createMomentProvider(
  mt: any,
  name: string,
  tzdbVersion: string,
): TzProvider {
  function zoneOf(zone: string): any {
    const z = mt.tz.zone(zone);
    if (!z) throw new Error(`moment-timezone: no data for zone ${zone}`);
    return z;
  }

  class Provider implements TzProvider {
    readonly name = name;
    readonly tzdbVersion = tzdbVersion;
    private readonly ids: string[] = mt.tz.names();

    offsetMinutesAt(zone: string, epochMs: number): number {
      // Zone#utcOffset returns the POSIX sign-flipped value (west = positive).
      // Negate it to get the UTC offset. Raw: pre-1883 LMT offsets are
      // fractional minutes, which the engine must reject rather than round.
      return -zoneOf(zone).utcOffset(epochMs);
    }

    localFields(zone: string, epochMs: number): LocalFields {
      const m = mt.utc(epochMs).tz(zone);
      return {
        year: m.year(),
        month: m.month() + 1,
        day: m.date(),
        hour: m.hour(),
        minute: m.minute(),
        second: m.second(),
        weekday: m.isoWeekday(),
        offsetMinutes: m.utcOffset(),
      };
    }

    instantsForLocal(
      zone: string,
      y: number,
      mo: number,
      d: number,
      h: number,
      mi: number,
    ): number[] {
      return resolveInstants(this, zone, y, mo, d, h, mi);
    }

    nextTransition(zone: string, epochMs: number): Transition | null {
      const z = zoneOf(zone);
      const i = nextUntilIndex(z, epochMs);
      if (i >= z.untils.length) return null;
      const at = z.untils[i];
      if (!Number.isFinite(at)) return null;
      return {
        at,
        offsetBefore: -z.utcOffset(at - 1),
        offsetAfter: -z.utcOffset(at),
      };
    }

    isValidZone(zone: string): boolean {
      return Boolean(mt.tz.zone(zone));
    }

    canonicalId(zone: string): string {
      return canonicalize(zone);
    }

    zoneIds(): string[] {
      return this.ids;
    }
  }
  return new Provider();
}