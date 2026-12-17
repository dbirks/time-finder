/*
 * Timezone Pie service worker (TEMPLATE — apps/web/sw/swPlugin.ts fills the
 * three placeholders below at build time; this file is never served as-is).
 * Adapted from design/handoff/app/sw.reference.js, keeping its rules, with
 * the ADR-0023 item 3 changes:
 *
 * - Same origin, GET only. Never touch /mcp, /healthz or anything else that
 *   is not the app.
 * - Navigations are network-first with a 3 s timeout, then the precached
 *   '/'. A navigation response is NEVER cached: the shell and the hashed
 *   files it needs come from the same build, so an offline start never
 *   mixes two builds (ADR-0023 item 3).
 * - Hashed build files under /assets/ (and the icons, the manifest, the boot
 *   theme and the small favicons) are cache-first. The big lazy city
 *   catalogue (assets/cities-more-*.js) is cached the first time it is
 *   fetched; the page also warms it once, at idle, after install.
 * - A new worker waits. The page asks it GET_ENTRY: same entry script as the
 *   running page -> it posts SKIP_WAITING and takes over quietly; a different
 *   entry -> the page shows "A new version is ready · Reload", which posts
 *   SKIP_WAITING and reloads on controllerchange. Untapped, the new worker
 *   takes over on the next launch.
 * - HTML is never stored for a path other than '/': the server answers a
 *   missing file with index.html and status 200 (SPA fallback), so caching
 *   such an answer would poison the cache for ever after a deploy.
 * - No push, no background sync, no analytics. The app stays local-first.
 */
const VERSION = '__BUILD_HASH__'; // the build replaces this
const ENTRY = '__ENTRY__'; // the build's entry script path, e.g. /assets/index-abc123.js
const CACHE = `tzpie-${VERSION}`;
const PRECACHE = __PRECACHE__;
const NAV_TIMEOUT_MS = 3000;

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await Promise.all(
        PRECACHE.map(async (path) => {
          // Files that are not content-hashed under /assets/ must not be
          // stored from the HTTP cache: an out-of-date shell sitting in the
          // browser's HTTP cache would otherwise land in the precache and
          // mix two builds. 'reload' forces a fresh network fetch.
          const init = path.startsWith('/assets/') ? {} : { cache: 'reload' };
          const res = await fetch(path, init);
          // A half-filled precache must FAIL the install: the old worker
          // stays and the browser tries again at the next launch. A missing
          // file or an HTML answer (SPA fallback) both mean the build is
          // not what the manifest says it is.
          if (!res.ok) {
            throw new Error(`sw.js: precache fetch for ${path} failed (${res.status})`);
          }
          if (isHtmlAnswer(res, path)) {
            throw new Error(`sw.js: precache ${path} answered HTML (SPA fallback?)`);
          }
          await cache.put(path, res);
        }),
      );
    })(),
  );
  // No skipWaiting() here: the page decides when to switch (message handler).
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k.startsWith('tzpie-') && k !== CACHE).map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (!event.data) return;
  if (event.data.type === 'SKIP_WAITING') self.skipWaiting();
  if (event.data.type === 'GET_ENTRY' && event.ports && event.ports[0]) {
    event.ports[0].postMessage(ENTRY);
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname === '/mcp' || url.pathname.startsWith('/mcp/') || url.pathname === '/healthz') {
    return;
  }

  if (req.mode === 'navigate') {
    event.respondWith(navigation(req));
    return;
  }
  if (isCacheFirstPath(url.pathname)) {
    event.respondWith(cacheFirst(req));
  }
});

function isCacheFirstPath(pathname) {
  return (
    pathname.startsWith('/assets/') ||
    pathname.startsWith('/icons/') ||
    pathname === '/favicon.svg' ||
    pathname === '/favicon-32.png' ||
    pathname === '/apple-touch-icon.png' ||
    pathname === '/manifest.webmanifest' ||
    pathname === '/boot.js'
  );
}

async function navigation(req) {
  const cache = await caches.open(CACHE);
  try {
    const res = await Promise.race([
      fetch(req),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), NAV_TIMEOUT_MS)),
    ]);
    // Network-first: return the network answer unless the server itself is
    // broken (5xx). A redirect (type 'opaqueredirect', status 0) is a valid
    // answer the browser follows — it must NOT be replaced by the cached
    // shell. Never cache.put a navigation (ADR-0023).
    //
    // Every cache match passes ignoreVary: true. The worker only caches
    // same-origin GET files whose bytes never depend on the Origin header,
    // but platforms (Cloudflare/workerd) answer /assets/* with
    // `Vary: Origin`: the precache fetch carries no Origin while module
    // scripts (<script type=module crossorigin>) and fonts always do, so a
    // Vary-aware match would miss and an offline reload would fail.
    if (res.status < 500) return res;
    return (await cache.match('/', { ignoreVary: true })) || Response.error();
  } catch {
    return (await cache.match('/', { ignoreVary: true })) || Response.error();
  }
}

/** The response's content-type, or '' when the response carries no headers. */
function contentTypeOf(res) {
  if (res && res.headers && typeof res.headers.get === 'function') {
    const value = res.headers.get('content-type');
    if (typeof value === 'string') return value;
  }
  return '';
}

/** True when the response is HTML for a path other than the shell '/'. */
function isHtmlAnswer(res, pathname) {
  return pathname !== '/' && contentTypeOf(res).startsWith('text/html');
}

async function cacheFirst(req) {
  const cache = await caches.open(CACHE);
  // ignoreVary: true — see the note in navigation(): the cached bytes never
  // depend on Origin, and the platform's `Vary: Origin` must not defeat the
  // match. The status/content-type/redirect checks below are unchanged.
  const hit = await cache.match(req, { ignoreSearch: true, ignoreVary: true });
  if (hit) return hit;
  const res = await fetch(req);
  // Includes cities-more-*.js the first time it loads — but never an HTML
  // answer for a non-root path: after a deploy the server answers a missing
  // asset with index.html 200, and storing that would poison the cache.
  // The response is still returned; it is just not stored.
  const pathname = new URL(req.url).pathname;
  if (res.ok && !isHtmlAnswer(res, pathname)) await cache.put(req, res.clone());
  return res;
}
