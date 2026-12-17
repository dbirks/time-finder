/**
 * MCP tool registration over the timezone pie core engine (docs/MCP_SPEC.md
 * "Tools"). Runtime independent: no HTTP, stdio or transport concerns here —
 * `registerSchedulingTools` maps MCP tools onto the same pure core the UI
 * uses; `createServer` returns a fresh McpServer (one per request in the
 * server adapter, spike S2).
 *
 * Core rules: no `Date.now()` / `new Date()` without explicit input, no host
 * `Intl` for authoritative offsets. `list_timezones` and
 * `get_timezone_transitions` never compute a "now".
 */
import { McpServer } from '@modelcontextprotocol/server';
import {
  ConvertRequestSchema,
  type ConvertResult,
  ConvertResultSchema,
  EvaluateRequestSchema,
  type EvaluateResult,
  EvaluateResultSchema,
  type FindRequest,
  FindRequestSchema,
  type FindResult,
  FindResultSchema,
  isoToMs,
  LIMITS,
  msToIso,
  type TransitionsRequest,
  TransitionsRequestSchema,
} from '@time-finder/contracts';
import {
  countGridCandidates,
  convertTime,
  EngineError,
  evaluateMeetingTime,
  findMeetingTimes,
  guardTz,
  versions,
} from '@time-finder/core';
import { type TzProvider } from '@time-finder/timezones';
import { z } from 'zod';

/**
 * MCP-specific budget (ADR-0004, value set by ADR-0006): grid candidates x
 * profiles. The free Workers plan (10 ms CPU per request) cannot serve the
 * contracts' 65,000 inside one invocation; live measurement on 2026-12-08 put
 * 10,080 evaluations at 6-13 ms warm, so the budget is 6,000 (~3-7 ms warm).
 */
export const MCP_LIMITS = { maxEvaluations: 6000 } as const;

/** Runtime-independent dependencies of the tool registration. */
export interface ToolDeps {
  /** Pinned timezone provider (offsets, transitions, supported range). */
  tz: TzProvider;
  /** Build identifier of the hosting adapter (e.g. web/server build tag). */
  build: string;
}

/** Every tool description ends with this caveat (docs/MCP_SPEC.md). */
const DESCRIPTION_NOTE = ' Schedules are stated working hours, not real calendar availability.';

/** All tools are read-only computations over explicit inputs (spec). */
const TOOL_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

const WORK_BUDGET_NOTE =
  `Work budget: grid candidates x profiles must stay <= ${MCP_LIMITS.maxEvaluations}; ` +
  'above that the tool returns work_limit_exceeded — use a larger step, a shorter ' +
  'range or fewer profiles.';

/** find/evaluate descriptions mention the work budget (task contract). */
const FIND_DESCRIPTION =
  `Find ranked candidate meeting intervals for up to ${LIMITS.maxProfiles} profiles ` +
  `across a search range (max ${LIMITS.maxHorizonDays} days). ${WORK_BUDGET_NOTE} ` +
  `Returns ranked candidates with per-profile local times, versions and a no-fit ` +
  `explanation.${DESCRIPTION_NOTE}`;

const EVALUATE_DESCRIPTION =
  `Evaluate one explicit UTC start (ISO 8601 Z) and duration against the given ` +
  `profiles: per-profile local times, ranked-fit metrics and explanation codes. ` +
  `${WORK_BUDGET_NOTE} ${DESCRIPTION_NOTE}`;

const DAY_MS = 86_400_000;

/** Machine-readable error payload returned in `structuredContent`. */
const ToolErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional(),
  }),
});
type ToolErrorPayload = z.infer<typeof ToolErrorSchema>;

/** A tool outcome: success payload or tool error result (never thrown). */
type Outcome<S> =
  | { content: [{ type: 'text'; text: string }]; structuredContent: S }
  | {
      isError: true;
      content: [{ type: 'text'; text: string }];
      structuredContent: ToolErrorPayload;
    };

function toolError(code: string, message: string, details?: unknown): Outcome<never> {
  return {
    isError: true,
    content: [{ type: 'text', text: `${code}: ${message}` }],
    structuredContent: {
      error: details === undefined ? { code, message } : { code, message, details },
    },
  };
}

