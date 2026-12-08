import { type ErrorCode } from '@time-finder/contracts';
import { TzRangeError, TzSkippedDateError, TzZoneError } from '@time-finder/timezones';

/**
 * Engine-level error carrying a stable {@link ErrorCode} from contracts.
 * Thrown for invalid input (zod failure -> 'invalid_input' with issues),
 * unknown zones ('invalid_time_zone'), instants outside the provider's
 * supported range ('out_of_supported_range') and work above
 * LIMITS.maxEvaluations ('work_limit_exceeded').
 */
export class EngineError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'EngineError';
  }
}

/** Structural type for a zod schema (avoids importing zod directly; zod is
 *  a dependency of contracts, not of core). */
interface Parsable<S> {
  safeParse(
    value: unknown,
  ): { success: true; data: S } | { success: false; error: { issues: readonly unknown[] } };
}

/** Parse input with a contracts zod schema; throws EngineError
 *  'invalid_input' carrying the zod issues on failure. */
export function parseInput<S>(schema: Parsable<S>, value: unknown, label: string): S {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new EngineError('invalid_input', `${label}: invalid input`, {
      issues: result.error.issues,
    });
  }
  return result.data;
}

/** Map a TzProvider error to the matching EngineError code, or null when the
 *  error is not a TzError (callers rethrow nulls). */
export function mapTzError(error: unknown): EngineError | null {
  if (error instanceof TzZoneError) {
    return new EngineError('invalid_time_zone', error.message, { code: error.code });
  }
  if (error instanceof TzRangeError) {
    return new EngineError('out_of_supported_range', error.message, { code: error.code });
  }
  if (error instanceof TzSkippedDateError) {
    return new EngineError('invalid_input', error.message, { code: error.code });
  }
  return null;
}

/** Run `fn`, translating TzProvider errors into EngineError. */
export function guardTz<T>(fn: () => T): T {
  try {
    return fn();
  } catch (error) {
    const mapped = mapTzError(error);
    if (mapped) throw mapped;
    throw error;
  }
}
