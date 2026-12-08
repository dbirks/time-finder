/**
 * Runtime-agnostic MCP request guards (production version of the S2 spike's
 * pre-SDK checks). Wired in front of the MCP handler by the worker.
 *
 * Implements docs/MCP_SPEC.md "Proposed limits":
 * - Host/authority validation (421 misdirected_request)
 * - Origin allowlist with malformed/opaque-origin rejection (403), absent
 *   Origin allowed (CLI clients omit it)
 * - Rate limiting by trusted platform client IP (CF-Connecting-IP only;
 *   X-Forwarded-For is never trusted) via a Cloudflare RateLimit-style
 *   binding: `ratelimits: [{ name, namespace_id, simple: { limit, period } }]`
 *   in wrangler config, `env.NAME.limit({ key })` at request time
 * - Method, media type, and body-size enforcement on the actual stream
 *   (Content-Length is checked as a fast path but never trusted alone)
 *
 * No shared mutable state: every guardMcpRequest call is independent; the
 * module holds no module-level variables.
 */

/** Static guard configuration. */
export interface GuardConfig {
  /** Exact origin strings or regexes, e.g. /^https:\/\/time-finder\.[a-z0-9-]+\.workers\.dev$/ */
  allowedOrigins: readonly (string | RegExp)[];
  /** Host header values (incl. localhost:port patterns). */
  allowedHosts: readonly (string | RegExp)[];
  /** Maximum request body size in bytes (spec proposes 64 KiB). */
  maxBodyBytes: number;
}

/**
 * Matches the Cloudflare RateLimit binding's `limit({ key, delta? })` method
 * (wrangler `ratelimits` config supplies `limit`/`period`; the method only
 * takes a key). `success: false` means the key exceeded its limit.
 */
export interface RateLimiter {
  limit(opts: { key: string }): Promise<{ success: boolean }>;
}

/**
 * Guard result. On success `body` holds the fully counted request body
 * (ArrayBuffer-backed, so it can be passed directly to a new Request) or
 * null for bodyless methods; the caller rebuilds a Request via
 * rebuildRequest. On failure, `response` is ready to return as-is.
 */
export type GuardResult =
  { ok: true; body: Uint8Array<ArrayBuffer> | null } | { ok: false; response: Response };

/** Dependencies for one guarded request. All optional (local dev needs none). */
export interface GuardDeps {
  rateLimiter?: RateLimiter;
  /** Trusted client identity for rate limiting (e.g. CF-Connecting-IP). */
  clientKey?: string | null;
}

const ALLOWED_METHODS = 'POST, GET, DELETE, OPTIONS';

/**
 * Build a JSON error response: `{ error: { code, message } }`, no-store,
 * content-type application/json. Extra headers (e.g. Retry-After, Allow)
 * are appended after the defaults.
 */
export function jsonError(
  status: number,
  code: string,
  message: string,
  extraHeaders?: Record<string, string>,
): Response {
  const headers: Record<string, string> = {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  };
  for (const [name, value] of Object.entries(extraHeaders ?? {})) {
    headers[name] = value;
  }
  return new Response(JSON.stringify({ error: { code, message } }), { status, headers });
}

/**
 * Trusted Cloudflare client key for rate limiting: the CF-injected
 * CF-Connecting-IP only. Never X-Forwarded-For or any other client-set
 * header (spec: "do not trust arbitrary forwarded headers").
 */
export function clientKeyFromCloudflare(req: Request): string | null {
  return req.headers.get('cf-connecting-ip');
}

function matchesAny(value: string, entries: readonly (string | RegExp)[]): boolean {
  for (const entry of entries) {
    if (entry === undefined) continue;
    if (typeof entry === 'string') {
      if (value === entry) return true;
    } else if (entry.test(value)) {
      return true;
    }
  }
  return false;
}

/**
 * A valid Origin is a serialized origin: scheme://host[:port] with no path,
 * query, fragment, or credentials. The opaque origin string "null" is
 * rejected (spec: "reject malformed/opaque origins").
 */
function isValidOrigin(origin: string): boolean {
  if (origin === 'null') return false;
  try {
    const parsed = new URL(origin);
    return parsed.origin === origin && parsed.username === '' && parsed.password === '';
  } catch {
    return false;
  }
}

/**
 * Content-Type check: media type must be application/json; parameters such
 * as `; charset=utf-8` are allowed. Case-insensitive.
 */
function isJsonContentType(header: string | null): boolean {
  if (header === null) return false;
  const mediaType = (header.split(';')[0] ?? '').trim().toLowerCase();
  return mediaType === 'application/json';
}

/**
 * Read a request body stream with a running byte counter. Oversize is
 * detected the moment the total exceeds `limit` (Content-Length is never
 * trusted) and the stream is cancelled.
 */
async function readBodyWithLimit(
  stream: ReadableStream<Uint8Array>,
  limit: number,
): Promise<{ data: Uint8Array<ArrayBuffer>; oversize: boolean }> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value === undefined || value.byteLength === 0) continue;
      total += value.byteLength;
      if (total > limit) {
        await reader.cancel().catch(() => {});
        chunks.length = 0;
        return { data: new Uint8Array(0), oversize: true };
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const data = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    data.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { data, oversize: false };
}

/**
 * Effective request host: the Host header when present, otherwise the URL
 * authority. (Node's undici Request does not expose Host in the headers
 * map, so the URL fallback keeps the guard testable in plain Node; on
 * workerd the two always agree.)
 */
function requestHost(req: Request): string | null {
  const host = req.headers.get('host');
  if (host !== null && host.length > 0) return host;
  try {
    return new URL(req.url).host;
  } catch {
    return null;
  }
}

