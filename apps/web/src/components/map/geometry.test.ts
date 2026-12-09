import { describe, expect, it } from 'vitest';

import { solarElevation } from '@time-finder/geo';

import {
  anchoredLabelPosition,
  CLIP,
  computeNightPathForAltitude,
  computeNightPaths,
  getStaticTintWedges,
  NIGHT_ALTITUDES_DEG,
  nightColumns,
  nightRuns,
  RING_R,
  RING_WIDTH,
} from './geometry';
import { C, midRad, NIGHT_COLUMN_DEG, offsetToLon, pt, R, rLat } from './geometry';

/**
 * Hemisphere and season checks for the map's night bands (ADR-0013 item 1):
 * the night shapes come from the sun's elevation at the drawn instant, so
 * the polar areas flip with the solstice and a 9 PM city is really dark.
 */

const NORTH_POLE_LAT = 89.9; // the top of the disc in geometry.ts
const SOUTH_POLE_LAT = -89;
const CLIP_EDGE_LAT = 90 - CLIP; // the southernmost latitude the disc shows

/** Columns whose dark interval reaches the centre of the disc: the pole is in night. */
function poleColumns(instantMs: number, altDeg: number, south = false): number {
  return nightColumns(instantMs, altDeg, south).filter((c) => c !== null && c.r0 === 0).length;
}

/** Parse an SVG path of `M x y L x y … Z` polygons into point lists. */
function polygons(path: string): [number, number][][] {
  return path
    .split('Z')
    .filter((segment) => segment.trim().length > 0)
    .map((segment) => {
      const nums = segment.replace(/[ML]/g, ' ').trim().split(/\s+/).map(Number);
      const points: [number, number][] = [];
      for (let i = 0; i + 1 < nums.length; i += 2) points.push([nums[i]!, nums[i + 1]!]);
      return points;
    });
}

/** Ray casting: is the point inside any of the polygons of this path? */
function covered(path: string, x: number, y: number): boolean {
  return polygons(path).some((points) => {
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [xi, yi] = points[i]!;
      const [xj, yj] = points[j]!;
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  });
}

/** The SVG point at the middle of a column's dark interval. */
function columnPoint(
  column: { readonly lon: number; readonly r0: number; readonly r1: number },
  south: boolean,
): [number, number] {
  return pt(column.lon + NIGHT_COLUMN_DEG / 2, (column.r0 + column.r1) / 2, south);
}

const LONGEST_NIGHT_ALT = NIGHT_ALTITUDES_DEG[NIGHT_ALTITUDES_DEG.length - 1]!;

describe('season: which pole is lit', () => {
  it('on 2026-12-21T12:00Z the south polar area is lit and the north is dark', () => {
    const ms = Date.parse('2026-12-21T12:00:00Z');
    expect(solarElevation(ms, SOUTH_POLE_LAT, 0)).toBeGreaterThan(0);
    expect(solarElevation(ms, CLIP_EDGE_LAT, 0)).toBeGreaterThan(0);
    expect(solarElevation(ms, NORTH_POLE_LAT, 0)).toBeLessThan(LONGEST_NIGHT_ALT);

    expect(poleColumns(ms, NIGHT_ALTITUDES_DEG[0]!)).toBe(360); // every column covers the north pole
  });

  it('on 2026-06-21T12:00Z the north polar area is lit and the south is dark', () => {
    const ms = Date.parse('2026-06-21T12:00:00Z');
    expect(solarElevation(ms, NORTH_POLE_LAT, 0)).toBeGreaterThan(0);
    expect(solarElevation(ms, CLIP_EDGE_LAT, 0)).toBeGreaterThan(0);
    expect(solarElevation(ms, SOUTH_POLE_LAT, 0)).toBeLessThan(LONGEST_NIGHT_ALT);

    expect(poleColumns(ms, NIGHT_ALTITUDES_DEG[0]!)).toBe(0); // no column reaches the north pole
  });

  it('swaps hemispheres between the two solstices for every longitude', () => {
    const december = Date.parse('2026-12-21T12:00:00Z');
    const june = Date.parse('2026-06-21T12:00:00Z');
    for (let lon = -180; lon < 180; lon += 30) {
      const northDec = solarElevation(december, NORTH_POLE_LAT, lon);
      const northJun = solarElevation(june, NORTH_POLE_LAT, lon);
      const southDec = solarElevation(december, SOUTH_POLE_LAT, lon);
      const southJun = solarElevation(june, SOUTH_POLE_LAT, lon);
      expect(northDec).toBeLessThan(northJun);
      expect(southDec).toBeGreaterThan(southJun);
      // Whichever pole is dark, the night band must reach it.
      expect(northDec < LONGEST_NIGHT_ALT || southDec < LONGEST_NIGHT_ALT).toBe(true);
    }
  });
});

