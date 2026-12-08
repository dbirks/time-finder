/**
 * App-wide singletons: the pinned TzProvider, the zone-names service and the
 * city catalog. Created once; everything else imports them.
 *
 * The geo data JSONs are imported by relative path because @time-finder/geo's
 * package exports map does not (yet) list them.
 */

import { createProvider } from '@time-finder/timezones';
import { createCatalog, createZoneNames, type City, type Country } from '@time-finder/geo';
import type { ZoneNames } from '@time-finder/geo';
import zoneNamesData from '../../../packages/geo/data/zone-names.json';
import countriesData from '../../../packages/geo/data/countries.json';
import citiesData from '../../../packages/geo/data/cities.json';

/** Pinned tzdb provider (js-joda over @js-joda/timezone 2026f). */
export const provider = createProvider();

/** Zone codes / long names / countries (generated, pinned data). */
export const zoneNames = createZoneNames(
  zoneNamesData as unknown as ZoneNames,
  countriesData as Country[],
);

/** Offline city/zone search catalog. */
export const catalog = createCatalog(citiesData as City[], provider.zoneIds());
