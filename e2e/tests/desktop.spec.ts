/**
 * The desktop layout (README "Desktop layout (980 px and wider)", ADR-0022
 * item 1): two columns — map, status line and time bar on the left; the side
 * panel on the right with search, zone chips, the Compare bars, Good times to
 * meet and a sticky Add to calendar. Desktop project only; the phone project
 * is below 980 px by definition.
 */

import { expect, test } from '@playwright/test';

import {
  ONE_ZONE_LINK,
  WORKED_LINK,
  addWorkedZones,
  deskPanel,
  expectNoPageScroll,
  pinClock,
  searchInput,
  skipIntro,
  statusLine,
} from './helpers';

// At 980 px and above only: this surface exists at no other width.
test.beforeEach(async ({}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'desktop project only');
});

test.describe('desktop layout (980 px and wider)', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'the side panel is the desktop column');
    await skipIntro(page);
    await pinClock(page);
  });

  test('the grid: map on the left, a 380–440 px panel on the right', async ({ page }) => {
    await page.goto(WORKED_LINK);

    const grid = await page.evaluate(() => {
      const g = document.querySelector('.tf-dgrid')!;
      const cs = getComputedStyle(g);
      const map = document.querySelector('.tf-dmapwrap')!.getBoundingClientRect();
      const panel = document.querySelector('.dside')!.getBoundingClientRect();
      return {
        cols: cs.gridTemplateColumns.split(' ').map((v) => Math.round(parseFloat(v))),
        gap: cs.columnGap,
        mapRight: map.right,
        panelLeft: panel.left,
        panelWidth: panel.width,
        panelRadius: getComputedStyle(document.querySelector('.dside')!).borderTopLeftRadius,
        panelScroll: getComputedStyle(document.querySelector('.dside')!).overflowY,
        mapBottom: map.bottom,
        innerWidth: window.innerWidth,
      };
    });
    // minmax(0, 1fr) minmax(380px, 440px), 28 px gap.
    expect(grid.cols).toHaveLength(2);
    expect(grid.cols[1]).toBeGreaterThanOrEqual(380);
    expect(grid.cols[1]).toBeLessThanOrEqual(440);
    expect(grid.cols[0]).toBeGreaterThan(grid.cols[1]);
    expect(grid.gap).toBe('28px');
    expect(grid.mapRight).toBeLessThanOrEqual(grid.panelLeft + 1);
    expect(grid.panelRadius).toBe('28px');
    expect(grid.panelScroll).toBe('auto');
    // What desktop does not have: the search FAB, the picker, the Compare button.
    await expect(page.getByTestId('search-fab')).toHaveCount(0);
    await expect(page.getByTestId('zone-picker')).toHaveCount(0);
    await expect(page.getByTestId('compare-zones-btn')).toHaveCount(0);
    await expectNoPageScroll(page);
  });

  test('the panel head: "Time zones", the count badge, Clear all (item 1)', async ({ page }) => {
    await page.goto(WORKED_LINK);
    const head = deskPanel(page).locator('.dside-head').first();
    await expect(head.getByRole('heading', { level: 2, name: /^Time zones/ })).toBeVisible();
    const badge = page.getByTestId('desk-count');
    await expect(badge).toHaveText('3');
    const badgeBox = await badge.boundingBox();
    expect(badgeBox!.height).toBe(24);
    expect(badgeBox!.width).toBeGreaterThanOrEqual(24);
    const style = await badge.evaluate((el) => ({
      bg: getComputedStyle(el).backgroundColor,
      ink: getComputedStyle(el).color,
      font: getComputedStyle(el).fontSize,
    }));
    expect(style.bg).toBe('rgb(61, 123, 217)');
    expect(style.ink).toBe('rgb(255, 255, 255)');
    expect(style.font).toBe('13px');

    // Clear all: trash icon + text, 34 px tall, card2.
    const clear = page.getByTestId('desk-clear-all');
    await expect(clear).toHaveText('Clear all');
    await expect(clear.locator('svg')).toHaveCount(1);
    const clearBox = await clear.boundingBox();
    expect(clearBox!.height).toBe(34);

    // It clears everything, toasts with an Undo that puts the list back.
    await clear.click();
    await expect(page.getByTestId('toast')).toContainText('Cleared 3 zones');
    await expect(page.getByTestId('desk-count')).toHaveCount(0);
    await expect(page.getByTestId('desk-clear-all')).toHaveCount(0);
    await expect(page.getByTestId('desk-chips-empty')).toHaveText(
      'Type a code, a city or a country, or click a slice on the map.',
    );
    await expect(page.getByTestId('desk-best-empty')).toHaveText(
      'Add two or more zones to see when it works for everyone.',
    );
    await page.getByTestId('toast-action').click();
    await expect(page.getByTestId('desk-count')).toHaveText('3');
  });

  test('the search box, its dropdown and the zone chips (items 2–3)', async ({ page }) => {
    await page.goto(WORKED_LINK);
    await expect(searchInput(page)).toHaveAttribute(
      'placeholder',
      'Add another zone, city or country',
    );
    const box = await searchInput(page).boundingBox();
    expect(box!.height).toBe(56);

    // Results drop down over the panel, not a full-screen overlay.
    await searchInput(page).fill('tokyo');
    const listbox = page.getByRole('listbox', { name: 'Time zone matches' });
    await expect(listbox).toBeVisible();
    const drop = await listbox.boundingBox();
    expect(drop!.y).toBeGreaterThan(box!.y + box!.height - 1);

    // A city keeps its own name on the chip.
    await listbox
      .getByRole('option', { name: /^Tokyo\b/ })
      .first()
      .click();
    await expect(listbox).toBeHidden();
    await expect(page.getByTestId('desk-count')).toHaveText('4');
    const chips = page.getByTestId('desk-chips');
    await expect(chips.locator('li')).toHaveCount(4);
    await expect(chips.getByText('Tokyo')).toBeVisible();
    // Focus stays in the box so the next zone can be added straight away.
    await expect(searchInput(page)).toBeFocused();

    // The chips: 40 px tall, code + name + a 26 px × button with the right label.
    const chip = chips.locator('li').first();
    const chipBox = await chip.boundingBox();
    expect(chipBox!.height).toBe(40);
    const remove = chip.getByTestId('desk-chip-remove');
    await expect(remove).toHaveAccessibleName('Remove Eastern');
    const removeBox = await remove.boundingBox();
    expect(removeBox!.width).toBe(26);
    await remove.click();
    await expect(page.getByTestId('desk-count')).toHaveText('3');
    await expect(chips.locator('li')).toHaveCount(3);
  });

  test('the device chip says "your device"; the empty note otherwise (item 3)', async ({
    page,
  }) => {
    await page.goto(WORKED_LINK);
    await expect(page.getByTestId('desk-chips').getByText('Eastern · your device')).toBeVisible();
    await page.goto(ONE_ZONE_LINK);
    // One zone (IST, not the device zone) → no "your device" suffix.
    await expect(page.getByTestId('desk-chips').getByText('your device')).toHaveCount(0);
    await expect(page.getByTestId('desk-best-empty')).toHaveText(
      'Add another zone to see when it works for everyone.',
    );
  });

  test('Compare bars, Good times to meet and the sticky Add to calendar (items 4–6)', async ({
    page,
  }) => {
    await page.goto(WORKED_LINK);

    const compare = page.getByTestId('desk-compare');
    await expect(compare.getByTestId('compare-bars')).toBeVisible();
    const bars = await compare.locator('[data-zone-row]').count();
    expect(bars).toBe(3);
    await expect(compare.locator('[data-everyone-row="true"]')).toHaveCount(1);
    // The meeting outline is on exactly one pill per row: rows + Everyone.
    await expect(compare.locator('.tf-compare-bars__outline')).toHaveCount(4);

    // Good times to meet (round 22 rename of "When it works", ADR-0023):
    // at most three rows, and each lists the other zones.
    const best = page.getByTestId('desk-best');
    await expect(best.getByRole('heading', { name: 'Good times to meet' })).toBeVisible();
    const rows = best.locator('.tf-best-btn');
    expect(await rows.count()).toBeLessThanOrEqual(3);
    await expect(rows.first()).toContainText('PST 7:00–7:30 AM');
    await expect(rows.first()).toContainText('IST 8:30–9:00 PM');
    // Item 34: the viewer's own zone is not repeated in the row.
    expect(await rows.first().textContent()).not.toMatch(/EST 10:00/);
    // The row holding the current start is the pressed one.
    await expect(rows.first()).toHaveAttribute('aria-pressed', 'true');

    // Sticky Add to calendar: stuck to the panel's bottom, 14 px above the button.
    const sticky = await page.evaluate(() => {
      const cal = document.querySelector('.dside-cal')!;
      const cs = getComputedStyle(cal);
      const r = cal.getBoundingClientRect();
      const btn = document.querySelector('.dside-cal .tf-cal-btn')!.getBoundingClientRect();
      const panel = document.querySelector('.dside')! as HTMLElement;
      return {
        position: cs.position,
        bottom: cs.bottom,
        padTop: cs.paddingTop,
        padBottom: cs.paddingBottom,
        marginTop: cs.marginTop,
        btnBottom: btn.bottom,
        btnHeight: btn.height,
        btnWidth: btn.width,
        panelScrolls: panel.scrollHeight > panel.clientHeight,
        visible: btn.bottom <= panel.getBoundingClientRect().bottom + 1,
        // The panel is a flex column, so the bar's own padding is what stands it
        // off the bottom edge.
        bottomGap: Math.round(panel.getBoundingClientRect().bottom - r.bottom),
      };
    });
    expect(sticky.position).toBe('sticky');
    expect(sticky.bottom).toBe('0px');
    expect(sticky.padTop).toBe('14px');
    expect(sticky.padBottom).toBe('20px');
    // The bar is pinned to the bottom of the panel by the flex column.
    expect(sticky.bottomGap).toBeLessThanOrEqual(1);
    expect(sticky.visible).toBe(true);

    // The menu opens above the sticky bar with its arrow on the button.
    await page.getByTestId('add-to-calendar-btn').click();
    const menu = page.getByTestId('add-to-calendar-menu');
    await expect(menu).toBeVisible();
    const tail = (await page.getByTestId('add-to-calendar-tail').boundingBox())!;
    const btn = (await page.getByTestId('add-to-calendar-btn').boundingBox())!;
    expect(tail.x + tail.width / 2).toBeCloseTo(btn.x + btn.width / 2, 0);
    expect(tail.y + tail.height).toBeLessThanOrEqual(btn.y + 6);
    // The button fills the panel's content width and is 56 px tall.
    expect(sticky.btnHeight).toBeCloseTo(56, 0);
    expect(sticky.btnWidth).toBeCloseTo(400, 0);
    // The menu is the dark card the design gives it (the dark theme).
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.waitForTimeout(200);
    const menuStyle = await menu.evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(menuStyle).toBe('rgb(29, 43, 90)'); // --tf-pop (dark)
  });

  test('with fewer than two zones the panel offers "Add time zone" (item 26)', async ({ page }) => {
    await page.goto(ONE_ZONE_LINK);
    const add = page.getByTestId('desk-add-zone');
    await expect(add).toHaveText('Add time zone');
    await expect(page.getByTestId('add-to-calendar-btn')).toHaveCount(0);
    // One zone is not a meeting: there is nothing to compare.
    await expect(page.getByTestId('desk-best-empty')).toHaveText(
      'Add another zone to see when it works for everyone.',
    );
    // The search box the button stands for is right below it, and it is the
    // combobox the design describes.
    const box = await add.boundingBox();
    const search = (await page.getByTestId('zone-search-input').boundingBox())!;
    expect(search.y).toBeLessThan((box?.y ?? 0) + 400);
    await expect(page.getByTestId('zone-search-input')).toHaveAttribute('autocomplete', 'off');
  });

  test('typing a city and pressing Enter adds it and keeps the focus in the box', async ({
    page,
  }) => {
    await page.goto(WORKED_LINK);
    await searchInput(page).fill('tokyo');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('desk-count')).toHaveText('4');
    await expect(searchInput(page)).toBeFocused();
    expect(await searchInput(page).inputValue()).toBe('');
  });

  test('a mouse drag on the time bar updates the Compare bars', async ({ page }) => {
    await page.goto(WORKED_LINK);
    const before = await page
      .getByTestId('desk-compare')
      .locator('.tf-compare-bars__time')
      .first()
      .textContent();
    expect(before).toBe('10:00 AM');
    const point = await page.evaluate(() => {
      const b = document.querySelector('.tf-beads__svg')!.getBoundingClientRect();
      return { x: b.x + b.width * 0.5, y: b.y + b.height * 0.55 };
    });
    await page.mouse.move(point.x, point.y);
    await page.mouse.down();
    await page.mouse.move(point.x + 60, point.y, { steps: 8 });
    await page.mouse.up();
    const after = await page
      .getByTestId('desk-compare')
      .locator('.tf-compare-bars__time')
      .first()
      .textContent();
    expect(after).not.toBe('10:00 AM');
    await expect(statusLine(page)).toBeVisible();
  });

  test('at 980 px the desktop layout is used and at 979 px the phone layout', async ({ page }) => {
    await page.setViewportSize({ width: 980, height: 900 });
    await page.goto(WORKED_LINK);
    await expect(deskPanel(page)).toBeVisible();
    await expectNoPageScroll(page);

    await page.setViewportSize({ width: 979, height: 900 });
    await page.waitForTimeout(250);
    await expect(deskPanel(page)).toHaveCount(0);
    await expect(page.getByTestId('search-fab')).toBeVisible();
    await expectNoPageScroll(page);
  });

  test('clearing all zones from the panel leaves the empty notes', async ({ page }) => {
    await page.goto(WORKED_LINK);
    await addWorkedZones(page, true);
    await page.getByTestId('desk-clear-all').click();
    await expect(page.getByTestId('desk-chips-empty')).toBeVisible();
    await expect(page.getByTestId('desk-compare')).toHaveCount(0);
  });
});
