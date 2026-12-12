import { expect, test } from '@playwright/test';

import { pinClock, setupWorkedExample, skipIntro, zoneChips } from './helpers';

test.describe('phone app layout (ADR-0009)', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(
      true,
      'Round-10 phone results/map-sheet superseded by round-16 one-screen (ADR-0018); covered by onescreen.spec.ts',
    );
    test.skip(testInfo.project.name !== 'phone', 'Phone-only ADR-0009 tests');
    await setupWorkedExample(page);
  });

  test('item 1: fixed header and bottom bar stay put, padding matches heights, no sideways scroll', async ({
    page,
  }) => {
    // Round 10 results are compact enough to fit 390x844; a shorter viewport
    // makes the content genuinely scrollable so the fixed chrome is tested.
    await page.setViewportSize({ width: 390, height: 600 });
    const metrics = await page.evaluate(() => {
      const wrap = document.querySelector('.tf-wrap')!;
      const header = document.querySelector('[data-testid="app-header"]')!;
      const bottom = document.querySelector('[data-testid="output-actions"]')!;
      const wrapCs = getComputedStyle(wrap);
      const headerCs = getComputedStyle(header);
      const bottomCs = getComputedStyle(bottom);
      const bodyCs = getComputedStyle(document.body);
      const firstSection = document.querySelector('.tf-crumbs')!;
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

  test('round 10 (ADR-0015): Date and Length sit in one compact row inside the answer card; Check a time is gone', async ({
    page,
  }) => {
    const dateInput = page.getByLabel('Date', { exact: true });
    const lengthSelect = page.getByLabel('Length', { exact: true });

    await expect(dateInput).toBeVisible();
    await expect(lengthSelect).toBeVisible();
    await expect(page.getByLabel('Check a time', { exact: true })).toHaveCount(0);
    await expect(page.getByTestId('answer-card')).toBeVisible();

    const [dBox, lBox] = await Promise.all([dateInput.boundingBox(), lengthSelect.boundingBox()]);
    expect(dBox).not.toBeNull();
    expect(lBox).not.toBeNull();

    // Same horizontal row, inside the answer card, minimum 44px touch target
    expect(Math.abs(dBox!.y - lBox!.y)).toBeLessThan(6);
    expect(dBox!.x + dBox!.width).toBeLessThanOrEqual(lBox!.x + 1);
    expect(dBox!.height).toBeGreaterThanOrEqual(44);
    expect(lBox!.height).toBeGreaterThanOrEqual(44);
    const cardBox = await page.getByTestId('answer-card').boundingBox();
    expect(cardBox).not.toBeNull();
    expect(dBox!.y).toBeGreaterThanOrEqual(cardBox!.y);
    expect(dBox!.y + dBox!.height).toBeLessThanOrEqual(cardBox!.y + cardBox!.height + 1);
  });

  test('round 10 (ADR-0015): the mini map disc opens the sheet with focus/Esc/back and the full disc at the meeting time', async ({
    page,
  }) => {
    await expect(page.getByRole('button', { name: /Bigger map/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Bigger timeline/ })).toHaveCount(0);
    // Round 9's map banner is gone; the disc sits in the answer card corner.
    await expect(page.locator('.tf-map-banner')).toHaveCount(0);

    const trigger = page.getByTestId('phone-map-trigger');
    const triggerBox = await trigger.boundingBox();
    expect(triggerBox).not.toBeNull();
    expect(triggerBox!.width).toBeGreaterThanOrEqual(44);

    await trigger.click();

    const sheet = page.getByRole('dialog', { name: 'Time zone map' });
    await expect(sheet).toBeVisible();
    await expect(sheet).toHaveAttribute('aria-modal', 'true');
    // The sheet shows the meeting time and a caption, not a picker.
    await expect(sheet.getByTestId('map-sheet-title')).toContainText('Map at');
    await expect(sheet.getByTestId('map-tap-status')).toHaveCount(0);

    // Focus moves into the sheet (Close button)
    const closeBtn = sheet.getByRole('button', { name: 'Close map' });
    await expect(closeBtn).toBeFocused();

    // The disc fills the sheet: simple phone viewBox, wide, centred.
    const svg = sheet.locator('.tf-polar-map svg');
    await expect(svg).toHaveAttribute('viewBox', '40 40 720 720');
    const svgBox = await svg.boundingBox();
    expect(svgBox).not.toBeNull();
    expect(svgBox!.width).toBeGreaterThanOrEqual(370);
    await expect(sheet.locator('.tf-map-hour-label')).toHaveCount(0);

    const layout = await page.evaluate(() => {
      const s = document.querySelector('[data-testid="map-sheet"]')!;
      const body = s.querySelector('.tf-map-sheet-body')!;
      const ocean = s.querySelector('.tf-map-ocean')!;
      const oceanRect = ocean.getBoundingClientRect();
      return {
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
        oceanWidth: oceanRect.width,
        leftGutter: oceanRect.left,
        rightGutter: window.innerWidth - oceanRect.right,
        bodyRect: body.getBoundingClientRect().toJSON(),
      };
    });
    expect(layout.scrollWidth).toBeLessThanOrEqual(layout.clientWidth);
    expect(layout.oceanWidth).toBeGreaterThanOrEqual(340);
    expect(layout.leftGutter).toBeGreaterThanOrEqual(6);
    expect(layout.rightGutter).toBeGreaterThanOrEqual(6);
    expect(Math.abs(layout.leftGutter - layout.rightGutter)).toBeLessThanOrEqual(4);

    // Escape closes the sheet and returns focus to the trigger
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    await expect(trigger).toBeFocused();

    // Back gesture (popstate) closes the sheet and returns focus to trigger
    await trigger.click();
    await expect(sheet).toBeVisible();
    await page.goBack();
    await expect(sheet).toBeHidden();
    await expect(trigger).toBeFocused();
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
      const btn = document.querySelector('[data-testid="add-to-calendar-btn"]')!;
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
    // (round-10 results fit 390x844; shorten the viewport to force scrolling).
    await page.setViewportSize({ width: 390, height: 600 });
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

  test('round 10 (ADR-0015): phone results order — crumbs, answer card, bars, best times, dock', async ({
    page,
  }) => {
    const order = await page.evaluate(() => {
      const crumbs = document.querySelector('.tf-crumbs')!;
      const answer = document.querySelector('[data-testid="answer-card"]')!;
      const controls = document.querySelector('[data-testid="controls-row"]')!;
      const banner = document.querySelector('.tf-map-banner');
      const disc = document.querySelector('[data-testid="phone-map-trigger"]')!;
      const headline = document.querySelector('[data-testid="headline"]')!;
      const bars = document.querySelector('.tf-bars')!;
      const best = document.querySelector('[data-testid="best-times"]')!;
      const header = document.querySelector('[data-testid="app-header"]')!;
      const bottom = document.querySelector('[data-testid="output-actions"]')!;
      return {
        bannerCount: banner ? 1 : 0,
        crumbsBottom: crumbs.getBoundingClientRect().bottom,
        answerTop: answer.getBoundingClientRect().top,
        controlsBottom: controls.getBoundingClientRect().bottom,
        answerBottom: answer.getBoundingClientRect().bottom,
        discW: disc.getBoundingClientRect().width,
        discH: disc.getBoundingClientRect().height,
        headlineTop: headline.getBoundingClientRect().top,
        headlineBottom: headline.getBoundingClientRect().bottom,
        barsTop: bars.getBoundingClientRect().top,
        barsBottom: bars.getBoundingClientRect().bottom,
        bestTop: best.getBoundingClientRect().top,
        headerBottom: header.getBoundingClientRect().bottom,
        bottomTop: bottom.getBoundingClientRect().top,
      };
    });

    // Round 9's map banner is gone.
    expect(order.bannerCount).toBe(0);
    // Crumbs row first, then the answer card, then bars, then best times.
    expect(order.answerTop).toBeGreaterThanOrEqual(order.crumbsBottom - 1);
    expect(order.barsTop).toBeGreaterThanOrEqual(order.answerBottom - 1);
    expect(order.controlsBottom).toBeLessThanOrEqual(order.answerBottom + 1);
    expect(order.bestTop).toBeGreaterThanOrEqual(order.barsBottom - 1);
    expect(order.headlineTop).toBeGreaterThanOrEqual(order.answerTop - 1);
    expect(order.headlineBottom).toBeLessThanOrEqual(order.barsTop + 1);
    // The mini map disc is a ~56 px tap target in the card's corner.
    expect(order.discW).toBeGreaterThanOrEqual(44);
    expect(order.discH).toBeGreaterThanOrEqual(44);
    expect(order.answerTop).toBeGreaterThanOrEqual(order.headerBottom);
  });
});

test.describe('phone landing: one tap toggles (ADR-0013)', () => {
  test('uses simple disc centred in remaining space, and one tap adds, another removes', async ({
    page,
  }, testInfo) => {
    test.skip(
      true,
      'Round-10 phone landing tray superseded by round-16 one-screen (ADR-0018); covered by onescreen.spec.ts',
    );
    test.skip(testInfo.project.name !== 'phone', 'Phone-only ADR-0013 landing test');
    await skipIntro(page);
    await page.goto('/');
    await expect(page.locator('.tf-hero-sub')).toHaveCount(0);
    await expect(page.locator('.tf-hero-helper')).toHaveCount(0);
    await expect(
      page.getByRole('heading', { level: 1, name: /Add everyone.s time zones/ }),
    ).toHaveClass(/tf-sr/);

    const mapSvg = page.locator('.tf-hero-map svg');
    await expect(mapSvg).toHaveAttribute('viewBox', '8 8 784 784');
    await expect(page.locator('.tf-map-rim-hour')).toHaveCount(8);

    // Round 10: the disc is edge to edge and centred in the height left between
    // the search and the status line; the dock below holds the tray and button.
    const landingMetrics = await page.evaluate(() => {
      const section = document.querySelector('.tf-hero-map')!;
      const svg = section.querySelector('svg')!;
      const status = document.querySelector('.tf-map-status')!;
      const sr = section.getBoundingClientRect();
      const mr = svg.getBoundingClientRect();
      const tr = status.getBoundingClientRect();
      return {
        sectionWidth: sr.width,
        sectionCenterY: sr.top + sr.height / 2,
        mapCenterY: mr.top + mr.height / 2,
        svgWidth: mr.width,
        statusTop: tr.top,
        svgBottom: mr.bottom,
        pageHeight: document.documentElement.scrollHeight,
        viewportHeight: window.innerHeight,
      };
    });
    expect(landingMetrics.svgWidth).toBeGreaterThanOrEqual(landingMetrics.sectionWidth - 8);
    expect(landingMetrics.mapCenterY).toBeLessThanOrEqual(landingMetrics.sectionCenterY);
    expect(landingMetrics.sectionCenterY - landingMetrics.mapCenterY).toBeLessThanOrEqual(24);
    // The status line sits under the disc inside the section: nothing wraps or
    // pushes the map around.
    expect(landingMetrics.statusTop).toBeGreaterThanOrEqual(landingMetrics.svgBottom - 1);

    // Status line: the idle hint, one fixed line under the map.
    const status = page.getByTestId('map-tap-status');
    await expect(status).toHaveAttribute('aria-live', 'polite');
    await expect(status).toHaveText('Tap a slice, or drag across the map to see each zone.');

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

  /**
   * Round 10 (ADR-0015, drag to explore): a finger down starts a probe, moving
   * re-probes and names each zone in the status line live, and lifting toggles
   * the slot under the finger — half-hour slots included (fix #1: IST).
   */
  test('round 10: dragging across the map names each zone and lifting adds the one under the finger', async ({
    page,
  }, testInfo) => {
    test.skip(
      true,
      'Round-10 phone landing tray superseded by round-16 one-screen (ADR-0018); covered by onescreen.spec.ts',
    );
    test.skip(testInfo.project.name !== 'phone', 'Phone-only round 10 drag test');
    await skipIntro(page);
    await pinClock(page);
    await page.goto('/');
    const status = page.getByTestId('map-tap-status');
    await expect(status).toHaveText('Tap a slice, or drag across the map to see each zone.');

    const cdp = await page.context().newCDPSession(page);
    const centre = await page.evaluate(() => {
      const svg = document.querySelector('.tf-polar-map svg')!;
      const box = svg.getBoundingClientRect();
      const vb = svg.getAttribute('viewBox')!.split(' ').map(Number);
      const scale = Math.min(box.width / vb[2], box.height / vb[3]);
      return {
        x: box.left + (400 - vb[0]) * scale - (box.width - vb[2] * scale) / 2,
        y: box.top + (400 - vb[1]) * scale - (box.height - vb[3] * scale) / 2,
        scale,
      };
    });
    /** Client point over the disc at a longitude (degrees east) and 200 map units. */
    const at = (lon: number) => {
      const angle = ((90 - lon) * Math.PI) / 180;
      return {
        x: centre.x + 200 * centre.scale * Math.cos(angle),
        y: centre.y + 200 * centre.scale * Math.sin(angle),
      };
    };
    const touch = (type: string, point?: { x: number; y: number }) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: point ? [{ x: point.x, y: point.y }] : [],
      });

    // Finger down on Pakistan (+5:00).
    await touch('touchStart', at(75));
    await expect(status).toHaveText('PKT · Pakistan · UTC+5 · 8:00 PM now · lift to add');

    // Sliding to 82.5° is inside India's ±12-minute window: the status line
    // follows the finger, including the half-hour slot.
    await touch('touchMove', at(80));
    await expect(status).toHaveText('IST · India · UTC+5:30 · 8:30 PM now · lift to add');
    await touch('touchMove', at(82.5));
    await expect(status).toHaveText('IST · India · UTC+5:30 · 8:30 PM now · lift to add');

    // Lifting adds the slot under the finger, not the one it started on.
    await touch('touchEnd');
    await expect(status).toHaveText('Added IST · India · UTC+5:30');
    await expect(zoneChips(page).getByText('IST', { exact: true })).toBeVisible();

    // Dragging off the disc cancels: lifting toggles nothing.
    await touch('touchStart', at(-60));
    await touch('touchMove', { x: 4, y: 4 });
    await touch('touchEnd');
    await expect(zoneChips(page).getByText('IST', { exact: true })).toBeVisible();
    await expect(zoneChips(page).getByRole('listitem')).toHaveCount(2);
  });
});
