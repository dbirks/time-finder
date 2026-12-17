/**
 * Settings (ADR-0022 item 7, README "Settings"): the popover holds Theme
 * (one segmented control: System · Light · Dark) and "About timezone pie"
 * (round 22, ADR-0023), and nothing else — no night
 * shading, no Best/OK marks, no hours around the map, no map centre. An outside
 * tap closes it and does nothing else. Runs on both projects.
 */

import { expect, test, type Locator, type Page } from '@playwright/test';

import { WORKED_LINK, dateChip, pinClock, skipIntro } from './helpers';

async function openSettings(page: Page): Promise<Locator> {
  await page.getByTestId('settings-button').click();
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  await expect(dialog).toBeVisible();
  return dialog;
}

test.describe('settings', () => {
  test.beforeEach(async ({ page }) => {
    await skipIntro(page);
    await pinClock(page);
    await page.goto(WORKED_LINK);
  });

  test('only Theme and About (item 31)', async ({ page }) => {
    const dialog = await openSettings(page);
    // Round 22 (ADR-0023): "About timezone pie", lower case.
    await expect(dialog).toHaveText('ThemeSystemLightDarkAbout timezone pie');
    await expect(dialog.getByRole('radiogroup', { name: 'Theme' })).toBeVisible();
    await expect(dialog.getByRole('radio')).toHaveCount(3);
    await expect(dialog.getByRole('button', { name: 'About timezone pie' })).toBeVisible();
    // Everything the final design removed, by label.
    for (const label of [
      /Night shading/i,
      /Best and OK/i,
      /Best\/OK marks/i,
      /Hours around the map/i,
      /Map centre/i,
      /South Pole/,
      /North Pole/,
      /tzdb/i,
    ]) {
      await expect(dialog.getByText(label)).toHaveCount(0);
    }
  });

  test('the theme radios set html[data-theme]; System removes it', async ({ page }) => {
    // Default is System: the app follows prefers-color-scheme, so no attribute.
    expect(await page.locator('html').getAttribute('data-theme')).toBeNull();
    const dialog = await openSettings(page);
    await dialog.getByRole('radio', { name: 'Dark', exact: true }).check();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await dialog.getByRole('radio', { name: 'Light', exact: true }).check();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await dialog.getByRole('radio', { name: 'System', exact: true }).check();
    expect(await page.locator('html').getAttribute('data-theme')).toBeNull();
    // System follows prefers-color-scheme.
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(13, 21, 48)');
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(232, 241, 251)');
  });

  test('the theme survives a reload and the radio comes back checked', async ({ page }) => {
    const dialog = await openSettings(page);
    await dialog.getByRole('radio', { name: 'Dark', exact: true }).check();
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    const again = await openSettings(page);
    await expect(again.getByRole('radio', { name: 'Dark', exact: true })).toBeChecked();
  });

  test('the popover is right-aligned under the header buttons, 20 px radius', async ({ page }) => {
    const dialog = await openSettings(page);
    const box = (await dialog.boundingBox())!;
    const button = (await page.getByTestId('settings-button').boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(button.x + button.width + 1);
    expect(box.y).toBeGreaterThan(button.y);
    const style = await dialog.evaluate((el) => ({
      radius: getComputedStyle(el).borderTopLeftRadius,
      minWidth: getComputedStyle(el).minWidth,
      width: Math.round(el.getBoundingClientRect().width),
    }));
    expect(style.radius).toBe('20px');
    expect(parseInt(style.minWidth, 10)).toBeGreaterThanOrEqual(280);
    expect(style.width).toBeGreaterThanOrEqual(280);
  });

  test('item 32: an outside tap closes it and touches nothing', async ({ page }) => {
    await openSettings(page);
    const label = page.locator('.tf-map-code', { hasText: /^JST$/ });
    const box = (await label.boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(page.getByRole('dialog', { name: 'Settings' })).toBeHidden();
    // It did not add the slice it landed on...
    const count = await page
      .getByTestId('search-fab-badge')
      .or(page.getByTestId('desk-count'))
      .first()
      .textContent();
    expect(count).toBe('3');
    // ...nor change the date, and the app is still on the same instant.
    await expect(dateChip(page)).toHaveText('Today');
  });

  test('an outside tap does not press the button under it', async ({ page }) => {
    // README "Popovers in general": the tap closes the popover and does nothing
    // else — the click the released pointer produces is swallowed even though
    // the popover has already unmounted its listener for it.
    await openSettings(page);
    const share = page.getByTestId('share-button');
    await share.click();
    await expect(page.getByRole('dialog', { name: 'Settings' })).toBeHidden();
    await expect(page.getByRole('dialog', { name: 'Share link' })).toHaveCount(0);
    // The button is fine: the next tap presses it normally.
    await share.click();
    await expect(page.getByRole('dialog', { name: 'Share link' })).toBeVisible();
  });

  test('About timezone pie reopens the intro card', async ({ page }) => {
    const dialog = await openSettings(page);
    await dialog.getByTestId('settings-about').click();
    const intro = page.getByTestId('intro-dialog');
    await expect(intro).toBeVisible();
    await expect(page.getByRole('dialog', { name: 'Settings' })).toBeHidden();
    await page.getByTestId('intro-get-started').click();
    await expect(intro).toBeHidden();
  });

  test('Escape closes it and returns the focus to the button', async ({ page }) => {
    await openSettings(page);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Settings' })).toBeHidden();
    await expect(page.getByTestId('settings-button')).toBeFocused();
  });

  test('at most one popover is open at a time', async ({ page }) => {
    await openSettings(page);
    // The tap on the other header button closes Settings and does nothing else,
    // so the second popover needs a tap of its own (README "Popovers in
    // general"); the two are never open together.
    await page.getByTestId('share-button').click();
    await expect(page.getByRole('dialog', { name: 'Settings' })).toBeHidden();
    await expect(page.getByRole('dialog', { name: 'Share link' })).toHaveCount(0);
    await page.getByTestId('share-button').click();
    await expect(page.getByRole('dialog', { name: 'Share link' })).toBeVisible();
    await expect(page.getByRole('dialog', { name: 'Settings' })).toHaveCount(0);
  });
});