/**
 * Map a caught failure to the MCP error shape. EngineError keeps its stable
 * code; zod failures are `invalid_input`; anything else is an `internal_error`
 * that never leaks a stack trace.
 */
function toToolError(error: unknown): Outcome<never> {
  if (error instanceof EngineError) {
    return toolError(error.code, error.message, error.details);
  }
  if (error instanceof z.ZodError) {
    return toolError('invalid_input', error.message, { issues: error.issues });
  }
  return toolError('internal_error', 'unexpected internal error');
}

/** Text content block from a string. */
function text(value: string): { type: 'text'; text: string } {
  return { type: 'text', text: value };
}

/** Offset minutes -> "+HH:MM" / "-HH:MM". */
function formatOffset(minutes: number): string {
  const sign = minutes < 0 ? '-' : '+';
  const abs = Math.abs(minutes);
  const hh = String(Math.floor(abs / 60)).padStart(2, '0');
  const mm = String(abs % 60).padStart(2, '0');
  return `${sign}${hh}:${mm}`;
}

/** Short human summary of a FindResult (docs/MCP_SPEC.md "Tools"). */
function summarizeFind(result: FindResult): string {
  const lines: string[] = [];
  if (result.status !== 'ok') {
    lines.push(`No eligible slots; evaluated ${result.evaluatedCount} candidates.`);
    for (const reason of result.reasons ?? []) {
      lines.push(`- ${reason.code}: ${reason.count} candidates excluded`);
    }
  } else {
    lines.push(
      `Found ${result.candidates.length} candidate(s); evaluated ${result.evaluatedCount}.`,
    );
    for (const candidate of result.candidates.slice(0, 3)) {
      const local = candidate.impacts
        .map((impact) => `${impact.profileId} ${impact.localStart.slice(11)} ${impact.startOffset}`)
        .join(', ');
      lines.push(`- ${candidate.start} (${local})`);
    }
    if (result.candidates.length > 3) {
      lines.push(`... ${result.candidates.length - 3} more in structured content.`);
    }
  }
  return lines.join('\n');
}

/** Per-candidate one-line summary for evaluate_meeting_time. */
function summarizeEvaluate(result: EvaluateResult): string {
  const { candidate } = result;
  const local = candidate.impacts
    .map((impact) => `${impact.profileId} ${impact.localStart.slice(11)} ${impact.startOffset}`)
    .join(', ');
  return [
    `${candidate.start} -> ${candidate.end}`,
    `eligible: ${candidate.eligible ? 'yes' : 'no'} (${local})`,
    `preferred ${candidate.metrics.preferredMinutes}m, stretch ${candidate.metrics.stretchMinutes}m, ` +
      `rest ${candidate.metrics.restMinutes}m, blocked ${candidate.metrics.blockedMinutes}m`,
  ].join('\n');
}

/** Per-zone one-line summary for convert_time. */
function summarizeConvert(result: ConvertResult): string {
  const rows = result.results.map(
    (r) => `${r.timeZone}: ${r.localDate} ${r.localTime} (UTC${r.offset})`,
  );
  return `${result.instant}\n${rows.join('\n')}`;
}

/** `get_metadata` output: versions + build + supported range + limits. */
const MetadataOutputSchema = z.object({
  versions: z.object({
    engine: z.string(),
    schema: z.string(),
    ranking: z.string(),
    tzdb: z.string(),
  }),
  build: z.string(),
  supportedRange: z.object({ start: z.string(), end: z.string() }),
  limits: z
    .object({
      ...Object.fromEntries(
        Object.entries(LIMITS).map(([key, value]) => [
          key,
          typeof value === 'number' ? z.literal(value) : z.array(z.number()),
        ]),
      ),
      mcpMaxEvaluations: z.literal(MCP_LIMITS.maxEvaluations),
    })
    .passthrough(),
});
type MetadataPayload = z.infer<typeof MetadataOutputSchema>;

const ListTimezonesOutputSchema = z.object({
  timeZones: z.array(z.object({ id: z.string() })),
  total: z.number().int().min(0),
});
type ListTimezonesPayload = z.infer<typeof ListTimezonesOutputSchema>;

