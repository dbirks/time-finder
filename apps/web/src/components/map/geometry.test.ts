import { describe, expect, it } from 'vitest';

import {
  bannerViewBox,
  C,
  clientToSvg,
  CLIP,
  EXP,
  FINAL_VIEWBOX,
  formatUtcOffset,
  getStaticTintWedges,
  instantFromSunDrag,
  lonAtSvgPoint,
  midRad,
  offsetToLon,
  pt,
  R,
  rLat,
  screenAngleToLon,
  SUN_DISTANCE,
  SUN_DISC_R,
  SUN_HIT_R,
  SUN_RAY_INNER,
  SUN_RAY_OUTER,
  sector,
  sunRotateDeg,
  TINT_STEP_DEG,
  unwrapAngle,
  wrapAngle180,
} from './geometry';

describe('projection', () => {
  it('puts the pole at the centre and the clip edge on the rim', () => {
    expect(rLat(90)).toBe(0);
    expect(rLat(90 - CLIP)).toBeCloseTo(R, 6);
    expect(rLat(-62)).toBeCloseTo(R, 6);
    expect(rLat(90, true)).toBeGreaterThan(R); // north pole in the south view: far outside the clip
    expect(rLat(-90, true)).toBe(0);
    expect(rLat(-90 + CLIP, true)).toBeCloseTo(R, 6);
  });

  it('uses the 0.74 radial exponent', () => {
    expect(EXP).toBe(0.74);
    const lat = 45;
    expect(rLat(lat)).toBeCloseTo(R * Math.pow((90 - lat) / CLIP, EXP), 6);
  });

  it('draws longitude 0 straight down and east counter-clockwise (north view)', () => {
    const [x0, y0] = pt(0, 100);
    expect(x0).toBeCloseTo(C, 6);
    expect(y0).toBeCloseTo(C + 100, 6);
    const [xE, yE] = pt(90, 100);
    expect(xE).toBeCloseTo(C + 100, 6); // lon 90 sits due right (down → right is CCW)
    expect(yE).toBeCloseTo(C, 6);
  });

  it('mirrors east for the south view', () => {
    const [xE] = pt(90, 100, true);
    expect(xE).toBeCloseTo(C - 100, 6); // lon 90 sits due left when mirrored
  });

  it('inverts a disc point back to its longitude', () => {
    for (const lon of [-172.5, -60, 0, 7.5, 90, 179]) {
      const [x, y] = pt(lon, R * 0.7);
      expect(lonAtSvgPoint(x, y)).toBeCloseTo(lon, 4);
    }
  });

  it('ignores points off the pickable annulus', () => {
    expect(lonAtSvgPoint(C + 10, C, false)).toBeNull(); // inside r 18
    expect(lonAtSvgPoint(C + R + 7, C)).toBeNull(); // outside R + 6
    expect(lonAtSvgPoint(C + R, C)).not.toBeNull(); // on the rim
  });
});

describe('final design viewBox and sun geometry', () => {
  it('uses one viewBox for phone and desktop, centred on the disc', () => {
    expect(FINAL_VIEWBOX).toBe('10 10 780 780');
    const [minX, minY, w, h] = FINAL_VIEWBOX.split(' ').map(Number);
    expect(minX! + w! / 2).toBe(C);
    expect(minY! + h! / 2).toBe(C);
  });

  it('sizes the sun outside the rim with a clear hit circle', () => {
    expect(SUN_DISTANCE).toBe(R + 30);
    expect(SUN_DISC_R).toBe(13);
    expect(SUN_RAY_INNER).toBe(18);
    expect(SUN_RAY_OUTER).toBe(24);
    expect(SUN_HIT_R).toBe(34);
    // Everything but the transparent hit circle stays inside the viewBox; the
    // r 34 grab circle is allowed to clip 4 units against the box edge (as in
    // the prototype, where the same radii meet the same box).
    const edge = SUN_DISTANCE + SUN_RAY_OUTER;
    expect(C + edge).toBeLessThanOrEqual(790);
    expect(C - edge).toBeGreaterThanOrEqual(10);
    expect(SUN_DISTANCE + SUN_HIT_R - 390).toBeLessThanOrEqual(4);
  });

  it('rotates the sun-drawn-at-longitude-0 into place, mirrored on the south view', () => {
    expect(sunRotateDeg(0)).toBe(0);
    expect(sunRotateDeg(90)).toBe(-90); // a CCW quarter turn carries the down-point sun due right
    expect(sunRotateDeg(-90)).toBe(90);
    expect(sunRotateDeg(90, true)).toBe(90);
  });

  it('unwraps the rotation to the short way round across the seam', () => {
    // Coming from +170° of rotation, a target of −179° must go to +181°, not spin back.
    expect(unwrapAngle(170, -179)).toBe(181);
    expect(unwrapAngle(-170, 179)).toBe(-181);
    // A target of 1° reached from 361° stays on the +360 branch: no rewind.
    expect(unwrapAngle(361, 1)).toBe(361);
    expect(unwrapAngle(45, 46)).toBe(46);
  });
});

