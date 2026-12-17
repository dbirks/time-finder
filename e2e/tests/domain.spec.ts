/**
 * The domain move (ADR-0023 stage two, docs/DEPLOYMENT.md "Moving to
 * timezonepie.com"). Runs only against the live canonical domain: every
 * test here checks behaviour that exists nowhere else — the legacy
 * workers.dev host and the `www.` alias 301 to `https://timezonepie.com`,
 * `/healthz` and `/mcp` answer on every host without a redirect, the PWA
 * files, the og image and the http→https upgrade serve on the canonical
 * host, and the service worker becomes active on the real domain. Any
 * other E2E_BASE_URL (localhost, a workers.dev host) skips the whole file.
 */

import { expect, test } from '@playwright/test';

import { WORKED_LINK, expectOneScreen, skipIntro } from './helpers';

const CANONICAL = 'https://timezonepie.com';
const LEGACY_DEV = 'https://time-finder.pig.workers.dev';
const WWW_ALIAS = 'https://www.timezonepie.com';

/** True only for the live canonical domain (trailing slash tolerated). */
const IS_CANONICAL_LIVE = (process.env.E2E_BASE_URL ?? '').replace(/\/+$/, '') === CANONICAL;

/** Tokyo + London share link: December 2026, JST and GMT badges. */
const TOKYO_LONDON_QUERY = '/app?zones=Asia/Tokyo,Europe/London&date=2026-12-14&len=30&at=15:00';

/** The MCP initialize request body (same shape as apps/server/src/worker.test.ts). */
const MCP_INITIALIZE = JSON.stringify({
  jsonrpc: '2.0',
  id: 1,
  method: 'initialize',
  params: {
    protocolVersion: '2025-03-26',
    capabilities: {},
    clientInfo: { name: 'domain-spec', version: '0.0.0' },
  },
});
const MCP_HEADERS = {
  'content-type': 'application/json',
  accept: 'application/json, text/event-stream',
};

/** Reads a JSON-RPC answer that may arrive as JSON or as one SSE data line. */
async function jsonRpcBody(res: {
  headers(): Record<string, string>;
  text(): Promise<string>;
}): Promise<Record<string, unknown>> {
  const text = await res.text();
  const type = res.headers()['content-type'] ?? '';
  if (type.includes('json')) return JSON.parse(text) as Record<string, unknown>;
  const dataLine = text.split('\n').find((line) => line.startsWith('data: '));
  return JSON.parse((dataLine ?? '').slice(6).trim()) as Record<string, unknown>;
}

