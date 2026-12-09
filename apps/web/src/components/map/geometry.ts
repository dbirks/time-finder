import { solarElevation } from '@time-finder/geo';

export const C = 400;
export const R = 330;
export const CLIP = 152;
export const EXP = 0.74;
export const PAD = 112;
export const VIEWBOX = `${-PAD} ${-PAD} ${800 + 2 * PAD} ${800 + 2 * PAD}`;
export const SIMPLE_VIEWBOX = '40 40 720 720';

export const INNER_GUTTER_R = 22;
export const RING_R = R + 28;
export const RING_WIDTH = 30;
export const NIGHT_ALTITUDES_DEG = [-0.833, -6, -12, -18] as const;

export function rad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function f1(value: number): string {
  return value.toFixed(1);
}

/**
 * Polar radial projection: the centred pole enlarged, the other hemisphere
 * compressed, clipped at 62° from the centre (ADR-0014). `south` projects the
 * view seen from above the South Pole: latitude −90 at the centre, the same
 * radial profile mirrored (r = R·((90+lat)/CLIP)^EXP).
 */
export function rLat(lat: number, south = false): number {
  return R * Math.pow(Math.max(0, south ? 90 + lat : 90 - lat) / CLIP, EXP);
}

/**
 * Polar to SVG (x, y). North view: longitude 0 points down, east runs
 * counter-clockwise. South view (`south`, ADR-0014): longitude 0 still points
 * down but east runs the other way round the disc (mirror).
 */
export function pt(lon: number, r: number, south = false): [number, number] {
  const angle = midRad(lon, south);
  return [C + r * Math.cos(angle), C + r * Math.sin(angle)];
}

/** Screen angle (radians) of a longitude for the given pole. */
export function midRad(lon: number, south = false): number {
  return rad(south ? 90 + lon : 90 - lon);
}

/**
 * Annular wedge SVG path between longitudes [l0, l1] and radii [r0, r1].
 * Increasing longitude runs one way round the disc in the north view and the
 * other way in the south view, so the arc sweep flags mirror (ADR-0014).
 */
export function sector(l0: number, l1: number, r0: number, r1: number, south = false): string {
  const a = pt(l0, r1, south);
  const b = pt(l1, r1, south);
  const c = pt(l1, r0, south);
  const d = pt(l0, r0, south);
  const lg = l1 - l0 > 180 ? 1 : 0;
  const outerSweep = south ? 1 : 0;
  const innerSweep = south ? 0 : 1;
  if (r0 <= 0) {
    return `M${C} ${C}L${f1(a[0])} ${f1(a[1])}A${r1} ${r1} 0 ${lg} ${outerSweep} ${f1(b[0])} ${f1(b[1])}Z`;
  }
  return `M${f1(a[0])} ${f1(a[1])}A${r1} ${r1} 0 ${lg} ${outerSweep} ${f1(b[0])} ${f1(b[1])}L${f1(c[0])} ${f1(c[1])}A${r0} ${r0} 0 ${lg} ${innerSweep} ${f1(d[0])} ${f1(d[1])}Z`;
}

/**
 * Annular wedge with rounded corners, i.e. `sector` with its four corners cut.
 *
 * `ro` rounds the two outer corners and `ri` the two inner ones. Both are
 * lengths in map units -- the same units as `r0`/`r1`, not degrees, so a
 * highlight drawn with `ro = 3` has corners of about three map units even
 * where the slice is wide or narrow in angle. The rounding is done with a
 * quadratic curve whose control point is the sharp corner, so the result only
 * ever cuts inside the wedge: it never reaches beyond the radii or the angles
 * given here (contrast a thick `stroke`, which grows the shape).
 *
 * Corner radii are clamped to half the radial thickness so a large value
 * cannot swallow a thin wedge, and to a quarter of the angular span so the two
 * corners of one edge cannot cross.
 */
