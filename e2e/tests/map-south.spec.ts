import { expect, test } from '@playwright/test';

import { pinClock, skipIntro, zoneChips } from './helpers';

/** ADR-0014: the map centre setting switches between the two poles. */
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

  /**
   * Regression for the stale-memo bug: after switching the pole without a
   * reload, the slice code labels must mirror onto the south wedges (they
   * used to stay at their north-pole positions).
   */
  test('code labels mirror onto the south wedges without a reload', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'phone', 'Desktop-only toggle test');

    await page.getByRole('button', { name: 'Settings' }).click();
    await page
      .getByRole('dialog', { name: 'Settings' })
      .getByRole('radio', { name: 'South Pole' })
      .check();
    await page.keyboard.press('Escape');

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

  test('clicking the JST slice in the south view adds Japan/JST', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'phone', 'Desktop-only toggle test');

    await page.getByRole('button', { name: 'Settings' }).click();
    await page
      .getByRole('dialog', { name: 'Settings' })
      .getByRole('radio', { name: 'South Pole' })
      .check();
    await page.keyboard.press('Escape');

    const map = page.getByRole('group', { name: /slice/i });
    const jstSlice = map.getByRole('button', { name: /^Add JST ·/ });
    const box = await jstSlice.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await expect(zoneChips(page).getByText('JST', { exact: true })).toBeVisible();
    await expect(zoneChips(page).getByText(/Japan/)).toBeVisible();
  });

  test('clicking a slice in the south view still adds the right zone', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name === 'phone', 'Desktop-only toggle test');

    await page.getByRole('button', { name: 'Settings' }).click();
    await page
      .getByRole('dialog', { name: 'Settings' })
      .getByRole('radio', { name: 'South Pole' })
      .check();
    await page.keyboard.press('Escape');

    const map = page.getByRole('group', { name: /slice/i });
    const pstSlice = map.getByRole('button', { name: /^Add PST ·/ });
    const box = await pstSlice.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await expect(zoneChips(page).getByText('PST', { exact: true })).toBeVisible();
  });
});
