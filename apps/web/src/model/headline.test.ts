import { describe, expect, it } from 'vitest';

import { headline, scoreDay } from './index';
import type { ModelInput } from './types';
import { provider, zoneNames } from '../services';

/**
 * Round-11 headlines (ADR-0016 item 3) against the worked example from
 * docs/SCHEDULER_SPEC / the handoff: Mon 7 Dec 2026, EST reference, plus
 * IST and PST, 30 minutes.
 */
const EXAMPLE: ModelInput = {
  zones: [
    { id: 'est', timeZone: 'America/New_York', via: 'device' },
    { id: 'ist', timeZone: 'Asia/Kolkata', via: 'search' },
    { id: 'pst', timeZone: 'America/Los_Angeles', via: 'search' },
  ],
  date: '2026-12-07',
  durationMinutes: 30,
};

/** A day where no start works for everyone: PST/GMT/IST/AEDT, 60 minutes. */
const NO_GOOD_TIME: ModelInput = {
  zones: [
    { id: 'pst', timeZone: 'America/Los_Angeles', via: 'search' },
    { id: 'gmt', timeZone: 'Europe/London', via: 'search' },
    { id: 'ist', timeZone: 'Asia/Kolkata', via: 'search' },
    { id: 'aedt', timeZone: 'Australia/Sydney', via: 'search' },
  ],
  date: '2026-12-07',
  durationMinutes: 60,
};

describe('headline (round 11)', () => {
  it('names the best candidate when no time is picked yet', () => {
    const score = scoreDay(EXAMPLE, provider, zoneNames);
    expect(headline(EXAMPLE, provider, zoneNames, score).text).toBe(
      '10:00 AM EST works for everyone',
    );
  });

  it('Best pick: "10:00 AM EST works for everyone"', () => {
    const score = scoreDay(EXAMPLE, provider, zoneNames);
    // Slot 40 = 10:00 AM EST, the engine's Best.
    expect(score.everyone[40]).toBe('best');
    expect(headline(EXAMPLE, provider, zoneNames, score, { startSlot: 40 }).text).toBe(
      '10:00 AM EST works for everyone',
    );
  });

  it('OK pick: "8:30 PM EST: everyone awake, nobody at work"', () => {
    const score = scoreDay(EXAMPLE, provider, zoneNames);
    // Slot 82 = 8:30 PM EST, the engine's OK.
    expect(score.everyone[82]).toBe('ok');
    expect(headline(EXAMPLE, provider, zoneNames, score, { startSlot: 82 }).text).toBe(
      '8:30 PM EST: everyone awake, nobody at work',
    );
  });

  it('bad pick while good times exist: "Someone\u2019s asleep at 3:00 AM. Try 10:00 AM"', () => {
    const score = scoreDay(EXAMPLE, provider, zoneNames);
    // Slot 12 = 3:00 AM EST: PST is asleep, 10:00 AM EST is the Best.
    expect(score.everyone[12]).toBe('none');
    expect(headline(EXAMPLE, provider, zoneNames, score, { startSlot: 12 }).text).toBe(
      'Someone\u2019s asleep at 3:00 AM. Try 10:00 AM',
    );
  });

  it('nothing works: least-bad group up front, remaining groups and total outside in hours', () => {
    const score = scoreDay(NO_GOOD_TIME, provider, zoneNames);
    expect(score.best).toHaveLength(0);
    const h = headline(NO_GOOD_TIME, provider, zoneNames, score, { startSlot: 40 });
    expect(h.text).toBe('No great time. Least bad: around 12:00 AM PST');
    // 12:00 PM and 6:00 PM tie with 12:00 AM at 60 min outside; both get an
    // "Or around" row (windows.ts caps at three groups).
    expect(h.sub).toBe(
      'Or around 12:00 PM PST, or 6:00 PM PST. ' +
        'Everyone stays between 7 AM and 9 PM except for 1 hour in total, added up across everyone.',
    );
  });

  it('the sub-line only appears in the nothing-works case', () => {
    const score = scoreDay(EXAMPLE, provider, zoneNames);
    expect(headline(EXAMPLE, provider, zoneNames, score, { startSlot: 40 }).sub).toBeUndefined();
  });
});

