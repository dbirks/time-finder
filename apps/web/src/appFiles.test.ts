// Round 22 (ADR-0023): the static app files — manifest, icons and the boot
// theme script — checked against what index.html and the Worker serve.
import { existsSync, readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

import { describe, expect, it } from 'vitest';

const publicDir = new URL('../public/', import.meta.url);

/** Width/height from the PNG IHDR header (big-endian uint32 at offsets 16/20). */
function pngSize(file: URL): { width: number; height: number } {
  const buf = readFileSync(file);
  expect([...buf.subarray(0, 8)], `${file.pathname} starts with the PNG signature`).toEqual([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  ]);
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

interface ManifestEntry {
  src: string;
  sizes: string;
  type: string;
}

describe('app files', () => {
  it('the manifest parses, has no shortcuts, and names files that exist at the sizes they claim', () => {
    const manifest: {
      icons: ManifestEntry[];
      screenshots: ManifestEntry[];
    } = JSON.parse(readFileSync(new URL('manifest.webmanifest', publicDir), 'utf8'));
    // Round 22: David dropped app shortcuts (README "manifest.webmanifest").
    expect(manifest).not.toHaveProperty('shortcuts');
    const entries = [...manifest.icons, ...manifest.screenshots];
    expect(entries.length).toBeGreaterThanOrEqual(8);
    for (const entry of entries) {
      const file = new URL(entry.src.replace(/^\//, ''), publicDir);
      expect(existsSync(file), `${entry.src} exists`).toBe(true);
      if (entry.type === 'image/png') {
        const [width, height] = entry.sizes.split('x').map(Number);
        expect(pngSize(file), `${entry.src} is ${entry.sizes}`).toEqual({ width, height });
      }
    }
  });

  it('index.html carries the live og tags of ADR-0023 stage two', () => {
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    // Stage two (docs/DEPLOYMENT.md "Moving to timezonepie.com"): og:image
    // and og:url are real tags now, naming the canonical domain. Check the
    // tags survive comment stripping too, so a commented-out copy cannot
    // satisfy the test.
    const withoutComments = html.replace(/<!--[\s\S]*?-->/g, '');
    expect(withoutComments).toContain(
      '<meta property="og:image" content="https://timezonepie.com/og-image.png" />',
    );
    expect(withoutComments).toContain(
      '<meta property="og:url" content="https://timezonepie.com/" />',
    );
    expect(withoutComments).toContain('<meta name="twitter:card" content="summary_large_image" />');
    // The preview image exists at the size the handoff README specifies
    // (og-image.png, 1200 × 630) — the share-link preview of the app.
    expect(pngSize(new URL('og-image.png', publicDir))).toEqual({ width: 1200, height: 630 });
  });

  it('boot.js sets data-theme for a stored light or dark theme', () => {
    const script = readFileSync(new URL('boot.js', publicDir), 'utf8');
    // The store persists under the zustand key "time-finder:v2" with the
    // JSON shape {"state":{"theme":...},"version":2} (apps/web/src/store.ts).
    const run = (stored: string | null): Array<[string, string]> => {
      const calls: Array<[string, string]> = [];
      runInNewContext(script, {
        localStorage: {
          getItem: (name: string): string | null => (name === 'time-finder:v2' ? stored : null),
        },
        document: {
          documentElement: {
            setAttribute: (name: string, value: string): void => {
              calls.push([name, value]);
            },
          },
        },
      });
      return calls;
    };
    const persisted = (theme: string): string =>
      JSON.stringify({
        state: { zones: [], date: '2026-12-17', startMinute: null, theme },
        version: 2,
      });
    expect(run(persisted('light'))).toEqual([['data-theme', 'light']]);
    expect(run(persisted('dark'))).toEqual([['data-theme', 'dark']]);
    // "system" (and nothing stored at all) sets no attribute, so the
    // prefers-color-scheme rules apply — exactly what App.tsx does with
    // root.removeAttribute('data-theme').
    expect(run(persisted('system'))).toEqual([]);
    expect(run(null)).toEqual([]);
    // Bad or unexpected JSON must not throw before first paint.
    expect(run('{not json')).toEqual([]);
    expect(run('"just a string"')).toEqual([]);
    expect(run('{"state":{}}')).toEqual([]);
  });
});
