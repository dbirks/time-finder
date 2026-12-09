import { describe, expect, it } from 'vitest';

import { hexToRgb, rgbToHex, sky, SKY_STOPS, vivid } from './sky';

describe('sky', () => {
  it('defines the 20 sky colour stops from 0 to 24 (palette B, round 11)', () => {
    expect(SKY_STOPS).toHaveLength(20);
    expect(SKY_STOPS[0]).toEqual([0, '#141B3D']);
    expect(SKY_STOPS[SKY_STOPS.length - 1]).toEqual([24, '#141B3D']);
  });

  it('returns exact stop and interpolated dawn/noon colours for palette B', () => {
    expect(sky(6.3).toLowerCase()).toBe('#4c64a8');
    expect(sky(6.8).toLowerCase()).toBe('#a9a2c9');
    expect(sky(7.3).toLowerCase()).toBe('#f3d27c');
    expect(sky(6.55).toLowerCase()).toBe('#7b83b9');
    expect(sky(7.05).toLowerCase()).toBe('#cebaa2');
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

  it('never enters green hue (70deg-170deg with saturation > 0.25) across every 5 minutes', () => {
    for (let min = 0; min < 1440; min += 5) {
      const [r0, g0, b0] = hexToRgb(sky(min / 60));
      const r = r0 / 255;
      const g = g0 / 255;
      const b = b0 / 255;
      const mx = Math.max(r, g, b);
      const mn = Math.min(r, g, b);
      const l = (mx + mn) / 2;
      let hueDeg = 0;
      let sat = 0;
      if (mx !== mn) {
        const d = mx - mn;
        sat = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
        const h =
          mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
        hueDeg = h * 60;
      }
      if (sat > 0.25) {
        expect(
          hueDeg >= 70 && hueDeg <= 170,
          `min=${min} (${sky(min / 60)}): hue=${hueDeg.toFixed(1)}, sat=${sat.toFixed(2)}`,
        ).toBe(false);
      }
    }
  });

  it('vivid and the bright border variant never leave a green hue across every 5 minutes', () => {
    // No green anywhere (README): vivid() lifts saturation, which used to turn
    // the pale ~10 AM haze (#e5e8e5) into a clear green (#9fda9f). The hue of
    // a boosted colour must never sit in 70°–170° — low-saturation inputs go
    // to 210° (the pale blue the haze is meant to be), others to the nearest
    // band edge.
    const hueSat = (hex: string): [number, number] => {
      const [r0, g0, b0] = hexToRgb(hex);
      const r = r0 / 255;
      const g = g0 / 255;
      const b = b0 / 255;
      const mx = Math.max(r, g, b);
      const mn = Math.min(r, g, b);
      const l = (mx + mn) / 2;
      if (mx === mn) return [0, 0];
      const d = mx - mn;
      const sat = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
      const h =
        mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
      return [h * 60, sat];
    };
    for (let min = 0; min < 1440; min += 5) {
      const base = sky(min / 60);
      for (const [name, hex] of [
        [`vivid(${base})`, vivid(base)],
        [`bright border vivid(${base}, 0.14)`, vivid(base, 0.14)],
      ] as const) {
        const [hueDeg] = hueSat(hex);
        expect(
          hueDeg >= 70 && hueDeg <= 170,
          `min=${min} (${name} = ${hex}): hue=${hueDeg.toFixed(1)}`,
        ).toBe(false);
      }
    }
  });

  it('vivid sends the pale ~10 AM haze to the pale blue 210°, not green', () => {
    // sky(10) is #e5e8e5: hue ~120° at saturation ~0.1. Boosted it must be a
    // pale blue, and the same input at higher saturation keeps the hue out of
    // the green band by moving to the nearest edge.
    const [hue, sat] = (() => {
      const [r, g, b] = hexToRgb(vivid(sky(10))).map((x) => x / 255) as [number, number, number];
      const mx = Math.max(r, g, b);
      const mn = Math.min(r, g, b);
      const l = (mx + mn) / 2;
      const d = mx - mn;
      const h =
        mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
      return [h * 60, l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn)];
    })();
    expect(sat).toBeGreaterThan(0.2);
    expect(hue).toBeGreaterThan(209); // within a degree of 210: RGB rounding shifts it
    expect(hue).toBeLessThan(211);
    // A saturated green input (s >= 0.2) moves to the nearest band edge.
    const [hue2] = (() => {
      const [r, g, b] = hexToRgb(vivid('#33cc66')).map((x) => x / 255) as [number, number, number];
      const mx = Math.max(r, g, b);
      const mn = Math.min(r, g, b);
      const d = mx - mn;
      const h =
        mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
      return [h * 60];
    })();
    expect(hue2).toBeGreaterThan(169); // #33cc66 is 140°, nearer the 170° edge
    expect(hue2).toBeLessThan(171);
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
