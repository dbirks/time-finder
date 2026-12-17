/**
 * The one screen after ADR-0022: one screen, no scrolling, and nothing left of
 * the parts the final design removed (the answer line, night shading, rim
 * hours, the sky ring, the Now chip, the hover tooltip, Quick add). Runs on
 * both projects; the two desktop/phone-only extras are guarded below.
 */

import { expect, test } from '@playwright/test';

import {
  WORKED_LINK,
  comparePage,
  dateChip,
  expectNoPageScroll,
  expectOneScreen,
  openWorkedExample,
  picker,
  pinClock,
  skipIntro,
  statusLine,
  timeBar,
  timeBarBubble,
} from './helpers';

/** Strings the final design removed everywhere; none may appear in the DOM. */
const REMOVED_TEXT = ['Quick add', "someone's asleep", 'Best ›', 'Least bad ›'];

test.describe('the one screen (ADR-0022)', () => {
  test.beforeEach(async ({ page }) => {
    await skipIntro(page);
    await pinClock(page);
  });

  test('worked example: the time bar, the map pills and no console errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(WORKED_LINK);
    await expectOneScreen(page);

    // Item 2: the bubble carries the time and the rating word. ADR-0024
    // item 1: am and pm are lower case everywhere.
    await expect(timeBar(page)).toHaveAttribute('aria-valuetext', '10:00 am EST');
    await expect(timeBarBubble(page)).toHaveText('10:00 am EST · Best');
    // Item 3: brackets are the only marking — one solid Best, one dotted OK.
    await expect(page.locator('.tf-beads__bracket-text', { hasText: 'Best' })).toHaveCount(1);
    await expect(page.locator('.tf-beads__bracket-text', { hasText: 'OK' })).toHaveCount(1);

    // Item 4 / README "Added-zone labels": timed pills, code + local time.
    // Round 22 (item 5) spells am/pm out; ADR-0024 item 1 lower-cases them:
    // "EST 10:00 am", never "EST 10:00a" nor "EST 10:00 AM".
    for (const pill of ['EST 10:00 am', 'PST 7:00 am', 'IST 8:30 pm']) {
      await expect(page.locator('.tf-map-badge', { hasText: pill })).toBeVisible();
    }
    // The map never turns and never shows the removed layers.
    await expect(page.locator('.tf-polar-map > svg')).toHaveAttribute('viewBox', '10 10 780 780');
    await expect(page.locator('.tf-map-rim-hour')).toHaveCount(0);
    await expect(page.locator('.tf-map-hour-label')).toHaveCount(0);
    await expect(page.locator('[class*="night"]')).toHaveCount(0);
    await expect(page.locator('.tf-map-tip')).toHaveCount(0);
    // Item 3: the answer line is gone, and so is every string it used to say.
    await expect(page.getByTestId('answer-line')).toHaveCount(0);
    for (const text of REMOVED_TEXT) {
      await expect(page.locator(`text="${text}"`)).toHaveCount(0);
    }
    // Item 5: no Now chip — "now" is a plain word in the drawing, not a control.
    const nowWord = page.getByTestId('beads-now').locator('.tf-beads__now-word');
    await expect(nowWord).toHaveText('now');
    await expect(nowWord).toHaveCSS('font-size', '10.5px');

    // The bar is live: the pill follows the ball and keeps its width.
    await timeBar(page).focus();
    await timeBar(page).press('ArrowRight');
    await expect(timeBar(page)).toHaveAttribute('aria-valuetext', '10:15 am EST');
    await expect(timeBarBubble(page)).toContainText('10:15 am EST');
    await expect(page.locator('.tf-map-badge', { hasText: 'EST 10:15 am' })).toBeVisible();

    await expectNoPageScroll(page);
    expect(errors).toEqual([]);
  });

  test('nothing the removed parts leave behind (night, marks, rim hours)', async ({ page }) => {
    await page.goto('/');
    // The Settings popover (covered in settings.spec) holds no removed control,
    // and no stale stored value changes the screen: seed them all and reload.
    await page.evaluate(() =>
      window.localStorage.setItem(
        'time-finder-map-settings',
        JSON.stringify({
          pole: 'north',
          night: 'off',
          rimHours: true,
          skyRing: true,
          marks: 'band',
        }),
      ),
    );
    await page.reload();
    await expectOneScreen(page);
    await expect(page.locator('.tf-map-rim-hour')).toHaveCount(0);
    await expect(page.locator('.tf-map-hour-label')).toHaveCount(0);
    await expect(page.locator('[class*="night"]')).toHaveCount(0);
    await expect(statusLine(page)).toHaveText('Tap the map or search to add time zones.');
    await expectNoPageScroll(page);
  });

  test('the page never scrolls and the map keeps the room it is given', async ({
    page,
  }, testInfo) => {
    // README "Breakpoints": the document itself never scrolls; the map gets the
    // room between the header and the strip below it. The screen has to be up
    // first, so open the worked example (header, map, status line, time bar).
    await openWorkedExample(page);
    await expectNoPageScroll(page);
    // The map sits below the header and above the time bar, and fills the room
    // it is given: its bottom is where the status line under it ends.
    const hero = (await page.locator('.tf-polar-map--hero').first().boundingBox())!;
    const header = (await page.locator('.tf-header').boundingBox())!;
    const bar = (await timeBar(page).boundingBox())!;
    const status = (await statusLine(page).boundingBox())!;
    expect(hero.y).toBeGreaterThanOrEqual(header.y + header.height - 1);
    expect(bar.y).toBeGreaterThanOrEqual(hero.y + hero.height - 1);
    expect(hero.height).toBeGreaterThan(300);
    expect(hero.y + hero.height).toBeCloseTo(status.y + status.height, 0);
    if (testInfo.project.name === 'phone') {
      // Below 980 px the disc is the screen: everything between the header and
      // the dock that holds the time bar, at least 350 px of it.
      const dock = (await page.locator('.tf-dock2').boundingBox())!;
      expect(hero.y + hero.height).toBeLessThanOrEqual(dock.y + 1);
      expect(hero.height).toBeGreaterThanOrEqual(350);
    }
    // ADR-0024 item 2: the shared-link notice is gone, so there is no banner
    // room to give back — the link opens straight onto the full map.
    await expect(page.getByTestId('share-link-banner')).toHaveCount(0);
    void testInfo;
  });

  test('the date chip sits at the top left of the map area (item 4)', async ({ page }) => {
    await page.goto(WORKED_LINK);
    await expect(dateChip(page)).toBeVisible();
    const chip = (await dateChip(page).boundingBox())!;
    const area = await page
      .locator('.tf-os-pick, .tf-dmapwrap')
      .first()
      .boundingBox()
      .then((b) => b!);
    expect(chip.x).toBeCloseTo(area.x, 0);
    expect(chip.y - area.y).toBeLessThanOrEqual(20);
    await expect(dateChip(page)).toHaveText('Today');
    // README "Date chip": a native date input is stretched over the chip.
    await expect(dateChip(page).locator('input[type="date"]')).toHaveValue('2026-12-07');
  });

  test('no AM or PM in any visible text (ADR-0024 item 1)', async ({ page }, testInfo) => {
    // The main screen: the bar's bubble and labels, the map pills, the
    // bracket texts — all lower case.
    await page.goto(WORKED_LINK);
    await expectOneScreen(page);
    const visible = async (): Promise<string> => page.evaluate(() => document.body.innerText);
    expect(await visible()).not.toMatch(/\b(AM|PM)\b/);

    // The Compare surface: the phone's full-screen page, the desk panel's bars.
    if (testInfo.project.name === 'phone') {
      await page.getByTestId('compare-zones-btn').click();
      await expect(comparePage(page)).toBeVisible();
      await page.waitForTimeout(450);
    }
    expect(await visible()).not.toMatch(/\b(AM|PM)\b/);

    // The calendar menu: the five rows and their subtitles. On phone the
    // Compare page is open and carries its own copy of the button.
    const calBtn =
      testInfo.project.name === 'phone'
        ? comparePage(page).getByTestId('add-to-calendar-btn')
        : page.getByTestId('add-to-calendar-btn');
    await calBtn.click();
    await expect(page.getByTestId('add-to-calendar-menu')).toBeVisible();
    expect(await visible()).not.toMatch(/\b(AM|PM)\b/);
  });

  test('a shared link keeps the URL and the picker reflects the zones', async ({
    page,
  }, testInfo) => {
    await page.goto(WORKED_LINK);
    const opened = page.url();
    expect(opened).toContain('zones=America/New_York,America/Los_Angeles,Asia/Kolkata');
    expect(page.url()).toBe(opened);
    // ADR-0024 item 2: no "Opened from a shared link" notice anywhere.
    await expect(page.getByTestId('share-link-banner')).toHaveCount(0);

    if (testInfo.project.name === 'phone') {
      await page.getByTestId('search-fab').click();
      await expect(picker(page)).toBeVisible();
      await expect(picker(page).getByTestId('zone-picker-list').getByText('IST')).toBeVisible();
    } else {
      await expect(page.getByTestId('desk-count')).toHaveText('3');
    }
  });
});
