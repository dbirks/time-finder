import { expect, test } from '@playwright/test';

import { setupWorkedExample, zoneChips } from './helpers';

test.describe('phone app layout (ADR-0009)', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'Phone-only ADR-0009 tests');
    await setupWorkedExample(page);
  });

  test('item 1: fixed header and bottom bar stay put, padding matches heights, no sideways scroll', async ({
    page,
  }) => {
    const metrics = await page.evaluate(() => {
      const wrap = document.querySelector('.tf-wrap')!;
      const header = document.querySelector('[data-testid="app-header"]')!;
      const bottom = document.querySelector('[data-testid="output-actions"]')!;
      const wrapCs = getComputedStyle(wrap);
      const headerCs = getComputedStyle(header);
      const bottomCs = getComputedStyle(bottom);
      const bodyCs = getComputedStyle(document.body);
      const firstSection = document.querySelector('.tf-zones-bar')!;
      return {
        headerPos: headerCs.position,
        bottomPos: bottomCs.position,
        overscroll: bodyCs.overscrollBehavior,
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
        padTop: parseFloat(wrapCs.paddingTop),
        padBottom: parseFloat(wrapCs.paddingBottom),
        headerHeight: header.getBoundingClientRect().height,
        bottomHeight: bottom.getBoundingClientRect().height,
        headerBottom: header.getBoundingClientRect().bottom,
        firstTop: firstSection.getBoundingClientRect().top,
      };
    });

    expect(metrics.headerPos).toBe('fixed');
    expect(metrics.bottomPos).toBe('fixed');
    expect(metrics.overscroll).toBe('none');
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth);
    expect(Math.abs(metrics.padTop - metrics.headerHeight)).toBeLessThanOrEqual(1);
    expect(Math.abs(metrics.padBottom - metrics.bottomHeight)).toBeLessThanOrEqual(1);
    expect(metrics.firstTop).toBeGreaterThanOrEqual(metrics.headerBottom - 0.5);

    // Scroll to the bottom and verify fixed chrome and no content hidden behind bottom bar
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const afterScroll = await page.evaluate(() => {
      const header = document.querySelector('[data-testid="app-header"]')!;
      const bottom = document.querySelector('[data-testid="output-actions"]')!;
      const mapCard = document.querySelector('.tf-map-card')!;
      return {
        scrollY: window.scrollY,
        headerTop: header.getBoundingClientRect().top,
        bottomBottom: bottom.getBoundingClientRect().bottom,
        innerHeight: window.innerHeight,
        mapBottom: mapCard.getBoundingClientRect().bottom,
        bottomTop: bottom.getBoundingClientRect().top,
      };
    });

    expect(afterScroll.scrollY).toBeGreaterThan(0);
    expect(Math.abs(afterScroll.headerTop)).toBeLessThanOrEqual(1);
    expect(Math.abs(afterScroll.bottomBottom - afterScroll.innerHeight)).toBeLessThanOrEqual(1);
    expect(afterScroll.mapBottom).toBeLessThanOrEqual(afterScroll.bottomTop + 0.5);
  });

  test('item 2: Date, Length and Check a time sit in one compact row with accessible names', async ({
    page,
  }) => {
    const dateInput = page.getByLabel('Date', { exact: true });
    const lengthSelect = page.getByLabel('Length', { exact: true });
    const timeInput = page.getByLabel('Check a time', { exact: true });

    await expect(dateInput).toBeVisible();
    await expect(lengthSelect).toBeVisible();
    await expect(timeInput).toBeVisible();
    await expect(timeInput).toHaveAttribute('type', 'time');

    const [dBox, lBox, tBox] = await Promise.all([
      dateInput.boundingBox(),
      lengthSelect.boundingBox(),
      timeInput.boundingBox(),
    ]);
    expect(dBox).not.toBeNull();
    expect(lBox).not.toBeNull();
    expect(tBox).not.toBeNull();

    // Same horizontal row & minimum 44px touch target
    const tops = [dBox!.y, lBox!.y, tBox!.y];
    expect(Math.max(...tops) - Math.min(...tops)).toBeLessThan(6);
    expect(dBox!.x + dBox!.width).toBeLessThanOrEqual(lBox!.x + 1);
    expect(lBox!.x + lBox!.width).toBeLessThanOrEqual(tBox!.x + 1);
    expect(dBox!.height).toBeGreaterThanOrEqual(44);
    expect(lBox!.height).toBeGreaterThanOrEqual(44);
    expect(tBox!.height).toBeGreaterThanOrEqual(44);
  });

  test('item 4 & 6: no swap buttons, map opens full-screen sheet with focus/Esc/back and tap-to-add', async ({
    page,
  }) => {
    await expect(page.getByRole('button', { name: /Bigger map/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Bigger timeline/ })).toHaveCount(0);

    const trigger = page.getByTestId('phone-map-trigger');
    await trigger.click();

    const sheet = page.getByRole('dialog', { name: 'Time zone map' });
    await expect(sheet).toBeVisible();
    await expect(sheet).toHaveAttribute('aria-modal', 'true');

    // Focus moves into the sheet (Close button)
    const closeBtn = sheet.getByRole('button', { name: 'Close map' });
    await expect(closeBtn).toBeFocused();

    // Escape closes the sheet and returns focus to trigger
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    await expect(trigger).toBeFocused();

    // Back gesture (popstate) closes the sheet and returns focus to trigger
    await trigger.click();
    await expect(sheet).toBeVisible();
    await page.goBack();
    await expect(sheet).toBeHidden();
    await expect(trigger).toBeFocused();

    // Inside the sheet, slice taps say "Tap to add" on first tap and add on second tap
    await trigger.click();
    await expect(sheet).toBeVisible();
    const gmtSlice = sheet.getByRole('button', { name: /^Add GMT ·/ });
    const gmtBox = await gmtSlice.boundingBox();
    expect(gmtBox).not.toBeNull();
    const tapX = gmtBox!.x + gmtBox!.width / 2;
    const tapY = gmtBox!.y + gmtBox!.height / 2;

    await page.touchscreen.tap(tapX, tapY);
    await expect(sheet.getByText(/Tap to add GMT/)).toBeVisible();

    await page.touchscreen.tap(tapX, tapY);
    await expect(zoneChips(sheet).getByText('GMT', { exact: true })).toBeVisible();
  });

  test('item 5: dragging the day-bar handle does not scroll the page; chips contain overscroll', async ({
    page,
  }) => {
    const gestureCss = await page.evaluate(() => {
      const svg = document.querySelector('.tf-bars__svg')!;
      const chips = document.querySelector('.tf-chips')!;
      const btn = document.querySelector('[data-testid="copy-summary-btn"]')!;
      return {
        barsTouch: getComputedStyle(svg).touchAction,
        chipsOverscrollX: getComputedStyle(chips).overscrollBehaviorX,
        btnTouch: getComputedStyle(btn).touchAction,
      };
    });
    expect(gestureCss.barsTouch).toBe('none');
    expect(gestureCss.chipsOverscrollX).toBe('contain');
    expect(gestureCss.btnTouch).toBe('manipulation');

    // Scroll slightly so scrollY > 0 and both page scrolling & handle are active
    await page.evaluate(() => window.scrollTo(0, 60));
    const scrollBefore = await page.evaluate(() => window.scrollY);
    expect(scrollBefore).toBeGreaterThan(0);

    const slider = page.getByRole('slider', { name: 'Meeting start' });
    const beforeVal = await slider.getAttribute('aria-valuenow');
    const grip = page.locator('.tf-bars__grip');
    const gripBox = await grip.boundingBox();
    expect(gripBox).not.toBeNull();

    const startX = gripBox!.x + gripBox!.width / 2;
    const startY = gripBox!.y + gripBox!.height / 2;

    // Real browser touch drag (horizontal + vertical delta) on the handle via CDP
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: startX, y: startY, id: 1 }],
    });
    for (let step = 1; step <= 6; step++) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: startX + step * 12, y: startY + step * 10, id: 1 }],
      });
    }
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
    await cdp.detach();

    const scrollAfter = await page.evaluate(() => window.scrollY);
    const afterVal = await slider.getAttribute('aria-valuenow');
    expect(scrollAfter).toBe(scrollBefore);
    expect(afterVal).not.toBe(beforeVal);
  });
});
