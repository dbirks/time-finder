/**
 * App-wide singletons: the pinned TzProvider, the zone-names service and the
 * city catalog. Created once; everything else imports them.
 *
 * The tier-1 city catalog ships with the initial bundle (the landing search box
 * needs it); the tier-2 catalog (`data/cities-more.json`, ~5.4k mid-size cities)
 * is a separate lazy chunk merged into the same `Catalog` object as soon as the
 * browser is idle or the user starts typing — see `ensureTier2Cities`.
 */

import { createProvider } from '@time-finder/timezones';
import {
  createCatalog,
  createZoneNames,
  type City,
  type Country,
  type ZoneNames,
} from '@time-finder/geo';
import zoneNamesData from '@time-finder/geo/data/zone-names.json';
import countriesData from '@time-finder/geo/data/countries.json';
import citiesData from '@time-finder/geo/data/cities.json';

/** Pinned tzdb provider (js-joda over @js-joda/timezone 2026f). */
export const provider = createProvider();

/** Zone codes / long names / countries (generated, pinned data). */
export const zoneNames = createZoneNames(
  zoneNamesData as unknown as ZoneNames,
  countriesData as Country[],
);

/** Offline city/zone search catalog (tier 1 eager, tier 2 merged lazily). */
export const catalog = createCatalog(citiesData as City[], provider.zoneIds());

/** In-flight/finished tier-2 merge; null again after a failure so it can retry. */
let tier2: Promise<number> | null = null;

/**
 * Load `data/cities-more.json` once and merge it into `catalog`. Idempotent:
 * concurrent and later calls share the same request and all resolve with the
 * number of cities the first merge indexed (0 if it failed).
 */
export function ensureTier2Cities(): Promise<number> {
  tier2 ??= import('@time-finder/geo/data/cities-more.json')
    .then((mod) => catalog.addCities(mod.default as City[]))
    .catch((err: unknown) => {
      tier2 = null;
      console.warn('time-finder: tier-2 city catalog failed to load', err);
      return 0;
    });
  return tier2;
}

type IdleWindow = Window & {
  requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number;
};

let armed = false;

/**
 * Arm the lazy tier-2 load: at browser idle (bounded so it still happens on a
 * busy main thread), or immediately on the first keystroke/pointer press, which
 * is almost always someone about to search. Idempotent; exported so tests can
 * drive the interaction path with `requestIdleCallback` suppressed.
 */
export function armTier2Cities(): void {
  if (armed || typeof document === 'undefined') return; // node tests / worker contexts
  armed = true;
  const start = () => {
    void ensureTier2Cities();
  };
  const w = globalThis as unknown as IdleWindow;
  if (typeof w.requestIdleCallback === 'function') w.requestIdleCallback(start, { timeout: 4000 });
  else setTimeout(start, 1500);
  for (const ev of ['keydown', 'pointerdown'] as const) {
    document.addEventListener(ev, start, { once: true, capture: true });
  }
}

// Skip in unit tests (`import.meta.env.MODE === 'test'`); production build only.
if (typeof document !== 'undefined' && import.meta.env?.MODE !== 'test') armTier2Cities();
