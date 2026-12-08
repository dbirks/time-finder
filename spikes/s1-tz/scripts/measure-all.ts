/**
 * Latency + CPU table. Each candidate runs in its own child process because
 * js-joda registers a single global ZoneRulesProvider (last import wins), so
 * measuring several js-joda bundles inside one process would measure the wrong
 * bundle.
 *
 * Run: node scripts/measure-all.ts
 */
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = dirname(here);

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

const rows = CANDIDATES.map((candidate) =>
  JSON.parse(
    execFileSync(process.execPath, [join(root, 'src', 'measure-one.ts'), candidate], {
      encoding: 'utf8',
      cwd: root,
    })
      .trim()
      .split('\n')
      .pop()!,
  ),
);

const keys = Object.keys(rows[0]!).filter((k) => k !== 'sink');
console.log('| ' + keys.join(' | ') + ' |');
console.log('|' + keys.map(() => '---').join('|') + '|');
for (const r of rows) console.log('| ' + keys.map((k) => String(r[k])).join(' | ') + ' |');
console.log('');
console.log('warm loop = 10,000 localFields calls per candidate, one child process each');
console.log(`node ${process.version}  icu ${process.versions.icu}`);