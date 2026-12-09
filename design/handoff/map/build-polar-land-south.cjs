// Builds map/land-polar-south.json for the Time Finder prototype: south-pole-centred map
// (ADR-0014) down to ~62°N, south enlarged by the same radial power curve as the north
// map, simplified and smoothed Natural Earth land. Seen from above the South Pole, so
// east runs clockwise around the disc (the mirror of the north view).
// Usage: npm install && node build-polar-land-south.cjs   (reference tooling; not part of the pnpm workspace)
const d3 = require('d3-geo');
const tj = require('topojson-client');
const ts = require('topojson-simplify');
const shape = require('d3-shape');
const w = require('world-atlas/countries-110m.json');
const fs = require('fs');

const C = 400, R = 330, CLIP = 152, EXP = 0.74;
const cmax = CLIP * Math.PI / 180;
const g = c => R * Math.pow(c / cmax, EXP);
// Same raw function as build-polar-land.cjs; the south pole centre comes from
// rotate([180, 90]) instead of rotate([0, -90]).
function raw(l, p) {
  const cy = Math.cos(p), c = Math.acos(Math.max(-1, Math.min(1, Math.cos(l) * cy)));
  const k = c ? g(c) / Math.sin(c) : 0;
  return [k * cy * Math.sin(l), k * Math.sin(p)];
}
const proj = d3.geoProjection(raw).rotate([180, 90]).clipAngle(CLIP).scale(1).translate([C, C]).precision(0.4);
const path = d3.geoPath(proj).digits(1);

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

// Sanity probes against the recorded formula r = R*((90+lat)/152)^0.74, angle = 90+lon.
for (const [lon, lat] of [[0, -45], [90, -45], [151.21, -33.87], [-74, 40.71], [0, 61]]) {
  const r = R * Math.pow((90 + lat) / CLIP, EXP), a = (90 + lon) * Math.PI / 180;
  const e = [C + r * Math.cos(a), C + r * Math.sin(a)], p = proj([lon, lat]);
  if (!p || Math.abs(p[0] - e[0]) > 0.6 || Math.abs(p[1] - e[1]) > 0.6) {
    throw new Error(`projection mismatch at ${lon},${lat}: ${p} vs ${e}`);
  }
}

const pkg = {
  projection: { type: 'south-pole azimuthal, radial power curve', center: [C, C], radius: R, clipColatitudeDeg: CLIP, exponent: EXP,
    formula: 'r = R * ((90 + lat) / 152) ^ 0.74; x = C + r*cos(90deg + lon); y = C + r*sin(90deg + lon)' },
  source: 'Natural Earth 110m land via world-atlas countries-110m.json (public domain data, ISC package)',
  processing: 'topojson-simplify planar weight 0.5, merged land, Catmull-Rom closed smoothing alpha 0.5, rings under 25 px^2 dropped',
  land: smooth(land, 25),
};
fs.writeFileSync(require('path').join(__dirname, 'land-polar-south.json'), JSON.stringify(pkg));
console.log('land path chars', pkg.land.length);