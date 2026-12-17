/**
 * Shared helpers for the end-to-end suite (design/handoff/README.md, final
 * design; round 22 / ADR-0023 renamed the app to "timezone pie", renamed
 * "When it works" to "Good times to meet" and spelled am/pm out; ADR-0024
 * lower-cases them). Both
 * projects run every spec: `phone` at
 * 390 × 844 and `desktop` at 1440 × 1000; project-only surfaces (the phone
 * picker/Compare overlays, the desktop side panel) are guarded inside the specs.
 */

import { expect, type Locator, type Page } from '@playwright/test';

/** Fixed instant used across the suite: Mon 7 Dec 2026, 15:00 UTC = 10:00 am EST. */
export const FIXED_TIME = new Date('2026-12-07T15:00:00Z');
/** 2026-12-07T15:07Z = 10:07 am EST: off the 15-minute grid, for the snap tests. */
export const NOW_07 = new Date('2026-12-07T15:07:00Z');

/** The worked example as a share link (ADR-0011): NY + LA + Kolkata, 30 min at 10:00. */
export const WORKED_LINK =
  '/app?zones=America/New_York,America/Los_Angeles,Asia/Kolkata&date=2026-12-07&len=30&at=10:00';

/** A meeting with no time that keeps everyone awake: the "Least bad" case (README item 7). */
export const LEAST_BAD_LINK =
  '/app?zones=America/Los_Angeles,Europe/London,Asia/Singapore&date=2026-12-07&len=30&at=10:00';

/** The viewer's zone is not in the meeting: London 15:00 on 2026-12-14 = 15:00 UTC. */
export const VIEWER_LINK = '/app?zones=Europe/London,Asia/Tokyo&date=2026-12-14&len=30&at=15:00';

/** One zone only: the phone's primary button is "Add time zone", Compare is off. */
export const ONE_ZONE_LINK = '/app?zones=Asia/Kolkata&date=2026-12-07';

/** HTTP-date string for an instant (Date headers have 1 s resolution). */
function httpDateHeader(instant: Date): string {
  return instant.toUTCString();
}

/**
 * Set `tf-intro-seen` before page scripts run so the first-visit intro stays
 * closed (README "First-visit intro"). Tests that want the intro skip this.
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
 * Deterministic clock; must be installed before any page script runs, so call
 * it before `page.goto`.
 *
 * Also stubs `HEAD /healthz` with the pinned instant's `Date` header: the app
 * syncs its clock from that header (ADR-0013) and the real server's live time
 * would look like a huge skew against a pinned browser clock and undo the pin.
 * Only HEAD is intercepted — `GET /healthz` (api.spec, via the request
 * fixture) must still reach the real server.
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

/** The time bar (design name "sky beads"; the UI calls it the time bar). */
export function timeBar(page: Page): Locator {
  return page.locator('.tf-beads__svg[role="slider"]');
}

/** The bubble above the ball, e.g. "10:00 am EST · Best". */
export function timeBarBubble(page: Page): Locator {
  return page.locator('.tf-beads__bubble-text');
}

/** The one line under the map: probe name, Added/Removed message, hint, empty. */
export function statusLine(page: Page): Locator {
  return page.getByTestId('map-tap-status');
}

/** The date chip at the top left of the map area ("Today" or "Dec 7"). */
export function dateChip(page: Page): Locator {
  return page.getByTestId('date-chip');
}

/** The sun on the rim (draggable; README "The sun"). */
export function sunGroup(page: Page): Locator {
  return page.locator('.tf-map-rim-sun');
}

/** The zone picker overlay (phone and tablet only). */
export function picker(page: Page): Locator {
  return page.getByTestId('zone-picker');
}

/** The full-screen Compare time zones page (phone and tablet only). */
export function comparePage(page: Page): Locator {
  return page.getByTestId('compare-zones');
}

/**
 * The bag that lists the meeting's best times: the panel's "Good times to
 * meet" on desk, the Compare page's on phone. Opens the page when it has to.
 */
export async function openBestTimes(page: Page): Promise<Locator> {
  const bag = page.getByTestId('desk-best');
  if ((await bag.count()) > 0) {
    return bag;
  }
  await page.getByTestId('compare-zones-btn').click();
  await expect(comparePage(page)).toBeVisible();
  // The page slides in over 0.3 s.
  await page.waitForTimeout(450);
  return comparePage(page);
}

/** The desktop side panel (README "Right column: the side panel"). */
export function deskPanel(page: Page): Locator {
  return page.getByTestId('desk-panel');
}

/** The one screen is up and the time bar is live. */
export async function expectOneScreen(page: Page): Promise<void> {
  await expect(page.getByTestId('one-screen')).toBeVisible();
  await expect(timeBar(page)).toBeVisible();
}

/** The worked example: opened from its share link, intro skipped, clock pinned. */
export async function openWorkedExample(page: Page): Promise<void> {
  await skipIntro(page);
  await pinClock(page);
  await page.goto(WORKED_LINK);
  await expectOneScreen(page);
}

/** The document itself never scrolls (README "Breakpoints"). */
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

/** The search box that is live at this width: the picker's (phone) or the panel's. */
export function searchInput(page: Page): Locator {
  return page.getByTestId('zone-search-input');
}

/**
 * Add a zone by searching: the picker's inline list on phone, the panel's
 * dropdown on desktop. Options are matched by accessible name, never by
 * ranking position — "pst" also matches Philippine Standard Time.
 * The picker/panel stays open after a pick, so this can run repeatedly.
 */
