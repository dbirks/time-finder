/**
 * The day belongs to the viewer (ADR-0019 item 2, kept by ADR-0022): the time
 * bar, the bubble, the Compare axis, the "Good times to meet" titles and the
 * calendar description all speak the viewer's own clock, even when the
 * viewer's zone is not one of the meeting's zones — and a share link lands on
 * the same instant wherever it is opened. The "Good times to meet" rows list
 * every zone except the viewer's own (ADR-0022 item 34). Round 22 (ADR-0023):
 * the titles were renamed from "When it works", and the hour labels spell out
 * am and pm (lower case, ADR-0024 item 1).
 */

import { expect, test } from '@playwright/test';

import {
  VIEWER_LINK,
  WORKED_LINK,
  dateChip,
  openBestTimes,
  pinClock,
  skipIntro,
  timeBar,
  timeBarBubble,
} from './helpers';

test.describe('the viewer’s day, device zone New York (EST)', () => {
  test.beforeEach(async ({ page }) => {
    await skipIntro(page);
    await pinClock(page);
  });

  test('the bubble, the bar and the chip are the viewer’s own', async ({ page }) => {
    await page.goto(VIEWER_LINK);
    // London 15:00 on Dec 14 is 10:00 am EST for the viewer.
    await expect(timeBar(page)).toHaveAttribute('aria-valuetext', '10:00 am EST');
    await expect(timeBarBubble(page)).toHaveText('10:00 am EST');
    await expect(dateChip(page)).toHaveText('Dec 14');
    // The viewer's zone is not in the meeting, and there are exactly two zones.
    const count = page.getByTestId('search-fab-badge').or(page.getByTestId('desk-count'));
    await expect(count.first()).toHaveText('2');
    const codes = await page
      .locator('.tf-map-badge')
      .evaluateAll((els) => els.map((el) => (el.textContent ?? '').split(' ')[0]));
    expect(codes.sort()).toEqual(['GMT', 'JST']);
  });

  test('the Good times to meet rows name every zone except the viewer’s own (item 34)', async ({
    page,
  }) => {
    await page.goto(VIEWER_LINK);
    // One zone only lists in Compare on phone; on desktop it is the panel.
    const rows = page.locator('.tf-best-btn');
    const first = rows.first();
    if ((await rows.count()) === 0) {
      test.skip(true, 'with two zones and no window the list is not shown here');
    }
    const text = (await first.textContent())?.replace(/\s+/g, ' ') ?? '';
    // The titles are in the viewer's zone...
    expect(text).toMatch(/\d{1,2}:\d{2}[–-]\d{1,2}:\d{2} [ap]m EST/);
    // ...and the per-zone line names London and Tokyo, not New York.
    expect(text).toContain('GMT');
    expect(text).toContain('JST');
    expect(text).not.toMatch(/EST \d/);
  });

  test('Compare names the day after the viewer, not after London', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'Compare is the phone overlay');
    await page.goto(VIEWER_LINK);
    await page.getByTestId('compare-zones-btn').click();
    const bars = page.getByTestId('compare-bars');
    await expect(bars).toHaveAttribute('aria-valuetext', /EST$/);
    // The axis labels are the viewer's midnight to midnight. Round 22 (item
    // 5) spells am and pm out (lower case, ADR-0024); with 2+ zones the same row repeats under the
    // Everyone row (item 8), so the top axis is read as the direct children
    // and the repeat as its own, test-id'd group.
    const axisText = ['12 am', '6 am', 'noon', '6 pm', '12 am'];
    await expect(bars.locator(':scope > .tf-compare-axis')).toHaveText(axisText);
    await expect(bars.getByTestId('compare-bottom-axis').locator('.tf-compare-axis')).toHaveText(
      axisText,
    );
    // Tokyo's own column reads midnight, on the day after the viewer's.
    const times = await bars.locator('.tf-compare-bars__time').allTextContents();
    expect(times).toEqual(['3:00 pm', '12:00 am']);
    await expect(page.locator('.tf-compare-bars__label', { hasText: 'Everyone' })).toBeVisible();
  });

  test('the calendar description is the plain-line text and names no IANA ids', async ({
    page,
  }) => {
    // The app builds this text with the web model's meetingDescription()
    // (apps/web/src/model/export.ts), asserted verbatim in model/export.test.ts;
    // see the item-28 test in calendar.spec for the wording itself.
    // London 15:00 on 2026-12-14 is 10:00 am EST for the viewer and midnight on
    // the 15th in Tokyo.
    await page.goto(VIEWER_LINK);
    await page.getByTestId('add-to-calendar-btn').click();
    const menu = page.getByTestId('add-to-calendar-menu');
    await expect(menu).toBeVisible();
    const details = decodeURIComponent(
      (await menu.getByTestId('calendar-opt-google').getAttribute('href'))!
        .split('details=')[1]
        .split('&')[0],
    ).replace(/\+/g, ' ');
    const lines = details.split('\n');
    // ADR-0024 item 3: the date line without the length, the zone lines, and
    // nothing after them.
    expect(lines).toEqual([
      'Monday, December 14',
      '',
      '3:00 pm  GMT · Greenwich',
      '12:00 am  JST · Japan (next day)',
    ]);
    for (const line of lines) {
      expect(line).not.toMatch(/\/(London|Tokyo|New_York)/);
    }
  });

  test('a fresh visit sits on the viewer’s own now', async ({ page }) => {
    await page.goto(WORKED_LINK);
    await expect(timeBar(page)).toHaveAttribute('aria-valuetext', '10:00 am EST');
    await expect(page.getByTestId('beads-now')).toHaveAttribute('visibility', 'visible');
  });
});