describe('headline with viewerZone (round 13, ADR-0017 item 3)', () => {
  it('America/New_York viewer: Best, OK, bad pick, and least-bad', () => {
    const score = scoreDay(EXAMPLE, provider, zoneNames);
    expect(headline(EXAMPLE, provider, zoneNames, score, undefined, 'America/New_York').text).toBe(
      '10:00 AM Eastern (EST) looks like the best time',
    );
    expect(
      headline(EXAMPLE, provider, zoneNames, score, { startSlot: 40 }, 'America/New_York').text,
    ).toBe('10:00 AM Eastern (EST) looks like the best time');
    expect(
      headline(EXAMPLE, provider, zoneNames, score, { startSlot: 82 }, 'America/New_York').text,
    ).toBe('8:30 PM Eastern (EST) works: everyone awake, nobody at work');
    expect(
      headline(EXAMPLE, provider, zoneNames, score, { startSlot: 12 }, 'America/New_York').text,
    ).toBe('Someone\u2019s asleep at 3:00 AM. Try 10:00 AM');

    const badScore = scoreDay(NO_GOOD_TIME, provider, zoneNames);
    const badH = headline(
      NO_GOOD_TIME,
      provider,
      zoneNames,
      badScore,
      { startSlot: 40 },
      'America/New_York',
    );
    expect(badH.text).toBe('No great time. Least bad: around 3:00 AM Eastern (EST)');
    expect(badH.sub).toBe(
      'Or around 3:00 PM Eastern (EST), or 9:00 PM Eastern (EST). ' +
        'Everyone stays between 7 AM and 9 PM except for 1 hour in total, added up across everyone.',
    );
  });

  it('Asia/Kolkata viewer: Best, OK, bad pick, and least-bad', () => {
    const score = scoreDay(EXAMPLE, provider, zoneNames);
    expect(headline(EXAMPLE, provider, zoneNames, score, undefined, 'Asia/Kolkata').text).toBe(
      '8:30 PM India (IST) looks like the best time',
    );
    expect(
      headline(EXAMPLE, provider, zoneNames, score, { startSlot: 40 }, 'Asia/Kolkata').text,
    ).toBe('8:30 PM India (IST) looks like the best time');
    expect(
      headline(EXAMPLE, provider, zoneNames, score, { startSlot: 82 }, 'Asia/Kolkata').text,
    ).toBe('7:00 AM India (IST) works: everyone awake, nobody at work');
    expect(
      headline(EXAMPLE, provider, zoneNames, score, { startSlot: 12 }, 'Asia/Kolkata').text,
    ).toBe('Someone\u2019s asleep at 1:30 PM. Try 8:30 PM');

    const badScore = scoreDay(NO_GOOD_TIME, provider, zoneNames);
    const badH = headline(
      NO_GOOD_TIME,
      provider,
      zoneNames,
      badScore,
      { startSlot: 40 },
      'Asia/Kolkata',
    );
    expect(badH.text).toBe('No great time. Least bad: around 1:30 PM India (IST)');
    expect(badH.sub).toBe(
      'Or around 1:30 AM India (IST), or 7:30 AM India (IST). ' +
        'Everyone stays between 7 AM and 9 PM except for 1 hour in total, added up across everyone.',
    );
  });

  it('Europe/Berlin viewer strips "Standard Time" to "Central European (CET)"', () => {
    const score = scoreDay(EXAMPLE, provider, zoneNames);
    expect(headline(EXAMPLE, provider, zoneNames, score, undefined, 'Europe/Berlin').text).toBe(
      '4:00 PM Central European (CET) looks like the best time',
    );
  });
});
