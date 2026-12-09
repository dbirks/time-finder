/**
 * The ONLY place apps/web reads wall-clock time.
 *
 * Rules (docs/ARCHITECTURE.md "apps/web"): `now()` is the single Date.now();
 * host Intl is used once, to detect the device zone; everything else is
 * computed from explicit instants through the TzProvider.
 */

import type { TzProvider } from '@time-finder/timezones';

/** Difference added to the device clock once the site's own clock is known. */
let serverOffsetMs = 0;

/** Minimum |server − device| gap worth correcting (ADR-0013 item 2). */
export const SKEW_THRESHOLD_MS = 2000;

const listeners = new Set<() => void>();

function publish(): void {
  for (const listener of [...listeners]) listener();
}

/** Subscribe to offset changes; returns the unsubscribe function. */
export function subscribeClock(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The offset currently applied by `now()`. */
export function clockOffsetMs(): number {
  return serverOffsetMs;
}

/**
 * Set the offset (test/use hook) and notify subscribers. The stored offset
 * is always a whole number of milliseconds: a fractional offset would make
 * `now()` return a non-integer instant, which the tz provider rejects.
 */
export function setClockOffset(ms: number): void {
  const offset = Math.round(ms);
  if (offset === serverOffsetMs) return;
  serverOffsetMs = offset;
  publish();
}

/** Current epoch milliseconds. The only Date.now() call in apps/web. */
export function now(): number {
  return Date.now() + serverOffsetMs;
}

/**
 * Milliseconds from `now()` until the next whole `intervalMs` boundary
 * (for the default 60 s that is the top of the minute), so ticks land on
 * the minute rather than drifting.
 */
export function msUntilNextTick(intervalMs = 60_000): number {
  const t = now();
  const remainder = ((t % intervalMs) + intervalMs) % intervalMs;
  return intervalMs - remainder;
}

/**
 * Read the site's own clock once (ADR-0013 item 2): a `HEAD /healthz` on the
 * page's own origin, `Date` response header against the device clock. The
 * difference — corrected for half the round trip — is stored as an offset
 * added to every later `now()` when it is larger than 2 s. Any failure
 * (network, missing or unparseable header) silently keeps offset 0, i.e. the
 * device clock. Nothing is sent and no third party is contacted.
 */
export async function syncClock(
  fetchImpl: typeof fetch = fetch,
  path = '/healthz',
): Promise<number> {
  try {
    const sentAt = Date.now();
    const response = await fetchImpl(path, { method: 'HEAD', cache: 'no-store' });
    const receivedAt = Date.now();
    const header = response.headers.get('Date');
    if (header === null) return 0;
    const serverMs = Date.parse(header);
    if (!Number.isFinite(serverMs)) return 0;
    // The header was stamped by the server mid-flight, so by `receivedAt`
    // the server clock has advanced by about half the round trip: the
    // server's reading at `receivedAt` is about serverMs + halfRTT.
    const correctedMs = serverMs + (receivedAt - sentAt) / 2;
    // Round to whole milliseconds: an odd round trip makes halfRTT (and
    // therefore the skew) fractional, and a fractional offset would leak
    // non-integer instants into every `now()` call.
    const skew = Math.round(correctedMs - receivedAt);
    if (Math.abs(skew) > SKEW_THRESHOLD_MS) {
      setClockOffset(skew);
      return skew;
    }
    return 0;
  } catch {
    return 0;
  }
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
