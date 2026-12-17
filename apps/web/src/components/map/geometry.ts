export const C = 400;
export const R = 330;
export const CLIP = 152;
export const EXP = 0.74;

/**
 * Final design (ADR-0022 item 3): one viewBox for the phone and the desktop
 * disc. `10 10 780 780` centres the 800-unit drawing and leaves the 90 units
 * of margin outside the rim that the sun (at R + 30, radius 13, rays to 24)
 * needs.
 */
export const FINAL_VIEWBOX = '10 10 780 780';

export const INNER_GUTTER_R = 22;

/** Sky-tint sub-wedges are 0.5° wide. */
export const TINT_STEP_DEG = 0.5;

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
 * `preserveAspectRatio="xMidYMid meet"` letterboxing. Drag-to-explore needs
 * this: the probe is resolved from the pointer angle, not from which wedge
 * element the pointer entered. The sun drag shares it.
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
  return screenAngleToLon(dx, dy, south);
}

/**
 * Longitude (degrees east, [-180, 180)) of any point round the centre, no
 * radius limit. Used by the sun drag, whose pointer leaves the disc.
 */
export function screenAngleToLon(dx: number, dy: number, south = false): number {
  const screenAngle = (Math.atan2(dy, dx) * 180) / Math.PI;
  // midRad(lon) = 90 - lon (north) or 90 + lon (south), so invert it.
  const lon = south ? screenAngle - 90 : 90 - screenAngle;
  return ((((lon + 180) % 360) + 360) % 360) - 180;
}

/** Wrap a signed angle difference in degrees to [-180, 180). */
export function wrapAngle180(delta: number): number {
  return (((((delta % 360) + 360) % 360) + 180) % 360) - 180;
}

export function isWithinOneHour(aOffsetMin: number, bOffsetMin: number): boolean {
  const diff = Math.abs(aOffsetMin - bOffsetMin);
  return diff < 60 || Math.abs(diff - 1440) < 60;
}

// ---------------------------------------------------------------- sun ----

/**
 * Final design "The sun" (README items 9, ADR-0022 item 3): just outside the
 * rim. The group is drawn once at longitude 0 (straight down) and turned into
 * place with a rotation about the disc centre; ADR-0024 item 6 drives that
 * rotation with a small frame follower instead of a CSS transition.
 */
export const SUN_DISTANCE = R + 30;
export const SUN_DISC_R = 13;
export const SUN_RAY_INNER = 18;
export const SUN_RAY_OUTER = 24;
/** Transparent hit circle round the sun, so it is easy to grab. */
export const SUN_HIT_R = 34;

/**
 * Continuous rotation (degrees) that puts the sun — drawn at longitude 0 — at
 * subsolar longitude `sunLon`. North view turns counter-clockwise with the
 * longitude, the south view the other way round (it mirrors).
 */
export function sunRotateDeg(sunLon: number, south = false): number {
  if (south) return sunLon;
  const north = -sunLon;
  return north === 0 ? 0 : north; // keep +0 out of the style string
}

/**
 * Unwrap `target` (the wanted rotation, any degrees) to the branch nearest
 * `previous`, so the transition always takes the short way round even across
 * midnight (README "Motion").
 */
export function unwrapAngle(previous: number, target: number): number {
  return target + Math.round((previous - target) / 360) * 360;
}

/**
 * The meeting instant that puts the sun at `pointerLon` when it sat at
 * `sunLon` at `baseMs`: the longitude difference in degrees is minutes of
 * time × 4 (the sun one hour east per hour earlier). Result snapped to the
 * 15-minute grid, as the time bar does.
 */
export function instantFromSunDrag(baseMs: number, sunLon: number, pointerLon: number): number {
  const deltaDeg = wrapAngle180(pointerLon - sunLon);
  const rawMs = baseMs - deltaDeg * 4 * 60_000;
  return Math.round(rawMs / 900_000) * 900_000;
}

// ------------------------------------------------------------ static ----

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

/**
 * Round 24 (ADR-0024 item 5): the sky tint uses 0.5° sub-wedges (was 1.25°),
 * so the colour band across the ocean reads as a gradient instead of flat
 * blocks. Each wedge's visible cell is [l, l + step]; its path extends one
 * more full step under the next wedge, which is painted over it, so every
 * shared edge is anti-aliased against a neighbour of almost the same colour
 * and the background never shows through. The last wedge's extension crosses
 * +180 and is painted last over the first wedge's cell, closing the seam at
 * the wrap-around too. The paths are static per pole; only the fill changes
 * with the instant.
 */
export const getStaticTintWedges = perPole(
  (south): readonly { readonly key: number; readonly midLon: number; readonly d: string }[] =>
    Array.from({ length: Math.round(360 / TINT_STEP_DEG) }, (_, idx) => {
      const l = -180 + idx * TINT_STEP_DEG;
      return {
        key: idx,
        midLon: l + TINT_STEP_DEG / 2,
        d: sector(l, l + 2 * TINT_STEP_DEG, 0, R, south),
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
