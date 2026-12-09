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
      const bestTimes = document.querySelector('[data-testid="best-times"]')!;
      return {
        scrollY: window.scrollY,
        headerTop: header.getBoundingClientRect().top,
        bottomBottom: bottom.getBoundingClientRect().bottom,
        innerHeight: window.innerHeight,
        lastBottom: bestTimes.getBoundingClientRect().bottom,
        bottomTop: bottom.getBoundingClientRect().top,
      };
    });

    expect(afterScroll.scrollY).toBeGreaterThan(0);
    expect(Math.abs(afterScroll.headerTop)).toBeLessThanOrEqual(1);
    expect(Math.abs(afterScroll.bottomBottom - afterScroll.innerHeight)).toBeLessThanOrEqual(1);
    expect(afterScroll.lastBottom).toBeLessThanOrEqual(afterScroll.bottomTop + 0.5);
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

    // Inside the sheet, one tap on an unadded slice adds the zone (no tap card)
    await trigger.click();
    await expect(sheet).toBeVisible();
    const gmtSlice = sheet.getByRole('button', { name: /^Add GMT ·/ });
    const gmtBox = await gmtSlice.boundingBox();
    expect(gmtBox).not.toBeNull();
    const tapX = gmtBox!.x + gmtBox!.width / 2;
    const tapY = gmtBox!.y + gmtBox!.height / 2;

    await page.touchscreen.tap(tapX, tapY);
    await expect(zoneChips(sheet).getByText('GMT', { exact: true })).toBeVisible();
    await expect(sheet.getByTestId('map-tap-status')).toContainText('Added GMT');
    await expect(sheet.locator('.tf-tapcard')).toHaveCount(0);

    // A second tap on the added slice removes it.
    const gmtAdded = sheet.getByRole('button', { name: /^GMT ·.*, added$/ });
    const addedBox = await gmtAdded.boundingBox();
    expect(addedBox).not.toBeNull();
    await page.touchscreen.tap(
      addedBox!.x + addedBox!.width / 2,
      addedBox!.y + addedBox!.height / 2,
    );
    await expect(zoneChips(sheet).getByText('GMT', { exact: true })).toHaveCount(0);
    await expect(sheet.getByTestId('map-tap-status')).toContainText('Removed GMT');
  });

  test('item 4: sheet simple disc fills width (>= 370 px at 390 wide) and supports 2x zoom/pan', async ({
    page,
  }) => {
    const trigger = page.getByTestId('phone-map-trigger');
    await trigger.click();

    const sheet = page.getByRole('dialog', { name: 'Time zone map' });
    await expect(sheet).toBeVisible();

    const svg = sheet.locator('.tf-polar-map svg');
    await expect(svg).toHaveAttribute('viewBox', '40 40 720 720');
    const svgBox = await svg.boundingBox();
    expect(svgBox).not.toBeNull();
    expect(svgBox!.width).toBeGreaterThanOrEqual(370);

    const layout = await page.evaluate(() => {
      const s = document.querySelector('[data-testid="map-sheet"]')!;
      const body = s.querySelector('.tf-map-sheet-body')!;
      const mapSvg = s.querySelector('.tf-polar-map svg')!;
      const status = s.querySelector('.tf-map-status')!;
      const ocean = mapSvg.querySelector('.tf-map-ocean')!;
      const hourLabels = [...mapSvg.querySelectorAll('.tf-map-hour-label')];
      const oceanRect = ocean.getBoundingClientRect();
      const bodyRect = body.getBoundingClientRect();
      const mapRect = mapSvg.getBoundingClientRect();
      return {
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
        hourLabelCount: hourLabels.length,
        oceanWidth: oceanRect.width,
        leftGutter: oceanRect.left,
        rightGutter: window.innerWidth - oceanRect.right,
        bodyCenterY: bodyRect.top + bodyRect.height / 2,
        mapCenterY: mapRect.top + mapRect.height / 2,
        statusBottom: status.getBoundingClientRect().bottom,
        bodyBottom: bodyRect.bottom,
      };
    });

    expect(layout.scrollWidth).toBeLessThanOrEqual(layout.clientWidth);
    expect(layout.hourLabelCount).toBe(0);
    expect(layout.oceanWidth).toBeGreaterThanOrEqual(340);
    expect(layout.leftGutter).toBeGreaterThanOrEqual(6);
    expect(layout.rightGutter).toBeGreaterThanOrEqual(6);
    expect(Math.abs(layout.leftGutter - layout.rightGutter)).toBeLessThanOrEqual(4);
    // The status line sits under the map, so the map centres slightly above the
    // body centre but stays fully inside the body.
    expect(layout.mapCenterY).toBeLessThanOrEqual(layout.bodyCenterY);
    expect(layout.bodyCenterY - layout.mapCenterY).toBeLessThanOrEqual(24);
    expect(layout.statusBottom).toBeLessThanOrEqual(layout.bodyBottom);

    // 2x zoom toggle enlarges the map inside a scrollable container and resets on 1x
    const zoomBtn = sheet.getByRole('button', { name: /2×/ });
    await expect(zoomBtn).toHaveAttribute('aria-pressed', 'false');
    await zoomBtn.click();
    await expect(zoomBtn).toHaveAttribute('aria-pressed', 'true');

    const zoomedBox = await svg.boundingBox();
    expect(zoomedBox).not.toBeNull();
    expect(zoomedBox!.width).toBeGreaterThanOrEqual(svgBox!.width * 1.9);

    const scrollMetrics = await page.evaluate(() => {
      const body = document.querySelector('[data-testid="map-sheet"] .tf-map-sheet-body')!;
      const initialLeft = body.scrollLeft;
      const initialTop = body.scrollTop;
      body.scrollTo(0, 0);
      const scrolledLeft = body.scrollLeft;
      return {
        scrollWidth: body.scrollWidth,
        clientWidth: body.clientWidth,
        scrollHeight: body.scrollHeight,
        clientHeight: body.clientHeight,
        initialLeft,
        initialTop,
        scrolledLeft,
        touchAction: getComputedStyle(body).touchAction,
      };
    });
    expect(scrollMetrics.scrollWidth).toBeGreaterThan(scrollMetrics.clientWidth);
    expect(scrollMetrics.scrollHeight).toBeGreaterThan(scrollMetrics.clientHeight);
    expect(scrollMetrics.initialLeft).toBeGreaterThan(0);
    expect(scrollMetrics.initialTop).toBeGreaterThan(0);
    expect(scrollMetrics.scrolledLeft).toBe(0);
    expect(scrollMetrics.touchAction).toMatch(/^(manipulation|.*pan-x.*pan-y.*)$/);

    await zoomBtn.click();
    await expect(zoomBtn).toHaveAttribute('aria-pressed', 'false');
    const resetBox = await svg.boundingBox();
    expect(resetBox).not.toBeNull();
    expect(Math.abs(resetBox!.width - svgBox!.width)).toBeLessThanOrEqual(2);
  });

  test('item 4: every sheet badge, pill and hour label stays >= 6 px inside viewport at 360/390/430', async ({
    page,
  }) => {
    const trigger = page.getByTestId('phone-map-trigger');
    const sheet = page.getByRole('dialog', { name: 'Time zone map' });

    for (const width of [360, 390, 430]) {
      await page.setViewportSize({ width, height: 844 });
      await trigger.click();
      await expect(sheet).toBeVisible();

      const items = sheet.locator('.tf-polar-map svg rect, .tf-polar-map svg text');
      const count = await items.count();
      expect(count).toBeGreaterThan(20);

      const boxes = await Promise.all(
        Array.from({ length: count }, (_, i) => items.nth(i).boundingBox()),
      );
      for (const box of boxes) {
        expect(box).not.toBeNull();
        expect(box!.x).toBeGreaterThanOrEqual(6);
        expect(box!.x + box!.width).toBeLessThanOrEqual(width - 6);
        expect(box!.y).toBeGreaterThanOrEqual(6);
        expect(box!.y + box!.height).toBeLessThanOrEqual(844 - 6);
      }

      await sheet.getByRole('button', { name: 'Close map' }).click();
      await expect(sheet).toBeHidden();
    }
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

  test('ADR-0012 item 2: phone results order and map banner fit on 390x844', async ({ page }) => {
    const order = await page.evaluate(() => {
      const chips = document.querySelector('[data-testid="zone-chips"]')!;
      const controls = document.querySelector('[data-testid="controls-row"]')!;
      const banner = document.querySelector('.tf-map-banner')!;
      const openBtn = document.querySelector('[data-testid="phone-map-trigger"]')!;
      const headline = document.querySelector('[data-testid="headline"]')!;
      const bars = document.querySelector('.tf-bars')!;
      const best = document.querySelector('[data-testid="best-times"]')!;
      const header = document.querySelector('[data-testid="app-header"]')!;
      const bottom = document.querySelector('[data-testid="output-actions"]')!;
      return {
        chipsBottom: chips.getBoundingClientRect().bottom,
        controlsTop: controls.getBoundingClientRect().top,
        controlsBottom: controls.getBoundingClientRect().bottom,
        bannerTop: banner.getBoundingClientRect().top,
        bannerBottom: banner.getBoundingClientRect().bottom,
        openBtnW: openBtn.getBoundingClientRect().width,
        openBtnH: openBtn.getBoundingClientRect().height,
        headlineTop: headline.getBoundingClientRect().top,
        headlineBottom: headline.getBoundingClientRect().bottom,
        barsTop: bars.getBoundingClientRect().top,
        barsBottom: bars.getBoundingClientRect().bottom,
        bestTop: best.getBoundingClientRect().top,
        headerBottom: header.getBoundingClientRect().bottom,
        bottomTop: bottom.getBoundingClientRect().top,
        bannerVb: banner.querySelector('.tf-polar-map > svg')?.getAttribute('viewBox') ?? '',
      };
    });

    expect(order.controlsTop).toBeGreaterThanOrEqual(order.chipsBottom - 1);
    expect(order.bannerTop).toBeGreaterThanOrEqual(order.controlsBottom - 1);
    expect(order.headlineTop).toBeGreaterThanOrEqual(order.bannerBottom - 1);
    expect(order.barsTop).toBeGreaterThanOrEqual(order.headlineBottom - 1);
    expect(order.bestTop).toBeGreaterThanOrEqual(order.barsBottom - 1);
    expect(order.openBtnW).toBe(40);
    expect(order.openBtnH).toBe(40);
    expect(order.bannerTop).toBeGreaterThanOrEqual(order.headerBottom);
    expect(order.barsBottom).toBeLessThanOrEqual(order.bottomTop + 1);
    expect(order.bannerVb).toMatch(/^40 40 720 /);
  });
});

