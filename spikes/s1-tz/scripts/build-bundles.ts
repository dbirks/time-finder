/**
 * Bundle size measurement: build a tiny entry per candidate with esbuild
 * (--bundle --minify --format=esm) and report raw + gzip bytes.
 *
 * Run: node scripts/build-bundles.mjs
 */
import { build, type BuildOptions } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const outDir = join(root, 'dist', 'sizes');
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

/** Entry sources, one per candidate configuration. */
const ENTRIES = {
  'js-joda-full': `
    import { ZoneId } from '@js-joda/core';
    import '@js-joda/timezone';
    globalThis.__ping = ZoneId.of('America/Los_Angeles').rules();
  `,
  'js-joda-lifetime-range': `
    import { ZoneId } from '@js-joda/core';
    import '@js-joda/timezone/dist/js-joda-timezone-lifetime-range.esm.js';
    globalThis.__ping = ZoneId.of('America/Los_Angeles').rules();
  `,
  'js-joda-60-year-range': `
    import { ZoneId } from '@js-joda/core';
    import '@js-joda/timezone/dist/js-joda-timezone-60-year-range.esm.js';
    globalThis.__ping = ZoneId.of('America/Los_Angeles').rules();
  `,
  'js-joda-10-year-range': `
    import { ZoneId } from '@js-joda/core';
    import '@js-joda/timezone/dist/js-joda-timezone-10-year-range.esm.js';
    globalThis.__ping = ZoneId.of('America/Los_Angeles').rules();
  `,
  'js-joda-4-year-range': `
    import { ZoneId } from '@js-joda/core';
    import '@js-joda/timezone/dist/js-joda-timezone-4-year-range.esm.js';
    globalThis.__ping = ZoneId.of('America/Los_Angeles').rules();
  `,
  'moment-full': `
    import mt from 'moment-timezone';
    globalThis.__ping = mt.tz.dataVersion;
  `,
  'moment-1970-2030': `
    import mt from 'moment-timezone/builds/moment-timezone-with-data-1970-2030.js';
    globalThis.__ping = mt.tz.dataVersion;
  `,
  'moment-10-year-range': `
    import mt from 'moment-timezone/builds/moment-timezone-with-data-10-year-range.js';
    globalThis.__ping = mt.tz.dataVersion;
  `,
  // Baselines: the same runtime with no tz data, per family. The moment
  // baseline has to carry moment.js itself, which moment-timezone needs.
  'baseline-js-joda-core': `
    import { ZoneId } from '@js-joda/core';
    globalThis.__ping = ZoneId.systemDefault();
  `,
  'baseline-moment-no-data': `
    import mt from 'moment-timezone/builds/moment-timezone.min.js';
    globalThis.__ping = mt.tz.dataVersion;
  `,
};

/** Which baseline each candidate is measured against. */
const BASELINE = {
  'js-joda-full': 'baseline-js-joda-core',
  'js-joda-lifetime-range': 'baseline-js-joda-core',
  'js-joda-60-year-range': 'baseline-js-joda-core',
  'js-joda-10-year-range': 'baseline-js-joda-core',
  'js-joda-4-year-range': 'baseline-js-joda-core',
  'moment-full': 'baseline-moment-no-data',
  'moment-1970-2030': 'baseline-moment-no-data',
  'moment-10-year-range': 'baseline-moment-no-data',
};

function gzipBytes(file: string): number {
  return Number(
    execFileSync('gzip', ['-9', '-c', file], { maxBuffer: 1 << 28 }).length,
  );
}

const rows = [];
for (const [name, source] of Object.entries(ENTRIES)) {
  const entry = join(outDir, `${name}.entry.mjs`);
  writeFileSync(entry, source);
  const outfile = join(outDir, `${name}.js`);
  await build({
    entryPoints: [entry],
    outfile,
    bundle: true,
    minify: true,
    format: 'esm',
    target: 'es2022',
    logLevel: 'silent',
    absWorkingDir: root,
  });
  const raw = readFileSync(outfile).length;
  rows.push({ name, raw, gzip: gzipBytes(outfile) });
}

const pad = (s: string, n: number) => String(s).padEnd(n);
const padL = (s: string | number, n: number) => String(s).padStart(n);
console.log('| candidate | raw bytes | gzip bytes |');
console.log('|---|---:|---:|');
for (const r of rows) {
  console.log(`| ${r.name} | ${padL(r.raw.toLocaleString('en-US'), 9)} | ${padL(r.gzip.toLocaleString('en-US'), 9)} |`);
}
console.log('');
const byName = new Map(rows.map((r) => [r.name, r]));
console.log('Data-only delta over the matching no-data baseline:');
for (const [n, baseName] of Object.entries(BASELINE)) {
  const base = byName.get(baseName);
  const row = byName.get(n);
  if (!base || !row) continue;
  const raw = row.raw - base.raw;
  const gzip = row.gzip - base.gzip;
  const s = (v: number) => (v < 0 ? '' : '+') + v.toLocaleString('en-US');
  console.log(`- ${n} vs ${baseName}: ${s(raw)} raw / ${s(gzip)} gzip`);
}
writeFileSync(join(outDir, 'sizes.json'), JSON.stringify(rows, null, 2) + '\n');