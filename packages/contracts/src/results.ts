import { LIMITS, type Limits } from './limits';
import { IsoInstantSchema, LocalDateSchema, TimeZoneIdSchema } from './time';
import { z } from 'zod';

/**
 * Result shapes returned by core and surfaced by MCP/web.
 * (docs/SCHEDULER_SPEC.md "Contracts", docs/ARCHITECTURE.md.)
 *
 * Local wall-clock fields come from the pinned TzProvider and are formatted
 * as `YYYY-MM-DDTHH:mm` / offsets as `+HH:MM`/`-HH:MM`; they are display
 * data, never authoritative inputs.
 */

const LOCAL_DATETIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const OFFSET_RE = /^[+-]\d{2}:\d{2}$/;
const LOCAL_TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const NON_NEGATIVE_MINUTES = z.number().int().min(0);

/** Per-profile local view of one candidate interval. */
export const ProfileImpactSchema = z.object({
  profileId: z.string().min(1).max(LIMITS.maxIdLength),
  timeZone: TimeZoneIdSchema,
  localStart: z.string().regex(LOCAL_DATETIME_RE, 'must be YYYY-MM-DDTHH:mm'),
  localEnd: z.string().regex(LOCAL_DATETIME_RE, 'must be YYYY-MM-DDTHH:mm'),
  startOffset: z.string().regex(OFFSET_RE, 'must be an offset like +05:30'),
  endOffset: z.string().regex(OFFSET_RE, 'must be an offset like +05:30'),
  preferredMinutes: NON_NEGATIVE_MINUTES,
  stretchMinutes: NON_NEGATIVE_MINUTES,
  restMinutes: NON_NEGATIVE_MINUTES,
  blockedMinutes: NON_NEGATIVE_MINUTES,
  /** Elapsed minutes outside the preferred window; null when not applicable. */
  minutesBeforePreferred: z.number().int().nullable(),
  minutesAfterPreferred: z.number().int().nullable(),
});

export type ProfileImpact = z.infer<typeof ProfileImpactSchema>;

/** Aggregate ranking metrics over all profiles for one candidate. */
export const CandidateMetricsSchema = z.object({
  preferredMinutes: NON_NEGATIVE_MINUTES,
  stretchMinutes: NON_NEGATIVE_MINUTES,
  restMinutes: NON_NEGATIVE_MINUTES,
  blockedMinutes: NON_NEGATIVE_MINUTES,
  maxStretchMinutes: NON_NEGATIVE_MINUTES,
});

export type CandidateMetrics = z.infer<typeof CandidateMetricsSchema>;

/** Stable explanation codes (docs/ARCHITECTURE.md "packages/contracts"). */
export const EXPLANATION_CODES = [
  'all_preferred',
  'some_stretch',
  'includes_rest',
  'blocked',
  'crosses_local_midnight',
  'crosses_dst_transition',
  'tie_best_fit',
  'tie_most_disrupted',
] as const;

export type ExplanationCode = (typeof EXPLANATION_CODES)[number];

export const CandidateSchema = z.object({
  start: IsoInstantSchema,
  end: IsoInstantSchema,
  eligible: z.boolean(),
  metrics: CandidateMetricsSchema,
  impacts: z.array(ProfileImpactSchema),
  bestFitIds: z.array(z.string()),
  mostDisruptedIds: z.array(z.string()),
  explanationCodes: z.array(z.enum(EXPLANATION_CODES)),
});

export type Candidate = z.infer<typeof CandidateSchema>;

export const VersionsSchema = z.object({
  engine: z.string(),
  schema: z.string(),
  ranking: z.string(),
  tzdb: z.string(),
});

export type Versions = z.infer<typeof VersionsSchema>;

/**
 * `status` stays `ok` when eligible candidates exist but none is fully
 * preferred (that is the `no_preferred_overlap` warning). `no_eligible_slots`
 * means no eligible candidate exists; `reasons` summarises why.
 */
export const FindResultSchema = z.object({
  status: z.enum(['ok', 'no_eligible_slots']),
  candidates: z.array(CandidateSchema).max(LIMITS.maxResults),
  evaluatedCount: z.number().int().min(0),
  versions: VersionsSchema,
  warnings: z.array(z.string()),
  reasons: z
    .array(
      z.object({
        code: z.string(),
        count: z.number().int().min(0),
      }),
    )
    .optional(),
});

export type FindResult = z.infer<typeof FindResultSchema>;

export const EvaluateResultSchema = z.object({
  candidate: CandidateSchema,
  versions: VersionsSchema,
  warnings: z.array(z.string()),
});

export type EvaluateResult = z.infer<typeof EvaluateResultSchema>;

export const ConvertResultSchema = z.object({
  instant: IsoInstantSchema,
  results: z.array(
    z.object({
      timeZone: TimeZoneIdSchema,
      localDate: LocalDateSchema,
      localTime: z.string().regex(LOCAL_TIME_RE, 'must be HH:mm'),
      offset: z.string().regex(OFFSET_RE, 'must be an offset like +05:30'),
      isoWeekday: z.number().int().min(1).max(7),
    }),
  ),
  versions: VersionsSchema,
});

export type ConvertResult = z.infer<typeof ConvertResultSchema>;

/**
 * Schema mirroring the `LIMITS` constant (exact literal values), so
 * `get_metadata` output is itself validated against the same numbers.
 */
const LIMITS_SCHEMA = z.object(
  Object.fromEntries(
    Object.entries(LIMITS).map(([key, value]) => [
      key,
      typeof value === 'number' ? z.literal(value) : z.array(z.number()),
    ]),
  ),
) as unknown as z.ZodType<Limits>;

export const MetadataSchema = z.object({
  versions: VersionsSchema,
  supportedRange: z.object({
    /** Epoch milliseconds; matches TzProvider.supportedRange. */
    start: z.number().int(),
    end: z.number().int(),
  }),
  limits: LIMITS_SCHEMA,
});

export type Metadata = z.infer<typeof MetadataSchema>;
