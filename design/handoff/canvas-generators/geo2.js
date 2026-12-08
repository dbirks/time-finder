// Chunky, smoothed continents for the round-3 polar map.
const d3 = require('d3-geo');
const tj = require('topojson-client');
const ts = require('topojson-simplify');
const shape = require('d3-shape');
const w = require('world-atlas/countries-110m.json');

const C = 400, R = 330, CLIP = 150;
const p = d3.geoAzimuthalEquidistant().rotate([0, -90]).clipAngle(CLIP)
  .scale(R / (CLIP * Math.PI / 180)).translate([C, C]).precision(0.6);

function rings(geo) {
  const out = []; let cur = null;
  const ctx = {
    moveTo(x, y) { cur = [[x, y]]; out.push(cur); },
    lineTo(x, y) { cur.push([x, y]); },
    closePath() {}, arc() {}, rect() {},
  };
  d3.geoPath(p, ctx)(geo);
  return out;
}
const area = r => Math.abs(r.reduce((s, [x, y], i) => { const [x2, y2] = r[(i + 1) % r.length]; return s + x * y2 - x2 * y; }, 0) / 2);
function smooth(geo, minArea, alpha = 0.5) {
  const line = shape.line().curve(shape.curveCatmullRomClosed.alpha(alpha)).digits ? shape.line().curve(shape.curveCatmullRomClosed.alpha(alpha)).digits(1) : shape.line().curve(shape.curveCatmullRomClosed.alpha(alpha));
  return rings(geo).filter(r => area(r) >= minArea).map(r => {
    // drop near-duplicate points so curves stay round
    const pts = r.filter((q, i) => i === 0 || Math.hypot(q[0] - r[i - 1][0], q[1] - r[i - 1][1]) > 3);
    return line(pts);
  }).join('');
}

function simplified(weight) {
  const t = ts.presimplify(JSON.parse(JSON.stringify(w)));
  return ts.simplify(t, weight);
}
const med = simplified(1.2);
const heavy = simplified(5);
const landM = tj.merge(med, med.objects.countries.geometries);
const landH = tj.merge(heavy, heavy.objects.countries.geometries);
const country = (t, id) => tj.feature(t, t.objects.countries.geometries.find(g => g.id === id));

const out = {
  landMed: smooth(landM, 60),
  landHeavy: smooth(landH, 140, 0.8),
  usMed: smooth(country(med, '840'), 60),
  inMed: smooth(country(med, '356'), 60),
  usHeavy: smooth(country(heavy, '840'), 140, 0.8),
  inHeavy: smooth(country(heavy, '356'), 140, 0.8),
};
const fs = require('fs');
const g = JSON.parse(fs.readFileSync('geo.json'));
Object.assign(g, out);
fs.writeFileSync('geo.json', JSON.stringify(g));
console.log(Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.length])));
