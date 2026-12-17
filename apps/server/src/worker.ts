/**
 * Time Finder production Worker entry (docs/MCP_SPEC.md, ADR-0001/0004).
 *
 * Routing:
 * - Canonical-host redirect (ADR-0023 item 1, `CANONICAL_HOST` set): 301 to
 *   `https://<CANONICAL_HOST>` with the same path, query and hash for the
 *   `www.` alias and the legacy workers.dev host. `/mcp`, `/mcp/*` and
 *   `/healthz` are served on every host and never redirect.
 * - Plain-http upgrade (round 22 stage two): an `http:` request on the
 *   canonical host or its `www.` alias gets a 301 to `https://<canonical>`
 *   for GET and HEAD (one hop, including `/mcp` and `/healthz`); any other
 *   method answers 403 JSON so a POST body is never silently replayed.
 *   localhost, 127.0.0.1 and an unset `CANONICAL_HOST` never redirect.
 * - `/healthz` → version metadata (no-store).
 * - `/mcp` (exact) → guards (origin/host/rate limit/body) → SDK MCP handler
 *   with a fresh McpServer per request (stateless).
 * - `/mcp/*` → 404 JSON `not_found` (never SPA HTML fallback).
 * - PWA gating (ADR-0023 item 2): on a workers.dev host `/manifest.webmanifest`
 *   and `/sw.js` answer 404 no-store, so no installs happen from the old
 *   address; every other host serves them from ASSETS.
 * - `/app` (and `/app/`) → the SPA shell, so share links (ADR-0011) resolve
 *   without relying on the static-assets not-found handling. The query string
 *   is never read, logged, forwarded or stored: the shell is byte-identical for
 *   every link, so asset caching is unaffected. See docs/privacy.md.
 * - everything else → static assets (env.ASSETS).
 * - Every HTML response (/, /app, /app/ and the single-page fallback, 200 and
 *   304, GET and HEAD) is finished here by content type with
 *   `Cache-Control: no-cache, no-transform`: Cloudflare Web Analytics injects
 *   its beacon script into HTML unless `no-transform` is set, and the strict
 *   CSP would block it with a console error on every load. JSON, scripts,
 *   images and /sw.js keep their own caching. See docs/privacy.md and
 *   `apps/web/public/_headers`.
 *
 * Core rules: no request bodies and no query strings are logged; all
 * timestamps come from the pinned tz provider, never host Intl.
 */
import { versions } from '@time-finder/core';
import { createProvider, type TzProvider } from '@time-finder/timezones';

import {
  clientKeyFromCloudflare,
  guardMcpRequest,
  jsonError,
  rebuildRequest,
  type GuardConfig,
  type GuardDeps,
  type RateLimiter,
} from './guards';
import { mcpFetch } from './mcp';

export interface AssetsFetcher {
  fetch(request: Request): Promise<Response>;
}

export interface WorkerEnv {
  ASSETS: AssetsFetcher;
  /** Cloudflare rate limit binding (wrangler `ratelimits: MCP_RATE_LIMITER`). */
  MCP_RATE_LIMITER?: RateLimiter | undefined;
  /** Deployment build identifier (wrangler `vars.BUILD`). */
  BUILD?: string | undefined;
  /** Optional comma/whitespace-separated extra public host names (e.g.
   *  a custom domain) added to the host/origin allowlists. */
  PUBLIC_HOSTS?: string | undefined;
  /** Canonical host name (e.g. `timezonepie.com`). Unset: no redirect and
   *  the app behaves as today. Set: `www.<CANONICAL_HOST>` and the legacy
   *  workers.dev host answer 301 to `https://<CANONICAL_HOST>` (except
   *  `/mcp`, `/mcp/*` and `/healthz`), and both hosts join the MCP
   *  allowlists (https only). Stage two of ADR-0023. When set, plain-http
   *  requests on the canonical host or its `www.` alias also upgrade to
   *  https (GET/HEAD: 301; other methods: 403 JSON). */
  CANONICAL_HOST?: string | undefined;
}

/** Maximum MCP request body in bytes (spec proposes 64 KiB). */
const MAX_BODY_BYTES = 65_536;

