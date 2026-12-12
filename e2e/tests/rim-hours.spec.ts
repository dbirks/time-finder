import { expect, test } from '@playwright/test';

import { pinClock, skipIntro } from './helpers';

test.describe('rim hour labels (ADR-0017 item 2)', () => {
  test('phone hero shows 8 unclipped rim labels and zero console errors', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'Phone-only rim-hours check');

    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => {
      consoleErrors.push(err.message);
    });

    await skipIntro(page);
    await pinClock(page, new Date('2026-12-09T02:30:00Z'));
    await page.goto('/');

    const labels = page.locator('.tf-hero-map svg .tf-map-rim-hour');
    await expect(labels).toHaveCount(8);
    await expect(labels).toHaveText(['12A', '3A', '6A', '9A', '12P', '3P', '6P', '9P']);

    // Every rim label stays inside the SVG viewport box (not clipped).
    const svgBox = await page.locator('.tf-hero-map svg').boundingBox();
    expect(svgBox).not.toBeNull();
    const count = await labels.count();
    for (let i = 0; i < count; i++) {
      const box = await labels.nth(i).boundingBox();
      expect(box, `rim label ${i} boundingBox`).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(svgBox!.x - 1);
      expect(box!.y).toBeGreaterThanOrEqual(svgBox!.y - 1);
      expect(box!.x + box!.width).toBeLessThanOrEqual(svgBox!.x + svgBox!.width + 1);
      expect(box!.y + box!.height).toBeLessThanOrEqual(svgBox!.y + svgBox!.height + 1);
    }

    expect(consoleErrors).toEqual([]);
  });

  test('at two pinned instants 3 h apart the "12P" label position differs with zero console errors', async ({
    page,
  }, testInfo) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => {
      consoleErrors.push(err.message);
    });

    const isPhone = testInfo.project.name === 'phone';
    const labelLocator = isPhone
      ? page.locator('.tf-hero-map svg .tf-map-rim-hour', { hasText: /^12P$/ })
      : page.locator('.tf-hero-map svg .tf-map-hour-label', { hasText: /^1p$/ });

    await skipIntro(page);
    await pinClock(page, new Date('2026-12-09T02:30:00Z'));
    await page.goto('/');
    await expect(labelLocator).toBeVisible();
    const first = await labelLocator.boundingBox();
    expect(first).not.toBeNull();

    await pinClock(page, new Date('2026-12-09T05:30:00Z'));
    await page.goto('/');
    await expect(labelLocator).toBeVisible();
    const second = await labelLocator.boundingBox();
    expect(second).not.toBeNull();

    const moved = Math.hypot(second!.x - first!.x, second!.y - first!.y);
    expect(moved).toBeGreaterThan(20);
    expect(consoleErrors).toEqual([]);
  });
});
