import { describe, expect, it } from 'vitest';

import { buildIcs } from './ics';

const CRLF = '\r\n';

const encoder = new TextEncoder();

/** Undo RFC 5545 folding (CRLF followed by a single whitespace char). */
function unfold(ics: string): string[] {
  return ics.replace(/\r\n[ \t]/g, '').split(CRLF);
}

function logicalLines(ics: string): string[] {
  const lines = unfold(ics);
  // A well-formed calendar ends with CRLF, so the last split entry is ''.
  expect(lines.at(-1)).toBe('');
  return lines.slice(0, -1);
}

const BASE = {
  uid: 'tf-20261207-weekly-sync',
  dtstampMs: Date.parse('2026-12-07T12:00:00Z'),
  startMs: Date.parse('2026-12-07T15:00:00Z'),
  endMs: Date.parse('2026-12-07T15:15:00Z'),
  title: 'Weekly sync',
};

describe('buildIcs', () => {
  it('matches the golden VCALENDAR for the spec example', () => {
    const expected =
      [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//timezone pie//EN',
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH',
        'BEGIN:VEVENT',
        'UID:tf-20261207-weekly-sync',
        'DTSTAMP:20261207T120000Z',
        'DTSTART:20261207T150000Z',
        'DTEND:20261207T151500Z',
        'SUMMARY:Weekly sync',
        'END:VEVENT',
        'END:VCALENDAR',
      ].join(CRLF) + CRLF;

    expect(buildIcs(BASE)).toBe(expected);
  });

  it('includes optional DESCRIPTION and URL when provided', () => {
    const lines = logicalLines(
      buildIcs({ ...BASE, description: 'Bring the deck', url: 'https://example.com/m/1' }),
    );
    expect(lines).toContain('DESCRIPTION:Bring the deck');
    expect(lines).toContain('URL:https://example.com/m/1');
    // URL comes after SUMMARY; no DESCRIPTION/URL otherwise.
    const plain = logicalLines(buildIcs(BASE));
    expect(plain.some((l) => l.startsWith('DESCRIPTION:'))).toBe(false);
    expect(plain.some((l) => l.startsWith('URL:'))).toBe(false);
  });

  it('escapes TEXT values per RFC 5545 §3.3.11', () => {
    const ics = buildIcs({ ...BASE, title: 'a;b,c\\d\nnext line' });
    expect(logicalLines(ics)).toContain('SUMMARY:a\\;b\\,c\\\\d\\nnext line');
  });

  it('folds a 200-char ASCII title into lines of at most 75 octets', () => {
    const title = 'x'.repeat(200);
    const ics = buildIcs({ ...BASE, title });

    const physical = ics.split(CRLF);
    expect(physical.length).toBeGreaterThan(4); // actually folded
    for (const line of physical) {
      expect(encoder.encode(line).length).toBeLessThanOrEqual(75);
    }

    // Unfolding restores the original content line.
    expect(logicalLines(ics)).toContain(`SUMMARY:${title}`);
  });

  it('never splits a multi-byte code point when folding emoji/CJK titles', () => {
    const title = '团队同步会 🎉 — Tokyo ⇄ Delhi'.repeat(12);
    const ics = buildIcs({ ...BASE, title });

    const fatalDecoder = new TextDecoder('utf-8', { fatal: true });
    for (const line of ics.split(CRLF)) {
      // A split code point would produce invalid UTF-8 bytes here.
      expect(() => fatalDecoder.decode(encoder.encode(line))).not.toThrow();
      expect(encoder.encode(line).length).toBeLessThanOrEqual(75);
    }

    expect(logicalLines(ics)).toContain(`SUMMARY:${title}`);
  });

  it('folds DESCRIPTION and URL lines too', () => {
    const ics = buildIcs({
      ...BASE,
      description: 'y'.repeat(180),
      url: `https://example.com/${'p'.repeat(160)}`,
    });
    for (const line of ics.split(CRLF)) {
      expect(encoder.encode(line).length).toBeLessThanOrEqual(75);
    }
    const lines = logicalLines(ics);
    expect(lines).toContain(`DESCRIPTION:${'y'.repeat(180)}`);
    expect(lines).toContain(`URL:https://example.com/${'p'.repeat(160)}`);
  });

  it('rejects invalid input with RangeError', () => {
    // end must be strictly after start
    expect(() => buildIcs({ ...BASE, endMs: BASE.startMs })).toThrow(RangeError);
    expect(() => buildIcs({ ...BASE, endMs: BASE.startMs - 1 })).toThrow(RangeError);
    // non-integer instants
    expect(() => buildIcs({ ...BASE, startMs: BASE.startMs + 0.5 })).toThrow(RangeError);
    expect(() => buildIcs({ ...BASE, dtstampMs: Number.NaN })).toThrow(RangeError);
    // uid rules
    expect(() => buildIcs({ ...BASE, uid: '' })).toThrow(RangeError);
    expect(() => buildIcs({ ...BASE, uid: 'has space' })).toThrow(RangeError);
    expect(() => buildIcs({ ...BASE, uid: 'bad/uid' })).toThrow(RangeError);
    expect(() => buildIcs({ ...BASE, uid: 'x'.repeat(256) })).toThrow(RangeError);
    // boundary: 255 chars and the full allowed charset are fine
    expect(() => buildIcs({ ...BASE, uid: `a@b.c_${'X'.repeat(247)}-1` })).not.toThrow();
  });

  it('does not access the wall clock: same input yields same output', () => {
    expect(buildIcs(BASE)).toBe(buildIcs(BASE));
  });
});
