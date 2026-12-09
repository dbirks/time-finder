/**
 * Per-zone local start–end times for the "Times for everyone" popover
 * (ADR-0017 item 3): viewer first (even when not in the zone list), then the
 * listed zones in order, and UTC last. Pure; no clock, no Intl.
 */

import type { TzProvider } from '@time-finder/timezones';
import { formatTime } from './format';
import { labelAt } from './labels';
import type { ModelInput, ZoneNamesService } from './types';

export interface EveryoneTimeRow {
  zone: string;
  name: string;
  code: string;
  text: string;
  dayNote?: string | undefined;
  isViewer: boolean;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

function formatRange(
  tz: TzProvider,
  zone: string,
  startMs: number,
  durationMinutes: number,
): string {
  const start = formatTime(tz.localFields(zone, startMs));
  if (durationMinutes <= 0) return start;
  const end = formatTime(tz.localFields(zone, startMs + durationMinutes * 60_000));
  if (start.slice(-3) === end.slice(-3)) {
    return `${start.slice(0, -3)} \u2013 ${end}`;
  }
  return `${start} \u2013 ${end}`;
}

/**
 * Local times for `viewerZone`, every zone in `state.zones`, and UTC at
 * `startMs` for `durationMinutes` (0 = single time). Pure; returns `[]` if
 * `startMs` is outside the tzdb range.
 */
export function everyoneTimes(
  state: ModelInput,
  tz: TzProvider,
  names: ZoneNamesService,
  startMs: number,
  durationMinutes: number,
  viewerZone: string,
): EveryoneTimeRow[] {
  let viewer = 'UTC';
  if (viewerZone !== '') {
    try {
      viewer = tz.canonicalId(viewerZone);
    } catch {
      viewer = 'UTC';
    }
  }

  let viewerFields: ReturnType<TzProvider['localFields']>;
  try {
    viewerFields = tz.localFields(viewer, startMs);
  } catch {
    return [];
  }

  const ordered: { zone: string; isViewer: boolean }[] = [{ zone: viewer, isViewer: true }];
  const seen = new Set<string>([viewer]);

  for (const entry of state.zones) {
    let canonical: string;
    try {
      canonical = tz.canonicalId(entry.timeZone);
    } catch {
      continue;
    }
    if (seen.has(canonical) || canonical === 'UTC') continue;
    seen.add(canonical);
    ordered.push({ zone: canonical, isViewer: false });
  }

  if (!seen.has('UTC')) {
    ordered.push({ zone: 'UTC', isViewer: false });
  }

  const rows: EveryoneTimeRow[] = [];
  for (const { zone, isViewer } of ordered) {
    try {
      const fields = tz.localFields(zone, startMs);
      const lbl = labelAt(names, tz, zone, startMs);
      const sameDate =
        fields.year === viewerFields.year &&
        fields.month === viewerFields.month &&
        fields.day === viewerFields.day;
      const dayNote = sameDate ? undefined : WEEKDAYS[fields.isoWeekday - 1];
      rows.push({
        zone,
        name: lbl.name,
        code: lbl.code,
        text: formatRange(tz, zone, startMs, durationMinutes),
        ...(dayNote !== undefined ? { dayNote } : {}),
        isViewer,
      });
    } catch {
      // Skip any zone whose offset cannot be resolved at startMs.
    }
  }
  return rows;
}
