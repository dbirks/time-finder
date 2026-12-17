/**
 * Display formatting. All formatting derives from TzProvider local fields —
 * never host Intl.
 */

/** U+2212 MINUS SIGN, as used in 'UTC−5'. */
const MINUS = '\u2212';

/** '10:00 am' — 12-hour clock, no leading zero on the hour; am/pm lower case (ADR-0024 item 1). */
export function formatTime(fields: { hour: number; minute: number }): string {
  const h24 = ((fields.hour % 24) + 24) % 24;
  const period = h24 < 12 ? 'am' : 'pm';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(fields.minute).padStart(2, '0')} ${period}`;
}

/** 'EST 10:00 am' — the added-zone map pill: code plus full 12-hour local time. */
export function mapBadge(code: string, fields: { hour: number; minute: number }): string {
  return `${code} ${formatTime(fields)}`;
}

/**
 * '10a' / '8:30p' / '8:45a' — compact local time, minutes only when non-zero
 * ('EST 10a', 'IST 8:30p', 'NPT 8:45p'). No longer used for the map pills.
 */
export function shortTime(hour: number, minute: number): string {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const m = Math.floor(minute);
  const mm = m > 0 ? `:${String(m).padStart(2, '0')}` : '';
  return `${h12}${mm}${h < 12 ? 'a' : 'p'}`;
}

/** '10a' / '12p' — the compact hour (no minutes) used on the day bars. */
export function shortHour(hour: number): string {
  return shortTime(hour, 0);
}

/**
 * 'UTC−5', 'UTC+5:30', 'UTC+5:45' — real minus sign (U+2212), unpadded hours,
 * minutes only when non-zero. The full offset label, used wherever the text
 * is a complete offset ('Eastern · UTC−5').
 */
export function offsetLabel(offsetMinutes: number): string {
  const total = Math.round(offsetMinutes);
  const sign = total < 0 ? MINUS : '+';
  const abs = Math.abs(total);
  const hours = Math.floor(abs / 60);
  const minutes = abs % 60;
  return `UTC${sign}${hours}${minutes > 0 ? `:${String(minutes).padStart(2, '0')}` : ''}`;
}

/**
 * '+7', '−3', '+5:45' — the short-offset fallback code (ADR-0007): no 'UTC'
 * prefix, real minus sign (U+2212), unpadded hours, minutes only when
 * non-zero. Used only where no tzdb or curated code exists.
 */
export function shortOffset(offsetMinutes: number): string {
  const total = Math.round(offsetMinutes);
  const sign = total < 0 ? MINUS : '+';
  const abs = Math.abs(total);
  const hours = Math.floor(abs / 60);
  const minutes = abs % 60;
  return `${sign}${hours}${minutes > 0 ? `:${String(minutes).padStart(2, '0')}` : ''}`;
}
