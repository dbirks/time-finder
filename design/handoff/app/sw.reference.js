/*
 * Timezone Pie service worker: REFERENCE for the coding agent (design handoff, round 21).
 * Not wired into the build. Adapt it, keep its rules, and replace PRECACHE with the real
 * list the build writes (see "Service worker" in design/handoff/README.md).
 *
 * Rules:
 * - Same origin, GET only. Never touch /mcp, /healthz or anything that is not the app.
 * - The page shell (any navigation, including /app?zones=…) is network-first with a short
 *   timeout, then the cached index.html. The app is a single page, so every route is the same page.
 * - Hashed build files under /assets/ are cache-first: their names change when their content does.
 * - The big lazy city catalogue (assets/cities-more-*.js) is cached the first time it is
 *   fetched. The page also warms it once, at idle, after install, so offline search is complete.
 * - A new worker waits. The page shows "A new version is ready · Reload"; Reload posts
 *   SKIP_WAITING and the page reloads on controllerchange. Untapped, the new worker takes over
 *   on the next launch.
 * - No other network requests, no push, no background sync, no analytics.
 */
const VERSION = '__BUILD_HASH__'; // the build replaces this
const CACHE = `tzpie-${VERSION}`;
const PRECACHE = [
  '/',
  '/manifest.webmanifest',
  '/icons/icon.svg',
  '/icons/icon-192.png',
  '/favicon.svg',
  // '/assets/index-XXXX.js', '/assets/index-XXXX.css', '/assets/vendor-react-XXXX.js', …,
  // '/assets/nunito-latin-600-normal-XXXX.woff2', … (woff2 only; never the .woff fallbacks)
  // The build writes this list from Vite's manifest. Do NOT list cities-more-*.js here.
];
const NAV_TIMEOUT_MS = 3000;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)));
  // No skipWaiting() here: the page decides when to switch (see the message handler).
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith('tzpie-') && k !== CACHE).map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname === '/mcp' || url.pathname.startsWith('/mcp/') || url.pathname === '/healthz') return;

  if (req.mode === 'navigate') {
    event.respondWith(navigation(req));
    return;
  }
  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/') || url.pathname === '/favicon.svg' || url.pathname === '/manifest.webmanifest') {
    event.respondWith(cacheFirst(req));
  }
});

async function navigation(req) {
  const cache = await caches.open(CACHE);
  try {
    const res = await Promise.race([
      fetch(req),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), NAV_TIMEOUT_MS)),
    ]);
    if (res.ok) cache.put('/', res.clone()); // keep the freshest shell; every route is the same page
    return res;
  } catch {
    return (await cache.match('/')) || Response.error();
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req, { ignoreSearch: true });
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone()); // includes cities-more-*.js the first time it loads
  return res;
}
