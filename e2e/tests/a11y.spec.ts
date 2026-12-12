import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

import { addZoneFromSearch, lineUpButton, pinClock, skipIntro } from './helpers';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa'];

/** Round 10: pick the theme in Settings (System · Light · Dark). */
async function setTheme(page: Page, target: 'dark' | 'light'): Promise<void> {
  await page.getByRole('button', { name: 'Settings' }).click();
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  await dialog
    .getByRole('radio', { name: target === 'dark' ? 'Dark' : 'Light', exact: true })
    .check();
  await page.keyboard.press('Escape');
  await expect(page.locator('html')).toHaveAttribute('data-theme', target);
}

async function expectNoViolations(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze(page);
  expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
}

/** Add two zones through search and line up. (Map-tap geometry is owned by
 *  r11-map; these tests only need a lined-up view to audit.) */
async function goLinedUp(page: Page): Promise<void> {
  await addZoneFromSearch(page, 'pst', /Pacific Standard Time/);
  await addZoneFromSearch(page, 'tokyo', /Japan Standard Time/);
  await lineUpButton(page).click();
  await expect(page.getByRole('slider', { name: 'Meeting start' })).toBeVisible();
}

test.describe('accessibility (axe, wcag2a/wcag2aa/wcag21aa)', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(
      testInfo.project.name === 'phone',
      'Desktop landing/lined-up audit; phone one-screen audited in onescreen.spec.ts',
    );
    await skipIntro(page);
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
    await goLinedUp(page);
    await setTheme(page, 'dark');
    await expectNoViolations(page);
  });

  test('lined-up, light', async ({ page }) => {
    await goLinedUp(page);
    await setTheme(page, 'light');
    await expectNoViolations(page);
  });

  test('phone map sheet, dark and light', async ({ page }, testInfo) => {
    test.skip(true, 'Phone map sheet removed in round 16 (ADR-0018)');
    test.skip(testInfo.project.name !== 'phone', 'Map sheet is phone-only');
    await goLinedUp(page);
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
