import { describe, expect, it } from 'vitest';

import {
  barGeom,
  bestKindIn,
  clampStart,
  frameRange,
  hourLabel,
  localMarkSlot,
  runsOf,
  slotTimeLabel,
  slotToX,
  snapStart,
  xToSlot,
} from './geometry';

describe('barGeom', () => {
  it('uses the desktop 1000px viewBox with a 130px label gutter', () => {
    expect(barGeom({})).toEqual({ W: 1000, LW: 130, EW: 112 });
  });

  it('narrows the gutter when compact', () => {
    expect(barGeom({ compact: true })).toEqual({ W: 1000, LW: 92, EW: 92 });
  });

  it('drops to the phone layout below 700px (round-9 380 viewBox)', () => {
    expect(barGeom({ phone: true, compact: true })).toEqual({ W: 380, LW: 50, EW: 6 });
  });
});

describe('slot <-> x', () => {
  const g = barGeom({});
  const span = g.W - g.LW - g.EW;

  it('maps midnight to the left gutter edge and noon to the middle', () => {
    expect(slotToX(0, g)).toBeCloseTo(130);
    expect(slotToX(48, g)).toBeCloseTo(130 + span / 2);
    expect(slotToX(96, g)).toBeCloseTo(1000 - 112);
  });

  it('round-trips slot -> x -> slot', () => {
    for (const slot of [0, 7, 40, 48, 82, 96]) {
      expect(xToSlot(slotToX(slot, g), g)).toBeCloseTo(slot, 6);
    }
  });

  it('is linear in hours (one hour = a quarter of the span)', () => {
    expect(slotToX(4, g) - slotToX(0, g)).toBeCloseTo(span / 24);
  });

  it('round-trips with the phone geometry too', () => {
    const p = barGeom({ phone: true, compact: true });
    expect(xToSlot(slotToX(40, p), p)).toBeCloseTo(40, 6);
  });
});

describe('snapping', () => {
  it('defaults to the hour grid (round 11: the handle never leaves the block grid)', () => {
    expect(snapStart(40.4, 2)).toBe(40);
    expect(snapStart(41.6, 2)).toBe(40);
    expect(snapStart(42, 2)).toBe(44); // exactly between hours rounds up
  });

  it('snaps to whole hours with a four-slot snap (Hours view and phone)', () => {
    expect(snapStart(41.6, 2, 4)).toBe(40);
    expect(snapStart(42.6, 2, 4)).toBe(44);
    expect(snapStart(38.4, 2, 4)).toBe(40);
    expect(snapStart(99, 2, 4)).toBe(92); // last whole-hour start that fits
  });

  it('snaps to half hours with a two-slot snap (Half hours view)', () => {
    expect(snapStart(41.6, 2, 2)).toBe(42);
    expect(snapStart(42.4, 2, 2)).toBe(42);
    expect(snapStart(99, 2, 2)).toBe(94); // last half-hour start that fits
  });

  it('clamps so start + duration stays inside the day', () => {
    expect(clampStart(-5, 2)).toBe(0);
    expect(clampStart(120, 2)).toBe(94);
    expect(snapStart(99, 2, 1)).toBe(94);
    expect(clampStart(99, 0)).toBe(96);
  });
});

describe('localMarkSlot', () => {
  const hours = (delta: number): number[] => Array.from({ length: 97 }, (_, i) => i * 0.25 + delta);

  it('places the reference zone marks at exact hours', () => {
    expect(localMarkSlot(hours(0), 0)).toBe(0);
    expect(localMarkSlot(hours(0), 7)).toBeCloseTo(28);
    expect(localMarkSlot(hours(0), 12)).toBeCloseTo(48);
    expect(localMarkSlot(hours(0), 19)).toBeCloseTo(76);
  });

  it('handles a zone behind the reference (negative local hours)', () => {
    // PST: local = ref - 3 -> 7 AM local is 10:00 ref (slot 40).
    expect(localMarkSlot(hours(-3), 7)).toBeCloseTo(40);
    // local midnight is 03:00 ref (slot 12)
    expect(localMarkSlot(hours(-3), 0)).toBeCloseTo(12);
  });

  it('handles a zone ahead of the reference that wraps past midnight', () => {
    // IST: local = ref + 10.5 -> 12p local is 01:30 ref (slot 6).
    expect(localMarkSlot(hours(10.5), 12)).toBeCloseTo(6);
    // 7p local (19) is 08:30 ref (slot 34)
    expect(localMarkSlot(hours(10.5), 19)).toBeCloseTo(34);
  });

  it('returns null when the day never reaches that hour', () => {
    const flat = Array.from({ length: 97 }, () => 5);
    expect(localMarkSlot(flat, 12)).toBeNull();
  });
});

