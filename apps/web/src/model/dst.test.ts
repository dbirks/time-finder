/**
 * DST / odd-offset edge cases for the web model (docs/TEST_PLAN.md "P0
 * correctness gates": gap/fold, reference day length 23/25, US-EU March
 * mismatch, :30/:45 offsets, cross-date zones). Every expectation is an actual
 * instant or wall time, cross-checked against an independent tzdb 2026f
 * (`python3 -c "from zoneinfo import …"`) rather than a snapshot.
 *
 * Axis rule under test (see the header of day.ts): the visible axis is a fixed
 * 96 quarter-hour slots of *elapsed* time from the anchor day's first instant —
 * DayBars draws exactly 24 hour pills and clamps the handle to slot 96 — so a
 * 23-hour day leaves the axis' last hour outside the reference day and a
 * 25-hour day keeps its final hour off-scale. Labels are what skip/repeat.
 */

import { describe, expect, it } from 'vitest';
import { isoToMs } from '@time-finder/contracts';
import {
  AXIS_SLOTS,
  barRows,
  dayAxisLabels,
  headline,
  mapSlices,
  maxSelectableSlot,
  refDay,
  resolveRefDay,
  scoreDay,
  type ModelInput,
} from './index';
import { isDstAt } from './labels';
import { provider, zoneNames } from '../services';

const SLOT_MS = 15 * 60 * 1000;

function state(zones: string[], date: string, durationMinutes = 30): ModelInput {
  return {
    zones: zones.map((timeZone, i) => ({ id: `z${i}`, timeZone, via: 'search' as const })),
    date,
    durationMinutes,
  };
}

/** LA anchor + fixed Europe/London partner, so only DST moves the answer. */
const SPRING = state(['America/Los_Angeles', 'Europe/London'], '2027-03-14');
const FALL = state(['America/Los_Angeles', 'Europe/London'], '2027-11-07');

const textAt = (labels: { slot: number; text: string }[], slot: number): string | undefined =>
  labels.find((l) => l.slot === slot)?.text;

/** Map slices at an instant, with date-line zones added as zones. */
function mapSlicesAt(ms: number): ReturnType<typeof mapSlices> {
  return mapSlices(ms, provider, zoneNames, [
    'Pacific/Kiritimati',
    'Pacific/Tongatapu',
    'Etc/GMT+12',
    'Pacific/Honolulu',
  ]);
}

describe('reference day length comes from real transitions', () => {
  it('America/Los_Angeles 2027-03-14 is a 23-hour day', () => {
    const day = refDay(SPRING, provider);
    expect(day.startMs).toBe(isoToMs('2027-03-14T08:00:00Z')); // 00:00 PST
    expect(day.endMs).toBe(isoToMs('2027-03-15T07:00:00Z')); // 00:00 PDT next day
    expect(day.slots).toBe(92);
    expect(day.hours).toBe(23);
    expect(day.dstNote).toMatch(/23 hours/);
  });

  it('America/Los_Angeles 2027-11-07 is a 25-hour day', () => {
    const day = refDay(FALL, provider);
    expect(day.startMs).toBe(isoToMs('2027-11-07T07:00:00Z')); // 00:00 PDT
    expect(day.endMs).toBe(isoToMs('2027-11-08T08:00:00Z')); // 00:00 PST next day
    expect(day.slots).toBe(100);
    expect(day.hours).toBe(25);
    expect(day.dstNote).toMatch(/25 hours/);
    expect(day.dstNote).toMatch(/off-scale/);
  });

  it('Pacific/Chatham 2027-04-04 folds +13:45 back to +12:45 (25 h)', () => {
    const day = refDay(state(['Pacific/Chatham', 'Australia/Lord_Howe'], '2027-04-04'), provider);
    expect(day.startMs).toBe(isoToMs('2027-04-03T10:15:00Z')); // :45 offsets included
    expect(day.endMs).toBe(isoToMs('2027-04-04T11:15:00Z'));
    expect(day.hours).toBe(25);
  });

  it('the real day caps the handle, not 1440 − duration', () => {
    // 30-minute meeting (2 slots): the 23-hour day ends at slot 92.
    expect(maxSelectableSlot(refDay(SPRING, provider), 2)).toBe(90);
    expect(maxSelectableSlot(refDay(FALL, provider), 2)).toBe(94); // 100 capped to 96
    expect(maxSelectableSlot(refDay(state(['Europe/Berlin'], '2027-06-01'), provider), 2)).toBe(94);
  });

  it('Australia/Lord_Howe 2027-04-04 has a 30-minute DST day (24.5 h)', () => {
    const day = refDay(state(['Australia/Lord_Howe', 'Pacific/Chatham'], '2027-04-04'), provider);
    expect(day.startMs).toBe(isoToMs('2027-04-03T13:00:00Z')); // 00:00 +11
    expect(day.endMs).toBe(isoToMs('2027-04-04T13:30:00Z')); // 00:00 +10:30
    expect(day.slots).toBe(98);
    expect(day.hours).toBe(24.5);
  });
});

