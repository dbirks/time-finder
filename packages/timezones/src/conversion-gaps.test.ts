/**
 * TEST_PLAN "P0 correctness gates" — absolute/local conversion fixtures and
 * DST-mismatch scenarios, asserted by name against the production provider.
 *
 * Expected values are hand-computed from the tz rules below (tzdb 2026f,
 * matching fixtures/tz-reference.json, which reference.test.ts already
 * iterates entry-by-entry); this file makes each TEST_PLAN bullet
 * individually traceable:
 *
 * - US DST: second Sunday of March 02:00 local -> first Sunday of November
 *   02:00 local (2027: Mar 14 / Nov 7; 2026: Mar 8 / Nov 1).
 * - EU DST: last Sunday of March 01:00 UTC -> last Sunday of October 01:00
 *   UTC (2027: Mar 28 / Oct 31).
 * - New Zealand: last Sunday of September 02:45 -> first Sunday of April
 *   03:30 local. Australia (except Lord Howe/Chatham): first Sunday of
 *   October 02:00 -> first Sunday of April 03:00 local. Lord Howe and
 *   Chatham follow the same dates with 30- and 45-minute DST shifts.
 * - Newfoundland Standard is -03:30, Newfoundland Daylight -02:30 (half-hour
 *   DST). Phoenix observes no DST (-07:00 year-round). Chatham is +12:45
 *   standard / +13:45 DST. Kiritimati is +14:00 year-round, Honolulu
 *   -10:00 year-round.
 */

import { describe, expect, it } from 'vitest';
import { createProvider } from './provider';

const provider = createProvider();
const ms = (iso: string): number => Date.parse(iso);

describe('TEST_PLAN: absolute/local conversion fixtures', () => {
  it('Pacific and Eastern in winter and summer', () => {
    // Northern winter: PST -08:00, EST -05:00.
    const la = provider.localFields('America/Los_Angeles', ms('2026-12-07T15:00:00Z'));
    expect({ h: la.hour, m: la.minute, off: la.offsetMinutes }).toEqual({
      h: 7,
      m: 0,
      off: -480, // 15:00Z - 8h = 07:00 PST
    });
    const ny = provider.localFields('America/New_York', ms('2026-12-07T15:00:00Z'));
    expect({ h: ny.hour, m: ny.minute, off: ny.offsetMinutes }).toEqual({
      h: 10,
      m: 0,
      off: -300, // 15:00Z - 5h = 10:00 EST
    });
    // Northern summer: PDT -07:00, EDT -04:00.
    const laSummer = provider.localFields('America/Los_Angeles', ms('2027-07-07T15:00:00Z'));
    expect({ h: laSummer.hour, off: laSummer.offsetMinutes }).toEqual({ h: 8, off: -420 });
    const nySummer = provider.localFields('America/New_York', ms('2027-07-07T15:00:00Z'));
    expect({ h: nySummer.hour, off: nySummer.offsetMinutes }).toEqual({ h: 11, off: -240 });
  });

  it('India is +05:30 in both seasons (no DST)', () => {
    for (const instant of ['2026-12-07T15:00:00Z', '2027-07-07T15:00:00Z']) {
      const lf = provider.localFields('Asia/Kolkata', ms(instant));
      expect({ h: lf.hour, m: lf.minute, off: lf.offsetMinutes, day: lf.day }).toEqual({
        h: 20,
        m: 30,
        off: 330, // 15:00Z + 5:30 = 20:30 IST
        day: 7,
      });
    }
  });

  it('Nepal is +05:45 (345 minutes)', () => {
    expect(provider.offsetMinutesAt('Asia/Kathmandu', ms('2026-12-07T15:00:00Z'))).toBe(345);
  });

  it('Newfoundland has half-hour offsets (-03:30 / -02:30)', () => {
    // Winter: NST -03:30 -> 15:00Z = 11:30 local.
    const winter = provider.localFields('America/St_Johns', ms('2026-12-07T15:00:00Z'));
    expect({ h: winter.hour, m: winter.minute, off: winter.offsetMinutes }).toEqual({
      h: 11,
      m: 30,
      off: -210,
    });
    // Summer: NDT -02:30 -> 15:00Z = 12:30 local.
    const summer = provider.localFields('America/St_Johns', ms('2027-07-07T15:00:00Z'));
    expect({ h: summer.hour, m: summer.minute, off: summer.offsetMinutes }).toEqual({
      h: 12,
      m: 30,
      off: -150,
    });
  });

  it('Chatham Islands: +12:45 standard, +13:45 DST, both cross UTC noon to the next day', () => {
    // Southern summer (DST, +13:45): 15:00Z + 13:45 = 04:45 next day.
    const dst = provider.localFields('Pacific/Chatham', ms('2026-12-07T15:00:00Z'));
    expect({
      y: dst.year,
      mo: dst.month,
      d: dst.day,
      h: dst.hour,
      m: dst.minute,
      off: dst.offsetMinutes,
    }).toEqual({ y: 2026, mo: 12, d: 8, h: 4, m: 45, off: 825 });
    // Southern winter (standard, +12:45): 15:00Z + 12:45 = 03:45 next day.
    const std = provider.localFields('Pacific/Chatham', ms('2027-07-07T15:00:00Z'));
    expect({
      y: std.year,
      mo: std.month,
      d: std.day,
      h: std.hour,
      m: std.minute,
      off: std.offsetMinutes,
    }).toEqual({ y: 2027, mo: 7, d: 8, h: 3, m: 45, off: 765 });
  });

  it('Phoenix never changes; Denver does (same instant, different local time)', () => {
    const phoenixWinter = provider.localFields('America/Phoenix', ms('2026-12-07T15:00:00Z'));
    const phoenixSummer = provider.localFields('America/Phoenix', ms('2027-07-07T15:00:00Z'));
    expect(phoenixWinter.offsetMinutes).toBe(-420);
    expect(phoenixSummer.offsetMinutes).toBe(-420); // MST year-round, no DST
    // Denver: MST -07:00 winter, MDT -06:00 summer.
    expect(provider.offsetMinutesAt('America/Denver', ms('2026-12-07T15:00:00Z'))).toBe(-420);
    expect(provider.offsetMinutesAt('America/Denver', ms('2027-07-07T15:00:00Z'))).toBe(-360);
    // In summer the same instant is 08:00 in Phoenix but 09:00 in Denver.
    expect(phoenixSummer.hour).toBe(8);
    expect(provider.localFields('America/Denver', ms('2027-07-07T15:00:00Z')).hour).toBe(9);
  });

  it('Kiritimati (+14:00) and Honolulu (-10:00) land on different local dates', () => {
    const instant = ms('2026-12-07T15:00:00Z');
    const kiri = provider.localFields('Pacific/Kiritimati', instant);
    const hon = provider.localFields('Pacific/Honolulu', instant);
    expect({
      y: kiri.year,
      mo: kiri.month,
      d: kiri.day,
      h: kiri.hour,
      off: kiri.offsetMinutes,
    }).toEqual(
      { y: 2026, mo: 12, d: 8, h: 5, off: 840 }, // next day
    );
    expect({ y: hon.year, mo: hon.month, d: hon.day, h: hon.hour, off: hon.offsetMinutes }).toEqual(
      { y: 2026, mo: 12, d: 7, h: 5, off: -600 }, // same day
    );
  });

  it('Lord Howe DST is a 30-minute shift: 01:45 occurs twice on 2027-04-04', () => {
    // DST ends 2027-04-04 02:00 DD -> 01:30; local 01:45 happens twice.
    const instants = provider.instantsForLocal('Australia/Lord_Howe', 2027, 4, 4, 1, 45);
    expect(instants.map((m) => new Date(m).toISOString())).toEqual([
      '2027-04-03T14:45:00.000Z', // first occurrence at +11:00 (DST)
      '2027-04-03T15:15:00.000Z', // second occurrence at +10:30 (standard)
    ]);
    expect(provider.offsetMinutesAt('Australia/Lord_Howe', instants[0]!)).toBe(660);
    expect(provider.offsetMinutesAt('Australia/Lord_Howe', instants[1]!)).toBe(630);
  });

  it('Samoa skipped 2011-12-30 (see provider.test.ts for the full case)', () => {
    // Cross-reference: provider.test.ts "Pacific/Apia 2011-12-30 is a
    // skipped date" asserts TzSkippedDateError and empty instantsForLocal.
    expect(provider.instantsForLocal('Pacific/Apia', 2011, 12, 30, 12, 0)).toEqual([]);
  });
});

