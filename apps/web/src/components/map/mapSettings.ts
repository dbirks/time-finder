import { useSyncExternalStore } from 'react';

/** ADR-0014: which pole the map is centred on. */
export type MapPole = 'north' | 'south';

/**
 * Round 10 (ADR-0015): the sky-ring and label-tone settings are gone. ADR-0020:
 * the phone's rim hour labels became the "Hours around the map" option.
 *
 * ADR-0022 (final design, README item 31) removes both from the app: night
 * shading, Best/OK marks and hours around the map are gone, and Settings keeps
 * only Theme and About. The South Pole code path stays (ADR-0014 item 7 keeps
 * it reachable through `setMapPole` / the stored setting) but has no control.
 *
 * Values stored before these ADRs — `rimHours`, `night`, `skyRing`, `tone`,
 * `marks`, anything else — are ignored when read; a stored payload never errors.
 */
export interface MapSettings {
  pole: MapPole;
}

const STORAGE_KEY = 'time-finder-map-settings';

export const DEFAULT_MAP_SETTINGS: MapSettings = {
  pole: 'north',
};

let cachedRaw: string | null | undefined;
let cachedSettings: MapSettings = DEFAULT_MAP_SETTINGS;
const listeners = new Set<() => void>();

function safeGetItem(key: string): string | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetItem(key: string, value: string): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, value);
    }
  } catch {
    // Storage blocked or full: persistence is best-effort.
  }
}

function parseMapSettings(raw: string | null): MapSettings {
  if (!raw) return DEFAULT_MAP_SETTINGS;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return DEFAULT_MAP_SETTINGS;
    const obj = parsed as Record<string, unknown>;
    // Values stored before ADR-0014 have no `pole`; they read as north.
    // Every other stored key is dropped (ADR-0022).
    const pole: MapPole = obj.pole === 'south' ? 'south' : DEFAULT_MAP_SETTINGS.pole;
    if (pole === cachedSettings.pole && cachedRaw !== undefined) {
      return cachedSettings;
    }
    return { pole };
  } catch {
    return DEFAULT_MAP_SETTINGS;
  }
}

function getSnapshot(): MapSettings {
  const raw = safeGetItem(STORAGE_KEY);
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedSettings = parseMapSettings(raw);
  }
  return cachedSettings;
}

function getServerSnapshot(): MapSettings {
  return DEFAULT_MAP_SETTINGS;
}

function emitChange(): void {
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (typeof window === 'undefined') {
    return () => {
      listeners.delete(listener);
    };
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) {
      cachedRaw = undefined;
      listener();
    }
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

function updateSettings(patch: Partial<MapSettings>): void {
  const next: MapSettings = { ...getSnapshot(), ...patch };
  const raw = JSON.stringify(next);
  cachedRaw = raw;
  cachedSettings = next;
  safeSetItem(STORAGE_KEY, raw);
  emitChange();
}

/**
 * ADR-0014: the pole the map is centred on. ADR-0022 item 31 removed the
 * Settings control; the code path stays reachable through this function (and
 * through a stored `{"pole":"south"}` payload).
 */
export function setMapPole(pole: MapPole): void {
  updateSettings({ pole });
}

export function resetMapSettings(): void {
  cachedRaw = undefined;
  cachedSettings = DEFAULT_MAP_SETTINGS;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors.
  }
  emitChange();
}

export function useMapSettings(): MapSettings {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
