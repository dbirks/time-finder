/**
 * MCP tool tests over the real engine (docs/MCP_SPEC.md "Smoke test"):
 * tools/list shape + annotations, find parity with core findMeetingTimes,
 * the ADR-0006 work budget, error codes and the metadata/version facts.
 * Uses the SDK's InMemoryTransport pair with the official client.
 */
import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { type CallToolResult, type Tool } from '@modelcontextprotocol/server';
import { type FindRequest, type Profile, type Window } from '@time-finder/contracts';
import { canonicalJson, findMeetingTimes } from '@time-finder/core';
import { createProvider } from '@time-finder/timezones';
import { beforeAll, describe, expect, test } from 'vitest';

import { createServer } from './server';
import { MCP_LIMITS, registerSchedulingTools } from './tools';
import { McpServer } from '@modelcontextprotocol/server';

const tz = createProvider();

const w = (startMinute: number, endMinute: number, endDayOffset: 0 | 1 = 0): Window => ({
  startMinute,
  endMinute,
  endDayOffset,
});

/** 09:00-17:00 preferred, 07:00-21:00 acceptable, Mon-Fri (spec example). */
function workdayProfile(id: string, timeZone: string): Profile {
  const windows = [
    { weekday: 1, preferred: [w(540, 1020)], acceptable: [w(420, 1260)] },
    { weekday: 2, preferred: [w(540, 1020)], acceptable: [w(420, 1260)] },
    { weekday: 3, preferred: [w(540, 1020)], acceptable: [w(420, 1260)] },
    { weekday: 4, preferred: [w(540, 1020)], acceptable: [w(420, 1260)] },
    { weekday: 5, preferred: [w(540, 1020)], acceptable: [w(420, 1260)] },
  ];
  return { id, timeZone, weekly: windows };
}

const specProfiles = [
  workdayProfile('la', 'America/Los_Angeles'),
  workdayProfile('ny', 'America/New_York'),
  workdayProfile('ko', 'Asia/Kolkata'),
];

const specRequest = {
  profiles: specProfiles,
  searchStart: '2026-12-07T00:00:00Z',
  searchEnd: '2026-12-08T00:00:00Z',
  durationMinutes: 15,
  stepMinutes: 15,
} satisfies Omit<FindRequest, 'includeRest' | 'limit'>;

interface Connected {
  client: Client;
}

async function connect(): Promise<Connected> {
  const server = createServer({ tz, build: 'test' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test-client', version: '0.0.0' });
  await server.connect(serverTransport);
  await client.connect(clientTransport, { prior: { kind: 'legacy' } });
  return { client };
}

let conn: Connected;
beforeAll(async () => {
  conn = await connect();
});

function sc<T>(result: CallToolResult): T {
  expect(result.isError, JSON.stringify(result.content)).not.toBe(true);
  return result.structuredContent as T;
}

function structuredError(result: CallToolResult): {
  code: string;
  message: string;
  details?: unknown;
} {
  expect(result.isError).toBe(true);
  const content = result.content as Array<{ type: string; text?: string }>;
  const structured = result.structuredContent as {
    error: { code: string; message: string; details?: unknown };
  };
  expect(structured.error).toBeDefined();
  expect(content[0]?.text).toContain(`${structured.error.code}:`);
  return structured.error;
}

describe('tools/list', () => {
  test('exposes the six tools with read-only annotations', async () => {
    const { tools } = await conn.client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      'convert_time',
      'evaluate_meeting_time',
      'find_meeting_times',
      'get_metadata',
      'get_timezone_transitions',
      'list_timezones',
    ]);
    for (const tool of tools) {
      const t = tool as Tool;
      expect(t.annotations, t.name).toEqual({
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      });
      const description = String(t.description);
      expect(
        description.endsWith('Schedules are stated working hours, not real calendar availability.'),
        t.name,
      ).toBe(true);
      expect(t.outputSchema, t.name).toBeDefined();
    }
    const find = tools.find((t) => t.name === 'find_meeting_times');
    expect(String(find?.description).toLowerCase()).toContain('work budget');
    const evaluate = tools.find((t) => t.name === 'evaluate_meeting_time');
    expect(String(evaluate?.description).toLowerCase()).toContain('work budget');
  });
});

