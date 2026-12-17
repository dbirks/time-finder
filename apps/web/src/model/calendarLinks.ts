/**
 * Pure web-calendar compose URLs for Google Calendar, Outlook (work/school)
 * and Outlook.com (personal).
 *
 * Times are always sent as UTC instants (`YYYYMMDDTHHMMSSZ` for Google,
 * `YYYY-MM-DDTHH:mm:ssZ` for Outlook). Plain compose links only — the app
 * writes to no calendar and sends nothing itself (ADR-0015).
 *
 * The event description is one plain-text string for every provider
 * (ADR-0024 item 3): Google takes it with `\n`, Outlook compose links take
 * the same lines joined with `<br>` because the compose body is read as HTML
 * and plain newlines are dropped (handoff README item 29). There is no footer
 * and no length in the description; an empty description gives an empty body.
 */

import { msToIso } from '@time-finder/contracts';

export interface CalendarLinksInput {
  title: string;
  startMs: number;
  endMs: number;
  details: string;
}

export interface CalendarLinks {
  google: string;
  outlookWork: string;
  outlookPersonal: string;
}

function isoUtcSeconds(ms: number, name: string): string {
  if (!Number.isSafeInteger(ms)) {
    throw new RangeError(`${name} must be a safe integer number of milliseconds`);
  }
  return msToIso(ms).replace(/\.\d{3}Z$/, 'Z');
}

/**
 * The description as Outlook's compose body: HTML, so `&` and `<` are escaped
 * and the lines are joined with `<br>` (handoff README item 29). `>` is left
 * alone — the README escapes only what breaks the markup. An empty description
 * gives an empty body (ADR-0024 item 3).
 */
export function outlookBody(details: string): string {
  return details
    .split('\n')
    .map((line) => line.replace(/&/g, '&amp;').replace(/</g, '&lt;'))
    .join('<br>');
}

/** Build compose links for Google Calendar, Outlook (M365) and Outlook.com. */
export function buildCalendarLinks(input: CalendarLinksInput): CalendarLinks {
  const { title, startMs, endMs, details } = input;
  const startIso = isoUtcSeconds(startMs, 'startMs');
  const endIso = isoUtcSeconds(endMs, 'endMs');
  if (endMs <= startMs) {
    throw new RangeError('endMs must be greater than startMs');
  }

  const googleDates = `${startIso.replace(/[-:]/g, '')}/${endIso.replace(/[-:]/g, '')}`;
  const body = details;
  const encodedTitle = encodeURIComponent(title);
  const encodedBody = encodeURIComponent(body);
  const encodedHtmlBody = encodeURIComponent(outlookBody(details));
  const encodedStart = encodeURIComponent(startIso);
  const encodedEnd = encodeURIComponent(endIso);
  const encodedPath = encodeURIComponent('/calendar/action/compose');

  const outlookUrl = (host: 'outlook.office.com' | 'outlook.live.com'): string =>
    `https://${host}/calendar/0/deeplink/compose` +
    `?path=${encodedPath}` +
    `&rru=addevent` +
    `&subject=${encodedTitle}` +
    `&startdt=${encodedStart}` +
    `&enddt=${encodedEnd}` +
    `&body=${encodedHtmlBody}`;

  return {
    google:
      `https://calendar.google.com/calendar/render` +
      `?action=TEMPLATE` +
      `&text=${encodedTitle}` +
      `&dates=${googleDates}` +
      `&details=${encodedBody}`,
    outlookWork: outlookUrl('outlook.office.com'),
    outlookPersonal: outlookUrl('outlook.live.com'),
  };
}
