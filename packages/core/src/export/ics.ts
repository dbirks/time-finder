/**
 * Single-event RFC 5545 VEVENT export (UTC only, one-off meetings).
 *
 * Pure module: every instant comes from explicit input (epoch milliseconds).
 * No wall-clock access, no VTIMEZONE, no attendees, no RRULE.
 *
 * RFC 5545 references:
 * - §3.1 Content Lines: lines SHOULD NOT exceed 75 octets (excluding CRLF);
 *   folding inserts CRLF + a single space, unfolding removes it again.
 *   Folds must not split a UTF-8 multi-octet sequence.
 * - §3.3.11 TEXT: backslash, semicolon, comma and newline are escaped.
 * - §3.6.1 VEVENT: required UID, DTSTAMP, DTSTART, DTEND, SUMMARY.
 */

export interface IcsEventInput {
  uid: string;
  dtstampMs: number;
  startMs: number;
  endMs: number;
  title: string;
  description?: string;
  url?: string;
}

/** RFC 5545 §3.1: maximum line length in octets, excluding the CRLF. */
const MAX_LINE_OCTETS = 75;

/** RFC 5545 §3.6.2 / common client practice: UID character set. */
const UID_PATTERN = /^[A-Za-z0-9@._-]+$/;
const UID_MAX_LENGTH = 255;

const utf8 = new TextEncoder();

function assertInteger(value: number, name: string): void {
  if (!Number.isInteger(value)) {
    throw new RangeError(`${name} must be an integer number of milliseconds`);
  }
}

/** Format an explicit epoch-ms instant as an ICS UTC date-time (YYYYMMDDTHHMMSSZ). */
function utcDateTime(ms: number, name: string): string {
  assertInteger(ms, name);
  // toISOString() throws RangeError for instants outside the Date range.
  const iso = new Date(ms).toISOString(); // 'YYYY-MM-DDTHH:mm:ss.sssZ'
  return `${iso.slice(0, 19).replace(/[-:]/g, '')}Z`;
}

/** RFC 5545 §3.3.11: escape a TEXT value. Order matters: backslash first. */
function escapeText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');
}

/**
 * Fold one content line per RFC 5545 §3.1: at most 75 octets per physical
 * line, continuation lines prefixed with a single space. Iterates by code
 * point so a multi-byte character is never split.
 */
function foldLine(line: string): string {
  if (utf8.encode(line).length <= MAX_LINE_OCTETS) {
    return line;
  }
  const chunks: string[] = [];
  let chunk = '';
  let chunkOctets = 0;
  // First physical line may hold 75 octets; each continuation line spends
  // one octet on its leading space, leaving 74 for content.
  let limit = MAX_LINE_OCTETS;
  for (const ch of line) {
    const size = utf8.encode(ch).length;
    if (chunkOctets + size > limit) {
      chunks.push(chunk);
      chunk = '';
      chunkOctets = 0;
      limit = MAX_LINE_OCTETS - 1;
    }
    chunk += ch;
    chunkOctets += size;
  }
  if (chunk.length > 0) {
    chunks.push(chunk);
  }
  return chunks.join('\r\n ');
}

function validate(input: IcsEventInput): void {
  const { uid, dtstampMs, startMs, endMs } = input;
  if (typeof uid !== 'string' || uid.length === 0 || uid.length > UID_MAX_LENGTH) {
    throw new RangeError(`uid must be a non-empty string of at most ${UID_MAX_LENGTH} characters`);
  }
  if (!UID_PATTERN.test(uid)) {
    throw new RangeError('uid may only contain [A-Za-z0-9@._-]');
  }
  assertInteger(dtstampMs, 'dtstampMs');
  assertInteger(startMs, 'startMs');
  assertInteger(endMs, 'endMs');
  if (endMs <= startMs) {
    throw new RangeError('endMs must be greater than startMs');
  }
}

/** Build a complete RFC 5545 calendar containing exactly one VEVENT. */
export function buildIcs(e: IcsEventInput): string {
  validate(e);

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//timezone pie//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${e.uid}`,
    `DTSTAMP:${utcDateTime(e.dtstampMs, 'dtstampMs')}`,
    `DTSTART:${utcDateTime(e.startMs, 'startMs')}`,
    `DTEND:${utcDateTime(e.endMs, 'endMs')}`,
    `SUMMARY:${escapeText(e.title)}`,
  ];
  if (e.description !== undefined) {
    lines.push(`DESCRIPTION:${escapeText(e.description)}`);
  }
  // URL is an URI value (RFC 5545 §3.3.11 excludes it from TEXT escaping).
  if (e.url !== undefined) {
    lines.push(`URL:${e.url}`);
  }
  lines.push('END:VEVENT', 'END:VCALENDAR');

  return `${lines.map(foldLine).join('\r\n')}\r\n`;
}
