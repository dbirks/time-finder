import { describe, expect, it } from 'vitest';

import {
  clientKeyFromCloudflare,
  guardMcpRequest,
  jsonError,
  rebuildRequest,
  type GuardConfig,
  type GuardDeps,
  type RateLimiter,
} from './guards';

const BASE_URL = 'https://time-finder.pig.workers.dev/mcp';
const LOCAL_URL = 'http://localhost:8787/mcp';

const cfg: GuardConfig = {
  allowedOrigins: [
    'http://localhost',
    'http://localhost:8787',
    /^https:\/\/time-finder\.[a-z0-9-]+\.workers\.dev$/,
  ],
  allowedHosts: ['time-finder.pig.workers.dev', /^localhost:\d{4,5}$/, /^127\.0\.0\.1:\d{4,5}$/],
  maxBodyBytes: 65_536,
};

const noDeps: GuardDeps = {};

/** RequestInit plus undici's `duplex` flag (required for stream bodies in Node). */
type StreamRequestInit = RequestInit & { duplex?: 'half' };

function postRequest(url: string, init?: RequestInit): Request {
  const headers = new Headers(init?.headers);
  if (headers.get('content-type') === null) {
    headers.set('content-type', 'application/json');
  }
  return new Request(url, { method: 'POST', ...init, headers });
}

/** Build a Request whose body is a pull-based ReadableStream of `total` bytes. */
function chunkedRequest(url: string, total: number, chunkSize: number): Request {
  const remaining = total;
  let pulled = 0;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (pulled >= remaining) {
        controller.close();
        return;
      }
      const size = Math.min(chunkSize, remaining - pulled);
      pulled += size;
      controller.enqueue(new Uint8Array(size).fill(0x41));
    },
  });
  const init: StreamRequestInit = {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: stream,
    duplex: 'half',
  };
  return new Request(url, init);
}

/** A fake limiter: records keys, returns the given success value. */
function fakeLimiter(success: boolean): { limiter: RateLimiter; keys: string[] } {
  const keys: string[] = [];
  const limiter: RateLimiter = {
    async limit({ key }): Promise<{ success: boolean }> {
      keys.push(key);
      return { success };
    },
  };
  return { limiter, keys };
}

async function expectError(
  res: Awaited<ReturnType<typeof guardMcpRequest>>,
  status: number,
  code: string,
): Promise<Response> {
  expect(res).toMatchObject({ ok: false });
  if (res.ok) throw new Error('expected guard failure');
  expect(res.response.status).toBe(status);
  expect(await res.response.json()).toMatchObject({ error: { code } });
  return res.response;
}

