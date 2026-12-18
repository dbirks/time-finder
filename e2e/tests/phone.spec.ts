/**
 * The phone layout (README "Phone layout (below 980 px)"): 56 px header, the
 * map area with the date chip top left and the search FAB top right, the status
 * line, and a dock holding the time bar plus two buttons. The button rules for
 * fewer than two zones (item 26) are the interesting part: Compare is disabled
 * and the primary button offers "Add time zone" instead of the export.
 * Phone project only; the same rules at tablet width are in tablet.spec.
 */

import { expect, test } from '@playwright/test';

import {
  ONE_ZONE_LINK,
  WORKED_LINK,
  dateChip,
  expectNoPageScroll,
  openWorkedExample,
  picker,
  pinClock,
  skipIntro,
  statusLine,
  timeBarBubble,
} from './helpers';

// Below 980 px only: this surface exists at no other width.
test.beforeEach(async ({}, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'phone project only');
});

const isPhone = (testInfo: { project: { name: string } }): boolean =>
  testInfo.project.name === 'phone';

test.describe('phone layout', () => {
  test('the header is 56 px with two 44 × 44 buttons and a 32 px logo', async ({ page }) => {
    await skipIntro(page);
    await pinClock(page);
    await page.goto(WORKED_LINK);

    const chrome = await page.evaluate(() => {
      const rect = (sel: string) => document.querySelector(sel)!.getBoundingClientRect();
      const header = document.querySelector('.tf-header')!;
      const hb = header.getBoundingClientRect();
      const brand = document.querySelector('.tf-brand')!;
      const cs = getComputedStyle(brand);
      return {
        // The buttons end where the header's 14 px side padding ends.
        header: {
          height: hb.height,
          right: hb.right - parseFloat(getComputedStyle(header).paddingRight),
        },
        settings: rect('[data-testid="settings-button"]'),
        share: rect('[data-testid="share-button"]'),
        logo: rect('.tf-brand svg'),
        font: cs.fontSize,
        weight: cs.fontWeight,
        title: (brand.textContent ?? '').trim(),
      };
    });
    expect(chrome.header.height).toBe(56);
    // Round 22 (ADR-0023): the name is "timezone pie", lower case, and the
    // served-slice logo is 32 px (README "Desktop layout", phone header).
    expect(chrome.title).toBe('timezone pie');
    expect(chrome.font).toBe('18px');
    expect(chrome.weight).toBe('900');
    expect(chrome.logo.width).toBe(32);
    expect(chrome.logo.height).toBe(32);
    for (const button of [chrome.settings, chrome.share]) {
      expect(button.width).toBe(44);
      expect(button.height).toBe(44);
    }
    // Both live at the right end of the row, 6 px apart, inside the 14 px
    // side padding the phone layout carries.
    expect(chrome.share.x + chrome.share.width + 6).toBeCloseTo(chrome.settings.x, 0);
    expect(chrome.settings.x + chrome.settings.width).toBeCloseTo(chrome.header.right, 0);
  });

  test('the date chip is at the top left and the search FAB at the top right', async ({ page }) => {
    await skipIntro(page);
    await pinClock(page);
    await page.goto(WORKED_LINK);

    const chip = (await dateChip(page).boundingBox())!;
    const area = (await page.locator('.tf-os-pick').boundingBox())!;
    const fab = (await page.getByTestId('search-fab').boundingBox())!;

    // README "Date chip": absolute top 16 px, left 0 of the map area.
    expect(chip.x).toBeCloseTo(area.x, 0);
    expect(chip.y - area.y).toBe(16);
    expect(chip.height).toBe(40);
    // README "Search button (FAB)": 56 px circle, top 8 px, right 0.
    expect(fab.width).toBe(56);
    expect(fab.height).toBe(56);
    expect(fab.y - area.y).toBe(8);
    expect(fab.x + fab.width).toBeCloseTo(area.x + area.width, 0);
    // The chip mirrors the FAB: they never overlap.
    expect(chip.x + chip.width).toBeLessThan(fab.x);

    const style = await page.evaluate(() => {
      const fab = document.querySelector('.tf-fab')!;
      const badge = document.querySelector('.tf-fab-badge')!;
      return {
        shadow: getComputedStyle(fab).boxShadow,
        badgeBg: getComputedStyle(badge).backgroundColor,
        badgeInk: getComputedStyle(badge).color,
        badgeText: badge.textContent,
      };
    });
    // ADR-0026: in light mode only a soft navy shadow, no 6 px halo (dark keeps item 17's halo);
    // item 18: white on #3D7BD9.
    const light = await page.evaluate(() => matchMedia('(prefers-color-scheme: light)').matches);
    if (light) {
      expect(style.shadow).not.toContain('0px 0px 0px 6px');
      expect(style.shadow).toContain('rgba(29, 53, 87, 0.18)');
    } else {
      expect(style.shadow).toContain('0px 0px 0px 6px');
    }
    expect(style.badgeBg).toBe('rgb(61, 123, 217)');
    expect(style.badgeInk).toBe('rgb(255, 255, 255)');
    expect(style.badgeText).toBe('3');
  });

  test('the dock is the time bar and two buttons; no answer line (item 3)', async ({ page }) => {
    await openWorkedExample(page);
    const dock = await page.evaluate(() => {
      const row = document.querySelector('.tf-dock2-btns')!;
      const buttons = [...row.children].map((child) => {
        const b = child.getBoundingClientRect();
        return { testId: child.getAttribute('data-testid') ?? '', h: b.height };
      });
      return { buttons, rowWidth: row.getBoundingClientRect().width, rowScroll: row.scrollWidth };
    });
    expect(dock.buttons.map((b) => b.testId)).toEqual(['compare-zones-btn', 'add-to-calendar']);
    for (const button of dock.buttons) {
      expect(button.h).toBe(52);
    }
    // Item 26: the pair fills the row with no overflow, at 390 px and at 360 px.
    expect(dock.rowScroll).toBe(dock.rowWidth);
    expect(dock.rowWidth).toBeGreaterThan(0);
    await expect(page.getByTestId('answer-line')).toHaveCount(0);
  });

  test('with fewer than two zones: Compare off, "Add time zone" instead (item 26)', async ({
    page,
  }) => {
    await skipIntro(page);
    await pinClock(page);
    await page.goto(ONE_ZONE_LINK);

    const compare = page.getByTestId('compare-zones-btn');
    await expect(compare).toBeVisible();
    await expect(compare).toBeDisabled();
    await expect(compare).toHaveAttribute('title', 'Add two or more zones to compare');
    expect(await compare.evaluate((el) => getComputedStyle(el).opacity)).toBe('0.42');

    // The primary button is the search button, and it opens the picker.
    const add = page.getByTestId('add-zones-btn');
    await expect(add).toHaveText('Add time zone');
    await expect(add.locator('svg')).toHaveCount(1);
    await expect(page.getByTestId('add-to-calendar-btn')).toHaveCount(0);
    await add.click();
    await expect(picker(page)).toBeVisible();

    // Share needs at least one zone; with one zone it is there.
    await expect(page.getByTestId('share-button')).toHaveCount(1);
    expect(await timeBarBubble(page).textContent()).toBe('10:00 am EST');
  });

  test('with no zones: the hint says "or search", Share is hidden, the bar is unrated', async ({
    page,
  }) => {
    await skipIntro(page);
    await pinClock(page);
    await page.goto(ONE_ZONE_LINK);
    await page.getByTestId('search-fab').click();
    await picker(page).getByTestId('zone-picker-clear-all').click();
    await picker(page).getByTestId('zone-picker-done').click();

    await expect(statusLine(page)).toHaveText('Tap the map or search to add time zones.');
    await expect(page.getByTestId('share-button')).toHaveCount(0);
    await expect(page.getByTestId('add-zones-btn')).toBeVisible();
    await expect(page.getByTestId('compare-zones-btn')).toBeDisabled();
    // README "States": the unrated bubble is the time alone, 146 units wide.
    await expect(timeBarBubble(page)).toHaveText('10:00 am EST');
    await expect(page.locator('.tf-beads__bubble')).toHaveAttribute('width', '146');
    // No highlights left on the map.
    await expect(page.locator('.tf-map-added-wedge')).toHaveCount(0);
    await expectNoPageScroll(page);
  });

  test('at 360 × 640 and 390 × 844 nothing scrolls and the disc stays large', async ({
    page,
  }, testInfo) => {
    test.skip(!isPhone(testInfo), 'phone sizing');
    await skipIntro(page);
    await pinClock(page);
    for (const viewport of [
      { width: 360, height: 640 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(viewport);
      await page.goto(WORKED_LINK);
      await expectNoPageScroll(page);
      const boxes = await page.evaluate(() => {
        const rect = (sel: string) => document.querySelector(sel)!.getBoundingClientRect();
        return {
          map: rect('.tf-polar-map > svg'),
          dock: rect('.tf-dock2'),
          row: rect('.tf-dock2-btns'),
          inner: window.innerWidth,
        };
      });
      expect(boxes.map.bottom, JSON.stringify(viewport)).toBeLessThanOrEqual(boxes.dock.top + 1);
      // The disc keeps its share of the space between the header and the dock.
      const leftover = boxes.dock.top - 56;
      expect(boxes.map.height, JSON.stringify(viewport)).toBeGreaterThanOrEqual(leftover * 0.55);
      expect(boxes.row.width).toBeLessThanOrEqual(boxes.inner);
    }
  });
});