const TransitionsOutputSchema = z.object({
  timeZone: z.string(),
  transitions: z.array(
    z.object({
      at: z.string(),
      offsetBefore: z.string(),
      offsetAfter: z.string(),
    }),
  ),
});
type TransitionsPayload = z.infer<typeof TransitionsOutputSchema>;

/** Register all scheduling tools on `server`. Names are stable after launch. */
export function registerSchedulingTools(server: McpServer, deps: ToolDeps): void {
  const { tz, build } = deps;

  server.registerTool(
    'find_meeting_times',
    {
      title: 'Find meeting times',
      description: FIND_DESCRIPTION,
      annotations: TOOL_ANNOTATIONS,
      // The SDK accepts the contracts zod object itself as the input schema.
      inputSchema: FindRequestSchema,
      // Error payloads also carry structuredContent, so the declared schema
      // is the union of the success result and the error payload.
      outputSchema: z.union([FindResultSchema, ToolErrorSchema]),
    },
    (args): Outcome<FindResult> => {
      try {
        const request = FindRequestSchema.parse(args) as FindRequest;
        const startMs = isoToMs(request.searchStart);
        const endMs = isoToMs(request.searchEnd);
        const candidates = countGridCandidates(
          endMs - startMs,
          request.durationMinutes,
          request.stepMinutes,
        );
        if (candidates * request.profiles.length > MCP_LIMITS.maxEvaluations) {
          throw new EngineError(
            'work_limit_exceeded',
            `work limit exceeded: ${candidates} candidates x ${request.profiles.length} ` +
              `profiles > ${MCP_LIMITS.maxEvaluations} evaluations; use a larger step, ` +
              'a shorter range or fewer profiles',
            {
              candidateCount: candidates,
              profileCount: request.profiles.length,
              maxEvaluations: MCP_LIMITS.maxEvaluations,
            },
          );
        }
        const result = findMeetingTimes(request, tz);
        // A no-fit find is NOT an error: status no_eligible_slots with reasons.
        return {
          content: [text(summarizeFind(result))],
          structuredContent: result,
        };
      } catch (error) {
        return toToolError(error);
      }
    },
  );

  server.registerTool(
    'evaluate_meeting_time',
    {
      title: 'Evaluate a meeting time',
      description: EVALUATE_DESCRIPTION,
      annotations: TOOL_ANNOTATIONS,
      inputSchema: EvaluateRequestSchema,
      outputSchema: z.union([EvaluateResultSchema, ToolErrorSchema]),
    },
    (args): Outcome<EvaluateResult> => {
      try {
        const request = EvaluateRequestSchema.parse(args);
        const result = evaluateMeetingTime(request, tz);
        return {
          content: [text(summarizeEvaluate(result))],
          structuredContent: result,
        };
      } catch (error) {
        return toToolError(error);
      }
    },
  );

  server.registerTool(
    'convert_time',
    {
      title: 'Convert time',
      description:
        `Convert one explicit UTC instant to local date, time and offset in up to ` +
        `${LIMITS.maxConvertZones} IANA time zones. ${DESCRIPTION_NOTE}`,
      annotations: TOOL_ANNOTATIONS,
      inputSchema: ConvertRequestSchema,
      outputSchema: z.union([ConvertResultSchema, ToolErrorSchema]),
    },
    (args): Outcome<ConvertResult> => {
      try {
        const request = ConvertRequestSchema.parse(args);
        const result = convertTime(request, tz);
        return {
          content: [text(summarizeConvert(result))],
          structuredContent: result,
        };
      } catch (error) {
        return toToolError(error);
      }
    },
  );

  server.registerTool(
    'list_timezones',
    {
      title: 'List time zones',
      description:
        `List canonical IANA time zone ids supported by the pinned tz data, filtered by a ` +
        `case-insensitive substring query. Never reports current offsets (no hidden "now"). ` +
        `${DESCRIPTION_NOTE}`,
      annotations: TOOL_ANNOTATIONS,
      inputSchema: {
        query: z
          .string()
          .max(64)
          .optional()
          .describe('Case-insensitive substring to match against zone ids'),
        limit: z
          .number()
          .int()
          .min(1)
          .max(100)
          .default(25)
          .describe('Maximum ids to return (default 25, max 100)'),
      },
      outputSchema: ListTimezonesOutputSchema,
    },
    (args): Outcome<ListTimezonesPayload> => {
      try {
        const rawQuery = typeof args.query === 'string' ? args.query : undefined;
        const limit = args.limit ?? 25;
        const needle = rawQuery?.toLowerCase();
        // Match the id with `_` treated as a space, in both directions, so
        // "new york", "New_York" and "new" all find America/New_York.
        const matches = (id: string): boolean => {
          if (needle === undefined) return true;
          const lower = id.toLowerCase();
          const spaced = lower.replace(/_/g, ' ');
          return spaced.includes(needle) || lower.includes(needle.replace(/_/g, ' '));
        };
        const all = tz.zoneIds().filter(matches);
        const structured: ListTimezonesPayload = {
          timeZones: all.slice(0, limit).map((id) => ({ id })),
          total: all.length,
        };
        return {
          content: [
            text(
              `${structured.total} zone(s); showing ${structured.timeZones.length}` +
                (needle === undefined ? '' : ` matching ${JSON.stringify(rawQuery)}`),
            ),
          ],
          structuredContent: structured,
        };
      } catch (error) {
        return toToolError(error);
      }
    },
  );

  server.registerTool(
    'get_timezone_transitions',
    {
      title: 'Get timezone transitions',
      description:
        `List UTC clock transitions for one IANA time zone within an explicit UTC ` +
        `range (max ${LIMITS.maxTransitionRangeDays} days), each with the offset before ` +
        `and after. ${DESCRIPTION_NOTE}`,
      annotations: TOOL_ANNOTATIONS,
      inputSchema: TransitionsRequestSchema,
      outputSchema: z.union([TransitionsOutputSchema, ToolErrorSchema]),
    },
    (args): Outcome<TransitionsPayload> => {
      try {
        const request = TransitionsRequestSchema.parse(args) as TransitionsRequest;
        const startMs = isoToMs(request.start);
        const endMs = isoToMs(request.end);
        if (endMs - startMs > LIMITS.maxTransitionRangeDays * DAY_MS) {
          throw new EngineError(
            'range_too_large',
            `transition range must not exceed ${LIMITS.maxTransitionRangeDays} days`,
          );
        }
        const timeZone = guardTz(() => tz.canonicalId(request.timeZone));
        const transitions = guardTz(() =>
          tz.transitionsBetween(timeZone, startMs, endMs).map((t) => ({
            at: msToIso(t.at),
            offsetBefore: formatOffset(t.offsetBefore),
            offsetAfter: formatOffset(t.offsetAfter),
          })),
        );
        const payload: TransitionsPayload = { timeZone, transitions: transitions ?? [] };
        return {
          content: [
            text(
              transitions.length === 0
                ? `${timeZone}: no transitions in range`
                : `${timeZone}: ${transitions.length} transition(s)\n` +
                    transitions
                      .map((t) => `${t.at}: UTC${t.offsetBefore} -> UTC${t.offsetAfter}`)
                      .join('\n'),
            ),
          ],
          structuredContent: payload,
        };
      } catch (error) {
        return toToolError(error);
      }
    },
  );

  server.registerTool(
    'get_metadata',
    {
      title: 'Get metadata',
      description:
        `Return engine/schema/ranking/tzdb versions, build, the supported instant range ` +
        `and the numeric limits of this timezone pie endpoint. ${DESCRIPTION_NOTE}`,
      annotations: TOOL_ANNOTATIONS,
      inputSchema: z.object({}),
      outputSchema: MetadataOutputSchema,
    },
    (): Outcome<MetadataPayload> => {
      try {
        const structured: MetadataPayload = {
          versions: versions(tz),
          build,
          supportedRange: {
            start: msToIso(tz.supportedRange.startMs),
            end: msToIso(tz.supportedRange.endMs),
          },
          limits: { ...LIMITS, mcpMaxEvaluations: MCP_LIMITS.maxEvaluations },
        };
        return {
          content: [
            text(
              `engine ${structured.versions.engine}, schema ${structured.versions.schema}, ` +
                `ranking ${structured.versions.ranking}, tzdb ${structured.versions.tzdb} ` +
                `(build ${build})`,
            ),
          ],
          structuredContent: structured,
        };
      } catch (error) {
        return toToolError(error);
      }
    },
  );
}
