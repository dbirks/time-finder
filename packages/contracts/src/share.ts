import { LIMITS } from './limits';
import { ProfileSchema } from './schedule';
import { LocalDateSchema, TimeZoneIdSchema } from './time';
import type { ErrorCode } from './errors';
import { z } from 'zod';

/**
 * Share links / configuration export-import (docs/TECHNICAL_SPEC.md
 * "Privacy and state"). A share config is versioned app state: profiles,
 * reference zone, date, duration, step and rest opt-in. No secrets, no
 * calendar events, no accounts. Encoding is JSON -> UTF-8 -> base64url
 * (no padding), intended for URL fragments.
 *
 * All decodes are total: {@link decodeShare} never throws and returns a
 * discriminated result with a stable {@link ErrorCode}.
 */

export const SHARE_SCHEMA_VERSION = 1;

/** Maximum encoded share length in characters. */
export const MAX_SHARE_LENGTH = 16384;

export const ShareConfigSchema = z.object({
  schema: z.literal(SHARE_SCHEMA_VERSION),
  tzdb: z.string().min(1).max(64),
  profiles: z.array(ProfileSchema),
  referenceZone: TimeZoneIdSchema,
  date: LocalDateSchema,
  durationMinutes: z.number().int().min(LIMITS.minDurationMinutes).max(LIMITS.maxDurationMinutes),
  stepMinutes: z.union([z.literal(5), z.literal(10), z.literal(15), z.literal(30), z.literal(60)]),
  includeRest: z.boolean(),
});

export type ShareConfig = z.infer<typeof ShareConfigSchema>;

export type ShareDecodeResult =
  { ok: true; config: ShareConfig } | { ok: false; code: ErrorCode; message: string };

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function base64UrlToBytes(value: string): Uint8Array {
  const padded = value.replaceAll('-', '+').replaceAll('_', '/');
  const binary = atob(padded + '='.repeat((4 - (padded.length % 4)) % 4));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/** Encode a share config as a base64url (no padding) string. */
export function encodeShare(config: ShareConfig): string {
  const json = JSON.stringify(config);
  return bytesToBase64Url(new TextEncoder().encode(json));
}

/**
 * Decode a share string. Returns `{ok:false}` (never throws) for: oversized
 * input, bad base64url, bad JSON/UTF-8, a future schema version, or a config
 * that fails validation.
 */
export function decodeShare(encoded: string): ShareDecodeResult {
  try {
    if (typeof encoded !== 'string' || encoded.length === 0) {
      return { ok: false, code: 'invalid_input', message: 'share link is empty' };
    }
    if (encoded.length > MAX_SHARE_LENGTH) {
      return {
        ok: false,
        code: 'invalid_input',
        message: `share link exceeds ${MAX_SHARE_LENGTH} characters`,
      };
    }
    let parsed: unknown;
    try {
      const bytes = base64UrlToBytes(encoded);
      const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      parsed = JSON.parse(text);
    } catch {
      return {
        ok: false,
        code: 'invalid_input',
        message: 'share link is not valid base64url JSON',
      };
    }
    if (typeof parsed === 'object' && parsed !== null && 'schema' in parsed) {
      const schema = (parsed as { schema: unknown }).schema;
      if (typeof schema === 'number' && schema > SHARE_SCHEMA_VERSION) {
        return {
          ok: false,
          code: 'unsupported_schema_version',
          message: `share schema version ${schema} is newer than supported version ${SHARE_SCHEMA_VERSION}`,
        };
      }
    }
    const result = ShareConfigSchema.safeParse(parsed);
    if (!result.success) {
      const issue = result.error.issues[0];
      const message = issue
        ? issue.path.length > 0
          ? `invalid share config at ${issue.path.join('.')}: ${issue.message}`
          : issue.message
        : 'invalid share config';
      return { ok: false, code: 'invalid_input', message };
    }
    return { ok: true, config: result.data };
  } catch {
    return { ok: false, code: 'invalid_input', message: 'share link could not be decoded' };
  }
}
