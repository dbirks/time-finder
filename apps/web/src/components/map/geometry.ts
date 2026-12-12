import { subsolarPoint } from '@time-finder/geo';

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

/** Round 11: night columns and sky-tint sub-wedges are 1° and 1.25° wide. */
export const NIGHT_COLUMN_DEG = 1;
export const TINT_STEP_DEG = 1.25;

/**
 * Round 11: the desktop hover label is anchored, not attached to the pointer.
 * It is centred on `pt(lon, R + HOVER_LABEL_OFFSET)`, just outside the rim and
 * the sky ring (whose outer edge is RING_R + RING_WIDTH / 2 = 373), so it sits
 * still while the pointer moves inside the slice and never covers it.
 */
export const HOVER_LABEL_OFFSET = 96;

/** Padding, in client pixels, the anchored label keeps inside its container. */
export const HOVER_LABEL_MARGIN_PX = 8;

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
 * Inverse of {@link clientToSvg}: an SVG user point to client (viewport)
 * coordinates, honouring the same letterboxing. The anchored hover label is
 * placed from a map point, not from the pointer.
 */
export function svgToClient(svg: SVGSVGElement, x: number, y: number): [number, number] | null {
  const viewBox = parseViewBox(svg.getAttribute('viewBox') ?? '');
  if (viewBox === null || viewBox.width <= 0 || viewBox.height <= 0) return null;
  const rect = svg.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  const scale = Math.min(rect.width / viewBox.width, rect.height / viewBox.height);
  const offsetX = (rect.width - viewBox.width * scale) / 2;
  const offsetY = (rect.height - viewBox.height * scale) / 2;
  return [
    rect.left + offsetX + (x - viewBox.x) * scale,
    rect.top + offsetY + (y - viewBox.y) * scale,
  ];
}

/**
 * The anchored hover-label position, in client pixels relative to the map
 * container: the anchor is `pt(lon, R + HOVER_LABEL_OFFSET)`, moved to client
 * space and then clamped so the whole label stays inside the container (a
 * label near the edge of the disc would otherwise hang off it).
 */