const WORKERS_DEV_HOST = /^time-finder\.[a-z0-9-]+\.workers\.dev$/;
const WORKERS_DEV_ORIGIN = /^https:\/\/time-finder\.[a-z0-9-]+\.workers\.dev$/;
const LOCAL_HOST = /^localhost:\d+$/;
const LOCAL_HOST_ORIGIN = /^http:\/\/localhost:\d+$/;
const LOOPBACK_HOST = /^127\.0\.0\.1:\d+$/;
const LOOPBACK_HOST_ORIGIN = /^http:\/\/127\.0\.0\.1:\d+$/;

/**
 * Guard configuration. Base allowlists per docs/MCP_SPEC.md "Proposed
 * limits"; `PUBLIC_HOSTS` (exact host names) are appended at request time.
 */
function guardConfig(env: WorkerEnv): GuardConfig {
  const hosts: (string | RegExp)[] = [WORKERS_DEV_HOST, LOCAL_HOST, LOOPBACK_HOST];
  const origins: (string | RegExp)[] = [
    WORKERS_DEV_ORIGIN,
    LOCAL_HOST_ORIGIN,
    LOOPBACK_HOST_ORIGIN,
  ];
  for (const host of parseHostList(env.PUBLIC_HOSTS)) {
    hosts.push(host);
    origins.push(new RegExp(`^https?://${escapeRegExp(host)}(:\\d+)?$`));
  }
  // ADR-0023 item 1 stage two: the canonical host and its www alias join the
  // MCP host/origin allowlists (https only, no port).
  if (env.CANONICAL_HOST !== undefined && env.CANONICAL_HOST !== '') {
    for (const host of [env.CANONICAL_HOST, `www.${env.CANONICAL_HOST}`]) {
      hosts.push(host);
      origins.push(new RegExp(`^https://${escapeRegExp(host)}$`));
    }
  }
  return { allowedOrigins: origins, allowedHosts: hosts, maxBodyBytes: MAX_BODY_BYTES };
}

function parseHostList(value: string | undefined): string[] {
  if (value === undefined || value.trim() === '') return [];
  return value
    .split(/[,\s]+/)
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * The tz provider is immutable and independent of request state, so it is
 * created ONCE per isolate, lazily on first use (creating it at module
 * scope would pay the tz data parse cost on every cold start before the
 * first byte of any response).
 */
let tzProvider: TzProvider | null = null;

function tz(): TzProvider {
  if (tzProvider === null) tzProvider = createProvider();
  return tzProvider;
}

function buildOf(env: WorkerEnv): string {
  return typeof env.BUILD === 'string' && env.BUILD.length > 0 ? env.BUILD : 'dev';
}

const NO_STORE_JSON_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
} as const;

/**
 * Baseline security headers for Worker-generated responses (/healthz, /mcp,
 * JSON errors). Mirrors `apps/web/public/_headers`, which covers only static
 * asset responses; those must not get these twice (they are already set by
 * the _headers file).
 */
const BASELINE_SECURITY_HEADERS: Record<string, string> = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy':
    'camera=(), geolocation=(), microphone=(), payment=(), usb=(), interest-cohort=()',
  'cross-origin-opener-policy': 'same-origin',
  'x-frame-options': 'DENY',
};

