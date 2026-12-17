import { describe, expect, it } from 'vitest';
import { isoToMs } from '@time-finder/contracts';

import {
  buildCalendarLinks,
  CALENDAR_FOOTER,
  formatCalendarDetails,
  outlookBody,
} from './calendarLinks';
import { meetingDescription } from './export';
import type { ModelInput } from './types';
import { provider, zoneNames } from '../services';

/**
 * Worked example (design/handoff/README.md "Add to calendar"): Mon 7 Dec 2026,
 * EST / PST / IST in zone order, 30 min at 10:00 AM EST
 * (= 2026-12-07T15:00:00Z to 15:30:00Z).
 */
const WORKED: ModelInput = {
  zones: [
    { id: 'est', timeZone: 'America/New_York', via: 'device' },
    { id: 'pst', timeZone: 'America/Los_Angeles', via: 'search' },
    { id: 'ist', timeZone: 'Asia/Kolkata', via: 'search' },
  ],
  date: '2026-12-07',
  durationMinutes: 30,
  referenceZone: 'America/New_York',
};
const START_MS = Date.UTC(2026, 11, 7, 15, 0, 0);
const END_MS = Date.UTC(2026, 11, 7, 15, 30, 0);

/** The README's description for the worked example, verbatim. */
const DETAILS = [
  'Monday, December 7, 30 minutes',
  '',
  '10:00 AM  EST · Eastern',
  '7:00 AM  PST · Pacific',
  '8:30 PM  IST · India',
  '',
  CALENDAR_FOOTER,
].join('\n');

/** The same lines as Outlook's HTML compose body (README item 29). */
const HTML_BODY = DETAILS.split('\n').join('<br>');

const enc = (value: string): string => encodeURIComponent(value);

describe('meetingDescription (the worked example)', () => {
  it('matches the README block exactly', () => {
    expect(meetingDescription(WORKED, START_MS, provider, zoneNames)).toBe(DETAILS);
  });
});

