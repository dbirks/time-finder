import { describe, expect, it } from 'vitest';
import { isoToMs } from '@time-finder/contracts';
import { buildTextSummary } from '@time-finder/core';

import { buildCalendarLinks, CALENDAR_FOOTER, formatCalendarDetails } from './calendarLinks';
import { summaryInput } from './export';
import { scoreDay } from './find';
import type { ModelInput } from './types';
import { provider, zoneNames } from '../services';

/**
 * Worked example (design/handoff/README.md "Product flow" & "Scoring"):
 * Mon 7 Dec 2026, EST reference, EST / IST / PST, 30 min -> 10:00 AM EST
 * (2026-12-07T15:00:00Z to 2026-12-07T15:30:00Z).
 */
const WORKED_EXAMPLE: ModelInput = {
  zones: [
    { id: 'est', timeZone: 'America/New_York', via: 'device' },
    { id: 'ist', timeZone: 'Asia/Kolkata', via: 'search' },
    { id: 'pst', timeZone: 'America/Los_Angeles', via: 'search' },
  ],
  date: '2026-12-07',
  durationMinutes: 30,
};

describe('calendarLinks', () => {
  it('builds exact Google, Outlook M365 and Outlook.com URLs for the worked example', () => {
    const score = scoreDay(WORKED_EXAMPLE, provider, zoneNames);
    const candidate = score.result.candidates[0]!;
    const summary = buildTextSummary(summaryInput(candidate, WORKED_EXAMPLE, provider, zoneNames));
    const startMs = isoToMs(candidate.start);
    const endMs = isoToMs(candidate.end);
    const title = 'Meeting (EST / IST / PST)';

    const links = buildCalendarLinks({
      title,
      startMs,
      endMs,
      details: summary,
    });

    const expectedBody = `${summary}\n\n${CALENDAR_FOOTER}`;
    const encTitle = encodeURIComponent(title);
    const encBody = encodeURIComponent(expectedBody);

    expect(links.google).toBe(
      `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encTitle}&dates=20261207T150000Z/20261207T153000Z&details=${encBody}`,
    );
    expect(links.outlookWork).toBe(
      `https://outlook.office.com/calendar/0/deeplink/compose?path=%2Fcalendar%2Faction%2Fcompose&rru=addevent&subject=${encTitle}&startdt=2026-12-07T15%3A00%3A00Z&enddt=2026-12-07T15%3A30%3A00Z&body=${encBody}`,
    );
    expect(links.outlookPersonal).toBe(
      `https://outlook.live.com/calendar/0/deeplink/compose?path=%2Fcalendar%2Faction%2Fcompose&rru=addevent&subject=${encTitle}&startdt=2026-12-07T15%3A00%3A00Z&enddt=2026-12-07T15%3A30%3A00Z&body=${encBody}`,
    );

    // Decoded round-trip checks.
    const googleUrl = new URL(links.google);
    expect(googleUrl.searchParams.get('text')).toBe(title);
    expect(googleUrl.searchParams.get('dates')).toBe('20261207T150000Z/20261207T153000Z');
    const decodedDetails = googleUrl.searchParams.get('details') ?? '';
    expect(decodedDetails).toContain('America/New_York');
    expect(decodedDetails).toContain('Asia/Kolkata');
    expect(decodedDetails).toContain('America/Los_Angeles');
    expect(decodedDetails).toContain(CALENDAR_FOOTER);

    for (const raw of [links.outlookWork, links.outlookPersonal]) {
      const url = new URL(raw);
      expect(url.searchParams.get('path')).toBe('/calendar/action/compose');
      expect(url.searchParams.get('rru')).toBe('addevent');
      expect(url.searchParams.get('subject')).toBe(title);
      expect(url.searchParams.get('startdt')).toBe('2026-12-07T15:00:00Z');
      expect(url.searchParams.get('enddt')).toBe('2026-12-07T15:30:00Z');
      expect(url.searchParams.get('body')).toBe(expectedBody);
    }
  });

  it('properly encodes reserved query characters in title and details', () => {
    const startMs = isoToMs('2026-12-07T15:00:00Z');
    const endMs = isoToMs('2026-12-07T15:30:00Z');
    const title = 'Sync & Review: Q4 + Q1 = 100% #1';
    const details = 'UTC+5:30 / UTC\u22128\nLine 2 & Line 3?a=1';

    const links = buildCalendarLinks({ title, startMs, endMs, details });
    for (const raw of [links.google, links.outlookWork, links.outlookPersonal]) {
      const url = new URL(raw);
      expect(url.searchParams.get('text') ?? url.searchParams.get('subject')).toBe(title);
      expect(url.searchParams.get('details') ?? url.searchParams.get('body')).toBe(
        `${details}\n\n${CALENDAR_FOOTER}`,
      );
    }
  });

  it('avoids duplicating the footer when details already end with it', () => {
    expect(formatCalendarDetails('')).toBe(CALENDAR_FOOTER);
    expect(formatCalendarDetails('Line 1\n\nPlanned with Time Finder')).toBe(
      'Line 1\n\nPlanned with Time Finder',
    );
  });

  it('rejects non-integer or reversed instants', () => {
    const t0 = isoToMs('2026-12-07T15:00:00Z');
    expect(() =>
      buildCalendarLinks({ title: 'Meeting', startMs: t0, endMs: t0, details: '' }),
    ).toThrow(RangeError);
    expect(() =>
      buildCalendarLinks({ title: 'Meeting', startMs: t0, endMs: t0 - 1, details: '' }),
    ).toThrow(RangeError);
    expect(() =>
      buildCalendarLinks({ title: 'Meeting', startMs: 1.5, endMs: t0, details: '' }),
    ).toThrow(RangeError);
  });
});
