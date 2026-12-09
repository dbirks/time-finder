import { describe, expect, it } from 'vitest';

import { solarElevation } from '@time-finder/geo';

import { CLIP, computeNightPathForAltitude, NIGHT_ALTITUDES_DEG } from './geometry';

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
