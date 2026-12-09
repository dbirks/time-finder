import { describe, expect, it } from 'vitest';

import { C, rsector, R, rad } from './geometry';

/**
 * ADR-0013 item 4: the slice highlights (added, tapped, hovered) are `rsector`
 * wedges whose corners are rounded by a few map units. These checks pin the
 * two properties the drawing relies on: the corner radius really is the
 * requested length, and the path never grows past the wedge it rounds.
 */

type Cmd = { op: string; n: number[] };

/** Parse the subset of SVG path data rsector emits: M, Q, L, A, Z. */
function parse(path: string): Cmd[] {
  const out: Cmd[] = [];
  for (const chunk of path.match(/[MQLAZ][^MQLAZ]*/g) ?? []) {
    const op = chunk[0]!;
    const n = (chunk.slice(1).match(/-?\d*\.?\d+(e-?\d+)?/g) ?? []).map(Number);
    out.push({ op, n });
  }
  return out;
}

/** The coordinate pairs of one command, skipping any arc flags/radii. */
function coords(cmd: Cmd): [number, number][] {
  const pairs: [number, number][] = [];
  const take = (from: number, count: number) => {
    for (let i = 0; i < count; i++) pairs.push([cmd.n[from + i * 2]!, cmd.n[from + i * 2 + 1]!]);
  };
  if (cmd.op === 'M' || cmd.op === 'L') take(0, cmd.n.length / 2);
  if (cmd.op === 'Q') take(0, cmd.n.length / 2);
  if (cmd.op === 'A') take(5, (cmd.n.length - 5) / 2);
  return pairs;
}

function allCoords(path: string): [number, number][] {
  return parse(path).flatMap(coords);
}

/** Longitude of an SVG point, inverting geometry.ts `pt`. */
function lonOf([x, y]: [number, number]): number {
  return 90 - (Math.atan2(y - C, x - C) * 180) / Math.PI;
}

function radiusOf([x, y]: [number, number]): number {
  return Math.hypot(x - C, y - C);
}

function sharpCorner(lon: number, r: number): [number, number] {
  return [C + r * Math.cos(rad(90 - lon)), C + r * Math.sin(rad(90 - lon))];
}

/** Closest distance from `target` to a quadratic Bézier sampled finely. */
function nearestToCurve(
  p0: [number, number],
  control: [number, number],
  p2: [number, number],
  target: [number, number],
): number {
  let best = Infinity;
  for (let i = 0; i <= 400; i++) {
    const t = i / 400;
    const u = 1 - t;
    const x = u * u * p0[0] + 2 * t * u * control[0] + t * t * p2[0];
    const y = u * u * p0[1] + 2 * t * u * control[1] + t * t * p2[1];
    best = Math.min(best, Math.hypot(x - target[0], y - target[1]));
  }
  return best;
}

const LON0 = -70;
const LON1 = -55;
const R0 = 24;
const R1 = 328;
const CORNER = 3;

