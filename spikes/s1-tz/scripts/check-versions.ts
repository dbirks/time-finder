/**
 * Verify the labels in src/labels.ts against the installed packages, and dump
 * exact versions and licences. Fails on drift so a dependency bump cannot
 * silently change the tzdb behind a stale label.
 *
 * Run: node scripts/check-versions.mjs
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JODA_BUNDLES, MOMENT_BUNDLES } from '../src/labels.ts';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const root = dirname(here);

/** Resolve a package directory, falling back to a dependent's resolution. */
function pkgDir(name: string, from?: string): string {
  const req = from ? createRequire(join(pkgDirRaw(from), 'index.js')) : require;
  try {
    return dirname(req.resolve(`${name}/package.json`));
  } catch {
    return dirname(req.resolve(name));
  }
}
const pkgDirRaw = (name: string) => dirname(require.resolve(`${name}/package.json`));

let failures = 0;
function check(label: string, expected: string, actual: string): void {
  const ok = expected === actual;
  if (!ok) failures += 1;
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${label}: expected ${expected}, found ${actual}`);
}

function pkg(name: string): { version: string; license: string } {
  return JSON.parse(readFileSync(join(pkgDir(name), 'package.json'), 'utf8'));
}

console.log('## Exact installed versions (from the pnpm lockfile)');
const PKGS: [string, string | undefined][] = [
  ['@js-joda/core', undefined],
  ['@js-joda/timezone', undefined],
  ['moment-timezone', undefined],
  ['moment', 'moment-timezone'],
];
for (const [name, from] of PKGS) {
  const p = from ? JSON.parse(readFileSync(join(pkgDir(name, from), 'package.json'), 'utf8')) : pkg(name);
  console.log(`- ${name} ${p.version} — license ${p.license}`);
}

console.log('');
console.log('## Declared ranges in package.json / lockfile');
const lock = readFileSync(join(root, 'pnpm-lock.yaml'), 'utf8');
for (const line of lock.split('\n').filter((l) => /@(js-joda\/core|js-joda\/timezone)|moment-timezone|^\s{4}moment:/.test(l)).slice(0, 8)) {
  console.log(line.replace(/\s+$/, ''));
}

console.log('');
console.log('## tzdb version strings inside the installed bundles');
const jodaDir = pkgDir('@js-joda/timezone');
const jodaFiles = {
  full: 'dist/js-joda-timezone.esm.js',
  range300: 'dist/js-joda-timezone-300-year-range.esm.js',
  lifetime: 'dist/js-joda-timezone-lifetime-range.esm.js',
  range60: 'dist/js-joda-timezone-60-year-range.esm.js',
  range10: 'dist/js-joda-timezone-10-year-range.esm.js',
  range4: 'dist/js-joda-timezone-4-year-range.esm.js',
};
for (const [key, rel] of Object.entries(jodaFiles)) {
  const text = readFileSync(join(jodaDir, rel), 'utf8');
  const m = /version\s*=\s*"([0-9]{4}[a-z])"/.exec(text);
  check(`@js-joda/timezone ${JODA_BUNDLES[key].label}`, JODA_BUNDLES[key].tzdb, m ? m[1] : '(not found)');
}

const readme = readFileSync(join(jodaDir, 'README.md'), 'utf8');
const rm = /IANA tzdb data version:\s*<strong>([0-9]{4}[a-z])<\/strong>/.exec(readme);
check('@js-joda/timezone README tzdb version', JODA_BUNDLES.full.tzdb, rm ? rm[1] : '(not found)');

const packed = JSON.parse(
  readFileSync(join(pkgDir('moment-timezone'), 'data', 'packed', 'latest.json'), 'utf8'),
);
check('moment-timezone packed data version', MOMENT_BUNDLES.full.tzdb, packed.version);
for (const rel of [
  'builds/moment-timezone-with-data-1970-2030.js',
  'builds/moment-timezone-with-data-10-year-range.js',
]) {
  const text = readFileSync(join(pkgDir('moment-timezone'), rel), 'utf8');
  // The range builds embed the packed JSON inline; find its "version" field.
  const m = /"version"\s*:\s*"([0-9]{4}[a-z])"/.exec(text);
  const found = m ? m[1] : '(not found)';
  const key = rel.includes('1970') ? 'range1970_2030' : 'range10';
  check(`moment-timezone ${MOMENT_BUNDLES[key].label}`, MOMENT_BUNDLES[key].tzdb, found);
}

console.log('');
console.log('## Licences of the tz data');
console.log(`- @js-joda/timezone: ${pkg('@js-joda/timezone').license} (README: JSON tzdb generated from the IANA time zone database; packed format originates from moment-timezone, MIT)`);
console.log(`- moment-timezone: ${pkg('moment-timezone').license}`);
console.log(`- moment: ${JSON.parse(readFileSync(join(pkgDir('moment', 'moment-timezone'), 'package.json'), 'utf8')).license}`);
console.log(`- @js-joda/core: ${pkg('@js-joda/core').license}`);
console.log('- IANA time zone database: BSD-3-Clause-style "permissive free software" licence (public domain in practice for the data).');

console.log('');
console.log(failures === 0 ? 'All version labels match the installed files.' : `${failures} label(s) drifted.`);
if (failures) process.exitCode = 1;