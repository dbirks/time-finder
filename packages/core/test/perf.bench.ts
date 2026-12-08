/**
 * Quick perf check (NOT part of `vitest run`): 32 profiles x 7 days x 5 min,
 * 60-minute meetings, anchored so the 2027-03-14 US spring-forward falls
 * inside every horizon (same reference as spike S4). Run with:
 *
 *   pnpm exec vitest run --config packages/core/test/perf.config.ts
 *
 * Prints cold and warm-median wall times in ms.
 */

import { type Profile, msToIso } from '@time-finder/contracts';
import { describe, expect, it } from 'vitest';
import { findMeetingTimes } from '../src/index';
import { createJodaProvider } from './joda-provider';

const tz = createJodaProvider();
const utc = (y: number, mo: number, d: number, h = 0): number => Date.UTC(y, mo, d, h);

/** 32 deterministic profiles across DST-heavy zones with daily schedules
 *  (preferred 09-17, acceptable 07-21). No blocked windows: as in S4, the
 *  bench measures sweep work, not eligibility filtering. */
function benchProfiles(): Profile[] {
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
  return Array.from({ length: 32 }, (_, i): Profile => {
    const zone = zones[i % zones.length]!;
    const w = (startMinute: number, endMinute: number, endDayOffset: 0 | 1 = 0) => ({
      startMinute,
      endMinute,
      endDayOffset,
    });
    return {
      id: `p${String(i).padStart(2, '0')}`,
      timeZone: zone,
      weekly: weekdays.map((weekday) => ({
        weekday,
        preferred: [w(540, 1020)],
        acceptable: [w(420, 1260)],
      })),
    };
  });
}

function runOnce(): number {
  const searchStartMs = utc(2027, 2, 13, 12); // 2027-03-13T12:00Z (S4 reference)
  const req = {
    profiles: benchProfiles(),
    searchStart: msToIso(searchStartMs),
    searchEnd: msToIso(searchStartMs + 7 * 86_400_000),
    durationMinutes: 60,
    stepMinutes: 5,
    // Zones this wide have no common rest-free instant; the bench measures
    // the sweep, so rest is permitted (work is identical).
    includeRest: true,
    limit: 10,
  };
  const res = findMeetingTimes(req, tz);
  expect(res.status).toBe('ok');
  expect(res.evaluatedCount).toBe(2005);
  return res.evaluatedCount;
}

describe('perf: 32 profiles x 7 days x 5 min', () => {
  it('prints cold and warm-median wall times', () => {
    const coldStart = process.hrtime.bigint();
    runOnce();
    const coldMs = Number(process.hrtime.bigint() - coldStart) / 1e6;

    const warm: number[] = [];
    for (let i = 0; i < 20; i++) {
      const start = process.hrtime.bigint();
      runOnce();
      warm.push(Number(process.hrtime.bigint() - start) / 1e6);
    }
    warm.sort((a, b) => a - b);
    const median = warm[10]!;
    console.log(
      `perf 32p x 7d x 5m: cold ${coldMs.toFixed(2)} ms, warm median ${median.toFixed(2)} ms ` +
        `(min ${warm[0]!.toFixed(2)}, max ${warm[19]!.toFixed(2)})`,
    );
    expect(median).toBeGreaterThan(0);
  }, 60_000);
});
