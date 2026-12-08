/**
 * Cold-start measurement in a fresh process: time from process start (before
 * any tz code is loaded) through import of the provider bundle and the first
 * localFields call. Spawned by scripts/cold-latency.ts, one process per
 * candidate so js-joda's global ZoneRulesProvider cannot be shared.
 *
 * Usage: node src/cold-one.ts <candidate>
 */
const t0 = process.hrtime.bigint();

import { hostIntlProvider, jodaProvider, momentProvider } from './providers/index.ts';
import type { TzProvider } from './types.ts';

const LOADERS: Record<string, () => Promise<TzProvider>> = {
  'js-joda-full': () => jodaProvider('full'),
  'js-joda-lifetime-range': () => jodaProvider('lifetime'),
  'js-joda-60-year-range': () => jodaProvider('range60'),
  'js-joda-10-year-range': () => jodaProvider('range10'),
  'js-joda-4-year-range': () => jodaProvider('range4'),
  'moment-full': () => momentProvider('full'),
  'moment-1970-2030': () => momentProvider('range1970_2030'),
  'moment-10-year-range': () => momentProvider('range10'),
  'host-intl': async () => hostIntlProvider(),
};

const which = process.argv[2];
const load = LOADERS[which ?? ''];
if (!load) {
  console.error(`unknown candidate ${String(which)}`);
  process.exit(2);
}

const tImportStart = process.hrtime.bigint();
const p = await load();
const tImported = process.hrtime.bigint();

const WINTER = Date.UTC(2026, 11, 7, 15, 0);
const f = p.localFields('America/Los_Angeles', WINTER);
const tFirst = process.hrtime.bigint();

const round = (n: number) => Math.round(n * 1000) / 1000;
console.log(
  JSON.stringify({
    candidate: which,
    provider: p.name,
    startupToImportMs: round(Number(tImportStart - t0) / 1e6),
    importMs: round(Number(tImported - tImportStart) / 1e6),
    firstCallMs: round(Number(tFirst - tImported) / 1e6),
    coldTotalMs: round(Number(tFirst - t0) / 1e6),
    localFields: `${f.year}-${f.month}-${f.day}T${f.hour}:${f.minute}`,
    offsetMinutes: f.offsetMinutes,
  }),
);