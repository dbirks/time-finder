/**
 * The sw.js template, run in node:vm with fake caches/fetch (tasks r22-sw,
 * r22-swfix): offline navigation serves the shell, a redirect or 4xx
 * navigation passes through while 5xx falls back, /mcp, /healthz, POST and
 * cross-origin are not handled, an asset is cached once but an HTML answer
 * (SPA fallback) never is, install fails on a bad precache, activate
 * deletes only old `tzpie-` caches, and the GET_ENTRY/SKIP_WAITING messages
 * work.
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

import { describe, expect, test, vi } from 'vitest';

import { renderSw } from '../../sw/swPlugin';

const ORIGIN = 'https://timezonepie.com';

class FakeResponse {
  readonly ok: boolean;
  readonly status: number;
  readonly body: string;
  private readonly contentType: string | null;
  private readonly vary: string | null;
  readonly headers: { get(name: string): string | null };
  constructor(
    body: string,
    ok = true,
    status: number = ok ? 200 : 0,
    contentType: string | null = null,
    vary: string | null = null,
  ) {
    this.body = body;
    this.ok = ok;
    this.status = status;
    this.contentType = contentType;
    this.vary = vary;
    this.headers = {
      get: (name: string) => {
        const lower = name.toLowerCase();
        if (lower === 'content-type') return this.contentType;
        if (lower === 'vary') return this.vary;
        return null;
      },
    };
  }
  clone(): FakeResponse {
    return new FakeResponse(this.body, this.ok, this.status, this.contentType, this.vary);
  }
}

interface FakeRequest {
  method: string;
  url: string;
  mode: string;
  /** Value of the request's Origin header, or undefined when it carries none. */
  origin?: string;
}

/** Cache keys ignore the search string: every rule we test fetches plain paths. */
function cacheKey(req: FakeRequest | string): string {
  const url = new URL(typeof req === 'string' ? req : req.url, ORIGIN);
  return url.pathname;
}

interface MatchOptions {
  ignoreSearch?: boolean;
  ignoreVary?: boolean;
}

/** A stored entry plus the Origin header of the request that produced it. */
interface FakeEntry {
  res: FakeResponse;
  /** The Origin header value of the put request, or null when it had none. */
  storedOrigin: string | null;
}

class FakeCache {
  readonly entries = new Map<string, FakeEntry>();
  /**
   * Honours `Vary: Origin` like the real Cache API: an entry stored from a
   * request without an Origin header misses a request that carries one —
   * unless the caller passes `ignoreVary: true` (what sw.js must do, or the
   * platform's `Vary: Origin` breaks offline reloads).
   */
  async match(
    req: FakeRequest | string,
    options: MatchOptions = {},
  ): Promise<FakeResponse | undefined> {
    const entry = this.entries.get(cacheKey(req));
    if (entry === undefined) return undefined;
    const variesOnOrigin = (entry.res.headers.get('vary') ?? '')
      .split(',')
      .map((h) => h.trim().toLowerCase())
      .includes('origin');
    if (variesOnOrigin && !options.ignoreVary) {
      const requestOrigin = typeof req === 'string' ? undefined : req.origin;
      if ((requestOrigin ?? null) !== entry.storedOrigin) return undefined;
    }
    return entry.res;
  }
  async put(req: FakeRequest | string, res: FakeResponse): Promise<void> {
    const storedOrigin = typeof req === 'string' ? null : (req.origin ?? null);
    this.entries.set(cacheKey(req), { res, storedOrigin });
  }
}

class FakeCacheStorage {
  readonly stores = new Map<string, FakeCache>();
  async open(name: string): Promise<FakeCache> {
    let cache = this.stores.get(name);
    if (cache === undefined) {
      cache = new FakeCache();
      this.stores.set(name, cache);
    }
    return cache;
  }
  async keys(): Promise<string[]> {
    return [...this.stores.keys()];
  }
  async delete(name: string): Promise<boolean> {
    return this.stores.delete(name);
  }
}

type FetchImpl = (req: FakeRequest | string, init?: { cache?: string }) => Promise<FakeResponse>;

interface Harness {
  dispatch: (type: string, event: unknown) => void;
  storage: FakeCacheStorage;
  fetchCalls: Array<{ req: FakeRequest | string; init?: { cache?: string } | undefined }>;
  fetchImpl: ReturnType<typeof vi.fn<FetchImpl>>;
  skipWaitingCalls: () => number;
  claimCalls: () => number;
  setFetch: (fn: FetchImpl) => void;
}

