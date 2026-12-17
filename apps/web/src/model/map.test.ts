import { describe, expect, it } from 'vitest';
import { isoToMs } from '@time-finder/contracts';

import { isHalfSlot, mapAdded, mapSlices, slotAtLon, type MapSlice } from './map';
import type { ModelInput, ZoneNamesService } from './types';
import { provider, zoneNames } from '../services';

/**
 * The hit test's argument: the longitude in degrees (offsetMinutes / 4), the
 * same number as the angle a touch converts to (IST at +5:30 is 82.5°).
 */
const slotAtAngle = (lon: number, slots: readonly MapSlice[]): MapSlice | undefined =>
  slotAtLon(lon, slots);

const DECEMBER = isoToMs('2026-12-07T15:00:00Z'); // 10:00 am EST
const JUNE = isoToMs('2026-06-15T15:00:00Z');
const JULY = isoToMs('2026-07-07T15:00:00Z');

describe('map slots (handoff round 10, "The map")', () => {
  it("adds a slot for exactly the prototype's six half-hour zones", () => {
    const slices = mapSlices(DECEMBER, provider, zoneNames);
    const offsets = slices.map((s) => s.offsetMinutes);

    // The 24 whole-hour slices are still there, plus the half-hour ones.
    expect(offsets).toContain(-660);
    expect(offsets).toContain(720);
    expect(new Set(offsets).size).toBe(offsets.length);

    // Tehran, Kabul, Kolkata, Yangon, Adelaide, St John's (prototype EXTRA_ZONES).
    for (const offset of [210, 270, 330, 390, 630, -210]) {
      expect(offsets, `UTC${offset}`).toContain(offset);
    }
    // Zones outside the prototype's six get no slot of their own:
    expect(offsets).not.toContain(-570); // Pacific/Marquesas −9:30
    expect(offsets).not.toContain(570); // Australia/Darwin +9:30 in December
    expect(offsets).not.toContain(345); // Nepal +5:45
    expect(offsets).not.toContain(765); // Chatham +12:45

    const ist = slices.find((s) => s.offsetMinutes === 330)!;
    expect(ist.code).toBe('IST');
    expect(ist.name).toBe('India');
    expect(ist.zone).toBe('Asia/Kolkata');
    expect(isHalfSlot(330)).toBe(true);
    expect(isHalfSlot(300)).toBe(false);
  });

  it('follows the season: Newfoundland is −3:30 in December and −2:30 in July', () => {
    const winter = mapSlices(DECEMBER, provider, zoneNames);
    const summer = mapSlices(JULY, provider, zoneNames);
    expect(winter.map((s) => s.offsetMinutes)).toContain(-210);
    expect(summer.map((s) => s.offsetMinutes)).toContain(-150);
    expect(summer.find((s) => s.offsetMinutes === -150)?.name).toBe('Newfoundland');
  });

  it("keeps an added zone's own quarter-hour offset as a slot too", () => {
    const slices = mapSlices(DECEMBER, provider, zoneNames, ['Asia/Kathmandu']);
    const nepal = slices.find((s) => s.offsetMinutes === 345);
    expect(nepal?.code).toBe('NPT');
    expect(nepal?.zone).toBe('Asia/Kathmandu');
    // The whole-hour IST slot is unaffected.
    expect(slices.find((s) => s.offsetMinutes === 330)?.code).toBe('IST');
  });
});