describe('TEST_PLAN: DST mismatch and southern-hemisphere offsets', () => {
  it('Europe and US are out of phase in March 2027', () => {
    // US DST starts 2027-03-14 02:00 local (07:00Z Eastern, 10:00Z Pacific).
    // EU DST does not start until 2027-03-28, so at 10:30Z on 2027-03-14:
    // LA and NY are already on DST while London/Berlin are not.
    const instant = ms('2027-03-14T10:30:00Z');
    expect(provider.offsetMinutesAt('America/Los_Angeles', instant)).toBe(-420); // PDT
    expect(provider.offsetMinutesAt('America/New_York', instant)).toBe(-240); // EDT
    expect(provider.offsetMinutesAt('Europe/London', instant)).toBe(0); // still GMT
    expect(provider.offsetMinutesAt('Europe/Berlin', instant)).toBe(60); // still CET
    // A week later Europe flips while the US stays on DST.
    const later = ms('2027-03-29T10:30:00Z');
    expect(provider.offsetMinutesAt('Europe/London', later)).toBe(60); // BST
    expect(provider.offsetMinutesAt('Europe/Berlin', later)).toBe(120); // CEST
    expect(provider.offsetMinutesAt('America/New_York', later)).toBe(-240); // still EDT
  });

  it('southern-hemisphere zones flip against the northern hemisphere', () => {
    // Northern winter / southern summer (2026-12-07T15:00Z):
    const dec = ms('2026-12-07T15:00:00Z');
    expect(provider.offsetMinutesAt('Australia/Sydney', dec)).toBe(660); // AEDT +11:00
    expect(provider.offsetMinutesAt('Pacific/Auckland', dec)).toBe(780); // NZDT +13:00
    expect(provider.offsetMinutesAt('Africa/Johannesburg', dec)).toBe(120); // +02:00, no DST
    // Northern summer / southern winter (2027-07-07T15:00Z):
    const jul = ms('2027-07-07T15:00:00Z');
    expect(provider.offsetMinutesAt('Australia/Sydney', jul)).toBe(600); // AEST +10:00
    expect(provider.offsetMinutesAt('Pacific/Auckland', jul)).toBe(720); // NZST +12:00
    // Local dates roll over the UTC date line for the Pacific zones.
    expect(provider.localFields('Australia/Sydney', dec).day).toBe(8);
    expect(provider.localFields('Pacific/Auckland', jul).day).toBe(8);
  });
});
