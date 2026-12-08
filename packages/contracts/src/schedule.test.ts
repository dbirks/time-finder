import { LIMITS } from './limits';
import { ProfileSchema, WindowSchema } from './schedule';
import type { Profile } from './schedule';
import { describe, expect, it } from 'vitest';

/** Mon–Fri 09:00–17:00 preferred, 07:00–21:00 acceptable (SCHEDULER_SPEC). */
function workWeek(): Profile['weekly'] {
  return [1, 2, 3, 4, 5].map((weekday) => ({
    weekday,
    preferred: [{ startMinute: 9 * 60, endMinute: 17 * 60, endDayOffset: 0 as const }],
    acceptable: [{ startMinute: 7 * 60, endMinute: 21 * 60, endDayOffset: 0 as const }],
  }));
}

function validProfile(id: string, timeZone: string): Profile {
  return { id, timeZone, weekly: workWeek() };
}

function firstIssueMessage(result: { error?: { issues: { message: string }[] } }): string {
  return result.error?.issues[0]?.message ?? '';
}

describe('Window', () => {
  it('accepts normal and cross-midnight windows', () => {
    expect(
      WindowSchema.safeParse({ startMinute: 540, endMinute: 1020, endDayOffset: 0 }).success,
    ).toBe(true);
    // 22:00 -> 02:00 next day
    expect(
      WindowSchema.safeParse({ startMinute: 1320, endMinute: 120, endDayOffset: 1 }).success,
    ).toBe(true);
    // explicit all-day: 00:00 to next-day 00:00
    expect(WindowSchema.safeParse({ startMinute: 0, endMinute: 0, endDayOffset: 1 }).success).toBe(
      true,
    );
  });

  it('rejects empty windows with message "empty window"', () => {
    const empty = WindowSchema.safeParse({ startMinute: 540, endMinute: 540, endDayOffset: 0 });
    expect(empty.success).toBe(false);
    expect(firstIssueMessage(empty)).toBe('empty window');
    const reversed = WindowSchema.safeParse({ startMinute: 1020, endMinute: 540, endDayOffset: 0 });
    expect(firstIssueMessage(reversed)).toBe('empty window');
    // offset 1 with equal non-zero minutes is not all-day -> empty
    const sameDay = WindowSchema.safeParse({ startMinute: 600, endMinute: 600, endDayOffset: 1 });
    expect(firstIssueMessage(sameDay)).toBe('empty window');
    // offset 1 with end after start would run past the next day
    const overrun = WindowSchema.safeParse({ startMinute: 120, endMinute: 300, endDayOffset: 1 });
    expect(firstIssueMessage(overrun)).toBe('empty window');
  });
});

describe('Profile', () => {
  it('parses the SCHEDULER_SPEC example (LA/NY/Kolkata work week)', () => {
    const la = { ...validProfile('la', 'America/Los_Angeles'), label: 'Los Angeles' };
    const ny = validProfile('ny', 'America/New_York');
    const kol = validProfile('kol', 'Asia/Kolkata');
    for (const p of [la, ny, kol]) {
      expect(ProfileSchema.safeParse(p).success).toBe(true);
    }
  });

  it('rejects a window problem with a clear path', () => {
    const p = validProfile('a', 'UTC');
    p.weekly[0]!.preferred[0] = { startMinute: 600, endMinute: 600, endDayOffset: 0 };
    const r = ProfileSchema.safeParse(p);
    expect(r.success).toBe(false);
    if (!r.success) {
      const issue = r.error.issues[0]!;
      expect(issue.path).toEqual(['weekly', 0, 'preferred', 0]);
      expect(issue.message).toBe('empty window');
    }
  });

  it('rejects duplicate profile-relevant structures', () => {
    const dupWeekday = { ...validProfile('a', 'UTC'), weekly: [...workWeek(), workWeek()[4]!] };
    const r1 = ProfileSchema.safeParse(dupWeekday);
    expect(r1.success).toBe(false);
    if (!r1.success) expect(r1.error.issues[0]!.path).toEqual(['weekly']);

    const base = validProfile('a', 'UTC');
    const dupOverride = {
      ...base,
      overrides: [
        { date: '2026-12-07', preferred: [], acceptable: [] },
        { date: '2026-12-07', preferred: [], acceptable: [] },
      ],
    };
    const r2 = ProfileSchema.safeParse(dupOverride);
    expect(r2.success).toBe(false);
    if (!r2.success) expect(r2.error.issues[0]!.path).toEqual(['overrides']);
  });

  it('enforces id, label, headcount and window/override limits', () => {
    expect(ProfileSchema.safeParse({ ...validProfile('bad id!', 'UTC') }).success).toBe(false);
    expect(ProfileSchema.safeParse({ ...validProfile('a', 'UTC'), headcount: 0 }).success).toBe(
      false,
    );
    expect(
      ProfileSchema.safeParse({
        ...validProfile('a', 'UTC'),
        label: 'x'.repeat(LIMITS.maxLabelLength + 1),
      }).success,
    ).toBe(false);

    const many = Array.from({ length: LIMITS.maxWindowsPerDay + 1 }, () => ({
      startMinute: 0,
      endMinute: 1440,
      endDayOffset: 1 as const,
    }));
    const tooMany = {
      ...validProfile('a', 'UTC'),
      weekly: [{ weekday: 1, preferred: many, acceptable: [] }],
    };
    const r = ProfileSchema.safeParse(tooMany);
    expect(r.success).toBe(false);

    const manyOverrides = Array.from({ length: LIMITS.maxOverrides + 1 }, (_, i) => ({
      date: `2027-01-${String(i + 1).padStart(2, '0')}`,
      preferred: [],
      acceptable: [],
    }));
    expect(
      ProfileSchema.safeParse({ ...validProfile('a', 'UTC'), overrides: manyOverrides }).success,
    ).toBe(false);
  });

  it('rejects bad location fields', () => {
    expect(
      ProfileSchema.safeParse({
        ...validProfile('a', 'UTC'),
        location: { latitude: 91, longitude: 0 },
      }).success,
    ).toBe(false);
    expect(
      ProfileSchema.safeParse({
        ...validProfile('a', 'UTC'),
        location: { latitude: 0, longitude: 0, countryCode: 'usa' },
      }).success,
    ).toBe(false);
  });
});
