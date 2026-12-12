import { expect, test } from '@playwright/test';

import { pinClock, skipIntro } from './helpers';

/** Round 10: the theme lives in Settings (System · Light · Dark), not a
 *  header button. Pick a radio in the Settings popover. */
async function setThemeViaSettings(page: import('@playwright/test').Page, name: string) {
  await page.getByRole('button', { name: 'Settings' }).click();
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  await dialog.getByRole('radio', { name, exact: true }).check();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
}

test.describe('theme', () => {
  test.beforeEach(async ({ page }) => {
    await skipIntro(page);
    await pinClock(page);
    await page.goto('/');
  });

  test('no theme toggle button in the header', async ({ page }) => {
    await expect(page.getByRole('button', { name: /Switch to (dark|light) theme/ })).toHaveCount(0);
  });

  test('settings theme radios set html[data-theme]; System removes it', async ({ page }) => {
    // Default is System: the app follows prefers-color-scheme ("light" here),
    // so no data-theme attribute is set.
    expect(await page.locator('html').getAttribute('data-theme')).toBeNull();

    await setThemeViaSettings(page, 'Dark');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    await setThemeViaSettings(page, 'Light');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    await setThemeViaSettings(page, 'System');
    expect(await page.locator('html').getAttribute('data-theme')).toBeNull();
  });

  test('theme choice persists across reloads', async ({ page }) => {
    await setThemeViaSettings(page, 'Dark');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.getByRole('button', { name: 'Settings' }).click();
    await expect(
      page.getByRole('dialog', { name: 'Settings' }).getByRole('radio', { name: 'Dark' }),
    ).toBeChecked();
  });

  test('settings dialog has the night-shading toggle', async ({ page }) => {
    await page.getByRole('button', { name: 'Settings' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    const night = dialog.getByLabel(/Night shading/);
    await expect(night).toBeVisible();
    // default: night shading is faint (on)
    expect(await night.isChecked()).toBe(true);
    await night.uncheck();
    await expect(night).not.toBeChecked();
    await night.check();
    await expect(night).toBeChecked();
  });

  test('removed settings: no sky ring or label controls (ADR-0015)', async ({ page }) => {
    await page.getByRole('button', { name: 'Settings' }).click();
    const dialog = page.getByRole('dialog', { name: 'Settings' });
    await expect(dialog.getByText('Sky ring around the map')).toHaveCount(0);
    await expect(dialog.getByRole('radio', { name: /labels/i })).toHaveCount(0);
    // kept: map centre (ADR-0014) and the fixed hours note
    await expect(dialog.getByRole('radio', { name: 'North Pole' })).toBeVisible();
    await expect(dialog.getByText(/nominal hours/i)).toBeVisible();
  });
});
