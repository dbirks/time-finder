/**
 * The map (ADR-0022 item 3, README "The map", "The sun", "Touch and mouse on
 * the map"): the sun sits outside the rim and drags the time; nothing of the
 * removed layers is drawn; taps are calm (no name on a quick tap, the name
 * after a 250 ms hold) and the hint goes away for good after the first tap.
 * Runs on both projects.
 */

import { expect, test, type Page } from '@playwright/test';

import {
  ONE_ZONE_LINK,
  WORKED_LINK,
  clickPill,
  clickSliceByCode,
  expectOneScreen,
  mapGeometry,
  pinClock,
  skipIntro,
  statusLine,
  sunGroup,
  timeBarMinute,
} from './helpers';

/** Press and hold the pointer on a slice's code label for `ms`. */
async function holdOnSlice(page: Page, code: RegExp, ms: number): Promise<void> {
  const box = await page.locator('.tf-map-code', { hasText: code }).boundingBox();
  expect(box, `code label ${code.source}`).not.toBeNull();
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(ms);
}

test.describe('the map', () => {
  test.beforeEach(async ({ page }) => {
    await skipIntro(page);
    await pinClock(page);
  });

  test('the sun is outside the rim, round, rayed and a slider', async ({ page }) => {
    await page.goto(WORKED_LINK);
    const geo = await mapGeometry(page);
    // README "The sun": centre at R + 30, disc r 13, 8 rays, a r 34 hit circle.
    expect(geo.sunDistance).toBeGreaterThan(geo.radius * 1.05);
    expect(geo.sunDistance).toBeLessThan(geo.radius * 1.25);
    expect(geo.sunWidth).toBeLessThanOrEqual(Math.round(geo.radius * 0.2));

    const shape = await sunGroup(page).evaluate((g) => ({
      rays: g.querySelectorAll('line').length,
      hit: g.querySelector('circle')?.getAttribute('r'),
      role: g.getAttribute('role'),
      label: g.getAttribute('aria-label'),
      transition: getComputedStyle(g).transitionDuration,
      color: g.querySelector('.tf-map-sun-body')?.getAttribute('fill'),
      view: (g.ownerSVGElement?.getAttribute('viewBox') ?? '') as string,
    }));
    expect(shape.rays).toBe(8);
    expect(shape.hit).toBe('34');
    expect(shape.role).toBe('slider');
    expect(shape.label).toBe('Drag the sun to change the time');
    expect(shape.transition).toBe('0.15s'); // the same timing as the tint
    expect(shape.color).toBe('#F3D27C');
    // The viewBox leaves room for it: 10 10 780 780 around a 330-rim at 400,400.
    expect(shape.view).toBe('10 10 780 780');
  });

  test('dragging the sun a quarter turn moves the time by about six hours', async ({ page }) => {
    await page.goto(WORKED_LINK);
    const before = await timeBarMinute(page);
    expect(before).toBe(600);

    const geo = await mapGeometry(page);
    const sx = geo.sun.x - geo.cx;
    const sy = geo.sun.y - geo.cy;
    // Rotate the sun's offset by −90° (clockwise on screen) around the centre.
    const target = { x: geo.cx + sy, y: geo.cy - sx };
    await page.mouse.move(geo.sun.x, geo.sun.y);
    await page.mouse.down();
    await page.mouse.move(target.x, target.y, { steps: 12 });
    // The dragged sun follows the finger with no transition (README "Motion").
    const dragging = await sunGroup(page).evaluate((g) => ({
      cls: g.getAttribute('class') ?? '',
      transition: getComputedStyle(g).transitionProperty,
    }));
    expect(dragging.cls).toContain('dragging');
    expect(dragging.transition).toBe('none');
    await page.mouse.up();

    const after = await timeBarMinute(page);
    const delta = Math.abs(after - before);
    expect(delta).toBeGreaterThanOrEqual(330); // ≈ 360 minutes
    expect(delta).toBeLessThanOrEqual(390);
    await expect(sunGroup(page)).toHaveClass(/tf-map-rim-sun/);
    expect((await sunGroup(page).getAttribute('class')) ?? '').not.toContain('dragging');
  });

  test('no night shading, no rim hours, no sky ring, no hover label (items 10–11)', async ({
    page,
  }) => {
    await page.goto(WORKED_LINK);
    await expect(page.locator('.tf-map-rim-hour')).toHaveCount(0);
    await expect(page.locator('.tf-map-hour-label')).toHaveCount(0);
    await expect(page.locator('[class*="night"]')).toHaveCount(0);
    await expect(page.locator('.tf-map-tip')).toHaveCount(0);
    // The disc still carries the ocean, the tint, the land, the gutters, the
    // codes, the added pills and the sun — in that order.
    const layers = await page.evaluate(() => ({
      ocean: document.querySelectorAll('.tf-map-ocean').length,
      tint: document.querySelectorAll('#tint path, .tf-slice').length,
      land: document.querySelectorAll('.tf-map-land').length,
      gutter: document.querySelectorAll('.tf-map-gutter-stroke').length,
      codes: document.querySelectorAll('.tf-map-code').length,
      pills: document.querySelectorAll('.tf-map-badge').length,
    }));
    expect(layers.ocean).toBe(1);
    expect(layers.tint).toBeGreaterThan(200);
    expect(layers.land).toBe(1);
    expect(layers.gutter).toBe(1);
    expect(layers.codes).toBeGreaterThanOrEqual(24);
    expect(layers.pills).toBe(3);
  });

  test('every half-hour zone is labelled (item 13)', async ({ page }) => {
    await page.goto(WORKED_LINK);
    const codes = await page
      .locator('.tf-map-code')
      .evaluateAll((els) => els.map((el) => el.textContent ?? ''));
    for (const code of ['NST', 'IRST', 'AFT', 'MMT']) {
      expect(codes, codes.join(',')).toContain(code);
    }
    // AEST/ACDT/ACST for the half-hour-down-under zones on this date.
    expect(codes.filter((c) => /^AC/.test(c)).length).toBeGreaterThanOrEqual(1);
    // Added zones show a pill instead of a bare code.
    for (const added of ['EST', 'PST']) {
      expect(codes).not.toContain(added);
    }
  });

  test('a quick tap never flashes the name; a 250 ms hold does (item 14)', async ({ page }) => {
    await page.goto(ONE_ZONE_LINK);
    await expect(statusLine(page)).toHaveText('Tap the map or search to add time zones.');

    await holdOnSlice(page, /^JST$/, 90);
    await expect(statusLine(page)).toHaveText('Tap the map or search to add time zones.');
    await page.waitForTimeout(300);
    await expect(statusLine(page)).toHaveText('JST · Japan · UTC+9');
    await page.mouse.up();
    await expect(statusLine(page)).toHaveText('Added JST · Japan · UTC+9');

    // The message clears after 2 s, and the hint is gone for good.
    await expect(statusLine(page)).toHaveText('', { timeout: 4000 });
    const stored = await page.evaluate(() => window.localStorage.getItem('tf-hint-gone'));
    expect(stored).toBe('1');
    await page.reload();
    await expectOneScreen(page);
    await expect(statusLine(page)).toHaveText('');
  });

  test('a tap on a slice toggles it, and the pill and count follow', async ({ page }) => {
    await page.goto(WORKED_LINK);
    const badge = page.getByTestId('search-fab-badge');
    const deskCount = page.getByTestId('desk-count');
    const count = async (): Promise<string | null> =>
      (await badge.count()) > 0 ? await badge.textContent() : await deskCount.textContent();
    expect(await count()).toBe('3');

    await clickSliceByCode(page, /^JST$/);
    expect(await count()).toBe('4');
    await expect(statusLine(page)).toHaveText('Added JST · Japan · UTC+9');
    const pill = page.locator('.tf-map-badge', { hasText: 'JST' });
    await expect(pill).toBeVisible();

    // Tapping the same slice again removes it: the status line goes quiet and
    // its code label is back on the ring. The pill is pointer-events: none, so
    // the tap goes in at the point it covers.
    await expect(statusLine(page)).toHaveText('', { timeout: 4000 });
    await clickPill(page, /^JST/);
    expect(await count()).toBe('3');
    await expect(statusLine(page)).toHaveText('Removed JST · Japan');
    await expect(page.locator('.tf-map-code', { hasText: /^JST$/ })).toBeVisible();
  });

  test('the hint differs below and from two zones up', async ({ page }) => {
    await page.goto(ONE_ZONE_LINK);
    await expect(statusLine(page)).toHaveText('Tap the map or search to add time zones.');
    await clickSliceByCode(page, /^JST$/);
    await expect(statusLine(page)).toHaveText('Added JST · Japan · UTC+9');
    await expect(statusLine(page)).toHaveText('', { timeout: 4000 });
    // With two zones and the hint retired, the line stays empty (README
    // "Status line and hint": the hint never comes back).
    await page.reload();
    await expect(statusLine(page)).toHaveText('');
  });

  test('moving from slice to slice names the new one at once', async ({ page }) => {
    await page.goto(ONE_ZONE_LINK);
    const jst = await page.locator('.tf-map-code', { hasText: /^JST$/ }).boundingBox();
    const gst = await page.locator('.tf-map-code', { hasText: /^GMT$/ }).boundingBox();
    expect(jst).not.toBeNull();
    expect(gst).not.toBeNull();
    await page.mouse.move(jst!.x + jst!.width / 2, jst!.y + jst!.height / 2);
    await page.mouse.down();
    await page.mouse.move(gst!.x + gst!.width / 2, gst!.y + gst!.height / 2, { steps: 20 });
    await expect(statusLine(page)).toHaveText('GMT · Greenwich · UTC+0');
    await page.mouse.up();
    await expect(statusLine(page)).toContainText('Added GMT');
  });

  test('the map label names the time and the added zones', async ({ page }) => {
    await page.goto(WORKED_LINK);
    const label = await page.getByRole('group', { name: /Pie slices/ }).getAttribute('aria-label');
    expect(label).toContain('Map seen from above the North Pole at 10:00 AM EST.');
    expect(label).toContain('Added: EST, PST, IST.');
  });
});
