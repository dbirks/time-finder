import { describe, expect, it } from 'vitest';
import type { Candidate } from '@time-finder/contracts';
import { buildTextSummary } from '@time-finder/core';

import { summaryInput } from './export';
import type { ModelInput } from './types';
import { provider, zoneNames } from '../services';

/** A candidate at 2026-12-14T15:00:00Z..15:30:00Z with no impacts. */
const CANDIDATE: Candidate = {
  start: '2026-12-14T15:00:00Z',
  end: '2026-12-14T15:30:00Z',
  eligible: true,
  metrics: {
    preferredMinutes: 0,
    stretchMinutes: 0,
    restMinutes: 0,
    blockedMinutes: 0,
    maxStretchMinutes: 0,
  },
  impacts: [],
  bestFitIds: [],
  mostDisruptedIds: [],
  explanationCodes: [],
};

const LONDON_TOKYO: ModelInput = {
  zones: [
    { id: 'lon', timeZone: 'Europe/London', via: 'search' },
    { id: 'tyo', timeZone: 'Asia/Tokyo', via: 'search' },
  ],
  date: '2026-12-14',
  durationMinutes: 30,
};

describe('summaryInput viewer (ADR-0019 item 2)', () => {
  it('leads the When line with the viewer zone and its code', () => {
    const input = summaryInput(
      CANDIDATE,
      { ...LONDON_TOKYO, referenceZone: 'America/New_York' },
      provider,
      zoneNames,
    );
    expect(input.viewer).toEqual({
      code: 'EST',
      localStart: '2026-12-14T10:00',
      localEnd: '2026-12-14T10:30',
    });
    const when = buildTextSummary(input).split('\n')[1]!;
    expect(when.startsWith('When: Mon 2026-12-14 10:00–10:30 EST')).toBe(true);
    expect(when).toBe('When: Mon 2026-12-14 10:00–10:30 EST (15:00–15:30 UTC, 30 min)');
  });

  it('omits viewer entirely when referenceZone is unset', () => {
    const input = summaryInput(CANDIDATE, LONDON_TOKYO, provider, zoneNames);
    expect(input.viewer).toBeUndefined();
    expect(buildTextSummary(input).split('\n')[1]).toBe(
      'When: 2026-12-14 15:00–15:30 UTC (30 min)',
    );
  });

  it('uses the viewer zone even when it is not one of the meeting zones', () => {
    // 15:00Z is the next civil day in Tokyo; the end date is shown.
    const input = summaryInput(
      CANDIDATE,
      { ...LONDON_TOKYO, referenceZone: 'Asia/Tokyo' },
      provider,
      zoneNames,
    );
    expect(input.viewer).toEqual({
      code: 'JST',
      localStart: '2026-12-15T00:00',
      localEnd: '2026-12-15T00:30',
    });
    const when = buildTextSummary(input).split('\n')[1]!;
    expect(when).toBe('When: Tue 2026-12-15 00:00–00:30 JST (15:00–15:30 UTC, 30 min)');
  });
});
