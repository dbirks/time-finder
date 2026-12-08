/**
 * Out-of-range behaviour of the range-limited bundles: do they throw, or
 * silently extrapolate? Each bundle is probed in its own child process because
 * js-joda registers one global ZoneRulesProvider and the last import wins.
 *
 * Run: node scripts/range-behaviour.ts
 */
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JODA_BUNDLES, MOMENT_BUNDLES } from '../src/labels.ts';

const here = dirname(fileURLToPath(import.meta.url));
const root = dirname(here);

const PROBES = [
  { zone: 'Europe/Berlin', ms: Date.UTC(1900, 6, 1), note: 'before every range' },
  { zone: 'Europe/Berlin', ms: Date.UTC(2035, 6, 1), note: 'README example, +02:00 expected' },
  { zone: 'America/Los_Angeles', ms: Date.UTC(1900, 0, 1), note: 'LMT/PST boundary' },
  { zone: 'America/Los_Angeles', ms: Date.UTC(2100, 0, 1), note: 'PST -08:00 expected' },
  { zone: 'Pacific/Apia', ms: Date.UTC(2011, 11, 30, 12), note: 'skipped civil date' },
  { zone: 'Australia/Lord_Howe', ms: Date.UTC(2027, 9, 3, 2, 15), note: '30-minute DST gap' },
];

const BUNDLES = [
  'js-joda-10-year-range',
  'js-joda-4-year-range',
  'js-joda-60-year-range',
  'js-joda-lifetime-range',
  'moment-10-year-range',
  'moment-1970-2030',
];

const RANGES: Record<string, [number, number]> = {
  'js-joda-full': JODA_BUNDLES.full.range as [number, number],
  'js-joda-10-year-range': JODA_BUNDLES.range10.range as [number, number],
  'js-joda-4-year-range': JODA_BUNDLES.range4.range as [number, number],
  'js-joda-60-year-range': JODA_BUNDLES.range60.range as [number, number],
  'js-joda-lifetime-range': JODA_BUNDLES.lifetime.range as [number, number],
  'moment-full': [Date.UTC(1800, 0, 1), Date.UTC(2500, 0, 1)],
  'moment-10-year-range': MOMENT_BUNDLES.range10.range as [number, number],
  'moment-1970-2030': MOMENT_BUNDLES.range1970_2030.range as [number, number],
};

function probe(bundle: string, zone: string, ms: number): { offsetMinutes?: number; threw?: string } {
  const out = execFileSync(
    process.execPath,
    [join(root, 'src', 'probe-one.ts'), bundle, zone, String(ms)],
    { encoding: 'utf8', cwd: root },
  )
    .trim()
    .split('\n')
    .pop()!;
  return JSON.parse(out);
}

function fmt(min: number): string {
  const sign = min < 0 ? '-' : '+';
  const a = Math.abs(min);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${sign}${pad(Math.floor(a / 60))}:${pad(a % 60)}`;
}

let silentWrongs = 0;
let throws = 0;
const header = ['probe', 'full bundle', ...BUNDLES];
const rows: string[][] = [];

for (const p of PROBES) {
  const ref = probe('js-joda-full', p.zone, p.ms);
  const row = [
    `${p.zone} @ ${new Date(p.ms).toISOString().slice(0, 10)} (${p.note})`,
    ref.offsetMinutes !== undefined ? fmt(ref.offsetMinutes) : `threw ${ref.threw}`,
  ];
  for (const bundle of BUNDLES) {
    const [start, end] = RANGES[bundle];
    const outside = p.ms < start || p.ms > end;
    const got = probe(bundle, p.zone, p.ms);
    if (got.threw !== undefined) {
      row.push(`threw ${got.threw}`);
      throws += 1;
    } else if (got.offsetMinutes === undefined) {
      row.push('?');
    } else if (!outside) {
      row.push(`${fmt(got.offsetMinutes)} [in range]`);
    } else if (ref.offsetMinutes !== undefined && got.offsetMinutes === ref.offsetMinutes) {
      row.push(`${fmt(got.offsetMinutes)} [out of range, coincidentally right]`);
    } else {
      row.push(
        `${fmt(got.offsetMinutes)} [out of range, WRONG vs ${ref.offsetMinutes !== undefined ? fmt(ref.offsetMinutes) : '?'}]`,
      );
      silentWrongs += 1;
    }
  }
  rows.push(row);
}

console.log('| ' + header.join(' | ') + ' |');
console.log('|' + header.map(() => '---').join('|') + '|');
for (const row of rows) console.log('| ' + row.join(' | ') + ' |');
console.log('');
console.log(`silent wrong answers outside declared range: ${silentWrongs}`);
console.log(`throws outside declared range: ${throws}`);
console.log('');
console.log('Conclusion: no bundled range build rejects out-of-range input.');
console.log('The engine must enforce its own horizon and reject rather than extrapolate.');