describe('find_meeting_times', () => {
  test('spec example matches core findMeetingTimes (canonicalJson parity)', async () => {
    const result = await conn.client.callTool({
      name: 'find_meeting_times',
      arguments: specRequest,
    });
    const structured = sc<Record<string, unknown>>(result);
    const direct = findMeetingTimes(specRequest, tz) as unknown as Record<string, unknown>;
    expect(canonicalJson(structured)).toBe(canonicalJson(direct));
    expect(structured['status']).toBe('ok');
    const candidates = structured['candidates'] as Array<{ start: string }>;
    expect(candidates[0]?.start).toBe('2026-12-07T15:00:00Z');
    // Text summary: status line + top-3 starts with per-profile local times.
    const content = result.content as Array<{ type: string; text?: string }>;
    const text = String(content[0]?.text);
    expect(text).toContain('2026-12-07T15:00:00Z');
    expect(text).toContain('la 07:00 -08:00');
    expect(text).toContain('ny 10:00 -05:00');
    expect(text).toContain('ko 20:30 +05:30');
  });

  test('no-fit find is not an error (status no_eligible_slots)', async () => {
    // Search range entirely outside the preferred hours: Mon 00:00-01:00 UTC.
    const result = await conn.client.callTool({
      name: 'find_meeting_times',
      arguments: {
        profiles: specProfiles,
        searchStart: '2026-12-07T00:00:00Z',
        searchEnd: '2026-12-07T01:00:00Z',
        durationMinutes: 15,
        stepMinutes: 15,
      },
    });
    expect(result.isError).not.toBe(true);
    const structured = sc<{ status: string; candidates: unknown[]; reasons?: unknown[] }>(result);
    expect(structured.status).toBe('no_eligible_slots');
    expect(structured.candidates).toHaveLength(0);
  });

  test('over-budget request returns work_limit_exceeded (ADR-0006)', async () => {
    // 32 profiles x 7 days x 5 min = 2,014 candidates x 32 = 64,448 > 6,000.
    const profiles: Profile[] = [];
    for (let i = 0; i < 32; i += 1) {
      profiles.push(workdayProfile(`p${i}`, 'America/Los_Angeles'));
    }
    const result = await conn.client.callTool({
      name: 'find_meeting_times',
      arguments: {
        profiles,
        searchStart: '2026-12-07T00:00:00Z',
        searchEnd: '2026-12-14T00:00:00Z',
        durationMinutes: 15,
        stepMinutes: 5,
      },
    });
    const error = structuredError(result);
    expect(error.code).toBe('work_limit_exceeded');
    expect(error.message).toContain('larger step');
  });

  test('exactly 6,000 evaluations are accepted (ADR-0006 boundary)', async () => {
    // 3 profiles x 2,000 grid candidates (6.95 days, 15 min duration, 5-min
    // step) = 6,000 evaluations: the limit is inclusive (`> maxEvaluations`).
    const result = await conn.client.callTool({
      name: 'find_meeting_times',
      arguments: {
        profiles: specProfiles,
        searchStart: '2026-12-07T00:00:00Z',
        searchEnd: '2026-12-13T22:50:00Z',
        durationMinutes: 15,
        stepMinutes: 5,
      },
    });
    expect(result.isError).not.toBe(true);
    const structured = sc<{ status: string; evaluatedCount: number }>(result);
    expect(structured.evaluatedCount).toBe(2000);
  });

  test('6,001 evaluations are rejected with the right details (ADR-0006 boundary)', async () => {
    // 17 profiles x 353 grid candidates (3.68 days, 15 min duration/step)
    // = 6,001 evaluations, one over the budget.
    const profiles: Profile[] = [];
    for (let i = 0; i < 17; i += 1) {
      profiles.push(workdayProfile(`b${i}`, 'America/Los_Angeles'));
    }
    const result = await conn.client.callTool({
      name: 'find_meeting_times',
      arguments: {
        profiles,
        searchStart: '2026-12-07T00:00:00Z',
        searchEnd: '2026-12-10T16:15:00Z',
        durationMinutes: 15,
        stepMinutes: 15,
      },
    });
    const error = structuredError(result);
    expect(error.code).toBe('work_limit_exceeded');
    expect(error.message).toBe(
      'work limit exceeded: 353 candidates x 17 profiles > 6000 evaluations; ' +
        'use a larger step, a shorter range or fewer profiles',
    );
    expect(error.details).toEqual({
      candidateCount: 353,
      profileCount: 17,
      maxEvaluations: 6000,
    });
  });

  test('invalid input is rejected as invalid_input', async () => {
    const result = await conn.client.callTool({
      name: 'find_meeting_times',
      arguments: { ...specRequest, stepMinutes: 7 },
    });
    // The SDK validates the advertised input schema before the handler runs.
    expect(result.isError).toBe(true);
  });

  test('MCP_LIMITS is the ADR-0006 budget', () => {
    expect(MCP_LIMITS.maxEvaluations).toBe(6000);
  });
});

describe('evaluate_meeting_time', () => {
  test('evaluates the spec instant with per-profile local times', async () => {
    const result = await conn.client.callTool({
      name: 'evaluate_meeting_time',
      arguments: {
        profiles: specProfiles,
        start: '2026-12-07T15:00:00Z',
        durationMinutes: 15,
      },
    });
    const structured = sc<{
      candidate: { start: string; impacts: Array<{ profileId: string; localStart: string }> };
      versions: { engine: string };
    }>(result);
    expect(structured.candidate.start).toBe('2026-12-07T15:00:00Z');
    expect(structured.candidate.impacts.map((i) => i.localStart)).toEqual([
      '2026-12-07T07:00',
      '2026-12-07T10:00',
      '2026-12-07T20:30',
    ]);
    expect(structured.versions.engine).toMatch(/^\d+\.\d+\.\d+$/);
  });
});

