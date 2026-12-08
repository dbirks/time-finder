import { LIMITS } from './limits';
import { ProfileSchema } from './schedule';
import { IsoInstantSchema, TimeZoneIdSchema, isoToMs } from './time';
import { z } from 'zod';

/**
 * Tool request schemas (docs/MCP_SPEC.md "Tools", docs/ARCHITECTURE.md
 * "packages/contracts"). Requests carry explicit UTC instants; no hidden
 * "now" is accepted anywhere.
 */

/** 1..32 profiles with unique ids; rejects duplicates with a clear path. */
export const ProfileArraySchema = z
  .array(ProfileSchema)
  .min(1, 'at least one profile is required')
  .max(LIMITS.maxProfiles, `too many profiles (max ${LIMITS.maxProfiles})`)
  .superRefine((profiles, ctx) => {
    const seen = new Set<string>();
    profiles.forEach((p, i) => {
      if (seen.has(p.id)) {
        ctx.addIssue({
          code: 'custom',
          path: [i, 'id'],
          message: `duplicate profile id: ${p.id}`,
        });
      }
      seen.add(p.id);
    });
  });

const StepMinutesSchema = z.union(LIMITS.allowedSteps.map((m) => z.literal(m)));

const DAY_MS = 24 * 60 * 60 * 1000;

/** Exact epoch-ms for a format-validated instant; null if unparseable. */
function safeIsoToMs(value: string): number | null {
  try {
    return isoToMs(value);
  } catch {
    return null; // IsoInstantSchema flags it; skip cross-field refinement.
  }
}

export const FindRequestSchema = z
  .object({
    profiles: ProfileArraySchema,
    searchStart: IsoInstantSchema,
    searchEnd: IsoInstantSchema,
    durationMinutes: z.number().int().min(LIMITS.minDurationMinutes).max(LIMITS.maxDurationMinutes),
    stepMinutes: StepMinutesSchema,
    includeRest: z.boolean().default(false),
    limit: z.number().int().min(1).max(LIMITS.maxResults).default(10),
  })
  .superRefine((req, ctx) => {
    const start = safeIsoToMs(req.searchStart);
    const end = safeIsoToMs(req.searchEnd);
    if (start === null || end === null) return; // schema refine already flags
    if (end <= start) {
      ctx.addIssue({
        code: 'custom',
        path: ['searchEnd'],
        message: 'searchEnd must be after searchStart',
      });
      return;
    }
    const horizonMs = LIMITS.maxHorizonDays * DAY_MS;
    if (end - start > horizonMs) {
      ctx.addIssue({
        code: 'custom',
        path: ['searchEnd'],
        message: `search range must not exceed ${LIMITS.maxHorizonDays} days`,
      });
    }
    if (req.durationMinutes * 60_000 > end - start) {
      ctx.addIssue({
        code: 'custom',
        path: ['durationMinutes'],
        message: 'durationMinutes must fit within the search range',
      });
    }
  });

/** Parsed input type for requests with defaults (includeRest, limit, ...). */
export type FindRequestInput = z.input<typeof FindRequestSchema>;
export type FindRequest = z.output<typeof FindRequestSchema>;

export const EvaluateRequestSchema = z.object({
  profiles: ProfileArraySchema,
  start: IsoInstantSchema,
  durationMinutes: z.number().int().min(LIMITS.minDurationMinutes).max(LIMITS.maxDurationMinutes),
  includeRest: z.boolean().default(false),
});

export type EvaluateRequestInput = z.input<typeof EvaluateRequestSchema>;
export type EvaluateRequest = z.output<typeof EvaluateRequestSchema>;

export const ConvertRequestSchema = z.object({
  instant: IsoInstantSchema,
  timeZones: z
    .array(TimeZoneIdSchema)
    .min(1)
    .max(LIMITS.maxConvertZones, `too many zones (max ${LIMITS.maxConvertZones})`),
});

export type ConvertRequest = z.infer<typeof ConvertRequestSchema>;

export const ListTimezonesRequestSchema = z.object({
  query: z.string().max(64).optional(),
  limit: z.number().int().min(1).max(100).default(25),
});

export type ListTimezonesRequestInput = z.input<typeof ListTimezonesRequestSchema>;
export type ListTimezonesRequest = z.output<typeof ListTimezonesRequestSchema>;

const DAY_RANGE_MS = LIMITS.maxTransitionRangeDays * DAY_MS;

export const TransitionsRequestSchema = z
  .object({
    timeZone: TimeZoneIdSchema,
    start: IsoInstantSchema,
    end: IsoInstantSchema,
  })
  .superRefine((req, ctx) => {
    const start = safeIsoToMs(req.start);
    const end = safeIsoToMs(req.end);
    if (start === null || end === null) return;
    if (end <= start) {
      ctx.addIssue({ code: 'custom', path: ['end'], message: 'end must be after start' });
      return;
    }
    if (end - start > DAY_RANGE_MS) {
      ctx.addIssue({
        code: 'custom',
        path: ['end'],
        message: `transition range must not exceed ${LIMITS.maxTransitionRangeDays} days`,
      });
    }
  });

export type TransitionsRequest = z.infer<typeof TransitionsRequestSchema>;
