// Builds map/land-polar.json for the Time Finder prototype: north-pole-centred map down to ~62°S,
// north enlarged by a radial power curve, simplified and smoothed Natural Earth land.
// Usage: npm install && node build-polar-land.cjs   (reference tooling; not part of the pnpm workspace)
const d3 = require('d3-geo');
const tj = require('topojson-client');
const ts = require('topojson-simplify');
const shape = require('d3-shape');
const w = require('world-atlas/countries-110m.json');
const fs = require('fs');

const C = 400, R = 330, CLIP = 152, EXP = 0.74;
const cmax = CLIP * Math.PI / 180;
const g = c => R * Math.pow(c / cmax, EXP);
function raw(l, p) {
  const cy = Math.cos(p), c = Math.acos(Math.max(-1, Math.min(1, Math.cos(l) * cy)));
  const k = c ? g(c) / Math.sin(c) : 0;
  return [k * cy * Math.sin(l), k * Math.sin(p)];
}
const proj = d3.geoProjection(raw).rotate([0, -90]).clipAngle(CLIP).scale(1).translate([C, C]).precision(0.4);
const path = d3.geoPath(proj).digits(1);
const rOf = lat => g((90 - lat) * Math.PI / 180);

function rings(geo) {
  const out = []; let cur = null;
  d3.geoPath(proj, { moveTo(x, y) { cur = [[x, y]]; out.push(cur); }, lineTo(x, y) { cur.push([x, y]); }, closePath() {} })(geo);
  return out;
}
const area = r => Math.abs(r.reduce((s, [x, y], i) => { const [x2, y2] = r[(i + 1) % r.length]; return s + x * y2 - x2 * y; }, 0) / 2);
const line = shape.line().curve(shape.curveCatmullRomClosed.alpha(0.5));
const fmt = d => d.replace(/(\d+\.\d)\d+/g, '$1');
const smooth = (geo, minA) => rings(geo).filter(r => area(r) >= minA).map(r => fmt(line(r.filter((q, i) => i === 0 || Math.hypot(q[0] - r[i - 1][0], q[1] - r[i - 1][1]) > 2.5)))).join('');

const t = ts.simplify(ts.presimplify(JSON.parse(JSON.stringify(w))), 0.5);
const land = tj.merge(t, t.objects.countries.geometries);
const ctry = id => tj.feature(t, t.objects.countries.geometries.find(x => x.id === id));

// sun
const T = Date.UTC(2026, 11, 7, 15, 0, 0);
const jd = T / 86400000 + 2440587.5, n = jd - 2451545.0;
const L = (280.46 + 0.9856474 * n) % 360, gm = (357.528 + 0.9856003 * n) * Math.PI / 180;
const lam = (L + 1.915 * Math.sin(gm) + 0.02 * Math.sin(2 * gm)) * Math.PI / 180, eps = (23.439 - 0.0000004 * n) * Math.PI / 180;
const dec = Math.asin(Math.sin(eps) * Math.sin(lam)), ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam));
let slon = (ra * 180 / Math.PI - ((18.697374558 + 24.06570982441908 * n) % 24) * 15) % 360; if (slon > 180) slon -= 360; if (slon < -180) slon += 360;
const sub = [slon, dec * 180 / Math.PI], anti = [sub[0] + 180 > 180 ? sub[0] - 180 : sub[0] + 180, -sub[1]];
const night = [90, 84, 78, 72].map(r => path(d3.geoCircle().center(anti).radius(r).precision(1)()));

const cities = { la: [-118.24, 34.05], ny: [-74.0, 40.71], kol: [88.36, 22.57], syd: [151.21, -33.87], lon: [-0.13, 51.51], ber: [13.4, 52.52] };
const out = {
  C, R, CLIP, EXP, sub, anti,
  land4: smooth(land, 25), us4: smooth(ctry('840'), 25), in4: smooth(ctry('356'), 25), au4: smooth(ctry('036'), 25),
  night4: night,
  grat4: [60, 30, 0, -30, -60].map(lat => ({ lat, r: +rOf(lat).toFixed(1) })),
  cities4: Object.fromEntries(Object.entries(cities).map(([k, v]) => [k, proj(v).map(x => +x.toFixed(1))])),
  sunxy: proj(sub).map(x => +x.toFixed(1)),
};
const pkg = {
  projection: { type: 'north-pole azimuthal, radial power curve', center: [C, C], radius: R, clipColatitudeDeg: CLIP, exponent: EXP,
    formula: 'r = R * ((90 - lat) / 152) ^ 0.74; x = C + r*cos(90deg - lon); y = C + r*sin(90deg - lon)' },
  source: 'Natural Earth 110m land via world-atlas countries-110m.json (public domain data, ISC package)',
  processing: 'topojson-simplify planar weight 0.5, merged land, Catmull-Rom closed smoothing alpha 0.5, rings under 25 px^2 dropped',
  land: out.land4,
};
fs.writeFileSync(require('path').join(__dirname, 'land-polar.json'), JSON.stringify(pkg));
console.log('land path chars', out.land4.length, 'subsolar for 2026-12-07T15:00Z', sub.map(v => v.toFixed(2)));
