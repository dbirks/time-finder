/**
 * MCP smoke test (docs/MCP_SPEC.md "Smoke test"), extended from
 * spikes/s2-mcp/scripts/smoke.ts for the production worker + @time-finder/mcp.
 *
 * Run: node --experimental-strip-types scripts/mcp-smoke.ts <baseURL>
 * e.g.  node --experimental-strip-types scripts/mcp-smoke.ts http://127.0.0.1:9411
 *
 * Requires the local server (apps/web build + preview) to be running.
 * Prints a PASS/FAIL line per check; exits non-zero on any failure.
 */
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';

declare const process: {
  argv: string[];
  exitCode?: number;
  exit(code: number): never;
};

const base = (process.argv[2] ?? 'http://127.0.0.1:8787').replace(/\/$/, '');
const mcpUrl = new URL(`${base}/mcp`);

let failures = 0;
function check(name: string, ok: boolean, detail: string) {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}
/**
 * The Worker rate-limits MCP requests (60/min/IP, wrangler `ratelimits`).
 * The 20 concurrent clients below make ~4 requests each, exceeding the
 * budget in a single window, so retry 429s until the window rolls over.
 * This keeps the script runnable unattended in CI; checks are unchanged.
 */
const RATE_LIMIT_BACKOFF_MS = 3000;
const RATE_LIMIT_MAX_ATTEMPTS = 40;

function isRateLimited(err: unknown): boolean {
  const e = err as { data?: { status?: number }; message?: string } | null;
  return e?.data?.status === 429 || String(e?.message ?? '').includes('rate_limited');
}

async function withRateLimitRetry<T>(fn: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn();
    } catch (err) {
      if (!isRateLimited(err) || attempt >= RATE_LIMIT_MAX_ATTEMPTS) throw err;
      await new Promise((resolve) => setTimeout(resolve, RATE_LIMIT_BACKOFF_MS));
    }
  }
}

function jbody(res: Response): Promise<unknown> {
  return res.text().then((text) => {
    try {
      return JSON.parse(text);
    } catch {
      return { __notJson: text.slice(0, 200) };
    }
  });
}

/**
 * Parse an MCP POST response body that is either plain JSON or an SSE
 * stream (SDK default). Returns the terminal JSON-RPC object plus the raw
 * content-type.
 */
async function mcpBody(res: Response): Promise<{ value: unknown; ct: string }> {
  const ct = res.headers.get('content-type') ?? '';
  const text = await res.text();
  if (ct.includes('json')) {
    return { value: jbodyFromText(text), ct };
  }
  const dataLine = text.split('\n').find((line) => line.startsWith('data: '));
  return {
    value: dataLine ? jbodyFromText(dataLine.slice(6).trim()) : { __notJson: text.slice(0, 200) },
    ct,
  };
}

function jbodyFromText(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return { __notJson: text.slice(0, 200) };
  }
}

// ---------- spec example (docs/SCHEDULER_SPEC.md "Ranking") ----------
// 2026-12-07 15:00Z-15:15Z: Los Angeles 07:00 PST, New York 10:00 EST,
// Kolkata 20:30 IST. 09-17 preferred, 07-21 acceptable, all weekdays.

const EXPECTED_CONVERT = {
  la: { localDate: '2026-12-07', localTime: '07:00', offset: '-08:00' },
  ny: { localDate: '2026-12-07', localTime: '10:00', offset: '-05:00' },
  kol: { localDate: '2026-12-07', localTime: '20:30', offset: '+05:30' },
} as const;

function profile(id: string, zone: string) {
  return {
    id,
    label: id,
    timeZone: zone,
    weekly: Array.from({ length: 7 }, (_, i) => ({
      weekday: i + 1,
      preferred: [{ startMinute: 9 * 60, endMinute: 17 * 60, endDayOffset: 0 }],
      acceptable: [{ startMinute: 7 * 60, endMinute: 21 * 60, endDayOffset: 0 }],
    })),
  };
}

const PROFILES = [
  profile('la', 'America/Los_Angeles'),
  profile('ny', 'America/New_York'),
  profile('kol', 'Asia/Kolkata'),
];

const CONVERT_ARGS = {
  instant: '2026-12-07T15:00:00Z',
  timeZones: ['America/Los_Angeles', 'America/New_York', 'Asia/Kolkata'],
};

