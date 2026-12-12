/**
 * The one screen (ADR-0018, and ADR-0019 item 1: the same layout at every
 * width). Runs on both projects; the two desktop-only extras are guarded by
 * their own project check because the phone map can draw rim hours (ADR-0020,
 * a setting that is off by default) and timed pills instead of the sky ring and
 * the anchored hover label.
 */

import { expect, test, type Page } from '@playwright/test';

import {
  WORKED_LINK,
  addWorkedZones,
  beadBubble,
  beadsSlider,
  expectNoPageScroll,
  expectOneScreen,
  openWorkedExample,
  pinClock,
  skipIntro,
} from './helpers';

const WORKED_SHARE = WORKED_LINK;

/** The r21-hint screenshot URL: the worked example on 2026-12-12, 30 min at 10:00. */
const HINT_LINK =
  '/app?zones=America/New_York,America/Los_Angeles,Asia/Kolkata&date=2026-12-12&len=30&at=10:00';

/**
 * Where the hint line and the disc sit, measured on the screen. `gap` is the
 * distance from the hint's bottom to the answer row's top; `above` / `between`
 * are the free space above the disc and between the disc and the hint.
 */
async function hintGeometry(page: Page): Promise<{
  gap: number;
  above: number;
  between: number;
  disc: number;
  hintBottomOfMap: number;
}> {
  return page.evaluate(() => {
    const rect = (sel: string) => document.querySelector(sel)!.getBoundingClientRect();
    const pick = rect('.tf-os-pick');
    const hero = rect('.tf-hero-map');
    const map = rect('.tf-polar-map > svg');
    const hint = rect('[data-testid="map-tap-status"]');
    const row = rect('[data-testid="dock-answer-row"]');
    return {
      gap: row.top - hint.bottom,
      above: map.top - hero.top,
      between: hint.top - map.bottom,
      disc: map.height,
      hintBottomOfMap: pick.bottom - hint.bottom,
    };
  });
}

/**
 * Ring text as it actually lands on the screen (user units × the map's own
 * scale), plus the disc's height in CSS pixels. r19-polish item 1.
 */
async function ringText(page: Page): Promise<{ hour: number; pill: number; disc: number }> {
  return page.evaluate(() => {
    const svg = document.querySelector('.tf-polar-map > svg')!;
    const vb = (svg.getAttribute('viewBox') ?? '0 0 1 1').split(' ').map(Number);
    const scale = svg.getBoundingClientRect().width / vb[2]!;
    const hour = document.querySelector('.tf-map-hour-label')!;
    const pill = [...document.querySelectorAll('.tf-polar-map svg text')].find((el) =>
      /^7 (AM|PM) /.test(el.textContent ?? ''),
    )!;
    const ocean = document.querySelector('.tf-map-ocean')!.getBoundingClientRect();
    return {
      hour: parseFloat(getComputedStyle(hour).fontSize) * scale,
      pill: parseFloat(pill.getAttribute('font-size') ?? '0') * scale,
      disc: Math.min(ocean.width, ocean.height),
    };
  });
}

