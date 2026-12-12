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
import type { TzProvider } from '@time-finder/timezones';
import { formatCivilDate } from '@time-finder/core';
import { deviceZone, now, todayIn } from './clock';
import { provider, zoneNames } from './services';
import { scoreDay } from './model';
import { normaliseDuration, parseShareLink, type ShareLinkState } from './model/shareLink';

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
export type BeadMarks = 'brackets' | 'band' | 'dots';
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
  beadMarks: BeadMarks;
  /** Non-persisted meeting length carried by a share link (honoured on phone). */
  linkDuration: DurationMinutes | null;
  /** Set when persisted state was invalid and defaults were restored. */
  loadWarning: string | null;
  /**
   * True when the app was opened from a share link (ADR-0011): the banner in
   * `components/share` asks the visitor to note that changes stay local.
   * Never persisted — a reload of the same link shows it again.
   */
  openedFromLink: boolean;
}

export interface AppActions {
  /** Canonicalise + add; duplicates of the same canonical zone are ignored
   *  (the existing id is returned). Undefined when invalid or at max 32. */
  addZone(timeZone: string, via: ZoneVia, label?: string): string | undefined;
  removeZone(id: string): void;
  /** Reorder chips by index (from/to); no-op when out of range or equal. */
  moveZone(fromIndex: number, toIndex: number): void;
  /** Remove every zone (round-10 tray "Clear all"); returns what was removed
   *  so an Undo toast can restore it in order. Always lands on 'add'. */
  clearZones(): ZoneEntry[];
  /** Restore zones captured by `clearZones`, in order (Undo). No-op when at
   *  the maximum or when a zone of the same id is already present. */
  restoreZones(zones: readonly ZoneEntry[]): void;
  setDate(date: string): void;
  setDuration(minutes: DurationMinutes): void;
  setStart(minute: number | null): void;
  /** Snap `startMinute` to now in the reference zone, rounded down to 15 min. */
  snapStartToNow(instantMs?: number): void;
  /** Requires ≥2 zones: stage 'lined', startMinute = first best candidate. */
  lineUp(): void;
  setStage(stage: Stage): void;
  /** Apply a parsed share link (ADR-0011) and open the lined-up view. */
  openShareLink(link: ShareLinkState): void;
  /** Hide the "opened from a shared link" banner. */
  dismissShareNotice(): void;
  setTheme(theme: ThemeMode): void;
  setNight(night: NightMode): void;
  setBeadMarks(marks: BeadMarks): void;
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
  beadMarks: z.enum(['brackets', 'band', 'dots']).optional(),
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
  const { beadMarks, ...rest } = parsed.data;
  return {
    ...current,
    ...rest,
    ...(beadMarks !== undefined ? { beadMarks } : {}),
    zones,
    stage,
  };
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
    beadMarks: 'brackets',
    linkDuration: null,
    loadWarning: null,
    openedFromLink: false,
  };
}

/** Clamp a parsed start (axis minutes) onto the reference day for a length. */
function clampStartMinute(minute: number, durationMinutes: number): number {
  const floored = Math.floor(minute / 15) * 15;
  return Math.max(0, Math.min(1440 - durationMinutes, floored));
}

/**
 * Current local time in `refZone` rounded down to 15 minutes and clamped
 * within `[0, 1440 - durationMinutes]`. Pure when `instantMs` and `tz` are
 * passed (used by phone one-screen init and "Now" chip).
 */
export function startAtNowMinute(
  refZone: string,
  instantMs: number,
  durationMinutes = 30,
  tz: TzProvider = provider,
): number {
  const fields = tz.localFields(refZone, instantMs);
  return clampStartMinute(fields.hour * 60 + fields.minute, durationMinutes);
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

/**
 * Best meeting start for the current state (minutes from reference midnight),
 * or null when the day cannot be scored — the "no `at` in the link" default.
 */
function bestStartMinute(state: AppState): number | null {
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
    return first !== undefined ? first.startSlot * 15 : null;
  } catch {
    // e.g. a skipped local date: still line up, without a selection.
    return null;
  }
}

/**
 * Hydrate the store from the page URL (ADR-0011): a share link's zones, date,
 * length and time replace what was persisted, and the lined-up view opens.
 * The URL itself is left untouched — later app changes never rewrite history.
 * Idempotent per page load and a no-op for any URL without share parameters.
 */
let hydrated = false;

export function applyShareLinkFromLocation(href: string): void {
  if (hydrated) return;
  const link = parseShareLink(href, { tz: provider });
  if (!link.recognized || link.zones.length === 0) return;
  hydrated = true;
  useAppStore.getState().openShareLink(link);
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

      clearZones: () => {
        const removed = get().zones;
        set({ zones: [], stage: 'add', startMinute: null });
        return removed;
      },

      restoreZones: (zones) => {
        const current = get().zones;
        const ids = new Set(current.map((zone) => zone.id));
        const additions = zones.filter((zone) => !ids.has(zone.id));
        if (current.length + additions.length > MAX_ZONES) return;
        set({ zones: [...current, ...additions] });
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

      snapStartToNow: (instantMs) => {
        const state = get();
        const refZone = state.zones[0]?.timeZone ?? deviceZone(provider);
        const minute = startAtNowMinute(
          refZone,
          instantMs ?? now(),
          state.durationMinutes,
          provider,
        );
        set({ startMinute: minute });
      },

      lineUp: () => {
        const state = get();
        if (state.zones.length < 2) return; // needs ≥2 zones
        set({ stage: 'lined', startMinute: bestStartMinute(state) });
      },

      /**
       * Apply a parsed share link (ADR-0011): its zones replace the persisted
       * list (first = reference), the date and length are taken, and the
       * lined-up view opens on the link's time — or on the best time when the
       * link carries no `at`. The URL is not rewritten.
       */
      openShareLink: (link) => {
        if (link.zones.length === 0) return;
        const device = deviceZone(provider);
        const entries = canonicaliseZones(
          link.zones.map((timeZone) =>
            makeEntry(crypto.randomUUID(), timeZone, timeZone === device ? 'device' : 'search'),
          ),
        );
        const date = link.date ?? get().date;
        const durationMinutes = normaliseDuration(link.durationMinutes) as DurationMinutes;
        const picked =
          link.startMinute === null ? null : clampStartMinute(link.startMinute, durationMinutes);
        if (entries.length < 2) {
          // Below 2 zones the timeline makes no sense: show the add screen.
          set({
            zones: entries,
            date,
            durationMinutes,
            linkDuration: durationMinutes,
            startMinute: null,
            stage: 'add',
            openedFromLink: true,
          });
          return;
        }
        const state = { ...get(), zones: entries, date, durationMinutes };
        set({
          zones: entries,
          date,
          durationMinutes,
          linkDuration: durationMinutes,
          startMinute: picked ?? bestStartMinute(state),
          stage: 'lined',
          openedFromLink: true,
        });
      },

      dismissShareNotice: () => set({ openedFromLink: false }),

      setStage: (stage) => set({ stage }),
      setTheme: (theme) => set({ theme }),
      setNight: (night) => set({ night }),
      setBeadMarks: (beadMarks) => set({ beadMarks }),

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
        beadMarks: state.beadMarks,
      }),
      merge: (persisted, current) => mergePersisted(persisted, current),
      storage: createJSONStorage(() => safeStorage),
    },
  ),
);
