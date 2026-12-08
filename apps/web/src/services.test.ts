// @vitest-environment jsdom
/**
 * App service singletons + the lazy tier-2 catalog load.
 *
 * Vitest sets `import.meta.env.MODE = 'test'`, so services.ts does not arm its
 * own idle timer here; the test arms it explicitly with `requestIdleCallback`
 * stubbed to a no-op, which isolates the "first keystroke starts the load" path.
 */

import { describe, expect, it } from 'vitest';

import { armTier2Cities, catalog, ensureTier2Cities } from './services';

const PORTLAND_ID = '5746545'; // Portland, Oregon — tier 2 (cities-more.json)
const TOKYO_ID = '1850147'; // Tokyo — tier 1 (cities.json)

function idsOf(query: string): string[] {
  return catalog.search(query, 50).map((r) => r.id);
}

describe('lazy tier-2 city catalog', () => {
  it('loads on the first keystroke and widens the shared catalog', async () => {
    expect(idsOf('portland')).not.toContain(PORTLAND_ID);
    expect(idsOf('tokyo')).toContain(TOKYO_ID);

    window.requestIdleCallback = () => 0; // never fires: only the keystroke can trigger it
    armTier2Cities();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'p', bubbles: true }));

    await expect
      .poll(() => idsOf('portland').includes(PORTLAND_ID), { timeout: 30_000 })
      .toBe(true);

    // Same Catalog object, so tier-1 hits and idempotency both hold.
    expect(await ensureTier2Cities()).toBeGreaterThan(5000);
    expect(idsOf('tokyo')).toContain(TOKYO_ID);
    expect(catalog.byId(PORTLAND_ID)?.name).toBe('Portland');
  }, 40_000);
});
