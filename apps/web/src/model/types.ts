/**
 * Input shapes shared by the model functions. The model never imports the
 * store or React: everything arrives explicitly (state subset + provider +
 * zone names + instants) so every view model is a pure, testable function.
 */

import type { ZoneNamesApi } from '@time-finder/geo';

/** A zone chip as persisted in the app store. */
export interface ZoneEntry {
  id: string;
  timeZone: string;
  via: 'device' | 'search' | 'map';
  /** `| undefined` keeps zod-inferred shapes assignable under exactOptionalPropertyTypes. */
  label?: string | undefined;
}

/** The subset of app state the model consumes. */
export interface ModelInput {
  zones: readonly ZoneEntry[];
  /** Reference civil day, YYYY-MM-DD. */
  date: string;
  durationMinutes: number;
  /** IANA id of the zone the reference day and "reference" times belong to
   *  (ADR-0019: the viewer's device zone). Falls back to zones[0] when absent,
   *  so MCP and the engine are unchanged. */
  referenceZone?: string | undefined;
}

/** Zone naming service (the @time-finder/geo createZoneNames result type). */
export type ZoneNamesService = ZoneNamesApi;

/** One 15-minute slot of the reference day. */
export const SLOT_MS = 15 * 60 * 1000;