const TEMPLATE = readFileSync(fileURLToPath(new URL('../../sw/sw.js', import.meta.url)), 'utf8');
const PRECACHE = ['/', '/manifest.webmanifest', '/assets/index-test123.js'];
const ENTRY = '/assets/index-test123.js';

function runSw(initialFetch: FetchImpl): Harness {
  let fetchImpl = vi.fn<FetchImpl>(initialFetch);
  const listeners = new Map<string, (event: unknown) => void>();
  const storage = new FakeCacheStorage();
  const fetchCalls: Harness['fetchCalls'] = [];
  let skipWaitingCalls = 0;
  let claimCalls = 0;
  const sandbox = {
    self: {
      location: { origin: ORIGIN },
      addEventListener: (type: string, fn: (event: unknown) => void) => {
        listeners.set(type, fn);
      },
      clients: {
        claim: () => {
          claimCalls += 1;
        },
      },
      skipWaiting: () => {
        skipWaitingCalls += 1;
      },
    },
    caches: storage,
    fetch: (req: FakeRequest | string, init?: { cache?: string }) => {
      fetchCalls.push({ req, init });
      return fetchImpl(req, init);
    },
    Response: { error: () => new FakeResponse('', false) },
    URL,
    setTimeout,
    clearTimeout,
  };
  vm.createContext(sandbox);
  vm.runInContext(renderSw(TEMPLATE, PRECACHE, ENTRY, 'testversion'), sandbox);
  return {
    dispatch: (type, event) => listeners.get(type)?.(event),
    storage,
    fetchCalls,
    fetchImpl,
    skipWaitingCalls: () => skipWaitingCalls,
    claimCalls: () => claimCalls,
    setFetch: (fn) => {
      fetchImpl = vi.fn<FetchImpl>(fn);
    },
  };
}

function okFetch(bodyFor: (path: string) => string): FetchImpl {
  return async (req) =>
    new FakeResponse(bodyFor(typeof req === 'string' ? req : new URL(req.url).pathname));
}

/** Run the install event and return its waitUntil promise (it must reject
 *  when the precache is not fully served). */
function install(h: Harness): Promise<unknown> {
  let pending: Promise<unknown> = Promise.resolve();
  h.dispatch('install', {
    waitUntil: (p: Promise<unknown>) => {
      pending = p;
    },
  });
  return pending;
}

/** Dispatch a fetch event; resolves with the responded value, or null when unhandled. */
async function doFetch(
  h: Harness,
  url: string,
  opts: { method?: string; mode?: string; origin?: string } = {},
): Promise<unknown> {
  let responded: Promise<unknown> | null = null;
  const request: FakeRequest = {
    method: opts.method ?? 'GET',
    url,
    mode: opts.mode ?? 'no-cors',
    ...(opts.origin === undefined ? {} : { origin: opts.origin }),
  };
  h.dispatch('fetch', {
    request,
    respondWith: (p: Promise<unknown>) => {
      responded = p;
    },
  });
  return responded === null ? null : responded;
}