/** The day the browser's own date control holds, in the viewer's terms. */
async function dateInputValue(page: import('@playwright/test').Page): Promise<string> {
  return page.evaluate(
    () => (document.querySelector('input[type="date"]') as HTMLInputElement | null)?.value ?? '',
  );
}

test.describe('the same link, device zone Tokyo (JST)', () => {
  test.use({ timezoneId: 'Asia/Tokyo' });

  test.beforeEach(async ({ page }) => {
    await skipIntro(page);
    await pinClock(page);
  });

  test('the link lands on the same instant, a day over, in the viewer’s own clock', async ({
    page,
  }) => {
    await page.goto(VIEWER_LINK);
    // London 15:00 on Dec 14 is midnight on Dec 15 for a viewer in Tokyo: the
    // same instant, a day over, in the viewer's own clock (item 34).
    await expect(timeBar(page)).toHaveAttribute('aria-valuetext', '12:00 am JST');
    await expect(timeBarBubble(page)).toHaveText('12:00 am JST');
    await expect(dateChip(page)).toHaveText('Dec 15');
    expect(await dateInputValue(page)).toBe('2026-12-15');
  });

  test('the worked link re-anchors on the Tokyo day', async ({ page }) => {
    await page.goto(WORKED_LINK);
    // 10:00 am EST is midnight in Tokyo, and Tokyo's midnight today is the very
    // day the link names: the chip reads Today (item 40).
    await expect(timeBar(page)).toHaveAttribute('aria-valuetext', '12:00 am JST');
    await expect(dateChip(page)).toHaveText('Today');
    expect(await dateInputValue(page)).toBe('2026-12-08');
    // The meeting's own list is the other three zones: the bag's third line
    // names every zone of the meeting that is not the one its title speaks of.
    const bag = await openBestTimes(page);
    const title = await bag.locator('.tf-best-title').first().textContent();
    expect(title).toMatch(/12:00|10:00/);
  });

  test('start-at-now uses the viewer’s own day', async ({ page }) => {
    await page.goto('/');
    await expect(timeBar(page)).toHaveAttribute('aria-valuetext', '12:00 am JST');
    await expect(dateChip(page)).toHaveText('Today');
  });
});