/** Assert one convert_time tool result against the spec example. */
function assertConvert(
  result: {
    content?: unknown[];
    isError?: boolean;
    structuredContent?: unknown;
  },
  label: string,
): boolean {
  const sc = result.structuredContent as
    | {
        instant?: string;
        results?: Array<Record<string, string | number>>;
        versions?: Record<string, string>;
      }
    | undefined;
  const zones = sc?.results ?? [];
  const la = zones.find((z) => z.timeZone === 'America/Los_Angeles');
  const ny = zones.find((z) => z.timeZone === 'America/New_York');
  const kol = zones.find((z) => z.timeZone === 'Asia/Kolkata');
  const ok =
    result.isError !== true &&
    sc?.versions?.tzdb === '2026f' &&
    la?.localDate === EXPECTED_CONVERT.la.localDate &&
    la?.localTime === EXPECTED_CONVERT.la.localTime &&
    la?.offset === EXPECTED_CONVERT.la.offset &&
    ny?.localDate === EXPECTED_CONVERT.ny.localDate &&
    ny?.localTime === EXPECTED_CONVERT.ny.localTime &&
    ny?.offset === EXPECTED_CONVERT.ny.offset &&
    kol?.localDate === EXPECTED_CONVERT.kol.localDate &&
    kol?.localTime === EXPECTED_CONVERT.kol.localTime &&
    kol?.offset === EXPECTED_CONVERT.kol.offset;
  check(
    `convert_time ${label}`,
    ok,
    JSON.stringify({ la, ny, kol, isError: result.isError ?? false }),
  );
  return ok;
}

const EXPECTED_TOOL_NAMES = [
  'convert_time',
  'evaluate_meeting_time',
  'find_meeting_times',
  'get_metadata',
  'get_timezone_transitions',
  'list_timezones',
];

