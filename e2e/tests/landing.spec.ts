import { expect, test } from '@playwright/test';

import { pinClock, zoneChips, SEARCH_LABEL, search } from './helpers';

test.describe('landing', () => {
  test.beforeEach(async ({ page }) => {
    await pinClock(page);
    await page.goto('/');
  });

  test('heading, search, device chip and disabled line-up button', async ({ page }) => {
    await expect(
      page.getByRole('heading', { level: 1, name: /Add everyone.s time zones/ }),
    ).toBeVisible();
  });

  test('search box is a combobox named "Add a time zone, city or country"', async ({ page }) => {
    await expect(search(page)).toBeVisible();
    await expect(search(page)).toHaveAccessibleName(SEARCH_LABEL);
  });

  test('device zone chip shows the code EST and the name "Eastern · your device"', async ({
    page,
  }) => {
    const chips = zoneChips(page);
    await expect(chips.getByText('EST', { exact: true })).toBeVisible();
    await expect(chips.getByText('Eastern · your device')).toBeVisible();
  });

  test('"Find a time" is disabled with a single zone', async ({ page }) => {
    await expect(page.getByRole('button', { name: /Find a time/ })).toBeDisabled();
  });

  test('map is a group of slice buttons whose label mentions slices', async ({ page }) => {
    // With a pick handler the map is role="group" (not role="img") and
    // every not-yet-added slice is a keyboard-focusable button.
    const map = page.getByRole('group', { name: /slice/i });
    await expect(map).toBeVisible();
    await expect(map.getByRole('button', { name: /^Add PST ·/ })).toBeVisible();
  });

  test('clicking an added slice on desktop removes that zone', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'phone', 'Desktop-only toggle test');
    const map = page.getByRole('group', { name: /slice/i });
    const estSlice = map.getByRole('button', { name: /^EST ·.*, added$/ });
    const box = await estSlice.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await expect(zoneChips(page).getByText('EST', { exact: true })).toHaveCount(0);
  });

  test('map settings (sky ring and white labels) toggle and persist across reloads', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name === 'phone', 'Desktop-only sky ring test');
    await expect(page.locator('.tf-map-hour-label').first()).toBeVisible();
    await expect(page.locator('.tf-map-badge rect').first()).toHaveAttribute('fill', '#0D1530');

    await page.getByRole('button', { name: 'Settings' }).click();
    const dialog = page.getByRole('dialog', { name: 'Settings' });
    await dialog.getByLabel('Sky ring around the map').uncheck();
    await dialog.getByRole('radio', { name: 'White labels' }).check();

    await expect(page.locator('.tf-map-hour-label')).toHaveCount(0);
    await expect(page.locator('.tf-map-badge rect').first()).toHaveAttribute('fill', '#FFFFFF');

    await page.reload();
    await expect(page.locator('.tf-map-hour-label')).toHaveCount(0);
    await expect(page.locator('.tf-map-badge rect').first()).toHaveAttribute('fill', '#FFFFFF');
  });

  test('the landing map draws the current instant, not the meeting slot (ADR-0013)', async ({
    page,
  }) => {
    // Device zone is America/New_York (config). 2026-12-09T02:00Z is
    // 9:00 PM EST — evening, and deep night over the eastern US.
    // pinClock also stubs HEAD /healthz with this instant, so the site's
    // clock sync applies no offset (the stub dedupes with the old local route).
    await pinClock(page, new Date('2026-12-09T02:00:00Z'));
    await page.goto('/');

    // The hero map is labelled with the instant it draws: 9:00 PM EST.
    const map = page.getByRole('group', { name: /slice/i });
    await expect(map).toHaveAttribute('aria-label', /at 9:00 PM EST\./);

    // And the device chip's sky glyph is the 9 PM sky colour (#34307a), not
    // the 10 AM morning sky the meeting slot would have produced.
    const estChip = zoneChips(page).getByRole('listitem').filter({ hasText: 'EST' });
    await expect(estChip.locator('svg path[fill="#34307a"]')).toHaveCount(1);
  });
});

test.describe('landing map tap (ADR-0013)', () => {
  test.beforeEach(async ({ page }) => {
    await pinClock(page);
    await page.goto('/');
  });

  test('clicking an unadded slice adds the zone; there is no tap card', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name === 'phone', 'Desktop-only toggle test');
    const map = page.getByRole('group', { name: /slice/i });
    const pstSlice = map.getByRole('button', { name: /^Add PST ·/ });
    const box = await pstSlice.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await expect(zoneChips(page).getByText('PST', { exact: true })).toBeVisible();
    await expect(page.locator('[data-testid="phone-tap-card"]')).toHaveCount(0);
    await expect(page.locator('.tf-tapcard')).toHaveCount(0);
  });
});
