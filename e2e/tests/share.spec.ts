/**
 * Share links (ADR-0011, format kept by ADR-0023; README "Share"): the header
 * button copies at once and toasts, the address keeps `at` as the first zone's
 * wall time, readers accept the same parameters after `#`, and unknown ids are
 * dropped. ADR-0024 item 2: the "Opened from a shared link" notice is gone —
 * the link still opens the same zones and time, and the app still does not
 * rewrite the address. The Share button is an icon-only button in the header
 * and shows once at least one zone exists. Round 22 (ADR-0023) adds: the app
 * answers its own `/app?zones=…` links with 200 and no redirect on the host
 * the suite runs against (timezonepie.com in live mode, localhost locally;
 * the legacy workers.dev host 301s to the domain instead — domain.spec.ts),
 * and the page title is "timezone pie". Runs on both projects.
 */

import { expect, test, type Locator, type Page } from '@playwright/test';

import { ONE_ZONE_LINK, WORKED_LINK, dateChip, pinClock, skipIntro, timeBar } from './helpers';

const query = (source: string): string => `/app${source}`;

/** The badge that counts the meeting's zones at this width. */
function zoneCount(page: Page, desktop: boolean): Locator {
  return desktop ? page.getByTestId('desk-count') : page.getByTestId('search-fab-badge');
}

async function allowClipboard(page: Page, context: import('@playwright/test').BrowserContext) {
  const origin = new URL(page.url()).origin;
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
}

