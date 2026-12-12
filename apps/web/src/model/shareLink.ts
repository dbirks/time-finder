/**
 * Share links (ADR-0011, handoff "Sharing"): build and parse the readable
 * query-parameter link.
 *
 *   /app?zones=America/New_York,America/Los_Angeles,Asia/Kolkata
 *          &date=2026-12-07&len=30&at=10:00
 *
 * Rules that come from ADR-0011 (kept by ADR-0019 item 3):
 *  - `zones` are IANA ids in chip order; `/` and `,` are written unescaped so
 *    the address reads plainly. Unknown ids are dropped, duplicates removed
 *    (canonicalised through the provider).
 *  - `date` is the reference zone's civil day (YYYY-MM-DD); `len` is one of
 *    15/30/45/60/90 minutes (anything else falls back to the 30 default);
 *    `at` is wall time in the link's FIRST zone and only present once a time
 *    has been picked.
 *  - Readers also accept the same parameters after `#`, and `at` as an
 *    ISO-8601 instant with `Z`.
 *
 * ADR-0019: when a `referenceZone` (the viewer's zone) is given, `startMinute`
 * is measured in that zone's reference day, not zones[0]'s. The writer
 * converts (reference day → instant → first zone's wall clock) and the reader
 * converts back (first zone's wall time on `date` → instant → the viewer's
 * day), so a link opened in another zone lands on the same instant.
 *
 * {@link ShareLinkState.startMinute} is in the store's own unit: elapsed
 * minutes on the 15-minute grid from the first instant of the reference civil
 * day (the day-bars axis). On a 24-hour day that is the wall clock; on a
 * spring-forward or fall-back day it is not, which is why `at` is written from
 * the resolved instant's local clock and parsed back the same way.
 *
 * Pure module: no clock, no host `Intl`. Wall-clock times become instants
 * through the pinned provider, and a wall time inside a DST gap resolves to
 * the first valid instant at/after it (the scheduler's gap rule, see
 * packages/core/src/availability.ts "DST rules").
 */

import { isoToMs } from '@time-finder/contracts';
import type { TzProvider } from '@time-finder/timezones';
import { parseCivilDate } from './day';

/** App route the link points at (the Worker serves the SPA there). */
export const SHARE_APP_PATH = '/app';

/** Meeting lengths a link may carry. */
export const SHARE_DURATIONS: readonly number[] = [15, 30, 45, 60, 90];

/** Length used when a link omits `len` or carries a value outside the set. */
export const DEFAULT_SHARE_DURATION = 30;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const WALL_TIME_RE = /^(\d{1,2}):(\d{2})$/;
const ISO_INSTANT_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?Z$/;
const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
/** The grid the timeline handle sits on. */
const GRID_MINUTES = 15;

/** App state a link is built from (or parsed into). */
export interface ShareLinkInput {
  /** IANA ids in chip order; the first is the reference zone. */
  zones: readonly string[];
  /** Reference civil day, YYYY-MM-DD. */
  date: string;
  /** Meeting length in minutes. */
  durationMinutes: number;
  /** Minutes from reference midnight, or null when no time is picked. Measured
   *  in `referenceZone`'s reference day when given, else in zones[0]'s. */
  startMinute: number | null;
  /** IANA id of the zone the reference day belongs to (ADR-0019: the viewer's
   *  zone). `startMinute` and `date` are then in that zone's civil day, while
   *  `at` stays the wall time in zones[0]. */
  referenceZone?: string | undefined;
}

export interface BuildOptions {
  /** Zone validator/canonicaliser (the pinned provider). */
  tz: TzProvider;
  /** Deployment origin, e.g. `https://time-finder.pig.workers.dev`. */
  origin?: string;
  /** Route the link points at (default {@link SHARE_APP_PATH}). */
  path?: string;
}