test.describe('phone landing: one tap toggles (ADR-0013)', () => {
  test('uses simple disc centred in remaining space, and one tap adds, another removes', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'Phone-only ADR-0013 landing test');
    await page.goto('/');
    await expect(page.locator('.tf-hero-sub')).toHaveCount(0);
    await expect(page.locator('.tf-hero-helper')).toHaveCount(0);
    await expect(
      page.getByRole('heading', { level: 1, name: /Add everyone.s time zones/ }),
    ).toHaveClass(/tf-sr/);

    const mapSvg = page.locator('.tf-hero-map svg');
    await expect(mapSvg).toHaveAttribute('viewBox', '40 40 720 720');
    await expect(page.locator('.tf-map-hour-label')).toHaveCount(0);

    // Disc section fills remaining viewport; the map centres above the section
    // centre because the status line under it reserves height.
    const landingMetrics = await page.evaluate(() => {
      const section = document.querySelector('.tf-hero-map')!;
      const svg = section.querySelector('svg')!;
      const sr = section.getBoundingClientRect();
      const mr = svg.getBoundingClientRect();
      return {
        sectionBottom: sr.bottom,
        viewportHeight: window.innerHeight,
        sectionCenterY: sr.top + sr.height / 2,
        mapCenterY: mr.top + mr.height / 2,
      };
    });
    expect(landingMetrics.sectionBottom).toBeGreaterThanOrEqual(landingMetrics.viewportHeight - 40);
    expect(landingMetrics.mapCenterY).toBeLessThanOrEqual(landingMetrics.sectionCenterY);
    expect(landingMetrics.sectionCenterY - landingMetrics.mapCenterY).toBeLessThanOrEqual(24);

    // Status line: empty until the first tap, one reserved line under the map.
    const status = page.getByTestId('map-tap-status');
    await expect(status).toHaveAttribute('aria-live', 'polite');
    await expect(status).toHaveText('');

    // Tap unadded slice JST -> added at once, no tap card anywhere.
    const jstSlice = mapSvg.getByRole('button', { name: /^Add JST ·/ });
    const jstBox = await jstSlice.boundingBox();
    expect(jstBox).not.toBeNull();
    await page.touchscreen.tap(jstBox!.x + jstBox!.width / 2, jstBox!.y + jstBox!.height / 2);
    await expect(zoneChips(page).getByText('JST', { exact: true })).toBeVisible();
    await expect(page.locator('[data-testid="phone-tap-card"]')).toHaveCount(0);
    await expect(page.locator('.tf-tapcard')).toHaveCount(0);
    await expect(status).toHaveText('Added JST · Japan · UTC+9');

    // Tap the added slice again -> removed.
    const jstAdded = mapSvg.getByRole('button', { name: /^JST ·.*, added$/ });
    const addedBox = await jstAdded.boundingBox();
    expect(addedBox).not.toBeNull();
    await page.touchscreen.tap(
      addedBox!.x + addedBox!.width / 2,
      addedBox!.y + addedBox!.height / 2,
    );
    await expect(zoneChips(page).getByText('JST', { exact: true })).toHaveCount(0);
    await expect(status).toHaveText('Removed JST · Japan · UTC+9');
  });
});
