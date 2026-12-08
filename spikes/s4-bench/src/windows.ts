// Shared window semantics for spike S4.
// A Window is a weekly recurring local wall-time range:
//   { startMinute, endMinute, endDayOffset: 0 | 1 } with weekday ISO 1-7 (Monday = 1).
// Both the interval builder (availability.ts) and the naive oracle (oracle.ts)
// must agree on these semantics, so they live here.

export interface Window {
  startMinute: number;
  endMinute: number;
  endDayOffset: 0 | 1;
}

export interface WeeklyDay {
  weekday: number; // ISO 1-7, Monday = 1
  preferred: Window[];
  acceptable: Window[];
  blocked?: Window[];
}

export interface Profile {
  id: string;
  timeZone: string;
  weekly: WeeklyDay[];
}

/** True if wall-clock minute `minuteOfDay` on `weekday` falls inside window `w`,
 *  whose anchor weekday is `anchorWeekday` (the WeeklyDay.weekday it belongs to).
 *  Handles explicit endDayOffset, implicit cross-midnight (start > end),
 *  empty (start == end, offset 0) and all-day (00:00 -> next-day 00:00). */
export function windowCovers(anchorWeekday: number, weekday: number, minuteOfDay: number, w: Window): boolean {
  const s = w.startMinute;
  const e = w.endMinute;
  if (s === e) {
    // 00:00 -> next-day 00:00 is explicitly all-day; any other s==e is empty.
    return weekday === anchorWeekday && s === 0 && e === 0 && w.endDayOffset === 1;
  }
  const next = (anchorWeekday % 7) + 1;
  const crossesMidnight = w.endDayOffset === 1 || (w.endDayOffset === 0 && s > e);
  if (crossesMidnight) {
    // [s, 24:00) on anchorWeekday, plus [0, e) on the following weekday.
    return (weekday === anchorWeekday && minuteOfDay >= s) || (weekday === next && minuteOfDay < e);
  }
  return weekday === anchorWeekday && minuteOfDay >= s && minuteOfDay < e;
}

/** Wall-clock minute ranges a window produces when anchored on `weekday`.
 *  Returned as [startMinute, endMinute) pairs on the anchor day; cross-midnight
 *  windows produce a second range on day+1 (caller tracks the weekday shift).
 *  Coordinates are minutes-of-day on the anchor day; the second entry may be
 *  expressed either as next-day [0, e) (see availability.ts which keeps the
 *  spill in anchor-day coordinates past 1440). */
export function windowAnchorParts(w: Window): { anchor: [number, number]; spill: [number, number] | null } {
  const s = w.startMinute;
  const e = w.endMinute;
  if (s === e) {
    // empty unless all-day
    return s === 0 && e === 0 && w.endDayOffset === 1
      ? { anchor: [0, 1440], spill: null }
      : { anchor: [0, 0], spill: null }; // empty
  }
  const crossesMidnight = w.endDayOffset === 1 || (w.endDayOffset === 0 && s > e);
  if (!crossesMidnight) return { anchor: [s, e], spill: null };
  return {
    anchor: [s, 1440],
    spill: e > 0 ? [1440, 1440 + e] : null, // anchor-day coordinates past midnight
  };
}