export function anchoredLabelPosition(
  anchor: readonly [number, number],
  container: { readonly width: number; readonly height: number },
  label: { readonly width: number; readonly height: number },
  marginPx = HOVER_LABEL_MARGIN_PX,
): { x: number; y: number } {
  const halfW = label.width / 2;
  const halfH = label.height / 2;
  const minX = marginPx + halfW;
  const maxX = Math.max(minX, container.width - marginPx - halfW);
  const minY = marginPx + halfH;
  const maxY = Math.max(minY, container.height - marginPx - halfH);
  return {
    x: Math.min(maxX, Math.max(minX, anchor[0])),
    y: Math.min(maxY, Math.max(minY, anchor[1])),
  };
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
 * One 1° column of a night band: the dark radial interval [r0, r1] for that
 * longitude, in map units from the centred pole. `null` means the column is
 * lit all the way (no dark part between the centre pole and the rim).
 */
export interface NightColumn {
  readonly lon: number;
  readonly r0: number;
  readonly r1: number;
}

const NIGHT_BISECTIONS = 22;

/**
 * "Is this latitude/longitude below the given solar altitude?" for one
 * instant. This is @time-finder/geo's `solarElevation` compared with an
 * altitude, but the NOAA position is evaluated once per instant instead of
 * once per sample: sin(el) < sin(alt) is the same inequality the package
 * computes from declination and hour angle, and the subsolar point gives
 * both from a single call. Bisection over ~650 samples per band would
 * otherwise re-derive the sun's position tens of thousands of times.
 */
function darkBelow(instantMs: number, altDeg: number): (lat: number, lon: number) => boolean {
  const { lat: declination, lon: subLon } = subsolarPoint(instantMs);
  const sinAlt = Math.sin(rad(altDeg));
  const sinDec = Math.sin(rad(declination));
  const cosDec = Math.cos(rad(declination));
  return (lat, lon) =>
    Math.sin(rad(lat)) * sinDec + Math.cos(rad(lat)) * cosDec * Math.cos(rad(lon - subLon)) <
    sinAlt;
}

/**
 * The dark interval per 1° column of longitude for one altitude band, from
 * the centre (the pole the view is centred on, ADR-0014) toward the rim:
 * north view 89.9°N → 62°S, south view 89.9°S → 62°N. The boundary latitude
 * is found by bisection; the column is sampled at its centre longitude.
 */
export function nightColumns(
  instantMs: number,
  altDeg: number,
  south = false,
): readonly (NightColumn | null)[] {
  const dark = darkBelow(instantMs, altDeg);
  const poleLat = south ? -89.9 : 89.9;
  const rimLat = south ? CLIP - 90 : 90 - CLIP;
  const out: (NightColumn | null)[] = [];
  for (let l = -180; l < 180; l += NIGHT_COLUMN_DEG) {
    const lon = l + NIGHT_COLUMN_DEG / 2;
    const top = dark(poleLat, lon);
    const bot = dark(rimLat, lon);
    if (top && bot) {
      out.push({ lon: l, r0: 0, r1: R });
      continue;
    }
    if (!top && !bot) {
      out.push(null);
      continue;
    }
    let a = poleLat;
    let b = rimLat;
    for (let i = 0; i < NIGHT_BISECTIONS; i++) {
      const m = (a + b) / 2;
      if (dark(m, lon) === top) {
        a = m;
      } else {
        b = m;
      }
    }
    const rb = rLat((a + b) / 2, south);
    out.push(top ? { lon: l, r0: 0, r1: rb } : { lon: l, r0: rb, r1: R });
  }
  return out;
}

/** Runs of consecutive dark columns; a lit column ends a run. */
export function nightRuns(
  columns: readonly (NightColumn | null)[],
): readonly (readonly NightColumn[])[] {
  const runs: NightColumn[][] = [];
  let run: NightColumn[] = [];
  for (const column of columns) {
    if (column === null) {
      if (run.length > 0) runs.push(run);
      run = [];
      continue;
    }
    run.push(column);
  }
  if (run.length > 0) runs.push(run);
  return runs;
}

function polyline(points: readonly (readonly [number, number])[]): string {
  let d = '';
  for (const [x, y] of points) d += `L${f1(x)} ${f1(y)}`;
  return d;
}

/**
 * Round 11: one closed polygon per run of dark columns -- the outer edge
 * forward, the inner edge back -- instead of a wedge per column. The stepped
 * wedges looked blocky; at 1° the polyline reads as a smooth boundary. The
 * run is extended half a column at each end so every dark column is covered.
 */
export function nightRunPath(run: readonly NightColumn[], south = false): string {
  if (run.length === 0) return '';
  const half = NIGHT_COLUMN_DEG / 2;
  const first = run[0]!;
  const last = run[run.length - 1]!;
  const outer: (readonly [number, number])[] = [pt(first.lon - half, first.r1, south)];
  const inner: (readonly [number, number])[] = [pt(first.lon - half, first.r0, south)];
  for (const column of run) {
    outer.push(pt(column.lon + half, column.r1, south));
    inner.push(pt(column.lon + half, column.r0, south));
  }
  outer.push(pt(last.lon + half, last.r1, south));
  inner.push(pt(last.lon + half, last.r0, south));
  // The first point needs a move (`M`), the rest are lines: prefixing the
  // whole polyline with `M` would emit the invalid `ML…` command.
  const [x0, y0] = outer[0]!;
  return `M${f1(x0)} ${f1(y0)}${polyline(outer.slice(1))}${polyline([...inner].reverse())}Z`;
}

/** One night band as SVG path data: one closed polygon per run of dark columns. */
export function computeNightPathForAltitude(
  instantMs: number,
  altDeg: number,
  south = false,
): string {
  return nightRuns(nightColumns(instantMs, altDeg, south))
    .map((run) => nightRunPath(run, south))
    .join('');
}

/**
 * Night bands for one instant and pole. The sun moves about 0.25° of
 * longitude a minute, so the paths are memoised per minute (and per pole);
 * the start screen ticks the instant once a minute (ADR-0013).
 */
const NIGHT_CACHE_LIMIT = 8;
const nightCache = new Map<string, readonly string[]>();

export function computeNightPaths(instantMs: number, south = false): readonly string[] {
  const key = `${Math.round(instantMs / 60_000)}|${south ? 's' : 'n'}`;
  const cached = nightCache.get(key);
  if (cached !== undefined) return cached;
  const paths = NIGHT_ALTITUDES_DEG.map((alt) =>
    computeNightPathForAltitude(instantMs, alt, south),
  );
  nightCache.set(key, paths);
  while (nightCache.size > NIGHT_CACHE_LIMIT) {
    const oldest = nightCache.keys().next().value;
    if (oldest === undefined) break;
    nightCache.delete(oldest);
  }
  return paths;
}

/** Drop the memoised night bands (tests and the map sheet). */
export function clearNightCache(): void {
  nightCache.clear();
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

/**
 * Round 11: the sky tint uses 1.25° sub-wedges (was 5°), so the colour band
 * across the ocean reads as a gradient instead of 24 flat blocks. The paths
 * are static per pole; only the fill changes with the instant.
 */
export const getStaticTintWedges = perPole(
  (south): readonly { readonly key: number; readonly midLon: number; readonly d: string }[] =>
    Array.from({ length: Math.round(360 / TINT_STEP_DEG) }, (_, idx) => {
      const l = -180 + idx * TINT_STEP_DEG;
      return {
        key: idx,
        midLon: l + TINT_STEP_DEG / 2,
        d: sector(l - 0.04, l + TINT_STEP_DEG + 0.04, 0, R, south),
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

export const RIM_HOUR_R = R + 30;
export const RIM_HOUR_FONT_SIZE = 28;
/** Phone start screen viewBox: just enough margin outside R for 3-hour rim labels. */
export const RIM_VIEWBOX = '8 8 784 784';

/** Normalise a longitude in degrees into [-180, 180). */
export function normaliseLon(lon: number): number {
  const wrapped = ((((lon + 180) % 360) + 360) % 360) - 180;
  return wrapped === 0 ? 0 : wrapped;
}

/** Shortest angular separation in degrees [0, 180] between two longitudes. */
export function angularDistanceDeg(a: number, b: number): number {
  const diff = Math.abs(a - b) % 360;
  return diff > 180 ? 360 - diff : diff;
}

/** Compact uppercase hour label: '12A', '3A', '6P', etc. */
export function hourLabelShort(hour24: number): string {
  const h = ((Math.floor(hour24) % 24) + 24) % 24;
  if (h === 0) return '12A';
  if (h === 12) return '12P';
  return `${h % 12}${h < 12 ? 'A' : 'P'}`;
}

export interface RimHourPosition {
  readonly hour: number;
  readonly lon: number;
  readonly label: string;
}

/**
 * Whole-hour rim positions at `instantMs` (ADR-0017 item 2): for each whole
 * hour `h` with `h % stepHours === 0`, longitude is normalised `(h - utcHour) * 15`
 * in [-180, 180), where mean solar time equals `h`.
 */
export function rimHourPositions(instantMs: number, stepHours = 1): readonly RimHourPosition[] {
  if (!Number.isFinite(stepHours) || stepHours <= 0) return [];
  const utcH = utcHourFromMs(instantMs);
  const out: RimHourPosition[] = [];
  for (let h = 0; h < 24; h++) {
    if (h % stepHours !== 0) continue;
    out.push({
      hour: h,
      lon: normaliseLon((h - utcH) * 15),
      label: hourLabelShort(h),
    });
  }
  return out;
}

/**
 * Rim hour labels closer to the rim sun than this (degrees of longitude) are
 * hidden — the sun glyph and the label would sit on top of each other
 * (round 19 fix #1).
 */
export const RIM_SUN_CLEARANCE_DEG = 14;

/**
 * Drop the rim hour labels that collide with the rim sun at `sunLon`: keep a
 * label only when its shortest angular distance from the sun is at least
 * `clearanceDeg` (ADR-0017 item 2 + ADR-0018 item 6, round 19 fix #1).
 */
export function rimHourPositionsAwayFromSun(
  positions: readonly RimHourPosition[],
  sunLon: number,
  clearanceDeg = RIM_SUN_CLEARANCE_DEG,
): readonly RimHourPosition[] {
  if (!Number.isFinite(sunLon) || !Number.isFinite(clearanceDeg)) return [...positions];
  return positions.filter((pos) => angularDistanceDeg(pos.lon, sunLon) >= clearanceDeg);
}