describe('buildCalendarLinks', () => {
  it('builds the exact Google URL (plain \n in details)', () => {
    const links = buildCalendarLinks({
      title: 'Meeting',
      startMs: START_MS,
      endMs: END_MS,
      details: DETAILS,
    });
    expect(links.google).toBe(
      'https://calendar.google.com/calendar/render' +
        '?action=TEMPLATE' +
        '&text=Meeting' +
        '&dates=20261207T150000Z/20261207T153000Z' +
        `&details=${enc(DETAILS)}`,
    );
    expect(links.google).toContain('&details=Monday%2C%20December%207%2C%2030%20minutes%0A%0A');
  });

  it('builds the exact Outlook URLs with <br> in the body, on both hosts', () => {
    const links = buildCalendarLinks({
      title: 'Meeting',
      startMs: START_MS,
      endMs: END_MS,
      details: DETAILS,
    });
    const expected = (host: string): string =>
      `https://${host}/calendar/0/deeplink/compose` +
      '?path=%2Fcalendar%2Faction%2Fcompose' +
      '&rru=addevent' +
      '&subject=Meeting' +
      '&startdt=2026-12-07T15%3A00%3A00Z' +
      '&enddt=2026-12-07T15%3A30%3A00Z' +
      `&body=${enc(HTML_BODY)}`;

    expect(links.outlookWork).toBe(expected('outlook.office.com'));
    expect(links.outlookPersonal).toBe(expected('outlook.live.com'));
    // README item 29 and the acceptance check: Outlook gets %3Cbr%3E.
    expect(links.outlookWork).toContain('%3Cbr%3E');
    expect(links.outlookPersonal).toContain('%3Cbr%3E');
    expect(links.outlookWork).not.toContain('%0A');
  });

  it('round-trips both bodies back to the same text', () => {
    const links = buildCalendarLinks({
      title: 'Meeting',
      startMs: START_MS,
      endMs: END_MS,
      details: DETAILS,
    });
    const google = new URL(links.google);
    expect(google.searchParams.get('text')).toBe('Meeting');
    expect(google.searchParams.get('dates')).toBe('20261207T150000Z/20261207T153000Z');
    expect(google.searchParams.get('details')).toBe(DETAILS);

    for (const [host, raw] of [
      ['outlook.office.com', links.outlookWork],
      ['outlook.live.com', links.outlookPersonal],
    ] as const) {
      const url = new URL(raw);
      expect(url.origin).toBe(`https://${host}`);
      expect(url.pathname).toBe('/calendar/0/deeplink/compose');
      expect(url.searchParams.get('path')).toBe('/calendar/action/compose');
      expect(url.searchParams.get('rru')).toBe('addevent');
      expect(url.searchParams.get('subject')).toBe('Meeting');
      expect(url.searchParams.get('startdt')).toBe('2026-12-07T15:00:00Z');
      expect(url.searchParams.get('enddt')).toBe('2026-12-07T15:30:00Z');
      expect(url.searchParams.get('body')).toBe(HTML_BODY);
    }
  });

  it('escapes HTML-significant characters in the Outlook body only', () => {
    const details = 'Q&A <team> 100% & more';
    const links = buildCalendarLinks({
      title: 'R&D <x>',
      startMs: START_MS,
      endMs: END_MS,
      details,
    });
    const google = new URL(links.google);
    expect(google.searchParams.get('details')).toBe(`${details}\n\n${CALENDAR_FOOTER}`);
    const outlook = new URL(links.outlookWork);
    expect(outlook.searchParams.get('body')).toBe(
      'Q&amp;A &lt;team> 100% &amp; more<br><br>Planned with timezone pie',
    );
    expect(outlook.searchParams.get('subject')).toBe('R&D <x>');
  });

  it('outlookBody joins lines with <br> and adds the footer once', () => {
    expect(outlookBody('')).toBe('Planned with timezone pie');
    expect(outlookBody('a\nb')).toBe('a<br>b<br><br>Planned with timezone pie');
    expect(outlookBody('a\n\nPlanned with timezone pie')).toBe(
      'a<br><br>Planned with timezone pie',
    );
    expect(outlookBody('a & b < c')).toBe('a &amp; b &lt; c<br><br>Planned with timezone pie');
  });

  it('appends the footer when the caller leaves it out', () => {
    const links = buildCalendarLinks({
      title: 'Meeting',
      startMs: START_MS,
      endMs: END_MS,
      details: 'One line',
    });
    const details = new URL(links.google).searchParams.get('details');
    const body = new URL(links.outlookWork).searchParams.get('body');
    expect(details).toBe(`One line\n\n${CALENDAR_FOOTER}`);
    expect(body).toBe('One line<br><br>Planned with timezone pie');
  });

  it('properly encodes reserved query characters in title and details', () => {
    const title = 'Sync & Review: Q4 + Q1 = 100% #1';
    const details = 'UTC+5:30 / UTC\u22128\nLine 2 & Line 3?a=1';
    const links = buildCalendarLinks({ title, startMs: START_MS, endMs: END_MS, details });
    const expected = `${details}\n\n${CALENDAR_FOOTER}`;
    expect(new URL(links.google).searchParams.get('text')).toBe(title);
    expect(new URL(links.google).searchParams.get('details')).toBe(expected);
    for (const raw of [links.outlookWork, links.outlookPersonal]) {
      expect(new URL(raw).searchParams.get('subject')).toBe(title);
    }
    // The '&' inside the body never leaks as a query separator.
    expect(links.outlookWork.split('&body=')[1]!.split('&').length - 1).toBe(0);
  });

  it('rejects non-integer or reversed instants', () => {
    expect(() =>
      buildCalendarLinks({ title: 'Meeting', startMs: START_MS, endMs: START_MS, details: '' }),
    ).toThrow(RangeError);
    expect(() =>
      buildCalendarLinks({ title: 'Meeting', startMs: START_MS, endMs: START_MS - 1, details: '' }),
    ).toThrow(RangeError);
    expect(() =>
      buildCalendarLinks({ title: 'Meeting', startMs: 1.5, endMs: END_MS, details: '' }),
    ).toThrow(RangeError);
  });
});

describe('formatCalendarDetails', () => {
  it('avoids duplicating the footer when details already end with it', () => {
    expect(formatCalendarDetails('')).toBe(CALENDAR_FOOTER);
    expect(formatCalendarDetails('Line 1\n\nPlanned with timezone pie')).toBe(
      'Line 1\n\nPlanned with timezone pie',
    );
  });

  it('accepts the web description unchanged (it already carries the credit)', () => {
    expect(formatCalendarDetails(DETAILS)).toBe(DETAILS);
  });

  it('uses the instant from the model, not a hidden clock', () => {
    expect(isoToMs('2026-12-07T15:00:00Z')).toBe(START_MS);
  });
});
