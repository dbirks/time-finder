/**
 * Cross-check candidate A against the independent Python baseline in
 * spikes/reference_timezones.py (system tzdata, not a JS library). Runs both
 * and prints a side-by-side table so a divergence is visible.
 *
 * Run: node scripts/cross-check-reference.mjs
 */
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dayHours as dayHoursInZone } from '../src/fixtures.ts';
import { jodaProvider } from '../src/providers/index.ts';

const here = dirname(fileURLToPath(import.meta.url));
const spikeRoot = dirname(here);
const repoRoot = dirname(dirname(spikeRoot));
const reference = join(repoRoot, 'spikes', 'reference_timezones.py');

const py = execFileSync('python3', [reference], { encoding: 'utf8' });
const pyHeader = py.split('\n')[0];
const pyPasses = py
  .split('\n')
  .filter((l) => l.startsWith('PASS '))
  .map((l) => l.slice(5).replace(': ', '\u0000'));

const p = await jodaProvider('full');
const utc = (s: string) => Date.parse(s);

const localAt = (zone: string, iso: string): string => {
  const f = p.localFields(zone, utc(iso));
  const off = f.offsetMinutes;
  const sign = off < 0 ? '-' : '+';
  const a = Math.abs(off);
  const pad = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${pad(f.year, 4)}-${pad(f.month)}-${pad(f.day)}T${pad(f.hour)}:${pad(f.minute)}${sign}${pad(Math.floor(a / 60))}:${pad(a % 60)}`;
};
const countInstants = (zone: string, iso: string): number => {
  const [date, time] = iso.split('T');
  const [y, mo, d] = date.split('-').map(Number);
  const [h, mi] = time!.split(':').map(Number);
  return p.instantsForLocal(zone, y!, mo!, d!, h!, mi!).length;
};
const dayHours = (zone: string, day: string): number => {
  const [y, mo, d] = day.split('-').map(Number);
  return dayHoursInZone(p, zone, y!, mo!, d!);
};

const checks = [
  ['winter Pacific', localAt('America/Los_Angeles', '2026-12-07T15:00Z')],
  ['winter Eastern', localAt('America/New_York', '2026-12-07T15:00Z')],
  ['winter India', localAt('Asia/Kolkata', '2026-12-07T15:00Z')],
  ['summer Pacific anchor', localAt('America/Los_Angeles', '2027-07-07T14:00Z')],
  ['summer India', localAt('Asia/Kolkata', '2027-07-07T14:00Z')],
  ['Nepal quarter hour', localAt('Asia/Kathmandu', '2026-12-07T15:00Z')],
  ['next local day', localAt('Asia/Kolkata', '2026-12-08T00:00Z')],
  ['spring gap', countInstants('America/Los_Angeles', '2027-03-14T02:30')],
  ['autumn fold', countInstants('America/Los_Angeles', '2027-11-07T01:30')],
  ['23h day', dayHours('America/Los_Angeles', '2027-03-14')],
  ['25h day', dayHours('America/Los_Angeles', '2027-11-07')],
  ['Lord Howe 30m gap', countInstants('Australia/Lord_Howe', '2027-10-03T02:15')],
  ['Samoa skipped date', countInstants('Pacific/Apia', '2011-12-30T12:00')],
];

console.log(pyHeader);
console.log(`js-joda-full provider, tzdb ${p.tzdbVersion}, node ${process.version} icu ${process.versions.icu}`);
console.log('');
console.log('| check | python baseline (system tzdata) | candidate A | match |');
console.log('|---|---|---|---|');
let mismatches = 0;
for (const [name, value] of checks) {
  const pyValue = pyPasses.find((entry) => entry.startsWith(String(name)))?.split('\u0000')[1];
  // Python prints floats (23.0); compare numerically when both parse as numbers.
  const same =
    pyValue !== undefined &&
    (Number.isFinite(Number(pyValue)) && Number.isFinite(Number(value))
      ? Number(pyValue) === Number(value)
      : String(pyValue) === String(value));
  if (!same) mismatches += 1;
  console.log(`| ${name} | ${pyValue ?? '(not in baseline)'} | ${value} | ${same ? 'yes' : '**NO**'} |`);
}
console.log('');
console.log(`${checks.length - mismatches}/${checks.length} agree with the independent baseline`);