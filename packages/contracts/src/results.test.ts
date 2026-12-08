import { LIMITS } from './limits';
import {
  CandidateSchema,
  EXPLANATION_CODES,
  FindResultSchema,
  MetadataSchema,
  SCHEMA_VERSION,
} from './index';
import { describe, expect, it } from 'vitest';

const versions = { engine: '0.1.0', schema: SCHEMA_VERSION, ranking: 'fit-1', tzdb: '2026f' };

const candidate = {
  start: '2026-12-07T15:00:00Z',
  end: '2026-12-07T15:15:00Z',
  eligible: true,
  metrics: {
    preferredMinutes: 15,
    stretchMinutes: 30,
    restMinutes: 0,
    blockedMinutes: 0,
    maxStretchMinutes: 15,
  },
  impacts: [
    {
      profileId: 'ny',
      timeZone: 'America/New_York',
      localStart: '2026-12-07T10:00',
      localEnd: '2026-12-07T10:15',
      startOffset: '-05:00',
      endOffset: '-05:00',
      preferredMinutes: 15,
      stretchMinutes: 0,
      restMinutes: 0,
      blockedMinutes: 0,
      minutesBeforePreferred: 0,
      minutesAfterPreferred: 0,
    },
  ],
  bestFitIds: ['ny'],
  mostDisruptedIds: ['la', 'kol'],
  explanationCodes: ['all_preferred', 'tie_most_disrupted'] as const,
};

describe('result schemas', () => {
  it('parses a candidate with the spec example values', () => {
    expect(CandidateSchema.safeParse(candidate).success).toBe(true);
  });

  it('parses a FindResult and enforces status/warnings/reasons', () => {
    const ok = FindResultSchema.safeParse({
      status: 'ok',
      candidates: [candidate],
      evaluatedCount: 2016,
      versions,
      warnings: ['no_preferred_overlap'],
    });
    expect(ok.success).toBe(true);

    const noSlots = FindResultSchema.safeParse({
      status: 'no_eligible_slots',
      candidates: [],
      evaluatedCount: 0,
      versions,
      warnings: [],
      reasons: [{ code: 'blocked', count: 3 }],
    });
    expect(noSlots.success).toBe(true);

    expect(FindResultSchema.safeParse({ ...ok.data, status: 'failed' }).success).toBe(false);
    expect(
      FindResultSchema.safeParse({
        ...ok.data,
        candidates: Array.from({ length: LIMITS.maxResults + 1 }, () => candidate),
      }).success,
    ).toBe(false);
  });

  it('only accepts stable explanation codes', () => {
    expect(EXPLANATION_CODES).toContain('crosses_dst_transition');
    const bad = { ...candidate, explanationCodes: ['best_time_ever'] };
    expect(CandidateSchema.safeParse(bad).success).toBe(false);
  });

  it('Metadata validates against the LIMITS constant', () => {
    const meta = MetadataSchema.safeParse({
      versions,
      supportedRange: { start: 0, end: 4102444800000 },
      limits: LIMITS,
    });
    expect(meta.success).toBe(true);
    const tampered = MetadataSchema.safeParse({
      versions,
      supportedRange: { start: 0, end: 1 },
      limits: { ...LIMITS, maxProfiles: 999 },
    });
    expect(tampered.success).toBe(false);
  });
});