export async function addZoneFromSearch(
  page: Page,
  query: string,
  optionName: RegExp,
): Promise<void> {
  const input = searchInput(page);
  await input.click();
  await input.fill(query);
  const listbox = page.getByRole('listbox', { name: 'Time zone matches' });
  await expect(listbox).toBeVisible();
  await listbox.getByRole('option', { name: optionName }).first().click();
  await expect(listbox).toBeHidden();
}

/**
 * Open the surface that holds the zone list and add the worked example's two
 * extra zones (India, Pacific), then close it: Done on phone, Escape on
 * desktop (the panel has nothing to close).
 */
export async function addWorkedZones(page: Page, desktop: boolean): Promise<void> {
  if (desktop) {
    await addZoneFromSearch(page, 'india', /^India\b/);
    await addZoneFromSearch(page, 'pst', /Pacific Standard Time/);
    return;
  }
  await page.getByTestId('search-fab').click();
  await expect(picker(page)).toBeVisible();
  await addZoneFromSearch(page, 'india', /^India\b/);
  await addZoneFromSearch(page, 'pst', /Pacific Standard Time/);
  await picker(page).getByTestId('zone-picker-done').click();
  await expect(picker(page)).toBeHidden();
}

/**
 * The point to click to hit a slice: the middle of its own code label. Added
 * zones have no code label (their timed pill stands in), so use this only for
 * zones that are not in the meeting.
 */
/** Tap the ring's code label (it is pointer-events: none, so tap by point). */
export async function clickRingLabel(page: Page, code: RegExp): Promise<void> {
  const label = page.locator('.tf-map-code', { hasText: code }).first();
  const box = await label.boundingBox();
  expect(box, `ring code ${code.source}`).not.toBeNull();
  await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
}

/** The centre of the nth added-zone pill, by index in DOM order. */
export async function clickPill(page: Page, text: RegExp): Promise<void> {
  const pill = page.locator('.tf-map-badge', { hasText: text }).first();
  const box = await pill.boundingBox();
  expect(box, `pill ${text.source}`).not.toBeNull();
  await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
}

export async function clickSliceByCode(page: Page, code: RegExp): Promise<void> {
  const label = page.locator('.tf-map-code', { hasText: code }).first();
  const box = await label.boundingBox();
  expect(box, `code label ${code.source}`).not.toBeNull();
  await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
}

/** Minute of the viewer's day under a pointer x on the time bar (raw, unsnapped). */
export async function pointOnTimeBar(
  page: Page,
  minute: number,
): Promise<{ x: number; y: number }> {
  const box = await timeBar(page).boundingBox();
  expect(box).not.toBeNull();
  // viewBox "0 0 362 110": x = 22 + 318 × minute / 1440 (README "The time bar").
  const scale = box!.width / 362;
  return { x: box!.x + (22 + (318 * minute) / 1440) * scale, y: box!.y + box!.height * 0.55 };
}

/** Click the time bar at a raw minute (the bar applies its own snaps). */
export async function clickTimeBarAtMinute(page: Page, minute: number): Promise<void> {
  const point = await pointOnTimeBar(page, minute);
  await page.mouse.click(point.x, point.y);
  await expect(timeBar(page)).not.toHaveAttribute('aria-valuenow', '');
}

/** The centre of the map disc, the rim radius and the sun, in CSS pixels. */
export async function mapGeometry(page: Page): Promise<{
  cx: number;
  cy: number;
  radius: number;
  sunDistance: number;
  sunWidth: number;
  sun: { x: number; y: number; width: number };
}> {
  const geo = await page.evaluate(() => {
    const ocean = document.querySelector('.tf-map-ocean')!.getBoundingClientRect();
    const sun = document.querySelector('.tf-map-sun-body')!.getBoundingClientRect();
    const cx = ocean.x + ocean.width / 2;
    const cy = ocean.y + ocean.height / 2;
    const radius = ocean.width / 2;
    const sx = sun.x + sun.width / 2;
    const sy = sun.y + sun.height / 2;
    return {
      cx,
      cy,
      radius,
      sunDistance: Math.hypot(sx - cx, sy - cy),
      sunWidth: sun.width,
      sun: { x: sx, y: sy, width: sun.width },
    };
  });
  return geo;
}

/**
 * Drag the sun a quarter of the way round the rim. `dir` is +1 for a
 * counter-clockwise move on screen (the direction the pointer travels) and −1
 * for clockwise; a quarter turn is 6 hours of meeting time either way.
 */
export async function dragSunQuarterTurn(page: Page, dir: 1 | -1): Promise<void> {
  const geo = await mapGeometry(page);
  const sx = geo.sun.x - geo.cx;
  const sy = geo.sun.y - geo.cy;
  // Rotate the sun's offset by ±90° around the disc centre.
  const nx = geo.cx + dir * -sy;
  const ny = geo.cy + dir * sx;
  await page.mouse.move(geo.sun.x, geo.sun.y);
  await page.mouse.down();
  await page.mouse.move(nx, ny, { steps: 12 });
  await page.mouse.up();
}

/** Read the bar's current start minute from aria-valuenow. */
export async function timeBarMinute(page: Page): Promise<number> {
  const raw = await timeBar(page).getAttribute('aria-valuenow');
  return Number(raw);
}
