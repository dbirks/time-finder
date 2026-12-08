import { describe, expect, it, vi } from 'vitest';

import worker, { handleRequest, type AssetsFetcher, type WorkerEnv } from './worker';
import type { RateLimiter } from './guards';

function createFakeAssets(): {
  assets: AssetsFetcher;
  /** Every pathname the worker asked the asset binding for, in order. */
  requests: string[];
  /** Every full URL the asset binding saw (query strings included). */
  urls: string[];
} {
  const requests: string[] = [];
  const urls: string[] = [];
  const assets: AssetsFetcher = {
    async fetch(request: Request): Promise<Response> {
      const url = new URL(request.url);
      requests.push(url.pathname);
      urls.push(request.url);
      return new Response('<html><body>SPA</body></html>', {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      });
    },
  };
  return { assets, requests, urls };
}

function createLimiter(success: boolean): { limiter: RateLimiter; keys: string[] } {
  const keys: string[] = [];
  return {
    limiter: {
      async limit({ key }: { key: string }): Promise<{ success: boolean }> {
        keys.push(key);
        return { success };
      },
    },
    keys,
  };
}

const MCP_ACCEPT = 'application/json, text/event-stream';

/** POST one JSON-RPC body at /mcp (localhost host, allowed by the guards). */
function mcpPost(
  env: WorkerEnv,
  body: unknown,
  extraHeaders: Record<string, string> = {},
): Promise<Response> {
  return handleRequest(
    new Request('http://localhost:9411/mcp', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: MCP_ACCEPT,
        ...extraHeaders,
      },
      body: JSON.stringify(body),
    }),
    env,
  );
}

/** Extract the terminal JSON-RPC object from a JSON or SSE response body. */
async function jsonRpcBody(res: Response): Promise<Record<string, unknown>> {
  const text = await res.text();
  if ((res.headers.get('content-type') ?? '').includes('json')) {
    return JSON.parse(text) as Record<string, unknown>;
  }
  const dataLine = text.split('\n').find((line) => line.startsWith('data: '));
  return JSON.parse((dataLine ?? '').slice(6).trim()) as Record<string, unknown>;
}

describe('worker routing', () => {
  it('returns version metadata with no-store on /healthz', async () => {
    const { assets, requests } = createFakeAssets();
    const env: WorkerEnv = { ASSETS: assets, BUILD: 'sha-1234' };

    const response = await handleRequest(new Request('https://localhost:9411/healthz'), env);

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('content-type')).toContain('application/json');
    expect(await response.json()).toEqual({
      ok: true,
      build: 'sha-1234',
      engine: '0.1.0',
      schema: '1',
      ranking: 'fit-1',
      tzdb: '2026f',
    });
    expect(requests).toEqual([]);
  });

  it('answers /mcp initialize with the real server info', async () => {
    const { assets } = createFakeAssets();
    const env: WorkerEnv = { ASSETS: assets };

    const response = await mcpPost(env, {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-03-26',
        capabilities: {},
        clientInfo: { name: 'worker-test', version: '0.0.0' },
      },
    });

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const body = await jsonRpcBody(response);
    expect(body.error).toBeUndefined();
    const result = body.result as { serverInfo: { name: string; version: string } };
    expect(result.serverInfo.name).toBe('time-finder');
    expect(result.serverInfo.version).toBe('0.1.0');
  });

  it('answers /mcp tools/list with the 6 scheduling tools', async () => {
    const { assets } = createFakeAssets();
    const env: WorkerEnv = { ASSETS: assets };

    const response = await mcpPost(env, {
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/list',
      params: {},
    });

    expect(response.status).toBe(200);
    const body = await jsonRpcBody(response);
    const tools = (body.result as { tools: Array<{ name: string }> }).tools;
    expect(tools.map((t) => t.name).sort()).toEqual([
      'convert_time',
      'evaluate_meeting_time',
      'find_meeting_times',
      'get_metadata',
      'get_timezone_transitions',
      'list_timezones',
    ]);
  });

  it('rejects a disallowed Origin with 403', async () => {
    const { assets } = createFakeAssets();
    const env: WorkerEnv = { ASSETS: assets };

    const response = await mcpPost(
      env,
      { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} },
      { origin: 'https://evil.example' },
    );

    expect(response.status).toBe(403);
    const body = (await response.json()) as { error: { code: string } };
    expect(body.error.code).toBe('forbidden_origin');
  });

  it('returns 404 JSON not_found on /mcp/* (never the SPA fallback)', async () => {
    const { assets, requests } = createFakeAssets();
    const env: WorkerEnv = { ASSETS: assets };

    for (const path of ['/mcp/', '/mcp/tools']) {
      const response = await handleRequest(
        new Request(`http://localhost:9411${path}`, { method: 'POST' }),
        env,
      );
      expect(response.status).toBe(404);
      expect(response.headers.get('cache-control')).toBe('no-store');
      const body = (await response.json()) as { error: { code: string } };
      expect(body.error.code).toBe('not_found');
    }
    expect(requests).toEqual([]);
  });

  it('returns 429 with Retry-After when the rate limiter rejects the key', async () => {
    const { assets } = createFakeAssets();
    const { limiter, keys } = createLimiter(false);
    const env: WorkerEnv = { ASSETS: assets, MCP_RATE_LIMITER: limiter };

    const response = await mcpPost(
      env,
      { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} },
      { 'cf-connecting-ip': '203.0.113.7' },
    );

    expect(response.status).toBe(429);
    expect(response.headers.get('retry-after')).toBe('60');
    const body = (await response.json()) as { error: { code: string } };
    expect(body.error.code).toBe('rate_limited');
    expect(keys).toEqual(['203.0.113.7']);
  });

  it('delegates non-worker routes including /mcp-docs to ASSETS', async () => {
    const { assets, requests } = createFakeAssets();
    const env: WorkerEnv = { ASSETS: assets };

    for (const path of ['/', '/some/route', '/mcp-docs']) {
      const response = await worker.fetch(new Request(`http://localhost:9411${path}`), env);
      expect(response.status).toBe(200);
      expect(await response.text()).toBe('<html><body>SPA</body></html>');
    }

    expect(requests).toEqual(['/', '/some/route', '/mcp-docs']);
  });
});

