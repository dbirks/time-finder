/**
 * Runs exactly one provider bundle in this process and prints its measurement
 * as JSON. Used as a child process so js-joda's global ZoneRulesProvider (which
 * is last-registration-wins) cannot leak between candidates.
 *
 * Usage: node src/measure-one.ts <candidate>
 */
import { hostIntlProvider, jodaProvider, momentProvider } from './providers/index.ts';
import type { TzProvider } from './types.ts';

const ITERATIONS = 10_000;
const WINTER = Date.UTC(2026, 11, 7, 15, 0);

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

const t0 = process.hrtime.bigint();
const p = await load();
const tImported = process.hrtime.bigint();
const zoneCount = p.zoneIds().length;

const first0 = process.hrtime.bigint();
p.localFields('America/Los_Angeles', WINTER);
const firstCallMs = Number(process.hrtime.bigint() - first0) / 1e6;

const cpu0 = process.cpuUsage();
const warm0 = process.hrtime.bigint();
let sink = 0;
for (let i = 0; i < ITERATIONS; i += 1) {
  const f = p.localFields('America/Los_Angeles', WINTER + i * 86_400_000);
  sink += f.year + f.hour;
}
const warmNs = Number(process.hrtime.bigint() - warm0);
const cpu = process.cpuUsage(cpu0);

const round = (n: number) => Math.round(n * 1000) / 1000;
console.log(
  JSON.stringify({
    candidate: which,
    provider: p.name,
    tzdbVersion: p.tzdbVersion,
    zoneCount,
    importMs: round(Number(tImported - t0) / 1e6),
    firstCallMs: round(firstCallMs),
    warmNsPerOp: round(warmNs / ITERATIONS),
    warmTotalMs: round(warmNs / 1e6),
    cpuUserMs: round(cpu.user / 1000),
    cpuSystemMs: round(cpu.system / 1000),
    ...(sink < 0 ? { sink } : {}),
  }),
);