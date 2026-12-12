import { describe, expect, it } from 'vitest';

import { buildTextSummary, type SummaryImpact, type SummaryInput } from './summary';

function impact(overrides: Partial<SummaryImpact> = {}): SummaryImpact {
  return {
    label: 'Team',
    timeZone: 'UTC',
    localStart: '2026-12-07T09:00',
    localEnd: '2026-12-07T09:15',
    startOffset: '+00:00',
    preferredMinutes: 0,
    stretchMinutes: 0,
    restMinutes: 0,
    blockedMinutes: 0,
    ...overrides,
  };
}

const SPEC_INPUT: SummaryInput = {
  title: 'Weekly sync',
  startIso: '2026-12-07T15:00:00Z',
  endIso: '2026-12-07T15:15:00Z',
  durationMinutes: 15,
  tzdb: '2026f',
  impacts: [
    impact({
      label: 'Eastern team',
      timeZone: 'America/New_York',
      localStart: '2026-12-07T10:00',
      localEnd: '2026-12-07T10:15',
      startOffset: '-05:00',
      preferredMinutes: 15,
    }),
    impact({
      label: 'Pacific team',
      timeZone: 'America/Los_Angeles',
      localStart: '2026-12-07T07:00',
      localEnd: '2026-12-07T07:15',
      startOffset: '-08:00',
      stretchMinutes: 15,
    }),
    impact({
      label: 'India team',
      timeZone: 'Asia/Kolkata',
      localStart: '2026-12-07T20:30',
      localEnd: '2026-12-07T20:45',
      startOffset: '+05:30',
      stretchMinutes: 15,
    }),
  ],
};

describe('buildTextSummary', () => {
  it('matches the golden summary for the spec example', () => {
    const expected = [
      'Meeting: Weekly sync',
      'When: 2026-12-07 15:00–15:15 UTC (15 min)',
      '- Eastern team (America/New_York): Mon 2026-12-07 10:00–10:15 (UTC-05:00) · preferred 15 min',
      '- Pacific team (America/Los_Angeles): Mon 2026-12-07 07:00–07:15 (UTC-08:00) · stretch 15 min',
      '- India team (Asia/Kolkata): Mon 2026-12-07 20:30–20:45 (UTC+05:30) · stretch 15 min',
      'Times based on stated working hours, not calendar availability. tzdb 2026f.',
    ].join('\n');

    expect(buildTextSummary(SPEC_INPUT)).toBe(expected);
  });

  it('keeps the UTC-first When line when no viewer is given', () => {
    const out = buildTextSummary(SPEC_INPUT);
    expect(out.split('\n')[1]).toBe('When: 2026-12-07 15:00–15:15 UTC (15 min)');
  });

  it('leads with the viewer zone when a viewer is given', () => {
    const out = buildTextSummary({
      title: 'Weekly sync',
      startIso: '2026-12-14T15:00:00Z',
      endIso: '2026-12-14T15:30:00Z',
      durationMinutes: 30,
      tzdb: '2026f',
      impacts: [],
      viewer: { code: 'EST', localStart: '2026-12-14T10:00', localEnd: '2026-12-14T10:30' },
    });
    expect(out.split('\n')[1]).toBe(
      'When: Mon 2026-12-14 10:00–10:30 EST (15:00–15:30 UTC, 30 min)',
    );
  });

  it('shows the local end date when the meeting crosses viewer midnight', () => {
    const out = buildTextSummary({
      ...SPEC_INPUT,
      viewer: { code: 'IST', localStart: '2026-12-07T23:50', localEnd: '2026-12-08T00:05' },
    });
    expect(out.split('\n')[1]).toBe(
      'When: Mon 2026-12-07 23:50–2026-12-08 00:05 IST (15:00–15:15 UTC, 15 min)',
    );
  });

  it('rejects a malformed viewer timestamp with RangeError', () => {
    expect(() =>
      buildTextSummary({
        ...SPEC_INPUT,
        viewer: { code: 'EST', localStart: '2026-12-07', localEnd: 'x' },
      }),
    ).toThrow(RangeError);
  });

  it('computes the weekday from the local date (Sakamoto, no Date methods)', () => {
    // 2026-12-07 is a Monday; 2026-12-06 a Sunday; 2026-01-01 a Thursday.
    const out = buildTextSummary({
      ...SPEC_INPUT,
      impacts: [
        impact({ localStart: '2026-12-06T09:00', localEnd: '2026-12-06T09:15' }),
        impact({ label: 'X2', localStart: '2026-01-01T09:00', localEnd: '2026-01-01T09:15' }),
      ],
    });
    expect(out).toContain('Sun 2026-12-06 09:00–09:15');
    expect(out).toContain('Thu 2026-01-01 09:00–09:15');
  });

  it('shows the end date when the meeting crosses local midnight', () => {
    const out = buildTextSummary({
      ...SPEC_INPUT,
      impacts: [
        impact({
          label: 'Late team',
          localStart: '2026-12-07T23:50',
          localEnd: '2026-12-08T00:05',
          startOffset: '+00:00',
          restMinutes: 15,
        }),
      ],
    });
    expect(out).toContain(
      '- Late team (UTC): Mon 2026-12-07 23:50–2026-12-08 00:05 (UTC+00:00) · rest 15 min',
    );
  });

  it('omits zero categories and lists non-zero ones in canonical order', () => {
    const out = buildTextSummary({
      ...SPEC_INPUT,
      impacts: [
        impact({ blockedMinutes: 30, restMinutes: 5, preferredMinutes: 10 }),
        // All categories zero: no '·' suffix at all.
        impact({ label: 'Quiet team' }),
      ],
    });
    expect(out).toContain(
      '- Team (UTC): Mon 2026-12-07 09:00–09:15 (UTC+00:00) · preferred 10 min, rest 5 min, blocked 30 min',
    );
    expect(out).toContain('- Quiet team (UTC): Mon 2026-12-07 09:00–09:15 (UTC+00:00)\n');
  });

  it('renders an optional note before the footer', () => {
    const out = buildTextSummary({ ...SPEC_INPUT, note: 'Please bring the deck.' });
    const lines = out.split('\n');
    expect(lines.at(-2)).toBe('Please bring the deck.');
    expect(lines.at(-1)).toBe(
      'Times based on stated working hours, not calendar availability. tzdb 2026f.',
    );
  });

  it('labels are output verbatim (plain text, no HTML)', () => {
    const out = buildTextSummary({
      ...SPEC_INPUT,
      impacts: [impact({ label: 'A & B <b>team</b>', preferredMinutes: 15 })],
    });
    expect(out).toContain('- A & B <b>team</b> (UTC):');
  });

  it('rejects malformed local timestamps with RangeError', () => {
    expect(() =>
      buildTextSummary({ ...SPEC_INPUT, impacts: [impact({ localStart: '2026-12-07 09:00' })] }),
    ).toThrow(RangeError);
    expect(() => buildTextSummary({ ...SPEC_INPUT, startIso: 'not-an-instant' })).toThrow(
      RangeError,
    );
  });
});
