/**
 * Golden snapshots of `canonicalJson(findMeetingTimes(...))` for six fixed
 * inputs. Guard the perf refactors: outputs must stay byte-identical.
 * Snapshots live in `golden/<name>.json` next to this file; regenerate with
 * `pnpm exec vitest run -u packages/core/test/golden.test.ts` (review the
 * diff first — outputs changing is a bug unless the change is intended).
 */

import { type Profile, type Window } from '@time-finder/contracts';
import { describe, expect, test } from 'vitest';
import { canonicalJson, findMeetingTimes } from '../src/index';
import { createJodaProvider } from './joda-provider';

const tz = createJodaProvider();
const z = (y: number, mo: number, d: number, h = 0, mi = 0): string =>
  new Date(Date.UTC(y, mo, d, h, mi)).toISOString().replace(/\.\d{3}Z$/, 'Z');
const w = (startMinute: number, endMinute: number, endDayOffset: 0 | 1 = 0): Window => ({
  startMinute,
  endMinute,
  endDayOffset,
});

function profile(
  id: string,
  timeZone: string,
  preferred: Window[],
  acceptable: Window[],
  blocked: Window[] = [],
): Profile {
  return {
    id,
    timeZone,
    weekly: [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, preferred, acceptable, blocked })),
  };
}

describe('golden snapshots: findMeetingTimes output must not change', () => {
  test('spec example: 2026-12-07, 15 min, LA/NY/Kolkata', async () => {
    const res = findMeetingTimes(
      {
        profiles: [
          profile('la', 'America/Los_Angeles', [w(540, 1020)], [w(420, 1260)]),
          profile('ny', 'America/New_York', [w(540, 1020)], [w(420, 1260)]),
          profile('ko', 'Asia/Kolkata', [w(540, 1020)], [w(420, 1260)]),
        ],
        searchStart: z(2026, 11, 7),
        searchEnd: z(2026, 11, 8),
        durationMinutes: 15,
        stepMinutes: 15,
      },
      tz,
    );
    await expect(canonicalJson(res)).toMatchFileSnapshot('golden/spec-example.json');
  });

  test('2027-07-07 example: no common preferred slot (spec worked example)', async () => {
    const res = findMeetingTimes(
      {
        profiles: [
          profile('la', 'America/Los_Angeles', [w(540, 1020)], [w(420, 1260)]),
          profile('ny', 'America/New_York', [w(540, 1020)], [w(420, 1260)]),
          profile('ko', 'Asia/Kolkata', [w(540, 1020)], [w(420, 1260)]),
        ],
        searchStart: z(2027, 6, 7),
        searchEnd: z(2027, 6, 8),
        durationMinutes: 15,
        stepMinutes: 15,
      },
      tz,
    );
    await expect(canonicalJson(res)).toMatchFileSnapshot('golden/july-2027.json');
  });

  test('LA DST gap day: 2027-03-14, LA/NY, 60 min', async () => {
    const res = findMeetingTimes(
      {
        profiles: [
          profile('la', 'America/Los_Angeles', [w(540, 1020)], [w(420, 1260)]),
          profile('ny', 'America/New_York', [w(540, 1020)], [w(420, 1260)]),
        ],
        searchStart: z(2027, 2, 14),
        searchEnd: z(2027, 2, 15),
        durationMinutes: 60,
        stepMinutes: 30,
      },
      tz,
    );
    await expect(canonicalJson(res)).toMatchFileSnapshot('golden/la-gap-day.json');
  });

  test('LA DST fold day: 2027-11-07, LA/NY, 60 min', async () => {
    const res = findMeetingTimes(
      {
        profiles: [
          profile('la', 'America/Los_Angeles', [w(540, 1020)], [w(420, 1260)]),
          profile('ny', 'America/New_York', [w(540, 1020)], [w(420, 1260)]),
        ],
        searchStart: z(2027, 10, 7),
        searchEnd: z(2027, 10, 8),
        durationMinutes: 60,
        stepMinutes: 30,
      },
      tz,
    );
    await expect(canonicalJson(res)).toMatchFileSnapshot('golden/la-fold-day.json');
  });

  test('10 profiles x 2 days x 15 min across half-degree and odd-offset zones', async () => {
    // 2027-04-02..04 crosses the April southern-hemisphere transitions
    // (Sydney +2h on 2027-04-04, Chatham +2h, Lord_Howe +30m) and northern
    // spring-forward already done (2027-03-14 / 03-28). Varied windows per
    // profile incl. overnight and blocked.
    const profiles: Profile[] = [
      profile('chatham', 'Pacific/Chatham', [w(570, 930)], [w(480, 1140), w(1320, 60, 1)]),
      profile('lord_howe', 'Australia/Lord_Howe', [w(540, 1020)], [w(420, 1260), w(1140, 60, 1)]),
      profile(
        'st_johns',
        'America/St_Johns',
        [w(600, 960)],
        [w(480, 1320), w(1320, 600, 1)],
        [w(720, 780)],
      ),
      profile('kathmandu', 'Asia/Kathmandu', [w(600, 900)], [w(510, 1170)]),
      profile('kolkata', 'Asia/Kolkata', [w(540, 1020)], [w(420, 1260)]),
      profile('la', 'America/Los_Angeles', [w(540, 1020)], [w(420, 1260)]),
      profile('ny', 'America/New_York', [w(480, 1020)], [w(420, 1320)]),
      profile('london', 'Europe/London', [w(480, 1020)], [w(420, 1200)]),
      profile('sydney', 'Australia/Sydney', [w(540, 1020)], [w(420, 1260)]),
      profile('tokyo', 'Asia/Tokyo', [w(570, 990)], [w(450, 1230)]),
    ];
    const res = findMeetingTimes(
      {
        profiles,
        searchStart: z(2027, 3, 2),
        searchEnd: z(2027, 3, 4),
        durationMinutes: 60,
        stepMinutes: 15,
        includeRest: true,
      },
      tz,
    );
    await expect(canonicalJson(res)).toMatchFileSnapshot('golden/multi-zone.json');
  });

  test('32 profiles x 1 day x 5 min', async () => {
    const zones = [
      'America/Los_Angeles',
      'America/New_York',
      'America/Chicago',
      'America/Denver',
      'America/St_Johns',
      'Australia/Lord_Howe',
      'Pacific/Chatham',
      'Australia/Sydney',
      'Australia/Adelaide',
      'Asia/Kathmandu',
      'Asia/Kolkata',
      'Asia/Tokyo',
      'Europe/London',
      'Europe/Berlin',
      'Europe/Kyiv',
      'America/Santiago',
    ];
    const weekdays = [1, 2, 3, 4, 5, 6, 7];
    const profiles = Array.from({ length: 32 }, (_, i): Profile => ({
      id: `p${String(i).padStart(2, '0')}`,
      timeZone: zones[i % zones.length]!,
      weekly: weekdays.map((weekday) => ({
        weekday,
        preferred: [w(540, 1020)],
        acceptable: [w(420, 1260)],
      })),
    }));
    const res = findMeetingTimes(
      {
        profiles,
        searchStart: z(2027, 2, 13, 12),
        searchEnd: z(2027, 2, 14, 12),
        durationMinutes: 60,
        stepMinutes: 5,
        includeRest: true,
      },
      tz,
    );
    await expect(canonicalJson(res)).toMatchFileSnapshot('golden/big-32x1d.json');
  });
});
