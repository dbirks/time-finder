/**
 * Accessibility (axe, wcag2a/wcag2aa/wcag21aa) on the one screen: the screen
 * itself in both themes, the first-visit intro, the zone picker and Everyone's
 * day. ADR-0019 leaves one layout at every width, so both projects are audited.
 *
 * The theme is switched through `prefers-color-scheme` (the app's default
 * setting is System): the modals are aria-modal, so Settings is unreachable
 * while the intro or the picker is open.
 */

import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

import { addWorkedZones, openWorkedExample, picker, pinClock, skipIntro } from './helpers';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa'];

/**
 * Switch the theme through prefers-color-scheme (the app's own setting defaults
 * to System) and wait for the colour transition to land, or axe audits a frame
 * where the ink has switched but the background has not.
 */
async function setScheme(page: Page, scheme: 'dark' | 'light'): Promise<void> {
  const bg = scheme === 'dark' ? 'rgb(13, 21, 48)' : 'rgb(232, 241, 251)';
  await page.emulateMedia({ colorScheme: scheme });
  await expect(page.locator('body')).toHaveCSS('background-color', bg);
  await page.waitForTimeout(220);
}

async function expectNoViolations(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze(page);
  expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
}

test.describe('accessibility (axe, wcag2a/wcag2aa/wcag21aa)', () => {
  test('the first-visit intro, dark and light', async ({ page }) => {
    await pinClock(page);
    await page.goto('/');
    await expect(page.getByTestId('intro-dialog')).toBeVisible();

    await setScheme(page, 'dark');
    await expectNoViolations(page);
    await setScheme(page, 'light');
    await expectNoViolations(page);

    await page.getByTestId('intro-get-started').click();
    await expect(page.getByTestId('intro-dialog')).toBeHidden();
    await expectNoViolations(page);
  });

  test('one screen with zones, dark and light', async ({ page }) => {
    await openWorkedExample(page);
    await setScheme(page, 'dark');
    await expectNoViolations(page);
    await setScheme(page, 'light');
    await expectNoViolations(page);
  });

  test('the zone picker, dark', async ({ page }) => {
    await skipIntro(page);
    await pinClock(page);
    await page.goto('/');
    await setScheme(page, 'dark');
    await addWorkedZones(page);
    await page.getByTestId('search-fab').click();
    await expect(picker(page)).toBeVisible();
    await expectNoViolations(page);
  });

  test("Everyone's day, light", async ({ page }) => {
    await openWorkedExample(page);
    await setScheme(page, 'light');
    await page.getByTestId('everyone-day-btn').click();
    await expect(page.getByTestId('everyone-day')).toBeVisible();
    await expectNoViolations(page);
  });

  test('the first screen with no zones, dark', async ({ page }) => {
    await page.addInitScript(() => {
      try {
        window.localStorage.clear();
        window.localStorage.setItem('tf-intro-seen', '1');
      } catch {
        /* ignore */
      }
    });
    await pinClock(page);
    await page.goto('/');
    await setScheme(page, 'dark');
    await expect(page.getByTestId('add-zones-btn')).toBeVisible();
    await expectNoViolations(page);
  });
});
