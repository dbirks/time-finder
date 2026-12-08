/**
 * Runs the fixture suite for exactly one provider in this process and prints
 * the machine-readable report as JSON. Spawned as a child process by
 * src/report.ts so js-joda's single global ZoneRulesProvider (last import wins)
 * cannot leak between candidates.
 *
 * Usage: node src/report-one.ts <js-joda-full|js-joda-range10|moment-full|moment-range10|host-intl>
 */
import { JODA_BUNDLES, MOMENT_BUNDLES } from './labels.ts';
import { hostIntlProvider, jodaProvider, momentProvider } from './providers/index.ts';
import { rangeProbes, runFixtures, type Row } from './range-probes.ts';
import type { TzProvider } from './types.ts';

export interface Report {
  provider: string;
  tzdbVersion: string;
  zoneCount: number;
  rows: Row[];
  probes: { id: string; detail: string }[];
}

/** Declared coverage used by the range probes, keyed by provider name. */
export const RANGES: Record<string, [number, number]> = {
  'js-joda-full': [Date.UTC(1800, 0, 1), Date.UTC(2500, 0, 1)],
  'js-joda-range10': JODA_BUNDLES.range10.range as [number, number],
  'moment-full': [Date.UTC(1800, 0, 1), Date.UTC(2500, 0, 1)],
  'moment-range10': MOMENT_BUNDLES.range10.range as [number, number],
  'host-intl': [Date.UTC(1970, 0, 1), Date.UTC(2100, 0, 1)],
};

export async function buildReport(name: string): Promise<Report> {
  let p: TzProvider;
  switch (name) {
    case 'js-joda-full':
      p = await jodaProvider('full');
      break;
    case 'js-joda-range10':
      p = await jodaProvider('range10');
      break;
    case 'moment-full':
      p = await momentProvider('full');
      break;
    case 'moment-range10':
      p = await momentProvider('range10');
      break;
    case 'host-intl':
      p = hostIntlProvider();
      break;
    default:
      throw new Error(`unknown provider ${name}`);
  }
  return {
    provider: p.name,
    tzdbVersion: p.tzdbVersion,
    zoneCount: p.zoneIds().length,
    rows: runFixtures(p),
    probes: rangeProbes(
      p,
      ...(RANGES[name] ?? [Date.UTC(1970, 0, 1), Date.UTC(2100, 0, 1)]),
    ),
  };
}

const name = process.argv[2];
if (!name) {
  console.error('usage: node src/report-one.ts <provider>');
  process.exit(2);
}
console.log(JSON.stringify(await buildReport(name)));