describe('bar rows sample the offset per instant', () => {
  it('spring-forward anchor row: 02:00 never exists, day ends at slot 92', () => {
    const rows = barRows(SPRING, provider, zoneNames, 40);
    const la = rows[0]!.localHours;
    expect(la[0]).toBe(0); // 00:00 PST
    expect(la[7]).toBe(1.75); // 01:45 PST
    expect(la[8]).toBe(3); // 03:00 PDT — the 15-minute step lands past the gap
    expect(la[92]).toBe(24); // next local midnight: the day is over
    expect(la[96]).toBe(25); // last axis slot is one hour into the next day
    expect(rows[0]!.localHours).toHaveLength(97);
  });

  it('the anchor row and its partner disagree per instant, not per day', () => {
    const rows = barRows(SPRING, provider, zoneNames, 40);
    const london = rows[1]!.localHours;
    expect(london[0]).toBe(8); // 08:00Z = 08:00 GMT (UK DST has not started)
    expect(london[8]).toBe(10); // +8:00 all day: no transition in London
    expect(london[40]).toBe(18);
    // Same two rows, selected instant moved to the other side of the transition:
    expect(barRows(SPRING, provider, zoneNames, 4)[0]!.offsetLabel).toBe('UTC\u22128');
    expect(barRows(SPRING, provider, zoneNames, 4)[0]!.code).toBe('PST');
    expect(barRows(SPRING, provider, zoneNames, 8)[0]!.offsetLabel).toBe('UTC\u22127');
    expect(barRows(SPRING, provider, zoneNames, 8)[0]!.code).toBe('PDT');
    expect(barRows(SPRING, provider, zoneNames, 8)[0]!.endLabel).toBe('3:00 AM');
  });

  it('fall-back anchor row steps backwards once instead of jumping 24 h', () => {
    const la = barRows(FALL, provider, zoneNames, 40)[0]!.localHours;
    expect(la[7]).toBe(1.75); // 01:45 PDT
    expect(la[8]).toBe(1); // 01:00 PST — the fold, drawn where it happens
    expect(la[40]).toBe(9); // 10:00 elapsed is 09:00 wall after the fold
    expect(la[96]).toBe(23); // the day's 25th hour is off the axis
    expect(Math.max(...la)).toBeLessThanOrEqual(24);
  });

  it('the folded hour keeps both of its codes (PDT then PST)', () => {
    expect(barRows(FALL, provider, zoneNames, 4)[0]!.code).toBe('PDT');
    expect(barRows(FALL, provider, zoneNames, 4)[0]!.offsetLabel).toBe('UTC\u22127');
    expect(barRows(FALL, provider, zoneNames, 8)[0]!.code).toBe('PST');
    expect(barRows(FALL, provider, zoneNames, 8)[0]!.offsetLabel).toBe('UTC\u22128');
    expect(barRows(FALL, provider, zoneNames, 4)[0]!.endLabel).toBe('1:00 AM');
    expect(barRows(FALL, provider, zoneNames, 8)[0]!.endLabel).toBe('1:00 AM');
  });
});