describe('worker /app shell (share links, ADR-0011)', () => {
  const SHARE_URL =
    'http://localhost:9411/app?zones=America/New_York,America/Los_Angeles,Asia/Kolkata' +
    '&date=2026-12-07&len=30&at=10:00';

  it('serves the SPA shell for /app and for /app/ with a share query', async () => {
    const { assets, urls } = createFakeAssets();
    const env: WorkerEnv = { ASSETS: assets };

    for (const url of [SHARE_URL, SHARE_URL.replace('/app?', '/app/?')]) {
      const response = await handleRequest(new Request(url), env);
      expect(response.status).toBe(200);
      expect(await response.text()).toBe('<html><body>SPA</body></html>');
    }

    // The shell is requested as /index.html with the query string dropped, so no
    // part of the link reaches the asset layer (and so nothing to cache-key on).
    expect(urls).toEqual(['http://localhost:9411/index.html', 'http://localhost:9411/index.html']);
  });

  it('never logs or stores the query string', async () => {
    const { assets } = createFakeAssets();
    const env: WorkerEnv = { ASSETS: assets };
    const spies = ['log', 'info', 'warn', 'error', 'debug', 'trace'].map((name) =>
      vi.spyOn(console, name as 'log').mockImplementation(() => {}),
    );
    try {
      await handleRequest(new Request(SHARE_URL), env);
    } finally {
      for (const spy of spies) spy.mockRestore();
    }
    for (const spy of spies) {
      expect(spy.mock.calls.flat().join(' ')).not.toContain('Asia/Kolkata');
      expect(spy).not.toHaveBeenCalled();
    }
  });

  it('still adds the baseline security headers to the shell', async () => {
    const { assets } = createFakeAssets();
    const env: WorkerEnv = { ASSETS: assets };
    const response = await handleRequest(new Request(SHARE_URL), env);
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('x-frame-options')).toBe('DENY');
  });
});

describe('worker security headers', () => {
  const BASELINE: Record<string, string> = {
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'strict-origin-when-cross-origin',
    'permissions-policy':
      'camera=(), geolocation=(), microphone=(), payment=(), usb=(), interest-cohort=()',
    'cross-origin-opener-policy': 'same-origin',
    'x-frame-options': 'DENY',
  };

  function expectBaseline(headers: Headers): void {
    for (const [name, value] of Object.entries(BASELINE)) {
      expect(headers.get(name)).toBe(value);
    }
  }

  it('adds the baseline to /healthz', async () => {
    const { assets } = createFakeAssets();
    const env: WorkerEnv = { ASSETS: assets };

    const response = await handleRequest(new Request('http://localhost:9411/healthz'), env);

    expect(response.status).toBe(200);
    expectBaseline(response.headers);
  });

  it('adds the baseline to a successful /mcp response', async () => {
    const { assets } = createFakeAssets();
    const env: WorkerEnv = { ASSETS: assets };

    const response = await mcpPost(env, {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-03-26',
        capabilities: {},
        clientInfo: { name: 'worker-test', version: '0.0.0' },
      },
    });

    expect(response.status).toBe(200);
    expectBaseline(response.headers);
    await response.text();
  });

  it('adds the baseline to /mcp guard rejections and JSON errors', async () => {
    const { assets } = createFakeAssets();
    const env: WorkerEnv = { ASSETS: assets };

    const forbidden = await mcpPost(
      env,
      { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} },
      { origin: 'https://evil.example' },
    );
    expect(forbidden.status).toBe(403);
    expectBaseline(forbidden.headers);

    for (const path of ['/mcp/', '/mcp/tools']) {
      const response = await handleRequest(new Request(`http://localhost:9411${path}`), env);
      expect(response.status).toBe(404);
      expectBaseline(response.headers);
      await response.text();
    }
  });

  it('does not add the baseline to static asset responses (handled by _headers)', async () => {
    const { assets } = createFakeAssets();
    const env: WorkerEnv = { ASSETS: assets };

    const response = await handleRequest(new Request('http://localhost:9411/'), env);

    expect(response.status).toBe(200);
    expect(response.headers.get('x-content-type-options')).toBeNull();
    expect(response.headers.get('x-frame-options')).toBeNull();
    await response.text();
  });
});