async function main() {
  // ---------- 1. Modern SDK client over Streamable HTTP ----------
  const client = new Client({ name: 'mcp-smoke', version: '0.0.0' });
  const transport = new StreamableHTTPClientTransport(mcpUrl);
  await client.connect(transport);
  const serverInfo = client.getServerVersion();
  check(
    'client initialize',
    serverInfo?.name === 'time-finder' && serverInfo?.version === '0.1.0',
    JSON.stringify(serverInfo),
  );

  const tools = await client.listTools();
  const names = tools.tools.map((t) => t.name).sort();
  check(
    'listTools returns the 6 tools',
    names.length === 6 && JSON.stringify(names) === JSON.stringify(EXPECTED_TOOL_NAMES),
    JSON.stringify(names),
  );

  const readOnly = tools.tools.every(
    (t) =>
      t.annotations?.readOnlyHint === true &&
      t.annotations?.destructiveHint === false &&
      t.annotations?.openWorldHint === false,
  );
  check(
    'tool annotations read-only/non-destructive',
    readOnly,
    JSON.stringify(tools.tools.map((t) => t.annotations)),
  );

  // ---------- 2. Each tool once with the spec example ----------
  const meta = (await client.callTool({
    name: 'get_metadata',
    arguments: {},
  })) as { isError?: boolean; structuredContent?: Record<string, unknown> };
  const metaSc = meta.structuredContent as
    | {
        versions?: Record<string, string>;
        build?: string;
        supportedRange?: unknown;
        limits?: Record<string, unknown>;
      }
    | undefined;
  const metaOk =
    meta.isError !== true &&
    metaSc?.versions?.tzdb === '2026f' &&
    metaSc?.versions?.engine === '0.1.0' &&
    typeof metaSc?.build === 'string' &&
    metaSc?.supportedRange !== undefined &&
    metaSc?.limits?.maxProfiles === 32;
  check('callTool get_metadata', metaOk, JSON.stringify(metaSc ?? meta));

  const conv = await client.callTool({
    name: 'convert_time',
    arguments: CONVERT_ARGS,
  });
  assertConvert(conv as never, 'via SDK client');

  const list = (await client.callTool({
    name: 'list_timezones',
    arguments: { query: 'los angeles', limit: 10 },
  })) as { isError?: boolean; structuredContent?: unknown };
  const listSc = list.structuredContent as
    { timeZones?: Array<{ id: string }>; total?: number } | undefined;
  const listOk =
    list.isError !== true &&
    (listSc?.timeZones ?? []).some((t) => t.id === 'America/Los_Angeles') &&
    (listSc?.total ?? 0) > 0;
  check('callTool list_timezones', listOk, JSON.stringify(listSc ?? list));

  // US DST ends 2026-11-01 06:00Z (02:00 EDT -> 01:00 EST).
  const trans = (await client.callTool({
    name: 'get_timezone_transitions',
    arguments: {
      timeZone: 'America/New_York',
      start: '2026-10-25T00:00:00Z',
      end: '2026-11-08T00:00:00Z',
    },
  })) as { isError?: boolean; structuredContent?: unknown };
  const transSc = trans.structuredContent as
    | {
        timeZone?: string;
        transitions?: Array<{ at: string; offsetBefore: string; offsetAfter: string }>;
      }
    | undefined;
  const dst = transSc?.transitions ?? [];
  const transOk =
    trans.isError !== true &&
    transSc?.timeZone === 'America/New_York' &&
    dst.length === 1 &&
    dst[0].at === '2026-11-01T06:00:00Z' &&
    dst[0].offsetBefore === '-04:00' &&
    dst[0].offsetAfter === '-05:00';
  check('callTool get_timezone_transitions', transOk, JSON.stringify(transSc ?? trans));

  const evalRes = (await client.callTool({
    name: 'evaluate_meeting_time',
    arguments: {
      profiles: PROFILES,
      start: '2026-12-07T15:00:00Z',
      durationMinutes: 15,
    },
  })) as { isError?: boolean; structuredContent?: unknown };
  const evalSc = evalRes.structuredContent as
    | {
        candidate?: {
          start: string;
          eligible: boolean;
          metrics: Record<string, number>;
          impacts: unknown[];
        };
        versions?: Record<string, string>;
      }
    | undefined;
  const evalOk =
    evalRes.isError !== true &&
    evalSc?.candidate?.start === '2026-12-07T15:00:00Z' &&
    evalSc?.candidate?.eligible === true &&
    evalSc?.candidate?.metrics?.preferredMinutes === 15 &&
    (evalSc?.candidate?.impacts ?? []).length === 3 &&
    evalSc?.versions?.tzdb === '2026f';
  check('callTool evaluate_meeting_time', evalOk, JSON.stringify(evalSc ?? evalRes).slice(0, 300));

  const find = (await client.callTool({
    name: 'find_meeting_times',
    arguments: {
      profiles: PROFILES,
      searchStart: '2026-12-07T00:00:00Z',
      searchEnd: '2026-12-08T00:00:00Z',
      durationMinutes: 15,
      stepMinutes: 15,
      limit: 25,
    },
  })) as { isError?: boolean; structuredContent?: unknown };
  const findSc = find.structuredContent as
    | { status?: string; candidates?: Array<{ start: string }>; versions?: Record<string, string> }
    | undefined;
  const first = findSc?.candidates?.[0] ?? null;
  const findOk =
    find.isError !== true &&
    findSc?.status === 'ok' &&
    first?.start === '2026-12-07T15:00:00Z' &&
    findSc?.versions?.tzdb === '2026f';
  check(
    'callTool find_meeting_times first candidate 2026-12-07T15:00:00Z',
    findOk,
    JSON.stringify({ status: findSc?.status, first, count: findSc?.candidates?.length }),
  );

  // 7 profiles x 7 days x 5-min step = 14,021 evaluations > 12,000 (ADR-0004).
  const over = (await client.callTool({
    name: 'find_meeting_times',
    arguments: {
      profiles: Array.from({ length: 7 }, (_, i) => profile(`p${i}`, 'America/New_York')),
      searchStart: '2026-12-07T00:00:00Z',
      searchEnd: '2026-12-14T00:00:00Z',
      durationMinutes: 15,
      stepMinutes: 5,
    },
  })) as { isError?: boolean; structuredContent?: unknown };
  const overSc = over.structuredContent as { error?: { code?: string } } | undefined;
  const overOk = over.isError === true && overSc?.error?.code === 'work_limit_exceeded';
  check(
    'over-budget find -> work_limit_exceeded tool error',
    overOk,
    JSON.stringify(overSc ?? over),
  );

  await client.close();

  // ---------- 3. Raw HTTP checks ----------
  const resBadJson = await fetch(mcpUrl, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
    },
    body: '{not json',
  });
  const badJsonRes = await mcpBody(resBadJson);
  const badJsonBody = badJsonRes.value as Record<string, unknown>;
  const isJsonRpc = badJsonBody.jsonrpc === '2.0' && typeof badJsonBody.error === 'object';
  check(
    'POST malformed JSON -> JSON-RPC parse error (not HTML)',
    !badJsonRes.ct.includes('html') && isJsonRpc,
    `status=${resBadJson.status} ct=${badJsonRes.ct} body=${JSON.stringify(badJsonBody).slice(0, 200)}`,
  );

  const big = Buffer.alloc(70_000, 97);
  const resBig = await fetch(mcpUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: new ReadableStream({
      start(controller) {
        controller.enqueue(big);
        controller.close();
      },
    }),
    duplex: 'half',
  } as RequestInit);
  await resBig.arrayBuffer();
  check('POST 70,000-byte chunked body -> 413', resBig.status === 413, `status=${resBig.status}`);

  const resOrigin = await fetch(mcpUrl, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'https://evil.example',
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }),
  });
  await resOrigin.arrayBuffer();
  check(
    'Origin https://evil.example -> 403',
    resOrigin.status === 403,
    `status=${resOrigin.status}`,
  );

  const resGet = await fetch(mcpUrl, { method: 'GET' });
  const getBody = await resGet.text();
  check(
    'GET /mcp -> non-HTML',
    !getBody.toLowerCase().includes('<html'),
    `status=${resGet.status} ct=${resGet.headers.get('content-type')} body=${getBody.slice(0, 120)}`,
  );

  const resHealth = await fetch(`${base}/healthz`);
  const healthBody = (await jbody(resHealth)) as Record<string, unknown>;
  check(
    'GET /healthz -> 200 JSON, tzdb 2026f',
    resHealth.status === 200 &&
      healthBody.ok === true &&
      healthBody.tzdb === '2026f' &&
      healthBody.engine === '0.1.0' &&
      resHealth.headers.get('cache-control')?.includes('no-store') === true,
    JSON.stringify(healthBody),
  );

  const resMcp404 = await fetch(`${base}/mcp/x`);
  const mcp404Body = (await jbody(resMcp404)) as Record<string, unknown>;
  check(
    'GET /mcp/x -> 404 JSON (not SPA HTML)',
    resMcp404.status === 404 &&
      JSON.stringify((mcp404Body.error as Record<string, unknown>)?.code) === '"not_found"',
    `status=${resMcp404.status} body=${JSON.stringify(mcp404Body).slice(0, 120)}`,
  );

  const resCt = await fetch(mcpUrl, {
    method: 'POST',
    headers: { 'content-type': 'text/plain' },
    body: 'hello',
  });
  await resCt.arrayBuffer();
  check('POST text/plain -> 415', resCt.status === 415, `status=${resCt.status}`);

  // ---------- 4. 20 concurrent convert_time calls (independent clients) ----------
  // Rate-limited clients retry (see withRateLimitRetry); all 20 still run
  // concurrently against the same stateless worker.
  const results = await Promise.all(
    Array.from({ length: 20 }, (_, i) =>
      withRateLimitRetry(async () => {
        const c = new Client({ name: `mcp-smoke-conc-${i}`, version: '0.0.0' });
        const t = new StreamableHTTPClientTransport(mcpUrl);
        await c.connect(t);
        const r = (await c.callTool({
          name: 'convert_time',
          arguments: CONVERT_ARGS,
        })) as {
          content?: unknown[];
          isError?: boolean;
          structuredContent?: unknown;
        };
        await c.close();
        return r;
      }),
    ),
  );
  const allOk = await Promise.all(results.map((r) => assertConvert(r as never, 'concurrent')));
  check(
    '20 concurrent convert_time calls all correct',
    allOk.every(Boolean),
    `${allOk.filter(Boolean).length}/20`,
  );
}

main()
  .catch((err) => {
    console.log(`FAIL unhandled — ${String(err)}`);
    failures++;
  })
  .finally(() => {
    console.log(failures === 0 ? 'SMOKE OK' : `SMOKE FAILED (${failures} failures)`);
    process.exitCode = failures === 0 ? 0 : 1;
  });