describe('guardMcpRequest', () => {
  describe('method handling', () => {
    it('allows POST through with the counted body', async () => {
      const payload = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize' });
      const result = await guardMcpRequest(postRequest(BASE_URL, { body: payload }), cfg, noDeps);

      expect(result).toMatchObject({ ok: true });
      if (!result.ok) throw new Error('expected guard success');
      const body = result.body;
      if (body === null) throw new Error('expected body bytes');
      expect(new TextDecoder().decode(body)).toBe(payload);
      // Rebuilt request replays the exact same body.
      const rebuilt = rebuildRequest(postRequest(BASE_URL, { body: payload }), body);
      expect(await rebuilt.text()).toBe(payload);
    });

    it('allows GET and DELETE through with no body', async () => {
      for (const method of ['GET', 'DELETE']) {
        const result = await guardMcpRequest(new Request(BASE_URL, { method }), cfg, noDeps);
        expect(result).toEqual({ ok: true, body: null });
      }
    });

    it('rejects any other method with 405 and an Allow header', async () => {
      const res = await expectError(
        await guardMcpRequest(new Request(BASE_URL, { method: 'PUT' }), cfg, noDeps),
        405,
        'method_not_allowed',
      );
      expect(res.headers.get('allow')).toBe('POST, GET, DELETE, OPTIONS');
    });

    it('answers OPTIONS 204 with no CORS headers when Origin is absent', async () => {
      const result = await guardMcpRequest(
        new Request(BASE_URL, { method: 'OPTIONS' }),
        cfg,
        noDeps,
      );
      if (result.ok) throw new Error('expected guard failure');
      expect(result.response.status).toBe(204);
      expect(result.response.headers.get('access-control-allow-origin')).toBeNull();
      expect(result.response.headers.get('vary')).toBeNull();
    });

    it('answers OPTIONS 204 with no CORS headers for a disallowed Origin', async () => {
      const result = await guardMcpRequest(
        new Request(BASE_URL, {
          method: 'OPTIONS',
          headers: { origin: 'https://evil.example' },
        }),
        cfg,
        noDeps,
      );
      if (result.ok) throw new Error('expected guard failure');
      expect(result.response.status).toBe(204);
      expect(result.response.headers.get('access-control-allow-origin')).toBeNull();
      expect(result.response.headers.get('vary')).toBeNull();
    });

    it('answers OPTIONS 204 with CORS allow headers for an allowed Origin', async () => {
      const origin = 'https://time-finder.pig.workers.dev';
      const result = await guardMcpRequest(
        new Request(BASE_URL, { method: 'OPTIONS', headers: { origin } }),
        cfg,
        noDeps,
      );
      if (result.ok) throw new Error('expected guard failure');
      expect(result.response.status).toBe(204);
      expect(result.response.headers.get('access-control-allow-origin')).toBe(origin);
      expect(result.response.headers.get('vary')).toBe('Origin');
      expect(result.response.headers.get('access-control-allow-methods')).toBe('POST');
      expect(result.response.headers.get('access-control-allow-headers')).toBe(
        'content-type, accept, mcp-protocol-version, mcp-session-id',
      );
    });
  });

  describe('host validation', () => {
    it('allows a configured workers.dev host', async () => {
      const result = await guardMcpRequest(new Request(BASE_URL, { method: 'GET' }), cfg, noDeps);
      expect(result).toEqual({ ok: true, body: null });
    });

    it('allows a localhost:port host via regex', async () => {
      const result = await guardMcpRequest(new Request(LOCAL_URL, { method: 'GET' }), cfg, noDeps);
      expect(result).toEqual({ ok: true, body: null });
    });

    it('rejects an unknown host with 421 misdirected_request', async () => {
      const res = await expectError(
        await guardMcpRequest(
          new Request('https://example.com/mcp', { method: 'GET' }),
          cfg,
          noDeps,
        ),
        421,
        'misdirected_request',
      );
      expect(res.headers.get('cache-control')).toBe('no-store');
    });

    it('rejects an attacker-spoofed host that is not configured', async () => {
      await expectError(
        await guardMcpRequest(
          new Request('https://time-finder.pig.workers.dev.attacker.example/mcp', {
            method: 'GET',
          }),
          cfg,
          noDeps,
        ),
        421,
        'misdirected_request',
      );
    });
  });

  describe('origin validation', () => {
    it('allows an absent Origin (CLI clients)', async () => {
      const result = await guardMcpRequest(new Request(BASE_URL, { method: 'GET' }), cfg, noDeps);
      expect(result).toEqual({ ok: true, body: null });
    });

    it('allows an exact-match Origin (localhost)', async () => {
      const result = await guardMcpRequest(
        new Request(LOCAL_URL, { method: 'GET', headers: { origin: 'http://localhost' } }),
        cfg,
        noDeps,
      );
      expect(result).toEqual({ ok: true, body: null });
    });

    it('allows a workers.dev Origin matched by the allowlist regex', async () => {
      const result = await guardMcpRequest(
        new Request(BASE_URL, {
          method: 'GET',
          headers: { origin: 'https://time-finder.pig.workers.dev' },
        }),
        cfg,
        noDeps,
      );
      expect(result).toEqual({ ok: true, body: null });
    });

    it('rejects the opaque Origin "null" with 403', async () => {
      await expectError(
        await guardMcpRequest(
          new Request(BASE_URL, { method: 'GET', headers: { origin: 'null' } }),
          cfg,
          noDeps,
        ),
        403,
        'forbidden_origin',
      );
    });

    it('rejects a spoofed subdomain lookalike with 403', async () => {
      await expectError(
        await guardMcpRequest(
          new Request(BASE_URL, {
            method: 'GET',
            headers: { origin: 'https://time-finder.pig.workers.dev.evil.com' },
          }),
          cfg,
          noDeps,
        ),
        403,
        'forbidden_origin',
      );
    });

    it('rejects an unlisted Origin with 403', async () => {
      await expectError(
        await guardMcpRequest(
          new Request(BASE_URL, { method: 'GET', headers: { origin: 'https://evil.example' } }),
          cfg,
          noDeps,
        ),
        403,
        'forbidden_origin',
      );
    });

    it('rejects a malformed Origin (path component) with 403', async () => {
      await expectError(
        await guardMcpRequest(
          new Request(BASE_URL, {
            method: 'GET',
            headers: { origin: 'https://time-finder.pig.workers.dev/app' },
          }),
          cfg,
          noDeps,
        ),
        403,
        'forbidden_origin',
      );
    });

    it('rejects a syntactically invalid Origin with 403', async () => {
      await expectError(
        await guardMcpRequest(
          new Request(BASE_URL, { method: 'GET', headers: { origin: 'http://[::1' } }),
          cfg,
          noDeps,
        ),
        403,
        'forbidden_origin',
      );
    });
  });

  describe('rate limiting', () => {
    it('returns 429 with Retry-After 60 when the limiter rejects the key', async () => {
      const { limiter, keys } = fakeLimiter(false);
      const res = await expectError(
        await guardMcpRequest(new Request(BASE_URL, { method: 'GET' }), cfg, {
          rateLimiter: limiter,
          clientKey: '203.0.113.7',
        }),
        429,
        'rate_limited',
      );
      expect(res.headers.get('retry-after')).toBe('60');
      expect(keys).toEqual(['203.0.113.7']);
    });

    it('passes through when the limiter allows the key', async () => {
      const { limiter } = fakeLimiter(true);
      const result = await guardMcpRequest(new Request(BASE_URL, { method: 'GET' }), cfg, {
        rateLimiter: limiter,
        clientKey: '203.0.113.7',
      });
      expect(result).toEqual({ ok: true, body: null });
    });

    it('skips rate limiting when no clientKey is supplied (local dev)', async () => {
      const { limiter, keys } = fakeLimiter(false);
      const result = await guardMcpRequest(new Request(BASE_URL, { method: 'GET' }), cfg, {
        rateLimiter: limiter,
        clientKey: null,
      });
      expect(result).toEqual({ ok: true, body: null });
      expect(keys).toEqual([]);
    });
  });

  describe('POST media type and body size', () => {
    it('rejects a non-JSON content type with 415', async () => {
      const res = await expectError(
        await guardMcpRequest(
          postRequest(BASE_URL, {
            body: 'hello',
            headers: { 'content-type': 'text/plain' },
          }),
          cfg,
          noDeps,
        ),
        415,
        'unsupported_media_type',
      );
      expect(res.headers.get('cache-control')).toBe('no-store');
    });

    it('rejects a missing content type with 415', async () => {
      await expectError(
        await guardMcpRequest(
          new Request(BASE_URL, { method: 'POST', body: 'hello' }),
          cfg,
          noDeps,
        ),
        415,
        'unsupported_media_type',
      );
    });

    it('accepts application/json with a charset parameter', async () => {
      const payload = '{"ok":true}';
      const result = await guardMcpRequest(
        postRequest(BASE_URL, {
          body: payload,
          headers: { 'content-type': 'application/json; charset=utf-8' },
        }),
        cfg,
        noDeps,
      );
      expect(result).toMatchObject({ ok: true });
      if (!result.ok) throw new Error('expected guard success');
      expect(new TextDecoder().decode(result.body ?? new Uint8Array(0))).toBe(payload);
    });

    it('rejects a declared Content-Length over the limit without reading the body', async () => {
      // A pull-based stream that keeps producing large chunks: if the guard
      // read the stream it would pull many times before reaching a decision.
      // (undici itself may pre-pull one chunk while constructing the
      // Request, so at most one pull is expected when the guard
      // short-circuits on Content-Length.)
      let pulled = 0;
      const stream = new ReadableStream<Uint8Array>({
        pull(controller) {
          pulled += 1;
          controller.enqueue(new Uint8Array(8_192).fill(0x41));
        },
      });
      const init: StreamRequestInit = {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'content-length': '70000' },
        body: stream,
        duplex: 'half',
      };
      await expectError(
        await guardMcpRequest(new Request(BASE_URL, init), cfg, noDeps),
        413,
        'payload_too_large',
      );
      expect(pulled).toBeLessThanOrEqual(1);
    });

    it('rejects a chunked 70,000-byte body (no Content-Length) with 413', async () => {
      await expectError(
        await guardMcpRequest(chunkedRequest(BASE_URL, 70_000, 8_192), cfg, noDeps),
        413,
        'payload_too_large',
      );
    });

    it('accepts exactly maxBodyBytes (65,536)', async () => {
      const body = new Uint8Array(65_536).fill(0x42);
      const result = await guardMcpRequest(postRequest(BASE_URL, { body }), cfg, noDeps);
      expect(result).toMatchObject({ ok: true });
      if (!result.ok) throw new Error('expected guard success');
      const bytes = result.body;
      if (bytes === null) throw new Error('expected body bytes');
      expect(bytes).toHaveLength(65_536);
      expect(bytes[0]).toBe(0x42);
      expect(bytes[65_535]).toBe(0x42);
    });

    it('accepts a small body and returns exact bytes', async () => {
      const body = new TextEncoder().encode('{"jsonrpc":"2.0"}');
      const result = await guardMcpRequest(postRequest(BASE_URL, { body }), cfg, noDeps);
      expect(result).toMatchObject({ ok: true });
      if (!result.ok) throw new Error('expected guard success');
      const payload = result.body;
      if (payload === null) throw new Error('expected body bytes');
      expect(new TextDecoder().decode(payload)).toBe('{"jsonrpc":"2.0"}');
    });
  });

  describe('no shared mutable state', () => {
    it('serves independent requests with the same config instance', async () => {
      // Sequentially reuse the identical cfg across calls with different
      // inputs: each result must depend only on its own request.
      const good = await guardMcpRequest(
        new Request(BASE_URL, { method: 'GET', headers: { origin: 'http://localhost' } }),
        cfg,
        noDeps,
      );
      const bad = await guardMcpRequest(
        new Request(BASE_URL, { method: 'GET', headers: { origin: 'https://evil.example' } }),
        cfg,
        noDeps,
      );
      const goodAgain = await guardMcpRequest(
        new Request(BASE_URL, { method: 'GET' }),
        cfg,
        noDeps,
      );
      expect(good).toEqual({ ok: true, body: null });
      expect(bad).toMatchObject({ ok: false });
      expect(goodAgain).toEqual({ ok: true, body: null });
    });

    it('is idempotent for identical requests', async () => {
      const make = () => guardMcpRequest(postRequest(BASE_URL, { body: '{"id":1}' }), cfg, noDeps);
      const a = await make();
      const b = await make();
      expect(a).toMatchObject({ ok: true });
      expect(b).toMatchObject({ ok: true });
      if (!a.ok || !b.ok || a.body === null || b.body === null) {
        throw new Error('expected ok results with bodies');
      }
      expect(new TextDecoder().decode(a.body)).toBe(new TextDecoder().decode(b.body));
    });
  });
});

