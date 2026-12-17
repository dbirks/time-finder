import { describe, expect, it, vi } from 'vitest';

import worker, {
  canonicalRedirect,
  handleRequest,
  type AssetsFetcher,
  type WorkerEnv,
} from './worker';
import type { RateLimiter } from './guards';

const SHELL_CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; manifest-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const SHELL_ETAG = '"spa-shell"';

function createFakeAssets(): {
  assets: AssetsFetcher;
  /** Every pathname the worker asked the asset binding for, in order. */
  requests: string[];
  /** Every full URL the asset binding saw (query strings included). */
  urls: string[];
  /** Every HTTP method the asset binding saw, in order. */
  methods: string[];
} {
  const requests: string[] = [];
  const urls: string[] = [];
  const methods: string[] = [];
  const assets: AssetsFetcher = {
    async fetch(request: Request): Promise<Response> {
      const url = new URL(request.url);
      requests.push(url.pathname);
      urls.push(request.url);
      methods.push(request.method);
      // Real static assets (html_handling auto-trailing-slash) answer
      // /index.html with a 307 to /; / serves the shell with the _headers
      // entries for / (CSP and Cache-Control). The fake answers plain
      // `no-cache`; the Worker must add `, no-transform` (r24-nobeacon).
      if (url.pathname === '/index.html') {
        return new Response(null, {
          status: 307,
          statusText: 'Temporary Redirect',
          headers: {
            location: '/',
            'cache-control': 'no-cache',
            'content-security-policy': SHELL_CSP,
          },
        });
      }
      if (url.pathname === '/') {
        const headers = {
          'content-type': 'text/html; charset=utf-8',
          'cache-control': 'no-cache',
          'content-security-policy': SHELL_CSP,
          etag: SHELL_ETAG,
        };
        if (request.headers.get('if-none-match') === SHELL_ETAG) {
          return new Response(null, { status: 304, headers });
        }
        if (request.method === 'HEAD') {
          return new Response(null, { status: 200, headers });
        }
        return new Response('<html><body>SPA</body></html>', { status: 200, headers });
      }
      return new Response('<html><body>SPA</body></html>', {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      });
    },
  };
  return { assets, requests, urls, methods };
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

  it('passes /, queries, /favicon.svg, /boot.js and unknown paths through to ASSETS unchanged', async () => {
    const { assets, urls } = createFakeAssets();
    const env: WorkerEnv = { ASSETS: assets };

    for (const path of ['/?x=1', '/some/unknown/path?x=1', '/favicon.svg', '/boot.js']) {
      const response = await handleRequest(new Request(`http://localhost:9411${path}`), env);
      expect(response.status).toBe(200);
      await response.text();
    }

    expect(urls).toEqual([
      'http://localhost:9411/?x=1',
      'http://localhost:9411/some/unknown/path?x=1',
      'http://localhost:9411/favicon.svg',
      'http://localhost:9411/boot.js',
    ]);
  });

  it('passes a conditional GET / with If-None-Match straight through to ASSETS', async () => {
    const { assets } = createFakeAssets();
    const env: WorkerEnv = { ASSETS: assets };

    const response = await handleRequest(
      new Request('http://localhost:9411/', { headers: { 'if-none-match': SHELL_ETAG } }),
      env,
    );
    expect(response.status).toBe(304);
    expect(response.headers.get('content-security-policy')).toBe(SHELL_CSP);
    expect(response.headers.get('cache-control')).toBe('no-cache, no-transform');
  });

  it('finishes the single-page fallback and HEAD / with no-cache, no-transform', async () => {
    const { assets } = createFakeAssets();
    const env: WorkerEnv = { ASSETS: assets };

    // Unknown paths answer the SPA shell (not_found_handling:
    // single-page-application) as text/html without a cache-control from the
    // binding; the Worker must add the full `no-cache, no-transform`.
    const fallback = await handleRequest(
      new Request('http://localhost:9411/some/unknown/path?x=1'),
      env,
    );
    expect(fallback.status).toBe(200);
    expect(fallback.headers.get('content-type')).toContain('text/html');
    expect(fallback.headers.get('cache-control')).toBe('no-cache, no-transform');
    await fallback.text();

    // HEAD / gets the same finishing (the fake / answers no-cache).
    const head = await handleRequest(
      new Request('http://localhost:9411/', { method: 'HEAD' }),
      env,
    );
    expect(head.status).toBe(200);
    expect(head.headers.get('cache-control')).toBe('no-cache, no-transform');
  });

  it('never duplicates no-transform and never touches non-HTML responses', async () => {
    const seen: string[] = [];
    const assets: AssetsFetcher = {
      async fetch(request: Request): Promise<Response> {
        seen.push(new URL(request.url).pathname);
        if (new URL(request.url).pathname === '/assets/app-abc123.js') {
          return new Response('console.log(1)', {
            status: 200,
            headers: {
              'content-type': 'text/javascript; charset=utf-8',
              'cache-control': 'public, max-age=31536000, immutable',
            },
          });
        }
        if (new URL(request.url).pathname === '/already-finished.html') {
          return new Response('<html></html>', {
            status: 200,
            headers: {
              'content-type': 'text/html; charset=utf-8',
              'cache-control': 'no-cache, no-transform',
            },
          });
        }
        return new Response('missing', { status: 404 });
      },
    };
    const env: WorkerEnv = { ASSETS: assets };

    const script = await handleRequest(
      new Request('http://localhost:9411/assets/app-abc123.js'),
      env,
    );
    expect(script.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');

    const html = await handleRequest(
      new Request('http://localhost:9411/already-finished.html'),
      env,
    );
    expect(html.headers.get('cache-control')).toBe('no-cache, no-transform');

    expect(seen).toEqual(['/assets/app-abc123.js', '/already-finished.html']);
  });
});

