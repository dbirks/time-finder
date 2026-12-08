import { canonicalize } from '../aliases.ts';
import { resolveInstants } from '../instants.ts';
import type { LocalFields, Transition, TzProvider } from '../types.ts';

/**
 * Reference only, NOT a candidate: host Intl. Shown to quantify how far the
 * host tzdb can drift from a pinned bundle. Uses timeZoneName: 'longOffset'
 * (which Intl clamps to :30 granularity historically and cannot express
 * seconds) and formatToParts for the fields.
 */
export function createHostIntlProvider(): TzProvider {
  const dtfCache = new Map<string, Intl.DateTimeFormat>();
  const offsetCache = new Map<string, Intl.DateTimeFormat>();

  function dtf(zone: string): Intl.DateTimeFormat {
    let f = dtfCache.get(zone);
    if (!f) {
      f = new Intl.DateTimeFormat('en-CA', {
        timeZone: zone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        weekday: 'short',
        hour12: false,
      });
      dtfCache.set(zone, f);
    }
    return f;
  }

  function offsetDtf(zone: string): Intl.DateTimeFormat {
    let f = offsetCache.get(zone);
    if (!f) {
      f = new Intl.DateTimeFormat('en-CA', {
        timeZone: zone,
        timeZoneName: 'longOffset',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      });
      offsetCache.set(zone, f);
    }
    return f;
  }

  function parts(zone: string, epochMs: number): Record<string, string> {
    const out: Record<string, string> = {};
    for (const p of dtf(zone).formatToParts(new Date(epochMs))) {
      if (p.type !== 'literal') out[p.type] = p.value;
    }
    return out;
  }

  const WEEKDAY: Record<string, number> = {
    Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7,
  };

  class Provider implements TzProvider {
    readonly name = 'host-intl';
    readonly tzdbVersion = hostTzdbVersion();

    offsetMinutesAt(zone: string, epochMs: number): number {
      for (const p of offsetDtf(zone).formatToParts(new Date(epochMs))) {
        if (p.type === 'timeZoneName') return parseOffset(p.value);
      }
      throw new Error(`host Intl produced no offset for ${zone}`);
    }

    localFields(zone: string, epochMs: number): LocalFields {
      const p = parts(zone, epochMs);
      const hour = Number(p.hour) % 24; // en-CA can render 24 for midnight
      return {
        year: Number(p.year),
        month: Number(p.month),
        day: Number(p.day),
        hour,
        minute: Number(p.minute),
        second: Number(p.second),
        weekday: p.weekday === undefined ? NaN : (WEEKDAY[p.weekday] ?? NaN),
        offsetMinutes: this.offsetMinutesAt(zone, epochMs),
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
      // Host Intl exposes no transition API. Scan hourly for the first hour
      // whose offset differs, then bisect that hour to 1-second granularity.
      const before = this.offsetMinutesAt(zone, epochMs);
      const HOUR = 3_600_000;
      let lo = epochMs;
      let hi = epochMs + HOUR;
      let found = false;
      for (let i = 0; i < 400 * 24; i += 1) {
        if (this.offsetMinutesAt(zone, hi) !== before) {
          found = true;
          break;
        }
        lo = hi;
        hi += HOUR;
      }
      if (!found) return null;
      while (hi - lo > 1000) {
        const mid = Math.floor((lo + hi) / 2);
        if (this.offsetMinutesAt(zone, mid) === before) lo = mid;
        else hi = mid;
      }
      return {
        at: hi,
        offsetBefore: this.offsetMinutesAt(zone, hi - 1000),
        offsetAfter: this.offsetMinutesAt(zone, hi),
      };
    }

    isValidZone(zone: string): boolean {
      try {
        new Intl.DateTimeFormat('en-CA', { timeZone: zone });
        return true;
      } catch {
        return false;
      }
    }

    canonicalId(zone: string): string {
      return canonicalize(zone);
    }

    zoneIds(): string[] {
      return Intl.supportedValuesOf('timeZone');
    }
  }
  return new Provider();
}

function parseOffset(value: string): number {
  const m = /^(?:GMT|UTC)?([+-])(\d{1,2})(?::(\d{2}))?/.exec(value);
  if (!m) return 0;
  const sign = m[1] === '-' ? -1 : 1;
  return sign * (Number(m[2]) * 60 + Number(m[3] ?? '0'));
}

function hostTzdbVersion(): string {
  try {
    // Node exposes the ICU/tzdata version it was built with.
    const proc = (globalThis as any).process;
    const icu = proc?.versions?.icu;
    return typeof icu === 'string' ? `node-icu:${icu.split(' ')[0]}` : 'unknown';
  } catch {
    return 'unknown';
  }
}