/**
 * Run src/cold-one.ts once per candidate in a fresh Node process so the cold
 * numbers are not polluted by modules another candidate already loaded.
 *
 * Run: node scripts/cold-latency.mjs
 */
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const CANDIDATES = [
  'js-joda-full',
  'js-joda-lifetime-range',
  'js-joda-60-year-range',
  'js-joda-10-year-range',
  'js-joda-4-year-range',
  'moment-full',
  'moment-1970-2030',
  'moment-10-year-range',
  'host-intl',
];

const RUNS = 5;

/** Bare node startup, so the reader can subtract the harness floor. */
function nodeFloor() {
  const samples = [];
  for (let i = 0; i < RUNS; i += 1) {
    const t = process.hrtime.bigint();
    execFileSync(process.execPath, ['-e', ''], { encoding: 'utf8', cwd: root });
    samples.push(Number(process.hrtime.bigint() - t) / 1e6);
  }
  samples.sort((a, b) => a - b);
  return samples[Math.floor(RUNS / 2)];
}

const floorMs = nodeFloor();
const rows = [];
for (const candidate of CANDIDATES) {
  const samples = [];
  for (let i = 0; i < RUNS; i += 1) {
    const out = execFileSync(process.execPath, [join(root, 'src', 'cold-one.ts'), candidate], {
      encoding: 'utf8',
      cwd: root,
    });
    samples.push(JSON.parse(out.trim().split('\n').pop()!));
  }
  const cold = samples.map((s) => s.coldTotalMs).sort((a, b) => a - b);
  rows.push({
    candidate,
    provider: samples[0].provider,
    coldMedianMs: cold[Math.floor(RUNS / 2)],
    coldMinMs: cold[0],
    coldMaxMs: cold[cold.length - 1],
    importMs: samples[0].importMs,
    firstCallMs: samples[0].firstCallMs,
  });
}

console.log(`cold start = fresh node process -> import -> first localFields (${RUNS} runs each)`);
console.log(`bare \`node -e ''\` median wall time for reference: ${Math.round(floorMs)} ms`);
console.log('| candidate | provider | cold median ms | cold min | cold max | import ms | first call ms |');
console.log('|---|---|---:|---:|---:|---:|---:|');
for (const r of rows) {
  console.log(
    `| ${r.candidate} | ${r.provider} | ${r.coldMedianMs} | ${r.coldMinMs} | ${r.coldMaxMs} | ${r.importMs} | ${r.firstCallMs} |`,
  );
}