function withBaselineSecurity(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(BASELINE_SECURITY_HEADERS)) {
    if (!headers.has(name)) headers.set(name, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function withNoStore(response: Response): Response {
  if (response.headers.get('cache-control') === 'no-store') return response;
  const headers = new Headers(response.headers);
  headers.set('cache-control', 'no-store');
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

/**
 * Finishes every HTML response with `Cache-Control: no-cache, no-transform`
 * (round 24, r24-nobeacon). Cloudflare Web Analytics adds a
 * `beacon.min.js` script tag to HTML responses unless the response carries
 * `no-transform`; our strict CSP blocks that script, so without the flag the
 * browser logs a console error on every page load. Applied by content type
 * at the two points where HTML leaves the Worker (the `/app` shell and the
 * asset fallback that also serves `/` and the single-page fallback), so 200
 * and 304, GET and HEAD are all covered while JSON, scripts, images and
 * /sw.js are untouched. The value is set unconditionally for HTML: workerd
 * answers the single-page fallback with its own
 * `public, max-age=0, must-revalidate, no-transform`, which is replaced.
 * Mirrors `apps/web/public/_headers`.
 */
function finishHtml(response: Response): Response {
  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('text/html')) return response;
  const headers = new Headers(response.headers);
  headers.set('cache-control', 'no-cache, no-transform');
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

/**
 * Canonical-host redirect target (README "Do the domain move first" item 2,
 * ADR-0023 item 1). Pure: returns the `Location` value for requests whose
 * host is the `www.` alias or the legacy workers.dev address, or null when
 * the request stays where it is. The Location is always built from
 * `canonicalHost` itself — never from a request header — so a path like
 * `//evil.com/x` cannot change the target host.
 */
export function canonicalRedirect(url: URL, canonicalHost: string | undefined): string | null {
  if (canonicalHost === undefined || canonicalHost === '') return null;
  const host = url.hostname;
  // Never redirect localhost, the loopback address or the canonical host.
  if (host === canonicalHost || host === 'localhost' || host === '127.0.0.1') return null;
  // MCP clients may not follow a redirect on POST; healthz is an ops probe.
  if (pathnameIsNoRedirect(url.pathname)) return null;
  if (host !== `www.${canonicalHost}` && !WORKERS_DEV_HOST.test(host)) return null;
  return `https://${canonicalHost}${url.pathname}${url.search}${url.hash}`;
}

function pathnameIsNoRedirect(pathname: string): boolean {
  return pathname === '/mcp' || pathname === '/healthz' || pathname.startsWith('/mcp/');
}

/**
 * Plain-http scheme upgrade (round 22 stage two). Pure: returns the
 * `Location` value for requests whose URL is `http:` on the canonical host
 * or its `www.` alias, or null when the request stays where it is. Never
 * fires for localhost, the loopback address or an unset/empty
 * `CANONICAL_HOST`, and never for the legacy workers.dev host (its rules
 * in `canonicalRedirect` are unchanged). The Location is always built from
 * `canonicalHost` itself — never from a request header — so odd input such
 * as a path starting with `//evil.example` cannot move the target host.
 */
export function httpUpgradeRedirect(url: URL, canonicalHost: string | undefined): string | null {
  if (canonicalHost === undefined || canonicalHost === '') return null;
  if (url.protocol !== 'http:') return null;
  const host = url.hostname;
  // Never upgrade localhost or the loopback address (local dev is plain http).
  if (host === 'localhost' || host === '127.0.0.1') return null;
  if (host !== canonicalHost && host !== `www.${canonicalHost}`) return null;
  return `https://${canonicalHost}${url.pathname}${url.search}${url.hash}`;
}

/** PWA files served only on non-workers.dev hosts (ADR-0023 item 2). */
const PWA_ONLY_PATHS = new Set(['/manifest.webmanifest', '/sw.js']);

/** Status 304 is a conditional GET answer, not a redirect; the other 3xx are. */
function isShellRedirectStatus(status: number): boolean {
  return status >= 300 && status < 400 && status !== 304;
}

function sameOriginUrl(location: string, base: URL): URL | null {
  let target: URL;
  try {
    target = new URL(location, base);
  } catch {
    return null;
  }
  return target.origin === base.origin ? target : null;
}

function badShellRedirect(): Response {
  return new Response(null, {
    status: 502,
    statusText: 'Bad Gateway',
    headers: { 'cache-control': 'no-store' },
  });
}

/**
 * Fetches the SPA shell for `/app` and `/app/` from the asset binding at `/`,
 * with the query string dropped. The static-asset binding answers `/index.html`
 * with a 307 to `/` (html_handling auto-trailing-slash), so the shell must be
 * asked for at `/`, which also carries the `_headers` entries for `/`
 * (Content-Security-Policy and Cache-Control: no-cache, no-transform). If the binding does
 * redirect the shell, never pass the redirect on: fetch its same-origin target
 * exactly once. A cross-origin target or a redirect that survives the one
 * follow-up becomes a plain 502 so no shell redirect reaches a link holder.
 */
async function fetchShell(request: Request, env: WorkerEnv): Promise<Response> {
  const shellUrl = new URL('/', request.url);
  const headers = new Headers(request.headers);
  const method = request.method === 'HEAD' ? 'HEAD' : 'GET';
  const init: RequestInit = { method, headers, redirect: 'manual' };

  const first = await env.ASSETS.fetch(new Request(shellUrl, init));
  if (!isShellRedirectStatus(first.status)) return first;

  const location = first.headers.get('location');
  const target = location === null ? null : sameOriginUrl(location, shellUrl);
  if (target === null) return badShellRedirect();
  const followed = await env.ASSETS.fetch(new Request(target, init));
  return isShellRedirectStatus(followed.status) ? badShellRedirect() : followed;
}

/**
 * Handles incoming HTTP requests for the canonical-host redirect, `/healthz`,
 * `/mcp`, PWA-file gating and the static asset fallback.
 */
export async function handleRequest(request: Request, env: WorkerEnv): Promise<Response> {
  const url = new URL(request.url);
  const { pathname } = url;

  // Plain-http on the canonical host family (round 22 stage two): GET and
  // HEAD upgrade to https in one hop, including `/mcp` and `/healthz`;
  // every other method answers 403 JSON so a POST body is never silently
  // replayed. Runs before the www/workers.dev redirect so an http request
  // never mixes the two rules.
  const upgrade = httpUpgradeRedirect(url, env.CANONICAL_HOST);
  if (upgrade !== null) {
    if (request.method === 'GET' || request.method === 'HEAD') {
      return withBaselineSecurity(
        new Response(null, {
          status: 301,
          headers: {
            location: upgrade,
            'cache-control': 'public, max-age=3600',
          },
        }),
      );
    }
    return withBaselineSecurity(jsonError(403, 'https_required', 'Use https for this host.'));
  }

  // Runs before everything else, for every method (GET, HEAD, POST, ...).
  const redirect = canonicalRedirect(url, env.CANONICAL_HOST);
  if (redirect !== null) {
    return withBaselineSecurity(
      new Response(null, {
        status: 301,
        headers: {
          location: redirect,
          'cache-control': 'public, max-age=3600',
        },
      }),
    );
  }

  // On the legacy workers.dev host the PWA files never ship: installed web
  // apps belong to the canonical address (redirect wins when set above).
  if (WORKERS_DEV_HOST.test(url.hostname) && PWA_ONLY_PATHS.has(pathname)) {
    return withBaselineSecurity(jsonError(404, 'not_found', 'No such file.'));
  }

  if (pathname === '/healthz') {
    const provider = tz();
    const v = versions(provider);
    return withBaselineSecurity(
      Response.json(
        {
          ok: true,
          build: buildOf(env),
          engine: v.engine,
          schema: v.schema,
          ranking: v.ranking,
          tzdb: v.tzdb,
        },
        { status: 200, headers: NO_STORE_JSON_HEADERS },
      ),
    );
  }

  if (pathname === '/mcp') {
    try {
      const guardDeps: GuardDeps = {
        clientKey: clientKeyFromCloudflare(request),
      };
      if (env.MCP_RATE_LIMITER !== undefined) {
        guardDeps.rateLimiter = env.MCP_RATE_LIMITER;
      }
      const result = await guardMcpRequest(request, guardConfig(env), guardDeps);
      if (!result.ok) return withBaselineSecurity(result.response);
      return withBaselineSecurity(
        withNoStore(
          await mcpFetch(rebuildRequest(request, result.body), {
            tz: tz(),
            build: buildOf(env),
          }),
        ),
      );
    } catch {
      // Never leak internals or request content: generic 500, no logging.
      return withBaselineSecurity(jsonError(500, 'internal_error', 'Internal error.'));
    }
  }

  if (pathname.startsWith('/mcp/')) {
    return withBaselineSecurity(jsonError(404, 'not_found', 'No MCP route at this path.'));
  }

  if (pathname === '/app' || pathname === '/app/') {
    // Share links carry zones/date/len/at in the query string (ADR-0011). Serve
    // the shell from `/` with the query string dropped, so nothing about the
    // link is read, logged or handed to the asset layer. `/index.html` answers
    // 307 to `/` (html_handling auto-trailing-slash), which broke share links.
    // finishHtml adds `no-transform` so Cloudflare never injects its beacon.
    return withBaselineSecurity(finishHtml(await fetchShell(request, env)));
  }

  // Covers `/` itself and the single-page-application fallback for unknown
  // paths: both are HTML and get `no-transform` against the Cloudflare beacon.
  return finishHtml(await env.ASSETS.fetch(request));
}

const worker = {
  fetch(request: Request, env: WorkerEnv): Promise<Response> {
    return handleRequest(request, env);
  },
};

export default worker;
