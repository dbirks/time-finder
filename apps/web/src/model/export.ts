/**
 * Export helpers for the web app.
 *
 * - {@link summaryInput} / {@link icsInput} assemble the inputs for core's
 *   `buildTextSummary` / `buildIcs` (title 'Meeting', uid
 *   `tf-<startIso>-<zone hash>@timezonepie.com`, dtstamp = the explicit nowMs the caller
 *   passes in). Core's summary stays the MCP/CLI text format.
 * - {@link meetingDescription} builds the *web* event description (ADR-0024
 *   item 3): the date line, a blank line, the zone lines, and nothing after
 *   them. It lives here rather than in core so the MCP output is untouched, and
 *   the same text goes to the compose links, the .ics and Copy as text.
 */

import { type Candidate, type ProfileImpact, isoToMs } from '@time-finder/contracts';
import { type IcsEventInput, type SummaryInput, type SummaryViewer } from '@time-finder/core';
import type { TzProvider } from '@time-finder/timezones';
import { isoLocalDate } from './bars';
import { civilDayNumber } from './day';
import { formatTime } from './format';
import { labelAt } from './labels';
import type { ModelInput, ZoneNamesService } from './types';

/** 'YYYY-MM-DDTHH:mm' from provider local fields, the shape core expects. */
function localDateTime(fields: {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}): string {
  const hh = String(fields.hour % 24).padStart(2, '0');
  const mm = String(fields.minute).padStart(2, '0');
  return `${isoLocalDate(fields)}T${hh}:${mm}`;
}

/** ADR-0019 item 2: the viewer's zone for the summary's first line. */
function viewerFor(
  state: ModelInput,
  tz: TzProvider,
  names: ZoneNamesService,
  startMs: number,
  endMs: number,
): SummaryViewer | undefined {
  const zone = state.referenceZone;
  if (zone === undefined) return undefined;
  return {
    code: labelAt(names, tz, zone, startMs).code,
    localStart: localDateTime(tz.localFields(zone, startMs)),
    localEnd: localDateTime(tz.localFields(zone, endMs)),
  };
}

/** SummaryInput for core's buildTextSummary. */
export function summaryInput(
  candidate: Candidate,
  state: ModelInput,
  tz: TzProvider,
  names: ZoneNamesService,
): SummaryInput {
  const startMs = isoToMs(candidate.start);
  const endMs = isoToMs(candidate.end);
  const viewer = viewerFor(state, tz, names, startMs, endMs);
  return {
    title: 'Meeting',
    startIso: candidate.start,
    endIso: candidate.end,
    durationMinutes: state.durationMinutes,
    impacts: candidate.impacts.map((impact: ProfileImpact) => ({
      label: labelAt(names, tz, impact.timeZone, startMs).name,
      timeZone: impact.timeZone,
      localStart: impact.localStart,
      localEnd: impact.localEnd,
      startOffset: impact.startOffset,
      preferredMinutes: impact.preferredMinutes,
      stretchMinutes: impact.stretchMinutes,
      restMinutes: impact.restMinutes,
      blockedMinutes: impact.blockedMinutes,
    })),
    tzdb: tz.tzdbVersion,
    ...(viewer !== undefined ? { viewer } : {}),
  };
}

const WEEKDAYS_LONG = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const;

const MONTHS_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

/** ISO weekday (1 = Monday) of a civil date, from the day number (epoch 1970-01-01 = Thu). */
function isoWeekdayOfCivilDate(year: number, month: number, day: number): number {
  const n = civilDayNumber(year, month, day);
  return ((((n + 3) % 7) + 7) % 7) + 1;
}

interface CivilDate {
  year: number;
  month: number;
  day: number;
  /** Days since 1970-01-01, for next-day / day-before maths. */
  dayNumber: number;
  /** 'Monday, December 7'. */
  heading: string;
}

