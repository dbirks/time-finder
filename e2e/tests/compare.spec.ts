/**
 * Compare time zones (ADR-0022 item 5, README "Compare time zones"): the
 * renamed full-screen page with a grab bar that drags down and closes past
 * 90 px, hour pills on one gradient per zone, one outlined pill per row, an
 * Everyone row with dotted least-bad pills, and rows that never shrink.
 * Phone and tablet only — the same drawing lives in the desktop panel, which
 * desktop.spec covers.
 */

import { expect, test, type Page } from '@playwright/test';

import {
  LEAST_BAD_LINK,
  WORKED_LINK,
  comparePage,
  openBestTimes,
  pinClock,
  skipIntro,
  timeBarMinute,
} from './helpers';

// Below 980 px only: this surface exists at no other width.
test.beforeEach(async ({}, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'phone project only');
});

const MANY =
  '/app?zones=America/New_York,America/Los_Angeles,Asia/Kolkata,Europe/Berlin,Asia/Tokyo,Australia/Sydney,America/Sao_Paulo,Asia/Dubai,Pacific/Auckland,Asia/Bangkok&date=2026-12-07&len=30&at=10:00';

async function openCompare(page: Page): Promise<void> {
  await page.getByTestId('compare-zones-btn').click();
  await expect(comparePage(page)).toBeVisible();
  // The page slides in over 0.3 s; measure nothing until it has settled.
  await page.waitForTimeout(450);
}

/** Move the held pointer down in small steps, as a finger does. */
async function slowDragTo(page: Page, x: number, y: number, step: number): Promise<void> {
  for (let yy = y - step; yy <= y; yy += step) {
    await page.mouse.move(x, yy);
    await page.waitForTimeout(20);
  }
}

