/**
 * Solar position, sunrise/sunset and day/night terminator for map shading
 * and per-team daylight context. NEVER used for scheduling: daylight is
 * location/instant dependent and independent of availability (see
 * docs/TECHNICAL_SPEC.md "Location catalog" and docs/DESIGN_BRIEF.md
 * "Visual semantics").
 *
 * Algorithm: the NOAA Solar Calculator equations (Meeus-based), a US
 * Government work in the public domain. Reference:
 * https://gml.noaa.gov/grad/solcalc/calcdetails.html
 *
 * Conventions:
 * - Inputs are epoch milliseconds (UTC instants). No Date.now(), no host
 *   timezone, no hidden current time.
 * - Angles in degrees; lon in [-180, 180).
 * - Solar elevation is geometric: atmospheric refraction is NOT applied.
 * - Sunrise/sunset use the standard event altitude: the geometric centre of
 *   the sun at -0.833° (zenith 90.833°), which already accounts for mean
 *   refraction and the solar radius.
 * - sunTimes returns the sunrise and sunset occurring within
 *   [utcDayStartMs, utcDayStartMs + 24h), i.e. the events nearest that
 *   longitude's local solar noon for the day. For far-eastern longitudes
 *   (e.g. McMurdo) or far-western ones (e.g. Los Angeles) the two events of
 *   a solar day can straddle the UTC day boundary, so the recorded pair may
 *   be sunset-then-sunrise within the same UTC window.
 * - Independent reference fixtures: fixtures/solar-reference.json, generated
 *   by scripts/reference/gen_solar.py with the Python `astral` package.
 */

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;
const MS_PER_DAY = 86_400_000;
const MINUTES_PER_DAY = 1440;

/** Geometric elevation of the sun's centre at sunrise/sunset (degrees). */
export const SUN_EVENT_ELEVATION_DEG = -0.833;

/** Zenith angle of the sunrise/sunset event (90° - (-0.833°)). */
const EVENT_ZENITH_DEG = 90.833;

/** Angular radius of the night hemisphere, degrees (great-circle distance). */
export const NIGHT_RADIUS_DEG = 90.833;

/** Wrap an angle into [0, n). */
function mod(a: number, n: number): number {
  return ((a % n) + n) % n;
}

/** Wrap a longitude into [-180, 180). */
function wrapLon(lon: number): number {
  return mod(lon + 180, 360) - 180;
}

/** Clamp into [-1, 1] for asin/acos safety against float noise. */
function clamp1(x: number): number {
  return Math.min(1, Math.max(-1, x));
}

interface SunState {
  /** Solar declination, degrees. */
  declination: number;
  /** Equation of time, minutes. */
  eqTime: number;
}

/**
 * NOAA solar equations for a Julian-date instant: declination and equation
 * of time. All intermediate angles are handled in degrees.
 */
function sunState(ms: number): SunState {
  const jd = ms / MS_PER_DAY + 2440587.5; // Julian date
  const T = (jd - 2451545.0) / 36525.0; // Julian centuries since J2000.0

  // Geometric mean longitude of the sun (degrees).
  const l0 = mod(280.46646 + T * (36000.76983 + T * 0.0003032), 360);
  // Mean anomaly of the sun (degrees).
  const m = mod(357.52911 + T * (35999.05029 - 0.0001537 * T), 360);
  // Eccentricity of Earth's orbit.
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  // Equation of center of the sun (degrees).
  const C =
    Math.sin(m * DEG) * (1.914602 - T * (0.004817 + T * 0.000014)) +
    Math.sin(2 * m * DEG) * (0.019993 - T * 0.000101) +
    Math.sin(3 * m * DEG) * 0.000289;

  const trueLong = l0 + C;
  // Argument of perihelion (sun's apparent retrograde point), degrees.
  const omega = 125.04 - 1934.136 * T;
  // Apparent longitude of the sun (aberration + nutation correction).
  const appLong = trueLong - 0.00569 - 0.00478 * Math.sin(omega * DEG);

  // Mean obliquity of the ecliptic, then corrected obliquity (degrees).
  const e0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
  const eps = e0 + 0.00256 * Math.cos(omega * DEG);

  // Declination: asin(sin(eps) * sin(apparent longitude)).
  const declination = Math.asin(Math.sin(eps * DEG) * Math.sin(appLong * DEG)) * RAD;

  // Equation of time (minutes).
  const y = Math.tan((eps * DEG) / 2) ** 2;
  const eqTime =
    4 *
    RAD *
    (y * Math.sin(2 * l0 * DEG) -
      2 * e * Math.sin(m * DEG) +
      4 * e * y * Math.sin(m * DEG) * Math.cos(2 * l0 * DEG) -
      0.5 * y * y * Math.sin(4 * l0 * DEG) -
      1.25 * e * e * Math.sin(2 * m * DEG));

  return { declination, eqTime };
}