/** Parse and label the viewer's civil date 'YYYY-MM-DD'. */
function parseCivilDate(date: string): CivilDate {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (match === null) throw new RangeError(`date must be YYYY-MM-DD, got '${date}'`);
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const weekday = isoWeekdayOfCivilDate(year, month, day);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    throw new RangeError(`date is not a civil date: '${date}'`);
  }
  return {
    year,
    month,
    day,
    dayNumber: civilDayNumber(year, month, day),
    heading: `${WEEKDAYS_LONG[weekday - 1]}, ${MONTHS_LONG[month - 1]} ${day}`,
  };
}

/**
 * The event description for the web exports (ADR-0024 item 3): the date line,
 * a blank line, one line per meeting zone, and nothing after them.
 *
 * ```
 * Monday, December 7
 *
 * 10:00 am  EST · Eastern
 * 7:00 am  PST · Pacific
 * 8:30 pm  IST · India
 * ```
 *
 * - Line 1 is the viewer's date (`state.date`, ADR-0019 item 2) with no
 *   length — the event's start and end times still carry it.
 * - One line per meeting zone: local time, two spaces, code, " · ", the zone's
 *   CLDR short name, plus ' (next day)' / ' (day before)' when the zone's civil
 *   date differs from the viewer's. The viewer's own zone leads when it is one
 *   of the meeting's zones (ADR-0019 item 2); the rest keep zone order.
 * - There is no footer and no trailing blank line; the same text goes to the
 *   compose links, the .ics description and Copy as text.
 * - Every time comes from the pinned provider, never host `Intl`.
 *
 * Throws with the provider's error when a zone cannot be resolved at `startMs`
 * (unknown id, or outside the pinned tzdb range); callers already fall back to
 * an empty description.
 */
export function meetingDescription(
  state: ModelInput,
  startMs: number,
  tz: TzProvider,
  names: ZoneNamesService,
): string {
  if (!Number.isSafeInteger(startMs)) {
    throw new RangeError('startMs must be a safe integer number of milliseconds');
  }
  const viewerDate = parseCivilDate(state.date);

  const viewer = state.referenceZone;
  const ordered =
    viewer !== undefined && state.zones.some((zone) => zone.timeZone === viewer)
      ? [viewer, ...state.zones.map((zone) => zone.timeZone).filter((id) => id !== viewer)]
      : state.zones.map((zone) => zone.timeZone);

  const lines: string[] = [];
  for (const zone of ordered) {
    const fields = tz.localFields(zone, startMs);
    const label = labelAt(names, tz, zone, startMs);
    const shift = civilDayNumber(fields.year, fields.month, fields.day) - viewerDate.dayNumber;
    const suffix = shift > 0 ? ' (next day)' : shift < 0 ? ' (day before)' : '';
    lines.push(`${formatTime(fields)}  ${label.code} · ${label.short}${suffix}`);
  }

  if (lines.length === 0) return viewerDate.heading;
  return [viewerDate.heading, '', ...lines].join('\n');
}

/** FNV-1a 32-bit over the canonical zone list, base36. Stable across runs. */
function hashZones(zones: readonly string[]): string {
  let hash = 0x811c9dc5;
  const text = zones.join('|');
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36);
}

/**
 * IcsEventInput for core's buildIcs. The uid embeds the start instant and a
 * hash of the zone list so the same meeting on the same zones is stable;
 * colons/dashes are stripped because RFC 5545 uids allow only
 * [A-Za-z0-9@._-]. The uid carries the `@timezonepie.com` domain (ADR-0023).
 * `nowMs` is the caller's explicit dtstamp (clock.now()).
 */
export function icsInput(
  candidate: Candidate,
  zones: readonly string[],
  nowMs: number,
): IcsEventInput {
  const startMs = isoToMs(candidate.start);
  const endMs = isoToMs(candidate.end);
  const stamp = candidate.start.replace(/[-:]/g, '');
  return {
    uid: `tf-${stamp}-${hashZones(zones)}@timezonepie.com`,
    dtstampMs: nowMs,
    startMs,
    endMs,
    title: 'Meeting',
  };
}
