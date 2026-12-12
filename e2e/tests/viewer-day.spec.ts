/**
 * The day belongs to the viewer (ADR-0019 item 2): every "reference" time —
 * the bead bubble, the answer line, the "EST day" label, the calendar summary —
 * is in the device zone, even when the device zone is not one of the meeting's
 * zones, and a share link lands on the same instant wherever it is opened.
 *
 * The worked link is London 15:00 on 2026-12-14 = 15:00 UTC: 10:00 AM EST in
 * New York, 12:00 AM JST on Dec 15 in Tokyo — the same instant, two days.
 */

import { expect, test } from '@playwright/test';

import { beadBubble, beadsSlider, expectOneScreen, pinClock, skipIntro } from './helpers';

const LINK = '/app?zones=Europe/London,Asia/Tokyo&date=2026-12-14&len=30&at=15:00';

test.describe('the viewer’s day, device zone New York (EST)', () => {
  test.beforeEach(async ({ page }) => {
    await skipIntro(page);
    await pinClock(page);
  });

  test('the day, the bubble and the day label are the viewer’s own', async ({ page }) => {
    await page.goto(LINK);
    await expectOneScreen(page);
    await expect(beadsSlider(page)).toHaveAttribute('aria-valuetext', '10:00 AM EST');
    await expect(beadBubble(page)).toContainText('10:00 AM EST');
    // The answer line names the first zone that is asleep (Tokyo, midnight);
    // what matters here is the instant it talks about.
    await expect(page.getByTestId('answer-line')).toHaveAttribute('title', '15:00 UTC');
    await expect(page.locator('.tf-datechip')).toContainText('Dec 14');

    // The viewer's zone is not one of the meeting's zones, and there are still
    // exactly two of them.
    await expect(page.getByTestId('search-fab-badge')).toHaveText('2');

    // Everyone's day names the day after the viewer, not after London.
    await page.getByTestId('everyone-day-btn').click();
    await expect(page.getByTestId('everyone-day').getByText('2 zones · EST day')).toBeVisible();
  });
});

test.describe('the viewer’s day, device zone Tokyo (JST)', () => {
  test.use({ timezoneId: 'Asia/Tokyo' });

  test.beforeEach(async ({ page }) => {
    await skipIntro(page);
    await pinClock(page);
  });

  test('the same link lands on the same instant in the viewer’s own next day', async ({ page }) => {
    await page.goto(LINK);
    await expectOneScreen(page);
    await expect(beadsSlider(page)).toHaveAttribute('aria-valuetext', '12:00 AM JST');
    await expect(beadBubble(page)).toContainText('12:00 AM JST');
    // The same instant as the New York context above, a day over for Tokyo.
    await expect(page.getByTestId('answer-line')).toHaveAttribute('title', '15:00 UTC');
    await expect(page.locator('.tf-datechip')).toContainText('Dec 15');
    await expect(page.getByTestId('everyone-day-btn')).toBeVisible();
  });

  test('start-at-now uses the viewer’s own day', async ({ page }) => {
    // The pinned instant is 2026-12-07T15:00Z = 2026-12-08 00:00 JST, so a
    // fresh visit sits on the viewer's midnight and still calls it "Today".
    await page.goto('/');
    await expectOneScreen(page);
    await expect(beadsSlider(page)).toHaveAttribute('aria-valuetext', '12:00 AM JST');
    await expect(page.locator('.tf-datechip')).toContainText('Today');
  });
});