describe('map hit test (slotAtLon)', () => {
  const winterSlots = mapSlices(DECEMBER, provider, zoneNames);
  const code = (lon: number): string | undefined => slotAtAngle(lon, winterSlots)?.code;

  it('picks IST across ±12 minutes of +5:30', () => {
    expect(code(82.5)).toBe('IST'); // exactly on the offset
    expect(code(80)).toBe('IST'); // 320 min, 10 min off
    expect(code(85)).toBe('IST'); // 340 min, 10 min off
  });

  it('falls back to the nearest whole hour outside the tolerance', () => {
    expect(code(76)).toBe('PKT'); // 304 min: 26 min from IST
    expect(code(79)).toBe('PKT'); // 316 min: 14 min from IST
    expect(code(87)).toBe('BST'); // 348 min: 18 min from IST
    expect(code(90)).toBe('BST');
  });

  it('picks Newfoundland on its half-hour offset', () => {
    expect(code(-52.5)).toBe('NST'); // −210 exactly
    expect(code(-50)).toBe('NST'); // −200 min, 10 min off
    expect(code(-47)).toBe('BRT'); // −188 min: nearest whole hour −180
    expect(code(-56)).toBe('AST'); // −224 min: nearest whole hour −240
  });

  it('wraps at the date line instead of falling off the ring', () => {
    expect(slotAtAngle(179, winterSlots)?.offsetMinutes).toBe(720);
    expect(slotAtAngle(-179, winterSlots)?.offsetMinutes).toBe(720);
    expect(slotAtAngle(181, winterSlots)?.offsetMinutes).toBe(720);
    expect(code(179)).toBe('PETT'); // ADR-0021: Asia/Kamchatka is UTC+12 in December
  });

  it('returns nothing only when no whole hour matches (never for a valid angle)', () => {
    for (let lon = -180; lon < 180; lon += 1) {
      expect(slotAtAngle(lon, winterSlots), `lon ${lon}`).toBeDefined();
    }
  });
});

describe('slice codes match the round-16 prototype (ADR-0021)', () => {
  const DEC_12 = isoToMs('2026-12-12T12:00:00Z');
  const JUL_1 = isoToMs('2026-07-01T12:00:00Z');

  /** Whole-hour slices in ascending offset order as [UTC hours, code, zone]. */
  const wholeCodes = (ms: number): [number, string, string | undefined][] =>
    mapSlices(ms, provider, zoneNames)
      .filter((s) => !isHalfSlot(s.offsetMinutes))
      .map((s) => [s.offsetMinutes / 60, s.code, s.zone]);

  it('labels the December slices the way the prototype does', () => {
    const codes = wholeCodes(DEC_12).map(([, code]) => code);
    // The prototype's own codes, read clockwise from the top (+12 → −11),
    // including 'PETT' for Asia/Kamchatka (ADR-0007 tier 2).
    expect(codes).toEqual([
      'SST',
      'HST',
      'AKST',
      'PST',
      'MST',
      'CST',
      'EST',
      'AST',
      'BRT',
      'FNT',
      'AZOT',
      'GMT',
      'CET',
      'EET',
      'TRT',
      'GST',
      'PKT',
      'BST',
      'ICT',
      'CST',
      'JST',
      'AEST',
      'AEDT',
      'PETT',
    ]);
    const zones = new Map(wholeCodes(DEC_12).map(([h, , zone]) => [h, zone]));
    expect(zones.get(12)).toBe('Asia/Kamchatka');
    expect(zones.get(11)).toBe('Australia/Sydney'); // AEDT, not the old NCT
    expect(zones.get(10)).toBe('Australia/Brisbane');
    expect(zones.get(7)).toBe('Asia/Bangkok'); // ICT, not the old WIB
    expect(zones.get(3)).toBe('Europe/Istanbul'); // TRT, not the old MSK
    expect(zones.get(2)).toBe('Europe/Athens'); // EET, not the old SAST
    expect(zones.get(-1)).toBe('Atlantic/Azores'); // AZOT, not the old CVT
  });

  it('crosses the DST boundary the way the prototype does in July', () => {
    const byHour = new Map(wholeCodes(JUL_1).map(([h, code, zone]) => [h, [code, zone]]));
    // Sydney is back on +10, so it represents AEST again and +11 falls to the
    // next catalogue zone (Noumea, which has no DST).
    expect(byHour.get(10)).toEqual(['AEST', 'Australia/Sydney']);
    expect(byHour.get(11)).toEqual(['NCT', 'Pacific/Noumea']);
    expect(byHour.get(1)).toEqual(['BST', 'Europe/London']);
    // The Azores are on AZOST (UTC+0), so -1 goes back to Cape Verde.
    expect(byHour.get(0)).toEqual(['AZOST', 'Atlantic/Azores']);
    expect(byHour.get(-1)).toEqual(['CVT', 'Atlantic/Cape_Verde']);
  });
});

