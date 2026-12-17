import { describe, expect, it } from 'vitest';
import type { Candidate } from '@time-finder/contracts';
import { buildTextSummary } from '@time-finder/core';

import { meetingDescription, summaryInput } from './export';
import type { ModelInput } from './types';
import { provider, zoneNames } from '../services';

/** A candidate at 2026-12-14T15:00:00Z..15:30:00Z with no impacts. */
const CANDIDATE: Candidate = {
  start: '2026-12-14T15:00:00Z',
  end: '2026-12-14T15:30:00Z',
  eligible: true,
  metrics: {
    preferredMinutes: 0,
    stretchMinutes: 0,
    restMinutes: 0,
    blockedMinutes: 0,
    maxStretchMinutes: 0,
  },
  impacts: [],
  bestFitIds: [],
  mostDisruptedIds: [],
  explanationCodes: [],
};

const LONDON_TOKYO: ModelInput = {
  zones: [
    { id: 'lon', timeZone: 'Europe/London', via: 'search' },
    { id: 'tyo', timeZone: 'Asia/Tokyo', via: 'search' },
  ],
  date: '2026-12-14',
  durationMinutes: 30,
};

describe('summaryInput viewer (ADR-0019 item 2)', () => {
  it('leads the When line with the viewer zone and its code', () => {
    const input = summaryInput(
      CANDIDATE,
      { ...LONDON_TOKYO, referenceZone: 'America/New_York' },
      provider,
      zoneNames,
    );
    expect(input.viewer).toEqual({
      code: 'EST',
      localStart: '2026-12-14T10:00',
      localEnd: '2026-12-14T10:30',
    });
    const when = buildTextSummary(input).split('\n')[1]!;
    expect(when.startsWith('When: Mon 2026-12-14 10:00–10:30 EST')).toBe(true);
    expect(when).toBe('When: Mon 2026-12-14 10:00–10:30 EST (15:00–15:30 UTC, 30 min)');
  });

  it('omits viewer entirely when referenceZone is unset', () => {
    const input = summaryInput(CANDIDATE, LONDON_TOKYO, provider, zoneNames);
    expect(input.viewer).toBeUndefined();
    expect(buildTextSummary(input).split('\n')[1]).toBe(
      'When: 2026-12-14 15:00–15:30 UTC (30 min)',
    );
  });

  it('uses the viewer zone even when it is not one of the meeting zones', () => {
    // 15:00Z is the next civil day in Tokyo; the end date is shown.
    const input = summaryInput(
      CANDIDATE,
      { ...LONDON_TOKYO, referenceZone: 'Asia/Tokyo' },
      provider,
      zoneNames,
    );
    expect(input.viewer).toEqual({
      code: 'JST',
      localStart: '2026-12-15T00:00',
      localEnd: '2026-12-15T00:30',
    });
    const when = buildTextSummary(input).split('\n')[1]!;
    expect(when).toBe('When: Tue 2026-12-15 00:00–00:30 JST (15:00–15:30 UTC, 30 min)');
  });
});