describe('clientKeyFromCloudflare', () => {
  it('returns the CF-Connecting-IP when present', () => {
    const req = new Request(BASE_URL, {
      headers: { 'cf-connecting-ip': '198.51.100.9' },
    });
    expect(clientKeyFromCloudflare(req)).toBe('198.51.100.9');
  });

  it('returns null when CF-Connecting-IP is absent, even if X-Forwarded-For is present', () => {
    const req = new Request(BASE_URL, {
      headers: { 'x-forwarded-for': '203.0.113.7, 7.11.30.203' },
    });
    expect(clientKeyFromCloudflare(req)).toBeNull();
  });

  it('never reads X-Forwarded-For as the key', () => {
    const req = new Request(BASE_URL, {
      headers: { 'cf-connecting-ip': '198.51.100.9', 'x-forwarded-for': '203.0.113.7' },
    });
    expect(clientKeyFromCloudflare(req)).toBe('198.51.100.9');
  });
});

describe('jsonError', () => {
  it('builds {error:{code,message}} JSON with no-store and content-type', async () => {
    const res = jsonError(418, 'teapot', 'nope');
    expect(res.status).toBe(418);
    expect(res.headers.get('content-type')).toBe('application/json; charset=utf-8');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({ error: { code: 'teapot', message: 'nope' } });
  });

  it('appends extra headers after the defaults', () => {
    const res = jsonError(429, 'rate_limited', 'slow down', { 'retry-after': '60' });
    expect(res.headers.get('retry-after')).toBe('60');
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('does not mutate a caller-supplied extra headers object', () => {
    const extra = { 'retry-after': '60' };
    jsonError(429, 'rate_limited', 'slow down', extra);
    expect(extra).toEqual({ 'retry-after': '60' });
  });
});
