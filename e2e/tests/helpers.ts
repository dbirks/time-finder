import { expect, type Locator, type Page } from '@playwright/test';

/** Fixed instant used across all e2e tests: Mon 7 Dec 2026, 15:00 UTC = 10:00 AM EST. */
export const FIXED_TIME = new Date('2026-12-07T15:00:00Z');

/** The worked example as a share link (ADR-0011): NY + LA + Kolkata, 30 min at 10:00. */
export const WORKED_LINK =
  '/app?zones=America/New_York,America/Los_Angeles,Asia/Kolkata&date=2026-12-07&len=30&at=10:00';

/** HTTP-date string for an instant (Date headers have 1 s resolution). */
function httpDateHeader(instant: Date): string {
  return instant.toUTCString();
}

/**
 * Set `tf-intro-seen` before page scripts run so the first-visit intro stays
 * closed (ADR-0018 item 7). Tests that want the intro simply don't call this.
 */
export async function skipIntro(page: Page): Promise<void> {
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem('tf-intro-seen', '1');
    } catch {
      // Ignore storage errors.
    }
  });
}

/**
 * Deterministic clock: must be installed before any page script runs, so
 * call this before `page.goto`.
 *
 * Also stubs `HEAD /healthz` with the pinned instant's `Date` header: the
 * app syncs its clock from that header (ADR-0013), and the real server's
 * live time would look like a huge skew against a pinned browser clock and
 * undo the pin. Only HEAD is intercepted — `GET /healthz` (used by
 * api.spec via the request fixture) must still reach the real server.
 */
export async function pinClock(page: Page, instant: Date = FIXED_TIME): Promise<void> {
  await page.clock.setFixedTime(instant);
  await page.route('**/healthz', async (route) => {
    if (route.request().method() !== 'HEAD') {
      await route.fallback();
      return;
    }
    await route.fulfill({
      status: 200,
      headers: { date: httpDateHeader(instant) },
    });
  });
}

export const SEARCH_LABEL = /Search: EST, Tokyo, India, \+5:30|Add a time zone, city or country/;

/** The sky-bead slider (the meeting-start control of the one screen). */
export function beadsSlider(page: Page): Locator {
  return page.locator('.tf-beads__svg[role="slider"]');
}

/** The bubble above the chosen bead, e.g. "10:00 AM EST · Best". */
export function beadBubble(page: Page): Locator {
  return page.locator('.tf-beads__bubble-text');
}

/** The full-screen zone picker, opened from the round search button. */
export function picker(page: Page): Locator {
  return page.getByTestId('zone-picker');
}

/**
 * Add a zone through the picker's search box: type the query, then pick the
 * option by accessible name — never by ranking position, because e.g. "pst"
 * also matches Philippine Standard Time. The picker stays open (ADR-0018
 * item 4), so it can be called repeatedly.
 */
export async function addZoneFromPicker(
  page: Page,
  query: string,
  optionName: RegExp,
): Promise<void> {
  const input = picker(page).getByTestId('zone-search-input');
  await input.fill(query);
  const listbox = picker(page).getByRole('listbox', { name: 'Time zone matches' });
  await expect(listbox).toBeVisible();
  await listbox.getByRole('option', { name: optionName }).first().click();
  await expect(listbox).toBeHidden();
}

/** Open the picker (round search button) and add two zones, then Done. */
export async function addWorkedZones(page: Page): Promise<void> {
  await page.getByTestId('search-fab').click();
  await expect(picker(page)).toBeVisible();
  await addZoneFromPicker(page, 'india', /^India\b/);
  await addZoneFromPicker(page, 'pst', /Pacific Standard Time/);
  await picker(page).getByTestId('zone-picker-done').click();
  await expect(picker(page)).toBeHidden();
}

/** The one screen is up and the beads are live. */
export async function expectOneScreen(page: Page): Promise<void> {
  await expect(page.getByTestId('one-screen')).toBeVisible();
  await expect(beadsSlider(page)).toBeVisible();
}

/**
 * The worked example (ADR-0018/0019): opened from its share link, intro
 * skipped, clock pinned. The device zone is New York (the project's
 * `timezoneId`), so the day and the bead bubble read EST.
 */
export async function openWorkedExample(page: Page): Promise<void> {
  await skipIntro(page);
  await pinClock(page);
  await page.goto(WORKED_LINK);
  await expectOneScreen(page);
}

/** The document itself never scrolls (ADR-0013 item 5, ADR-0018 item 1). */
export async function expectNoPageScroll(page: Page): Promise<void> {
  const metrics = await page.evaluate(() => ({
    scrollHeight: document.documentElement.scrollHeight,
    scrollWidth: document.documentElement.scrollWidth,
    innerHeight: window.innerHeight,
    innerWidth: window.innerWidth,
  }));
  expect(metrics.scrollHeight, JSON.stringify(metrics)).toBeLessThanOrEqual(metrics.innerHeight);
  expect(metrics.scrollWidth, JSON.stringify(metrics)).toBeLessThanOrEqual(metrics.innerWidth);
}
