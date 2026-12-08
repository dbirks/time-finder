import { Instant, ZonedDateTime, ZoneId } from '@js-joda/core';
import { canonicalize } from '../aliases.ts';
import { resolveInstants } from '../instants.ts';
import type { LocalFields, Transition, TzProvider } from '../types.ts';

/**
 * @js-joda/timezone registers itself for side effects and exposes no version
 * API, so the tzdb label has to be supplied by the entry point that imports a
 * specific bundle (see scripts/build-bundles.mjs and src/labels.ts).
 */
export function createJodaProvider(name: string, tzdbVersion: string): TzProvider {
  class Provider implements TzProvider {
    readonly name = name;
    readonly tzdbVersion = tzdbVersion;
    private readonly ids = ZoneId.getAvailableZoneIds();

    offsetMinutesAt(zone: string, epochMs: number): number {
      const rules = ZoneId.of(zone).rules();
      return rules.offsetOfInstant(Instant.ofEpochMilli(epochMs)).totalSeconds() / 60;
    }

    localFields(zone: string, epochMs: number): LocalFields {
      const z: ZonedDateTime = Instant.ofEpochMilli(epochMs).atZone(ZoneId.of(zone));
      return {
        year: z.year(),
        month: z.monthValue(),
        day: z.dayOfMonth(),
        hour: z.hour(),
        minute: z.minute(),
        second: z.second(),
        weekday: z.dayOfWeek().value(),
        offsetMinutes: z.offset().totalSeconds() / 60,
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
      const t = ZoneId.of(zone).rules().nextTransition(Instant.ofEpochMilli(epochMs));
      if (t === null) return null;
      return {
        at: t.instant().toEpochMilli(),
        offsetBefore: t.offsetBefore().totalSeconds() / 60,
        offsetAfter: t.offsetAfter().totalSeconds() / 60,
      };
    }

    isValidZone(zone: string): boolean {
      return this.ids.includes(zone);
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