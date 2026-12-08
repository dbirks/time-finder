/**
 * Generic local -> instant resolution used by every provider in this spike.
 *
 * A wall-clock time maps back to instants by trying each offset that is in
 * effect near the (naive-as-UTC) guess and keeping only candidates whose
 * rendered local fields match the request. That yields [] for a gap, one
 * instant normally and two for a fold, without depending on provider-specific
 * ambiguity APIs.
 */

const DAY_MS = 86_400_000;

/** Epoch ms of a civil date/time read as if it were UTC. Pure arithmetic. */
export function utcEpochMs(
  y: number,
  mo: number,
  d: number,
  h: number,
  mi: number,
  s = 0,
): number {
  return Date.UTC(y, mo - 1, d, h, mi, s);
}

interface OffsetSource {
  offsetMinutesAt(zone: string, epochMs: number): number;
  localFields(zone: string, epochMs: number): {
    year: number;
    month: number;
    day: number;
    hour: number;
    minute: number;
    second: number;
  };
  nextTransition(zone: string, epochMs: number): { at: number } | null;
}

/** Offsets in effect within +-2 days of the guess, including transition edges. */
function candidateOffsets(
  src: OffsetSource,
  zone: string,
  naiveMs: number,
): number[] {
  const offsets = new Set<number>([src.offsetMinutesAt(zone, naiveMs)]);
  let cursor = naiveMs - 2 * DAY_MS;
  for (let i = 0; i < 32; i += 1) {
    const t = src.nextTransition(zone, cursor);
    if (t === null || t.at > naiveMs + 2 * DAY_MS) break;
    offsets.add(src.offsetMinutesAt(zone, t.at - 1));
    offsets.add(src.offsetMinutesAt(zone, t.at));
    cursor = t.at + 1;
  }
  return [...offsets];
}

export function resolveInstants(
  src: OffsetSource,
  zone: string,
  y: number,
  mo: number,
  d: number,
  h: number,
  mi: number,
  s = 0,
): number[] {
  const naiveMs = utcEpochMs(y, mo, d, h, mi, s);
  const found = new Set<number>();
  for (const off of candidateOffsets(src, zone, naiveMs)) {
    const candidate = naiveMs - off * 60_000;
    const f = src.localFields(zone, candidate);
    if (
      f.year === y &&
      f.month === mo &&
      f.day === d &&
      f.hour === h &&
      f.minute === mi &&
      f.second === s
    ) {
      found.add(candidate);
    }
  }
  return [...found].sort((a, b) => a - b);
}