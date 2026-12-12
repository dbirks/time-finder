import { describe, expect, it } from 'vitest';

import { answerLine } from './answer';
import { headline } from './headline';
import { scoreDay } from './find';
import type { ModelInput } from './types';
import { provider, zoneNames } from '../services';

/**
 * Worked example (Mon 7 Dec 2026, EST reference, plus PST and IST, 30 min).
 */
const EXAMPLE: ModelInput = {
  zones: [
    { id: 'est', timeZone: 'America/New_York', via: 'device' },
    { id: 'pst', timeZone: 'America/Los_Angeles', via: 'search' },
    { id: 'ist', timeZone: 'Asia/Kolkata', via: 'search' },
  ],
  date: '2026-12-07',
  durationMinutes: 30,
};

const NO_GOOD_TIME: ModelInput = {
  zones: [
    { id: 'pst', timeZone: 'America/Los_Angeles', via: 'device' },
    { id: 'gmt', timeZone: 'Europe/London', via: 'search' },
    { id: 'ist', timeZone: 'Asia/Kolkata', via: 'search' },
    { id: 'aedt', timeZone: 'Australia/Sydney', via: 'search' },
  ],
  date: '2026-12-07',
  durationMinutes: 60,
};

describe('answerLine (round 16, ADR-0018 item 3)', () => {
  it('worked example: 10:00 AM EST is rated best with no jump (inside top window)', () => {
    // Slot 40 = 10:00 AM EST = 15:00 UTC
    const res = answerLine(EXAMPLE, 40, provider, zoneNames);
    expect(res).toEqual({
      kind: 'rated',
      rating: 'best',
      range: '10:00\u201310:30 AM',
      code: 'EST',
      utcTitle: '15:00 UTC',
    });
    expect(res.kind === 'rated' && res.range).toContain('10:00');
    expect(res.kind === 'rated' && res.jump).toBeUndefined();
  });

  it('worked example: 8:30 PM EST (20:30) is rated ok with jump Best › to 10:00 AM', () => {
    // Slot 82 = 8:30 PM EST = Dec 8 01:30 UTC
    const res = answerLine(EXAMPLE, 82, provider, zoneNames);
    expect(res).toEqual({
      kind: 'rated',
      rating: 'ok',
      range: '8:30\u20139:00 PM',
      code: 'EST',
      jump: { label: 'Best \u203a', slot: 40 },
      utcTitle: '01:30 UTC',
    });
  });

  it('worked example: 3:00 AM EST (03:00) is out (EST 3:00 AM too early +1) with jump Best ›', () => {
    // Slot 12 = 3:00 AM EST = 08:00 UTC; EST is 3:00 AM (<7 AM), PST is 12:00 AM (<7 AM), IST is 1:30 PM.
    const res = answerLine(EXAMPLE, 12, provider, zoneNames);
    expect(res).toEqual({
      kind: 'out',
      code: 'EST',
      time: '3:00 AM',
      why: 'too early',
      more: 1,
      jump: { label: 'Best \u203a', slot: 40 },
      utcTitle: '08:00 UTC',
    });
  });

  it('worked example: picks the first out-of-hours zone in state order when EST is awake', () => {
    // Slot 36 = 9:00 AM EST: EST 9:00 AM (ok), PST 6:00 AM (too early), IST 7:30 PM (ok)
    expect(answerLine(EXAMPLE, 36, provider, zoneNames)).toEqual({
      kind: 'out',
      code: 'PST',
      time: '6:00 AM',
      why: 'too early',
      more: 0,
      jump: { label: 'Best \u203a', slot: 40 },
      utcTitle: '14:00 UTC',
    });
    // Slot 52 = 1:00 PM EST: EST 1:00 PM (ok), PST 10:00 AM (ok), IST 11:30 PM (too late)
    expect(answerLine(EXAMPLE, 52, provider, zoneNames)).toEqual({
      kind: 'out',
      code: 'IST',
      time: '11:30 PM',
      why: 'too late',
      more: 0,
      jump: { label: 'Best \u203a', slot: 40 },
      utcTitle: '18:00 UTC',
    });
  });

  it('treats a meeting whose end spills past 21:00 local as too late', () => {
    // Slot 83 = 8:45 PM EST: ends 9:15 PM EST (> 21:00). PST 5:45 PM, IST 7:15 AM.
    expect(answerLine(EXAMPLE, 83, provider, zoneNames)).toEqual({
      kind: 'out',
      code: 'EST',
      time: '8:45 PM',
      why: 'too late',
      more: 0,
      jump: { label: 'Best \u203a', slot: 40 },
      utcTitle: '01:45 UTC',
    });
  });

  it('omits jump whenever pick is inside the top window on a wider window', () => {
    const res = answerLine({ ...EXAMPLE, durationMinutes: 15 }, 41, provider, zoneNames);
    expect(res).toEqual({
      kind: 'rated',
      rating: 'best',
      range: '10:00\u201310:30 AM',
      code: 'EST',
      utcTitle: '15:15 UTC',
    });
  });

  it('returns need text for 0 zones, 1 zone, and unresolvable days', () => {
    expect(answerLine({ ...EXAMPLE, zones: [] }, 40, provider, zoneNames)).toEqual({
      kind: 'need',
      text: 'Add time zones to find a time',
    });
    expect(answerLine({ ...EXAMPLE, zones: [EXAMPLE.zones[0]!] }, 40, provider, zoneNames)).toEqual(
      {
        kind: 'need',
        text: 'Add one more zone to find a time',
      },
    );

    const badDate: ModelInput = { ...EXAMPLE, date: '2026-02-30' };
    expect(answerLine(badDate, 40, provider, zoneNames)).toEqual({
      kind: 'need',
      text: headline(badDate, provider, zoneNames, scoreDay(badDate, provider, zoneNames)).text,
    });

    const badZone: ModelInput = {
      ...EXAMPLE,
      zones: [EXAMPLE.zones[0]!, { id: 'bad', timeZone: 'Mars/Olympus', via: 'search' }],
    };
    expect(answerLine(badZone, 40, provider, zoneNames)).toEqual({
      kind: 'need',
      text: headline(badZone, provider, zoneNames, scoreDay(badZone, provider, zoneNames)).text,
    });
  });

  it('offers Least bad › jump when no works-windows exist, and hides it at the top group start', () => {
    // Top least-bad start is slot 0 (12:00 AM PST).
    // At 6:00 AM PST (slot 24): PST is 6:00 AM (too early), GMT 2:00 PM, IST 7:30 PM, AEDT 1:00 AM (too early).
    const away = answerLine(NO_GOOD_TIME, 24, provider, zoneNames);
    expect(away).toEqual({
      kind: 'out',
      code: 'PST',
      time: '6:00 AM',
      why: 'too early',
      more: 1,
      jump: { label: 'Least bad \u203a', slot: 0 },
      utcTitle: '14:00 UTC',
    });

    // At slot 0 (12:00 AM PST): already on the top least-bad start, so jump is omitted.
    const atTop = answerLine(NO_GOOD_TIME, 0, provider, zoneNames);
    expect(atTop).toEqual({
      kind: 'out',
      code: 'PST',
      time: '12:00 AM',
      why: 'too early',
      more: 0,
      utcTitle: '08:00 UTC',
    });
  });
});
