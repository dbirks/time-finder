import type { TzProvider } from './types.ts';
import { utcEpochMs } from './instants.ts';

export type FixtureExpect = string | number | boolean | readonly number[];

export interface Fixture {
  id: string;
  group: 'offset' | 'gap-fold' | 'day-length' | 'alias' | 'range' | 'transition';
  /** What the spec says must happen. */
  expect: FixtureExpect;
  run(p: TzProvider): unknown;
}

function iso(ms: number): string {
  return new Date(ms).toISOString();
}

function localAt(p: TzProvider, zone: string, epochMs: number): string {
  const f = p.localFields(zone, epochMs);
  const off = f.offsetMinutes;
  const sign = off < 0 ? '-' : '+';
  const a = Math.abs(off);
  const pad = (n: number, w = 2) => String(Math.trunc(n)).padStart(w, '0');
  return (
    `${pad(f.year, 4)}-${pad(f.month)}-${pad(f.day)}T${pad(f.hour)}:${pad(f.minute)}` +
    `${sign}${pad(Math.floor(a / 60))}:${pad(a % 60)}`
  );
}

function offsetAt(p: TzProvider, zone: string, epochMs: number): number {
  return p.localFields(zone, epochMs).offsetMinutes;
}

const WINTER = utcEpochMs(2026, 12, 7, 15, 0);
const SUMMER = utcEpochMs(2027, 7, 7, 15, 0);
const SUMMER_14 = utcEpochMs(2027, 7, 7, 14, 0);