export interface ParseOptions {
  /** Zone validator/canonicaliser (the pinned provider). */
  tz: TzProvider;
  /** Viewer's zone (ADR-0019): when given, `startMinute` and `date` describe
   *  the instant in this zone's reference day instead of zones[0]'s. */
  referenceZone?: string | undefined;
}

export interface ShareLinkState {
  /** True when the source carried at least one recognisable share parameter. */
  recognized: boolean;
  /** Canonical ids in chip order; empty when the link carried none usable. */
  zones: string[];
  /** Reference civil day, or null when absent/unparseable. */
  date: string | null;
  durationMinutes: number;
  /** Minutes elapsed from the reference day's first instant (the store's axis
   *  unit), on the 15-minute grid, or null when the link carries no `at`. */
  startMinute: number | null;
  /** Instant `startMinute` refers to in the reference zone (null without it). */
  startInstantMs: number | null;
}

/** `HH:MM` (24 h) for a minute-of-day, e.g. 600 → `10:00`. */
export function formatWallTime(minute: number): string {
  const total = Math.max(0, Math.min(24 * 60 - 1, Math.trunc(minute)));
  const hour = Math.floor(total / 60);
  const minute0 = total % 60;
  return `${String(hour).padStart(2, '0')}:${String(minute0).padStart(2, '0')}`;
}

/**
 * Canonicalise a zone list for a link: resolve aliases, drop unknown ids, drop
 * duplicates (first occurrence wins), keep chip order.
 */
export function canonicalShareZones(zones: readonly string[], tz: TzProvider): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of zones) {
    const id = raw.trim();
    if (id === '') continue;
    let canonical: string;
    try {
      canonical = tz.canonicalId(id);
    } catch {
      continue; // unknown id: dropped, so a hand-edited link stays usable
    }
    if (seen.has(canonical)) continue;
    seen.add(canonical);
    out.push(canonical);
  }
  return out;
}

/** Normalise a length: one of {@link SHARE_DURATIONS}, else the default. */
export function normaliseDuration(minutes: number): number {
  return SHARE_DURATIONS.includes(minutes) ? minutes : DEFAULT_SHARE_DURATION;
}

/** Query string (no leading `?`) for a link; `/` and `,` stay unescaped. */
export function buildShareQuery(input: ShareLinkInput, options: BuildOptions): string {
  const zones = canonicalShareZones(input.zones, options.tz);
  const parts: string[] = [`zones=${zones.join(',')}`];
  if (DATE_RE.test(input.date)) {
    try {
      parseCivilDate(input.date);
      parts.push(`date=${input.date}`);
    } catch {
      // Not a real civil date (e.g. 2026-02-30): leave it out rather than ship
      // a link the reader would have to discard.
    }
  }
  parts.push(`len=${normaliseDuration(input.durationMinutes)}`);
  if (input.startMinute !== null && Number.isInteger(input.startMinute)) {
    parts.push(`at=${wallTimeForStart(input, options.tz)}`);
  }
  return parts.join('&');
}

/**
 * `at` value for an app start: the wall clock in the link's FIRST zone at the
 * instant the app's start minute points at (ADR-0011's format, kept by
 * ADR-0019 item 3). `startMinute` counts elapsed minutes from the first instant
 * of the reference civil day — `referenceZone`'s day when given, else zones[0]'s
 * — which is wall time on a 24-hour day but not on a DST day, so the instant is
 * resolved first and the first zone's local clock is what the link carries.
 * Falls back to the raw minutes when the day cannot be resolved.
 */
function wallTimeForStart(input: ShareLinkInput, tz: TzProvider): string {
  const minute = input.startMinute!;
  const firstZone = canonicalShareZones(input.zones, tz)[0];
  const dayZone =
    input.referenceZone !== undefined
      ? canonicalShareZones([input.referenceZone], tz)[0]
      : firstZone;
  if (firstZone === undefined || dayZone === undefined) return formatWallTime(minute);
  try {
    const civil = parseCivilDate(input.date);
    const dayStart = tz.startOfLocalDay(dayZone, civil.year, civil.month, civil.day);
    const instantMs = dayStart + minute * MINUTE_MS;
    const fields = tz.localFields(firstZone, instantMs);
    return formatWallTime(fields.hour * 60 + fields.minute);
  } catch {
    return formatWallTime(minute);
  }
}

