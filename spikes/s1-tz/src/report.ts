/**
 * Fixture report for every candidate. Each provider runs in its own child
 * process (js-joda registers one global ZoneRulesProvider, last import wins),
 * so the numbers and results always belong to the bundle named in the row.
 *
 * Run: pnpm run fixtures   (or: node src/report.ts)
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Report } from './report-one.ts';

const here = dirname(fileURLToPath(import.meta.url));

export const CANDIDATES = ['js-joda-full', 'moment-full', 'host-intl'];

export function renderReport(r: Report): string {
  const lines: string[] = [];
  lines.push(`## ${r.provider} — tzdb ${r.tzdbVersion}, ${r.zoneCount} zone ids`);
  lines.push('');
  lines.push('| fixture | expected | actual | result |');
  lines.push('|---|---|---|---|');
  for (const row of r.rows) {
    lines.push(
      `| ${row.id} | \`${row.expect}\` | \`${row.actual}\` | ${row.pass ? 'PASS' : '**FAIL**'} |`,
    );
  }
  const failed = r.rows.filter((x) => !x.pass).length;
  lines.push('', `**${r.rows.length - failed}/${r.rows.length} fixtures passed**`, '');
  lines.push('### Range probes', '');
  for (const probe of r.probes) lines.push(`- ${probe.id}: ${probe.detail}`);
  lines.push('');
  return lines.join('\n');
}

function reportFor(name: string): Report {
  const out = execFileSync(process.execPath, [join(here, 'report-one.ts'), name], {
    encoding: 'utf8',
    cwd: here,
  })
    .trim()
    .split('\n')
    .pop()!;
  return JSON.parse(out) as Report;
}

function main(): void {
  const names = process.argv.length > 2 ? process.argv.slice(2) : CANDIDATES;
  const reports = names.map(reportFor);
  let allPass = true;
  for (const r of reports) {
    process.stdout.write(renderReport(r));
    if (!r.rows.every((x) => x.pass)) allPass = false;
  }
  const machinePath = process.env.S1_RESULTS;
  if (machinePath) {
    writeFileSync(machinePath, JSON.stringify(reports, null, 2) + '\n');
  }
  if (!allPass) process.exitCode = 1;
}

main();