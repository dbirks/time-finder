import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

import { lineUpButton, pinClock } from './helpers';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa'];

/** Click the theme button until <html data-theme> is the requested theme. */
async function setTheme(page: Page, target: 'dark' | 'light'): Promise<void> {
  for (let i = 0; i < 2; i++) {
    const attr = await page.locator('html').getAttribute('data-theme');
    if (attr === target || (attr === null && target === 'light')) return;
    await page.getByRole('button', { name: /^Switch to (dark|light) theme$/ }).click();
  }
  expect(await page.locator('html').getAttribute('data-theme')).toBe(target);
}

async function expectNoViolations(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze(page);
  expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
}

/** Add two zones via the map slices (no search required) and line up. */
async function goLinedUpViaMap(page: Page): Promise<void> {
  // Slice buttons are named "Add <CODE> · <name> · <time>".
  await page.getByRole('button', { name: /^Add PST ·/ }).click();
  await page.getByRole('button', { name: /^Add JST ·/ }).click();
  await lineUpButton(page).click();
  await expect(page.getByRole('slider', { name: 'Meeting start' })).toBeVisible();
}

test.describe('accessibility (axe, wcag2a/wcag2aa/wcag21aa)', () => {
  test.beforeEach(async ({ page }) => {
    await pinClock(page);
    await page.goto('/');
  });

  test('landing, dark', async ({ page }) => {
    await setTheme(page, 'dark');
    await expectNoViolations(page);
  });

  test('landing, light', async ({ page }) => {
    await setTheme(page, 'light');
    await expectNoViolations(page);
  });

  test('lined-up, dark', async ({ page }) => {
    await goLinedUpViaMap(page);
    await setTheme(page, 'dark');
    await expectNoViolations(page);
  });

  test('lined-up, light', async ({ page }) => {
    await goLinedUpViaMap(page);
    await setTheme(page, 'light');
    await expectNoViolations(page);
  });

  test('phone map sheet, dark and light', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'Map sheet is phone-only');
    await goLinedUpViaMap(page);
    await setTheme(page, 'dark');
    await page.getByTestId('phone-map-trigger').click();
    await expect(page.getByRole('dialog', { name: 'Time zone map' })).toBeVisible();
    await expectNoViolations(page);

    await page.getByRole('button', { name: 'Close map' }).click();
    await setTheme(page, 'light');
    await page.getByTestId('phone-map-trigger').click();
    await expect(page.getByRole('dialog', { name: 'Time zone map' })).toBeVisible();
    await expectNoViolations(page);
  });
});