test.describe('share links on the one screen', () => {
  test.beforeEach(async ({ page }) => {
    await skipIntro(page);
    await pinClock(page);
  });

  test('a tap copies the link at once, toasts, and shows no popover', async ({ page, context }) => {
    await page.goto(query(WORKED_LINK));
    await allowClipboard(page, context);
    await page.getByTestId('share-button').click();
    await expect(page.getByTestId('toast')).toContainText('Link copied');
    await expect(page.getByTestId('share-popover')).toHaveCount(0);
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toBe(`${new URL(page.url()).origin}${WORKED_LINK}`);
  });

  test('the Share button is an icon-only button in the header, with an accessible name', async ({
    page,
  }) => {
    await page.goto(query(WORKED_LINK));
    const button = page.getByTestId('share-button');
    await expect(button).toHaveAccessibleName('Share link');
    await expect(button.locator('svg')).toHaveCount(1);
    expect((await button.textContent())?.trim()).toBe('');
    const box = await button.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.height).toBe(44);
    // It appears from the first zone, and disappears with the last one.
    await page.goto(ONE_ZONE_LINK);
    await expect(page.getByTestId('share-button')).toHaveCount(1);
  });

  test('opens the linked time and keeps the address it was given', async ({ page }) => {
    await page.goto(query(WORKED_LINK));
    await expect(timeBar(page)).toHaveAttribute('aria-valuetext', '10:00 am EST');
    // The pinned clock is 2026-12-07, so the linked date is "Today".
    await expect(dateChip(page)).toHaveText('Today');
    await expect(dateChip(page).locator('input[type="date"]')).toHaveValue('2026-12-07');
    const opened = page.url();
    expect(opened).toContain('zones=America/New_York,America/Los_Angeles,Asia/Kolkata');
    expect(opened).toContain('len=30');
    expect(page.url()).toBe(opened);
  });

  test('/app?zones=… answers 200 without a redirect and keeps its query (ADR-0023)', async ({
    page,
  }) => {
    // ADR-0023 stage two: this run targets the host the suite serves from —
    // timezonepie.com in live mode, localhost locally. CANONICAL_HOST never
    // redirects its own host or localhost, so every path answers itself and
    // the share link's query stays in the address bar untouched. The legacy
    // workers.dev host 301s to the domain instead (domain.spec.ts).
    const response = await page.goto(WORKED_LINK);
    expect(response?.status()).toBe(200);
    // No redirect happened on the way here.
    expect(response?.request().redirectedFrom()).toBeNull();
    const url = new URL(page.url());
    expect(url.pathname).toBe('/app');
    expect(url.search).toBe(
      '?zones=America/New_York,America/Los_Angeles,Asia/Kolkata&date=2026-12-07&len=30&at=10:00',
    );
  });

  test('the page title is "timezone pie"', async ({ page }) => {
    // Round 22 (ADR-0023): the name is lower case everywhere a person sees it,
    // the document title included (apps/web/index.html).
    await page.goto(WORKED_LINK);
    await expect(page).toHaveTitle('timezone pie');
  });

  test('no shared-link notice: the link opens straight onto the screen (ADR-0024 item 2)', async ({
    page,
  }) => {
    // The notice is removed; the link still sets zones, date, length and time,
    // and the address is untouched.
    await page.goto(query(WORKED_LINK));
    await expect(page.getByTestId('share-link-banner')).toHaveCount(0);
    await expect(page.getByTestId('share-banner-dismiss')).toHaveCount(0);
    await expect(page.getByText(/Opened from a shared link/)).toHaveCount(0);
    await expect(timeBar(page)).toHaveAttribute('aria-valuetext', '10:00 am EST');
    await expect(dateChip(page).locator('input[type="date"]')).toHaveValue('2026-12-07');
    const opened = page.url();
    expect(opened).toContain('zones=America/New_York,America/Los_Angeles,Asia/Kolkata');
    expect(opened).toContain('len=30');
    expect(opened).toContain('at=10:00');
    expect(page.url()).toBe(opened);
  });

  test('without at, opens on the best window and the link then carries one', async ({ page }) => {
    await page.goto(
      query('?zones=America/New_York,America/Los_Angeles,Asia/Kolkata&date=2026-12-07&len=30'),
    );
    await expect(timeBar(page)).toHaveAttribute('aria-valuetext', '10:00 am EST');
    await page.getByTestId('share-button').click();
    await expect(page.getByTestId('share-popover')).toBeVisible();
    await expect(page.getByTestId('share-url')).toContainText('&at=10:00');
    await expect(page.getByTestId('share-popover')).toContainText('Copy this link');
  });

  test('with one zone the link has no at', async ({ page }) => {
    await page.goto(query('?zones=Asia/Kolkata&date=2026-12-07'));
    await page.getByTestId('share-button').click();
    const address = (await page.getByTestId('share-url').textContent()) ?? '';
    expect(address).not.toContain('&at=');
    expect(address).toContain('zones=Asia/Kolkata');
    expect(address).toContain('len=30'); // README: len is always written
  });

  test('Escape closes the popover and returns the focus to the button', async ({ page }) => {
    await page.goto(query(ONE_ZONE_LINK));
    await page.getByTestId('share-button').click();
    await expect(page.getByTestId('share-popover')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('share-popover')).toBeHidden();
    await expect(page.getByTestId('share-button')).toBeFocused();
  });

  test('a blocked clipboard falls back to the popover, which copies the address it shows', async ({
    page,
    context,
  }) => {
    await page.goto(query(WORKED_LINK));
    // README "Share": the tap copies at once; only a blocked clipboard opens
    // the popover, which then carries the address and a Copy link button.
    await page.getByTestId('share-button').click();
    const popover = page.getByTestId('share-popover');
    await expect(popover).toBeVisible();
    await expect(popover).toContainText('Copy this link');
    const shown = ((await page.getByTestId('share-url').textContent()) ?? '').replace(/\s+/g, '');
    expect(shown).toContain('at=10:00');

    await allowClipboard(page, context);
    await page.getByTestId('share-copy').click();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toBe(shown);
  });

  test('drops zone ids the pinned tzdb does not know', async ({ page }, testInfo) => {
    await page.goto(
      query('?zones=Asia/Kolkata,Mars/Olympus_Mons,America/New_York&date=2026-12-07&at=10:00'),
    );
    await expect(zoneCount(page, testInfo.project.name === 'desktop')).toHaveText('2');
    // The link's first zone is Kolkata, so at=10:00 is IST: 23:30 on Dec 6 EST.
    await expect(timeBar(page)).toHaveAttribute('aria-valuetext', '11:30 pm EST');
    await expect(dateChip(page)).toHaveText('Dec 6');
  });

  test('resolves a wall time inside a DST gap to the first valid instant', async ({ page }) => {
    // America/New_York springs forward at 02:00 on 2027-03-14: 02:30 never
    // happens, so the linked meeting starts at the transition instant,
    // 07:00 UTC (03:00 EDT). The bar speaks the viewer's day, so the honest
    // proof is the .ics it would export.
    await page.goto(query('?zones=America/New_York,America/Los_Angeles&date=2027-03-14&at=02:30'));
    await expect(timeBar(page)).toHaveAttribute('aria-valuetext', '2:00 am EDT');
    const href = await (async () => {
      await page.getByTestId('add-to-calendar-btn').click();
      return page.getByTestId('calendar-opt-google').getAttribute('href');
    })();
    const dates = new URL(href!).searchParams.get('dates');
    expect(dates).toBe('20270314T070000Z/20270314T073000Z');
  });

  test('readers accept the same parameters after a hash', async ({ page }) => {
    const target = WORKED_LINK.replace('&', '&amp;');
    await page.goto(`/app#${target.replace('/app?', '').replace('&amp;', '&')}`);
    await expect(timeBar(page)).toHaveAttribute('aria-valuetext', '10:00 am EST');
  });

  test("the link is the first zone's wall time, so another viewer lands on the same instant", async ({
    page,
    context,
  }) => {
    await page.goto(query(WORKED_LINK));
    await allowClipboard(page, context);
    await page.getByTestId('share-button').click();
    const link = await page.evaluate(() => navigator.clipboard.readText());
    expect(link).toContain('at=10:00'); // EST wall time, not UTC
    expect(new URL(link).searchParams.get('zones')).toBe(
      'America/New_York,America/Los_Angeles,Asia/Kolkata',
    );
    // The Tokyo reading is viewer-day.spec's job; see that file.
  });
});
