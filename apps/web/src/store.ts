/**
 * App store (Zustand 5 + persist), persisted state v2.
 *
 * Persisted shape is validated with zod on rehydrate: anything that fails
 * validation (or is garbage) falls back to defaults and sets `loadWarning`.
 * Data-only state lives here; all derived view models are computed by the
 * pure functions in ./model (state + provider + zone names + instants).
 */

import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import { z } from 'zod';
import { formatCivilDate } from '@time-finder/core';
import { deviceZone, now, todayIn } from './clock';
import { provider, zoneNames } from './services';
import { scoreDay } from './model';

export type ZoneVia = 'device' | 'search' | 'map';

export interface ZoneEntry {
  id: string;
  /** Canonical IANA id (addZone canonicalises via the provider). */
  timeZone: string;
  via: ZoneVia;
  /** `| undefined` keeps zod-inferred shapes assignable under exactOptionalPropertyTypes. */
  label?: string | undefined;
}

export type Stage = 'add' | 'lined' | 'bigmap';
export type ThemeMode = 'system' | 'light' | 'dark';
export type NightMode = 'faint' | 'off';
export type DurationMinutes = 15 | 30 | 45 | 60 | 90;

export const MAX_ZONES = 32;
export const DURATION_OPTIONS: readonly DurationMinutes[] = [15, 30, 45, 60, 90];

export interface AppState {
  zones: ZoneEntry[];
  /** Reference civil day, YYYY-MM-DD. */
  date: string;
  durationMinutes: DurationMinutes;
  /** Minutes from reference midnight on the 15-min grid, or null. */
  startMinute: number | null;
  stage: Stage;
  theme: ThemeMode;
  night: NightMode;
  /** Set when persisted state was invalid and defaults were restored. */
  loadWarning: string | null;
}

export interface AppActions {
  /** Canonicalise + add; duplicates of the same canonical zone are ignored
   *  (the existing id is returned). Undefined when invalid or at max 32. */
  addZone(timeZone: string, via: ZoneVia, label?: string): string | undefined;
  removeZone(id: string): void;
  /** Reorder chips by index (from/to); no-op when out of range or equal. */
  moveZone(fromIndex: number, toIndex: number): void;
  setDate(date: string): void;
  setDuration(minutes: DurationMinutes): void;
  setStart(minute: number | null): void;
  /** Requires ≥2 zones: stage 'lined', startMinute = first best candidate. */
  lineUp(): void;
  setStage(stage: Stage): void;
  setTheme(theme: ThemeMode): void;
  setNight(night: NightMode): void;
  reset(): void;
}

export type AppStore = AppState & AppActions;

// --- Persisted schema (zod) ------------------------------------------------

const ZoneEntrySchema = z.object({
  id: z.string().min(1).max(64),
  timeZone: z.string().min(1).max(64),
  via: z.enum(['device', 'search', 'map']),
  label: z.string().max(80).optional(),
});

export const PersistedStateSchema = z.object({
  zones: z.array(ZoneEntrySchema).max(MAX_ZONES),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  durationMinutes: z.union([
    z.literal(15),
    z.literal(30),
    z.literal(45),
    z.literal(60),
    z.literal(90),
  ]),
  startMinute: z.number().int().min(0).max(1425).nullable(),
  stage: z.enum(['add', 'lined', 'bigmap']),
  theme: z.enum(['system', 'light', 'dark']),
  night: z.enum(['faint', 'off']),
});

export type PersistedState = z.infer<typeof PersistedStateSchema>;

// --- Defaults / rehydrate helpers ------------------------------------------

/** Canonicalise a zone list: drop unknown zones and duplicates of the same
 *  canonical zone (first wins); keep at most MAX_ZONES. */
function canonicaliseZones(zones: readonly ZoneEntry[]): ZoneEntry[] {
  const seen = new Set<string>();
  const out: ZoneEntry[] = [];
  for (const zone of zones) {
    let canonical: string;
    try {
      canonical = provider.canonicalId(zone.timeZone);
    } catch {
      continue; // unknown zone: drop it
    }
    if (seen.has(canonical) || out.length >= MAX_ZONES) continue;
    seen.add(canonical);
    out.push(zone.timeZone === canonical ? zone : { ...zone, timeZone: canonical });
  }
  return out;
}

/**
 * Merge persisted data into the current state. Garbage (or a schema mismatch)
 * → keep current defaults and set `loadWarning`. Valid → merge field by field
 * with canonicalised zones; below 2 zones the stage cannot stay past 'add'.
 */
export function mergePersisted<T extends object>(persisted: unknown, current: T): T {
  if (persisted === null || persisted === undefined) return current;
  const parsed = PersistedStateSchema.safeParse(persisted);
  if (!parsed.success) {
    return {
      ...current,
      loadWarning: 'Saved settings could not be read, so defaults were restored.',
    };
  }
  const zones = canonicaliseZones(parsed.data.zones);
  const stage: Stage = zones.length < 2 && parsed.data.stage !== 'add' ? 'add' : parsed.data.stage;
  return { ...current, ...parsed.data, zones, stage };
}