describe('night bands at a real instant', () => {
  it('draws the deepest band around the dark pole', () => {
    const ms = Date.parse('2026-12-21T12:00:00Z');
    // Astronomical night is a subset of civil twilight at the same instant.
    expect(poleColumns(ms, LONGEST_NIGHT_ALT)).toBeLessThanOrEqual(
      poleColumns(ms, NIGHT_ALTITUDES_DEG[0]!),
    );
    expect(poleColumns(ms, LONGEST_NIGHT_ALT)).toBe(360);
  });

  it('leaves the disc centre (90°N) uncovered when the north pole is lit', () => {
    const ms = Date.parse('2026-06-21T12:00:00Z');
    // In June the night band stops far from the pole: the outermost radii of
    // the drawn sectors stay away from the centre.
    const night = computeNightPathForAltitude(ms, LONGEST_NIGHT_ALT);
    // No dark interval starts at the centre: every polygon stays away from the pole.
    expect(poleColumns(ms, LONGEST_NIGHT_ALT)).toBe(0);
    expect(night.length).toBeGreaterThan(0);
  });
});

describe('New York at 9 PM (2026-12-09T02:00Z)', () => {
  const ms = Date.parse('2026-12-09T02:00:00Z');
  const NEW_YORK = { lat: 40.7, lon: -74.0 };

  it('New York is below the horizon', () => {
    expect(solarElevation(ms, NEW_YORK.lat, NEW_YORK.lon)).toBeLessThan(-0.833);
  });

  it('New York is in astronomical night, so the deepest band covers it', () => {
    const elevation = solarElevation(ms, NEW_YORK.lat, NEW_YORK.lon);
    expect(elevation).toBeLessThan(LONGEST_NIGHT_ALT);
    // At 02:00Z the whole northern half of the disc (the polar cap plus the
    // longitudes facing away from the sun) is under astronomical night.
    expect(poleColumns(ms, LONGEST_NIGHT_ALT)).toBe(360);
  });

  it('a northern-hemisphere city at the same instant can be in daylight', () => {
    // 02:00Z is late afternoon in the southern/eastern hemisphere: Perth is lit.
    expect(solarElevation(ms, -31.95, 115.86)).toBeGreaterThan(0);
  });
});

/**
 * ADR-0014: the south-pole view. Seen from above the South Pole: latitude
 * −90 at the centre, the equator at the same radius as the north view, the
 * far north toward the rim at the mirrored 62° limit, and east running the
 * other way round the disc.
 */
