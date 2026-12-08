/**
 * The ONLY place apps/web reads wall-clock time.
 *
 * Rules (docs/ARCHITECTURE.md "apps/web"): `now()` is the single Date.now();
 * host Intl is used once, to detect the device zone; everything else is
 * computed from explicit instants through the TzProvider.
 */

import type { TzProvider } from '@time-finder/timezones';

/** Current epoch milliseconds. The only Date.now() call in apps/web. */
export function now(): number {
  return Date.now();
}

/**
 * The device's IANA zone, canonicalised through the provider when one is
 * given. The ONE allowed host-Intl use. Unknown/unresolved zones fall back
 * to 'UTC'.
 */
export function deviceZone(provider?: TzProvider): string {
  let zone = 'UTC';
  try {
    const resolved = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (typeof resolved === 'string' && resolved !== '') zone = resolved;
  } catch {
    // Host without Intl (or Intl disabled): keep 'UTC'.
  }
  if (provider !== undefined) {
    try {
      return provider.canonicalId(zone);
    } catch {
      return 'UTC';
    }
  }
  return zone;
}

/** Civil date (local calendar day) of `ms` in `zone`, via provider localFields. */
export function todayIn(
  provider: TzProvider,
  zone: string,
  ms: number,
): { year: number; month: number; day: number } {
  const fields = provider.localFields(zone, ms);
  return { year: fields.year, month: fields.month, day: fields.day };
}
