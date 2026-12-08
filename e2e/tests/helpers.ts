import { expect, type Locator, type Page } from '@playwright/test';

/** Fixed instant used across all e2e tests: Mon 7 Dec 2026, 15:00 UTC = 10:00 AM EST. */
export const FIXED_TIME = new Date('2026-12-07T15:00:00Z');

/**
 * Deterministic clock: must be installed before any page script runs, so
 * call this before `page.goto`.
 */
export async function pinClock(page: Page): Promise<void> {
  await page.clock.setFixedTime(FIXED_TIME);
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
  return page.getByRole('button', { name: /Line them up/ });
}

/**
 * Add the worked-example zones (device zone = New York/EST is already
 * there) and switch to the timeline view.
 */
export async function setupWorkedExample(page: Page): Promise<void> {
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
