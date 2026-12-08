// Deterministic profile generation shared by bench/bench.ts and worker/index.ts.
// Worst-case-ish: `windowsPerDay` windows per profile per day, zones chosen to
// include many DST transitions (US/Canada spring-forward week, plus zones with
// odd offsets/short shifts: St_Johns, Lord_Howe, Chatham, Adelaide, Kathmandu...).

import type { Profile, WeeklyDay, Window } from './windows.ts';

export const BENCH_ZONES: string[] = [
  'America/Los_Angeles',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Phoenix',
  'America/St_Johns',
  'America/Mexico_City',
  'America/Santiago',
  'America/Sao_Paulo',
  'America/Caracas',
  'Asia/Kolkata',
  'Asia/Kathmandu',
  'Asia/Tokyo',
  'Asia/Shanghai',
  'Asia/Dubai',
  'Asia/Karachi',
  'Asia/Yangon',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Europe/Moscow',
  'Europe/Lisbon',
  'Australia/Sydney',
  'Australia/Lord_Howe',
  'Australia/Adelaide',
  'Pacific/Auckland',
  'Pacific/Chatham',
  'Pacific/Apia',
  'Pacific/Honolulu',
  'Africa/Johannesburg',
  'Africa/Cairo',
  'Atlantic/Azores',
];

/** Small deterministic PRNG (mulberry32). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function win(rnd: () => number, grid: number): Window {
  const start = Math.floor(rnd() * (1440 / grid)) * grid;
  const span = (1 + Math.floor(rnd() * ((1440 - grid) / grid))) * grid;
  const end = Math.min(1440, start + span);
  return { startMinute: start, endMinute: end, endDayOffset: 0 };
}

/** Build `count` profiles with `windowsPerDay` windows/day (half preferred,
 *  half acceptable-only), all 7 weekdays, no blocked windows. */
export function buildBenchProfiles(count: number, windowsPerDay = 16, seed = 42): Profile[] {
  const rnd = mulberry32(seed);
  const grid = 30;
  const profiles: Profile[] = [];
  for (let i = 0; i < count; i++) {
    const zone = BENCH_ZONES[i % BENCH_ZONES.length];
    const weekly: WeeklyDay[] = [];
    for (let weekday = 1; weekday <= 7; weekday++) {
      const preferred: Window[] = [];
      const acceptable: Window[] = [];
      for (let w = 0; w < windowsPerDay; w++) {
        const candidate = win(rnd, grid);
        if (w % 2 === 0) preferred.push(candidate);
        else acceptable.push(candidate);
      }
      weekly.push({ weekday, preferred, acceptable });
    }
    profiles.push({ id: `p${i}`, timeZone: zone, weekly });
  }
  return profiles;
}