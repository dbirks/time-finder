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

export type ThemeMode = 'system' | 'light' | 'dark';
export type DurationMinutes = 15 | 30 | 45 | 60 | 90;

/** @deprecated ADR-0022 item 31: night shading left the UI; the type stays so
 *  wave-1's no-op `Header`/`SettingsPopover` props keep compiling. */
export type NightMode = 'faint' | 'off';
/** @deprecated ADR-0022 item 2: the time bar has one marking (brackets). */
export type BeadMarks = 'brackets' | 'band' | 'dots';

export const MAX_ZONES = 32;
/**
 * The meeting length with no picker (ADR-0018 item 2, one screen everywhere per
 * ADR-0019): 30 minutes, unless a share link carried a `len`.
 */
export const DEFAULT_LENGTH_MINUTES: DurationMinutes = 30;

export interface AppState {
  zones: ZoneEntry[];
  /** Reference civil day, YYYY-MM-DD. */
  date: string;
  /** Minutes from reference midnight on the 15-min grid, or null. */
  startMinute: number | null;
  theme: ThemeMode;
  /**
   * Meeting length carried by a share link (`len`), or null for the default
   * {@link DEFAULT_LENGTH_MINUTES}. Never persisted: a visitor's own next visit
   * starts at the default length again (ADR-0018 item 2).
   */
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
  setStart(minute: number | null): void;
  /** Snap `startMinute` to now in the reference zone, rounded down to 15 min. */
  snapStartToNow(instantMs?: number): void;
  /** Apply a parsed share link (ADR-0011): open the one screen at its time. */
  openShareLink(link: ShareLinkState): void;
  /** Hide the "opened from a shared link" banner. */
  dismissShareNotice(): void;
  setTheme(theme: ThemeMode): void;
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
  startMinute: z.number().int().min(0).max(1425).nullable(),
  theme: z.enum(['system', 'light', 'dark']),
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
 * with canonicalised zones. State saved by older rounds may still carry the
 * removed `stage` / `durationMinutes` / `night` / `beadMarks` keys (ADR-0022);
 * zod strips them, so the old payload still loads and the removed settings are
 * ignored without errors.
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
  return {
    ...current,
    ...parsed.data,
    zones,
  };
}

function defaultState(): AppState {
  const zone = deviceZone(provider);
  const today = todayIn(provider, zone, now());
  return {
    zones: [{ id: 'device', timeZone: zone, via: 'device' }],
    date: formatCivilDate(today),
    startMinute: null,
    theme: 'system',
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
 * The exact current local minute in `refZone`, clamped within
 * `[0, 1440 - durationMinutes]` — **not** rounded down to the 15-minute grid.
 * Handoff "The time bar": the opening state is the current time unrounded, and
 * clicking the now marker moves the time to now exactly. Pure when `instantMs`
 * and `tz` are passed.
 */
export function startAtNowMinute(
  refZone: string,
  instantMs: number,
  durationMinutes = 30,
  tz: TzProvider = provider,
): number {
  const fields = tz.localFields(refZone, instantMs);
  const minute = fields.hour * 60 + fields.minute;
  return Math.max(0, Math.min(1440 - Math.max(0, durationMinutes), minute));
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

/** Meeting length in minutes: a share link's `len`, else the default (no picker). */
export function meetingLength(state: Pick<AppState, 'linkDuration'>): DurationMinutes {
  return state.linkDuration ?? DEFAULT_LENGTH_MINUTES;
}

function makeEntry(id: string, timeZone: string, via: ZoneVia, label?: string): ZoneEntry {
  return label === undefined ? { id, timeZone, via } : { id, timeZone, via, label };
}

/**
 * Best meeting start for the current state (minutes from reference midnight),
 * or null when the day cannot be scored — the "no `at` in the link" default.
 * The reference day is the viewer's device zone (ADR-0019 item 2).
 */
function bestStartMinute(state: AppState): number | null {
  try {
    const score = scoreDay(
      {
        zones: state.zones,
        date: state.date,
        durationMinutes: meetingLength(state),
        // ADR-0019 item 2: the day the search runs in is the viewer's own.
        referenceZone: deviceZone(provider),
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
 * length and time replace what was persisted, and the one screen opens at its
 * instant, re-anchored on the viewer's own day (ADR-0019 item 3). The URL
 * itself is left untouched — later app changes never rewrite history.
 * Idempotent per page load and a no-op for any URL without share parameters.
 */
let hydrated = false;

export function applyShareLinkFromLocation(href: string): void {
  if (hydrated) return;
  // ADR-0019 item 3: read the link in the viewer's own day.
  const link = parseShareLink(href, { tz: provider, referenceZone: deviceZone(provider) });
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
          // Below 2 zones there is no meeting to pick a time for.
          if (zones.length < 2) patch.startMinute = null;
          return patch;
        });
      },

      clearZones: () => {
        const removed = get().zones;
        set({ zones: [], startMinute: null });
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

      setStart: (minute) => {
        if (minute === null || (Number.isInteger(minute) && minute >= 0 && minute <= 1425)) {
          set({ startMinute: minute });
        }
      },

      /** The now marker: the exact current minute (ADR-0022 item 2, no 15-min snap). */
      snapStartToNow: (instantMs) => {
        const state = get();
        // ADR-0019 item 2: "now" is now in the viewer's own zone, whatever the
        // meeting's first zone says.
        const minute = startAtNowMinute(
          deviceZone(provider),
          instantMs ?? now(),
          meetingLength(state),
          provider,
        );
        set({ startMinute: minute });
      },

      /**
       * Apply a parsed share link (ADR-0011): its zones replace the persisted
       * list (first = reference), the date and length are taken, and the one
       * screen opens on the link's time — or on the best time when the link
       * carries no `at` (ADR-0019 item 3). The URL is not rewritten.
       */
      openShareLink: (link) => {
        if (link.zones.length === 0) return;
        // ADR-0019 item 3: the caller parsed the link with `referenceZone`, so
        // `link.date` / `link.startMinute` already sit in the viewer's day.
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
          // Below 2 zones there is no meeting to pick a time for.
          set({
            zones: entries,
            date,
            linkDuration: durationMinutes,
            startMinute: null,
            openedFromLink: true,
          });
          return;
        }
        const state = { ...get(), zones: entries, date, linkDuration: durationMinutes };
        set({
          zones: entries,
          date,
          linkDuration: durationMinutes,
          startMinute: picked ?? bestStartMinute(state),
          openedFromLink: true,
        });
      },

      dismissShareNotice: () => set({ openedFromLink: false }),

      setTheme: (theme) => set({ theme }),

      reset: () => set({ ...defaultState() }),
    }),
    {
      name: 'time-finder:v2',
      version: 2,
      partialize: (state): PersistedState => ({
        zones: state.zones,
        date: state.date,
        startMinute: state.startMinute,
        theme: state.theme,
      }),
      merge: (persisted, current) => mergePersisted(persisted, current),
      storage: createJSONStorage(() => safeStorage),
    },
  ),
);