export const FIXTURES: Fixture[] = [
  // --- winter absolute/local conversion -------------------------------
  {
    id: 'winter LA 07:00 -08:00',
    group: 'offset',
    expect: '2026-12-07T07:00-08:00',
    run: (p) => localAt(p, 'America/Los_Angeles', WINTER),
  },
  {
    id: 'winter NY 10:00 -05:00',
    group: 'offset',
    expect: '2026-12-07T10:00-05:00',
    run: (p) => localAt(p, 'America/New_York', WINTER),
  },
  {
    id: 'winter Kolkata 20:30 +05:30',
    group: 'offset',
    expect: '2026-12-07T20:30+05:30',
    run: (p) => localAt(p, 'Asia/Kolkata', WINTER),
  },
  // --- summer ---------------------------------------------------------
  {
    id: 'summer LA 08:00 -07:00',
    group: 'offset',
    expect: '2027-07-07T08:00-07:00',
    run: (p) => localAt(p, 'America/Los_Angeles', SUMMER),
  },
  {
    id: 'summer NY 11:00 -04:00',
    group: 'offset',
    expect: '2027-07-07T11:00-04:00',
    run: (p) => localAt(p, 'America/New_York', SUMMER),
  },
  {
    id: 'summer Kolkata 20:30',
    group: 'offset',
    expect: '2027-07-07T20:30+05:30',
    run: (p) => localAt(p, 'Asia/Kolkata', SUMMER),
  },
  {
    id: 'summer anchor 14:00Z LA 07:00',
    group: 'offset',
    expect: '2027-07-07T07:00-07:00',
    run: (p) => localAt(p, 'America/Los_Angeles', SUMMER_14),
  },
  {
    id: 'summer anchor 14:00Z Kolkata 19:30',
    group: 'offset',
    expect: '2027-07-07T19:30+05:30',
    run: (p) => localAt(p, 'Asia/Kolkata', SUMMER_14),
  },
  // --- odd offsets ----------------------------------------------------
  {
    id: 'Nepal +05:45',
    group: 'offset',
    expect: 345,
    run: (p) => offsetAt(p, 'Asia/Kathmandu', WINTER),
  },
  {
    id: 'Newfoundland winter -03:30',
    group: 'offset',
    expect: -210,
    run: (p) => offsetAt(p, 'America/St_Johns', WINTER),
  },
  {
    id: 'Newfoundland summer -02:30',
    group: 'offset',
    expect: -150,
    run: (p) => offsetAt(p, 'America/St_Johns', SUMMER),
  },
  {
    id: 'Chatham December +13:45',
    group: 'offset',
    expect: 825,
    run: (p) => offsetAt(p, 'Pacific/Chatham', WINTER),
  },
  {
    id: 'Chatham July +12:45',
    group: 'offset',
    expect: 765,
    run: (p) => offsetAt(p, 'Pacific/Chatham', SUMMER),
  },
  {
    id: 'Phoenix July -07:00',
    group: 'offset',
    expect: -420,
    run: (p) => offsetAt(p, 'America/Phoenix', SUMMER),
  },
  {
    id: 'Denver July -06:00',
    group: 'offset',
    expect: -360,
    run: (p) => offsetAt(p, 'America/Denver', SUMMER),
  },
  {
    id: 'Lord Howe December +11:00',
    group: 'offset',
    expect: 660,
    run: (p) => offsetAt(p, 'Australia/Lord_Howe', WINTER),
  },
  {
    id: 'Lord Howe July +10:30',
    group: 'offset',
    expect: 630,
    run: (p) => offsetAt(p, 'Australia/Lord_Howe', SUMMER),
  },
  {
    id: 'Kiritimati +14:00 next local day',
    group: 'offset',
    expect: '2026-12-08T05:00+14:00',
    run: (p) => localAt(p, 'Pacific/Kiritimati', WINTER),
  },
  {
    id: 'Honolulu -10:00 same local day',
    group: 'offset',
    expect: '2026-12-07T05:00-10:00',
    run: (p) => localAt(p, 'Pacific/Honolulu', WINTER),
  },
  // --- gap / fold -----------------------------------------------------
  {
    id: 'LA gap 2027-03-14 02:30 -> []',
    group: 'gap-fold',
    expect: [],
    run: (p) => p.instantsForLocal('America/Los_Angeles', 2027, 3, 14, 2, 30),
  },
  {
    id: 'LA fold 2027-11-07 01:30 -> two instants',
    group: 'gap-fold',
    expect: 'fold-3600000',
    run: (p) => {
      const r = p.instantsForLocal('America/Los_Angeles', 2027, 11, 7, 1, 30);
      const first = r[0];
      const second = r[1];
      return r.length === 2 && first !== undefined && second !== undefined
        ? `fold-${second - first}`
        : `count-${r.length}`;
    },
  },
  {
    id: 'Lord Howe 30-minute gap 2027-10-03 02:15 -> []',
    group: 'gap-fold',
    expect: [],
    run: (p) => p.instantsForLocal('Australia/Lord_Howe', 2027, 10, 3, 2, 15),
  },
  // --- civil day length ----------------------------------------------
  {
    id: 'LA civil day 2027-03-14 = 23 h',
    group: 'day-length',
    expect: 23,
    run: (p) => dayHours(p, 'America/Los_Angeles', 2027, 3, 14),
  },
  {
    id: 'LA civil day 2027-11-07 = 25 h',
    group: 'day-length',
    expect: 25,
    run: (p) => dayHours(p, 'America/Los_Angeles', 2027, 11, 7),
  },
  // --- aliases --------------------------------------------------------
  {
    id: 'Asia/Calcutta resolves to Asia/Kolkata',
    group: 'alias',
    expect: 'Asia/Kolkata',
    run: (p) => p.canonicalId('Asia/Calcutta'),
  },
  {
    id: 'Europe/Kiev resolves to Europe/Kyiv',
    group: 'alias',
    expect: 'Europe/Kyiv',
    run: (p) => p.canonicalId('Europe/Kiev'),
  },
  {
    id: 'Europe/Kyiv is valid',
    group: 'alias',
    expect: true,
    run: (p) => p.isValidZone('Europe/Kyiv'),
  },
  // --- transitions ----------------------------------------------------
  {
    id: 'next LA transition from 2027-01-01Z',
    group: 'transition',
    expect: '2027-03-14T10:00:00.000Z -480->-420',
    run: (p) => {
      const t = p.nextTransition('America/Los_Angeles', utcEpochMs(2027, 1, 1, 0, 0));
      return t === null ? 'null' : `${iso(t.at)} ${t.offsetBefore}->${t.offsetAfter}`;
    },
  },
];

/** Hours between local midnight of `day` and local midnight of the next day. */
export function dayHours(
  p: TzProvider,
  zone: string,
  y: number,
  mo: number,
  d: number,
): number {
  const start = p.instantsForLocal(zone, y, mo, d, 0, 0);
  const [ny, nmo, nd] = nextLocalDateAfter(p, zone, y, mo, d);
  const end = p.instantsForLocal(zone, ny, nmo, nd, 0, 0);
  if (start.length === 0 || end.length === 0) return NaN;
  const a = start[0];
  const b = end[0];
  if (a === undefined || b === undefined) return NaN;
  return (b - a) / 3_600_000;
}

function nextLocalDateAfter(
  p: TzProvider,
  zone: string,
  y: number,
  mo: number,
  d: number,
): [number, number, number] {
  const probe = utcEpochMs(y, mo, d, 12, 0);
  for (let i = 1; i <= 3; i += 1) {
    const t = probe + i * 86_400_000;
    const f = p.localFields(zone, t);
    if (f.year !== y || f.month !== mo || f.day !== d) {
      return [f.year, f.month, f.day];
    }
  }
  throw new Error(`no next local date found after ${y}-${mo}-${d} in ${zone}`);
}

export const WINTER_MS = WINTER;
export const SUMMER_MS = SUMMER;