describe('sun dragging', () => {
  it('wraps angle differences to [-180, 180)', () => {
    expect(wrapAngle180(0)).toBe(0);
    expect(wrapAngle180(45)).toBe(45);
    expect(wrapAngle180(190)).toBe(-170);
    expect(wrapAngle180(-190)).toBe(170);
    expect(wrapAngle180(360)).toBe(0);
    expect(wrapAngle180(720 + 10)).toBe(10);
  });

  it('reads a longitude from any point round the centre, off-disc included', () => {
    // Straight down at the sun's radius is longitude 0 (north view).
    expect(screenAngleToLon(0, SUN_DISTANCE)).toBeCloseTo(0, 6);
    // Due right is +90°E in the north view (down → right is CCW), −90°E mirrored.
    expect(screenAngleToLon(SUN_DISTANCE, 0)).toBeCloseTo(90, 6);
    expect(screenAngleToLon(SUN_DISTANCE, 0, true)).toBeCloseTo(-90, 6);
  });

  it('inverts pt() at the sun radius', () => {
    for (const lon of [-140, -45, 20, 100]) {
      const [x, y] = pt(lon, SUN_DISTANCE);
      expect(screenAngleToLon(x - C, y - C)).toBeCloseTo(lon, 4);
    }
  });

  it('moves the instant by the dragged angle: sun east means time earlier', () => {
    const baseMs = Date.parse('2026-12-07T15:00:00Z');
    // Dragging the sun 15° east puts noon an hour earlier: UTC 14:00.
    const later = instantFromSunDrag(baseMs, 0, 15);
    expect(later).toBe(Date.parse('2026-12-07T14:00:00Z'));
    // 15° west is an hour later.
    expect(instantFromSunDrag(baseMs, 0, -15)).toBe(Date.parse('2026-12-07T16:00:00Z'));
  });

  it('takes the short way across the antimeridian', () => {
    const baseMs = Date.parse('2026-12-07T15:00:00Z');
    // Sun at 175°E, finger at 175°W: that is 10° east, not 350° west → 40 min
    // earlier, snapped to the quarter hour.
    const moved = instantFromSunDrag(baseMs, 175, -175);
    expect(moved).toBe(Date.parse('2026-12-07T14:15:00Z'));
  });

  it('snaps the new instant to the 15-minute grid', () => {
    const baseMs = Date.parse('2026-12-07T15:07:30Z');
    // A drag too small to cross a snap boundary lands back on 15:00…
    expect(instantFromSunDrag(baseMs, 10, 10.2)).toBe(Date.parse('2026-12-07T15:00:00Z'));
    // …and a 1° drag (4 minutes) crosses to the next quarter hour.
    expect(instantFromSunDrag(baseMs, 10, 9)).toBe(Date.parse('2026-12-07T15:15:00Z'));
  });
});