function defaultState(): AppState {
  const zone = deviceZone(provider);
  const today = todayIn(provider, zone, now());
  return {
    zones: [{ id: 'device', timeZone: zone, via: 'device' }],
    date: formatCivilDate(today),
    durationMinutes: 30,
    startMinute: null,
    stage: 'add',
    theme: 'system',
    night: 'faint',
    loadWarning: null,
  };
}

/** localStorage when available (browser), memory otherwise (tests/SSR).
 *  Never throws: a blocked/full storage must not break the app. */
const memoryStorage = new Map<string, string>();
const safeStorage: StateStorage = {
  getItem: (name) => {
    try {
      return typeof localStorage === 'undefined'
        ? (memoryStorage.get(name) ?? null)
        : localStorage.getItem(name);
    } catch {
      return null;
    }
  },
  setItem: (name, value) => {
    try {
      if (typeof localStorage === 'undefined') memoryStorage.set(name, value);
      else localStorage.setItem(name, value);
    } catch {
      // Storage blocked or full: persistence is best-effort.
    }
  },
  removeItem: (name) => {
    try {
      if (typeof localStorage === 'undefined') memoryStorage.delete(name);
      else localStorage.removeItem(name);
    } catch {
      // Ignore.
    }
  },
};

function makeEntry(id: string, timeZone: string, via: ZoneVia, label?: string): ZoneEntry {
  return label === undefined ? { id, timeZone, via } : { id, timeZone, via, label };
}

export const useAppStore = create<AppStore>()(
  persist(
    (set, get) => ({
      ...defaultState(),

      addZone: (timeZone, via, label) => {
        let canonical: string;
        try {
          canonical = provider.canonicalId(timeZone);
        } catch {
          return undefined; // unknown zone
        }
        const existing = get().zones.find((zone) => zone.timeZone === canonical);
        if (existing !== undefined) return existing.id; // duplicate ignored
        if (get().zones.length >= MAX_ZONES) return undefined;
        const id = crypto.randomUUID();
        set((state) => ({
          zones: [...state.zones, makeEntry(id, canonical, via, label)],
        }));
        return id;
      },

      removeZone: (id) => {
        set((state) => {
          const zones = state.zones.filter((zone) => zone.id !== id);
          const patch: Partial<AppState> = { zones };
          if (zones.length < 2) {
            // Below 2 zones the timeline stage and selection make no sense.
            if (state.stage !== 'add') patch.stage = 'add';
            patch.startMinute = null;
          }
          return patch;
        });
      },

      moveZone: (fromIndex, toIndex) => {
        set((state) => {
          const n = state.zones.length;
          if (
            !Number.isInteger(fromIndex) ||
            !Number.isInteger(toIndex) ||
            fromIndex < 0 ||
            fromIndex >= n ||
            toIndex < 0 ||
            toIndex >= n ||
            fromIndex === toIndex
          ) {
            return state;
          }
          const zones = [...state.zones];
          const [moved] = zones.splice(fromIndex, 1);
          zones.splice(toIndex, 0, moved!);
          return { zones };
        });
      },

      setDate: (date) => {
        if (/^\d{4}-\d{2}-\d{2}$/.test(date)) set({ date });
      },

      setDuration: (minutes) => {
        if (DURATION_OPTIONS.includes(minutes)) set({ durationMinutes: minutes });
      },

      setStart: (minute) => {
        if (minute === null || (Number.isInteger(minute) && minute >= 0 && minute <= 1425)) {
          set({ startMinute: minute });
        }
      },

      lineUp: () => {
        const state = get();
        if (state.zones.length < 2) return; // needs ≥2 zones
        let startMinute: number | null = null;
        try {
          const score = scoreDay(
            {
              zones: state.zones,
              date: state.date,
              durationMinutes: state.durationMinutes,
            },
            provider,
            zoneNames,
          );
          const first = score.best[0];
          startMinute = first !== undefined ? first.startSlot * 15 : null;
        } catch {
          // e.g. a skipped local date: still line up, without a selection.
          startMinute = null;
        }
        set({ stage: 'lined', startMinute });
      },

      setStage: (stage) => set({ stage }),
      setTheme: (theme) => set({ theme }),
      setNight: (night) => set({ night }),

      reset: () => set({ ...defaultState() }),
    }),
    {
      name: 'time-finder:v2',
      version: 2,
      partialize: (state): PersistedState => ({
        zones: state.zones,
        date: state.date,
        durationMinutes: state.durationMinutes,
        startMinute: state.startMinute,
        stage: state.stage,
        theme: state.theme,
        night: state.night,
      }),
      merge: (persisted, current) => mergePersisted(persisted, current),
      storage: createJSONStorage(() => safeStorage),
    },
  ),
);
