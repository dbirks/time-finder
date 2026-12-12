/**
 * The South Pole option (ADR-0014): the map-centre setting in Settings, on the
 * one screen at both widths.
 */

import { expect, test } from '@playwright/test';

import { picker, pinClock, skipIntro } from './helpers';

async function chooseSouthPole(page: import('@playwright/test').Page): Promise<void> {
  await page.getByRole('button', { name: 'Settings' }).click();
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  await dialog.getByRole('radio', { name: 'South Pole' }).check();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
}

/** Tap the middle of a slice's own code label: that point is inside the wedge. */
async function tapSliceByCode(page: import('@playwright/test').Page, code: RegExp): Promise<void> {
  const label = page.locator('.tf-map-code', { hasText: code });
  const box = await label.boundingBox();
  expect(box, `code label ${code.source}`).not.toBeNull();
  await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
}

test.describe('south pole map (ADR-0014)', () => {
  test.beforeEach(async ({ page }) => {
    await skipIntro(page);
    await pinClock(page);
    await page.goto('/');
  });

  test('switching to South Pole in Settings relabels the map and persists over reload', async ({
    page,
  }) => {
    const map = page.getByRole('group', { name: /slice/i });
    await expect(map).toHaveAttribute('aria-label', /above the North Pole/);

    await page.getByRole('button', { name: 'Settings' }).click();
    const dialog = page.getByRole('dialog', { name: 'Settings' });
    await dialog.getByRole('radio', { name: 'South Pole' }).check();

    await expect(map).toHaveAttribute('aria-label', /above the South Pole/);
    await expect(map).not.toHaveAttribute('aria-label', /North Pole/);

    // The choice survives a reload (localStorage, not the share link).
    await page.reload();
    await expect(page.getByRole('group', { name: /slice/i })).toHaveAttribute(
      'aria-label',
      /above the South Pole/,
    );
    await page.getByRole('button', { name: 'Settings' }).click();
    await expect(
      page.getByRole('dialog', { name: 'Settings' }).getByRole('radio', { name: 'South Pole' }),
    ).toBeChecked();
  });

  test('code labels mirror onto the south wedges without a reload', async ({ page }) => {
    await chooseSouthPole(page);

    const map = page.getByRole('group', { name: /slice/i });
    const jstButton = map.getByRole('button', { name: /^Add JST ·/ });
    const jstLabel = page.locator('.tf-map-code', { hasText: /^JST$/ });
    await expect(jstButton).toBeVisible();
    await expect(jstLabel).toBeVisible();

    // The JST code label sits inside its slice button's bounding box.
    const buttonBox = await jstButton.boundingBox();
    const labelBox = await jstLabel.boundingBox();
    expect(buttonBox).not.toBeNull();
    expect(labelBox).not.toBeNull();
    const labelCx = labelBox!.x + labelBox!.width / 2;
    const labelCy = labelBox!.y + labelBox!.height / 2;
    expect(labelCx).toBeGreaterThanOrEqual(buttonBox!.x);
    expect(labelCx).toBeLessThanOrEqual(buttonBox!.x + buttonBox!.width);
    expect(labelCy).toBeGreaterThanOrEqual(buttonBox!.y);
    expect(labelCy).toBeLessThanOrEqual(buttonBox!.y + buttonBox!.height);
  });

  test('tapping a slice in the south view adds that zone (badge + picker row)', async ({
    page,
  }) => {
    await expect(page.getByTestId('search-fab-badge')).toHaveText('1');
    await chooseSouthPole(page);
    await tapSliceByCode(page, /^JST$/);
    await expect(page.getByTestId('search-fab-badge')).toHaveText('2');

    // The picker row is the honest list of what is in.
    await page.getByTestId('search-fab').click();
    await expect(picker(page).getByTestId('zone-picker-list').getByText('JST')).toBeVisible();
    await expect(picker(page).getByText(/Japan/)).toBeVisible();
  });

  test('tapping a slice adds it, and a second tap on the same spot removes it', async ({
    page,
  }) => {
    // ADR-0013 item 3: the map toggles. Take the point after the pole switch
    // (the labels move with it) and tap the same point twice.
    await chooseSouthPole(page);
    const label = page.locator('.tf-map-code', { hasText: /^PST$/ });
    const box = await label.boundingBox();
    expect(box, 'PST code label after the pole switch').not.toBeNull();
    const x = box!.x + box!.width / 2;
    const y = box!.y + box!.height / 2;

    await page.mouse.click(x, y);
    await expect(page.getByTestId('search-fab-badge')).toHaveText('2');
    await page.mouse.click(x, y);
    await expect(page.getByTestId('search-fab-badge')).toHaveText('1');
  });
});
