// Builds polar (north-pole-centered azimuthal equidistant) map geometry for Time Finder mockups.
const d3 = require('d3-geo');
const tj = require('topojson-client');
const w = require('world-atlas/countries-110m.json');

const SIZE = 800, C = 400, R = 330, CLIP = 150; // colatitude clip: lat -60 at the rim
const p = d3.geoAzimuthalEquidistant().rotate([0, -90]).clipAngle(CLIP)
  .scale(R / (CLIP * Math.PI / 180)).translate([C, C]).precision(0.4);
const path = d3.geoPath(p).digits(1);

const countries = tj.feature(w, w.objects.countries);
const land = tj.feature(w, w.objects.land);
const borders = tj.mesh(w, w.objects.countries, (a, b) => a !== b);

// --- Sun position for the selected instant (NOAA approximation) ---
const T = Date.UTC(2026, 11, 7, 15, 0, 0);
function sun(t) {
  const jd = t / 86400000 + 2440587.5, n = jd - 2451545.0;
  const L = (280.46 + 0.9856474 * n) % 360, g = (357.528 + 0.9856003 * n) * Math.PI / 180;
  const lam = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * Math.PI / 180;
  const eps = (23.439 - 0.0000004 * n) * Math.PI / 180;
  const dec = Math.asin(Math.sin(eps) * Math.sin(lam));
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam));
  const gmst = (18.697374558 + 24.06570982441908 * n) % 24;
  let lon = (ra * 180 / Math.PI - gmst * 15) % 360;
  if (lon > 180) lon -= 360; if (lon < -180) lon += 360;
  return [lon, dec * 180 / Math.PI];
}
const sub = sun(T);
const anti = [sub[0] > 0 ? sub[0] - 180 : sub[0] + 180, -sub[1]];
const night = [90, 84, 78, 72].map(r => path(d3.geoCircle().center(anti).radius(r).precision(1)()));

// terminator split into sunrise / sunset halves
function dest([lon, lat], az, dist) {
  const r = Math.PI / 180, f1 = lat * r, l1 = lon * r, b = az * r, d = dist * r;
  const f2 = Math.asin(Math.sin(f1) * Math.cos(d) + Math.cos(f1) * Math.sin(d) * Math.cos(b));
  const l2 = l1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(f1), Math.cos(d) - Math.sin(f1) * Math.sin(f2));
  return [((l2 / r + 540) % 360) - 180, f2 / r];
}
const rise = [], set = [];
for (let a = 0; a <= 360; a += 2) {
  const q = dest(sub, a, 90);
  if (q[1] < 90 - CLIP + 1) continue;
  let dl = ((q[0] - sub[0] + 540) % 360) - 180;
  (dl < 0 ? rise : set).push(p(q));
}
const sortByAngle = pts => pts.sort((a, b) => Math.atan2(a[1] - C, a[0] - C) - Math.atan2(b[1] - C, b[0] - C));
const poly = pts => 'M' + pts.map(q => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('L');
// order points along the curve by latitude (pole-ward to rim) for clean polylines
const byR = pts => pts.slice().sort((a, b) => Math.hypot(a[0] - C, a[1] - C) - Math.hypot(b[0] - C, b[1] - C));

// --- angles, slices ---
const ang = lon => (90 - lon) * Math.PI / 180; // screen angle (y down)
const pt = (lon, r) => [C + r * Math.cos(ang(lon)), C + r * Math.sin(ang(lon))];
function sector(l0, l1, r0, r1) {
  const a = pt(l0, r1), b = pt(l1, r1), c = pt(l1, r0), d = pt(l0, r0);
  const f = v => v.toFixed(1);
  if (r0 <= 0) return `M${C} ${C}L${f(a[0])} ${f(a[1])}A${r1} ${r1} 0 0 0 ${f(b[0])} ${f(b[1])}Z`;
  return `M${f(a[0])} ${f(a[1])}A${r1} ${r1} 0 0 0 ${f(b[0])} ${f(b[1])}L${f(c[0])} ${f(c[1])}A${r0} ${r0} 0 0 1 ${f(d[0])} ${f(d[1])}Z`;
}
const zones = [];
for (let k = -11; k <= 12; k++) zones.push({ k, l0: 15 * k - 7.5, l1: 15 * k + 7.5, local: (15 + k + 24) % 24 });

const cities = {
  la: { name: 'Los Angeles', ll: [-118.24, 34.05] },
  ny: { name: 'New York', ll: [-74.0, 40.71] },
  kol: { name: 'Kolkata', ll: [88.36, 22.57] },
  lon: { name: 'London', ll: [-0.13, 51.51] },
};
for (const c of Object.values(cities)) c.xy = p(c.ll).map(v => +v.toFixed(1));

// land subset intersecting a longitude range, for the lifted slice copy
function subset(l0, l1) {
  const fs = countries.features.filter(f => {
    const [[x0], [x1]] = d3.geoBounds(f);
    if (x0 > x1) return l1 >= x0 || l0 <= x1; // crosses antimeridian
    return x1 >= l0 && x0 <= l1;
  });
  return path({ type: 'FeatureCollection', features: fs });
}

const grat = [30, 0, -30].map(lat => ({ lat, r: (90 - lat) / CLIP * R }));

const out = {
  SIZE, C, R, sub, anti,
  land: path(land), borders: path(borders), sphere: path({ type: 'Sphere' }),
  night, rise: poly(byR(rise)), set: poly(byR(set)),
  riseEnd: byR(rise).slice(-1)[0], setEnd: byR(set).slice(-1)[0],
  zones, cities, grat,
  slices: Object.fromEntries([
    ['pt', [-127.5, -112.5]], ['et', [-82.5, -67.5]], ['ist', [75, 90]], ['gmt', [-7.5, 7.5]],
  ].map(([k, [a, b]]) => [k, { l0: a, l1: b, sub: subset(a, b) }])),
};
// helpers exported as precomputed strings
out.sectorFn = null;
require('fs').writeFileSync(process.argv[2], JSON.stringify(out));
console.log('subsolar', sub.map(v => v.toFixed(2)), 'rise pts', rise.length, 'set pts', set.length,
  'bytes', JSON.stringify(out).length, 'cities', JSON.stringify(Object.fromEntries(Object.entries(cities).map(([k, v]) => [k, v.xy]))));
