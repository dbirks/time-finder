/**
 * The time bar (ADR-0022 item 2, README "The time bar"): 25 beads on the
 * viewer's day, a bubble whose only words are Best / OK / Least bad, a grey
 * "now" word that shows on today's date only and fades under the ball, a
 * 10-minute snap onto now and a 15-minute snap elsewhere, and brackets as the
 * only Best/OK marking. Runs on both projects.
 */

import { expect, test, type Page } from '@playwright/test';

import {
  LEAST_BAD_LINK,
  NOW_07,
  ONE_ZONE_LINK,
  WORKED_LINK,
  addZoneFromSearch,
  clickTimeBarAtMinute,
  dateChip,
  picker,
  pinClock,
  skipIntro,
  timeBar,
  timeBarBubble,
  timeBarMinute,
} from './helpers';

const nowWord = (page: Page) => page.locator('.tf-beads__now-word');

/** The bracket paths and their labels, in bar order. */
async function brackets(
  page: Page,
): Promise<{ kind: string; dash: string | null; label: string }[]> {
  return page.locator('.tf-beads__bracket-group').evaluateAll((groups) =>
    groups.map((g) => {
      const path = g.querySelector('.tf-beads__bracket')!;
      const text = g.querySelector('.tf-beads__bracket-text')!;
      return {
        kind: (path.getAttribute('class') ?? '').replace(/.*--/, ''),
        dash: path.getAttribute('stroke-dasharray'),
        label: text.textContent ?? '',
      };
    }),
  );
}

