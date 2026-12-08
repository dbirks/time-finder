import { FIXTURES } from './fixtures.ts';
import { JODA_BUNDLES, MOMENT_BUNDLES } from './labels.ts';
import { createJodaProvider } from './providers/js-joda.ts';
import { createMomentProvider } from './providers/moment.ts';
import type { TzProvider } from './types.ts';

export interface Row {
  id: string;
  group: string;
  expect: string;
  actual: string;
  pass: boolean;
}

function stringify(v: unknown): string {
  if (typeof v === 'string') return v;
  return JSON.stringify(v);
}

export function runFixtures(p: TzProvider): Row[] {
  return FIXTURES.map((f) => {
    let actual: unknown;
    let error: string | null = null;
    try {
      actual = f.run(p);
    } catch (e) {
      error = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
      actual = undefined;
    }
    const expected = stringify(f.expect);
    const actualStr = error ?? stringify(actual);
    return {
      id: f.id,
      group: f.group,
      expect: expected,
      actual: actualStr,
      pass: error === null && actualStr === expected,
    };
  });
}

export function formatTable(rows: Row[], title: string): string {
  const lines: string[] = [`### ${title}`, ''];
  lines.push('| fixture | expected | actual | result |');
  lines.push('|---|---|---|---|');
  for (const r of rows) {
    lines.push(
      `| ${r.id} | \`${r.expect}\` | \`${r.actual}\` | ${r.pass ? 'PASS' : '**FAIL**'} |`,
    );
  }
  const failed = rows.filter((r) => !r.pass).length;
  lines.push('', `${rows.length - failed}/${rows.length} passed`, '');
  return lines.join('\n');
}

export function jsonFor(rows: Row[]): string {
  return JSON.stringify(rows, null, 2);
}

/** Samoa skipped civil date, plus out-of-range probes. */
export interface RangeProbe {
  id: string;
  detail: string;
}

export function rangeProbes(p: TzProvider, rangeStart: number, rangeEnd: number): RangeProbe[] {
  const out: RangeProbe[] = [];
  const apia = p.instantsForLocal('Pacific/Apia', 2011, 12, 30, 12, 0);
  const inRange =
    utcOf(2011, 12, 29) >= rangeStart && utcOf(2012, 1, 1) <= rangeEnd;
  out.push({
    id: 'Pacific/Apia 2011-12-30 skipped',
    detail: inRange
      ? apia.length === 0
        ? `PASS in-range: instants=[] (date does not exist)`
        : `FAIL in-range: instants=${JSON.stringify(apia.map((ms) => new Date(ms).toISOString()))}`
      : `out of range for this bundle (range ${new Date(rangeStart).toISOString().slice(0, 10)}..${new Date(rangeEnd).toISOString().slice(0, 10)})`,
  });

  for (const [label, y] of [
    ['1900-01-01', 1900],
    ['2100-01-01', 2100],
  ] as const) {
    const ms = utcOf(y, 1, 1);
    let detail: string;
    try {
      const off = p.offsetMinutesAt('America/Los_Angeles', ms);
      const inR = ms >= rangeStart && ms <= rangeEnd;
      detail =
        `returned offset ${off} min (no throw)` +
        (inR ? ' [in range]' : ' [OUT OF RANGE - silently extrapolated]');
    } catch (e) {
      detail = `threw ${e instanceof Error ? e.name : 'Error'}: ${e instanceof Error ? e.message : e}`;
    }
    out.push({ id: `out-of-range probe ${label}`, detail });
  }
  return out;
}

function utcOf(y: number, mo: number, d: number): number {
  return Date.UTC(y, mo - 1, d);
}

export { JODA_BUNDLES, MOMENT_BUNDLES, createJodaProvider, createMomentProvider };