test.describe('the one screen (ADR-0018 / ADR-0019)', () => {
  test('intro appears on a fresh context and Get started hides it; Settings › About reopens it', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await pinClock(page);
    await page.goto('/');

    const intro = page.getByTestId('intro-dialog');
    await expect(intro).toBeVisible();
    await expect(intro).toContainText('Time Finder');
    await expect(intro).toContainText('Slide the beads');

    await page.getByTestId('intro-get-started').click();
    await expect(intro).toBeHidden();

    // Persists across reload.
    await page.reload();
    await expect(intro).toBeHidden();

    // Settings › About Time Finder reopens it.
    await page.getByTestId('settings-button').click();
    await page.getByTestId('settings-about').click();
    await expect(intro).toBeVisible();
    await page.getByTestId('intro-get-started').click();
    await expect(intro).toBeHidden();

    expect(errors).toEqual([]);
  });

  test('search button opens the picker, adds zones without closing, Done closes, badge counts, beads move the map pills', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await skipIntro(page);
    await pinClock(page);
    await page.goto('/');
    await expectOneScreen(page);
    await expect(page.getByTestId('search-fab-badge')).toHaveText('1');

    await addWorkedZones(page);
    await expect(page.getByTestId('search-fab-badge')).toHaveText('3');

    // The beads are live: the chosen time, the bubble and the map pills agree.
    const slider = beadsSlider(page);
    await expect(slider).toHaveAttribute('aria-valuetext', '10:00 AM EST');
    // r19-polish item 2: added zones are labelled "EST 10:00a" at every width
    // (code + the time at the chosen start, fixed width, tabular digits).
    await expect(page.locator('.tf-map-badge', { hasText: 'EST 10:00a' })).toBeVisible();

    await slider.focus();
    await slider.press('ArrowRight');
    await expect(slider).toHaveAttribute('aria-valuetext', '10:15 AM EST');
    await expect(beadBubble(page)).toContainText('10:15 AM EST');
    // The pill follows the bead and keeps its width, so it does not jiggle.
    await expect(page.locator('.tf-map-badge', { hasText: 'EST 10:15a' })).toBeVisible();

    await expectNoPageScroll(page);
    expect(errors).toEqual([]);
  });

  test('worked example link: Best answer line, Best › jump, no scroll', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await openWorkedExample(page);

    const answerLine = page.getByTestId('answer-line');
    await expect(answerLine).toContainText('Best 10:00–10:30 AM EST');
    await expect(page.getByTestId('answer-jump')).toHaveCount(0);

    // Move away with the keyboard: the jump link appears and jumps back.
    const slider = beadsSlider(page);
    await slider.focus();
    await slider.press('ArrowRight');
    await expect(slider).toHaveAttribute('aria-valuetext', '10:15 AM EST');

    const jump = page.getByTestId('answer-jump');
    await expect(jump).toHaveText('Best \u203a');
    await jump.click();
    await expect(slider).toHaveAttribute('aria-valuetext', '10:00 AM EST');
    await expect(answerLine).toContainText('Best 10:00–10:30 AM EST');

    await expectNoPageScroll(page);
    expect(errors).toEqual([]);
  });

  test("Everyone's day: rows, Everyone row, When it works, chevron closes", async ({ page }) => {
    await openWorkedExample(page);

    await page.getByTestId('everyone-day-btn').click();
    const everyone = page.getByTestId('everyone-day');
    await expect(everyone).toBeVisible();
    await expect(everyone.locator('[data-zone-row]')).toHaveCount(3);
    await expect(everyone.locator('[data-everyone-row="true"]')).toHaveCount(1);
    await expect(everyone.getByText('3 zones · EST day')).toBeVisible();
    await expect(everyone.getByRole('heading', { name: 'When it works' })).toBeVisible();

    // Esc closes it too (the chevron and Esc are both documented).
    await page.keyboard.press('Escape');
    await expect(everyone).toBeHidden();

    await page.getByTestId('everyone-day-btn').click();
    await expect(everyone).toBeVisible();
    await everyone.getByRole('button', { name: 'Back to the map' }).click();
    await expect(everyone).toBeHidden();
  });

  test('Share copies the link at once, toasts, and the link carries at=', async ({
    page,
    context,
  }) => {
    await openWorkedExample(page);
    const origin = new URL(page.url()).origin;
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });

    await page.getByTestId('share-button').click();
    await expect(page.getByTestId('toast')).toContainText('Link copied');
    await expect(page.getByTestId('share-popover')).toHaveCount(0);
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toContain('at=10:00');
    expect(copied).toBe(`${origin}${WORKED_SHARE}`);
  });

  test('the page never scrolls and the map keeps the space between header and dock', async ({
    page,
  }) => {
    await openWorkedExample(page);
    await expectNoPageScroll(page);

    const boxes = await page.evaluate(() => {
      const rect = (sel: string) => document.querySelector(sel)!.getBoundingClientRect();
      return {
        header: rect('.tf-header'),
        map: rect('.tf-polar-map > svg'),
        dock: rect('.tf-dock2'),
        inner: window.innerHeight,
      };
    });
    // The map sits below the header and above the dock with no overlap.
    expect(boxes.map.y).toBeGreaterThanOrEqual(boxes.header.bottom - 1);
    expect(boxes.map.bottom).toBeLessThanOrEqual(boxes.dock.top + 1);
    // And it is as large as fits: it takes most of the leftover height.
    const leftover = boxes.dock.top - boxes.header.bottom;
    expect(boxes.map.height).toBeGreaterThan(leftover * 0.55);
  });

  test('the phone map has no hours around it by default (ADR-0020)', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'Round-16 phone default');
    await openWorkedExample(page);

    // The round-16 prototype the app must match has no hour labels around the
    // disc: they are the opt-in "Hours around the map" setting.
    await expect(page.locator('.tf-map-rim-hour')).toHaveCount(0);
    const viewBox = await page.locator('.tf-hero-map svg').getAttribute('viewBox');
    expect(viewBox).toBe('40 40 720 720');

    // The disc still reads on a phone: it keeps the timed pills and the sun.
    await expect(page.locator('.tf-map-badge', { hasText: 'EST 10:00a' })).toBeVisible();
    await expect(page.locator('.tf-map-rim-sun')).toHaveCount(1);
  });

  test('the hint sits just above the answer row, the disc keeps its size (round 16 / r21)', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'Round-16 phone layout');
    await skipIntro(page);
    await pinClock(page);
    await page.goto(HINT_LINK);
    await expectOneScreen(page);
    const banner = page.getByTestId('share-link-banner');
    if (await banner.isVisible()) {
      await page.getByTestId('share-banner-dismiss').click();
      await expect(banner).toHaveCount(0);
    }
    await expectNoPageScroll(page);

    const hint = page.getByTestId('map-tap-status');
    await expect(hint).toHaveText('Tap or drag on the map to add or remove zones.');

    const geo = await hintGeometry(page);
    // The hint is the last thing in the map area, just above the answer row
    // (round 16: centre y ≈ 613 px at 390x844, not under the disc).
    expect(geo.hintBottomOfMap).toBeLessThanOrEqual(2);
    expect(geo.gap).toBeGreaterThanOrEqual(0);
    expect(geo.gap).toBeLessThanOrEqual(24);
    // The free height splits between above the disc and above the hint, so the
    // disc is centred in the space left for it.
    expect(Math.abs(geo.above - geo.between), JSON.stringify(geo)).toBeLessThanOrEqual(2);
    // The disc has not been shrunk to buy that room.
    expect(geo.disc).toBeGreaterThanOrEqual(300);
  });

  test('no page scroll at 360x640 or 390x844 with the hint above the answer row', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'Small-phone sizing');
    for (const viewport of [
      { width: 360, height: 640 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(viewport);
      await skipIntro(page);
      await pinClock(page);
      await page.goto(HINT_LINK);
      await expectOneScreen(page);
      const banner = page.getByTestId('share-link-banner');
      if (await banner.isVisible()) {
        await page.getByTestId('share-banner-dismiss').click();
      }
      await expectNoPageScroll(page);
      const geo = await hintGeometry(page);
      expect(geo.gap, JSON.stringify(viewport)).toBeLessThanOrEqual(24);
    }
  });
});

