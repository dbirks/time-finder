import { expect, test } from '@playwright/test';

import { pinClock } from './helpers';

test.describe('theme', () => {
  test.beforeEach(async ({ page }) => {
    await pinClock(page);
    await page.goto('/');
  });

  test('theme button toggles html[data-theme] between dark and light', async ({ page }) => {
    const current = async () =>
      (await page.locator('html').getAttribute('data-theme')) ??
      // no attribute: the app follows prefers-color-scheme, which is
      // "light" for this context
      'light';

    let theme = await current();
    for (let i = 0; i < 2; i++) {
      await page.getByRole('button', { name: /^Switch to (dark|light) theme$/ }).click();
      const next = await current();
      expect(next).not.toBe(theme);
      expect(['dark', 'light']).toContain(next);
      theme = next;
    }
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
});
