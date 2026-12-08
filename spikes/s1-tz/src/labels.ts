/**
 * Bundle labels and declared coverage. @js-joda/timezone exports no version
 * API and moment-timezone only exposes `tz.dataVersion` after loading, so the
 * labels here are what the runtime reports. scripts/check-versions.mjs
 * re-derives them from the installed package files and fails on drift.
 *
 * Ranges are the documented coverage of each build for 2026 data, in UTC years
 * (see @js-joda/timezone README "Reducing js-joda-timezone file size").
 */
export interface BundleMeta {
  label: string;
  tzdb: string;
  /** Declared coverage in epoch ms; null = unlimited. */
  range: [number, number] | null;
}

function years(startYear: number, endYear: number): [number, number] {
  return [Date.UTC(startYear, 0, 1), Date.UTC(endYear + 1, 0, 1) - 1];
}

export const JODA_BUNDLES: Record<string, BundleMeta> = {
  full: { label: 'js-joda-full', tzdb: '2026f', range: null },
  range300: { label: 'js-joda-300-year-range', tzdb: '2026f', range: years(1876, 2176) },
  lifetime: { label: 'js-joda-lifetime-range', tzdb: '2026f', range: years(1906, 2041) },
  range60: { label: 'js-joda-60-year-range', tzdb: '2026f', range: years(1996, 2056) },
  range10: { label: 'js-joda-10-year-range', tzdb: '2026f', range: years(2021, 2031) },
  range4: { label: 'js-joda-4-year-range', tzdb: '2026f', range: years(2024, 2028) },
};

export const MOMENT_BUNDLES: Record<string, BundleMeta> = {
  full: { label: 'moment-full', tzdb: '2026f', range: null },
  range1970_2030: {
    label: 'moment-1970-2030',
    tzdb: '2026f',
    range: years(1970, 2030),
  },
  range10: { label: 'moment-10-year-range', tzdb: '2026f', range: years(2021, 2031) },
};

export type BundleId = string;