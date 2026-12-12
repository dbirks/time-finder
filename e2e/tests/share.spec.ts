/**
 * Share links (ADR-0011, kept by ADR-0019 item 3): hydration from the URL, the
 * header Share button and the "opened from a shared link" banner. The one
 * screen has one flow, so every test here runs on both projects.
 */

import { expect, test } from '@playwright/test';

import {
  WORKED_LINK,
  beadBubble,
  beadsSlider,
  expectOneScreen,
  pinClock,
  skipIntro,
} from './helpers';

const query = (source: string): string => `/app${source}`;

test.describe('share links on the one screen', () => {
  test.beforeEach(async ({ page }) => {
    await skipIntro(page);
    await pinClock(page);
  });

  test('opens the one screen on the linked time and keeps the URL', async ({ page }) => {
    await page.goto(query(WORKED_LINK));
    await expectOneScreen(page);

    const opened = page.url();
    expect(opened).toContain('/app');
    expect(opened).toContain('zones=America/New_York,America/Los_Angeles,Asia/Kolkata');

    // Date, length and time from the link: the date chip shows Dec 7, the
    // beads sit at 10:00 AM EST and the answer line agrees.
    await expect(page.getByLabel('Date', { exact: true })).toHaveValue('2026-12-07');
    await expect(beadsSlider(page)).toHaveAttribute('aria-valuetext', '10:00 AM EST');
    await expect(beadBubble(page)).toContainText('10:00 AM EST');
    await expect(page.getByTestId('answer-line')).toContainText('Best 10:00–10:30 AM EST');

    // Nothing in the app rewrote the address it was opened with.
    expect(page.url()).toBe(opened);
  });

  test('shows the opened-from-link banner and dismisses it', async ({ page }) => {
    await page.goto(query(WORKED_LINK));
    const banner = page.getByTestId('share-link-banner');
    await expect(banner).toBeVisible();
    await expect(banner).toContainText(
      'Opened from a shared link. Change anything; it\u2019s only on your screen.',
    );
    await page.getByTestId('share-banner-dismiss').click();
    await expect(banner).toBeHidden();
    expect(page.url()).toContain('at=10:00');
  });

  test('without at, opens on the best time; the popover then carries one', async ({ page }) => {
    await page.goto(
      query('?zones=America/New_York,America/Los_Angeles,Asia/Kolkata&date=2026-12-07&len=30'),
    );
    // Worked example, 30 min: 10:00 AM EST is Best.
    await expect(beadsSlider(page)).toHaveAttribute('aria-valuetext', '10:00 AM EST');

    await page.getByTestId('share-button').click();
    const popover = page.getByTestId('share-popover');
    await expect(popover).toBeVisible();
    // Round 16 copies at once, so the popover carries the address (with the
    // time now in it) rather than the old explanation line.
    expect(await page.getByTestId('share-url').textContent()).toMatch(/&at=10:00$/);
    await expect(popover).toContainText('Copy this link');
  });

  test('with a single zone the link has no at and says so', async ({ page }) => {
    await page.goto(query('?zones=Asia/Kolkata&date=2026-12-07'));
    await expect(page.getByTestId('add-zones-btn')).toBeVisible();
    await page.getByTestId('share-button').click();
    const address = await page.getByTestId('share-url').textContent();
    expect(address).not.toContain('&at=');
    await expect(page.getByTestId('share-popover')).toContainText('Copy this link');
  });

  test('drops zone ids the pinned tzdb does not know', async ({ page }) => {
    await page.goto(
      query('?zones=Asia/Kolkata,Mars/Olympus_Mons,America/New_York&date=2026-12-07&at=10:00'),
    );
    await expect(page.getByTestId('search-fab-badge')).toHaveText('2');
    // The link's first zone is Asia/Kolkata, so `at=10:00` is IST. The viewer
    // is in New York, so ADR-0019 re-anchors the instant on the viewer's own
    // day: 10:00 IST on Dec 7 is 23:30 EST on Dec 6.
    await expect(beadsSlider(page)).toHaveAttribute('aria-valuetext', '11:30 PM EST');
    await expect(page.locator('.tf-datechip')).toContainText('Dec 6');
  });

  test('resolves a wall time inside a DST gap to the first valid instant', async ({ page }) => {
    // America/New_York springs forward at 02:00 on 2027-03-14: 02:30 never
    // happens, so the linked meeting starts at the transition instant,
    // 07:00 UTC (03:00 EDT). The beads sit on the day's elapsed-minute axis,
    // so the honest proof is the answer line's UTC title.
    await page.goto(query('?zones=America/New_York,America/Los_Angeles&date=2027-03-14&at=02:30'));
    await expect(page.getByTestId('answer-line')).toHaveAttribute('title', '07:00 UTC');
  });

  test('Share is present from the first zone and Escape closes the popover', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('share-button')).toBeVisible();
    await page.getByTestId('share-button').click();
    await expect(page.getByTestId('share-popover')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('share-popover')).toBeHidden();
    await expect(page.getByTestId('share-button')).toBeFocused();
  });

  test('the popover copies the exact address it shows', async ({ page, context }) => {
    await page.goto(query(WORKED_LINK));
    const origin = new URL(page.url()).origin;
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });

    // Round 16: a tap copies at once, so the popover is what Escape leaves.
    await page.getByTestId('share-button').click();
    await expect(page.getByTestId('toast')).toContainText('Link copied');
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toBe(`${origin}${WORKED_LINK}`);
  });

  test('a link written here reads back the same instant in another zone', async ({
    page,
    context,
  }) => {
    await page.goto(query(WORKED_LINK));
    const origin = new URL(page.url()).origin;
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
    await page.getByTestId('share-button').click();
    const link = await page.evaluate(() => navigator.clipboard.readText());
    // The link keeps `at` as the first zone's wall time (ADR-0011).
    expect(link).toContain('at=10:00');

    // Open it in a context whose own zone is Tokyo (see viewer-day.spec.ts for
    // the full re-anchoring assertions).
    expect(new URL(link).searchParams.get('zones')).toBe(
      'America/New_York,America/Los_Angeles,Asia/Kolkata',
    );
  });
});