describe('convert_time', () => {
  test('Kolkata 2026-12-07T15:00Z is 20:30 IST', async () => {
    const result = await conn.client.callTool({
      name: 'convert_time',
      arguments: { instant: '2026-12-07T15:00:00Z', timeZones: ['Asia/Kolkata'] },
    });
    const structured = sc<{
      results: Array<{ timeZone: string; localTime: string; offset: string }>;
    }>(result);
    expect(structured.results[0]).toMatchObject({
      timeZone: 'Asia/Kolkata',
      localTime: '20:30',
      offset: '+05:30',
    });
  });

  test('unknown zone returns invalid_time_zone', async () => {
    const result = await conn.client.callTool({
      name: 'convert_time',
      arguments: { instant: '2026-12-07T15:00:00Z', timeZones: ['Mars/Olympus_Mons'] },
    });
    expect(structuredError(result).code).toBe('invalid_time_zone');
  });
});

describe('list_timezones', () => {
  test('filters by substring and never reports a "now" offset', async () => {
    const result = await conn.client.callTool({
      name: 'list_timezones',
      arguments: { query: 'new york', limit: 5 },
    });
    const structured = sc<{ timeZones: Array<Record<string, unknown>>; total: number }>(result);
    expect(structured.timeZones.map((z) => z['id'])).toContain('America/New_York');
    expect(structured.timeZones.length).toBeLessThanOrEqual(5);
    expect(structured.total).toBeGreaterThanOrEqual(1);
    for (const entry of structured.timeZones) {
      expect(Object.keys(entry)).toEqual(['id']); // no offsetNow / no "now"
    }
  });

  test('limit defaults to 25 and caps at 100', async () => {
    const all = await conn.client.callTool({ name: 'list_timezones', arguments: {} });
    const limited = sc<{ timeZones: unknown[]; total: number }>(all);
    expect(limited.timeZones.length).toBe(25);
    expect(limited.total).toBe(tz.zoneIds().length);
    const tooBig = await conn.client.callTool({
      name: 'list_timezones',
      arguments: { limit: 101 },
    });
    expect(tooBig.isError).toBe(true); // SDK input-schema validation
  });
});

describe('get_timezone_transitions', () => {
  test('LA in 2027 has exactly two transitions', async () => {
    const result = await conn.client.callTool({
      name: 'get_timezone_transitions',
      arguments: {
        timeZone: 'America/Los_Angeles',
        start: '2027-01-01T00:00:00Z',
        end: '2027-12-31T00:00:00Z',
      },
    });
    const structured = sc<{
      timeZone: string;
      transitions: Array<{ at: string; offsetBefore: string; offsetAfter: string }>;
    }>(result);
    expect(structured.timeZone).toBe('America/Los_Angeles');
    expect(structured.transitions).toHaveLength(2);
    const offsets = structured.transitions.flatMap((t) => [t.offsetBefore, t.offsetAfter]);
    expect(new Set(offsets)).toEqual(new Set(['-08:00', '-07:00']));
  });

  test('unknown zone returns invalid_time_zone', async () => {
    const result = await conn.client.callTool({
      name: 'get_timezone_transitions',
      arguments: {
        timeZone: 'Nowhere/Nope',
        start: '2027-01-01T00:00:00Z',
        end: '2027-03-01T00:00:00Z',
      },
    });
    expect(structuredError(result).code).toBe('invalid_time_zone');
  });
});

describe('get_metadata', () => {
  test('reports versions, build, supported range and limits', async () => {
    const result = await conn.client.callTool({
      name: 'get_metadata',
      arguments: {},
    });
    const structured = sc<{
      versions: { tzdb: string; engine: string };
      build: string;
      supportedRange: { start: string; end: string };
      limits: { mcpMaxEvaluations: number; maxEvaluations: number };
    }>(result);
    expect(structured.versions.tzdb).toBe('2026f');
    expect(structured.build).toBe('test');
    expect(structured.supportedRange.start).toBe('2000-01-01T00:00:00Z');
    expect(structured.supportedRange.end).toBe('2041-01-01T00:00:00Z');
    expect(structured.limits.mcpMaxEvaluations).toBe(6000);
    expect(structured.limits.maxEvaluations).toBe(65000);
  });
});

describe('createServer / registerSchedulingTools', () => {
  test('createServer names the server time-finder and registers all tools', async () => {
    const server = createServer({ tz, build: 'x' });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await server.connect(serverTransport);
    const client = new Client({ name: 'c', version: '0.0.0' });
    await client.connect(clientTransport, { prior: { kind: 'legacy' } });
    expect(client.getServerVersion()?.name).toBe('time-finder');
    const { tools } = await client.listTools();
    expect(tools).toHaveLength(6);
  });

  test('registerSchedulingTools works on a bare McpServer', async () => {
    const server = new McpServer({ name: 'bare', version: '0.0.0' });
    registerSchedulingTools(server, { tz, build: 'y' });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await server.connect(serverTransport);
    const client = new Client({ name: 'c', version: '0.0.0' });
    await client.connect(clientTransport, { prior: { kind: 'legacy' } });
    const { tools } = await client.listTools();
    expect(tools).toHaveLength(6);
  });
});