test.describe('the time bar', () => {
  test('the worked example: a rated bubble, a solid Best and a dotted OK bracket', async ({
    page,
  }) => {
    await skipIntro(page);
    await pinClock(page);
    await page.goto(WORKED_LINK);

    await expect(timeBar(page)).toHaveAttribute('aria-valuetext', '10:00 AM EST');
    await expect(timeBarBubble(page)).toHaveText('10:00 AM EST · Best');
    // README "Bubble": 206 units wide when rated.
    await expect(page.locator('.tf-beads__bubble')).toHaveAttribute('width', '206');
    // Fixed drawing: 25 beads, viewBox 362 × 110, hour labels present.
    await expect(page.locator('.tf-beads__bead')).toHaveCount(25);
    await expect(timeBar(page)).toHaveAttribute('viewBox', '0 0 362 110');
    // Round 22 item 5: AM and PM are always spelled out — "12 AM", "6 AM",
    // "noon", "6 PM", "12 AM" — and the bold hour under the ball reads
    // "10 AM". The fixed labels within 2 hours of it hide, so "noon" is gone
    // at 10:00.
    await expect(page.locator('.tf-beads__label')).toHaveText(['12 AM', '6 AM', '6 PM', '12 AM']);
    await expect(page.locator('.tf-beads__label--strong')).toHaveText('10 AM');
    await expect(timeBar(page)).toHaveAttribute('aria-label', /midnight to midnight EST/);
    await expect(timeBar(page)).toHaveAttribute('aria-valuemin', '0');
    await expect(timeBar(page)).toHaveAttribute('aria-valuemax', '1410');
    await expect(timeBar(page)).toHaveAttribute('role', 'slider');

    const marks = await brackets(page);
    expect(marks.map((m) => m.label)).toEqual(['Best', 'OK']);
    expect(marks[0]?.kind).toBe('best');
    expect(marks[0]?.dash).toBeNull(); // Best is solid
    expect(marks[1]?.kind).toBe('ok');
    expect(marks[1]?.dash).toBe('0.1 5'); // OK is dotted
  });

  test('"now" is a grey word above a pointer, on today\'s date only', async ({ page }) => {
    await skipIntro(page);
    await pinClock(page);
    await page.goto(WORKED_LINK);

    const marker = page.getByTestId('beads-now');
    await expect(marker).toHaveAttribute('visibility', 'visible');
    await expect(nowWord(page)).toHaveText('now');
    // Item 5: the word fades out while the ball is within 26 units of it.
    await expect(nowWord(page)).toHaveCSS('opacity', '0');
    // A date that is not today hides the marker and the snap with it.
    await dateChip(page).locator('input[type="date"]').fill('2026-12-14');
    await expect(marker).toHaveAttribute('visibility', 'hidden');
    // The chosen minute survived the date change (only the day moved).
    expect(await timeBarMinute(page)).toBe(600);

    // Back to today: the word is legible once the ball moves away from it.
    await dateChip(page).locator('input[type="date"]').fill('2026-12-07');
    await clickTimeBarAtMinute(page, 800);
    await expect(timeBar(page)).toHaveAttribute('aria-valuenow', '795');
    await expect(nowWord(page)).toHaveCSS('opacity', '1');
  });

  test('a drag within 10 minutes of now snaps onto now exactly', async ({ page }) => {
    await skipIntro(page);
    await pinClock(page, NOW_07); // 10:07 AM EST: off the 15-minute grid.
    await page.goto(WORKED_LINK);

    await clickTimeBarAtMinute(page, 612); // 5 min after now
    expect(await timeBarMinute(page)).toBe(607);
    await expect(timeBarBubble(page)).toHaveText('10:07 AM EST · Best');

    await clickTimeBarAtMinute(page, 600); // 7 min before now
    expect(await timeBarMinute(page)).toBe(607);

    // Elsewhere the bar snaps to the 15-minute grid, not to now.
    await clickTimeBarAtMinute(page, 635);
    expect(await timeBarMinute(page)).toBe(630);
    await clickTimeBarAtMinute(page, 728);
    expect(await timeBarMinute(page)).toBe(735); // 15-minute rounding, no snap to now
  });

  test('the bubble words are only Best, OK or Least bad', async ({ page }) => {
    await skipIntro(page);
    await pinClock(page);
    await page.goto(WORKED_LINK);

    // Best at 10:00, OK at 20:30, nothing at 03:00 (nobody is rated there).
    await expect(timeBarBubble(page)).toHaveText('10:00 AM EST · Best');
    await clickTimeBarAtMinute(page, 1230);
    await expect(timeBarBubble(page)).toHaveText('8:30 PM EST · OK');
    await clickTimeBarAtMinute(page, 180);
    await expect(timeBarBubble(page)).toHaveText('3:00 AM EST');
    // The words come from the drawing, and nothing else ever appears there.
    const text = (await timeBarBubble(page).textContent()) ?? '';
    expect(text).toMatch(/^(\d{1,2}(:\d{2})? [AP]M EST)( · (Best|OK|Least bad))?$/);
    expect(text).not.toMatch(/asleep|too early|too late/i);
  });

  test('with one zone the bar is unrated: the bubble is 146 units and time-only', async ({
    page,
  }) => {
    await skipIntro(page);
    await pinClock(page);
    await page.goto(ONE_ZONE_LINK);
    await expect(page.locator('.tf-beads__bubble')).toHaveAttribute('width', '146');
    await expect(timeBarBubble(page)).toHaveText('10:00 AM EST');
    // No brackets before the second zone, and the drawing height does not move.
    await expect(page.getByTestId('beads-marks')).toHaveCount(0);
    const box = (await timeBar(page).boundingBox())!;
    // Adding the second zone changes content, not layout (item 8). At phone
    // width the search box lives inside the picker overlay, so open that first.
    const searchFab = page.getByTestId('search-fab');
    if ((await searchFab.count()) > 0) {
      await searchFab.click();
      await expect(picker(page)).toBeVisible();
    }
    await addZoneFromSearch(page, 'pst', /Pacific Standard Time/);
    if (await page.getByTestId('zone-picker-done').count()) {
      await page.getByTestId('zone-picker-done').click();
    }
    const after = (await timeBar(page).boundingBox())!;
    expect(Math.abs(after.y - box.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(after.height - box.height)).toBeLessThanOrEqual(1);
    await expect(page.getByTestId('beads-marks')).toHaveCount(1);
  });

  test('"Least bad" brackets when nothing is Best or OK', async ({ page }) => {
    await skipIntro(page);
    await pinClock(page);
    await page.goto(LEAST_BAD_LINK);

    const marks = await brackets(page);
    expect(marks.length).toBeGreaterThan(0);
    for (const mark of marks) {
      expect(mark.kind).toBe('least-bad');
      expect(mark.label).toBe('Least bad');
      expect(mark.dash).toBe('0.1 5'); // dotted, like OK, but grey
    }
    await expect(page.locator('.tf-beads__bracket-text--least-bad').first()).toBeVisible();
    await expect(timeBarBubble(page)).not.toContainText('Least bad'); // 3:00 PM is not one
    // The bubble gains the word near a least-bad start; the list of them is the
    // desktop panel's bag on desk and the Compare page on phone.
    const deskBag = page.getByTestId('desk-best');
    if ((await deskBag.count()) > 0) {
      await expect(deskBag.getByRole('heading', { name: 'Least bad times' })).toBeVisible();
      await deskBag
        .getByRole('button', { name: /Around/ })
        .first()
        .click();
    } else {
      await page.getByTestId('compare-zones-btn').click();
      const page_ = page.getByTestId('compare-zones');
      await expect(page_).toBeVisible();
      await expect(page_.getByRole('heading', { name: 'Least bad times' })).toBeVisible();
      await page_
        .getByRole('button', { name: /Around/ })
        .first()
        .click();
    }
    await expect(timeBarBubble(page)).toContainText('· Least bad');
  });

  test('the keyboard steps 15 minutes, Shift an hour, Home and End the ends', async ({ page }) => {
    await skipIntro(page);
    await pinClock(page);
    await page.goto(WORKED_LINK);
    const slider = timeBar(page);
    await slider.focus();
    await slider.press('ArrowRight');
    expect(await timeBarMinute(page)).toBe(615);
    await slider.press('ArrowLeft');
    await slider.press('ArrowLeft');
    expect(await timeBarMinute(page)).toBe(585);
    await slider.press('Shift+ArrowUp');
    expect(await timeBarMinute(page)).toBe(645);
    await slider.press('Home');
    expect(await timeBarMinute(page)).toBe(0);
    await slider.press('End');
    expect(await timeBarMinute(page)).toBe(1410);
    await expect(timeBarBubble(page)).toHaveText('11:30 PM EST');
    // The keyboard never snaps to now, even on today's date.
    await slider.press('ArrowLeft');
    expect(await timeBarMinute(page)).toBe(1395);
  });
});
