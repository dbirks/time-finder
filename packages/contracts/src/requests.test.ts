import { LIMITS } from './limits';
import type { FindRequestInput } from './requests';
import {
  ConvertRequestSchema,
  EvaluateRequestSchema,
  FindRequestSchema,
  ListTimezonesRequestSchema,
  ProfileArraySchema,
  TransitionsRequestSchema,
} from './requests';
import type { Profile } from './schedule';
import { describe, expect, it } from 'vitest';

function workWeek(): Profile['weekly'] {
  return [1, 2, 3, 4, 5].map((weekday) => ({
    weekday,
    preferred: [{ startMinute: 9 * 60, endMinute: 17 * 60, endDayOffset: 0 as const }],
    acceptable: [{ startMinute: 7 * 60, endMinute: 21 * 60, endDayOffset: 0 as const }],
  }));
}

function profile(id: string, timeZone: string): Profile {
  return { id, timeZone, weekly: workWeek() };
}

const LA = profile('la', 'America/Los_Angeles');
const NY = profile('ny', 'America/New_York');
const KOL = profile('kol', 'Asia/Kolkata');

function findRequest(overrides: Record<string, unknown> = {}) {
  return {
    profiles: [LA, NY, KOL],
    searchStart: '2026-12-07T00:00:00Z',
    searchEnd: '2026-12-08T00:00:00Z',
    durationMinutes: 15,
    stepMinutes: 15,
    ...overrides,
  };
}

function issueAt(
  result: { error?: { issues: { path: PropertyKey[]; message: string }[] } | undefined },
  index = 0,
) {
  const issue = result.error?.issues[index];
  return { path: issue?.path ?? [], message: issue?.message ?? '' };
}

describe('FindRequest', () => {
  it('parses the spec example and applies defaults', () => {
    const r = FindRequestSchema.safeParse(findRequest());
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.includeRest).toBe(false);
      expect(r.data.limit).toBe(10);
    }
  });

  it('rejects duplicate profile ids with a clear path', () => {
    const r = ProfileArraySchema.safeParse([LA, { ...NY, id: 'la' }]);
    expect(r.success).toBe(false);
    expect(issueAt(r).path).toEqual([1, 'id']);
    expect(issueAt(r).message).toContain('duplicate profile id');
  });

  it('rejects 33 profiles', () => {
    const many = Array.from({ length: LIMITS.maxProfiles + 1 }, (_, i) => profile(`p${i}`, 'UTC'));
    expect(FindRequestSchema.safeParse(findRequest({ profiles: many })).success).toBe(false);
    expect(ProfileArraySchema.safeParse([]).success).toBe(false);
  });

  it('rejects ranges over 7 days (7d+1min) but accepts exactly 7 days', () => {
    const over = findRequest({
      searchStart: '2026-12-01T00:00:00Z',
      searchEnd: '2026-12-08T00:01:00Z',
    });
    const r = FindRequestSchema.safeParse(over);
    expect(r.success).toBe(false);
    expect(issueAt(r).path).toEqual(['searchEnd']);
    expect(
      FindRequestSchema.safeParse(
        findRequest({ searchStart: '2026-12-01T00:00:00Z', searchEnd: '2026-12-08T00:00:00Z' }),
      ).success,
    ).toBe(true);
  });

  it('rejects end <= start and duration longer than the range', () => {
    const reversed = FindRequestSchema.safeParse(
      findRequest({ searchStart: '2026-12-08T00:00:00Z', searchEnd: '2026-12-07T00:00:00Z' }),
    );
    expect(reversed.success).toBe(false);
    expect(issueAt(reversed).path).toEqual(['searchEnd']);

    const tooLong = FindRequestSchema.safeParse(
      findRequest({
        searchEnd: '2026-12-07T03:00:00Z',
        durationMinutes: LIMITS.maxDurationMinutes,
      }),
    );
    expect(tooLong.success).toBe(false);
    expect(issueAt(tooLong).path).toEqual(['durationMinutes']);
  });

  it('rejects disallowed steps and durations', () => {
    expect(FindRequestSchema.safeParse(findRequest({ stepMinutes: 7 })).success).toBe(false);
    expect(FindRequestSchema.safeParse(findRequest({ stepMinutes: 20 })).success).toBe(false);
    expect(FindRequestSchema.safeParse(findRequest({ durationMinutes: 0 })).success).toBe(false);
    expect(FindRequestSchema.safeParse(findRequest({ durationMinutes: 241 })).success).toBe(false);
    expect(FindRequestSchema.safeParse(findRequest({ limit: 26 })).success).toBe(false);
  });

  it('exposes FindRequestInput with optional defaulted fields', () => {
    // Type-level check: input allows omitting includeRest/limit.
    const input: FindRequestInput = { profiles: [LA, NY, KOL] } as FindRequestInput;
    expect(input.profiles?.length).toBe(3);
    expect(input.includeRest).toBeUndefined();
  });
});

describe('other request schemas', () => {
  it('EvaluateRequest parses with defaults', () => {
    const r = EvaluateRequestSchema.safeParse({
      profiles: [LA, NY],
      start: '2026-12-07T15:00:00Z',
      durationMinutes: 15,
    });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.includeRest).toBe(false);
  });

  it('ConvertRequest bounds the zone list', () => {
    const zones = Array.from({ length: LIMITS.maxConvertZones + 1 }, (_, i) => `Zones/Zone${i}`);
    expect(
      ConvertRequestSchema.safeParse({ instant: '2026-12-07T15:00:00Z', timeZones: zones }).success,
    ).toBe(false);
    expect(
      ConvertRequestSchema.safeParse({ instant: '2026-12-07T15:00:00Z', timeZones: ['UTC'] })
        .success,
    ).toBe(true);
  });

  it('ListTimezonesRequest bounds query and limit', () => {
    expect(ListTimezonesRequestSchema.safeParse({}).success).toBe(true);
    expect(ListTimezonesRequestSchema.safeParse({ query: 'x'.repeat(65) }).success).toBe(false);
    expect(ListTimezonesRequestSchema.safeParse({ limit: 101 }).success).toBe(false);
  });

  it('TransitionsRequest bounds the range to 731 days', () => {
    const ok = TransitionsRequestSchema.safeParse({
      timeZone: 'America/New_York',
      start: '2025-01-01T00:00:00Z',
      end: '2026-12-31T00:00:00Z',
    });
    expect(ok.success).toBe(true);
    const over = TransitionsRequestSchema.safeParse({
      timeZone: 'America/New_York',
      start: '2024-01-01T00:00:00Z',
      end: '2026-01-02T00:00:00Z',
    });
    expect(over.success).toBe(false);
    expect(issueAt(over).path).toEqual(['end']);
  });
});
