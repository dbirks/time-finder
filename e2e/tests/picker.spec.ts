/**
 * The zone picker (ADR-0022 item 4, README "Zone picker (phone)"): a
 * full-screen layer over the map, the zone list ending in trash buttons, a
 * Clear all that is offered only with zones, grouped results while typing, no
 * Quick add anywhere, and a Done that sticks to the bottom. Phone and tablet —
 * desktop has no overlay, so it runs on the phone project only.
 */

import { expect, test, type Page } from '@playwright/test';

import {
  ONE_ZONE_LINK,
  WORKED_LINK,
  addZoneFromSearch,
  picker,
  pinClock,
  searchInput,
  skipIntro,
} from './helpers';

// Below 980 px only: this surface exists at no other width.
test.beforeEach(async ({}, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'phone project only');
});

test.describe.configure({ mode: 'serial' });

async function openPicker(page: Page): Promise<void> {
  await page.getByTestId('search-fab').click();
  await expect(picker(page)).toBeVisible();
  // The column grows out of the FAB over 0.24 s; wait for it to settle before
  // measuring anything, or the transform is mid-flight.
  await page.waitForTimeout(400);
}

test.describe('the zone picker (phone)', () => {
  test.beforeEach(async ({ page }) => {
    await skipIntro(page);
    await pinClock(page);
  });

  test('the header row, the list and the trash buttons', async ({ page }) => {
    await page.goto(WORKED_LINK);
    await openPicker(page);

    await expect(picker(page).locator('.tf-picker-zhead b')).toHaveText('3 zones');
    const rows = picker(page).getByTestId('zone-picker-list').locator('li');
    await expect(rows).toHaveCount(3);

    // Item 15: each row ends in a trash button, not ×, labelled with the zone's name.
    const trash = picker(page).getByTestId('zone-picker-remove');
    await expect(trash).toHaveCount(3);
    const labels = await trash.evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')));
    expect(labels).toEqual(['Remove Eastern', 'Remove Pacific', 'Remove India']);
    const first = trash.first();
    const box = (await first.boundingBox())!;
    expect(box.width).toBeCloseTo(36, 0);
    expect(box.height).toBeCloseTo(36, 0);
    await expect(first.locator('svg')).toHaveCount(1);
    expect(
      await first.evaluate((el) => {
        const svg = el.querySelector('svg')!;
        // The handoff's trash path (a bin), not the × path.
        return (svg.innerHTML.match(/[HVhv]/g) ?? []).length > 0;
      }),
    ).toBe(true);

    // The row carries the mini globe, the code over the name and the time there.
    const row0 = rows.first();
    await expect(row0.locator('.tf-picker-zt b')).toHaveText('EST');
    await expect(row0.locator('.tf-picker-zt span')).toHaveText('Eastern · UTC−5');
    await expect(row0.locator('.tf-picker-zr')).toHaveText('10:00 AM');
    await expect(row0.locator('svg').first()).toBeVisible();
  });

  test('a trash button removes that zone; the badge follows', async ({ page }) => {
    await page.goto(ONE_ZONE_LINK);
    await openPicker(page);
    await expect(page.getByTestId('search-fab-badge')).toHaveText('1');
    await picker(page).getByTestId('zone-picker-remove').first().click();
    await expect(picker(page).getByTestId('zone-picker-list')).toHaveCount(0);
    await expect(picker(page).locator('.tf-picker-zhead b')).toHaveText('No zones yet');
    await expect(picker(page).getByTestId('zone-picker-empty-hint')).toHaveText(
      'Type a code, a city or a country. You can add as many as you like.',
    );
    // Clear all is offered only with zones.
    await expect(picker(page).getByTestId('zone-picker-clear-all')).toHaveCount(0);
    await addZoneFromSearch(page, 'jst', /^JST\b/);
    await expect(picker(page).locator('.tf-picker-zhead b')).toHaveText('1 zone');
    await picker(page).getByTestId('zone-picker-close').click();
    await expect(picker(page)).toBeHidden();
    await expect(page.getByTestId('search-fab-badge')).toHaveText('1');
  });

  test('Clear all empties the list and the toast offers Undo for a while', async ({ page }) => {
    await page.goto(WORKED_LINK);
    await openPicker(page);
    await picker(page).getByTestId('zone-picker-clear-all').click();
    await expect(picker(page).locator('.tf-picker-zhead b')).toHaveText('No zones yet');
    const toast = page.getByTestId('toast');
    await expect(toast).toContainText('Cleared 3 zones');
    await expect(toast.getByText('Undo')).toBeVisible();
    await page.getByTestId('toast-action').click();
    await expect(picker(page).getByTestId('zone-picker-list').locator('li')).toHaveCount(3);
    await expect(toast).toHaveCount(0);
  });

  test('item 16: there is no Quick add row, at any point', async ({ page }) => {
    await page.goto(WORKED_LINK);
    await openPicker(page);
    await expect(picker(page).getByText(/Quick add/i)).toHaveCount(0);
    await searchInput(page).fill('tok');
    await expect(picker(page).getByTestId('zone-search-listbox')).toBeVisible();
    await expect(picker(page).getByText(/Quick add/i)).toHaveCount(0);
    // Nothing in the page offers it either.
    await expect(page.getByText(/Quick add/i)).toHaveCount(0);
  });

  test('results are grouped, and picking one keeps the picker open', async ({ page }) => {
    await page.goto(ONE_ZONE_LINK);
    await openPicker(page);
    await addZoneFromSearch(page, 'tok', /^Tokyo\b/);
    await expect(picker(page)).toBeVisible();
    await expect(picker(page).getByTestId('zone-picker-list').locator('li')).toHaveCount(2);
    // Adding a city keeps the city as the zone's display name.
    await expect(picker(page).getByText('Tokyo · UTC+9')).toBeVisible();
    // The zone list header counts, and the empty hint is gone.
    await expect(picker(page).locator('.tf-picker-zhead b')).toHaveText('2 zones');
    await expect(searchInput(page)).toBeFocused();
  });

  test('the groups and the no-match line (README "Search")', async ({ page }) => {
    await page.goto(ONE_ZONE_LINK);
    await openPicker(page);
    await searchInput(page).fill('india');
    const groups = await page.getByRole('group').allTextContents();
    expect(groups.filter((g) => /Time zone codes|Cities|Countries/.test(g)).length).toBeGreaterThan(
      0,
    );
    await searchInput(page).fill('zzzz');
    await expect(picker(page).getByTestId('zone-search-empty')).toHaveText(
      'No match for “zzzz”. Try a city, a country, a code like CET, or an offset like +5:30.',
    );
  });

  test('item 18: the FAB badge is a white number on #3D7BD9 with a page-colour ring', async ({
    page,
  }) => {
    await page.goto(WORKED_LINK);
    const style = await page.getByTestId('search-fab-badge').evaluate((el) => {
      const cs = getComputedStyle(el);
      const b = el.getBoundingClientRect();
      return {
        bg: cs.backgroundColor,
        color: cs.color,
        size: cs.fontSize,
        weight: cs.fontWeight,
        shadow: cs.boxShadow,
        w: b.width,
        h: b.height,
      };
    });
    expect(style.bg).toBe('rgb(61, 123, 217)');
    expect(style.color).toBe('rgb(255, 255, 255)');
    expect(style.size).toBe('12px');
    expect(style.weight).toBe('900');
    expect(style.shadow).toContain('0px 0px 0px 2px');
    expect(style.h).toBe(20);
    expect(style.w).toBeGreaterThanOrEqual(20);
    await expect(page.getByTestId('search-fab')).toHaveAccessibleName(
      'Time zones (3 added): search and add',
    );
  });

  test('closing: Done, the × button, and Escape with an empty box', async ({ page }) => {
    await page.goto(WORKED_LINK);
    await openPicker(page);
    await picker(page).getByTestId('zone-picker-done').click();
    await expect(picker(page)).toBeHidden();

    await openPicker(page);
    await picker(page).getByTestId('zone-picker-close').click();
    await expect(picker(page)).toBeHidden();

    await openPicker(page);
    await page.keyboard.press('Escape');
    await expect(picker(page)).toBeHidden();

    // Escape with text in the box only clears the box (README "Closing").
    await openPicker(page);
    await searchInput(page).fill('tok');
    await expect(picker(page).getByTestId('zone-search-listbox')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(picker(page).getByTestId('zone-search-listbox')).toBeHidden();
    await expect(picker(page)).toBeVisible();
    expect(await searchInput(page).inputValue()).toBe('');
  });

  test('adding a zone that is already in only toasts', async ({ page }) => {
    await page.goto(WORKED_LINK);
    await openPicker(page);
    await addZoneFromSearch(page, 'kolkata', /Kolkata/);
    await expect(page.getByTestId('toast')).toContainText('IST is already in');
    await expect(picker(page).getByTestId('zone-picker-list').locator('li')).toHaveCount(3);
  });
});
