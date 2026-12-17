/**
 * The theme (ADR-0022 item 7, round 22 ADR-0023): the choice lives in Settings,
 * which holds Theme — one segmented control (System · Light · Dark) — and
 * nothing else. System follows prefers-color-scheme
 * and is the default; the chosen theme is the app's one stored preference
 * besides tf-intro-seen and tf-hint-gone. Replaces the old night-shading and
 * Best/OK-mark controls (ADR-0014/0020, superseded by ADR-0022). Runs on both
 * projects.
 */

import { expect, test, type Page } from '@playwright/test';

import { WORKED_LINK, pinClock, skipIntro } from './helpers';

async function setTheme(page: Page, name: 'System' | 'Light' | 'Dark'): Promise<void> {
  await page.getByRole('button', { name: 'Settings' }).click();
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  await dialog.getByRole('radio', { name, exact: true }).check();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
}

const DARK_BG = 'rgb(13, 21, 48)';
const LIGHT_BG = 'rgb(232, 241, 251)';

test.describe('theme', () => {
  test.beforeEach(async ({ page }) => {
    await skipIntro(page);
    await pinClock(page);
    await page.goto(WORKED_LINK);
  });

  test('no theme toggle in the header: the theme lives in Settings', async ({ page }) => {
    await expect(page.getByRole('button', { name: /Switch to (dark|light) theme/ })).toHaveCount(0);
    await expect(page.getByTestId('settings-button')).toHaveCount(1);
  });

  test('System, Light and Dark set html[data-theme]; System removes it', async ({ page }) => {
    expect(await page.locator('html').getAttribute('data-theme')).toBeNull();
    // System follows prefers-color-scheme ("light" is Playwright's default).
    await expect(page.locator('body')).toHaveCSS('background-color', LIGHT_BG);

    await setTheme(page, 'Dark');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('body')).toHaveCSS('background-color', DARK_BG);

    await setTheme(page, 'Light');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(page.locator('body')).toHaveCSS('background-color', LIGHT_BG);

    await setTheme(page, 'System');
    expect(await page.locator('html').getAttribute('data-theme')).toBeNull();
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(page.locator('body')).toHaveCSS('background-color', DARK_BG);
  });

  test('the choice persists across a reload, and the radio comes back checked', async ({
    page,
  }) => {
    await setTheme(page, 'Dark');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.getByRole('button', { name: 'Settings' }).click();
    await expect(
      page
        .getByRole('dialog', { name: 'Settings' })
        .getByRole('radio', { name: 'Dark', exact: true }),
    ).toBeChecked();
  });

  test('the tokens follow the theme, including the map label and the badge', async ({ page }) => {
    const read = () =>
      page.evaluate(() => {
        const root = getComputedStyle(document.documentElement);
        const sun = document.querySelector('.tf-map-sun-body')!;
        return {
          bg: root.getPropertyValue('--tf-bg').trim(),
          badge: root.getPropertyValue('--tf-badge').trim(),
          label: document.querySelector('.tf-map-code')
            ? getComputedStyle(document.querySelector('.tf-map-code')!).fill
            : '',
          sun: sun.getAttribute('fill'),
          // ADR-0024 item 5: the tint opacity sits on the wedges' group now.
          tint: getComputedStyle(document.querySelector('.tf-map-tint')!).opacity,
        };
      });

    await setTheme(page, 'Dark');
    const dark = await read();
    expect(dark.bg.toLowerCase()).toBe('#0d1530');
    expect(dark.badge.toLowerCase()).toBe('#3d7bd9');
    expect(dark.tint).toBe('0.75');
    // The sun keeps the handoff's colour in both themes (README "The sun").
    expect(dark.sun).toBe('#F3D27C');

    await setTheme(page, 'Light');
    const light = await read();
    expect(light.bg.toLowerCase()).toBe('#e8f1fb');
    expect(light.tint).toBe('0.85');
    expect(light.sun).toBe('#F3D27C');
  });

  test('the sky tint itself does not change with the theme, and is never green', async ({
    page,
  }) => {
    const skyOf = () =>
      page.evaluate(() =>
        [...document.querySelectorAll('.tf-slice')]
          .slice(0, 60)
          .map((p) => p.getAttribute('fill') ?? ''),
      );
    await setTheme(page, 'Dark');
    const dark = await skyOf();
    await setTheme(page, 'Light');
    const light = await skyOf();
    expect(dark).toEqual(light);
    expect(dark.length).toBeGreaterThan(10);
    for (const hex of dark) {
      const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
      expect(m, hex).not.toBeNull();
      const [, r, g, b] = m!;
      const R = parseInt(r!, 16);
      const G = parseInt(g!, 16);
      const B = parseInt(b!, 16);
      // No green: the sky is never the channel that leads (README "Sky colours").
      expect(G > R && G > B, hex).toBe(false);
    }
  });
});