describe('axis labels skip or repeat the anchor hour', () => {
  it('spring-forward day has no 3a tick and shows 1a→3a at the transition', () => {
    const labels = dayAxisLabels(SPRING, provider);
    expect(textAt(labels, 8)).toBe('1a\u21923a');
    expect(textAt(labels, 12)).toBe('4a'); // 3 elapsed hours = 4 wall hours
    expect(labels.map((l) => l.text)).not.toContain('3a');
    expect(textAt(labels, 96)).toBe('1a'); // the axis overshoots the 23-hour day
  });

  it('fall-back day repeats 1a and ends at 11p', () => {
    const labels = dayAxisLabels(FALL, provider);
    expect(textAt(labels, 8)).toBe('1a\u21921a');
    expect(textAt(labels, 12)).toBe('2a');
    expect(textAt(labels, 96)).toBe('11p');
    expect(labels.filter((l) => l.text === '1a')).toHaveLength(0); // only as 1a→1a
  });

  it('a normal day keeps the prototype labels', () => {
    const labels = dayAxisLabels(state(['Europe/Berlin'], '2027-06-01'), provider);
    expect(labels).toEqual([
      { slot: 0, text: 'midnight' },
      { slot: 12, text: '3a' },
      { slot: 24, text: '6a' },
      { slot: 36, text: '9a' },
      { slot: 48, text: 'noon' },
      { slot: 60, text: '3p' },
      { slot: 72, text: '6p' },
      { slot: 84, text: '9p' },
      { slot: 96, text: 'midnight' },
    ]);
  });

  it('Lord Howe labels land on :30 after its 30-minute shift', () => {
    const labels = dayAxisLabels(state(['Australia/Lord_Howe'], '2027-04-04'), provider);
    expect(textAt(labels, 8)).toBe('1a\u21921a');
    expect(textAt(labels, 12)).toBe('2:30a');
    expect(textAt(labels, 96)).toBe('11:30p');
  });
});

describe('headline and brackets on a DST day (partner Europe/London)', () => {
  it('23-hour day: window and headline shift by the lost hour', () => {
    const day = refDay(SPRING, provider);
    const score = scoreDay(SPRING, provider, zoneNames);
    expect(score.issue).toBeUndefined();
    expect(score.offAxisStarts).toBe(0);
    // Shared work hours are LA 09:00–17:00 PDT vs London 09:00–17:00 GMT; the
    // whole eligible run ends at London 21:00 = LA 14:00 PDT = slot 52.
    expect(score.windows).toEqual([{ startSlot: 24, endSlot: 52, kind: 'best' }]);
    expect(score.best[0]).toEqual({
      startSlot: 32,
      kind: 'best',
      title: '9:00 AM PDT',
      detail: 'Everyone awake · all 2 at work',
    });
    // Slot 32 is 8 elapsed hours after PST midnight = 09:00 wall after the gap.
    expect(isoToMs(score.result.candidates[0]!.start)).toBe(day.startMs + 32 * SLOT_MS);
    expect(score.result.candidates[0]!.start).toBe('2027-03-14T16:00:00Z');
    expect(headline(SPRING, provider, zoneNames, score).text).toBe(
      '9:00 AM PDT works for everyone',
    );
  });

  it('23-hour day: the everyone row is 96 long and empty past the real day end', () => {
    const { everyone } = scoreDay(SPRING, provider, zoneNames);
    expect(everyone).toHaveLength(AXIS_SLOTS);
    expect(everyone[24]).toBe('best'); // 07:00 PDT (London 15:00 GMT, at work)
    expect(everyone[23]).toBe('none'); // 06:00 PDT — somebody is asleep
    for (let slot = 92; slot < AXIS_SLOTS; slot++) {
      expect(everyone[slot]).toBe('none'); // those instants are the next local day
    }
  });

  it('25-hour day: fold-correct headline, window inside the axis', () => {
    const day = refDay(FALL, provider);
    const score = scoreDay(FALL, provider, zoneNames);
    expect(score.windows).toEqual([{ startSlot: 32, endSlot: 56, kind: 'best' }]);
    // 8:45 AM PST beats 9:00: it still has London inside 09–17 GMT and needs
    // less stretch overall (SCHEDULER_SPEC comparator, max stretch first).
    expect(score.best[0]!.title).toBe('8:45 AM PST');
    expect(isoToMs(score.result.candidates[0]!.start)).toBe(day.startMs + 39 * SLOT_MS);
    expect(score.result.candidates[0]!.start).toBe('2027-11-07T16:45:00Z');
    expect(headline(FALL, provider, zoneNames, score).text).toBe('8:45 AM PST works for everyone');
    expect(score.everyone).toHaveLength(AXIS_SLOTS);
    expect(score.offAxisStarts).toBe(0);
    for (const window of score.windows) {
      expect(window.startSlot).toBeGreaterThanOrEqual(0);
      expect(window.endSlot).toBeLessThanOrEqual(AXIS_SLOTS);
    }
    for (const item of score.best) {
      expect(item.startSlot).toBeGreaterThanOrEqual(0);
      expect(item.startSlot).toBeLessThan(AXIS_SLOTS);
    }
  });

  it('the folded 1 AM is asleep at both occurrences; the morning shifts by an hour', () => {
    const score = scoreDay(FALL, provider, zoneNames);
    expect(score.everyone[4]).toBe('none'); // 01:00 PDT — asleep
    expect(score.everyone[8]).toBe('none'); // 01:00 PST — asleep again
    expect(score.everyone[31]).toBe('none'); // 06:45 PST
    expect(score.everyone[32]).toBe('best'); // 07:00 PST = 16:00 GMT, London at work
    // The run's end (slot 56 = 14 elapsed hours = 21:00 GMT) is London's
    // acceptable end, one wall hour later than the same bracket on 14 March.
    expect(score.windows[0]!.endSlot).toBe(56);
  });
});

