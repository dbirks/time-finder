import { SCHEMA_VERSION, type Versions } from '@time-finder/contracts';
import type { TzProvider } from '@time-finder/timezones';

/** Engine release of the scheduling implementation. */
export const ENGINE_VERSION = '0.1.0';

/** Ranking criterion identifier (docs/SCHEDULER_SPEC.md "Ranking"). Any
 *  alternative ranking must be explicit, labeled and versioned. */
export const RANKING_VERSION = 'fit-1';

/** Version block attached to every result: engine, contracts schema,
 *  ranking criterion and the tzdb release of the provider in use. */
export function versions(tz: TzProvider): Versions {
  return {
    engine: ENGINE_VERSION,
    schema: SCHEMA_VERSION,
    ranking: RANKING_VERSION,
    tzdb: tz.tzdbVersion,
  };
}
