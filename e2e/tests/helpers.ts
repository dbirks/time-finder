import { expect, type Locator, type Page } from '@playwright/test';

/** Fixed instant used across all e2e tests: Mon 7 Dec 2026, 15:00 UTC = 10:00 AM EST. */
export const FIXED_TIME = new Date('2026-12-07T15:00:00Z');

/** HTTP-date string for an instant (Date headers have 1 s resolution). */
function httpDateHeader(instant: Date): string {
  return instant.toUTCString();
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
/** Set `tf-intro-seen` before page scripts run so the first-visit intro stays closed. */
export async function skipIntro(page: Page): Promise<void> {
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem('tf-intro-seen', '1');
    } catch {
      // Ignore storage errors.
    }
  });
}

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

export const SEARCH_LABEL = /Add a time zone, city or country/;

/** The single search combobox (shared by landing and lined-up views). */
export function search(page: Page): Locator {
  return page.getByRole('combobox', { name: SEARCH_LABEL });
}

/** The zone-chip list (landing: "Zones"; lined up: "Zones in this meeting"). */
export function zoneChips(page: Page): Locator {
  return page.getByRole('list', { name: /Zones/ });
}

/**
 * Add a zone through the real search combobox: type the query, then pick
 * the option by accessible name — never by ranking position, because e.g.
 * "pst" also matches Philippine Standard Time.
 */
export async function addZoneFromSearch(
  page: Page,
  query: string,
  optionName: RegExp,
): Promise<void> {
  const box = search(page);
  await box.fill(query);
  const listbox = page.getByRole('listbox', { name: 'Time zone matches' });
  await expect(listbox).toBeVisible();
  await listbox.getByRole('option', { name: optionName }).first().click();
  // Picking resets the box and closes the list.
  await expect(listbox).toBeHidden();
}

export function lineUpButton(page: Page): Locator {
  return page.getByRole('button', { name: /Find a time/ });
}

/**
 * Add the worked-example zones (device zone = New York/EST is already
 * there) and switch to the timeline view.
 */
export async function setupWorkedExample(page: Page): Promise<void> {
  await skipIntro(page);
  await pinClock(page);
  await page.goto('/');
  await addZoneFromSearch(page, 'india', /^India\b/);
  await addZoneFromSearch(page, 'pst', /Pacific Standard Time/);
  await lineUpButton(page).click();
  await expectLinedUp(page);
}

export async function expectLinedUp(page: Page): Promise<void> {
  await expect(page.getByRole('slider', { name: 'Meeting start' })).toBeVisible();
}
