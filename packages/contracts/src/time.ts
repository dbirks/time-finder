import { z } from 'zod';

/**
 * Time primitives.
 *
 * Rules from docs/SCHEDULER_SPEC.md "Time model":
 * - External instants are ISO-8601 strings ending in `Z` (UTC only).
 * - Never use `Date.parse` on unzoned strings; explicit `Date.UTC` is fine.
 * - Intervals are half-open `[start, end)`; minutes are integers.
 */

const ISO_INSTANT_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?Z$/;

function pad(n: number, width: number): string {
  return String(Math.abs(n)).padStart(width, '0');
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInMonth(year: number, month: number): number {
  const table = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (month === 2 && isLeapYear(year)) return 29;
  return table[month - 1] as number;
}

interface ParsedInstant {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  millis: number;
}

/** Parse ISO instant fields manually. Returns null when not a real UTC date. */
function parseInstant(value: string): ParsedInstant | null {
  const m = ISO_INSTANT_RE.exec(value);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const hour = Number(m[4]);
  const minute = Number(m[5]);
  const second = m[6] ? Number(m[6]) : 0;
  const millis = m[7] ? Number(m[7].padEnd(3, '0')) : 0;
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > daysInMonth(year, month)) return null;
  if (hour > 23 || minute > 59 || second > 59) return null;
  return { year, month, day, hour, minute, second, millis };
}

/** ISO instant string, e.g. `2026-12-07T15:00:00Z` or `2026-12-07T15:00Z`. */
export const IsoInstantSchema = z
  .string()
  .regex(ISO_INSTANT_RE, 'must be an ISO-8601 UTC instant like 2026-12-07T15:00:00Z')
  .refine((s) => parseInstant(s) !== null, 'must be a real UTC calendar date and time');

export type IsoInstant = z.infer<typeof IsoInstantSchema>;

/** ISO instant string -> epoch milliseconds. Throws on invalid input. */
export function isoToMs(value: string): number {
  const p = parseInstant(value);
  if (!p) {
    throw new Error(`invalid ISO instant: ${value}`);
  }
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second, p.millis);
}

/**
 * Epoch milliseconds -> `YYYY-MM-DDTHH:mm:ssZ`. Seconds are always present;
 * a fractional part (`.SSS`) is appended only when milliseconds are non-zero.
 */
export function msToIso(ms: number): string {
  if (!Number.isSafeInteger(ms)) {
    throw new Error(`epoch ms must be a safe integer: ${String(ms)}`);
  }
  const d = new Date(ms);
  const year = d.getUTCFullYear();
  const date = `${pad(year, 4)}-${pad(d.getUTCMonth() + 1, 2)}-${pad(d.getUTCDate(), 2)}T${pad(
    d.getUTCHours(),
    2,
  )}:${pad(d.getUTCMinutes(), 2)}:${pad(d.getUTCSeconds(), 2)}`;
  const millis = ((ms % 1000) + 1000) % 1000;
  return millis === 0 ? `${date}Z` : `${date}.${pad(millis, 3)}Z`;
}

const LOCAL_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function isRealLocalDate(value: string): boolean {
  const m = LOCAL_DATE_RE.exec(value);
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
}

/** Civil date `YYYY-MM-DD` in some zone (not a global instant). */
export const LocalDateSchema = z
  .string()
  .regex(LOCAL_DATE_RE, 'must be a calendar date YYYY-MM-DD')
  .refine(isRealLocalDate, 'must be a real calendar date');

export type LocalDate = z.infer<typeof LocalDateSchema>;

/**
 * IANA zone id shape check only (1..64 chars). Existence/canonicalisation is
 * the TzProvider's job (docs/ARCHITECTURE.md "Time representation").
 */
export const TimeZoneIdSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9_+\-/]+$/, 'must look like an IANA zone id');

export type TimeZoneId = z.infer<typeof TimeZoneIdSchema>;
