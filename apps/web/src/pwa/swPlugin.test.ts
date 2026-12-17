import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, test } from 'vitest';

import {
  buildVersion,
  readStaticPrecache,
  renderSw,
  selectPrecache,
  STATIC_PRECACHE,
} from '../../sw/swPlugin';

/** A realistic slice of the client build output (as of the round-22 chunks). */
const FILES = [
  { name: 'index.html' },
  { name: 'assets/index-abc123.js', isEntry: true },
  { name: 'assets/index-abc123.css' },
  { name: 'assets/rolldown-runtime-def456.js' },
  { name: 'assets/vendor-react-ghi789.js' },
  { name: 'assets/nunito-latin-600-normal-jkl012.woff2' },
  { name: 'assets/nunito-latin-600-normal-jkl012.woff' }, // fallback: never precache
  { name: 'assets/cities-more-mno345.js' }, // tier-2 catalogue: never precache
  { name: 'assets/MapDemo-pqr678.js' }, // #demo chunk: never precache
  { name: 'assets/MapDemo-pqr678.css' },
  { name: 'assets/SearchDemo-stu901.js' },
];

describe('selectPrecache', () => {
  test('keeps entry, vendor, runtime, css and woff2; drops the rest', () => {
    const { entry, precache } = selectPrecache(FILES);
    expect(entry).toBe('/assets/index-abc123.js');
    for (const kept of [
      '/assets/index-abc123.js',
      '/assets/index-abc123.css',
      '/assets/rolldown-runtime-def456.js',
      '/assets/vendor-react-ghi789.js',
      '/assets/nunito-latin-600-normal-jkl012.woff2',
      ...STATIC_PRECACHE,
    ]) {
      expect(precache).toContain(kept);
    }
    for (const dropped of [
      '/assets/nunito-latin-600-normal-jkl012.woff',
      '/assets/cities-more-mno345.js',
      '/assets/MapDemo-pqr678.js',
      '/assets/MapDemo-pqr678.css',
      '/assets/SearchDemo-stu901.js',
      '/index.html',
    ]) {
      expect(precache).not.toContain(dropped);
    }
  });

  test('the list is sorted and has no duplicates', () => {
    const { precache } = selectPrecache(FILES);
    expect(precache).toEqual([...precache].sort());
    expect(new Set(precache).size).toBe(precache.length);
  });

  test('throws when the build has no entry JS chunk', () => {
    expect(() => selectPrecache([{ name: 'assets/vendor-react-ghi789.js' }])).toThrow(
      /no entry JS/,
    );
  });
});

describe('buildVersion', () => {
  const list = ['/assets/index-abc123.js', '/'];

  test('is deterministic: same inputs give the same version', () => {
    expect(buildVersion(list, '<html>', 'template')).toBe(
      buildVersion([...list].reverse(), '<html>', 'template'),
    );
  });

  test('changes when the list, the html or the template changes', () => {
    const base = buildVersion(list, '<html>', 'template');
    expect(buildVersion(['/other.js', '/'], '<html>', 'template')).not.toBe(base);
    expect(buildVersion(list, '<html>changed</html>', 'template')).not.toBe(base);
    expect(buildVersion(list, '<html>', 'template v2')).not.toBe(base);
  });

  test('is a short lowercase hex string', () => {
    expect(buildVersion(list, '<html>', 'template')).toMatch(/^[0-9a-f]{16}$/);
  });

  test('changes when the public precache contents change (boot.js, icons, …)', () => {
    const base = buildVersion(list, '<html>', 'template', ['aabb']);
    expect(buildVersion(list, '<html>', 'template', ['ccdd'])).not.toBe(base);
    expect(buildVersion(list, '<html>', 'template', ['aabb'])).toBe(base);
    // The parameter is optional for callers that have nothing to add.
    expect(buildVersion(list, '<html>', 'template')).toBe(
      buildVersion(list, '<html>', 'template', []),
    );
  });
});

describe('readStaticPrecache', () => {
  const publicDir = fileURLToPath(new URL('../../public', import.meta.url));

  test('reads every fixed public precache file from apps/web/public', () => {
    const contents = readStaticPrecache(publicDir);
    expect(contents).toHaveLength(STATIC_PRECACHE.length - 1); // '/' has no file
    for (const content of contents) expect(content.length).toBeGreaterThan(0);
  });

  test('fails the build with a clear message when a file is missing', () => {
    // apps/web/sw holds no public files: the first one must be reported.
    const swDir = fileURLToPath(new URL('../../sw', import.meta.url));
    expect(() => readStaticPrecache(swDir)).toThrow(
      /public precache file \/manifest\.webmanifest is missing/,
    );
  });
});

describe('renderSw', () => {
  const template = readFileSync(fileURLToPath(new URL('../../sw/sw.js', import.meta.url)), 'utf8');

  test('the template carries each placeholder exactly once', () => {
    for (const token of ['__BUILD_HASH__', '__ENTRY__', '__PRECACHE__']) {
      const count = template.split(token).length - 1;
      expect(count, token).toBe(1);
    }
  });

  test('fills version, entry and a parseable precache list', () => {
    const precache = ['/', '/assets/index-abc123.js'];
    const out = renderSw(template, precache, '/assets/index-abc123.js', 'abc123def4567890');
    expect(out).toContain("const VERSION = 'abc123def4567890'");
    expect(out).toContain("const ENTRY = '/assets/index-abc123.js'");
    expect(out).not.toMatch(/__(?:BUILD_HASH|ENTRY|PRECACHE)__/);
    const match = /const PRECACHE = ([\s\S]*?);\n/.exec(out);
    expect(match?.[1]).toBeDefined();
    expect(JSON.parse(match?.[1] ?? 'null')).toEqual(precache);
  });
});
