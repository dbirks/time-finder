/**
 * Time Finder production Worker entry (docs/MCP_SPEC.md, ADR-0001/0004).
 *
 * Routing:
 * - `/healthz` → version metadata (no-store).
 * - `/mcp` (exact) → guards (origin/host/rate limit/body) → SDK MCP handler
 *   with a fresh McpServer per request (stateless).
 * - `/mcp/*` → 404 JSON `not_found` (never SPA HTML fallback).
 * - `/app` (and `/app/`) → the SPA shell, so share links (ADR-0011) resolve
 *   without relying on the static-assets not-found handling. The query string
 *   is never read, logged, forwarded or stored: the shell is byte-identical for
 *   every link, so asset caching is unaffected. See docs/privacy.md.
 * - everything else → static assets (env.ASSETS).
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
 * Handles incoming HTTP requests for `/healthz`, `/mcp` and the static
 * asset fallback.
 */
export async function handleRequest(request: Request, env: WorkerEnv): Promise<Response> {
  const { pathname } = new URL(request.url);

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
    // the shell for `/index.html` with the query string dropped, so nothing
    // about the link is read, logged or handed to the asset layer.
    const shell = new Request(new URL('/index.html', request.url), {
      method: 'GET',
      headers: request.headers,
      redirect: 'manual',
    });
    return withBaselineSecurity(await env.ASSETS.fetch(shell));
  }

  return env.ASSETS.fetch(request);
}

const worker = {
  fetch(request: Request, env: WorkerEnv): Promise<Response> {
    return handleRequest(request, env);
  },
};

export default worker;