const noRepresentativeNames: ZoneNamesService = {
  info: () => undefined,
  label: (zone) => ({ code: zone, name: zone, short: zone }),
  byCode: () => [],
  commonCode: () => null,
  representative: () => undefined,
  countries: () => [],
  country: () => undefined,
};

describe('every whole-hour slice is pickable all year (round 15/16)', () => {
  it('June 2026 UTC−9 (-540) resolves to a defined zone (Pacific/Gambier)', () => {
    const slices = mapSlices(JUNE, provider, zoneNames);
    const utcMinus9 = slices.find((s) => s.offsetMinutes === -540);
    expect(utcMinus9).toBeDefined();
    expect(utcMinus9?.zone).toBe('Pacific/Gambier');
  });

  it('falls back to Etc/GMT±N for whole-hour slices when the catalogue has no representative', () => {
    const slices = mapSlices(JUNE, provider, noRepresentativeNames);
    const wholeSlices = slices.filter((s) => !isHalfSlot(s.offsetMinutes));
    expect(wholeSlices).toHaveLength(24);
    for (const slice of wholeSlices) {
      expect(slice.zone).toBeDefined();
      expect(slice.zone?.startsWith('Etc/GMT')).toBe(true);
    }
    expect(wholeSlices.find((s) => s.offsetMinutes === -540)?.zone).toBe('Etc/GMT+9');
    expect(wholeSlices.find((s) => s.offsetMinutes === 0)?.zone).toBe('Etc/GMT');
    expect(wholeSlices.find((s) => s.offsetMinutes === 540)?.zone).toBe('Etc/GMT-9');
    // Half-hour slots are the prototype's six zones, which stay pickable even
    // when the catalogue has no representatives at all.
    const halfSlices = slices.filter((s) => isHalfSlot(s.offsetMinutes));
    expect(halfSlices.map((s) => s.zone).sort()).toEqual(
      [
        'America/St_Johns',
        'Asia/Kabul',
        'Asia/Kolkata',
        'Asia/Tehran',
        'Asia/Yangon',
        'Australia/Adelaide',
      ].sort(),
    );
  });
});

describe('fallback slice labels (round 19 fix #2)', () => {
  it('labels a slice with no catalogue representative as an offset, not a bare number', () => {
    const slices = mapSlices(JUNE, provider, noRepresentativeNames);
    const byOffset = new Map(slices.map((s) => [s.offsetMinutes, s]));
    const wholeSlices = slices.filter((s) => !isHalfSlot(s.offsetMinutes));
    const utcMinus9 = byOffset.get(-540)!;
    // The Unicode minus survives; the bare '−9' of round 16 does not.
    expect(utcMinus9.code).toBe('UTC\u22129');
    expect(utcMinus9.name).toBe('UTC\u22129');
    expect(byOffset.get(-660)?.code).toBe('UTC\u221211');
    // Zero offset reads as the meridian, never 'UTC+0' or '+0'.
    expect(byOffset.get(0)?.code).toBe('UTC');
    expect(byOffset.get(0)?.name).toBe('UTC');
    // Every fallback whole-hour slice reads as an offset and code/name agree.
    for (const slice of wholeSlices) {
      expect(slice.code.startsWith('UTC'), slice.code).toBe(true);
      expect(slice.name).toBe(slice.code);
    }
  });

  it('gives +13 the UTC prefix when the added zone is a fixed-offset fallback', () => {
    const slices = mapSlices(DECEMBER, provider, noRepresentativeNames, ['Etc/GMT-13']);
    const plus13 = slices.find((s) => s.offsetMinutes === 780);
    expect(plus13?.zone).toBe('Etc/GMT-13');
    expect(plus13?.code).toBe('UTC+13');
    expect(plus13?.name).toBe('UTC+13');
  });

  it('labels a catalogue zone with no tzdb or curated code as an offset too (ADR-0007 tier 2)', () => {
    const slices = mapSlices(JUNE, provider, zoneNames);
    const byOffset = new Map(slices.map((s) => [s.offsetMinutes, s]));
    // Pacific/Gambier has no abbreviation: the map showed a lone '−9' on the phone.
    expect(byOffset.get(-540)?.zone).toBe('Pacific/Gambier');
    expect(byOffset.get(-540)?.code).toBe('UTC\u22129');
    expect(byOffset.get(-540)?.name).toBe('Gambier');
    // A real code is untouched.
    expect(byOffset.get(-660)?.code).toBe('SST');
    expect(byOffset.get(330)?.code).toBe('IST');
  });
});