export function rsector(
  l0: number,
  l1: number,
  r0: number,
  r1: number,
  ro: number,
  ri: number,
  south = false,
): string {
  const thick = Math.max(0, r1 - r0);
  const outer = Math.max(0, Math.min(ro, thick / 2));
  const inner = r0 > 0 ? Math.max(0, Math.min(ri, thick / 2)) : 0;
  const quarter = (l1 - l0) / 4;
  const dA = Math.min((outer / r1) * (180 / Math.PI), quarter);
  const dI = r0 > 0 ? Math.min((inner / r0) * (180 / Math.PI), quarter) : 0;
  const p = (point: [number, number]) => `${f1(point[0])} ${f1(point[1])}`;
  const outerSweep = south ? 1 : 0;
  const innerSweep = south ? 0 : 1;
  return `M${p(pt(l0, r1 - outer, south))}Q${p(pt(l0, r1, south))} ${p(pt(l0 + dA, r1, south))}A${r1} ${r1} 0 0 ${outerSweep} ${p(pt(l1 - dA, r1, south))}Q${p(pt(l1, r1, south))} ${p(pt(l1, r1 - outer, south))}L${p(pt(l1, r0 + inner, south))}Q${p(pt(l1, r0, south))} ${p(pt(l1 - dI, r0, south))}A${r0} ${r0} 0 0 ${innerSweep} ${p(pt(l0 + dI, r0, south))}Q${p(pt(l0, r0, south))} ${p(pt(l0, r0 + inner, south))}Z`;
}

/** Phone results banner viewBox: top of disc down to at least 0.2R below centre and below lowest added chip. */
export function bannerViewBox(added: readonly { offsetMinutes: number }[], south = false): string {
  let ymax = 470;
  for (const { offsetMinutes } of added) {
    const [, y] = pt(offsetToLon(offsetMinutes), R * 0.62, south);
    ymax = Math.max(ymax, y + 72);
  }
  ymax = Math.min(760, ymax);
  return `40 40 720 ${f1(ymax - 40)}`;
}

/** Format an offset in minutes as e.g. `UTC+9` or `UTC−5:30`. */
export function formatUtcOffset(offsetMinutes: number): string {
  const sign = offsetMinutes >= 0 ? '+' : '\u2212';
  const abs = Math.abs(offsetMinutes);
  const hours = Math.floor(abs / 60);
  const mins = abs % 60;
  return `UTC${sign}${hours}${mins ? `:${String(mins).padStart(2, '0')}` : ''}`;
}

/** Circular arc SVG path between longitudes [l0, l1] at radius r. */
export function arc(l0: number, l1: number, r: number, south = false): string {
  const a = pt(l0, r, south);
  const b = pt(l1, r, south);
  const sweep = south ? 1 : 0;
  return `M${f1(a[0])} ${f1(a[1])}A${r} ${r} 0 0 ${sweep} ${f1(b[0])} ${f1(b[1])}`;
}

export function utcHourFromMs(instantMs: number): number {
  return (((instantMs / 3_600_000) % 24) + 24) % 24;
}

export function localHourAtLon(utcHour: number, lon: number): number {
  return utcHour + lon / 15;
}

export function offsetToLon(offsetMinutes: number): number {
  return offsetMinutes / 4;
}

/** Parsed SVG viewBox: origin plus width/height. */
export interface ViewBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function parseViewBox(value: string): ViewBox | null {
  const parts = value
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) return null;
  const [x, y, width, height] = parts as [number, number, number, number];
  return { x, y, width, height };
}

/**
 * Client (viewport) coordinates to SVG user units, honouring the default
 * `preserveAspectRatio="xMidYMid meet"` letterboxing. Round 10 drag-to-explore
 * needs this: the probe is resolved from the pointer angle, not from which
 * wedge element the pointer entered.
 */
export function clientToSvg(
  svg: SVGSVGElement,
  clientX: number,
  clientY: number,
): [number, number] | null {
  const viewBox = parseViewBox(svg.getAttribute('viewBox') ?? '');
  if (viewBox === null || viewBox.width <= 0 || viewBox.height <= 0) return null;
  const rect = svg.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  const scale = Math.min(rect.width / viewBox.width, rect.height / viewBox.height);
  const offsetX = (rect.width - viewBox.width * scale) / 2;
  const offsetY = (rect.height - viewBox.height * scale) / 2;
  return [
    viewBox.x + (clientX - rect.left - offsetX) / scale,
    viewBox.y + (clientY - rect.top - offsetY) / scale,
  ];
}

/**
 * Longitude (degrees east) under an SVG point, or null when the point is not
 * on the disc (outside the rim, or inside the inner gutter). The tolerance
 * matches the prototype: `r <= R + 6` and `r >= 18`.
 */
export function lonAtSvgPoint(x: number, y: number, south = false): number | null {
  const dx = x - C;
  const dy = y - C;
  const r = Math.hypot(dx, dy);
  if (r > R + 6 || r < 18) return null;
  const screenAngle = (Math.atan2(dy, dx) * 180) / Math.PI;
  // midRad(lon) = 90 - lon (north) or 90 + lon (south), so invert it.
  const lon = south ? screenAngle - 90 : 90 - screenAngle;
  return ((((lon + 180) % 360) + 360) % 360) - 180;
}