/**
 * Guard one request before it reaches the MCP handler.
 *
 * Check order (per MCP_SPEC "Proposed limits"):
 * 1. Method — OPTIONS → 204 (CORS allow headers only for allowed Origin);
 *    POST/GET/DELETE pass through (the SDK answers 405 for GET/DELETE);
 *    anything else → 405 method_not_allowed with Allow header.
 * 2. Host — missing or not allowed → 421 misdirected_request.
 * 3. Origin — present and (opaque, malformed, or not allowed) → 403
 *    forbidden_origin. Absent Origin is allowed (CLI clients).
 * 4. Rate limit — only when both a limiter and a clientKey are supplied;
 *    rejection → 429 rate_limited with Retry-After: 60.
 * 5. POST only — content-type application/json → else 415; declared
 *    Content-Length over the limit → 413 immediately; body stream read with
 *    a byte counter, over the limit → 413 (stream cancelled).
 *
 * On success, the counted body bytes are returned (null for GET/DELETE) so
 * the caller can rebuild a Request via rebuildRequest without re-reading.
 */
export async function guardMcpRequest(
  req: Request,
  cfg: GuardConfig,
  deps: GuardDeps,
): Promise<GuardResult> {
  const method = req.method.toUpperCase();

  // 1. Method.
  if (method === 'OPTIONS') {
    const origin = req.headers.get('origin');
    const originAllowed =
      origin !== null && isValidOrigin(origin) && matchesAny(origin, cfg.allowedOrigins);
    if (!originAllowed) {
      // Plain 204: no CORS allow headers for disallowed or absent Origin.
      return { ok: false, response: new Response(null, { status: 204 }) };
    }
    return {
      ok: false,
      response: new Response(null, {
        status: 204,
        headers: {
          'access-control-allow-origin': origin,
          vary: 'Origin',
          'access-control-allow-methods': 'POST',
          'access-control-allow-headers':
            'content-type, accept, mcp-protocol-version, mcp-session-id',
        },
      }),
    };
  }
  if (method !== 'POST' && method !== 'GET' && method !== 'DELETE') {
    return {
      ok: false,
      response: jsonError(405, 'method_not_allowed', `Method ${method} is not allowed.`, {
        allow: ALLOWED_METHODS,
      }),
    };
  }

  // 2. Host (missing or not allowed).
  const host = requestHost(req);
  if (host === null || !matchesAny(host, cfg.allowedHosts)) {
    return {
      ok: false,
      response: jsonError(421, 'misdirected_request', 'Host is not allowed for this endpoint.'),
    };
  }

  // 3. Origin (absent is fine for CLI clients).
  const origin = req.headers.get('origin');
  if (origin !== null && (!isValidOrigin(origin) || !matchesAny(origin, cfg.allowedOrigins))) {
    return { ok: false, response: jsonError(403, 'forbidden_origin', 'Origin is not allowed.') };
  }

  // 4. Rate limit (trusted client key only; skipped in local dev).
  if (deps.rateLimiter !== undefined && deps.clientKey !== undefined && deps.clientKey !== null) {
    const { success } = await deps.rateLimiter.limit({ key: deps.clientKey });
    if (!success) {
      return {
        ok: false,
        response: jsonError(429, 'rate_limited', 'Too many requests.', {
          'retry-after': '60',
        }),
      };
    }
  }

  // 5. POST media type + body size.
  if (method === 'POST') {
    if (!isJsonContentType(req.headers.get('content-type'))) {
      return {
        ok: false,
        response: jsonError(
          415,
          'unsupported_media_type',
          'Content-Type must be application/json.',
        ),
      };
    }
    // Fast path: a declared oversized Content-Length is rejected without
    // reading the body. A missing or smaller Content-Length is still
    // verified against the actual stream below.
    const contentLengthHeader = req.headers.get('content-length');
    if (contentLengthHeader !== null) {
      const contentLength = Number(contentLengthHeader);
      if (Number.isInteger(contentLength) && contentLength > cfg.maxBodyBytes) {
        return {
          ok: false,
          response: jsonError(
            413,
            'payload_too_large',
            `Request body exceeds the limit of ${cfg.maxBodyBytes} bytes.`,
          ),
        };
      }
    }
    if (req.body === null) {
      return { ok: true, body: new Uint8Array(0) };
    }
    const { data, oversize } = await readBodyWithLimit(req.body, cfg.maxBodyBytes);
    if (oversize) {
      return {
        ok: false,
        response: jsonError(
          413,
          'payload_too_large',
          `Request body exceeds the limit of ${cfg.maxBodyBytes} bytes.`,
        ),
      };
    }
    return { ok: true, body: data };
  }

  return { ok: true, body: null };
}

/**
 * Rebuild a Request from the guarded one and the counted body bytes. The
 * original Content-Length is dropped (the new body is authoritative) and
 * the bytes are attached as a fresh stream, so downstream handlers (e.g.
 * the MCP SDK) see the same limit-enforced content.
 */
export function rebuildRequest(req: Request, body: Uint8Array<ArrayBuffer> | null): Request {
  const headers = new Headers(req.headers);
  headers.delete('content-length');
  if (body === null || body.byteLength === 0) {
    return new Request(req.url, { method: req.method, headers });
  }
  // `duplex` is required by Node's undici for stream-backed bodies but is not
  // declared on the standard RequestInit type, hence the widened init type.
  const init: RequestInit & { duplex?: 'half' } = {
    method: req.method,
    headers,
    body,
    duplex: 'half',
  };
  return new Request(req.url, init);
}