describe('US/EU DST mismatch: 2027-03-21 New York vs Berlin', () => {
  const us = state(['America/New_York', 'Europe/Berlin'], '2027-03-21');
  const noon = isoToMs('2027-03-21T12:00:00Z');

  it('the US is already on summer time while the EU is not (5 h apart)', () => {
    expect(isDstAt(zoneNames, provider, 'America/New_York', noon)).toBe(true);
    expect(isDstAt(zoneNames, provider, 'Europe/Berlin', noon)).toBe(false);
    expect(provider.offsetMinutesAt('America/New_York', noon)).toBe(-240);
    expect(provider.offsetMinutesAt('Europe/Berlin', noon)).toBe(60);
    const rows = barRows(us, provider, zoneNames, 0);
    expect(rows[0]!.code).toBe('EDT');
    expect(rows[1]!.code).toBe('CET');
    expect(rows[1]!.offsetLabel).toBe('UTC+1');
    expect(rows[1]!.localHours[0]).toBe(5); // 00:00 EDT = 05:00 CET, not 06:00
    expect(barRows(us, provider, zoneNames, 40)[1]!.endLabel).toBe('3:00 PM');
  });

  it('shared work window is 09:00–12:00 EDT and closes at Berlin 21:00', () => {
    const score = scoreDay(us, provider, zoneNames);
    expect(score.best[0]!.title).toBe('9:00 AM EDT');
    expect(score.result.candidates[0]!.start).toBe('2027-03-21T13:00:00Z');
    const berlin = score.result.candidates[0]!.impacts[1]!;
    expect(berlin.localStart).toBe('2027-03-21T14:00');
    expect(berlin.startOffset).toBe('+01:00');
    expect(score.windows).toEqual([{ startSlot: 28, endSlot: 64, kind: 'best' }]);
    expect(score.everyone[63]).toBe('best'); // 15:15 EDT = 20:15 CET, ends 21:00
    expect(score.everyone[64]).toBe('none'); // with a 6-hour gap this would be open
  });
});

