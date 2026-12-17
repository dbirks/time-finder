import { describe, expect, it } from 'vitest';

import { C, R } from '../geometry';
import {
  LABEL_FONT_SIZE,
  LABEL_HOME_RADIUS_FACTOR,
  labelPillSize,
  settleLabels,
  SETTLE_GAP,
  type LabelSettleInput,
} from './settleLabels';

/** The twelve zones in the round-22 phone check, at 2026-12-07 15:00Z. */
const TWELVE: readonly [string, number][] = [
  ['EST', -300],
  ['CST', -360],
  ['MST', -420],
  ['PST', -480],
  ['GMT', 0],
  ['CET', 60],
  ['EET', 120],
  ['IST', 330],
  ['BST', 360],
  ['JST', 540],
  ['KST', 600],
  ['AEDT', 660],
];

function items(zones: readonly [string, number][] = TWELVE): LabelSettleInput[] {
  return zones.map(([code, offsetMinutes]) => {
    const { w, h } = labelPillSize(code.length);
    return { id: code, angle: offsetMinutes / 4, w, h };
  });
}

/** Assert every pair of boxes keeps at least the 5-unit gap. */
function expectClear(settled: ReturnType<typeof settleLabels>): void {
  const inputs = new Map(items().map((it) => [it.id, it]));
  for (let i = 0; i < settled.length; i++) {
    for (let j = i + 1; j < settled.length; j++) {
      const a = settled[i]!;
      const b = settled[j]!;
      const ia = inputs.get(a.id) ?? { w: 0, h: 0 };
      const ib = inputs.get(b.id) ?? { w: 0, h: 0 };
      const ox = Math.abs(a.x - b.x) - (ia.w + ib.w) / 2;
      const oy = Math.abs(a.y - b.y) - (ia.h + ib.h) / 2;
      expect(Math.max(ox, oy), `${a.id} against ${b.id}`).toBeGreaterThanOrEqual(SETTLE_GAP - 1e-6);
    }
  }
}

describe('settleLabels (round 22 added-zone labels)', () => {
  it('sizes a 22.8-unit pill from the code length: EST 184.224 × 45.6', () => {
    expect(LABEL_FONT_SIZE).toBe(22.8);
    expect(labelPillSize(3).w).toBeCloseTo(184.224, 3);
    expect(labelPillSize(3).h).toBeCloseTo(45.6, 3);
    expect(labelPillSize(4).w).toBeCloseTo((18 + 13 * 8.6) * (22.8 / 15), 6);
  });

  it('leaves a lone label at 0.62R on its slice with no leader', () => {
    const [est] = settleLabels(items([['EST', -300]]));
    expect(est!.x).toBeCloseTo(202.374, 2);
    expect(est!.y).toBeCloseTo(452.954, 2);
    expect(Math.hypot(est!.x - C, est!.y - C)).toBeCloseTo(R * LABEL_HOME_RADIUS_FACTOR, 6);
    expect(est!.leader).toBeNull();
  });

  it('settles the twelve zones of 2026-12-07 with no intersecting boxes', () => {
    const settled = settleLabels(items());
    expect(settled).toHaveLength(12);
    expectClear(settled);
    // Exact settled positions in map units (C = 400, R = 330, 22.8-unit pills).
    expect(settled.map((s) => [s.id, s.x, s.y])).toEqual([
      ['EST', 202.37157594125665, 452.9543766279758],
      ['CST', 195.4, 400],
      ['MST', 202.3715759412566, 347.67281168601215],
      ['PST', 222.81120238570387, 297.0728116860122],
      ['GMT', 400, 643.7390738910134],
      ['CET', 452.95437662797576, 542.5390738910135],
      ['EET', 502.3, 593.1390738910135],
      ['IST', 602.8496186370816, 438.6528294641113],
      ['BST', 604.6, 388.05282946411126],
      ['JST', 544.6740474307676, 277.4362436320643],
      ['KST', 502.3, 226.8362436320643],
      ['AEDT', 452.95437662797576, 176.23624363206432],
    ]);
    for (const s of settled) expect(s.leader).toBeNull();
  });

  it('is independent of the order the zones are given in', () => {
    const forward = settleLabels(items());
    const reversed = settleLabels(items().reverse());
    const byId = new Map(reversed.map((s) => [s.id, s]));
    expect(reversed.map((s) => s.id)).toEqual(
      items()
        .reverse()
        .map((it) => it.id),
    );
    expect(forward.length).toBe(reversed.length);
    for (const s of forward) {
      expect(byId.get(s.id)).toEqual(s);
    }
    expect(settleLabels(items())).toEqual(forward);
  });

  it('removing a zone gives the same positions as never having added it', () => {
    const removed = settleLabels(
      items([
        ['EST', -300],
        ['CST', -360],
      ]).filter((it) => it.id !== 'EST'),
    );
    expect(removed).toEqual(settleLabels(items([['CST', -360]])));
    expect(removed[0]!.x).toBeCloseTo(195.4, 6);
    expect(removed[0]!.y).toBeCloseTo(400, 6);
  });

  it('draws a leader dot when a pill is pushed off its slice centre line', () => {
    // Three zones on UTC−5 (EST, COT, PET) stack vertically; the outer pills
    // leave their slice line and get a leader to a clamped dot on it.
    const settled = settleLabels(
      items([
        ['EST', -300],
        ['COT', -300],
        ['PET', -300],
      ]),
    );
    expect(settled.length).toBe(3);
    expect(settled.some((s) => s.leader !== null)).toBe(true);
    for (const s of settled) {
      if (s.leader === null) continue;
      const r = Math.hypot(s.leader.x - C, s.leader.y - C);
      expect(r).toBeGreaterThanOrEqual(R * 0.3 - 1e-6);
      expect(r).toBeLessThanOrEqual(R * 0.93 + 1e-6);
      // The dot lies on the zone's own slice centre line (lon = offset / 4).
      expect((Math.atan2(s.leader.y - C, s.leader.x - C) * 180) / Math.PI).toBeCloseTo(90 - -75, 4);
    }
  });
});
