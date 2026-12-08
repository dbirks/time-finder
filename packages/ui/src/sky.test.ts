import { describe, expect, it } from 'vitest';

import { hexToRgb, rgbToHex, sky, SKY_STOPS, vivid } from './sky';

describe('sky', () => {
  it('defines the 19 sky colour stops from 0 to 24', () => {
    expect(SKY_STOPS).toHaveLength(19);
    expect(SKY_STOPS[0]).toEqual([0, '#141B3D']);
    expect(SKY_STOPS[SKY_STOPS.length - 1]).toEqual([24, '#141B3D']);
  });

  it('returns exact stop colour at noon', () => {
    expect(sky(12).toLowerCase()).toBe('#a9d3f2');
  });

  it('wraps hours modulo 24', () => {
    expect(sky(24)).toBe(sky(0));
    expect(sky(-1)).toBe(sky(23));
    expect(sky(25.5)).toBe(sky(1.5));
    expect(sky(-12)).toBe(sky(12));
  });

  it('never produces green (G strictly greater than both R and B by > 20)', () => {
    for (let step = 0; step <= 480; step++) {
      const h = step * 0.05;
      const [r, g, b] = hexToRgb(sky(h));
      expect(g - Math.max(r, b)).toBeLessThanOrEqual(20);
    }
  });

  it('converts between hex and rgb deterministically', () => {
    expect(hexToRgb('#A9D3F2')).toEqual([169, 211, 242]);
    expect(rgbToHex([169, 211, 242])).toBe('#a9d3f2');
    expect(rgbToHex(169, 211, 242)).toBe('#a9d3f2');
    expect(rgbToHex([-5, 127.6, 300])).toBe('#0080ff');
  });

  it('computes vivid deterministically with optional lift', () => {
    const noon = sky(12);
    const v1 = vivid(noon);
    const v2 = vivid(noon);
    expect(v1).toBe(v2);
    expect(v1).toMatch(/^#[0-9a-f]{6}$/);

    const vLifted = vivid(noon, 0.14);
    expect(vLifted).toBe(vivid(noon, 0.14));
    expect(vLifted).not.toBe(v1);

    // Dark midnight sky also lifts to mid-light vivid purple/blue
    const mid = vivid(sky(0));
    expect(mid).toMatch(/^#[0-9a-f]{6}$/);
    const [, s, l] = (() => {
      const [r, g, b] = hexToRgb(mid).map((x) => x / 255) as [number, number, number];
      const mx = Math.max(r, g, b);
      const mn = Math.min(r, g, b);
      return [0, mx === mn ? 0 : (mx - mn) / (mx + mn), (mx + mn) / 2];
    })();
    expect(l).toBeGreaterThanOrEqual(0.58);
    expect(s).toBeGreaterThan(0.3);
  });
});
