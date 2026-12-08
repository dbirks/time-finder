import { describe, expect, it } from 'vitest';

import {
  barGeom,
  clampStart,
  hourLabel,
  localMarkSlot,
  runsOf,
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

  it('drops to the phone layout below 700px', () => {
    expect(barGeom({ phone: true, compact: true })).toEqual({ W: 520, LW: 60, EW: 8 });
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
  it('snaps to the nearest 15-minute slot', () => {
    expect(snapStart(40.4, 2)).toBe(40);
    expect(snapStart(40.6, 2)).toBe(41);
  });

  it('clamps so start + duration stays inside the day', () => {
    expect(clampStart(-5, 2)).toBe(0);
    expect(clampStart(120, 2)).toBe(94);
    expect(snapStart(99, 2)).toBe(94);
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
