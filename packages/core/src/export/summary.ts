/**
 * Plain-text, copyable meeting summary for one chosen meeting time.
 *
 * Pure module: weekday names are derived from the given local date strings
 * with a Sakamoto/Zeller computation; no Date local-time methods, no host
 * clock. Labels and offsets are rendered verbatim.
 */

export interface SummaryImpact {
  label: string;
  timeZone: string;
  /** Local start, YYYY-MM-DDTHH:mm. */
  localStart: string;
  /** Local end, YYYY-MM-DDTHH:mm. */
  localEnd: string;
  /** UTC offset of the local start, e.g. +05:30 or -05:00. */
  startOffset: string;
  preferredMinutes: number;
  stretchMinutes: number;
  restMinutes: number;
  blockedMinutes: number;
}

/** The viewer's zone for the summary's When line (ADR-0019 item 2). */
export interface SummaryViewer {
  /** Zone code to display, e.g. EST. */
  code: string;
  /** Viewer-local start, YYYY-MM-DDTHH:mm. */
  localStart: string;
  /** Viewer-local end, YYYY-MM-DDTHH:mm. */
  localEnd: string;
}

export interface SummaryInput {
  title: string;
  /** Meeting start in UTC, e.g. 2026-12-07T15:00:00Z. */
  startIso: string;
  /** Meeting end in UTC, e.g. 2026-12-07T15:15:00Z. */
  endIso: string;
  durationMinutes: number;
  impacts: SummaryImpact[];
  /** tzdb release the projections were computed with, e.g. 2026f. */
  tzdb: string;
  note?: string;
  /** Viewer's zone (ADR-0019 item 2). When present, the When line leads
   *  with the viewer's local time; when absent the summary stays UTC-first. */
  viewer?: SummaryViewer;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

/** Sakamoto's algorithm: weekday name for a YYYY-MM-DD date string. */
function weekdayOf(dateStr: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) {
    throw new RangeError(`expected YYYY-MM-DD date, got: ${dateStr}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    throw new RangeError(`date out of range: ${dateStr}`);
  }
  const table = [0, 3, 2, 5, 0, 3, 5, 1, 4, 6, 2, 4] as const;
  let y = year;
  if (month < 3) {
    y -= 1;
  }
  const dow =
    (y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) + table[month - 1]! + day) %
    7;
  return WEEKDAYS[dow]!;
}

interface LocalParts {
  date: string;
  time: string;
}

/** Split a YYYY-MM-DDTHH:mm string into its date and time halves. */
function localParts(value: string, name: string): LocalParts {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec(value);
  if (!match) {
    throw new RangeError(`${name} must be YYYY-MM-DDTHH:mm, got: ${value}`);
  }
  return { date: match[1]!, time: match[2]! };
}

/** Parse the date/time halves of an ISO UTC instant prefix. */
function utcParts(iso: string, name: string): LocalParts {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(iso);
  if (!match) {
    throw new RangeError(`${name} must start with YYYY-MM-DDTHH:mm, got: ${iso}`);
  }
  return { date: match[1]!, time: match[2]! };
}

const CATEGORY_ORDER = [
  ['preferred', 'preferredMinutes'],
  ['stretch', 'stretchMinutes'],
  ['rest', 'restMinutes'],
  ['blocked', 'blockedMinutes'],
] as const;

function categorySuffix(impact: SummaryImpact): string {
  const parts: string[] = [];
  for (const [name, key] of CATEGORY_ORDER) {
    const minutes = impact[key];
    if (minutes > 0) {
      parts.push(`${name} ${minutes} min`);
    }
  }
  return parts.length > 0 ? ` · ${parts.join(', ')}` : '';
}

function impactLine(impact: SummaryImpact): string {
  const start = localParts(impact.localStart, 'localStart');
  const end = localParts(impact.localEnd, 'localEnd');
  const weekday = weekdayOf(start.date);
  // Show the end date as well when the meeting crosses local midnight.
  const endText = end.date === start.date ? end.time : `${end.date} ${end.time}`;
  return (
    `- ${impact.label} (${impact.timeZone}): ${weekday} ${start.date} ` +
    `${start.time}–${endText} (UTC${impact.startOffset})${categorySuffix(impact)}`
  );
}

/** The When line: viewer-local first when a viewer is given, else UTC first. */
function whenLine(s: SummaryInput, startUtc: LocalParts, endUtc: LocalParts): string {
  // Show the end date as well when the meeting crosses UTC midnight.
  const utcEndText = endUtc.date === startUtc.date ? endUtc.time : `${endUtc.date} ${endUtc.time}`;
  if (s.viewer === undefined) {
    return `When: ${startUtc.date} ${startUtc.time}–${utcEndText} UTC (${s.durationMinutes} min)`;
  }
  const start = localParts(s.viewer.localStart, 'viewer.localStart');
  const end = localParts(s.viewer.localEnd, 'viewer.localEnd');
  // Show the end date as well when the meeting crosses local midnight.
  const localEndText = end.date === start.date ? end.time : `${end.date} ${end.time}`;
  const weekday = weekdayOf(start.date);
  return (
    `When: ${weekday} ${start.date} ${start.time}–${localEndText} ${s.viewer.code} ` +
    `(${startUtc.time}–${utcEndText} UTC, ${s.durationMinutes} min)`
  );
}

/** Build the copyable plain-text summary for one meeting time. */
export function buildTextSummary(s: SummaryInput): string {
  const startUtc = utcParts(s.startIso, 'startIso');
  const endUtc = utcParts(s.endIso, 'endIso');
  const lines: string[] = [
    `Meeting: ${s.title}`,
    whenLine(s, startUtc, endUtc),
    ...s.impacts.map(impactLine),
  ];
  if (s.note !== undefined) {
    lines.push(s.note);
  }
  lines.push(`Times based on stated working hours, not calendar availability. tzdb ${s.tzdb}.`);
  return lines.join('\n');
}
