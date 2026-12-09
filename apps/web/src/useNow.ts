/**
 * `useNow` — a React-facing view of `clock.ts` (ADR-0013 item 1).
 *
 * Re-renders when the site's own clock corrects the offset and once a
 * minute, aligned to the minute boundary. `clock.ts` stays the only place
 * that reads `Date.now()`; this hook only asks it for the current instant
 * and for the delay until the next tick.
 */

import { useEffect, useState } from 'react';

import { msUntilNextTick, now, subscribeClock } from './clock';

/**
 * The current instant (server-corrected), refreshed every `intervalMs`
 * aligned to `intervalMs` boundaries and whenever the clock offset changes.
 */
export function useNow(intervalMs = 60_000): number {
  const [instantMs, setInstant] = useState(() => now());

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const tick = (): void => {
      setInstant(now());
      if (cancelled) return;
      timer = setTimeout(tick, msUntilNextTick(intervalMs));
    };

    setInstant(now());
    const unsubscribe = subscribeClock(() => {
      setInstant(now());
    });
    timer = setTimeout(tick, msUntilNextTick(intervalMs));

    return () => {
      cancelled = true;
      if (timer !== null) clearTimeout(timer);
      unsubscribe();
    };
  }, [intervalMs]);

  return instantMs;
}