describe('rsector corner radius is the requested length', () => {
  it('cuts the outer corner a few map units away from the sharp corner', () => {
    const [start, end] = parse(rsector(LON0, LON1, R0, R1, CORNER, CORNER));
    expect(start!.op).toBe('M');
    expect(end!.op).toBe('Q');
    const [from] = coords(start!);
    const [control, to] = coords(end!);
    const cut = nearestToCurve(from!, control!, to!, sharpCorner(LON0, R1));
    // A circular fillet of radius 3 clears the sharp corner by 3*(sqrt(2)-1)
    // ~ 1.24 units; the Bézier approximation lands close to that.
    expect(cut).toBeGreaterThan(0.8);
    expect(cut).toBeLessThan(1.8);
  });

  it('starts the outer arc about one corner radius past the slice edge', () => {
    const [, cornerCmd] = parse(rsector(LON0, LON1, R0, R1, CORNER, CORNER));
    const [, to] = coords(cornerCmd!);
    const arcLength = Math.abs(lonOf(to!) - LON0) * rad(R1);
    expect(arcLength).toBeGreaterThan(2);
    expect(arcLength).toBeLessThan(4.5);
  });

  it('uses map units, not degrees, at radii far from the outer edge', () => {
    // A thin band near the centre: the same 3-unit cut covers a much larger
    // angle there, so the angular inset must grow with 1/r.
    const thin = parse(rsector(LON0, LON1, 40, 60, CORNER, CORNER));
    const [, cornerCmd] = thin;
    const [, to] = coords(cornerCmd!);
    const arcNearCentre = Math.abs(lonOf(to!) - LON0) * rad(60);
    expect(arcNearCentre).toBeGreaterThan(2);
    expect(arcNearCentre).toBeLessThan(4.5);
    // At r=60 that is ~2.9 degrees, versus ~0.5 degrees at r=328.
    expect(Math.abs(lonOf(to!) - LON0)).toBeGreaterThan(2);
  });

  it('rounds the inner corners too', () => {
    const path = rsector(LON0, LON1, R0, R1, CORNER, CORNER);
    const qs = parse(path).filter((c) => c.op === 'Q');
    expect(qs.length).toBe(4); // two outer, two inner
  });
});

describe('rsector does not grow the wedge', () => {
  it('stays inside the given radii and longitudes', () => {
    for (const [x, y] of allCoords(rsector(LON0, LON1, R0, R1, CORNER, CORNER))) {
      const r = radiusOf([x, y]);
      expect(r).toBeLessThanOrEqual(R1 + 0.15);
      expect(r).toBeGreaterThanOrEqual(R0 - 0.15);
      const lon = lonOf([x, y]);
      expect(lon).toBeGreaterThanOrEqual(LON0 - 0.15);
      expect(lon).toBeLessThanOrEqual(LON1 + 0.15);
    }
  });

  it('clamps corner radii so a thin wedge is not swallowed', () => {
    // Radial thickness 8 with a requested corner of 22: clamped to the wedge.
    for (const [x, y] of allCoords(rsector(LON0, LON1, 100, 108, 22, 22))) {
      expect(radiusOf([x, y])).toBeGreaterThanOrEqual(100 - 0.15);
      expect(radiusOf([x, y])).toBeLessThanOrEqual(108 + 0.15);
    }
  });

  it('keeps a narrow slice open instead of letting corners cross', () => {
    const path = rsector(-70, -69, R0, R1, CORNER, CORNER); // 1 degree wide
    for (const [x, y] of allCoords(path)) {
      expect(lonOf([x, y])).toBeGreaterThanOrEqual(-70 - 0.15);
      expect(lonOf([x, y])).toBeLessThanOrEqual(-69 + 0.15);
    }
  });

  it('still draws a wedge that starts at the centre', () => {
    const path = rsector(LON0, LON1, 0, R1, CORNER, CORNER);
    expect(path.startsWith('M')).toBe(true);
    expect(path.endsWith('Z')).toBe(true);
    for (const [x, y] of allCoords(path)) {
      expect(radiusOf([x, y])).toBeLessThanOrEqual(R1 + 0.15);
    }
  });

  it('matches the plain wedge outline at the mid edges', () => {
    // With no rounding the four edges would sit exactly on the wedge; with
    // rounding only the corners move, so the outer arc keeps radius R1.
    const arcs = parse(rsector(LON0, LON1, R0, R1, CORNER, CORNER)).filter((c) => c.op === 'A');
    expect(arcs.length).toBe(2);
    expect(arcs[0]!.n[0]).toBe(R1);
    expect(arcs[1]!.n[0]).toBe(R0);
  });

  it('keeps the map disc radius sane for the highlight inset', () => {
    // The highlight is drawn two units inside the disc edge (R = 330).
    for (const [x, y] of allCoords(rsector(LON0, LON1, R0, R - 2, CORNER, CORNER))) {
      expect(radiusOf([x, y])).toBeLessThanOrEqual(R);
    }
  });
});
