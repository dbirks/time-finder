import { useSyncExternalStore } from 'react';

/** ADR-0014: which pole the map is centred on. */
export type MapPole = 'north' | 'south';

/**
 * Round 10 (ADR-0015): the sky-ring and label-tone settings are gone. The sky
 * ring is on the desktop start screen and nowhere else, and map labels are
 * white only. Values stored before this ADR are ignored when read.
 *
 * ADR-0020: the phone's rim hour labels (ADR-0017 item 2) became the
 * "Hours around the map" option, off by default, so the default phone screen
 * matches the round-16 prototype. Values stored before ADR-0020 have no
 * `rimHours` key and read as off.
 */
export interface MapSettings {
  pole: MapPole;
  /** ADR-0020: 3-hour labels around the phone map rim; off by default. */
  rimHours: boolean;
}

const STORAGE_KEY = 'time-finder-map-settings';

export const DEFAULT_MAP_SETTINGS: MapSettings = {
  pole: 'north',
  rimHours: false,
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
    const pole: MapPole = obj.pole === 'south' ? 'south' : DEFAULT_MAP_SETTINGS.pole;
    // Values stored before ADR-0020 have no `rimHours`; they read as off.
    const rimHours = obj.rimHours === true;
    if (
      pole === cachedSettings.pole &&
      rimHours === cachedSettings.rimHours &&
      cachedRaw !== undefined
    ) {
      return cachedSettings;
    }
    return { pole, rimHours };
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

export function setMapPole(pole: MapPole): void {
  updateSettings({ pole });
}

/** ADR-0020: "Hours around the map" — the phone rim hour labels, off by default. */
export function setMapRimHours(rimHours: boolean): void {
  updateSettings({ rimHours });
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