/** Local mean solar time in minutes for a UTC instant at a longitude. */
function trueSolarTimeMinutes(ms: number, lon: number): number {
  const { eqTime } = sunState(ms);
  const minutesUtc = mod(ms, MS_PER_DAY) / 60_000;
  return mod(minutesUtc + eqTime + 4 * lon, MINUTES_PER_DAY);
}

/** Solar hour angle in degrees (positive after local solar noon). */
function hourAngleDeg(ms: number, lon: number): number {
  return trueSolarTimeMinutes(ms, lon) / 4 - 180;
}

export interface SubsolarPoint {
  /** Latitude of the point where the sun is at zenith, degrees. */
  lat: number;
  /** Longitude of that point, degrees in [-180, 180). */
  lon: number;
}

/**
 * Point on Earth where the sun is at the zenith at the given instant.
 * Latitude equals the solar declination; longitude is the meridian where
 * apparent solar time is 12:00.
 */
export function subsolarPoint(ms: number): SubsolarPoint {
  const { declination, eqTime } = sunState(ms);
  const minutesUtc = mod(ms, MS_PER_DAY) / 60_000;
  const lon = wrapLon((720 - minutesUtc - eqTime) / 4);
  return { lat: declination, lon };
}

/**
 * Geometric solar elevation (degrees), refraction NOT applied. Positive
 * above the horizon.
 */
export function solarElevation(ms: number, lat: number, lon: number): number {
  const { declination } = sunState(ms);
  const ha = hourAngleDeg(ms, lon);
  const sinEl =
    Math.sin(lat * DEG) * Math.sin(declination * DEG) +
    Math.cos(lat * DEG) * Math.cos(declination * DEG) * Math.cos(ha * DEG);
  return Math.asin(clamp1(sinEl)) * RAD;
}

/** True when the sun is above the standard sunrise/sunset altitude. */
export function isDaylight(ms: number, lat: number, lon: number): boolean {
  return solarElevation(ms, lat, lon) > SUN_EVENT_ELEVATION_DEG;
}

/**
 * Hour angle (degrees) at which the sun crosses the event zenith, or null
 * when it never does (polar day/night): acos domain error.
 */
function eventHourAngleDeg(lat: number, declination: number): number | null {
  const cosHa =
    (Math.cos(EVENT_ZENITH_DEG * DEG) - Math.sin(lat * DEG) * Math.sin(declination * DEG)) /
    (Math.cos(lat * DEG) * Math.cos(declination * DEG));
  if (cosHa > 1 || cosHa < -1) return null;
  return Math.acos(cosHa) * RAD;
}

/** Minutes of UTC at local solar noon for an anchor instant and longitude. */
function solarNoonMinutes(anchorMs: number, lon: number): number {
  const { eqTime } = sunState(anchorMs);
  return mod(720 - 4 * lon - eqTime, MINUTES_PER_DAY);
}

/**
 * Sunrise (sign +1) or sunset (sign -1) anchored at `anchorMs`, iterating
 * the NOAA solar parameters at the event instant (the spreadsheet's own
 * convergence method). Returns null when the sun never crosses the event
 * zenith (polar day/night).
 */
function anchoredEventMs(anchorMs: number, lat: number, lon: number, sign: 1 | -1): number | null {
  // Rough guess: six hours from local solar noon.
  let t = solarNoonMinutes(anchorMs, lon) - sign * 360;
  for (let i = 0; i < 3; i++) {
    const { declination, eqTime } = sunState(anchorMs + t * 60_000);
    const ha = eventHourAngleDeg(lat, declination);
    if (ha === null) return null;
    t = 720 - 4 * lon - eqTime - sign * 4 * ha;
  }
  return anchorMs + t * 60_000;
}

