import { LIMITS } from './limits';
import { LocalDateSchema, TimeZoneIdSchema } from './time';
import { z } from 'zod';

/**
 * Availability shapes (docs/SCHEDULER_SPEC.md "Availability contract",
 * docs/ARCHITECTURE.md "packages/contracts").
 *
 * Minutes are minute-of-day integers. Windows are half-open.
 */

/**
 * A local time window `[startMinute, endMinute)` on a day, with `endDayOffset`
 * saying whether the end falls on the following day (0) or the same day (1 is
 * "following day"; 0 is "same day").
 *
 * Rejected as "empty window" when:
 * - `endDayOffset === 0` and `startMinute >= endMinute` (start==end is empty);
 * - `endDayOffset === 1` and `endMinute > startMinute` (end must not run past
 *   the whole next day), or `endMinute === startMinute !== 0`.
 *
 * The single accepted same-minute offset-1 window is `{startMinute: 0,
 * endMinute: 0, endDayOffset: 1}` — the explicit all-day representation
 * (00:00 to next-day 00:00).
 */
export const WindowSchema = z
  .object({
    startMinute: z.number().int().min(0).max(1440),
    endMinute: z.number().int().min(0).max(1440),
    endDayOffset: z.union([z.literal(0), z.literal(1)]),
  })
  .superRefine((w, ctx) => {
    const allDay = w.startMinute === 0 && w.endMinute === 0 && w.endDayOffset === 1;
    if (w.endDayOffset === 0) {
      if (w.startMinute >= w.endMinute) {
        ctx.addIssue({ code: 'custom', message: 'empty window' });
      }
    } else if (!allDay && !(w.endMinute < w.startMinute)) {
      ctx.addIssue({ code: 'custom', message: 'empty window' });
    }
  });

export type Window = z.infer<typeof WindowSchema>;

const windowArray = (name: string) =>
  z
    .array(WindowSchema)
    .max(LIMITS.maxWindowsPerDay, `${name} exceeds ${LIMITS.maxWindowsPerDay} windows`);

/** One weekday's schedule. Missing weekday in `Profile.weekly` = all rest. */
export const DayScheduleSchema = z.object({
  weekday: z.number().int().min(1).max(7),
  preferred: windowArray('preferred'),
  acceptable: windowArray('acceptable'),
  blocked: windowArray('blocked').optional(),
});

export type DaySchedule = z.infer<typeof DayScheduleSchema>;

/**
 * A local-date override replaces the normal day schedule for that civil date,
 * including inherited overnight portions. A date-level block is authoritative.
 */
export const DateOverrideSchema = z.object({
  date: LocalDateSchema,
  preferred: windowArray('preferred'),
  acceptable: windowArray('acceptable'),
  blocked: windowArray('blocked').optional(),
});

export type DateOverride = z.infer<typeof DateOverrideSchema>;

export const LocationSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  city: z.string().max(LIMITS.maxLabelLength).optional(),
  countryCode: z
    .string()
    .regex(/^[A-Z]{2}$/, 'must be an ISO 3166-1 alpha-2 code')
    .optional(),
});

export type Location = z.infer<typeof LocationSchema>;

function uniqueBy<T, K>(items: readonly T[], key: (item: T) => K): boolean {
  const seen = new Set<K>();
  for (const item of items) {
    const k = key(item);
    if (seen.has(k)) return false;
    seen.add(k);
  }
  return true;
}

export const ProfileSchema = z
  .object({
    id: z
      .string()
      .min(1)
      .max(LIMITS.maxIdLength)
      .regex(/^[A-Za-z0-9_-]+$/, 'id must be alphanumeric, "-" or "_"'),
    label: z.string().max(LIMITS.maxLabelLength).optional(),
    timeZone: TimeZoneIdSchema,
    location: LocationSchema.optional(),
    headcount: z.number().int().min(1).max(100000).optional(),
    weekly: z.array(DayScheduleSchema),
    overrides: z
      .array(DateOverrideSchema)
      .max(LIMITS.maxOverrides, `overrides exceed ${LIMITS.maxOverrides}`)
      .optional(),
  })
  .superRefine((p, ctx) => {
    if (!uniqueBy(p.weekly, (d) => d.weekday)) {
      ctx.addIssue({ code: 'custom', path: ['weekly'], message: 'duplicate weekday' });
    }
    if (p.overrides && !uniqueBy(p.overrides, (o) => o.date)) {
      ctx.addIssue({
        code: 'custom',
        path: ['overrides'],
        message: 'duplicate override date',
      });
    }
  });

export type Profile = z.infer<typeof ProfileSchema>;