describe('half- and quarter-hour offsets stay exact', () => {
  const ktm = state(['Asia/Kathmandu', 'America/St_Johns'], '2027-06-01');

  it('a +05:45 day starts at :15 past the hour in UTC', () => {
    const day = refDay(ktm, provider);
    expect(day.startMs).toBe(isoToMs('2027-05-31T18:15:00Z'));
    expect(day.slots).toBe(96);
    const rows = barRows(ktm, provider, zoneNames, 0);
    expect(rows[0]!.offsetLabel).toBe('UTC+5:45');
    expect(rows[0]!.localHours[0]).toBe(0);
    expect(rows[1]!.code).toBe('NDT');
    expect(rows[1]!.offsetLabel).toBe('UTC\u22122:30');
    expect(rows[1]!.localHours[0]).toBe(15.75); // 15:45 the previous day, not 15:30
    expect(rows[1]!.localDate).toBe('2027-05-31');
    expect(rows[1]!.dateDiffersFromAnchor).toBe(true);
  });

  it('each block is coloured from that instant, including the :45 → :30 shift', () => {
    const rows = barRows(ktm, provider, zoneNames, 40);
    const sjt = rows[1]!;
    expect(sjt.localHours[40]).toBe(25.75); // 01:45 on the next local day
    expect(sjt.endLabel).toBe('1:45 AM'); // 15:45 + 10 h
    expect(sjt.localDate).toBe('2027-06-01'); // the row crossed midnight
    expect(sjt.dateDiffersFromAnchor).toBe(false);
    expect(rows[0]!.endLabel).toBe('10:00 AM');
  });

  it('Chatham folds an hour and Lord Howe folds half an hour on the same day', () => {
    const cht = state(['Pacific/Chatham', 'Australia/Lord_Howe'], '2027-04-04');
    const rows = barRows(cht, provider, zoneNames, 40);
    const chatham = rows[0]!;
    const howe = rows[1]!;
    expect(chatham.localHours[14]).toBe(3.5); // 03:30 +13:45
    expect(chatham.localHours[15]).toBe(2.75); // 02:45 +12:45 — one hour back
    expect(chatham.offsetLabel).toBe('UTC+12:45'); // at the selected instant
    expect(barRows(cht, provider, zoneNames, 0)[0]!.offsetLabel).toBe('UTC+13:45');
    expect(howe.offsetLabel).toBe('UTC+10:30');
    expect(barRows(cht, provider, zoneNames, 0)[1]!.offsetLabel).toBe('UTC+11');
    expect(howe.localHours[18]).toBe(25.75); // 01:45 +11 on the next local day
    expect(howe.localHours[19]).toBe(25.5); // 01:30 +10:30 — 30 minutes back
    expect(howe.localHours[0]).toBe(21.25); // 21:15 on the anchor's previous day
  });
});

describe('date line: same instant, different local dates', () => {
  const dl = state(['Pacific/Kiritimati', 'Pacific/Honolulu'], '2027-06-01');

  it('Kiritimati (+14) and Honolulu (−10) share the clock and not the calendar', () => {
    const rows = barRows(dl, provider, zoneNames, 0);
    expect(rows[0]!.localHours[0]).toBe(0);
    expect(rows[1]!.localHours[0]).toBe(0); // 24 hours apart, same wall clock
    expect(rows[0]!.localDate).toBe('2027-06-01');
    expect(rows[0]!.dateLabel).toBe('Tue 1 Jun');
    expect(rows[1]!.localDate).toBe('2027-05-31');
    expect(rows[1]!.dateLabel).toBe('Mon 31 May');
    expect(rows[1]!.dateDiffersFromAnchor).toBe(true);
    expect(headline(dl, provider, zoneNames, scoreDay(dl, provider, zoneNames)).text).toMatch(
      // Kiritimati has no tzdb or curated code: the headline uses the
      // short-offset fallback code (ADR-0007), '+14'.
      /\+14/,
    );
  });

  it('the map emits +13/+14/−12 slices when added, on top of the 24 base wedges −11…+12', () => {
    const day = refDay(dl, provider);
    const slices = mapSlicesAt(day.startMs + 40 * SLOT_MS);
    const offsets = slices.map((s) => s.offsetMinutes);
    expect(offsets).toContain(840); // +14 Kiritimati
    expect(offsets).toContain(-720); // −12 Baker Island
    expect(offsets).toContain(780); // +13
    expect(offsets).toContain(-600); // −10 Honolulu
    expect(new Set(offsets).size).toBe(offsets.length);
  });
});