/** First event of the given sign within [start, start + 24h), or null. */
function eventInWindow(
  utcDayStartMs: number,
  lat: number,
  lon: number,
  sign: 1 | -1,
): number | null {
  const windowEnd = utcDayStartMs + MS_PER_DAY;
  // The event of a solar day can belong to the neighbouring UTC day for
  // far-eastern/far-western longitudes, so try anchors day-1, day, day+1.
  for (const k of [-1, 0, 1]) {
    const ev = anchoredEventMs(utcDayStartMs + k * MS_PER_DAY, lat, lon, sign);
    if (ev !== null && ev >= utcDayStartMs && ev < windowEnd) return ev;
  }
  return null;
}

export type SunDay =
  | { kind: 'normal'; sunriseMs: number; sunsetMs: number }
  | { kind: 'polar_day' }
  | { kind: 'polar_night' };

/**
 * Sunrise and sunset for the UTC day starting at `utcDayStartMs`: the events
 * occurring within [utcDayStartMs, +24h), i.e. the events nearest that
 * longitude's local solar noon. Standard -0.833° geometric altitude;
 * refraction is not applied.
 */
export function sunTimes(utcDayStartMs: number, lat: number, lon: number): SunDay {
  const sunriseMs = eventInWindow(utcDayStartMs, lat, lon, 1);
  const sunsetMs = eventInWindow(utcDayStartMs, lat, lon, -1);
  if (sunriseMs !== null && sunsetMs !== null) {
    return { kind: 'normal', sunriseMs, sunsetMs };
  }
  // No crossing of the event altitude: classify by the elevation at the
  // day's local solar noon.
  const noonMs = utcDayStartMs + solarNoonMinutes(utcDayStartMs, lon) * 60_000;
  return solarElevation(noonMs, lat, lon) > SUN_EVENT_ELEVATION_DEG
    ? { kind: 'polar_day' }
    : { kind: 'polar_night' };
}

/**
 * Closed ring of [lon, lat] vertices tracing the night-hemisphere boundary:
 * the great circle 90.833° from the subsolar point (d3-geo order). Suitable
 * for filling the night side on a map. Default step: 2°.
 */
export function terminatorPolygon(ms: number, stepDeg: number = 2): [number, number][] {
  const { lat, lon } = subsolarPoint(ms);
  const r = NIGHT_RADIUS_DEG * DEG;
  const steps = Math.max(1, Math.round(360 / stepDeg));
  const points: [number, number][] = [];
  for (let i = 0; i < steps; i++) {
    const bearing = i * stepDeg * DEG;
    // Great-circle destination from the subsolar point (spherical law of
    // cosines / four-parts formula rearranged for a given bearing).
    const sinLat =
      Math.sin(lat * DEG) * Math.cos(r) + Math.cos(lat * DEG) * Math.sin(r) * Math.cos(bearing);
    const ptLat = Math.asin(clamp1(sinLat)) * RAD;
    const ptLon =
      lon +
      Math.atan2(
        Math.sin(bearing) * Math.sin(r) * Math.cos(lat * DEG),
        Math.cos(r) - Math.sin(lat * DEG) * sinLat,
      ) *
        RAD;
    points.push([wrapLon(ptLon), ptLat]);
  }
  // Close the ring: first vertex repeated at the end.
  const first = points[0];
  if (first) points.push([first[0], first[1]]);
  return points;
}

/**
 * Night-hemisphere disc for d3.geoCircle: the antisolar point as centre and
 * the 90.833° great-circle radius. Combine with the terminator ring for
 * day/night map shading.
 */
export function nightCircle(ms: number): {
  center: [number, number];
  radiusDeg: number;
} {
  const { lat, lon } = subsolarPoint(ms);
  // Antisolar point: latitude negated, longitude opposite.
  const antiLon = mod(lon + 180 + 180, 360) - 180;
  return { center: [antiLon, -lat], radiusDeg: NIGHT_RADIUS_DEG };
}