/**
 * The web event description (handoff README items 27-30): plain lines, no
 * colons. Worked example: EST / PST / IST, Mon 7 Dec 2026, 10:00 EST, 30 min.
 * Zone order matches the demo link (New_York, Los_Angeles, Kolkata).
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
const WORKED_START_MS = Date.UTC(2026, 11, 7, 15, 0, 0);

describe('meetingDescription', () => {
  it('is the worked example: date line, blank line, zone lines, nothing after (ADR-0024 item 3)', () => {
    expect(meetingDescription(WORKED, WORKED_START_MS, provider, zoneNames)).toBe(
      [
        'Monday, December 7',
        '',
        '10:00 am  EST · Eastern',
        '7:00 am  PST · Pacific',
        '8:30 pm  IST · India',
      ].join('\n'),
    );
  });

  it('has no length, no footer and no trailing blank line', () => {
    const text = meetingDescription(WORKED, WORKED_START_MS, provider, zoneNames);
    expect(text).not.toContain('minutes');
    expect(text).not.toContain('Planned with timezone pie');
    expect(text.endsWith('\n')).toBe(false);
    expect(text.trimEnd()).toBe(text);
  });

  it('has no label colons and no time zone ids', () => {
    const text = meetingDescription(WORKED, WORKED_START_MS, provider, zoneNames);
    // README item 28: plain lines with no labels, so no 'Word:' anywhere (the
    // colons inside '10:00 am' are the time itself).
    expect(text).not.toMatch(/[A-Za-z\u00c0-\u024f]?:\s/);
    expect(text.replace(/\d{1,2}:\d{2}/g, '')).not.toContain(':');
    for (const id of ['America/', 'Asia/', 'UTC', 'GMT+']) {
      expect(text).not.toContain(id);
    }
  });

  it('uses two spaces between the time and the code', () => {
    const lines = meetingDescription(WORKED, WORKED_START_MS, provider, zoneNames).split('\n');
    expect(lines[2]).toBe('10:00 am  EST · Eastern');
    expect(lines[2]!.indexOf('10:00 am')).toBe(0);
  });

  it('leads with the viewer zone even when it is not first in zone order (ADR-0019)', () => {
    const lines = meetingDescription(
      { ...WORKED, referenceZone: 'Asia/Kolkata' },
      WORKED_START_MS,
      provider,
      zoneNames,
    ).split('\n');
    expect(lines.slice(2, 5)).toEqual([
      '8:30 pm  IST · India',
      '10:00 am  EST · Eastern',
      '7:00 am  PST · Pacific',
    ]);
  });

  it('adds no line for a viewer zone that is not in the meeting', () => {
    const text = meetingDescription(
      { ...WORKED, referenceZone: 'Asia/Tokyo' },
      WORKED_START_MS,
      provider,
      zoneNames,
    );
    expect(text).not.toContain('JST');
    expect(text.split('\n')).toHaveLength(5);
  });

  it("marks a zone's date with ' (next day)' and ' (day before)'", () => {
    const lines = meetingDescription(
      {
        zones: [
          { id: 'ist', timeZone: 'Asia/Kolkata', via: 'device' },
          { id: 'lon', timeZone: 'Europe/London', via: 'search' },
        ],
        date: '2026-12-07',
        durationMinutes: 30,
        referenceZone: 'Asia/Kolkata',
      },
      Date.UTC(2026, 11, 6, 19, 0, 0), // IST 00:30 on the 7th, GMT 19:00 on the 6th
      provider,
      zoneNames,
    );
    expect(lines.split('\n').slice(2, 4)).toEqual([
      '12:30 am  IST · India',
      '7:00 pm  GMT · Greenwich (day before)',
    ]);
  });

  it('writes the weekday from state.date, not the host clock', () => {
    const text = meetingDescription(
      { ...WORKED, date: '2027-03-07', durationMinutes: 45 },
      Date.UTC(2027, 2, 7, 15, 0, 0),
      provider,
      zoneNames,
    );
    // ADR-0024 item 3: the date line carries no length, whatever state says.
    expect(text.split('\n')[0]).toBe('Sunday, March 7');
  });

  it('rejects a missing or malformed date and a fractional instant', () => {
    expect(() =>
      meetingDescription({ ...WORKED, date: '2026-12-7' }, WORKED_START_MS, provider, zoneNames),
    ).toThrow(RangeError);
    expect(() => meetingDescription(WORKED, 1.5, provider, zoneNames)).toThrow(RangeError);
  });
});

/**
 * The two share links the e2e suite drives, run through the same builder the
 * calendar menu will use. ADR-0024 item 3 changed the text: date line without
 * the length, no footer, nothing after the zone lines. The e2e expectations in
 * e2e/tests/calendar.spec.ts and e2e/tests/viewer-day.spec.ts still show the
 * old form and are updated separately (e2e/ is out of scope this round). The
 * device zone in Playwright is America/New_York (e2e/playwright.config.ts).
 */
describe('meetingDescription for the e2e links', () => {
  it('is the worked example (zones NY, LA, Kolkata; viewer in New York)', () => {
    expect(meetingDescription(WORKED, WORKED_START_MS, provider, zoneNames).split('\n')).toEqual([
      'Monday, December 7',
      '',
      '10:00 am  EST · Eastern',
      '7:00 am  PST · Pacific',
      '8:30 pm  IST · India',
    ]);
  });

  it('is the viewer-day link (London 15:00 on 2026-12-14; viewer in New York)', () => {
    expect(
      meetingDescription(
        { ...LONDON_TOKYO, referenceZone: 'America/New_York' },
        Date.UTC(2026, 11, 14, 15, 0, 0),
        provider,
        zoneNames,
      ).split('\n'),
    ).toEqual([
      'Monday, December 14',
      '',
      '3:00 pm  GMT · Greenwich',
      '12:00 am  JST · Japan (next day)',
    ]);
  });
});