describe('worker /app shell (share links, ADR-0011)', () => {
  const SHARE_URL =
    'http://localhost:9411/app?zones=America/New_York,America/Los_Angeles,Asia/Kolkata' +
    '&date=2026-12-07&len=30&at=10:00';

  it('serves the SPA shell for /app and for /app/ with a share query', async () => {
    const { assets, requests, urls } = createFakeAssets();
    const env: WorkerEnv = { ASSETS: assets };

    for (const url of [SHARE_URL, SHARE_URL.replace('/app?', '/app/?')]) {
      const response = await handleRequest(new Request(url), env);
      expect(response.status).toBe(200);
      expect(await response.text()).toBe('<html><body>SPA</body></html>');
    }

    // The shell is requested as / (not /index.html, which the real asset
    // binding redirects 307 to /) with the query string dropped, so no part of
    // the link reaches the asset layer (and nothing to cache-key on).
    expect(requests).toEqual(['/', '/']);
    expect(urls).toEqual(['http://localhost:9411/', 'http://localhost:9411/']);
  });

  it('does not pass on the 307 the real asset binding gives /index.html', async () => {
    const direct = createFakeAssets();
    const index = await direct.assets.fetch(new Request('http://localhost:9411/index.html'));
    expect(index.status).toBe(307);
    expect(index.headers.get('location')).toBe('/');

    // The old /app branch asked for /index.html and passed that redirect on.
    const { assets, requests } = createFakeAssets();
    const env: WorkerEnv = { ASSETS: assets };
    const response = await handleRequest(new Request(SHARE_URL), env);
    expect(response.status).toBe(200);
    expect(response.headers.get('location')).toBeNull();
    expect(await response.text()).toBe('<html><body>SPA</body></html>');
    expect(requests).toEqual(['/']);
  });

  it('carries the CSP and Cache-Control: no-cache, no-transform on both / and /app', async () => {
    const { assets } = createFakeAssets();
    const env: WorkerEnv = { ASSETS: assets };

    const root = await handleRequest(new Request('http://localhost:9411/?x=1'), env);
    expect(root.status).toBe(200);
    expect(root.headers.get('content-security-policy')).toBe(SHELL_CSP);
    expect(root.headers.get('cache-control')).toBe('no-cache, no-transform');
    await root.text();

    const app = await handleRequest(new Request(SHARE_URL), env);
    expect(app.status).toBe(200);
    expect(app.headers.get('content-security-policy')).toBe(SHELL_CSP);
    expect(app.headers.get('cache-control')).toBe('no-cache, no-transform');
    await app.text();
  });

  it('answers HEAD /app as 200 with the shell headers and a HEAD shell fetch', async () => {
    const { assets, methods, requests } = createFakeAssets();
    const env: WorkerEnv = { ASSETS: assets };

    const response = await handleRequest(new Request(SHARE_URL, { method: 'HEAD' }), env);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('text/html; charset=utf-8');
    expect(response.headers.get('content-security-policy')).toBe(SHELL_CSP);
    expect(response.headers.get('cache-control')).toBe('no-cache, no-transform');
    expect(requests).toEqual(['/']);
    expect(methods).toEqual(['HEAD']);
  });

  it('answers a conditional GET /app with 304 and does not treat it as a redirect', async () => {
    const { assets, requests } = createFakeAssets();
    const env: WorkerEnv = { ASSETS: assets };

    const response = await handleRequest(
      new Request(SHARE_URL, { headers: { 'if-none-match': SHELL_ETAG } }),
      env,
    );
    expect(response.status).toBe(304);
    expect(response.headers.get('content-security-policy')).toBe(SHELL_CSP);
    expect(response.headers.get('cache-control')).toBe('no-cache, no-transform');
    expect(response.headers.get('etag')).toBe(SHELL_ETAG);
    expect(response.headers.get('location')).toBeNull();
    expect(requests).toEqual(['/']);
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

describe('worker /app shell redirect safety', () => {
  const SHARE_URL = 'http://localhost:9411/app?zones=Asia/Tokyo&date=2026-12-07&len=30&at=10:00';

  function scriptedAssets(respond: (url: URL, request: Request) => Response): {
    assets: AssetsFetcher;
    seen: string[];
  } {
    const seen: string[] = [];
    const assets: AssetsFetcher = {
      async fetch(request: Request): Promise<Response> {
        const url = new URL(request.url);
        seen.push(`${url.pathname}${url.search}`);
        return respond(url, request);
      },
    };
    return { assets, seen };
  }

  it('follows a same-origin shell redirect exactly once, without the share query', async () => {
    const { assets, seen } = scriptedAssets((url) => {
      if (url.pathname === '/') {
        return new Response(null, { status: 307, headers: { location: '/landing?from=shell' } });
      }
      if (url.pathname === '/landing') {
        return new Response('<html><body>LANDING</body></html>', {
          status: 200,
          headers: { 'content-type': 'text/html; charset=utf-8' },
        });
      }
      return new Response('missing', { status: 404 });
    });

    const response = await handleRequest(new Request(SHARE_URL), { ASSETS: assets });
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('<html><body>LANDING</body></html>');
    expect(seen).toEqual(['/', '/landing?from=shell']);
  });

  it('never follows or passes on a cross-origin shell redirect', async () => {
    const { assets, seen } = scriptedAssets(
      () =>
        new Response(null, { status: 302, headers: { location: 'https://evil.example/steal' } }),
    );

    const response = await handleRequest(new Request(SHARE_URL), { ASSETS: assets });
    expect(response.status).toBe(502);
    expect(response.headers.get('location')).toBeNull();
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(seen).toEqual(['/']);
  });

  it('follows a redirect only once and never loops on a chain', async () => {
    const { assets, seen } = scriptedAssets((url) => {
      if (url.pathname === '/') {
        return new Response(null, { status: 307, headers: { location: '/a' } });
      }
      if (url.pathname === '/a') {
        return new Response(null, { status: 307, headers: { location: '/b' } });
      }
      return new Response('<html><body>B</body></html>', { status: 200 });
    });

    const response = await handleRequest(new Request(SHARE_URL), { ASSETS: assets });
    expect(response.status).toBe(502);
    expect(response.headers.get('location')).toBeNull();
    expect(seen).toEqual(['/', '/a']);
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

const CANONICAL = 'timezonepie.com';
const LEGACY_DEV = 'https://time-finder.pig.workers.dev';
const SHARE_QUERY = '?zones=America/New_York,Asia/Kolkata&at=10:00';

describe('canonicalRedirect (pure helper, ADR-0023 item 1)', () => {
  it('returns null when CANONICAL_HOST is unset or empty', () => {
    expect(canonicalRedirect(new URL(`${LEGACY_DEV}/app${SHARE_QUERY}`), undefined)).toBeNull();
    expect(canonicalRedirect(new URL(`https://www.${CANONICAL}/app`), '')).toBeNull();
  });

  it('redirects the www alias and the legacy workers.dev host, keeping path, query and hash', () => {
    expect(
      canonicalRedirect(new URL(`https://www.${CANONICAL}/app${SHARE_QUERY}#noon`), CANONICAL),
    ).toBe(`https://${CANONICAL}/app${SHARE_QUERY}#noon`);
    expect(canonicalRedirect(new URL(`${LEGACY_DEV}/app${SHARE_QUERY}`), CANONICAL)).toBe(
      `https://${CANONICAL}/app${SHARE_QUERY}`,
    );
  });

  it('never redirects /mcp, /mcp/* or /healthz', () => {
    for (const path of ['/mcp', '/mcp/tools', '/healthz']) {
      expect(canonicalRedirect(new URL(`${LEGACY_DEV}${path}`), CANONICAL)).toBeNull();
      expect(canonicalRedirect(new URL(`https://www.${CANONICAL}${path}`), CANONICAL)).toBeNull();
    }
  });

  it('never redirects localhost, 127.0.0.1 or the canonical host itself', () => {
    expect(canonicalRedirect(new URL('http://localhost:9411/app'), CANONICAL)).toBeNull();
    expect(canonicalRedirect(new URL('http://127.0.0.1:9411/app'), CANONICAL)).toBeNull();
    expect(canonicalRedirect(new URL(`https://${CANONICAL}/app`), CANONICAL)).toBeNull();
    // Any port, vite preview included: stage two sets CANONICAL_HOST in
    // wrangler.jsonc, and localhost development must keep working (the
    // e2e suite and `vite preview` run on arbitrary 9000-9999 ports).
    expect(canonicalRedirect(new URL('http://localhost:4173/app'), CANONICAL)).toBeNull();
    expect(canonicalRedirect(new URL('http://127.0.0.1:4173/app'), CANONICAL)).toBeNull();
    expect(
      canonicalRedirect(new URL('http://localhost:9000/manifest.webmanifest'), CANONICAL),
    ).toBeNull();
  });

  it('builds Location from CANONICAL_HOST only: //evil.com/x cannot change the host', () => {
    const location = canonicalRedirect(new URL(`${LEGACY_DEV}//evil.com/x`), CANONICAL);
    expect(location).not.toBeNull();
    const target = new URL(location as string);
    expect(target.host).toBe(CANONICAL);
    expect(target.pathname).toBe('//evil.com/x');
  });
});

describe('worker canonical-host redirect', () => {
  it('answers 301 with baseline security headers and a cacheable Location for GET', async () => {
    const { assets, requests } = createFakeAssets();
    const env: WorkerEnv = { ASSETS: assets, CANONICAL_HOST: CANONICAL };

    const response = await handleRequest(new Request(`${LEGACY_DEV}/app${SHARE_QUERY}`), env);

    expect(response.status).toBe(301);
    expect(response.headers.get('location')).toBe(`https://${CANONICAL}/app${SHARE_QUERY}`);
    expect(response.headers.get('cache-control')).toBe('public, max-age=3600');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
    expect(response.headers.get('x-frame-options')).toBe('DENY');
    expect(requests).toEqual([]);
  });

  it('redirects the www alias for every method, query kept byte for byte', async () => {
    const { assets, requests } = createFakeAssets();
    const env: WorkerEnv = { ASSETS: assets, CANONICAL_HOST: CANONICAL };

    for (const method of ['GET', 'HEAD', 'POST', 'PUT', 'DELETE']) {
      const response = await handleRequest(
        new Request(`https://www.${CANONICAL}/app${SHARE_QUERY}`, { method }),
        env,
      );
      expect(response.status).toBe(301);
      expect(response.headers.get('location')).toBe(`https://${CANONICAL}/app${SHARE_QUERY}`);
    }
    expect(requests).toEqual([]);
  });

  it('serves /healthz and /mcp on every host when CANONICAL_HOST is set', async () => {
    const { assets } = createFakeAssets();
    const env: WorkerEnv = { ASSETS: assets, CANONICAL_HOST: CANONICAL };

    const healthz = await handleRequest(new Request(`https://www.${CANONICAL}/healthz`), env);
    expect(healthz.status).toBe(200);
    expect(healthz.headers.get('cache-control')).toBe('no-store');

    // POST /mcp on the old host is NOT redirected (MCP clients may not
    // follow a redirect on POST) and answers normally.
    const mcp = await handleRequest(
      new Request(`${LEGACY_DEV}/mcp`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: MCP_ACCEPT },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'initialize',
          params: {
            protocolVersion: '2025-03-26',
            capabilities: {},
            clientInfo: { name: 'worker-test', version: '0.0.0' },
          },
        }),
      }),
      env,
    );
    expect(mcp.status).toBe(200);
    const body = await jsonRpcBody(mcp);
    expect(body.error).toBeUndefined();

    const mcpSub = await handleRequest(
      new Request(`${LEGACY_DEV}/mcp/tools`, { method: 'POST' }),
      env,
    );
    expect(mcpSub.status).toBe(404);
  });

  it('leaves every host untouched when CANONICAL_HOST is unset', async () => {
    const { assets, requests } = createFakeAssets();
    const env: WorkerEnv = { ASSETS: assets };

    for (const url of [
      `${LEGACY_DEV}/app${SHARE_QUERY}`,
      `https://www.${CANONICAL}/app${SHARE_QUERY}`,
      `https://${CANONICAL}/app${SHARE_QUERY}`,
    ]) {
      const response = await handleRequest(new Request(url), env);
      expect(response.status).toBe(200);
      expect(await response.text()).toBe('<html><body>SPA</body></html>');
    }
    // /app always rewrites to the shell at /, on every host.
    expect(requests).toEqual(['/', '/', '/']);
  });
});

describe('worker PWA file gating (ADR-0023 item 2)', () => {
  it('answers 404 no-store for /manifest.webmanifest and /sw.js on workers.dev', async () => {
    const { assets, requests } = createFakeAssets();
    const env: WorkerEnv = { ASSETS: assets };

    for (const path of ['/manifest.webmanifest', '/sw.js']) {
      const response = await handleRequest(new Request(`${LEGACY_DEV}${path}`), env);
      expect(response.status).toBe(404);
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(response.headers.get('x-content-type-options')).toBe('nosniff');
      const body = (await response.json()) as { error: { code: string } };
      expect(body.error.code).toBe('not_found');
    }
    expect(requests).toEqual([]);
  });

  it('the redirect wins when CANONICAL_HOST is set', async () => {
    const { assets, requests } = createFakeAssets();
    const env: WorkerEnv = { ASSETS: assets, CANONICAL_HOST: CANONICAL };

    for (const path of ['/manifest.webmanifest', '/sw.js']) {
      const response = await handleRequest(new Request(`${LEGACY_DEV}${path}`), env);
      expect(response.status).toBe(301);
      expect(response.headers.get('location')).toBe(`https://${CANONICAL}${path}`);
      expect(response.headers.get('cache-control')).toBe('public, max-age=3600');
    }
    expect(requests).toEqual([]);
  });

  it('serves both files from ASSETS on every other host', async () => {
    const { assets, requests } = createFakeAssets();
    const env: WorkerEnv = { ASSETS: assets, CANONICAL_HOST: CANONICAL };

    for (const url of [
      `https://${CANONICAL}/sw.js`,
      `https://${CANONICAL}/manifest.webmanifest`,
      'http://localhost:9411/sw.js',
    ]) {
      const response = await handleRequest(new Request(url), env);
      expect(response.status).toBe(200);
      expect(await response.text()).toBe('<html><body>SPA</body></html>');
    }
    expect(requests).toEqual(['/sw.js', '/manifest.webmanifest', '/sw.js']);
  });
});

describe('worker MCP allowlists with CANONICAL_HOST (ADR-0023 item 1)', () => {
  function mcpPostAt(
    url: string,
    env: WorkerEnv,
    extraHeaders: Record<string, string> = {},
  ): Promise<Response> {
    return handleRequest(
      new Request(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: MCP_ACCEPT, ...extraHeaders },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'initialize',
          params: {
            protocolVersion: '2025-03-26',
            capabilities: {},
            clientInfo: { name: 'worker-test', version: '0.0.0' },
          },
        }),
      }),
      env,
    );
  }

  it('accepts the canonical host and its www alias (https only)', async () => {
    const { assets } = createFakeAssets();
    const env: WorkerEnv = { ASSETS: assets, CANONICAL_HOST: CANONICAL };

    for (const host of [CANONICAL, `www.${CANONICAL}`]) {
      const response = await mcpPostAt(`https://${host}/mcp`, env, {
        origin: `https://${host}`,
      });
      expect(response.status).toBe(200);
      const body = await jsonRpcBody(response);
      expect(body.error).toBeUndefined();
    }
  });

  it('rejects a plain-http origin for the canonical host', async () => {
    const { assets } = createFakeAssets();
    const env: WorkerEnv = { ASSETS: assets, CANONICAL_HOST: CANONICAL };

    const response = await mcpPostAt(`https://${CANONICAL}/mcp`, env, {
      origin: `http://${CANONICAL}`,
    });
    expect(response.status).toBe(403);
    const body = (await response.json()) as { error: { code: string } };
    expect(body.error.code).toBe('forbidden_origin');
  });

  it('still rejects unknown hosts when CANONICAL_HOST is set', async () => {
    const { assets } = createFakeAssets();
    const env: WorkerEnv = { ASSETS: assets, CANONICAL_HOST: CANONICAL };

    const response = await mcpPostAt('https://evil.example/mcp', env, {
      origin: 'https://evil.example',
    });
    expect(response.status).toBe(421);
    const body = (await response.json()) as { error: { code: string } };
    expect(body.error.code).toBe('misdirected_request');
  });
});