test.describe('Compare time zones (phone)', () => {
  test.beforeEach(async ({ page }) => {
    await skipIntro(page);
    await pinClock(page);
  });

  test('item 19: it is called "Compare time zones" everywhere', async ({ page }) => {
    await page.goto(WORKED_LINK);
    await expect(page.getByTestId('compare-zones-btn')).toHaveText('Compare time zones');
    await openCompare(page);
    await expect(comparePage(page).locator('.tf-full-row h2')).toHaveText('Compare time zones');
    await expect(comparePage(page)).toHaveAccessibleName('Compare time zones');
    await expect(comparePage(page)).toHaveAttribute('aria-modal', 'true');
    await expect(comparePage(page).getByText("Everyone's day")).toHaveCount(0);
    await expect(comparePage(page).getByText(/zones · .* day/i)).toHaveCount(0); // item 21
  });

  test('item 20: bars only — no Bars/Beads switch', async ({ page }) => {
    await page.goto(WORKED_LINK);
    await openCompare(page);
    await expect(comparePage(page).getByRole('radio', { name: /beads/i })).toHaveCount(0);
    await expect(comparePage(page).getByText(/^Beads$/)).toHaveCount(0);
    await expect(comparePage(page).getByTestId('compare-bars')).toBeVisible();
    // One row per zone plus Everyone.
    await expect(comparePage(page).locator('[data-zone-row]')).toHaveCount(3);
    await expect(comparePage(page).locator('[data-everyone-row="true"]')).toHaveCount(1);
  });

  test('the bars: axis, one label line per zone, one outlined pill per row', async ({ page }) => {
    await page.goto(WORKED_LINK);
    await openCompare(page);
    const bars = comparePage(page).getByTestId('compare-bars');
    await expect(bars).toHaveAttribute('role', 'slider');
    await expect(bars).toHaveAttribute('aria-label', /everyone/i);
    await expect(bars.locator('.tf-compare-axis')).toHaveText(['12a', '6a', 'noon', '6p', '12a']);
    // Item 23: no "+1" after a zone's time — IST is a day over, and says so nowhere.
    const times = await bars.locator('.tf-compare-bars__time').allTextContents();
    expect(times).toEqual(['10:00 AM', '7:00 AM', '8:30 PM']);
    for (const t of times) expect(t).not.toMatch(/[+−]\d/);
    // One outline per row, around the hour that holds the start.
    await expect(bars.locator('.tf-compare-bars__outline')).toHaveCount(4);
    const outlines = await bars
      .locator('.tf-compare-bars__outline')
      .evaluateAll((els) =>
        els.map((el) => Math.round(parseFloat(el.getAttribute('width') ?? '0'))),
      );
    expect(outlines.every((w) => w === outlines[0])).toBe(true);
    expect(outlines[0]).toBeGreaterThanOrEqual(15);
    expect(outlines[0]).toBeLessThanOrEqual(18);
    // The hour pills come from one gradient per zone.
    await expect(bars.locator('defs linearGradient')).toHaveCount(3);
    await expect(bars.locator('.tf-compare-bars__pill')).toHaveCount(3 * 24);
  });

  test('item 24: the Everyone row dots the least-bad hours when nothing works', async ({
    page,
  }) => {
    await page.goto(LEAST_BAD_LINK);
    await openCompare(page);
    const least = comparePage(page).locator('.tf-compare-bars__all-least');
    expect(await least.count()).toBeGreaterThan(0);
    const style = await least.first().evaluate((el) => ({
      dash: getComputedStyle(el).strokeDasharray,
      stroke: getComputedStyle(el).stroke,
      fill: getComputedStyle(el).fill,
    }));
    expect(style.dash).toContain('0.1');
    // The grey map label, not the accent: least bad is never a success colour.
    expect(['rgb(168, 184, 216)', 'rgb(74, 98, 131)']).toContain(style.stroke);
    // No green anywhere in the row.
    expect(style.fill).not.toMatch(
      /rgb\(\s*(1[0-9]{2}|[6-9][0-9]),\s*1[0-9]{2},\s*[0-9]{1,2}\s*\)/,
    );
    // No Best/OK pills either: nothing is rated.
    await expect(comparePage(page).locator('.tf-compare-bars__all-best')).toHaveCount(0);
    await expect(comparePage(page).locator('.tf-compare-bars__all-ok')).toHaveCount(0);
  });

  test('the Everyone row names the rating of the chosen time', async ({ page }) => {
    await page.goto(WORKED_LINK);
    await openCompare(page);
    await expect(comparePage(page).getByTestId('compare-bars')).toBeVisible();
    await expect(
      comparePage(page).locator('[data-everyone-row="true"] .tf-compare-bars__rating'),
    ).toHaveText('Best');
    // A tap on the bars picks the whole hour under the finger (README "Input").
    await comparePage(page)
      .getByTestId('compare-bars')
      .click({ position: { x: 300, y: 120 } });
    expect((await timeBarMinute(page)) % 60).toBe(0);
    const rating = comparePage(page).locator('[data-everyone-row="true"] .tf-compare-bars__rating');
    // The word is still one of the three, or gone: an unrated hour shows none.
    const word = (await rating.count()) === 0 ? null : await rating.textContent();
    expect(word === null || ['Best', 'OK', 'Least bad'].includes(word)).toBe(true);
  });

  test('item 22: the grab bar follows the finger and closes past 90 px', async ({ page }) => {
    await page.goto(WORKED_LINK);
    await openCompare(page);
    const top = comparePage(page).getByTestId('compare-top');
    await expect(top.locator('.tf-grab-bar')).toBeVisible();
    const box = (await top.boundingBox())!;

    // Dragged a little, the page follows the finger one for one; dragged past
    // 90 px it closes, and the button underneath is left alone.
    await page.mouse.move(box.x + box.width / 2, box.y + 6);
    await page.mouse.down();
    await slowDragTo(page, box.x + box.width / 2, box.y + 66, 10);
    await expect
      .poll(() => comparePage(page).evaluate((el) => el.style.transform))
      .toBe('translateY(60px)');
    await slowDragTo(page, box.x + box.width / 2, box.y + 166, 10);
    await expect
      .poll(() => comparePage(page).evaluate((el) => el.style.transform))
      .toBe('translateY(160px)');
    await page.mouse.up();
    await expect(comparePage(page)).toBeHidden({ timeout: 3000 });
    await expect(page.getByTestId('compare-zones-btn')).toBeEnabled();

    // Released inside the first 90 px it springs back and stays open.
    await openCompare(page);
    const again = (await comparePage(page).getByTestId('compare-top').boundingBox())!;
    await page.mouse.move(again.x + again.width / 2, again.y + 6);
    await page.mouse.down();
    await slowDragTo(page, again.x + again.width / 2, again.y + 66, 10);
    await page.mouse.up();
    await expect(comparePage(page)).toBeVisible();
    await expect
      .poll(() => comparePage(page).evaluate((el) => el.style.transform), { timeout: 3000 })
      .toBe('');
  });

  test('item 35: the list of zones drops the viewer’s own', async ({ page }, testInfo) => {
    // The worked meeting holds New York, Pacific and India; on this machine New
    // York is the viewer, so the bag's own line names the other two only.
    test.skip(testInfo.project.name !== 'phone', 'the desk variant is in desktop.spec');
    await page.goto(WORKED_LINK);
    const bag = await openBestTimes(page);
    const sub = await bag.locator('.tf-best-sub').last().textContent();
    expect(sub).toMatch(/PST/);
    expect(sub).toMatch(/IST/);
    expect(sub).not.toMatch(/EST/);
    expect(sub).not.toMatch(/GMT/);
  });

  test('the chevron and Escape close it; the sticky calendar is inside', async ({ page }) => {
    await page.goto(WORKED_LINK);
    await openCompare(page);
    await comparePage(page).getByRole('button', { name: 'Back to the map' }).click();
    await expect(comparePage(page)).toBeHidden();

    await openCompare(page);
    await page.keyboard.press('Escape');
    await expect(comparePage(page)).toBeHidden();

    await openCompare(page);
    // Item 26 / Compare body: When it works, then a sticky Add to calendar.
    await expect(comparePage(page).getByRole('heading', { name: 'When it works' })).toBeVisible();
    await expect(comparePage(page).getByTestId('add-to-calendar-btn')).toBeVisible();
    await expect(comparePage(page).getByTestId('date-chip')).toBeVisible();
    const sticky = await comparePage(page)
      .getByTestId('add-to-calendar')
      .evaluate((el) => ({
        pos: getComputedStyle(el).position,
        bottom: getComputedStyle(el).bottom,
      }));
    expect(sticky.pos).toBe('sticky');
    expect(sticky.bottom).toBe('0px');
    // The date chip in the top bar is the same chip as on the map.
    await expect(comparePage(page).getByTestId('date-chip')).toHaveText('Today');
  });

  test('item 25: ten zones scroll the page and keep every row the same height', async ({
    page,
  }) => {
    await page.goto(MANY);
    await openCompare(page);
    const rows = comparePage(page).locator('[data-zone-row]');
    await expect(rows).toHaveCount(10);
    const heights = await rows.evaluateAll((els) =>
      els.map((el) => Math.round(el.getBoundingClientRect().height)),
    );
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(1);
    const scroll = await comparePage(page)
      .locator('.tf-fd-in')
      .evaluate((el) => ({
        scrollable: el.scrollHeight > el.clientHeight,
        overflow: getComputedStyle(el).overflowY,
      }));
    expect(scroll.scrollable).toBe(true);
    expect(scroll.overflow).toBe('auto');
  });

  test('the Compare button is greyed out below two zones (item 26)', async ({ page }) => {
    await page.goto('/app?zones=Asia/Kolkata&date=2026-12-07');
    const button = page.getByTestId('compare-zones-btn');
    await expect(button).toBeDisabled();
    await expect(button).toHaveText('Compare time zones');
    await expect(comparePage(page)).toHaveCount(0);
  });
});
