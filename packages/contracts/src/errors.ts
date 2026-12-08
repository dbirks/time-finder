/**
 * Stable machine-readable error codes shared by core, MCP and web.
 * Display-friendly messages are produced separately by each surface;
 * these codes are the contract.
 */
export const ERROR_CODES = [
  'invalid_input',
  'invalid_time_zone',
  'invalid_instant',
  'invalid_range',
  'range_too_large',
  'too_many_profiles',
  'duplicate_profile_id',
  'too_many_windows',
  'invalid_window',
  'preferred_not_within_acceptable',
  'out_of_supported_range',
  'work_limit_exceeded',
  'unsupported_schema_version',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

/**
 * Error carrying a stable {@link ErrorCode}. Thrown by core/engine code and
 * mapped to MCP error responses; never relies on message text for logic.
 */
export class ContractError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ContractError';
  }
}
