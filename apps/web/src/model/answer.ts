/**
 * Round-16 answer line (ADR-0018 item 3): one-line evaluation of the picked
 * start time on the reference day, with a jump target to the top Best window
 * (or top Least-bad group when nothing is eligible).
 *
 * Pure module over TzProvider, ZoneNamesService, `@time-finder/core`'s
 * `evaluateGrid` and `windows.ts` (`worksWindows`, `leastBadGroups`,
 * `firstStartOnGrid`). No host `Intl`, no `Date.now()`.
 */

import { msToIso } from '@time-finder/contracts';
import { EngineError, evaluateGrid } from '@time-finder/core';
import { TzError, type TzProvider } from '@time-finder/timezones';
import { AXIS_SLOTS, resolveRefDay } from './day';
import { buildFind, MIN_ZONES } from './find';
import { formatTime } from './format';
import { labelAt } from './labels';
import { SLOT_MS, type ModelInput, type ZoneNamesService } from './types';
import { firstStartOnGrid, groupStartRuns, leastBadGroups, worksWindows } from './windows';

export type AnswerRating = 'best' | 'ok';

export interface AnswerJump {
  label: 'Best \u203a' | 'Least bad \u203a';
  slot: number;
}

export type AnswerLine =
  | { kind: 'need'; text: string }
  | {
      kind: 'rated';
      rating: AnswerRating;
      range: string;
      code: string;
      jump?: AnswerJump;
      utcTitle: string;
    }
  | {
      kind: 'out';
      code: string;
      time: string;
      why: 'too early' | 'too late';
      more: number;
      jump?: AnswerJump;
      utcTitle: string;
    };

const AWAKE_START_MIN = 7 * 60;
const AWAKE_END_MIN = 21 * 60;

function engineIssueMessage(error: unknown): string {
  if (error instanceof EngineError) {
    if (error.code === 'work_limit_exceeded') {
      return 'Too many zones to search at 15-minute steps on this date';
    }
    return error.message;
  }
  throw error;
}

function spanWithoutCode(title: string, code: string): string {
  const suffix = ` ${code}`;
  return title.endsWith(suffix) ? title.slice(0, -suffix.length) : title;
}

function formatSpan(tz: TzProvider, zone: string, startMs: number, endMs: number): string {
  const start = formatTime(tz.localFields(zone, startMs));
  const end = formatTime(tz.localFields(zone, endMs));
  const shared = start.slice(-3) === end.slice(-3);
  return `${shared ? start.slice(0, -3) : start}\u2013${end}`;
}

/**
 * Evaluate `pickSlot` (15-minute slot index on the reference day) for the
 * round-16 answer row.
 */
