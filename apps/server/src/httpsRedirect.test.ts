/**
 * Round 22 stage two: plain-http requests on the canonical host (or its
 * www alias) upgrade to https in one hop. GET/HEAD answer 301 with the same
 * path, query and hash; every other method answers 403 JSON so a POST body
 * is never silently replayed. localhost, 127.0.0.1 and an unset
 * CANONICAL_HOST never redirect; the workers.dev rules are unchanged.
 */
import { describe, expect, it } from 'vitest';

import { handleRequest, httpUpgradeRedirect, type AssetsFetcher, type WorkerEnv } from './worker';

const CANONICAL = 'timezonepie.com';
const LEGACY_DEV = 'https://time-finder.pig.workers.dev';

function createFakeAssets(): { assets: AssetsFetcher; urls: string[] } {
  const urls: string[] = [];
  const assets: AssetsFetcher = {
    async fetch(request: Request): Promise<Response> {
      urls.push(request.url);
      return new Response('<html><body>SPA</body></html>', {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      });
    },
  };
  return { assets, urls };
}

function envWithCanonical(assets: AssetsFetcher): WorkerEnv {
  return { ASSETS: assets, CANONICAL_HOST: CANONICAL };
}

describe('httpUpgradeRedirect (pure helper)', () => {
  it('returns null when CANONICAL_HOST is unset or empty', () => {
    expect(httpUpgradeRedirect(new URL(`http://${CANONICAL}/app`), undefined)).toBeNull();
    expect(httpUpgradeRedirect(new URL(`http://${CANONICAL}/app`), '')).toBeNull();
  });

  it('returns null for https URLs (nothing to upgrade)', () => {
    expect(httpUpgradeRedirect(new URL(`https://${CANONICAL}/app`), CANONICAL)).toBeNull();
    expect(httpUpgradeRedirect(new URL(`https://www.${CANONICAL}/app`), CANONICAL)).toBeNull();
  });

  it('returns the https Location for http on the canonical host and the www alias', () => {
    const share = '/app?zones=America/New_York&date=2026-12-07&len=30&at=10:00';
    const expected = `https://${CANONICAL}${share}`;
    expect(httpUpgradeRedirect(new URL(`http://${CANONICAL}${share}`), CANONICAL)).toBe(expected);
    expect(httpUpgradeRedirect(new URL(`http://www.${CANONICAL}${share}`), CANONICAL)).toBe(
      expected,
    );
  });

  it('keeps path, query and hash byte for byte', () => {
    expect(httpUpgradeRedirect(new URL('http://timezonepie.com/app?x=1#noon'), CANONICAL)).toBe(
      `https://${CANONICAL}/app?x=1#noon`,
    );
    // An empty query stays empty: no dangling "?".
    expect(httpUpgradeRedirect(new URL(`http://${CANONICAL}/app?`), CANONICAL)).toBe(
      `https://${CANONICAL}/app`,
    );
    // A query with an empty value keeps it.
    expect(httpUpgradeRedirect(new URL(`http://${CANONICAL}/app?q=`), CANONICAL)).toBe(
      `https://${CANONICAL}/app?q=`,
    );
  });

  it('never fires for localhost, the loopback address or other hosts', () => {
    expect(httpUpgradeRedirect(new URL('http://localhost:9411/app'), CANONICAL)).toBeNull();
    expect(httpUpgradeRedirect(new URL('http://127.0.0.1:9411/app'), CANONICAL)).toBeNull();
    // The legacy workers.dev host keeps its own rules (canonicalRedirect).
    expect(
      httpUpgradeRedirect(new URL('http://time-finder.pig.workers.dev/app'), CANONICAL),
    ).toBeNull();
    expect(httpUpgradeRedirect(new URL('https://evil.example/app'), CANONICAL)).toBeNull();
  });

  it('builds the Location from CANONICAL_HOST only: odd input cannot move the host', () => {
    // A protocol-relative-looking path stays a path on the canonical host.
    expect(httpUpgradeRedirect(new URL(`http://${CANONICAL}//evil.example/x`), CANONICAL)).toBe(
      `https://${CANONICAL}//evil.example/x`,
    );
    // Encoded characters are preserved as-is.
    expect(
      httpUpgradeRedirect(
        new URL('http://timezonepie.com/app%20rim?zones=America%2FNew_York'),
        CANONICAL,
      ),
    ).toBe(`https://${CANONICAL}/app%20rim?zones=America%2FNew_York`);
    // A userinfo trick does not make the canonical host the target host.
    expect(
      httpUpgradeRedirect(new URL('http://timezonepie.com@evil.example/'), CANONICAL),
    ).toBeNull();
  });
});