test.describe('domain (timezonepie.com)', () => {
  test.skip(!IS_CANONICAL_LIVE, 'domain checks run only against https://timezonepie.com');

  test('the legacy workers.dev host 301s to the canonical host, path and query kept', async ({
    request,
  }) => {
    const res = await request.get(`${LEGACY_DEV}${TOKYO_LONDON_QUERY}`, { maxRedirects: 0 });
    expect(res.status()).toBe(301);
    expect(res.headers()['location']).toBe(`${CANONICAL}${TOKYO_LONDON_QUERY}`);
  });

  test('a browser opening the legacy link lands on the domain and shows JST and GMT', async ({
    page,
  }) => {
    await skipIntro(page);
    const response = await page.goto(`${LEGACY_DEV}${TOKYO_LONDON_QUERY}`);
    expect(response?.status()).toBe(200);
    expect(page.url()).toBe(`${CANONICAL}${TOKYO_LONDON_QUERY}`);
    await expectOneScreen(page);
    const badges = page.locator('.tf-polar-map--hero .tf-map-badge');
    await expect(badges.filter({ hasText: /^JST/ })).toHaveCount(1);
    await expect(badges.filter({ hasText: /^GMT/ })).toHaveCount(1);
  });

  test('the www. alias 301s to the apex, query kept', async ({ request }) => {
    const res = await request.get(`${WWW_ALIAS}/app?zones=Asia/Tokyo`, { maxRedirects: 0 });
    expect(res.status()).toBe(301);
    expect(res.headers()['location']).toBe(`${CANONICAL}/app?zones=Asia/Tokyo`);
  });

  test('/healthz answers 200 with no redirect on every host', async ({ request }) => {
    for (const host of [CANONICAL, LEGACY_DEV, WWW_ALIAS]) {
      const res = await request.get(`${host}/healthz`, { maxRedirects: 0 });
      expect(res.status(), `${host}/healthz answers 200`).toBe(200);
      expect(res.headers()['content-type']).toContain('application/json');
      const body = (await res.json()) as { ok?: boolean };
      expect(body.ok).toBe(true);
    }
  });

  test('POST /mcp initialize answers 200 on every host, no redirect', async ({ request }) => {
    for (const host of [CANONICAL, LEGACY_DEV, WWW_ALIAS]) {
      const res = await request.post(`${host}/mcp`, {
        headers: MCP_HEADERS,
        data: MCP_INITIALIZE,
        maxRedirects: 0,
      });
      expect(res.status(), `${host}/mcp answers 200`).toBe(200);
      const body = await jsonRpcBody(res);
      expect(body.error, `${host}/mcp returns no error`).toBeUndefined();
      expect(body.result).toBeTruthy();
    }
  });

  test('the PWA files and the og image serve on the canonical host', async ({ request }) => {
    const manifest = await request.get(`${CANONICAL}/manifest.webmanifest`, { maxRedirects: 0 });
    expect(manifest.status()).toBe(200);
    expect(manifest.headers()['content-type']).toContain('application/manifest+json');

    const sw = await request.get(`${CANONICAL}/sw.js`, { maxRedirects: 0 });
    expect(sw.status()).toBe(200);
    expect(sw.headers()['content-type']).toContain('javascript');
    expect(sw.headers()['cache-control']).toContain('no-cache');

    const og = await request.get(`${CANONICAL}/og-image.png`, { maxRedirects: 0 });
    expect(og.status()).toBe(200);
    expect(og.headers()['content-type']).toBe('image/png');
  });

  test('plain http upgrades to https with the path and query kept', async ({ request }) => {
    const res = await request.get('http://timezonepie.com/app?zones=Asia/Tokyo', {
      maxRedirects: 0,
    });
    expect([301, 308], 'http answers a permanent redirect').toContain(res.status());
    expect(res.headers()['location']).toBe(`${CANONICAL}/app?zones=Asia/Tokyo`);
  });

  test('a live page load injects no script from another host and logs no console error', async ({
    page,
  }) => {
    // Cloudflare Web Analytics injects a beacon.min.js <script> into HTML
    // unless the response carries `Cache-Control: no-transform`; the strict
    // CSP blocks it and the violation logs a console error on every load
    // (round 24, r24-nobeacon).
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    await skipIntro(page);
    await page.goto(`${CANONICAL}${TOKYO_LONDON_QUERY}`);
    await expectOneScreen(page);
    const foreignScripts = await page.evaluate(() =>
      Array.from(document.scripts)
        .map((script) => script.src)
        .filter(
          (src) =>
            src !== '' && new URL(src, window.location.href).origin !== window.location.origin,
        ),
    );
    expect(foreignScripts, 'no script tag from another host').toEqual([]);
    expect(consoleErrors, 'no console error on load').toEqual([]);
  });

  test('the service worker becomes active on the real domain', async ({ page }) => {
    await skipIntro(page);
    await page.goto(WORKED_LINK);
    await expectOneScreen(page);
    // README "Updates": the worker registers on timezonepie.com and takes
    // control once it is active (pwaStore waits for the same build).
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null, undefined, {
      timeout: 30_000,
    });
    await expect
      .poll(
        async () =>
          page.evaluate(async () => {
            const registration = await navigator.serviceWorker.getRegistration();
            return registration?.active?.state ?? 'none';
          }),
        { timeout: 10_000 },
      )
      .toBe('activated');
  });
});
