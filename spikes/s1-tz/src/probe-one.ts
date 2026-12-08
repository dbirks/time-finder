/**
 * Prints one offset for one bundle, in its own process. js-joda registers a
 * single global ZoneRulesProvider and the last import wins, so every js-joda
 * bundle has to be probed in a fresh process.
 *
 * Usage: node src/probe-one.ts <bundle> <zone> <epochMs>
 */
import { jodaProvider, momentProvider } from './providers/index.ts';

const BUNDLES: Record<string, () => Promise<import('./types.ts').TzProvider>> = {
  'js-joda-full': () => jodaProvider('full'),
  'js-joda-10-year-range': () => jodaProvider('range10'),
  'js-joda-4-year-range': () => jodaProvider('range4'),
  'js-joda-60-year-range': () => jodaProvider('range60'),
  'js-joda-lifetime-range': () => jodaProvider('lifetime'),
  'moment-10-year-range': () => momentProvider('range10'),
  'moment-1970-2030': () => momentProvider('range1970_2030'),
};

const [bundle, zone, msText] = process.argv.slice(2);
const load = BUNDLES[bundle ?? ''];
if (!load) {
  console.error(`unknown bundle ${String(bundle)}`);
  process.exit(2);
}
const p = await load();
try {
  console.log(JSON.stringify({ offsetMinutes: p.offsetMinutesAt(zone!, Number(msText)) }));
} catch (e) {
  console.log(
    JSON.stringify({
      threw: e instanceof Error ? e.constructor.name : 'Error',
      message: e instanceof Error ? e.message.slice(0, 120) : String(e),
    }),
  );
}