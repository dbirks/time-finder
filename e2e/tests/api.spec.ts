import { expect, test } from '@playwright/test';

/**
 * API behaviour of the served app (same worker serves the SPA, /healthz
 * and /mcp). Runs against local preview or the live URL alike.
 */
test.describe('api', () => {
  test('GET /healthz returns JSON with tzdb 2026f', async ({ request }) => {
    const res = await request.get('/healthz');
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toContain('application/json');
    const body = (await res.json()) as { tzdb?: string };
    expect(body.tzdb).toBe('2026f');
  });

  test('GET /mcp is served by the worker, not the SPA', async ({ request }) => {
    const res = await request.get('/mcp');
    expect(res.headers()['content-type'] ?? '').not.toContain('text/html');
  });

  test('GET /anything-else falls back to the SPA HTML', async ({ request }) => {
    const res = await request.get('/anything-else');
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toContain('text/html');
    expect(await res.text()).toContain('<div id="root"');
  });
});
