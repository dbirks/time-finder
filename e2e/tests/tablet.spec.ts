/**
 * The tablet column (README "Tablet (700–979 px)"): the phone layout exactly,
 * centred at 430 px on the page background with no frame, and the overlays
 * (picker, Compare, intro) inside the same 430 px column. The width is set in
 * each test, so it runs on both projects.
 */

import { expect, test } from '@playwright/test';

import {
  WORKED_LINK,
  comparePage,
  expectNoPageScroll,
  picker,
  pinClock,
  skipIntro,
} from './helpers';

// Below 980 px only: this surface exists at no other width.
test.beforeEach(async ({}, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'phone project only');
});

const TABLET = { width: 820, height: 900 };

test.describe('tablet 700–979 px: the phone layout in a 430 px column', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize(TABLET);
    await skipIntro(page);
    await pinClock(page);
  });

  test('the screen is a centred 430 px column on the page colour', async ({ page }) => {
    await page.goto(WORKED_LINK);

    const box = await page.evaluate(() => {
      const one = document.querySelector('.tf-onescreen')!;
      const header = document.querySelector('.tf-header')!;
      const b = one.getBoundingClientRect();
      const hb = header.getBoundingClientRect();
      const cs = getComputedStyle(one);
      return {
        oneWidth: b.width,
        headerWidth: hb.width,
        leftGap: b.x,
        rightGap: window.innerWidth - (b.x + b.width),
        border: cs.borderTopWidth + ' ' + cs.borderLeftWidth,
        shadow: cs.boxShadow,
        radius: cs.borderRadius,
        page: getComputedStyle(document.querySelector('.tf-wrap')!).backgroundColor,
      };
    });
    // README "Breakpoints": a centred column max 430 px (402 px of content).
    expect(box.oneWidth).toBeLessThanOrEqual(430);
    expect(box.oneWidth).toBeGreaterThanOrEqual(400);
    expect(box.headerWidth).toBeLessThanOrEqual(430);
    expect(Math.abs(box.leftGap - box.rightGap)).toBeLessThanOrEqual(1);
    // No dark frame around it: no border, no radius, no shadow.
    expect(box.border).toBe('0px 0px');
    expect(box.shadow).toBe('none');
    expect(box.radius).toBe('0px');
    await expectNoPageScroll(page);
  });

  test('the picker uses the same 430 px column', async ({ page }) => {
    await page.goto(WORKED_LINK);
    await page.getByTestId('search-fab').click();
    await expect(picker(page)).toBeVisible();
    // The column grows out of the FAB over 0.24 s; measure it settled.
    await page.waitForTimeout(400);
    const width = await picker(page)
      .locator('.tf-picker-in')
      .evaluate((el) => el.getBoundingClientRect().width);
    expect(width).toBeLessThanOrEqual(431);
    expect(width).toBeGreaterThanOrEqual(400);
  });

  test('Compare opens over the same column and keeps its rows', async ({ page }) => {
    await page.setViewportSize({ width: 760, height: 700 });
    await page.goto(WORKED_LINK);
    await page.getByTestId('compare-zones-btn').click();
    await expect(comparePage(page)).toBeVisible();
    const box = await comparePage(page).locator('.tf-fd-in').boundingBox();
    expect(box!.width).toBeLessThanOrEqual(431);
    // Children never shrink (item 25): the rows keep one height.
    const heights = await comparePage(page)
      .locator('[data-zone-row]')
      .evaluateAll((rows) => rows.map((r) => Math.round(r.getBoundingClientRect().height)));
    expect(heights.length).toBeGreaterThanOrEqual(3);
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(1);
  });
});