describe('hourLabel', () => {
  it('matches the prototype wording', () => {
    expect(hourLabel(0)).toBe('12a');
    expect(hourLabel(7)).toBe('7a');
    expect(hourLabel(12)).toBe('12p');
    expect(hourLabel(19)).toBe('7p');
    expect(hourLabel(23)).toBe('11p');
  });
});

describe('slotTimeLabel', () => {
  it('formats reference slots as 12-hour clock labels', () => {
    expect(slotTimeLabel(0)).toBe('12:00 AM');
    expect(slotTimeLabel(40)).toBe('10:00 AM');
    expect(slotTimeLabel(42)).toBe('10:30 AM');
    expect(slotTimeLabel(82)).toBe('8:30 PM');
    expect(slotTimeLabel(95)).toBe('11:45 PM');
    expect(slotTimeLabel(96)).toBe('12:00 AM');
  });
});

describe('bestKindIn', () => {
  const track = ['none', 'ok', 'best', 'none'] as const;

  it('returns the best rating inside the range', () => {
    expect(bestKindIn(track, 0, 1)).toBe('none');
    expect(bestKindIn(track, 1, 2)).toBe('ok');
    expect(bestKindIn(track, 1, 3)).toBe('best');
    expect(bestKindIn(track, 2, 4)).toBe('best');
    expect(bestKindIn(track, 3, 4)).toBe('none');
  });

  it('clamps to the track length', () => {
    expect(bestKindIn(track, 3, 99)).toBe('none');
    expect(bestKindIn(track, 10, 20)).toBe('none');
  });
});

describe('frameRange', () => {
  it('covers the whole blocks the meeting touches', () => {
    // 10:00 + 30 min touches only the 10:00–11:00 block -> the whole block.
    expect(frameRange(40, 2, 4)).toEqual({ from: 40, to: 44 });
    // 10:00 + 60 min fills exactly one block.
    expect(frameRange(40, 4, 4)).toEqual({ from: 40, to: 44 });
  });

  it('rounds a :15/:30 start out to whole hour blocks', () => {
    // 10:15 + 30 min touches the 10:00 and 10:30 hour blocks.
    expect(frameRange(41, 2, 4)).toEqual({ from: 40, to: 44 });
    // 10:30 + 30 min ends on the hour: the same block, centred.
    expect(frameRange(42, 2, 4)).toEqual({ from: 40, to: 44 });
  });

  it('uses half-hour blocks when the granularity is half', () => {
    expect(frameRange(41, 2, 2)).toEqual({ from: 40, to: 44 });
    expect(frameRange(42, 2, 2)).toEqual({ from: 42, to: 44 });
    expect(frameRange(41, 4, 2)).toEqual({ from: 40, to: 46 });
  });

  it('never rounds below zero or past the axis', () => {
    expect(frameRange(0, 2, 4)).toEqual({ from: 0, to: 4 });
    expect(frameRange(94, 2, 4)).toEqual({ from: 92, to: 96 });
  });
});

describe('runsOf', () => {
  it('merges contiguous slots and respects the half-open range', () => {
    const kinds = ['none', 'best', 'best', 'none', 'ok'] as const;
    expect(runsOf(kinds)).toEqual([
      { start: 0, end: 1, kind: 'none' },
      { start: 1, end: 3, kind: 'best' },
      { start: 3, end: 4, kind: 'none' },
      { start: 4, end: 5, kind: 'ok' },
    ]);
  });

  it('returns nothing for an empty track', () => {
    expect(runsOf([])).toEqual([]);
  });
});
