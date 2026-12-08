/**
 * Shared numeric limits (MCP-facing, tuned by S4 benchmarks).
 * Source of truth for both runtime validation (schemas below) and
 * `get_metadata` responses. Keep in sync with docs/MCP_SPEC.md
 * "Proposed limits" and docs/ARCHITECTURE.md.
 */
export const LIMITS = {
  maxProfiles: 32,
  maxWindowsPerDay: 16,
  maxOverrides: 64,
  maxHorizonDays: 7,
  minStepMinutes: 5,
  allowedSteps: [5, 10, 15, 30, 60],
  minDurationMinutes: 1,
  maxDurationMinutes: 240,
  maxResults: 25,
  maxEvaluations: 65000,
  maxConvertZones: 20,
  maxTransitionRangeDays: 731,
  maxLabelLength: 80,
  maxIdLength: 64,
  maxRequestBytes: 65536,
} as const;

export type Limits = typeof LIMITS;