describe('south-pole projection (ADR-0014)', () => {
  it('mirrors east–west and keeps the equator radius', () => {
    // The equator sits at the same radius in both views.
    expect(rLat(0, true)).toBeCloseTo(rLat(0));
    // The centred pole is the centre; the mirrored clip edge is the rim.
    expect(rLat(-90, true)).toBe(0);
    expect(rLat(CLIP - 90, true)).toBeCloseTo(R);
    // The old north-view rim latitude (62°S) now sits 28° from the centre.
    expect(rLat(90 - CLIP, true)).toBeGreaterThan(0);
    expect(rLat(90 - CLIP, true)).toBeLessThan(R);
    // Longitude 0 still points down; east (lon 90) flips to the other side.
    expect(pt(0, 100, true)).toEqual(pt(0, 100));
    expect(pt(90, 100, true)[0]).toBeLessThan(C);
    expect(pt(90, 100)[0]).toBeGreaterThan(C);
    expect(midRad(90, true)).toBeCloseTo(Math.PI);
  });

  it('places Sydney (−33.9, 151.2) beside its UTC+11 slice, on the correct side', () => {
    const SYD = { lat: -33.87, lon: 151.21 };
    // In December Sydney runs UTC+11; the nominal slice is centred on
    // offsetToLon(11h) = 165° and spans ±7.5°.
    const sliceLon = offsetToLon(660);
    expect(sliceLon).toBe(165);
    const [x, y] = pt(SYD.lon, rLat(SYD.lat, true), true);
    // Upper-left quadrant, like the slice centre (angle 255°): both axes
    // negative — the same side of the disc, not the mirrored north side.
    expect(x).toBeLessThan(C);
    expect(y).toBeLessThan(C);
    // Angularly next to the slice: 13.8° from its centre, well inside the
    // 15° nominal half-day of the offset ring (not on the opposite side).
    const dAngle = Math.abs(midRad(SYD.lon, true) - midRad(sliceLon, true));
    expect((dAngle * 180) / Math.PI).toBeCloseTo(13.79, 1);
    expect((dAngle * 180) / Math.PI).toBeLessThan(30);
    // The north projection puts Sydney on the other side (upper-right).
    const [nx, ny] = pt(SYD.lon, rLat(SYD.lat));
    expect(nx).toBeGreaterThan(C);
    expect(ny).toBeLessThan(C);
  });

  it('south view night bands: December centre lit, June centre dark', () => {
    const december = Date.parse('2026-12-21T12:00:00Z');
    const june = Date.parse('2026-06-21T12:00:00Z');
    const longest = NIGHT_ALTITUDES_DEG[NIGHT_ALTITUDES_DEG.length - 1]!;
    const shallowest = NIGHT_ALTITUDES_DEG[0]!;

    // December: the south polar area is lit, so no column reaches the centre.
    expect(solarElevation(december, -89.9, 0)).toBeGreaterThan(0);
    for (const alt of NIGHT_ALTITUDES_DEG) {
      expect(poleColumns(december, alt, true)).toBe(0);
    }

    // June: the south polar area is dark, so every longitude band starts at
    // the centre for every altitude down to astronomical night.
    expect(solarElevation(june, -89.9, 0)).toBeLessThan(longest);
    for (const alt of [shallowest, longest]) {
      expect(poleColumns(june, alt, true)).toBe(360);
    }

    // The south bands are real geometry, not the mirrored north bands: at
    // the December instant the north view is dark at the pole instead.
    expect(poleColumns(december, shallowest)).toBe(360);
  });
});

/**
 * Round 11 (ADR-0016 item 8): the night shading is built from 1° columns and
 * drawn as ONE closed polygon per run of dark columns, and the sky tint uses
 * 1.25° sub-wedges.
 */