describe('worker plain-http upgrade', () => {
  it('answers 301 to https for GET on the canonical host root (the measured 200 case)', async () => {
    const { assets, urls } = createFakeAssets();
    const env = envWithCanonical(assets);

    const response = await handleRequest(new Request(`http://${CANONICAL}/`), env);

    expect(response.status).toBe(301);
    expect(response.headers.get('location')).toBe(`https://${CANONICAL}/`);
    expect(response.headers.get('cache-control')).toBe('public, max-age=3600');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('x-frame-options')).toBe('DENY');
    expect(urls).toEqual([]);
  });

  it('keeps the share query and hash byte for byte for GET', async () => {
    const { assets } = createFakeAssets();
    const env = envWithCanonical(assets);

    const response = await handleRequest(
      new Request(
        `http://${CANONICAL}/app?zones=America/New_York&date=2026-12-07&len=30&at=10:00#noon`,
      ),
      env,
    );

    expect(response.status).toBe(301);
    expect(response.headers.get('location')).toBe(
      `https://${CANONICAL}/app?zones=America/New_York&date=2026-12-07&len=30&at=10:00#noon`,
    );
  });

  it('redirects HEAD as well', async () => {
    const { assets } = createFakeAssets();
    const env = envWithCanonical(assets);

    const response = await handleRequest(
      new Request(`http://${CANONICAL}/`, { method: 'HEAD' }),
      env,
    );

    expect(response.status).toBe(301);
    expect(response.headers.get('location')).toBe(`https://${CANONICAL}/`);
  });

  it('redirects the www alias in one hop straight to the canonical host', async () => {
    const { assets } = createFakeAssets();
    const env = envWithCanonical(assets);

    const response = await handleRequest(new Request(`http://www.${CANONICAL}/app?x=1`), env);

    expect(response.status).toBe(301);
    const location = response.headers.get('location') ?? '';
    expect(location).toBe(`https://${CANONICAL}/app?x=1`);
    // One hop: the target is the canonical host, never the www alias.
    expect(new URL(location).host).toBe(CANONICAL);
  });

  it('redirects GET and HEAD on /mcp and /healthz too', async () => {
    const { assets } = createFakeAssets();
    const env = envWithCanonical(assets);

    for (const url of [
      `http://${CANONICAL}/mcp`,
      `http://${CANONICAL}/healthz`,
      `http://www.${CANONICAL}/mcp`,
    ]) {
      for (const method of ['GET', 'HEAD'] as const) {
        const response = await handleRequest(new Request(url, { method }), env);
        expect(response.status).toBe(301);
        expect(response.headers.get('location')).toBe(
          `https://${CANONICAL}${new URL(url).pathname}`,
        );
      }
    }
  });

  it('answers 403 JSON for any other method over http, body never replayed', async () => {
    const { assets, urls } = createFakeAssets();
    const env = envWithCanonical(assets);

    for (const method of ['POST', 'PUT', 'DELETE', 'PATCH'] as const) {
      const response = await handleRequest(
        new Request(`http://${CANONICAL}/mcp`, {
          method,
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize' }),
        }),
        env,
      );
      expect(response.status).toBe(403);
      expect(response.headers.get('content-type')).toBe('application/json; charset=utf-8');
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(response.headers.get('x-content-type-options')).toBe('nosniff');
      const body = (await response.json()) as { error: { code: string; message: string } };
      expect(body.error.code).toBe('https_required');
      expect(body.error.message).toBe('Use https for this host.');
    }

    // Also for non-MCP paths: no method over http slips through.
    const put = await handleRequest(
      new Request(`http://www.${CANONICAL}/app`, { method: 'PUT', body: 'x' }),
      env,
    );
    expect(put.status).toBe(403);
    expect(urls).toEqual([]);
  });

  it('keeps the Location on the canonical host for odd input', async () => {
    const { assets } = createFakeAssets();
    const env = envWithCanonical(assets);

    const evil = await handleRequest(new Request(`http://${CANONICAL}//evil.example/x`), env);
    expect(evil.status).toBe(301);
    const evilLocation = evil.headers.get('location') ?? '';
    expect(evilLocation).toBe(`https://${CANONICAL}//evil.example/x`);
    expect(new URL(evilLocation).host).toBe(CANONICAL);

    const encoded = await handleRequest(
      new Request('http://timezonepie.com/app%20rim?zones=America%2FNew_York'),
      env,
    );
    expect(encoded.headers.get('location')).toBe(
      `https://${CANONICAL}/app%20rim?zones=America%2FNew_York`,
    );

    const emptyQuery = await handleRequest(new Request(`http://${CANONICAL}/app?`), env);
    expect(emptyQuery.headers.get('location')).toBe(`https://${CANONICAL}/app`);
  });

  it('never redirects localhost or 127.0.0.1, even with CANONICAL_HOST set', async () => {
    const { assets, urls } = createFakeAssets();
    const env = envWithCanonical(assets);

    for (const host of ['localhost:9411', '127.0.0.1:9411']) {
      const response = await handleRequest(new Request(`http://${host}/`), env);
      expect(response.status).toBe(200);
      expect(await response.text()).toBe('<html><body>SPA</body></html>');
    }
    expect(urls).toEqual([`http://localhost:9411/`, `http://127.0.0.1:9411/`]);
  });

  it('never redirects when CANONICAL_HOST is unset', async () => {
    const { assets, urls } = createFakeAssets();
    const env: WorkerEnv = { ASSETS: assets };

    const response = await handleRequest(new Request(`http://${CANONICAL}/app?x=1`), env);

    expect(response.status).toBe(200);
    expect(await response.text()).toBe('<html><body>SPA</body></html>');
    // /app rewrites to the shell at / with the query dropped (ADR-0011),
    // on every host when CANONICAL_HOST is unset.
    expect(urls).toEqual([`http://${CANONICAL}/`]);
  });

  it('leaves the workers.dev rules untouched', async () => {
    const { assets } = createFakeAssets();
    const env = envWithCanonical(assets);

    const response = await handleRequest(new Request(`${LEGACY_DEV}/app?x=1`), env);
    expect(response.status).toBe(301);
    expect(response.headers.get('location')).toBe(`https://${CANONICAL}/app?x=1`);

    // The www redirect over https (every method) is unchanged too.
    const www = await handleRequest(
      new Request(`https://www.${CANONICAL}/app?x=1`, { method: 'POST' }),
      env,
    );
    expect(www.status).toBe(301);
    expect(www.headers.get('location')).toBe(`https://${CANONICAL}/app?x=1`);
  });
});
