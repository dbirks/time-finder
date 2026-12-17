# Privacy notes

timezone pie is local-first: there are no accounts, no server-side user data and
no calendar writes. The app's HTML responses send `Cache-Control: no-cache,
no-transform` so the hosting layer (Cloudflare) does not inject its analytics
script. This file records where data does live and what leaves the
browser, per [ADR-0011](adr/0011-share-links-query-parameters.md) and
`docs/TECHNICAL_SPEC.md` ("Privacy and state").

## In the browser

App state (zone list, chosen date, meeting length, picked start, theme and map
night setting) is written to `localStorage` under the key `time-finder:v2` by
`apps/web/src/store.ts`. It never leaves the device. Zone names, city and
country data are static bundles served from the same origin. Clearing site data
in the browser removes it; `reset()` in the app does the same for the app's own
key.

## Offline copy of the app (ADR-0023)

On the app's own domain a service worker keeps a copy of the app's own files
(page, code, fonts, icons and, once used, the city list) in the browser's Cache
Storage, so the app opens without a network. It holds no zones, times or other
user data, handles only same-origin `GET` requests, never touches `/mcp` or
`/healthz`, and makes no requests of its own: no push, no background sync, no
analytics. Clearing site data removes it.

When the app is installed it asks the browser to keep its storage
(`navigator.storage.persist()`), so saved zones are not evicted.

## Share links (ADR-0011)

A share link is a plain address on the app route:

```
https://timezonepie.com/app?zones=America/New_York,America/Los_Angeles,Asia/Kolkata&date=2026-12-07&len=30&at=10:00
```

- It carries **only** time-zone ids, a civil date, a meeting length and a wall
  time. No names, labels, schedules, profiles or calendar data, and nothing that
  identifies a person.
- Opening one changes the app's in-memory state and shows a dismissible notice.
  **Nothing is fetched because of a link** and nothing is stored server-side.
- The query string is part of the request line, so it can appear in Cloudflare
  request logs and in `Referer` headers of links the recipient follows.
  `apps/web/public/_headers` and the Worker's own responses set
  `referrer-policy: strict-origin-when-cross-origin`, so cross-origin requests
  carry only the origin, not the path or query string.
- **The Worker does not log or store query strings.** It never writes a request
  URL, header or body to a log; `/app` is answered from the static shell with the
  query string dropped, and the generic 500 path returns a fixed message. This is
  asserted in `apps/server/src/worker.test.ts` ("worker /app shell" and the
  no-console-logging case).
- Static asset responses ignore the query string, so caching and the SPA route
  are unaffected.

## Add to calendar ([ADR-0015](adr/0015-handoff-round-10.md))

The **Add to calendar** menu offers links for Google Calendar, Outlook (work or
school) and Outlook.com alongside a local `.ics` download and clipboard copy:

- The web calendar entries are plain compose links that the user opens in their
  browser. The app writes to no calendar and sends nothing itself.
- Meeting details (title, UTC start/end times and the per-zone summary) are
  encoded in the link's query string and go to the chosen calendar provider only
  when the user opens that link.
- Downloading an `.ics` file and copying the summary text run entirely in the
  browser and make no network requests.

### Recommended Cloudflare settings

The deployment itself changes nothing about logging. If request logging is
enabled for the zone (Logpush, or Logflare-class services), the request line of
share links would be included in it; keep such logging off or sampled if that
matters. Rate-limit binding data for `/mcp` is Cloudflare-side and outside this
repository.

## Server

`/healthz` returns build and engine versions. On start the app also asks its own
server for the current time — a `HEAD /healthz` on the page's origin, reading only
the response `Date` header — and falls back to the device clock when that request
fails; no data is sent and no third-party time service is contacted
([ADR-0013](adr/0013-map-shows-now-and-tap-toggles.md)). `/mcp` is stateless: request bodies
are parsed per request, never persisted, and rate limiting uses the Cloudflare
binding's own counters. No analytics, cookies or third-party requests are added.