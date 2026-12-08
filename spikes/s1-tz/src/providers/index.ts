import { JODA_BUNDLES, MOMENT_BUNDLES } from '../labels.ts';
import { createJodaProvider } from './js-joda.ts';
import { createMomentProvider } from './moment.ts';
import { createHostIntlProvider } from './host-intl.ts';
import type { TzProvider } from '../types.ts';

/** js-joda bundle module per key. */
const JODA_PATHS: Record<string, string> = {
  full: '@js-joda/timezone',
  range300: '@js-joda/timezone/dist/js-joda-timezone-300-year-range.esm.js',
  lifetime: '@js-joda/timezone/dist/js-joda-timezone-lifetime-range.esm.js',
  range60: '@js-joda/timezone/dist/js-joda-timezone-60-year-range.esm.js',
  range10: '@js-joda/timezone/dist/js-joda-timezone-10-year-range.esm.js',
  range4: '@js-joda/timezone/dist/js-joda-timezone-4-year-range.esm.js',
};

const MOMENT_PATHS: Record<string, string> = {
  full: 'moment-timezone',
  range1970_2030: 'moment-timezone/builds/moment-timezone-with-data-1970-2030.js',
  range10: 'moment-timezone/builds/moment-timezone-with-data-10-year-range.js',
};

export async function jodaProvider(
  bundle: keyof typeof JODA_BUNDLES,
): Promise<TzProvider> {
  const path = JODA_PATHS[bundle];
  if (!path) throw new Error(`unknown js-joda bundle ${String(bundle)}`);
  await import(path);
  const meta = JODA_BUNDLES[bundle];
  return createJodaProvider(meta.label, meta.tzdb);
}

export async function momentProvider(
  bundle: keyof typeof MOMENT_BUNDLES,
): Promise<TzProvider> {
  const path = MOMENT_PATHS[bundle];
  if (!path) throw new Error(`unknown moment bundle ${String(bundle)}`);
  const mt = await import(path);
  const mod = (mt as any).default ?? mt;
  return createMomentProvider(
    mod,
    MOMENT_BUNDLES[bundle].label,
    mod.tz.dataVersion || MOMENT_BUNDLES[bundle].tzdb,
  );
}

export function hostIntlProvider(): TzProvider {
  return createHostIntlProvider();
}

export { JODA_BUNDLES, MOMENT_BUNDLES };