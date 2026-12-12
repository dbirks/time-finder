/**
 * Rim hour labels (ADR-0017 item 2). ADR-0020 made them the "Hours around the
 * map" setting, off by default, so every phone test here turns the setting on
 * through the Settings UI first. The phone map has no sky ring, so its hours
 * live just outside the rim; the desktop map keeps the ring labels instead and
 * draws no rim hours.
 *
 * Round 19: the rim sun sits on the noon meridian, so the "12P" label yields to
 * it and the phone shows seven labels, not eight.
 */

import { expect, test, type Page } from '@playwright/test';

import { pinClock, skipIntro } from './helpers';

const RIM_LABELS = ['12A', '3A', '6A', '9A', '3P', '6P', '9P'];

/**
 * ADR-0020: the hours around the phone map are a setting, off by default, so
 * these tests switch it on in the Settings panel (a real click, not a storage
 * poke). The choice persists for the rest of the test's browser context.
 */
async function enableRimHours(page: Page): Promise<void> {
  const checkbox = page.getByRole('checkbox', { name: 'Hours around the map' });
  await page.getByTestId('settings-button').click();
  await expect(checkbox).toBeVisible();
  await checkbox.check();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('settings-popover')).toHaveCount(0);
}

test.describe('rim hour labels (ADR-0017 item 2)', () => {
  test('with the setting off by default the phone hero shows no rim labels', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'Rim hours are the phone map chrome');

    await skipIntro(page);
    await pinClock(page, new Date('2026-12-09T02:30:00Z'));
    await page.goto('/');

    // ADR-0020: the round-16 default has no hours around the map, and the disc
    // gets the larger viewBox.
    await expect(page.locator('.tf-hero-map svg .tf-map-rim-hour')).toHaveCount(0);
    const viewBox = await page.locator('.tf-hero-map svg').getAttribute('viewBox');
    expect(viewBox).toBe('40 40 720 720');

    // The setting is offered unchecked.
    await page.getByTestId('settings-button').click();
    await expect(page.getByRole('checkbox', { name: 'Hours around the map' })).not.toBeChecked();
    await page.keyboard.press('Escape');
  });

  test('phone hero shows 7 unclipped rim labels (noon yields to the sun), zero console errors', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'Rim hours are the phone map chrome');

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
    await enableRimHours(page);

    const labels = page.locator('.tf-hero-map svg .tf-map-rim-hour');
    await expect(labels).toHaveCount(RIM_LABELS.length);
    await expect(labels).toHaveText(RIM_LABELS);
    // The noon label is the one under the sun.
    await expect(labels.filter({ hasText: /^12P$/ })).toHaveCount(0);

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

  test('the rim sun takes the noon slot, and a label 3 h later has moved on', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'Rim hours are the phone map chrome');

    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => {
      consoleErrors.push(err.message);
    });

    const labelLocator = page.locator('.tf-hero-map svg .tf-map-rim-hour', { hasText: /^3P$/ });

    await skipIntro(page);
    await pinClock(page, new Date('2026-12-09T02:30:00Z'));
    await page.goto('/');
    await enableRimHours(page);
    await expect(labelLocator).toBeVisible();
    const sunAtNoon = await page.locator('.tf-map-rim-sun').getAttribute('data-subsolar-lon');
    const first = await labelLocator.boundingBox();
    expect(first).not.toBeNull();

    await pinClock(page, new Date('2026-12-09T05:30:00Z'));
    await page.goto('/');
    await expect(labelLocator).toBeVisible();
    const second = await labelLocator.boundingBox();
    expect(second).not.toBeNull();

    const moved = Math.hypot(second!.x - first!.x, second!.y - first!.y);
    expect(moved).toBeGreaterThan(20);
    // The sun moved too (it is not pinned to the label).
    const sunLater = await page.locator('.tf-map-rim-sun').getAttribute('data-subsolar-lon');
    expect(sunLater).not.toBe(sunAtNoon);
    expect(consoleErrors).toEqual([]);
  });

  test('the desktop map keeps the sky ring labels and draws no rim hours', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Desktop map chrome');

    await skipIntro(page);
    await pinClock(page, new Date('2026-12-09T02:30:00Z'));
    await page.goto('/');

    await expect(page.locator('.tf-map-rim-hour')).toHaveCount(0);
    await expect(page.locator('.tf-map-hour-label').first()).toBeVisible();
  });
});
