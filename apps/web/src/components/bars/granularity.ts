import { useCallback, useState } from 'react';

/**
 * Day-bars block granularity (handoff round 9, ADR-0012 R9-3): the desktop
 * "Hours | Half hours" segmented toggle, persisted in localStorage. Hours is
 * the default; phone always renders hours regardless of the stored value.
 */

export type Granularity = 'hours' | 'half';

const STORAGE_KEY = 'tf-bars-granularity';

/** Stored granularity, or 'hours' when unset / storage is unavailable. */
export function loadGranularity(): Granularity {
  try {
    return globalThis.localStorage?.getItem(STORAGE_KEY) === 'half' ? 'half' : 'hours';
  } catch {
    return 'hours';
  }
}

export function saveGranularity(gran: Granularity): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, gran);
  } catch {
    // Storage unavailable (private mode, SSR): keep the in-memory value only.
  }
}

/** React state for the toggle, persisted on every change. */
export function useGranularity(): [Granularity, (next: Granularity) => void] {
  const [gran, setGran] = useState<Granularity>(loadGranularity);
  const update = useCallback((next: Granularity): void => {
    setGran(next);
    saveGranularity(next);
  }, []);
  return [gran, update];
}
