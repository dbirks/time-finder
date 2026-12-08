import { IsoInstantSchema, LocalDateSchema, TimeZoneIdSchema, isoToMs, msToIso } from './time';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

describe('IsoInstant', () => {
  it('accepts valid UTC instants with and without seconds/millis', () => {
    for (const s of [
      '2026-12-07T15:00Z',
      '2026-12-07T15:00:00Z',
      '2026-12-07T15:00:30Z',
      '2026-12-07T15:00:30.5Z',
      '2026-12-07T15:00:30.123Z',
      '2027-03-14T10:00:00Z',
    ]) {
      expect(IsoInstantSchema.safeParse(s).success, s).toBe(true);
    }
  });

  it('rejects malformed or impossible instants', () => {
    for (const s of [
      '2026-12-07 15:00Z', // no T
      '2026-12-07T15:00', // no Z
      '2026-12-07T15:00:00', // unzoned
      '2026-12-07T24:00:00Z', // hour 24
      '2026-12-07T15:60:00Z', // minute 60
      '2026-02-30T00:00:00Z', // impossible day
      '2026-13-01T00:00:00Z', // month 13
      '2026-12-07T15:00:60Z', // second 60
      '2026-12-7T15:00:00Z', // unpadded
      '',
    ]) {
      expect(IsoInstantSchema.safeParse(s).success, s).toBe(false);
    }
  });
});

describe('isoToMs / msToIso', () => {
  it('round-trips', () => {
    const cases = [
      '2026-12-07T15:00:00Z',
      '2027-03-14T10:00:00Z',
      '2000-02-29T12:00:00Z',
      '2040-12-31T23:59:59Z',
    ];
    for (const s of cases) {
      expect(msToIso(isoToMs(s))).toBe(s);
    }
  });

  it('normalizes missing seconds to :00 and keeps non-zero millis', () => {
    expect(msToIso(isoToMs('2026-12-07T15:00Z'))).toBe('2026-12-07T15:00:00Z');
    expect(msToIso(isoToMs('2026-12-07T15:00:00.500Z'))).toBe('2026-12-07T15:00:00.500Z');
  });

  it('matches known epoch values', () => {
    expect(isoToMs('1970-01-01T00:00:00Z')).toBe(0);
    expect(isoToMs('2026-12-07T15:00:00Z')).toBe(Date.UTC(2026, 11, 7, 15, 0, 0));
  });

  it('property: msToIso(isoToMs(ms)) is exact and idempotent', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: Date.UTC(2000, 0, 1), max: Date.UTC(2041, 0, 1) - 1 }),
        (ms) => {
          const iso = msToIso(ms);
          expect(isoToMs(iso)).toBe(ms);
          expect(msToIso(isoToMs(iso))).toBe(iso);
        },
      ),
      { numRuns: 500 },
    );
  });
});

describe('LocalDate', () => {
  it('accepts real dates and rejects impossible ones', () => {
    expect(LocalDateSchema.safeParse('2026-12-07').success).toBe(true);
    expect(LocalDateSchema.safeParse('2024-02-29').success).toBe(true); // leap year
    for (const s of ['2026-02-29', '2026-04-31', '2026-13-01', '2026-12-7', '2026-12-07T00:00']) {
      expect(LocalDateSchema.safeParse(s).success, s).toBe(false);
    }
  });
});

describe('TimeZoneId', () => {
  it('accepts IANA-shaped ids and rejects others', () => {
    for (const s of ['America/Los_Angeles', 'Asia/Kolkata', 'Etc/GMT+5', 'UTC']) {
      expect(TimeZoneIdSchema.safeParse(s).success, s).toBe(true);
    }
    for (const s of ['', 'Asia/Kolkata ', 'Europe/Paris\n', 'a'.repeat(65), 'Museum/Of…']) {
      expect(TimeZoneIdSchema.safeParse(s).success, s).toBe(false);
    }
  });
});