export function answerLine(
  state: ModelInput,
  pickSlot: number,
  tz: TzProvider,
  names: ZoneNamesService,
): AnswerLine {
  if (state.zones.length === 0) {
    return { kind: 'need', text: 'Add time zones to find a time' };
  }
  const resolved = resolveRefDay(state, tz);
  if (!resolved.ok) {
    return { kind: 'need', text: resolved.issue.message };
  }
  if (state.zones.length < MIN_ZONES) {
    return { kind: 'need', text: 'Add one more zone to find a time' };
  }

  const { day } = resolved;
  let records: ReturnType<typeof evaluateGrid>;
  try {
    records = evaluateGrid(buildFind(state, tz), tz);
  } catch (error) {
    return { kind: 'need', text: engineIssueMessage(error) };
  }

  const pickMs = day.startMs + pickSlot * SLOT_MS;
  const durationSlots = Math.max(1, Math.round(state.durationMinutes / 15));
  const utcTitle = `${msToIso(pickMs).slice(11, 16)} UTC`;

  const ws = worksWindows(state, tz, names);
  let jump: AnswerJump | undefined;
  if (ws.length > 0) {
    const top = ws[0]!;
    const topStartSlot = Math.round(top.startMinute / 15);
    const topLastSlot = Math.round(top.lastStartMinute / 15);
    if (pickSlot < topStartSlot || pickSlot > topLastSlot) {
      jump = {
        label: 'Best \u203a',
        slot: Math.round(firstStartOnGrid(top.startMinute, top.lastStartMinute) / 15),
      };
    }
  } else {
    const groups = leastBadGroups(state, tz, names);
    const topGroup = groups[0];
    if (topGroup !== undefined) {
      const targetSlot = Math.round(topGroup.startMinute / 15);
      if (pickSlot !== targetSlot) {
        jump = { label: 'Least bad \u203a', slot: targetSlot };
      }
    }
  }

  const record = pickSlot >= 0 && pickSlot < AXIS_SLOTS ? records[pickSlot] : undefined;
  if (record !== undefined && record.eligible) {
    const rating: AnswerRating = record.preferredMinutes > 0 ? 'best' : 'ok';
    let code: string;
    try {
      code = labelAt(names, tz, day.anchorZone, pickMs).code;
    } catch (error) {
      if (error instanceof TzError) {
        return { kind: 'need', text: `${state.date} is outside the supported range` };
      }
      throw error;
    }

    const matchedWindow = ws.find((w) => {
      const first = Math.round(w.startMinute / 15);
      const last = Math.round(w.lastStartMinute / 15);
      return pickSlot >= first && pickSlot <= last;
    });

    let range: string;
    if (matchedWindow !== undefined) {
      const wStartMs = day.startMs + Math.round(matchedWindow.startMinute / 15) * SLOT_MS;
      const wCode = labelAt(names, tz, day.anchorZone, wStartMs).code;
      range = spanWithoutCode(matchedWindow.title, wCode);
    } else {
      const run = groupStartRuns(records.slice(0, AXIS_SLOTS)).find(
        (r) => pickSlot >= r.first && pickSlot <= r.last,
      );
      const rStartMs = day.startMs + (run?.first ?? pickSlot) * SLOT_MS;
      const rEndMs = day.startMs + ((run?.last ?? pickSlot) + durationSlots) * SLOT_MS;
      range = formatSpan(tz, day.anchorZone, rStartMs, rEndMs);
    }

    return {
      kind: 'rated',
      rating,
      range,
      code,
      ...(jump !== undefined ? { jump } : {}),
      utcTitle,
    };
  }

  const endMs = pickMs + state.durationMinutes * 60_000;
  const outside: { code: string; time: string; why: 'too early' | 'too late' }[] = [];
  for (const zone of state.zones) {
    let startFields: ReturnType<TzProvider['localFields']>;
    let endFields: ReturnType<TzProvider['localFields']>;
    try {
      startFields = tz.localFields(zone.timeZone, pickMs);
      endFields = tz.localFields(zone.timeZone, endMs);
    } catch (error) {
      if (error instanceof TzError) {
        return { kind: 'need', text: `${state.date} is outside the supported range` };
      }
      throw error;
    }

    const startMin = startFields.hour * 60 + startFields.minute;
    const sameDay =
      endFields.year === startFields.year &&
      endFields.month === startFields.month &&
      endFields.day === startFields.day;
    const endMin = endFields.hour * 60 + endFields.minute + endFields.second / 60;

    if (startMin < AWAKE_START_MIN) {
      outside.push({
        code: labelAt(names, tz, zone.timeZone, pickMs).code,
        time: formatTime(startFields),
        why: 'too early',
      });
    } else if (startMin >= AWAKE_END_MIN || !sameDay || endMin > AWAKE_END_MIN) {
      outside.push({
        code: labelAt(names, tz, zone.timeZone, pickMs).code,
        time: formatTime(startFields),
        why: 'too late',
      });
    }
  }

  const first = outside[0];
  if (first === undefined) {
    const fallbackZone = state.zones[0]!;
    const fields = tz.localFields(fallbackZone.timeZone, pickMs);
    return {
      kind: 'out',
      code: labelAt(names, tz, fallbackZone.timeZone, pickMs).code,
      time: formatTime(fields),
      why: 'too late',
      more: 0,
      ...(jump !== undefined ? { jump } : {}),
      utcTitle,
    };
  }

  return {
    kind: 'out',
    code: first.code,
    time: first.time,
    why: first.why,
    more: outside.length - 1,
    ...(jump !== undefined ? { jump } : {}),
    utcTitle,
  };
}