describe("only the prototype's six half-hour zones get a slot (handoff item 13)", () => {
  const WINTER = isoToMs('2026-12-07T15:00:00Z');
  const SUMMER = isoToMs('2026-07-01T15:00:00Z');

  /** [offset, code, representative zone] for the 30-minute slices, by offset. */
  const halfSlices = (ms: number): [number, string, string | undefined][] =>
    mapSlices(ms, provider, zoneNames)
      .filter((s) => isHalfSlot(s.offsetMinutes))
      .map((s) => [s.offsetMinutes, s.code, s.zone]);

  it('has exactly NST, IRST, AFT, IST, MMT and ACDT on 2026-12-07', () => {
    expect(halfSlices(WINTER)).toEqual([
      [-210, 'NST', 'America/St_Johns'],
      [210, 'IRST', 'Asia/Tehran'],
      // Kabul and Yangon are named by the curated code table (AFT, MMT).
      [270, 'AFT', 'Asia/Kabul'],
      [330, 'IST', 'Asia/Kolkata'],
      [390, 'MMT', 'Asia/Yangon'],
      [630, 'ACDT', 'Australia/Adelaide'],
    ]);
  });

  it('follows the season on 2026-07-01: NDT and Adelaide back on ACST', () => {
    expect(halfSlices(SUMMER)).toEqual([
      [-150, 'NDT', 'America/St_Johns'], // −3:30 becomes −2:30
      [210, 'IRST', 'Asia/Tehran'],
      [270, 'AFT', 'Asia/Kabul'],
      [330, 'IST', 'Asia/Kolkata'],
      [390, 'MMT', 'Asia/Yangon'],
      [570, 'ACST', 'Australia/Adelaide'],
    ]);
  });

  it('has no UTC−9:30 slot and no half-hour slice the map would leave blank', () => {
    for (const ms of [WINTER, SUMMER]) {
      const offsets = halfSlices(ms).map(([offset]) => offset);
      expect(offsets).not.toContain(-570); // Pacific/Marquesas is not a slot
      for (const [offset, code, zone] of halfSlices(ms)) {
        expect(zone, `offset ${offset}`).toBeDefined();
        expect(code, `offset ${offset}`).not.toBe('');
        // No half-hour zone is left out the way LABELLED_HALF_SLOTS did with IST.
        expect(code.startsWith('+')).toBe(false);
      }
    }
  });
});

describe('map added-zone badges (round 22: full am/pm time)', () => {
  const instant = isoToMs('2026-12-07T15:00:00Z');

  it('writes code + HH:MM am/pm for every added zone', () => {
    const state: ModelInput = {
      zones: [
        { id: 'est', timeZone: 'America/New_York', via: 'search' },
        { id: 'ist', timeZone: 'Asia/Kolkata', via: 'search' },
        { id: 'jst', timeZone: 'Asia/Tokyo', via: 'search' },
      ],
      date: '2026-12-07',
      durationMinutes: 30,
    };
    expect(mapAdded(state, instant, provider, zoneNames).map((a) => a.badge)).toEqual([
      'EST 10:00 am',
      'IST 8:30 pm',
      'JST 12:00 am',
    ]);
  });
});
