/**
 * TzProvider contract (docs/ARCHITECTURE.md "packages/timezones").
 * The pure engine depends only on this interface; the concrete implementation
 * over the pinned tz data lives in ./provider.ts.
 */
export interface LocalFields {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  isoWeekday: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  offsetMinutes: number;
}

export interface Transition {
  at: number;
  offsetBefore: number;
  offsetAfter: number;
}

export interface TzProvider {
  /** IANA release of the loaded data, e.g. "2026f". */
  readonly tzdbVersion: string;
  /** Instants outside [startMs, endMs) throw TzRangeError. */
  readonly supportedRange: { readonly startMs: number; readonly endMs: number };
  isValidZone(zone: string): boolean;
  /** Canonical IANA id (aliases resolved). Throws TzZoneError if unknown. */
  canonicalId(zone: string): string;
  /** Canonical ids, sorted. */
  zoneIds(): readonly string[];
  offsetMinutesAt(zone: string, ms: number): number;
  localFields(zone: string, ms: number): LocalFields;
  /** [] = gap, one instant = normal, two ascending instants = fold. */
  instantsForLocal(zone: string, y: number, mo: number, d: number, h: number, mi: number): number[];
  /** First valid instant of that civil date. Throws TzSkippedDateError if the date does not exist. */
  startOfLocalDay(zone: string, y: number, mo: number, d: number): number;
  nextTransition(zone: string, ms: number): Transition | null;
  transitionsBetween(zone: string, startMs: number, endMs: number): Transition[];
}

export type TzErrorCode = 'tz_unknown_zone' | 'tz_out_of_range' | 'tz_skipped_date';

export class TzError extends Error {
  constructor(
    readonly code: TzErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'TzError';
  }
}
export class TzZoneError extends TzError {
  constructor(zone: string) {
    super('tz_unknown_zone', `Unknown time zone: ${zone}`);
    this.name = 'TzZoneError';
  }
}
export class TzRangeError extends TzError {
  constructor(ms: number) {
    super('tz_out_of_range', `Instant ${ms} is outside the supported range`);
    this.name = 'TzRangeError';
  }
}
export class TzSkippedDateError extends TzError {
  constructor(zone: string, date: string) {
    super('tz_skipped_date', `Date ${date} does not exist in ${zone}`);
    this.name = 'TzSkippedDateError';
  }
}
