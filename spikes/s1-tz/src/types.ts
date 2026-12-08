/**
 * S1 spike: common provider interface. Every candidate implements exactly this
 * so fixtures run identically against all of them.
 */
export interface LocalFields {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  /** ISO weekday, 1 = Monday ... 7 = Sunday */
  weekday: number;
  offsetMinutes: number;
}

export interface Transition {
  at: number;
  offsetBefore: number;
  offsetAfter: number;
}

export interface TzProvider {
  name: string;
  tzdbVersion: string;
  offsetMinutesAt(zone: string, epochMs: number): number;
  localFields(zone: string, epochMs: number): LocalFields;
  /** [] gap, [a] normal, [a,b] fold (ascending) */
  instantsForLocal(
    zone: string,
    y: number,
    mo: number,
    d: number,
    h: number,
    mi: number,
  ): number[];
  nextTransition(zone: string, epochMs: number): Transition | null;
  isValidZone(zone: string): boolean;
  canonicalId(zone: string): string;
  zoneIds(): string[];
}