export function hourLabel(hour24: number): string {
  const h = ((hour24 % 24) + 24) % 24;
  if (h === 0) return '12a';
  if (h === 12) return '12p';
  return `${h % 12}${h < 12 ? 'a' : 'p'}`;
}

export function isWithinOneHour(aOffsetMin: number, bOffsetMin: number): boolean {
  const diff = Math.abs(aOffsetMin - bOffsetMin);
  return diff < 60 || Math.abs(diff - 1440) < 60;
}

/**
 * Compute SVG path for one twilight/night altitude band using bisection per 2° longitude
 * via @time-finder/geo `solarElevation`. Bisection runs from the centre (the
 * pole the view is centred on, ADR-0014) toward the rim: north view from
 * 89.9°N to 62°S, south view from 89.9°S to 62°N.
 */
export function computeNightPathForAltitude(
  instantMs: number,
  altDeg: number,
  south = false,
): string {
  const poleLat = south ? -89.9 : 89.9;
  const rimLat = south ? CLIP - 90 : 90 - CLIP;
  let d = '';
  for (let l = -180; l < 180; l += 2) {
    const lon = l + 1;
    const top = solarElevation(instantMs, poleLat, lon) < altDeg;
    const bot = solarElevation(instantMs, rimLat, lon) < altDeg;
    let r0: number | null = null;
    let r1: number | null = null;
    if (top && bot) {
      r0 = 0;
      r1 = R;
    } else if (top !== bot) {
      let a = poleLat;
      let b = rimLat;
      for (let i = 0; i < 22; i++) {
        const m = (a + b) / 2;
        if (solarElevation(instantMs, m, lon) < altDeg === top) {
          a = m;
        } else {
          b = m;
        }
      }
      const rb = rLat((a + b) / 2, south);
      if (top) {
        r0 = 0;
        r1 = rb;
      } else {
        r0 = rb;
        r1 = R;
      }
    }
    if (r0 !== null && r1 !== null) {
      d += sector(l - 0.15, l + 2.15, r0, r1, south);
    }
  }
  return d;
}

export function computeNightPaths(instantMs: number, south = false): readonly string[] {
  return NIGHT_ALTITUDES_DEG.map((alt) => computeNightPathForAltitude(instantMs, alt, south));
}

export interface StaticRingNotch {
  readonly key: number;
  readonly x1: string;
  readonly y1: string;
  readonly x2: string;
  readonly y2: string;
}

/** Memoize a per-pole static geometry builder (the two views never change). */
function perPole<T>(compute: (south: boolean) => T): (south: boolean) => T {
  let north: T | undefined;
  let southView: T | undefined;
  return (south: boolean) => {
    if (south && southView === undefined) southView = compute(true);
    if (!south && north === undefined) north = compute(false);
    return (south ? southView : north) as T;
  };
}

export const getStaticTintWedges = perPole(
  (south): readonly { readonly key: number; readonly midLon: number; readonly d: string }[] =>
    Array.from({ length: 72 }, (_, idx) => {
      const l = -180 + idx * 5;
      return {
        key: idx,
        midLon: l + 2.5,
        d: sector(l - 0.05, l + 5.05, 0, R, south),
      };
    }),
);

export const getStaticGuttersPath = perPole((south: boolean): string => {
  let g = '';
  for (let k = -12; k < 12; k++) {
    const a = pt(15 * k + 7.5, INNER_GUTTER_R, south);
    const b = pt(15 * k + 7.5, R, south);
    g += `M${f1(a[0])} ${f1(a[1])}L${f1(b[0])} ${f1(b[1])}`;
  }
  return g;
});

export const getStaticRingArcs = perPole(
  (south): readonly { readonly key: number; readonly midLon: number; readonly d: string }[] =>
    Array.from({ length: 144 }, (_, i) => {
      const a = -180 + i * 2.5;
      return {
        key: i,
        midLon: a + 1.25,
        d: arc(a - 0.15, a + 2.65, RING_R, south),
      };
    }),
);

export const getStaticRingNotches = perPole((south): readonly StaticRingNotch[] =>
  Array.from({ length: 24 }, (_, idx) => {
    const k = -12 + idx;
    const a = pt(15 * k + 7.5, RING_R - RING_WIDTH / 2, south);
    const b = pt(15 * k + 7.5, RING_R + RING_WIDTH / 2, south);
    return {
      key: k,
      x1: f1(a[0]),
      y1: f1(a[1]),
      x2: f1(b[0]),
      y2: f1(b[1]),
    };
  }),
);