/**
 * The full link for the app state: `<origin>/app?…`, or the same route without
 * an origin when none is given (relative link, useful in tests and previews).
 * `at` is present only when a time has been picked.
 */
export function buildShareUrl(input: ShareLinkInput, options: BuildOptions): string {
  const path = options.path ?? SHARE_APP_PATH;
  const query = buildShareQuery(input, options);
  const origin = options.origin;
  if (origin === undefined || origin === '') return `${path}?${query}`;
  return `${origin.replace(/\/+$/, '')}${path}?${query}`;
}

/**
 * Parameters of `source`, which may be a full URL, a query string
 * (`a=b&c=d`) or a hash (`#a=b` / `#?a=b`). Search parameters win; a key only
 * present in the hash is taken from there.
 */
function paramsOf(source: string): URLSearchParams {
  const qStart = source.indexOf('?');
  const hashStart = source.indexOf('#');
  // No '?' and no '#' at all: the source is already the parameter string.
  const search =
    qStart >= 0
      ? source.slice(qStart + 1, hashStart > qStart ? hashStart : undefined)
      : hashStart < 0
        ? source
        : '';
  const hash = hashStart >= 0 ? source.slice(hashStart + 1).replace(/^\?/, '') : '';
  const out = new URLSearchParams(search);
  for (const [key, value] of new URLSearchParams(hash)) {
    if (!out.has(key)) out.set(key, value);
  }
  return out;
}

/** First instant of a civil date in `zone`, or null (unknown zone, skipped date, out of range). */
function dayStartMs(tz: TzProvider, zone: string, date: string): number | null {
  let civil: { year: number; month: number; day: number };
  try {
    civil = parseCivilDate(date);
  } catch {
    return null;
  }
  try {
    return tz.startOfLocalDay(zone, civil.year, civil.month, civil.day);
  } catch {
    return null;
  }
}

/**
 * First valid instant at/after a wall time in `zone`, or null when the zone
 * cannot express it at all (unknown zone, date outside the pinned range, or a
 * civil date the zone skipped entirely).
 *
 * A wall time inside a DST gap has no instant of its own, so the gap-closing
 * transition's instant is returned — the scheduler's "first valid instant at/
 * after" rule. An ambiguous (folded) wall time returns its first occurrence.
 */
export function instantForWallTime(
  tz: TzProvider,
  zone: string,
  date: string,
  hour: number,
  minute: number,
): number | null {
  const start = dayStartMs(tz, zone, date);
  if (start === null) return null;
  let civil: { year: number; month: number; day: number };
  try {
    civil = parseCivilDate(date);
  } catch {
    return null;
  }
  const direct = tz.instantsForLocal(zone, civil.year, civil.month, civil.day, hour, minute);
  if (direct.length > 0) return direct[0]!;
  // Gap: the transition that ends it. Its own offset grew, and its wall time
  // (measured backwards from the transition) is the end of the skipped range.
  for (const transition of tz.transitionsBetween(zone, start, start + DAY_MS)) {
    if (transition.offsetAfter <= transition.offsetBefore) continue; // fall back, not a gap
    const gapEndWall = tz.localFields(zone, transition.at);
    const gapEnd = gapEndWall.hour * 60 + gapEndWall.minute;
    const gapStart = gapEnd - (transition.offsetAfter - transition.offsetBefore);
    const wall = hour * 60 + minute;
    if (wall >= gapStart && wall < gapEnd) return transition.at;
  }
  return null;
}

