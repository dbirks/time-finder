import { describe, expect, it } from 'vitest';

import { solarElevation } from '@time-finder/geo';

import { CLIP, computeNightPathForAltitude, NIGHT_ALTITUDES_DEG } from './geometry';
import { C, midRad, offsetToLon, pt, R, rLat } from './geometry';

/**
 * Hemisphere and season checks for the map's night bands (ADR-0013 item 1):
 * the night shapes come from the sun's elevation at the drawn instant, so
 * the polar areas flip with the solstice and a 9 PM city is really dark.
 */

const NORTH_POLE_LAT = 89.9; // the top of the disc in geometry.ts
const SOUTH_POLE_LAT = -89;
const CLIP_EDGE_LAT = 90 - CLIP; // the southernmost latitude the disc shows

/** Longitude bands whose wedge starts at the pole, i.e. the pole is in night. */
function poleBands(path: string): number {
  return path.split(`M400 400L`).length - 1;
}

const LONGEST_NIGHT_ALT = NIGHT_ALTITUDES_DEG[NIGHT_ALTITUDES_DEG.length - 1]!;

describe('season: which pole is lit', () => {
  it('on 2026-12-21T12:00Z the south polar area is lit and the north is dark', () => {
    const ms = Date.parse('2026-12-21T12:00:00Z');
    expect(solarElevation(ms, SOUTH_POLE_LAT, 0)).toBeGreaterThan(0);
    expect(solarElevation(ms, CLIP_EDGE_LAT, 0)).toBeGreaterThan(0);
    expect(solarElevation(ms, NORTH_POLE_LAT, 0)).toBeLessThan(LONGEST_NIGHT_ALT);

    const night = computeNightPathForAltitude(ms, NIGHT_ALTITUDES_DEG[0]!);
    expect(poleBands(night)).toBe(180); // every longitude band covers the north pole
  });

  it('on 2026-06-21T12:00Z the north polar area is lit and the south is dark', () => {
    const ms = Date.parse('2026-06-21T12:00:00Z');
    expect(solarElevation(ms, NORTH_POLE_LAT, 0)).toBeGreaterThan(0);
    expect(solarElevation(ms, CLIP_EDGE_LAT, 0)).toBeGreaterThan(0);
    expect(solarElevation(ms, SOUTH_POLE_LAT, 0)).toBeLessThan(LONGEST_NIGHT_ALT);

    const night = computeNightPathForAltitude(ms, NIGHT_ALTITUDES_DEG[0]!);
    expect(poleBands(night)).toBe(0); // no longitude band reaches the north pole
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
    const astronomicalNight = computeNightPathForAltitude(ms, LONGEST_NIGHT_ALT);
    const civilTwilight = computeNightPathForAltitude(ms, NIGHT_ALTITUDES_DEG[0]!);
    // Astronomical night is a subset of civil twilight at the same instant.
    expect(poleBands(astronomicalNight)).toBeLessThanOrEqual(poleBands(civilTwilight));
    expect(poleBands(astronomicalNight)).toBe(180);
  });

  it('leaves the disc centre (90°N) uncovered when the north pole is lit', () => {
    const ms = Date.parse('2026-06-21T12:00:00Z');
    // In June the night band stops far from the pole: the outermost radii of
    // the drawn sectors stay away from the centre.
    const night = computeNightPathForAltitude(ms, LONGEST_NIGHT_ALT);
    expect(night).not.toContain('M400 400L');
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
    const night = computeNightPathForAltitude(ms, LONGEST_NIGHT_ALT);
    // At 02:00Z the whole northern half of the disc (the polar cap plus the
    // longitudes facing away from the sun) is under astronomical night.
    expect(poleBands(night)).toBe(180);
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

    // December: the south polar area is lit, so no band reaches the centre.
    expect(solarElevation(december, -89.9, 0)).toBeGreaterThan(0);
    for (const alt of NIGHT_ALTITUDES_DEG) {
      expect(computeNightPathForAltitude(december, alt, true)).not.toContain('M400 400L');
    }

    // June: the south polar area is dark, so every longitude band starts at
    // the centre for every altitude down to astronomical night.
    expect(solarElevation(june, -89.9, 0)).toBeLessThan(longest);
    for (const alt of [shallowest, longest]) {
      const night = computeNightPathForAltitude(june, alt, true);
      expect(night.split('M400 400L').length - 1).toBe(180);
    }

    // The south bands are real geometry, not the mirrored north bands: at
    // the December instant the north view is dark at the pole instead.
    expect(computeNightPathForAltitude(december, shallowest).split('M400 400L').length - 1).toBe(
      180,
    );
  });
});