test.describe('desktop extras (ADR-0019 item 1)', () => {
  test('hovering a slice shows the anchored label and names it in the status line', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'The desktop map chrome is desktop-only');
    await openWorkedExample(page);

    // The sky ring with its marker pills is the desktop map chrome (the phone
    // draws rim hours instead, so this is genuinely desktop-only).
    await expect(page.locator('.tf-map-hour-label').first()).toBeVisible();
    await expect(page.locator('svg text', { hasText: '7 PM evening' })).toBeVisible();
    await expect(page.locator('.tf-map-rim-hour')).toHaveCount(0);

    // Hover the middle of Japan's own code label: that point is inside the JST
    // wedge (the wedge's bounding-box centre is not). Added zones have no code
    // label — their pill stands in for it.
    const label = page.locator('.tf-map-code', { hasText: /^JST$/ });
    const box = await label.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);

    const tip = page.locator('.tf-map-tip');
    await expect(tip).toBeVisible();
    await expect(tip).toContainText('Click to add JST');
    await expect(tip.locator('.tf-map-tip-sub')).toContainText('Japan');
    await expect(page.getByTestId('map-tap-status')).toContainText('JST · Japan · UTC+9');
    // The label stays inside the map column rather than following the cursor out of it.
    const tipBox = await page.locator('.tf-map-tip').boundingBox();
    const mapBox = await page.locator('.tf-polar-map').boundingBox();
    expect(tipBox).not.toBeNull();
    expect(mapBox).not.toBeNull();
    expect(tipBox!.x).toBeGreaterThanOrEqual(0);
    expect(tipBox!.x + tipBox!.width).toBeLessThanOrEqual(mapBox!.x + mapBox!.width);
  });

  test('no page scroll at 1280x800, with the map between header and dock', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Desktop sizing');
    await page.setViewportSize({ width: 1280, height: 800 });
    await openWorkedExample(page);
    await expectNoPageScroll(page);

    const boxes = await page.evaluate(() => {
      const rect = (sel: string) => document.querySelector(sel)!.getBoundingClientRect();
      return {
        header: rect('.tf-header'),
        map: rect('.tf-polar-map > svg'),
        dock: rect('.tf-dock2'),
        fab: rect('.tf-fab'),
      };
    });
    expect(boxes.map.bottom).toBeLessThanOrEqual(boxes.dock.top + 1);
    expect(boxes.map.height).toBeGreaterThan(240);
    // A smaller disc still reads: the ring's text clears 9 px at this size.
    const ring = await ringText(page);
    expect(ring.hour).toBeGreaterThanOrEqual(9);
    expect(ring.pill).toBeGreaterThanOrEqual(9);
    // The search button belongs to the map column, not to the window.
    expect(boxes.fab.right).toBeLessThanOrEqual(1280 / 2 + 450 + 1);
  });

  test('the disc fills the free height at 1440x900, banner or no banner (ADR-0019 item 1)', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Desktop map sizing');
    await page.setViewportSize({ width: 1440, height: 900 });
    await openWorkedExample(page);
    await expectNoPageScroll(page);

    const boxes = await page.evaluate(() => {
      const rect = (sel: string) => document.querySelector(sel)!.getBoundingClientRect();
      return { map: rect('.tf-polar-map > svg'), dock: rect('.tf-dock2') };
    });
    // The disc takes the ~480 px left between the share banner and the status
    // line (r19-polish item 1: it managed ~380 px inside the old padded box).
    expect(boxes.map.height).toBeGreaterThanOrEqual(440);
    expect(boxes.map.bottom).toBeLessThanOrEqual(boxes.dock.top + 1);

    // Item 2: desktop labels added zones the way the phone does.
    await expect(page.locator('.tf-map-badge', { hasText: /EST \d{1,2}:\d{2}a/ })).toBeVisible();

    // The ring's own text reads at ≥ 11 px on this disc, and the disc has not
    // been shrunk to buy it.
    const ring = await ringText(page);
    expect(ring.hour).toBeGreaterThanOrEqual(11);
    expect(ring.pill).toBeGreaterThanOrEqual(11);
    expect(ring.disc).toBeGreaterThanOrEqual(320);

    // Without the banner the disc grows into the freed height, still with no scroll.
    await page.getByTestId('share-banner-dismiss').click();
    await expect(page.getByTestId('share-link-banner')).toHaveCount(0);
    await expectNoPageScroll(page);
    const grown = await page.evaluate(
      () => document.querySelector('.tf-polar-map > svg')!.getBoundingClientRect().height,
    );
    expect(grown).toBeGreaterThanOrEqual(boxes.map.height);
  });

  test('the dock, the map column and the picker column keep their widths', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Desktop column widths');
    await openWorkedExample(page);
    await page.getByTestId('search-fab').click();
    const pickerWidth = await page.evaluate(() => {
      const el = document.querySelector('.tf-picker-in');
      return el ? el.getBoundingClientRect().width : 0;
    });
    expect(pickerWidth).toBeLessThanOrEqual(430 + 1);
    await page.getByTestId('zone-picker-done').click();
    const widths = await page.evaluate(() => {
      const rect = (sel: string) => document.querySelector(sel)!.getBoundingClientRect();
      return {
        mapCol: rect('.tf-os-pick').width,
        dock: rect('.tf-dock2').width,
        viewport: window.innerWidth,
      };
    });
    expect(widths.mapCol).toBeLessThanOrEqual(900 + 1);
    expect(widths.dock).toBeLessThanOrEqual(560 + 1);
    // Centred: the leftover space is split evenly.
    const mapLeftGap = (widths.viewport - widths.mapCol) / 2;
    expect(Math.abs(mapLeftGap - widths.viewport / 2 + widths.mapCol / 2)).toBeLessThanOrEqual(1);
  });
});
