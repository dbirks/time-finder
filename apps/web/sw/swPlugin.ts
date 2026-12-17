/**
 * Build step for the service worker (design/handoff/README.md "Service
 * worker", ADR-0023 items 2–3). A tiny Vite plugin — no new dependency —
 * that, for the client build only, fills `sw/sw.js` (the template) and emits
 * it as `/sw.js`:
 *
 * - PRECACHE: '/' plus the fixed PWA files, the entry JS and CSS, the vendor
 *   and runtime chunks and the four Nunito woff2 files. Never the .woff
 *   fallbacks, the tier-2 city catalogue (cities-more-*) or the #demo chunks.
 * - VERSION: a hash of the precache list, the built index.html, the
 *   template and the contents of the fixed public precache files (read
 *   from apps/web/public), so it changes when anything changes — including
 *   boot.js, the manifest or the icons — and is identical for two
 *   identical builds. A missing public file fails the build with a clear
 *   message.
 * - ENTRY: the build's entry script path, which the worker answers on
 *   GET_ENTRY so the page can tell a same-build waiting worker from an old one.
 *
 * The list/version functions are pure and exported for the tests.
 */

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { Plugin } from 'vite';

/** Files the worker precaches on install, besides the build's own chunks. */
export const STATIC_PRECACHE = [
  '/',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/icons/icon.svg',
  '/icons/icon-192.png',
  '/boot.js',
] as const;

/** One file of the build output, as far as the plugin cares. */
export interface PrecacheFile {
  /** Output path relative to the outDir, e.g. 'assets/index-abc123.js'. */
  name: string;
  /** True for Rolldown entry chunks (the app entry, not lazy chunks). */
  isEntry?: boolean;
}

/** Basenames that must never be precached (README "Service worker"). */
const NEVER_BASENAME = /^(?:cities-more-|MapDemo-|SearchDemo-)/;

/** Extensions that may be precached: JS, CSS and the Nunito woff2 files.
 *  The .woff fallbacks are deliberately not included. */
const CACHEABLE_EXT = /\.(?:js|css|woff2)$/;

function basename(name: string): string {
  return name.slice(name.lastIndexOf('/') + 1);
}

/**
 * The precache list and the entry script path for a build. Pure: the tests
 * drive it with plain file lists. Throws when the build has no entry JS.
 */
export function selectPrecache(files: readonly PrecacheFile[]): {
  entry: string;
  precache: string[];
} {
  const kept = files
    .map((f) => f.name)
    .filter((name) => CACHEABLE_EXT.test(name) && !NEVER_BASENAME.test(basename(name)))
    .sort()
    .map((name) => `/${name}`);
  const entry = files
    .filter((f) => f.isEntry === true && f.name.endsWith('.js'))
    .map((f) => `/${f.name}`)
    .sort()[0];
  if (entry === undefined) {
    throw new Error('swPlugin: the client build has no entry JS chunk');
  }
  const precache = [...STATIC_PRECACHE, ...kept].sort();
  return { entry, precache };
}

/**
 * The contents of the fixed public precache files (every STATIC_PRECACHE
 * entry except '/'), read from apps/web/public, hex-encoded in
 * STATIC_PRECACHE order so the hash is deterministic for binaries too.
 * A missing file fails the build with a clear message.
 */
export function readStaticPrecache(publicDir: string): string[] {
  return STATIC_PRECACHE.filter((path) => path !== '/').map((path) => {
    const file = join(publicDir, path);
    let contents: Buffer;
    try {
      contents = readFileSync(file);
    } catch {
      throw new Error(
        `swPlugin: public precache file ${path} is missing (expected ${file}); ` +
          'the build cannot produce a version-safe worker without it',
      );
    }
    return contents.toString('hex');
  });
}

/**
 * The build id: a short hash of the precache list, the built index.html,
 * the worker template and the contents of the fixed public precache files.
 * Deterministic — two identical builds get the same version, so the same
 * `tzpie-<version>` cache is reused.
 */
export function buildVersion(
  precache: readonly string[],
  indexHtml: string,
  template: string,
  publicContents: readonly string[] = [],
): string {
  const digest = createHash('sha256')
    .update(JSON.stringify([...precache].sort()))
    .update('\n')
    .update(indexHtml)
    .update('\n')
    .update(template)
    .update('\n')
    .update(JSON.stringify(publicContents))
    .digest('hex');
  return digest.slice(0, 16);
}

/** Fill the template's three placeholders. */
export function renderSw(
  template: string,
  precache: readonly string[],
  entry: string,
  version: string,
): string {
  return template
    .replace('__BUILD_HASH__', version)
    .replace('__ENTRY__', entry)
    .replace('__PRECACHE__', JSON.stringify([...precache].sort(), null, 2));
}

/** The Vite plugin; add it to apps/web/vite.config.ts. Client build only. */
export function swPlugin(): Plugin {
  return {
    name: 'tzpie-sw',
    generateBundle(_options, bundle) {
      if (this.environment.name !== 'client') return;
      const templatePath = fileURLToPath(new URL('./sw.js', import.meta.url));
      const template = readFileSync(templatePath, 'utf8');
      const publicDir = fileURLToPath(new URL('../public', import.meta.url));
      const files: PrecacheFile[] = Object.entries(bundle).map(([name, item]) => ({
        name,
        isEntry: item.type === 'chunk' && item.isEntry,
      }));
      const { entry, precache } = selectPrecache(files);
      const htmlItem = bundle['index.html'];
      const indexHtml =
        htmlItem !== undefined && 'source' in htmlItem
          ? String(htmlItem.source)
          : readFileSync(fileURLToPath(new URL('../index.html', import.meta.url)), 'utf8');
      const version = buildVersion(precache, indexHtml, template, readStaticPrecache(publicDir));
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: renderSw(template, precache, entry, version),
      });
    },
  };
}