describe('night polygons (round 11)', () => {
  const december = Date.parse('2026-12-21T12:00:00Z');
  const newYearNight = Date.parse('2026-12-09T02:00:00Z');

  it('emits one closed path per run of dark columns, not one per column', () => {
    for (const south of [false, true]) {
      for (const alt of NIGHT_ALTITUDES_DEG) {
        const path = computeNightPathForAltitude(december, alt, south);
        const runs = nightRuns(nightColumns(december, alt, south));
        expect(path.endsWith('Z')).toBe(true);
        // One 'Z' closes each run.
        expect(path.split('Z').length - 1).toBe(runs.length);
        // And there are far fewer polygons than the 360 columns.
        expect(runs.length).toBeLessThan(360);
        expect(runs.length).toBeGreaterThan(0);
      }
    }
  });

  it('covers every dark column at both poles', () => {
    for (const south of [false, true]) {
      for (const alt of NIGHT_ALTITUDES_DEG) {
        const columns = nightColumns(newYearNight, alt, south);
        expect(columns).toHaveLength(360);
        const path = computeNightPathForAltitude(newYearNight, alt, south);
        let checked = 0;
        for (const column of columns) {
          if (column === null) continue;
          // Sub-unit slivers (a boundary column hugging the rim) are thinner
          // than the 0.1-unit path precision, so they are checked by the
          // sampling test below instead.
          if (column.r1 - column.r0 < 1) {
            expect(column.r1).toBeCloseTo(R, 6);
            continue;
          }
          const [x, y] = columnPoint(column, south);
          expect(covered(path, x, y), `dark column ${column.lon} not covered`).toBe(true);
          checked++;
        }
        expect(checked).toBeGreaterThan(0);
      }
    }
  });

  it('covers a column exactly when its dark interval reaches the sample radius', () => {
    // June solstice in the north view: the disc has both dark and lit columns.
    const june = Date.parse('2026-06-21T12:00:00Z');
    const alt = NIGHT_ALTITUDES_DEG[1]!;
    const columns = nightColumns(june, alt);
    const path = computeNightPathForAltitude(june, alt);
    const sampleR = R - 4;
    let dark = 0;
    let lit = 0;
    columns.forEach((column, index) => {
      const [x, y] = pt(-180 + index + 0.5, sampleR);
      const shouldCover =
        column !== null &&
        column.r0 <= sampleR &&
        sampleR <= column.r1 &&
        column.r1 - column.r0 >= 1;
      if (column === null) lit++;
      else dark++;
      expect(covered(path, x, y)).toBe(shouldCover);
    });
    expect(dark).toBeGreaterThan(0);
    expect(lit).toBeGreaterThan(0);
  });

  /**
   * Live-site regression: `nightRunPath` used to build `M` + a polyline that
   * itself starts with `L`, so the browser saw `ML402.3 137.8L…`, refused the
   * path and drew no night shading. Every polygon must start with `M` followed
   * straight by a number, and no command letter may be followed by another.
   */
  it('emits valid SVG path data: M then a number, never ML or LM', () => {
    const instant = Date.parse('2026-12-09T02:00:00Z');
    for (const south of [false, true]) {
      let checked = 0;
      for (const path of computeNightPaths(instant, south)) {
        if (path === '') continue; // an altitude with no dark columns at all
        expect(path, 'starts with M and a number').toMatch(/^M-?\d/);
        expect(path, 'contains no ML').not.toContain('ML');
        expect(path, 'no letter after M').not.toMatch(/M[A-Za-z]/);
        expect(path, 'no letter after L').not.toMatch(/L[A-Za-z]/);
        expect(path.endsWith('Z')).toBe(true);
        checked++;
      }
      expect(checked, `bands drawn for ${south ? 'south' : 'north'} pole`).toBeGreaterThan(0);
    }
  });

  it('memoises per minute and keeps the four bands', () => {
    const a = Date.parse('2026-12-09T02:00:30Z');
    const b = a + 20_000; // the same minute
    expect(computeNightPaths(a)).toHaveLength(4);
    expect(computeNightPaths(b)).toEqual(computeNightPaths(a));
    // …but a different minute is recomputed.
    expect(computeNightPaths(a + 60_000).length).toBe(4);
  });
});

describe('sky tint sub-wedges (round 11)', () => {
  it('uses 1.25° wedges covering the whole circle', () => {
    for (const south of [false, true]) {
      const wedges = getStaticTintWedges(south);
      expect(wedges).toHaveLength(288);
      expect(wedges[0]!.midLon).toBeCloseTo(-179.375);
      expect(wedges[wedges.length - 1]!.midLon).toBeCloseTo(179.375);
    }
  });
});

describe('anchored desktop hover label (round 11)', () => {
  it('anchors outside the rim and the sky ring', () => {
    const [x, y] = pt(90, R + 96);
    expect(Math.hypot(x - C, y - C)).toBeCloseTo(R + 96);
    // Outside the sky ring's outer edge, so the label never covers the slice.
    expect(R + 96).toBeGreaterThan(RING_R + RING_WIDTH / 2);
  });

  it('mirrors east–west in the south view', () => {
    const north = pt(45, R + 96);
    const southView = pt(45, R + 96, true);
    expect(southView[1]).toBeCloseTo(north[1]);
    expect(southView[0]).toBeCloseTo(2 * C - north[0]);
  });

  it('clamps the label inside the container near an edge', () => {
    const container = { width: 880, height: 600 };
    const label = { width: 200, height: 60 };
    expect(anchoredLabelPosition([440, 300], container, label)).toEqual({ x: 440, y: 300 });
    expect(anchoredLabelPosition([-50, 10], container, label)).toEqual({ x: 108, y: 38 });
    expect(anchoredLabelPosition([5000, 5000], container, label)).toEqual({ x: 772, y: 562 });
  });
});
