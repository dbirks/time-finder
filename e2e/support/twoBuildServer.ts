/**
 * A tiny static server for the update test (e2e/tests/pwa.spec.ts).
 *
 * The vite preview / workerd server keeps answering 304 for a changed
 * /sw.js, so the update test cannot fake a deploy behind it. This server
 * serves the built client folder (apps/web/dist/client, override with
 * E2E_DIST) and can "deploy a second build" in memory: the entry file is
 * also served under /assets/index-SECOND.js, index.html points at that
 * name, and sw.js has its VERSION, ENTRY and PRECACHE entry changed to
 * match. `localhost` is an allowed host for the service worker, so the
 * browser registers the worker against this server like in production.
 *
 * Test-only infrastructure: not part of the app, not workspace tooling.
 */

import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Repo root (this file lives in <root>/e2e/support). */
const REPO_ROOT = fileURLToPath(new URL('../..', import.meta.url));

/** Built client folder; override with E2E_DIST. */
export const DIST_DIR = process.env.E2E_DIST ?? join(REPO_ROOT, 'apps', 'web', 'dist', 'client');

/** The second build's entry script name (README "Update notice" test). */
export const SECOND_ENTRY = '/assets/index-SECOND.js';

/** A fixed HTTP-date for HEAD /healthz (test server, no wall clock). */
const HEALTH_DATE = new Date('2026-12-07T15:00:00Z').toUTCString();

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
};

function contentType(pathname: string): string {
  const dot = pathname.lastIndexOf('.');
  const ext = dot === -1 ? '' : pathname.slice(dot);
  return CONTENT_TYPES[ext] ?? 'application/octet-stream';
}

export interface TwoBuildServer {
  /** Origin of the running server (http://localhost:<port>). */
  baseUrl: string;
  /** Switch to the in-memory second build (idempotent). */
  deploySecondBuild(): Promise<void>;
  close(): Promise<void>;
}

/** Random free port in 9000-9999 (project rule); retries on collision. */
async function listen(server: ReturnType<typeof createServer>): Promise<number> {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const port = 9000 + Math.floor(Math.random() * 1000);
    try {
      await new Promise<void>((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, '127.0.0.1', () => {
          server.removeListener('error', reject);
          resolve();
        });
      });
      return port;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== 'EADDRINUSE') throw error;
    }
  }
  throw new Error('twoBuildServer: no free port in 9000-9999');
}

export async function startTwoBuildServer(): Promise<TwoBuildServer> {
  // The whole build fits in memory; read everything once up front so the
  // "deploy" never touches the disk and two tests never race on files.
  const files = new Map<string, Buffer>();
  async function load(pathname: string): Promise<Buffer | null> {
    const cached = files.get(pathname);
    if (cached !== undefined) return cached;
    try {
      const body = await readFile(join(DIST_DIR, pathname));
      files.set(pathname, body);
      return body;
    } catch {
      return null;
    }
  }

  let second = false;
  let entryPath: string | null = null;
  let entryVersion = '';

  const indexHtml = (await load('/index.html'))?.toString('utf8');
  if (indexHtml === undefined) throw new Error(`twoBuildServer: no index.html in ${DIST_DIR}`);
  const entryMatch = /<script type="module"[^>]*src="(\/assets\/index-[^"]+\.js)"/.exec(indexHtml);
  if (entryMatch === null) throw new Error('twoBuildServer: no module entry script in index.html');
  entryPath = entryMatch[1];
  const entryBody = await load(entryPath);
  if (entryBody === null) throw new Error(`twoBuildServer: missing ${entryPath}`);
  files.set(SECOND_ENTRY, entryBody);

  const swText = (await load('/sw.js'))?.toString('utf8');
  if (swText === undefined) throw new Error(`twoBuildServer: no sw.js in ${DIST_DIR}`);
  const versionMatch = /const VERSION = '([0-9a-f]+)';/.exec(swText);
  if (versionMatch === null) throw new Error('twoBuildServer: sw.js has no VERSION');
  entryVersion = versionMatch[1];

  /** index.html and sw.js of the second build, derived in memory. */
  function secondBuildHtml(): string {
    return indexHtml.replace(entryMatch[1], SECOND_ENTRY);
  }
  function secondBuildSw(): string {
    // A different VERSION (new tzpie-<version> cache), the new ENTRY, and
    // the PRECACHE entry pointing at the second entry file.
    return swText
      .replace(`const VERSION = '${entryVersion}';`, `const VERSION = '${entryVersion}b2';`)
      .replace(`const ENTRY = '${entryPath}';`, `const ENTRY = '${SECOND_ENTRY}';`)
      .split(`"${entryPath}"`)
      .join(`"${SECOND_ENTRY}"`);
  }

  function send(
    req: IncomingMessage,
    res: ServerResponse,
    status: number,
    type: string,
    body: Buffer | string | null,
  ): void {
    const payload = body === null ? null : Buffer.isBuffer(body) ? body : Buffer.from(body);
    res.writeHead(status, {
      'Content-Type': type,
      // The update test relies on the browser always revalidating with us:
      // no ETag, no Last-Modified, no-store everywhere.
      'Cache-Control': 'no-store',
      ...(payload === null ? {} : { 'Content-Length': String(payload.length) }),
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    res.end(payload ?? undefined);
  }

  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const pathname = url.pathname;
    void (async () => {
      if (pathname === '/healthz') {
        // HEAD /healthz answers with a Date header (the app's clock sync).
        res.writeHead(200, { 'Content-Type': 'text/plain', Date: HEALTH_DATE });
        res.end(req.method === 'HEAD' ? undefined : 'ok');
        return;
      }
      // SPA fallback: extension-less paths answer index.html (the worker
      // relies on it; it must never cache such an answer for a real path).
      const isFile = pathname.includes('.', pathname.lastIndexOf('/') + 1);
      if (!isFile || pathname === '/') {
        const html = second ? secondBuildHtml() : indexHtml;
        send(req, res, 200, CONTENT_TYPES['.html'], html);
        return;
      }
      if (pathname === '/sw.js') {
        send(req, res, 200, CONTENT_TYPES['.js'], second ? secondBuildSw() : swText);
        return;
      }
      if (pathname === SECOND_ENTRY) {
        if (!second) {
          send(req, res, 404, 'text/plain', 'not deployed');
          return;
        }
        send(req, res, 200, CONTENT_TYPES['.js'], files.get(SECOND_ENTRY) ?? null);
        return;
      }
      const body = await load(pathname);
      if (body === null) {
        send(req, res, 404, 'text/plain', 'not found');
        return;
      }
      send(req, res, 200, contentType(pathname), body);
    })();
  });

  const port = await listen(server);
  return {
    baseUrl: `http://localhost:${port}`,
    async deploySecondBuild() {
      second = true;
    },
    close() {
      return new Promise((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      });
    },
  };
}
