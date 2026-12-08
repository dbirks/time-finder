import { MAX_SHARE_LENGTH, SHARE_SCHEMA_VERSION, decodeShare, encodeShare } from './share';
import type { ShareConfig } from './share';
import { describe, expect, it } from 'vitest';

const baseConfig: ShareConfig = {
  schema: SHARE_SCHEMA_VERSION,
  tzdb: '2026f',
  profiles: [
    {
      id: 'la',
      label: 'Los Angeles',
      timeZone: 'America/Los_Angeles',
      weekly: [
        {
          weekday: 1,
          preferred: [{ startMinute: 540, endMinute: 1020, endDayOffset: 0 }],
          acceptable: [{ startMinute: 420, endMinute: 1260, endDayOffset: 0 }],
        },
      ],
    },
  ],
  referenceZone: 'America/Los_Angeles',
  date: '2026-12-07',
  durationMinutes: 15,
  stepMinutes: 15,
  includeRest: false,
};

describe('encodeShare / decodeShare', () => {
  it('round-trips a config', () => {
    const encoded = encodeShare(baseConfig);
    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/); // base64url, no padding
    const decoded = decodeShare(encoded);
    expect(decoded.ok).toBe(true);
    if (decoded.ok) expect(decoded.config).toEqual(baseConfig);
  });

  it('keeps a malicious label as a plain string', () => {
    const malicious = '<img src=x onerror=alert(1)>';
    const config: ShareConfig = {
      ...baseConfig,
      profiles: [{ ...baseConfig.profiles[0]!, label: malicious }],
    };
    const decoded = decodeShare(encodeShare(config));
    expect(decoded.ok).toBe(true);
    if (decoded.ok) {
      expect(decoded.config.profiles[0]!.label).toBe(malicious);
      // Plain data only: no escaping tricks, exact string preserved.
      expect(decoded.config.profiles[0]!.label).not.toContain('<script');
    }
  });

  it('rejects oversized input', () => {
    const decoded = decodeShare('A'.repeat(MAX_SHARE_LENGTH + 1));
    expect(decoded.ok).toBe(false);
    if (!decoded.ok) expect(decoded.code).toBe('invalid_input');
  });

  it('rejects bad base64 and bad JSON without throwing', () => {
    for (const bad of ['not!base64', '###', '', 'a', 'Zm9v']) {
      const decoded = decodeShare(bad);
      expect(decoded.ok).toBe(false);
      if (!decoded.ok) expect(decoded.code).toBe('invalid_input');
    }
    // valid base64url but not JSON
    const notJson = Buffer.from('hello world').toString('base64url');
    const decoded = decodeShare(notJson);
    expect(decoded.ok).toBe(false);
    if (!decoded.ok) expect(decoded.code).toBe('invalid_input');
  });

  it('rejects future schema versions', () => {
    const future = Buffer.from(
      JSON.stringify({ ...baseConfig, schema: SHARE_SCHEMA_VERSION + 1 }),
    ).toString('base64url');
    const decoded = decodeShare(future);
    expect(decoded.ok).toBe(false);
    if (!decoded.ok) expect(decoded.code).toBe('unsupported_schema_version');
  });

  it('rejects configs that fail validation with invalid_input', () => {
    const bad = Buffer.from(JSON.stringify({ ...baseConfig, stepMinutes: 7 })).toString(
      'base64url',
    );
    const decoded = decodeShare(bad);
    expect(decoded.ok).toBe(false);
    if (!decoded.ok) {
      expect(decoded.code).toBe('invalid_input');
      expect(decoded.message).toContain('stepMinutes');
    }
  });
});