describe('model edge states (no uncaught throws)', () => {
  const far = state(['Europe/Berlin', 'America/New_York'], '2041-06-01');

  it('a date past the pinned tzdb range is an error state, not an exception', () => {
    expect(() => refDay(far, provider)).toThrow(RangeError);
    const resolved = resolveRefDay(far, provider);
    expect(resolved.ok).toBe(false);
    const score = scoreDay(far, provider, zoneNames);
    expect(score.issue?.code).toBe('out_of_range');
    expect(score.everyone).toHaveLength(AXIS_SLOTS);
    expect(score.everyone.every((k) => k === 'none')).toBe(true);
    expect(score.windows).toEqual([]);
    expect(score.best).toEqual([]);
    expect(score.result.status).toBe('no_eligible_slots');
    expect(barRows(far, provider, zoneNames, 40)).toEqual([]);
    expect(dayAxisLabels(far, provider)).toEqual([]);
    expect(headline(far, provider, zoneNames, score).text).toMatch(/outside the supported range/);
  });

  it('a civil date the anchor zone skipped is reported', () => {
    const apia = state(['Pacific/Apia', 'Pacific/Honolulu'], '2011-12-30');
    const score = scoreDay(apia, provider, zoneNames);
    expect(score.issue?.code).toBe('skipped_date');
    expect(headline(apia, provider, zoneNames, score).text).toContain('does not exist');
    expect(score.windows).toEqual([]);
  });

  it('an unknown zone and a malformed date are issues too', () => {
    for (const [date, zones, code] of [
      ['2027-06-01', ['Mars/Olympus_Mons'], 'unknown_zone'],
      ['2027-13-45', ['Europe/Berlin'], 'invalid_date'],
      ['2027-02-30', ['Europe/Berlin'], 'invalid_date'],
      ['not-a-date', ['Europe/Berlin'], 'invalid_date'],
    ] as [string, string[], string][]) {
      const score = scoreDay(state(zones, date), provider, zoneNames);
      expect(score.issue?.code).toBe(code);
    }
  });

  it('zero or one zone gives no bars windows and a guiding headline', () => {
    const none = state([], '2027-06-01');
    const noneScore = scoreDay(none, provider, zoneNames);
    expect(noneScore.issue?.code).toBe('no_zones');
    expect(noneScore.windows).toEqual([]);
    expect(noneScore.best).toEqual([]);
    expect(barRows(none, provider, zoneNames, 0)).toEqual([]);
    expect(headline(none, provider, zoneNames, noneScore).text).toBe('Add everyone’s time zones');

    const one = state(['Europe/Berlin'], '2027-06-01');
    const oneScore = scoreDay(one, provider, zoneNames);
    expect(oneScore.issue?.code).toBe('too_few_zones');
    expect(oneScore.windows).toEqual([]);
    expect(oneScore.best).toEqual([]);
    expect(oneScore.everyone.every((k) => k === 'none')).toBe(true);
    expect(headline(one, provider, zoneNames, oneScore).text).toBe(
      'Add one more time zone to find a shared time',
    );
    // The row still exists: chips, map badges and the end label work with one zone.
    expect(barRows(one, provider, zoneNames, 40)[0]!.offsetLabel).toBe('UTC+2');
  });

  it('a non-DST day is still exactly 96 slots (worked example day)', () => {
    const worked = state(['America/New_York', 'Asia/Kolkata', 'America/Los_Angeles'], '2026-12-07');
    const day = refDay(worked, provider);
    expect(day.slots).toBe(96);
    expect(day.dstNote).toBeUndefined();
    const score = scoreDay({ ...worked, durationMinutes: 15 }, provider, zoneNames);
    expect(score.best.map((b) => [b.title, b.kind])).toEqual([
      ['10:00 AM EST', 'best'],
      ['10:15 AM EST', 'best'],
      ['8:30 PM EST', 'ok'],
      ['8:45 PM EST', 'ok'],
    ]);
  });
});
