/**
 * Display formatting. All formatting derives from TzProvider local fields —
 * never host Intl.
 */

/** U+2212 MINUS SIGN, as used in 'UTC−5'. */
const MINUS = '\u2212';

/** '10:00 AM' — 12-hour clock, no leading zero on the hour. */
export function formatTime(fields: { hour: number; minute: number }): string {
  const h24 = ((fields.hour % 24) + 24) % 24;
  const period = h24 < 12 ? 'AM' : 'PM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(fields.minute).padStart(2, '0')} ${period}`;
}

/** '10a' / '12p' — the short hour used in map badges ('EST 10a'). */
export function shortHour(hour: number): string {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}${h < 12 ? 'a' : 'p'}`;
}

/**
 * 'UTC−5', 'UTC+5:30', 'UTC+5:45' — real minus sign (U+2212), unpadded hours,
 * minutes only when non-zero.
 */
export function offsetLabel(offsetMinutes: number): string {
  const total = Math.round(offsetMinutes);
  const sign = total < 0 ? MINUS : '+';
  const abs = Math.abs(total);
  const hours = Math.floor(abs / 60);
  const minutes = abs % 60;
  return `UTC${sign}${hours}${minutes > 0 ? `:${String(minutes).padStart(2, '0')}` : ''}`;
}
