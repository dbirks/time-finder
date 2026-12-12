/**
 * Inputs for core's export helpers: buildTextSummary / buildIcs.
 *
 * The UI copies the summary text and downloads the .ics; the model only
 * assembles the inputs (title 'Meeting', uid `tf-<startIso>-<zone hash>`,
 * dtstamp = the explicit nowMs the caller passes in).
 */

import { type Candidate, type ProfileImpact, isoToMs } from '@time-finder/contracts';
import { type IcsEventInput, type SummaryInput, type SummaryViewer } from '@time-finder/core';
import type { TzProvider } from '@time-finder/timezones';
import { isoLocalDate } from './bars';
import { labelAt } from './labels';
import type { ModelInput, ZoneNamesService } from './types';

/** 'YYYY-MM-DDTHH:mm' from provider local fields, the shape core expects. */
function localDateTime(fields: {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}): string {
  const hh = String(fields.hour % 24).padStart(2, '0');
  const mm = String(fields.minute).padStart(2, '0');
  return `${isoLocalDate(fields)}T${hh}:${mm}`;
}

/** ADR-0019 item 2: the viewer's zone for the summary's first line. */
function viewerFor(
  state: ModelInput,
  tz: TzProvider,
  names: ZoneNamesService,
  startMs: number,
  endMs: number,
): SummaryViewer | undefined {
  const zone = state.referenceZone;
  if (zone === undefined) return undefined;
  return {
    code: labelAt(names, tz, zone, startMs).code,
    localStart: localDateTime(tz.localFields(zone, startMs)),
    localEnd: localDateTime(tz.localFields(zone, endMs)),
  };
}

/** SummaryInput for core's buildTextSummary. */
export function summaryInput(
  candidate: Candidate,
  state: ModelInput,
  tz: TzProvider,
  names: ZoneNamesService,
): SummaryInput {
  const startMs = isoToMs(candidate.start);
  const endMs = isoToMs(candidate.end);
  const viewer = viewerFor(state, tz, names, startMs, endMs);
  return {
    title: 'Meeting',
    startIso: candidate.start,
    endIso: candidate.end,
    durationMinutes: state.durationMinutes,
    impacts: candidate.impacts.map((impact: ProfileImpact) => ({
      label: labelAt(names, tz, impact.timeZone, startMs).name,
      timeZone: impact.timeZone,
      localStart: impact.localStart,
      localEnd: impact.localEnd,
      startOffset: impact.startOffset,
      preferredMinutes: impact.preferredMinutes,
      stretchMinutes: impact.stretchMinutes,
      restMinutes: impact.restMinutes,
      blockedMinutes: impact.blockedMinutes,
    })),
    tzdb: tz.tzdbVersion,
    ...(viewer !== undefined ? { viewer } : {}),
  };
}

/** FNV-1a 32-bit over the canonical zone list, base36. Stable across runs. */
function hashZones(zones: readonly string[]): string {
  let hash = 0x811c9dc5;
  const text = zones.join('|');
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36);
}

/**
 * IcsEventInput for core's buildIcs. The uid embeds the start instant and a
 * hash of the zone list so the same meeting on the same zones is stable;
 * colons/dashes are stripped because RFC 5545 uids allow only
 * [A-Za-z0-9@._-]. `nowMs` is the caller's explicit dtstamp (clock.now()).
 */
export function icsInput(
  candidate: Candidate,
  zones: readonly string[],
  nowMs: number,
): IcsEventInput {
  const startMs = isoToMs(candidate.start);
  const endMs = isoToMs(candidate.end);
  const stamp = candidate.start.replace(/[-:]/g, '');
  return {
    uid: `tf-${stamp}-${hashZones(zones)}`,
    dtstampMs: nowMs,
    startMs,
    endMs,
    title: 'Meeting',
  };
}