describe('sw.js template (node:vm)', () => {
  test('install precaches the list; only non-/assets/ files bypass the HTTP cache', async () => {
    const h = runSw(okFetch((path) => `body of ${path}`));
    await install(h);
    const cache = h.storage.stores.get('tzpie-testversion');
    expect(cache?.entries.size).toBe(PRECACHE.length);
    const inits = new Map(
      h.fetchCalls.map((c) => [typeof c.req === 'string' ? c.req : c.req.url, c.init]),
    );
    expect(inits.get('/')).toEqual({ cache: 'reload' });
    expect(inits.get('/manifest.webmanifest')).toEqual({ cache: 'reload' });
    expect(inits.get('/assets/index-test123.js')).toEqual({});
  });

  test('offline navigation to /app?zones=x serves the precached shell', async () => {
    const h = runSw(okFetch((path) => (path === '/' ? 'precached-shell' : 'asset')));
    await install(h);
    h.setFetch(async () => {
      throw new Error('offline');
    });
    const res = (await doFetch(h, `${ORIGIN}/app?zones=America/New_York`, {
      mode: 'navigate',
    })) as FakeResponse;
    expect(res?.body).toBe('precached-shell');
  });

  test('a successful navigation is served but NEVER cached (ADR-0023 item 3)', async () => {
    const h = runSw(okFetch((path) => (path === '/' ? 'precached-shell' : 'asset')));
    await install(h);
    h.setFetch(async () => new FakeResponse('network-shell'));
    const res = (await doFetch(h, `${ORIGIN}/app?zones=x`, { mode: 'navigate' })) as FakeResponse;
    expect(res?.body).toBe('network-shell');
    const cache = h.storage.stores.get('tzpie-testversion');
    expect((await cache?.match('/'))?.body).toBe('precached-shell');
  });

  test('/mcp, /mcp/*, /healthz, POST and cross-origin are not handled', async () => {
    const h = runSw(okFetch(() => 'x'));
    await install(h);
    expect(await doFetch(h, `${ORIGIN}/mcp`)).toBeNull();
    expect(await doFetch(h, `${ORIGIN}/mcp/tools`)).toBeNull();
    expect(await doFetch(h, `${ORIGIN}/healthz`)).toBeNull();
    expect(await doFetch(h, `${ORIGIN}/app`, { method: 'POST' })).toBeNull();
    expect(await doFetch(h, 'https://evil.example.com/', { mode: 'navigate' })).toBeNull();
  });

  test('an asset is fetched once, then served from the cache (incl. cities-more)', async () => {
    const h = runSw(okFetch(() => 'network-body'));
    await install(h);
    const url = `${ORIGIN}/assets/cities-more-abc123.js`;
    const first = (await doFetch(h, url)) as FakeResponse;
    const second = (await doFetch(h, url)) as FakeResponse;
    expect(first?.body).toBe('network-body');
    expect(second?.body).toBe('network-body');
    expect(
      h.fetchCalls.filter((c) =>
        (typeof c.req === 'string' ? c.req : c.req.url).includes('cities-more'),
      ),
    ).toHaveLength(1);
    // The other cache-first paths are handled too.
    for (const path of [
      '/boot.js',
      '/favicon-32.png',
      '/apple-touch-icon.png',
      '/icons/icon.svg',
    ]) {
      expect(await doFetch(h, `${ORIGIN}${path}`)).not.toBeNull();
    }
  });

  test('activate deletes only old tzpie- caches and claims clients', async () => {
    const h = runSw(okFetch(() => 'x'));
    await h.storage.open('tzpie-old1');
    await h.storage.open('tzpie-old2');
    await h.storage.open('tzpie-testversion');
    await h.storage.open('other-cache');
    let pending: Promise<unknown> = Promise.resolve();
    h.dispatch('activate', {
      waitUntil: (p: Promise<unknown>) => {
        pending = p;
      },
    });
    await pending;
    expect(await h.storage.keys()).toEqual(['tzpie-testversion', 'other-cache']);
    expect(h.claimCalls()).toBe(1);
  });

  test('GET_ENTRY answers on ports[0]; SKIP_WAITING takes over', () => {
    const h = runSw(okFetch(() => 'x'));
    const answers: unknown[] = [];
    h.dispatch('message', {
      data: { type: 'GET_ENTRY' },
      ports: [{ postMessage: (value: unknown) => answers.push(value) }],
    });
    expect(answers).toEqual([ENTRY]);
    h.dispatch('message', { data: { type: 'SKIP_WAITING' } });
    expect(h.skipWaitingCalls()).toBe(1);
    // No ports / no data: must not throw.
    expect(() => h.dispatch('message', { data: { type: 'GET_ENTRY' } })).not.toThrow();
    expect(() => h.dispatch('message', {})).not.toThrow();
  });

  test('install FAILS when a precache file is not ok, or answers HTML', async () => {
    // A missing/broken file (e.g. 404 or 500): the install promise rejects,
    // so the old worker stays and the browser retries later.
    const h1 = runSw(async (req) => {
      const path = typeof req === 'string' ? req : new URL(req.url).pathname;
      return path === '/' ? new FakeResponse('shell') : new FakeResponse('nope', false, 404);
    });
    await expect(install(h1)).rejects.toThrow(
      /precache fetch for \/(manifest\.webmanifest|assets\/index-test123\.js) failed/,
    );

    // An HTML answer for a non-root path (SPA fallback for a moved file):
    const h2 = runSw(async (req) => {
      const path = typeof req === 'string' ? req : new URL(req.url).pathname;
      return path === '/manifest.webmanifest'
        ? new FakeResponse('<html>index</html>', true, 200, 'text/html; charset=utf-8')
        : new FakeResponse('body');
    });
    await expect(install(h2)).rejects.toThrow(/manifest\.webmanifest answered HTML/);

    // HTML for '/' IS the shell and must be accepted; other paths stay body.
    const h3 = runSw(async (req) => {
      const path = typeof req === 'string' ? req : new URL(req.url).pathname;
      return path === '/'
        ? new FakeResponse('<html>shell</html>', true, 200, 'text/html')
        : new FakeResponse('body');
    });
    await expect(install(h3)).resolves.toBeUndefined();
  });

  test('cacheFirst returns but never stores an HTML answer (SPA fallback)', async () => {
    const h = runSw(okFetch(() => 'network-body'));
    await install(h);
    const url = `${ORIGIN}/assets/old-build-abc123.js`;
    h.setFetch(
      async () => new FakeResponse('<html>index</html>', true, 200, 'text/html; charset=utf-8'),
    );
    const res = (await doFetch(h, url)) as FakeResponse;
    expect(res.body).toBe('<html>index</html>'); // still returned to the page
    const cache = h.storage.stores.get('tzpie-testversion');
    expect(await cache?.match(url)).toBeUndefined(); // but never stored
    // A later request goes to the network again: no poisoned hit for ever.
    h.setFetch(okFetch(() => 'real-body'));
    const res2 = (await doFetch(h, url)) as FakeResponse;
    expect(res2.body).toBe('real-body');
  });

  test('a Vary: Origin entry still matches a request WITH an Origin header (ignoreVary)', async () => {
    // The platform (Cloudflare/workerd) answers /assets/* with
    // `Vary: Origin`. The precache fetch carries no Origin; a module script
    // (<script type=module crossorigin>) always does. Without ignoreVary
    // the cache match misses, falls to the network, and offline reloads
    // fail — this test fails on such code.
    const h = runSw(async (req) => {
      const path = typeof req === 'string' ? req : new URL(req.url).pathname;
      return new FakeResponse(`precached ${path}`, true, 200, null, 'Origin');
    });
    await install(h);
    // Anything fetched AFTER install is a different body: a cache miss is
    // observable as a second network fetch with the new body.
    h.setFetch(async (req) => {
      const path = typeof req === 'string' ? req : new URL(req.url).pathname;
      return new FakeResponse(`network ${path}`, true, 200, null, 'Origin');
    });
    const url = `${ORIGIN}/assets/index-test123.js`;
    const res = (await doFetch(h, url, { origin: ORIGIN })) as FakeResponse;
    expect(res.body).toBe('precached /assets/index-test123.js');
    // Exactly one network fetch for the asset: the install precache.
    expect(
      h.fetchCalls.filter((c) =>
        (typeof c.req === 'string' ? c.req : c.req.url).includes('index-test123'),
      ),
    ).toHaveLength(1);
  });

  test('the offline navigation shell matches even with Vary: Origin + an Origin request', async () => {
    const h = runSw(async (req) => {
      const path = typeof req === 'string' ? req : new URL(req.url).pathname;
      return path === '/'
        ? new FakeResponse('precached-shell', true, 200, 'text/html', 'Origin')
        : new FakeResponse('asset', true, 200, null, 'Origin');
    });
    await install(h);
    h.setFetch(async () => {
      throw new Error('offline');
    });
    const res = (await doFetch(h, `${ORIGIN}/app?zones=Asia/Tokyo`, {
      mode: 'navigate',
      origin: ORIGIN,
    })) as FakeResponse;
    expect(res?.body).toBe('precached-shell');
  });

  test('navigation returns the network answer unless it is 5xx (redirects kept)', async () => {
    const h = runSw(okFetch((path) => (path === '/' ? 'precached-shell' : 'asset')));
    await install(h);
    // A redirect (type 'opaqueredirect': status 0, ok false) must pass
    // through — the browser follows it — not be replaced by the shell.
    h.setFetch(async () => new FakeResponse('', false, 0));
    const redirect = (await doFetch(h, `${ORIGIN}/old-path`, { mode: 'navigate' })) as FakeResponse;
    expect(redirect.status).toBe(0);
    expect(redirect.body).toBe('');
    // A 4xx is a real answer too: it passes through.
    h.setFetch(async () => new FakeResponse('not found', false, 404));
    const nf = (await doFetch(h, `${ORIGIN}/app`, { mode: 'navigate' })) as FakeResponse;
    expect(nf.status).toBe(404);
    // 5xx means the server itself is broken: the cached shell wins.
    h.setFetch(async () => new FakeResponse('boom', false, 503));
    const err = (await doFetch(h, `${ORIGIN}/app`, { mode: 'navigate' })) as FakeResponse;
    expect(err.body).toBe('precached-shell');
  });
});
