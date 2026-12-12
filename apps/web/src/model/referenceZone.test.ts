/**
 * ADR-0019 items 2–3: the reference day belongs to the viewer's zone
 * (`referenceZone`), and share links keep ADR-0011's `at` format while
 * converting on write and read. Asserted on real times from the pinned tz
 * provider.
 */

import { describe, expect, it } from 'vitest';
import { isoToMs } from '@time-finder/contracts';
import { answerLine } from './answer';
import { resolveRefDay } from './day';
import { buildShareQuery, parseShareLink } from './shareLink';
import type { ModelInput } from './types';
import { provider, zoneNames } from '../services';

/** London + Tokyo meeting planned from New York on 2026-12-14 (EST). */
const STATE: ModelInput = {
  zones: [
    { id: 'lon', timeZone: 'Europe/London', via: 'search' },
    { id: 'tyo', timeZone: 'Asia/Tokyo', via: 'search' },
  ],
  date: '2026-12-14',
  durationMinutes: 30,
  referenceZone: 'America/New_York',
};

describe('resolveRefDay with a referenceZone', () => {
  it('anchors the day on the viewer zone, not zones[0]', () => {
    const resolved = resolveRefDay(STATE, provider);
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) throw new Error('unreachable');
    expect(resolved.day.anchorZone).toBe('America/New_York');
    // 2026-12-14 00:00 EST = 05:00Z; a 24-hour day in December.
    expect(resolved.day.startMs).toBe(isoToMs('2026-12-14T05:00:00Z'));
    expect(resolved.day.endMs).toBe(isoToMs('2026-12-15T05:00:00Z'));
    expect(resolved.day.slots).toBe(96);
  });

  it('resolves the day with zero zones when referenceZone is given', () => {
    const resolved = resolveRefDay({ ...STATE, zones: [] }, provider);
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) throw new Error('unreachable');
    expect(resolved.day.startMs).toBe(isoToMs('2026-12-14T05:00:00Z'));
  });

  it('still reports no_zones without a referenceZone', () => {
    const resolved = resolveRefDay({ ...STATE, zones: [], referenceZone: undefined }, provider);
    expect(resolved.ok).toBe(false);
    if (resolved.ok) throw new Error('unreachable');
    expect(resolved.issue.code).toBe('no_zones');
  });

  it('keeps zones[0] as the anchor when referenceZone is absent', () => {
    const resolved = resolveRefDay({ ...STATE, referenceZone: undefined }, provider);
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) throw new Error('unreachable');
    expect(resolved.day.anchorZone).toBe('Europe/London');
    expect(resolved.day.startMs).toBe(isoToMs('2026-12-14T00:00:00Z'));
  });
});

describe('answerLine with a referenceZone', () => {
  it('codes the answer in the reference zone (EST, not GMT)', () => {
    // Slot 24 = 11:00Z = 06:00 EST = 11:00 London = 20:00 Tokyo (both awake).
    const res = answerLine(STATE, 24, provider, zoneNames);
    expect(res.kind).toBe('rated');
    if (res.kind !== 'rated') throw new Error(`expected rated, got ${JSON.stringify(res)}`);
    expect(res.code).toBe('EST');
  });
});

describe('share links with a referenceZone (ADR-0011 format kept)', () => {
  const INPUT = {
    zones: ['Europe/London', 'Asia/Tokyo'],
    date: '2026-12-14',
    durationMinutes: 30,
    startMinute: 600, // 10:00 EST = 15:00Z
    referenceZone: 'America/New_York',
  };

  it('writes at= as the wall time in the link first zone (London)', () => {
    const query = buildShareQuery(INPUT, { tz: provider });
    expect(query).toContain('at=15:00');
  });

  it('round-trips startMinute and date in the viewer zone', () => {
    const query = buildShareQuery(INPUT, { tz: provider });
    const back = parseShareLink(`?${query}`, { tz: provider, referenceZone: 'America/New_York' });
    expect(back.startMinute).toBe(600);
    expect(back.date).toBe('2026-12-14');
    expect(back.startInstantMs).toBe(isoToMs('2026-12-14T15:00:00Z'));
  });

  it('re-anchors on another viewer zone: Tokyo reads 2026-12-15 00:00', () => {
    const query = buildShareQuery(INPUT, { tz: provider });
    const back = parseShareLink(`?${query}`, { tz: provider, referenceZone: 'Asia/Tokyo' });
    expect(back.date).toBe('2026-12-15');
    expect(back.startMinute).toBe(0); // 15:00Z = 00:00 JST on the 15th
    expect(back.startInstantMs).toBe(isoToMs('2026-12-14T15:00:00Z'));
  });

  it('unchanged without referenceZone: first zone stays the day owner', () => {
    const query = buildShareQuery({ ...INPUT, referenceZone: undefined }, { tz: provider });
    // London day 2026-12-14 starts 00:00Z; 600 minutes later is 10:00Z.
    expect(query).toContain('at=10:00');
    const back = parseShareLink(`?${query}`, { tz: provider });
    expect(back.date).toBe('2026-12-14');
    expect(back.startMinute).toBe(600);
    expect(back.startInstantMs).toBe(isoToMs('2026-12-14T10:00:00Z'));
  });
});
