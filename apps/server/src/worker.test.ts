import { describe, expect, it } from 'vitest';

import worker, { handleRequest, type AssetsFetcher, type WorkerEnv } from './worker';

function createFakeAssets(): {
  assets: AssetsFetcher;
  requests: string[];
} {
  const requests: string[] = [];
  const assets: AssetsFetcher = {
    async fetch(request: Request): Promise<Response> {
      requests.push(new URL(request.url).pathname);
      return new Response('<html><body>SPA</body></html>', {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      });
    },
  };
  return { assets, requests };
}

describe('worker routing', () => {
  it('returns health metadata with no-store on /healthz using default build', async () => {
    const { assets, requests } = createFakeAssets();
    const env: WorkerEnv = { ASSETS: assets };

    const response = await handleRequest(new Request('https://example.com/healthz'), env);

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('content-type')).toContain('application/json');
    expect(await response.json()).toEqual({
      ok: true,
      build: 'dev',
      engine: '0.0.0',
      schema: '1',
      ranking: 'fit-1',
      tzdb: 'pending',
    });
    expect(requests).toEqual([]);
  });

  it('uses BUILD env var when provided on /healthz', async () => {
    const { assets } = createFakeAssets();
    const env: WorkerEnv = { ASSETS: assets, BUILD: 'sha-1234' };

    const response = await handleRequest(new Request('https://example.com/healthz'), env);
    const body = (await response.json()) as { build: string };

    expect(body.build).toBe('sha-1234');
  });

  it('returns 501 not_implemented with no-store on /mcp and /mcp/*', async () => {
    const { assets, requests } = createFakeAssets();
    const env: WorkerEnv = { ASSETS: assets };

    for (const path of ['/mcp', '/mcp/', '/mcp/tools']) {
      const response = await handleRequest(
        new Request(`https://example.com${path}`, { method: 'POST' }),
        env,
      );

      expect(response.status).toBe(501);
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(response.headers.get('content-type')).toContain('application/json');
      expect(await response.json()).toEqual({ error: 'not_implemented' });
    }

    expect(requests).toEqual([]);
  });

  it('delegates non-worker routes including /mcp-docs to ASSETS', async () => {
    const { assets, requests } = createFakeAssets();
    const env: WorkerEnv = { ASSETS: assets };

    for (const path of ['/', '/some/route', '/mcp-docs']) {
      const response = await worker.fetch(new Request(`https://example.com${path}`), env);

      expect(response.status).toBe(200);
      expect(await response.text()).toBe('<html><body>SPA</body></html>');
    }

    expect(requests).toEqual(['/', '/some/route', '/mcp-docs']);
  });
});
