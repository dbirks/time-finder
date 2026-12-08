import { useSyncExternalStore } from 'react';

export type MapLabelTone = 'black' | 'white';

export interface MapSettings {
  skyRing: boolean;
  labelTone: MapLabelTone;
}

const STORAGE_KEY = 'time-finder-map-settings';

export const DEFAULT_MAP_SETTINGS: MapSettings = {
  skyRing: true,
  labelTone: 'black',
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
    const skyRing = typeof obj.skyRing === 'boolean' ? obj.skyRing : DEFAULT_MAP_SETTINGS.skyRing;
    const labelTone: MapLabelTone =
      obj.labelTone === 'black' || obj.labelTone === 'white'
        ? obj.labelTone
        : DEFAULT_MAP_SETTINGS.labelTone;
    if (
      skyRing === cachedSettings.skyRing &&
      labelTone === cachedSettings.labelTone &&
      cachedRaw !== undefined
    ) {
      return cachedSettings;
    }
    return { skyRing, labelTone };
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

export function setSkyRing(skyRing: boolean): void {
  updateSettings({ skyRing });
}

export function setMapLabelTone(labelTone: MapLabelTone): void {
  updateSettings({ labelTone });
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