/** Snap onto the 15-minute grid, clamped into a single day. */
function snapToGrid(minute: number): number {
  const snapped = Math.round(minute / GRID_MINUTES) * GRID_MINUTES;
  return Math.max(0, Math.min(24 * 60, snapped));
}

/**
 * Parse a share link (or any string carrying the same parameters). Total:
 * unknown zones, bad dates and out-of-range lengths are dropped or replaced by
 * defaults, and `at` is only kept when the reference zone can resolve it.
 */
export function parseShareLink(source: string, options: ParseOptions): ShareLinkState {
  const params = paramsOf(source);
  const tz = options.tz;
  const state: ShareLinkState = {
    recognized: false,
    zones: [],
    date: null,
    durationMinutes: DEFAULT_SHARE_DURATION,
    startMinute: null,
    startInstantMs: null,
  };

  const rawZones = params.get('zones');
  if (rawZones !== null && rawZones !== '') {
    state.zones = canonicalShareZones(rawZones.split(','), tz);
    if (state.zones.length > 0) state.recognized = true;
  }

  const rawDate = params.get('date');
  if (rawDate !== null && DATE_RE.test(rawDate)) {
    try {
      parseCivilDate(rawDate);
      state.date = rawDate;
      state.recognized = true;
    } catch {
      // Not a real civil date: fall back to the app's own date.
    }
  }

  const rawLen = params.get('len');
  if (rawLen !== null && rawLen !== '') {
    const parsed = Number(rawLen);
    if (Number.isInteger(parsed) && SHARE_DURATIONS.includes(parsed)) {
      state.durationMinutes = parsed;
      state.recognized = true;
    }
  }

  const rawAt = params.get('at');
  if (rawAt !== null && rawAt !== '' && state.date !== null && state.zones.length > 0) {
    state.recognized = true;
    const refZone = state.zones[0]!;
    const wall = WALL_TIME_RE.exec(rawAt);
    const iso = ISO_INSTANT_RE.test(rawAt) ? rawAt : null;
    let instantMs: number | null = null;
    if (wall !== null) {
      const hour = Number(wall[1]);
      const minute = Number(wall[2]);
      if (hour <= 23 && minute <= 59) {
        instantMs = instantForWallTime(tz, refZone, state.date, hour, minute);
      }
    } else if (iso !== null) {
      try {
        instantMs = isoToMs(iso);
      } catch {
        instantMs = null;
      }
      if (instantMs !== null && instantMs % MINUTE_MS !== 0) instantMs = null;
    }
    if (instantMs !== null) {
      // ADR-0019: with a viewer referenceZone, re-anchor on that zone's day —
      // startMinute counts from the referenceZone day containing the instant,
      // and `date` becomes that day's civil date in referenceZone.
      if (options.referenceZone !== undefined) {
        try {
          const ref = options.referenceZone;
          const at = tz.localFields(ref, instantMs);
          const refDate = `${at.year}-${String(at.month).padStart(2, '0')}-${String(at.day).padStart(2, '0')}`;
          const refStart = dayStartMs(tz, ref, refDate);
          if (refStart !== null) {
            state.startMinute = snapToGrid((instantMs - refStart) / MINUTE_MS);
            state.startInstantMs = instantMs;
            state.date = refDate;
            return state;
          }
        } catch {
          // Unknown referenceZone: fall through to the first-zone behaviour.
        }
      }
      // The store's startMinute counts elapsed minutes from the first instant of
      // the reference civil day (the timeline axis), which is the wall clock
      // except on a 23/25-hour day. Derive it from the resolved instant.
      const start = dayStartMs(tz, refZone, state.date);
      if (start !== null) {
        state.startMinute = snapToGrid((instantMs - start) / MINUTE_MS);
        state.startInstantMs = instantMs;
      }
    }
    // Unresolvable `at` (a time that never happens in the reference zone) is
    // dropped: the link then opens on the best time instead.
  }

  return state;
}
