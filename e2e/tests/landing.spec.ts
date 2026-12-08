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

  test('"Line them up" is disabled with a single zone', async ({ page }) => {
    await expect(page.getByRole('button', { name: /Line them up/ })).toBeDisabled();
  });

  test('map is a group of slice buttons whose label mentions slices', async ({ page }) => {
    // With a pick handler the map is role="group" (not role="img") and
    // every not-yet-added slice is a keyboard-focusable button.
    const map = page.getByRole('group', { name: /slice/i });
    await expect(map).toBeVisible();
    await expect(map.getByRole('button', { name: /^Add PST ·/ })).toBeVisible();
  });
});
