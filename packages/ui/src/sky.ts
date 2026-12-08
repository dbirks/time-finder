export type RgbTuple = readonly [number, number, number];

/**
 * 19 local-hour sky stops (0..24) linearly interpolated in RGB.
 * Deliberately routes gold -> pale haze -> blue so no green appears.
 */
export const SKY_STOPS: readonly [number, string][] = [
  [0, '#141B3D'],
  [4.5, '#1F275C'],
  [5.6, '#4A3B7A'],
  [6.4, '#C9607E'],
  [7, '#F08A5D'],
  [8, '#F7B871'],
  [9.3, '#FAD9A8'],
  [10.4, '#DCE6F3'],
  [12, '#A9D3F2'],
  [14.5, '#9CCAEE'],
  [15.8, '#DCE3F1'],
  [16.6, '#F7D3A1'],
  [17.4, '#F4A462'],
  [18.1, '#E9725A'],
  [18.9, '#B4507F'],
  [19.8, '#6A4598'],
  [21, '#34307A'],
  [22.5, '#1B2150'],
  [24, '#141B3D'],
];

/** Parse a 6-digit hex colour (`#rrggbb` or `rrggbb`) into `[r, g, b]` (0..255). */
export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    throw new RangeError(`Invalid hex colour: "${hex}"`);
  }
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

/** Format `[r, g, b]` (clamped to 0..255 and rounded) as `#rrggbb`. */
export function rgbToHex(rgb: RgbTuple): string;
export function rgbToHex(r: number, g: number, b: number): string;
export function rgbToHex(rgbOrR: RgbTuple | number, g?: number, b?: number): string {
  const channels: RgbTuple = typeof rgbOrR === 'number' ? [rgbOrR, g ?? 0, b ?? 0] : rgbOrR;
  return (
    '#' +
    channels
      .map((v) =>
        Math.round(Math.max(0, Math.min(255, v)))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}

/**
 * Sky colour at a given local hour (wraps modulo 24, linear RGB interpolation).
 */
export function sky(localHour: number): string {
  if (!Number.isFinite(localHour)) {
    return SKY_STOPS[0]![1].toLowerCase();
  }
  const h = ((localHour % 24) + 24) % 24;
  for (let i = 0; i < SKY_STOPS.length - 1; i++) {
    const stop0 = SKY_STOPS[i]!;
    const stop1 = SKY_STOPS[i + 1]!;
    const [h0, c0] = stop0;
    const [h1, c1] = stop1;
    if (h >= h0 && h <= h1) {
      const t = (h - h0) / (h1 - h0);
      const a = hexToRgb(c0);
      const b = hexToRgb(c1);
      return rgbToHex([
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t,
        a[2] + (b[2] - a[2]) * t,
      ]);
    }
  }
  return SKY_STOPS[0]![1].toLowerCase();
}

function rgbToHsl([r0, g0, b0]: RgbTuple): [number, number, number] {
  const r = r0 / 255;
  const g = g0 / 255;
  const b = b0 / 255;
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const l = (mx + mn) / 2;
  let h = 0;
  let s = 0;
  if (mx !== mn) {
    const d = mx - mn;
    s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h /= 6;
  }
  return [h, s, l];
}

function hslToRgb([h, s, l]: readonly [number, number, number]): [number, number, number] {
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue2rgb = (x0: number): number => {
    const x = ((x0 % 1) + 1) % 1;
    if (x < 1 / 6) return p + (q - p) * 6 * x;
    if (x < 1 / 2) return q;
    if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
    return p;
  };
  return [hue2rgb(h + 1 / 3) * 255, hue2rgb(h) * 255, hue2rgb(h - 1 / 3) * 255];
}

/**
 * Vivid variant of a sky hex colour used for added-slice rims, badge rings, and hover.
 * HSL: `s = min(1, s * 1.5 + 0.35)`, `l = clamp(l + 0.08, 0.60, 0.74) + lift`.
 */
export function vivid(hex: string, lift = 0): string {
  const [h, s, l] = rgbToHsl(hexToRgb(hex));
  const nextS = Math.min(1, s * 1.5 + 0.35);
  const nextL = Math.max(0.6, Math.min(0.74, l + 0.08)) + lift;
  return rgbToHex(hslToRgb([h, nextS, nextL]));
}