describe('sky tint wedges (ADR-0024 item 5)', () => {
  it('uses 0.5° cells and extends every wedge one full step under its neighbour', () => {
    expect(TINT_STEP_DEG).toBe(0.5);
    const wedges = getStaticTintWedges(false);
    expect(wedges).toHaveLength(720);
    expect(wedges[0]!.midLon).toBeCloseTo(-179.75, 6);
    expect(wedges[719]!.midLon).toBeCloseTo(179.75, 6);
    // First: visible cell [-180,-179.5], path runs to -179.0 (one more step).
    expect(wedges[0]!.d).toBe(sector(-180, -179, 0, R, false));
    // Last: visible cell [179.5,180], path crosses the wrap to 180.5, closing
    // the seam over the first wedge's cell.
    expect(wedges[719]!.d).toBe(sector(179.5, 180.5, 0, R, false));
    // A middle wedge likewise starts at its cell edge and ends one step past it.
    expect(wedges[360]!.d).toBe(sector(0, 1, 0, R, false)); // midLon 0.25
  });

  it('mirrors the same wedges for the south-pole view', () => {
    const north = getStaticTintWedges(false);
    const south = getStaticTintWedges(true);
    expect(south).toHaveLength(north.length);
    expect(south[0]!.d).toBe(sector(-180, -179, 0, R, true));
    expect(south[719]!.d).toBe(sector(179.5, 180.5, 0, R, true));
  });
});

describe('hit-test helpers', () => {
  it('maps client pixels onto viewBox units honouring letterboxing', () => {
    const svg = {
      getAttribute: (name: string) => (name === 'viewBox' ? FINAL_VIEWBOX : null),
      getBoundingClientRect: () => ({ left: 100, top: 50, width: 390, height: 195 }) as DOMRect,
    } as unknown as SVGSVGElement;
    // 390x195 box, 780-unit viewBox: scale 0.25 with 97.5 px of horizontal letterbox.
    const point = clientToSvg(svg, 100 + 97.5 + 100, 50 + 100);
    expect(point).not.toBeNull();
    expect(point![0]).toBeCloseTo(10 + 400, 4); // x centred
    expect(point![1]).toBeCloseTo(10 + 400, 4); // no vertical letterbox at this aspect
  });

  it('returns null for an unusable box', () => {
    const svg = {
      getAttribute: () => FINAL_VIEWBOX,
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 0, height: 0 }) as DOMRect,
    } as unknown as SVGSVGElement;
    expect(clientToSvg(svg, 0, 0)).toBeNull();
  });
});

describe('offset and banner helpers', () => {
  it('formats utc offsets with the unicode minus', () => {
    expect(formatUtcOffset(0)).toBe('UTC+0');
    expect(formatUtcOffset(540)).toBe('UTC+9');
    expect(formatUtcOffset(-300)).toBe('UTC\u22125');
    expect(formatUtcOffset(330)).toBe('UTC+5:30');
    expect(formatUtcOffset(-345)).toBe('UTC\u22125:45');
  });

  it('converts offsets to longitudes at 4 minutes a degree', () => {
    expect(offsetToLon(60)).toBe(15);
    expect(offsetToLon(330)).toBe(82.5);
  });

  it('keeps the banner box inside the disc and below the lowest added chip', () => {
    const plain = bannerViewBox([]);
    expect(plain).toBe('40 40 720 430.0');
    // JST (+9 → lon 135) sits high on the disc: the floor stays at 430 units.
    const withJst = bannerViewBox([{ offsetMinutes: 540 }]);
    expect(withJst).toBe(plain);
    // EST (−5) sits below centre, so the box grows to cover its chip.
    const withEst = bannerViewBox([{ offsetMinutes: -300 }]);
    const height = Number(withEst.split(' ')[3]);
    expect(height).toBeGreaterThan(430);
    expect(height).toBeLessThanOrEqual(720);
  });

  it('is pole-symmetric in y: both views mirror in x, so the banner box matches', () => {
    // The banner height depends only on the chip's y, and the two views share
    // it (they mirror in x): a southern-hemisphere chip is what differs.
    const north = bannerViewBox([{ offsetMinutes: 540 }]);
    const south = bannerViewBox([{ offsetMinutes: 540 }], true);
    expect(north).toBe(south);
  });
});

describe('midRad', () => {
  it('points longitude 0 down and turns east counter-clockwise', () => {
    expect(midRad(0)).toBeCloseTo(Math.PI / 2, 6); // down
    expect(midRad(90)).toBeCloseTo(0, 6); // right (the angle fell: counter-clockwise)
    expect(midRad(90, true)).toBeCloseTo(Math.PI, 6); // mirrored: left
  });
});
