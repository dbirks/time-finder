import { expect, test } from '@playwright/test';

import { pinClock, search, zoneChips, addZoneFromSearch, SEARCH_LABEL } from './helpers';

test.describe('landing', () => {
  test.beforeEach(async ({ page }) => {
    await pinClock(page);
    await page.goto('/');
  });

  test('heading is visible on desktop and screen-reader-only on phone', async ({
    page,
  }, testInfo) => {
    const heading = page.getByRole('heading', { level: 1, name: /Add everyone.s time zones/ });
    if (testInfo.project.name === 'phone') {
      // Round 10: the phone start screen has no visible title.
      await expect(heading).toHaveClass(/tf-sr/);
    } else {
      await expect(heading).toBeVisible();
    }
    // No subtitle or helper line any more (round 10).
    await expect(page.locator('.tf-hero-sub')).toHaveCount(0);
    await expect(page.locator('.tf-hero-helper')).toHaveCount(0);
  });

  test('search box is a combobox named "Add a time zone, city or country"', async ({ page }) => {
    await expect(search(page)).toBeVisible();
    await expect(search(page)).toHaveAccessibleName(SEARCH_LABEL);
    await expect(search(page)).toHaveAttribute('placeholder', 'Search: EST, Tokyo, India, +5:30');
  });

  test('device zone tray shows the EST chip (name on desktop only)', async ({ page }, testInfo) => {
    const chips = zoneChips(page);
    await expect(chips.getByText('EST', { exact: true })).toBeVisible();
    await expect(page.getByTestId('zone-tray').getByText(/zones?$/)).toHaveText('1 zone');
    if (testInfo.project.name === 'phone') {
      // Compact phone chips: code only, the zone name is hidden by CSS.
      await expect(chips.getByText(/Eastern/)).toBeHidden();
    } else {
      await expect(chips.getByText('Eastern · your device')).toBeVisible();
    }
  });

  test('dock button says what is missing with a single zone', async ({ page }) => {
    const button = page.getByRole('button', { name: /Add one more zone|Find a time/ });
    await expect(button).toHaveText('Add one more zone');
    await expect(button).toBeDisabled();
  });

  test('map is a group of slice buttons whose label mentions slices', async ({ page }) => {
    // With a pick handler the map is role="group" (not role="img") and
    // every not-yet-added slice is a keyboard-focusable button.
    const map = page.getByRole('group', { name: /slice/i });
    await expect(map).toBeVisible();
    await expect(map.getByRole('button', { name: /^Add PST ·/ })).toBeVisible();
  });

  test('clicking an added slice on desktop removes that zone', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'phone', 'Desktop-only toggle test');
    const map = page.getByRole('group', { name: /slice/i });
    const estSlice = map.getByRole('button', { name: /^EST ·.*, added$/ });
    const box = await estSlice.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await expect(zoneChips(page).getByText('EST', { exact: true })).toHaveCount(0);
  });

  test('the landing map draws the current instant, not the meeting slot (ADR-0013)', async ({
    page,
  }) => {
    // Device zone is America/New_York (config). 2026-12-09T02:00Z is
    // 9:00 PM EST — evening, and deep night over the eastern US.
    // pinClock also stubs HEAD /healthz with this instant, so the site's
    // clock sync applies no offset (the stub dedupes with the old local route).
    await pinClock(page, new Date('2026-12-09T02:00:00Z'));
    await page.goto('/');

    // The hero map is labelled with the instant it draws: 9:00 PM EST.
    const map = page.getByRole('group', { name: /slice/i });
    await expect(map).toHaveAttribute('aria-label', /at 9:00 PM EST\./);

    // And the device chip's sky glyph is the 9 PM sky colour (#34307a), not
    // the 10 AM morning sky the meeting slot would have produced.
    const estChip = zoneChips(page).getByRole('listitem').filter({ hasText: 'EST' });
    await expect(estChip.locator('svg path[fill="#34307a"]')).toHaveCount(1);
  });

  test('adding a zone does not move the map (fixed-height tray)', async ({ page }) => {
    const mapSection = page.locator('.tf-hero-map');
    const before = await mapSection.boundingBox();
    expect(before).not.toBeNull();

    await addZoneFromSearch(page, 'tokyo', /Japan Standard Time/);

    const after = await mapSection.boundingBox();
    expect(after).not.toBeNull();
    expect(after!.x).toBeCloseTo(before!.x, 1);
    expect(after!.y).toBeCloseTo(before!.y, 1);
    expect(after!.width).toBeCloseTo(before!.width, 1);
    expect(after!.height).toBeCloseTo(before!.height, 1);

    // The tray grew, the dock button became the real call to action.
    await expect(zoneChips(page).getByText('JST', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Find a time →' })).toBeEnabled();
  });

  test('clear all empties the tray and Undo restores the zones', async ({ page }) => {
    await addZoneFromSearch(page, 'tokyo', /Japan Standard Time/);
    await page.getByTestId('clear-all-btn').click();

    // Empty state: dashed box, the dock button asks for zones again.
    await expect(page.getByTestId('tray-empty')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Add two or more zones' })).toBeDisabled();

    // Toast with Undo for 4 s.
    const toast = page.getByTestId('toast');
    await expect(toast).toHaveText(/Cleared 2 zones/);
    await page.getByTestId('toast-action').click();
    await expect(toast).toBeHidden();

    // Zones are back, in order (device zone first).
    const codes = await zoneChips(page).getByRole('listitem').allTextContents();
    expect(codes.join(' ')).toContain('EST');
    expect(codes.join(' ')).toContain('JST');
    expect(codes[0]).toContain('EST');
  });
});

test.describe('landing map tap (ADR-0013, round 10 in ADR-0015)', () => {
  test.beforeEach(async ({ page }) => {
    await pinClock(page);
    await page.goto('/');
  });

  test('clicking an unadded slice adds the zone; there is no tap card', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name === 'phone', 'Desktop-only toggle test');
    const map = page.getByRole('group', { name: /slice/i });
    const pstSlice = map.getByRole('button', { name: /^Add PST ·/ });
    const box = await pstSlice.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await expect(zoneChips(page).getByText('PST', { exact: true })).toBeVisible();
    await expect(page.locator('[data-testid="phone-tap-card"]')).toHaveCount(0);
    await expect(page.locator('.tf-tapcard')).toHaveCount(0);
  });

  /**
   * Round 10 fix #1: India is +5:30, so its slice sits on the gutter between
   * PKT and BST. Before this round the hit test only knew whole hours and a
   * tap at 82.5° added PKT.
   */
  test('tapping the IST slice adds India, and tapping it again removes only IST', async ({
    page,
  }, testInfo) => {
    const status = page.getByTestId('map-tap-status');

    await tapOnMap(page, testInfo.project.name, 82.5);
    await expect(zoneChips(page).getByText('IST', { exact: true })).toBeVisible();
    await expect(status).toHaveText('Added IST · India · UTC+5:30');

    // A neighbouring hour slice is a different slot: PKT is added next to IST.
    await tapOnMap(page, testInfo.project.name, 76);
    await expect(zoneChips(page).getByText('PKT', { exact: true })).toBeVisible();

    // Tapping IST again removes IST only — PKT stays.
    await tapOnMap(page, testInfo.project.name, 82.5);
    await expect(status).toHaveText('Removed IST · India · UTC+5:30');
    await expect(zoneChips(page).getByText('IST', { exact: true })).toHaveCount(0);
    await expect(zoneChips(page).getByText('PKT', { exact: true })).toBeVisible();
  });

  test('the half-hour slot is a keyboard-focusable slice button', async ({ page }) => {
    const ist = page
      .getByRole('group', { name: /slice/i })
      .getByRole('button', { name: /^Add IST ·/ });
    await expect(ist).toBeAttached();
    await ist.focus();
    await expect(page.getByTestId('map-tap-status')).toContainText('IST · India · UTC+5:30');
    await page.keyboard.press('Enter');
    await expect(zoneChips(page).getByText('IST', { exact: true })).toBeVisible();
  });

  test('desktop hover names the zone in the tooltip and the status line; click adds it', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name === 'phone', 'Desktop-only hover test');
    const status = page.getByTestId('map-tap-status');
    await expect(status).toHaveText('Tap a slice, or drag across the map to see each zone.');

    // Hover over the UK slice (UTC+0).
    const point = await mapPoint(page, 0);
    await page.mouse.move(point.x, point.y);
    await expect(page.locator('.tf-map-tip')).toContainText('Click to add GMT');
    await expect(page.locator('.tf-map-tip-sub')).toHaveText('Greenwich · UTC+0');
    await expect(status).toHaveText('GMT · Greenwich · UTC+0 · 3:00 PM now · click to add');

    await page.mouse.click(point.x, point.y);
    await expect(status).toHaveText('Added GMT · Greenwich · UTC+0');
    await expect(zoneChips(page).getByText('GMT', { exact: true })).toBeVisible();
  });
});

/**
 * Client point over the disc at a longitude (degrees east = offset / 4) and a
 * radius of 200 map units, so a test can tap "India's slice" without naming a
 * DOM node.
 */
async function mapPoint(
  page: import('@playwright/test').Page,
  lon: number,
): Promise<{ x: number; y: number }> {
  const centre = await page.evaluate(() => {
    const svg = document.querySelector('.tf-polar-map svg')!;
    const box = svg.getBoundingClientRect();
    const vb = svg.getAttribute('viewBox')!.split(' ').map(Number);
    const scale = Math.min(box.width / vb[2], box.height / vb[3]);
    return {
      x: box.left + (400 - vb[0]) * scale - (box.width - vb[2] * scale) / 2,
      y: box.top + (400 - vb[1]) * scale - (box.height - vb[3] * scale) / 2,
      scale,
    };
  });
  const angle = ((90 - lon) * Math.PI) / 180;
  return {
    x: centre.x + 200 * centre.scale * Math.cos(angle),
    y: centre.y + 200 * centre.scale * Math.sin(angle),
  };
}

/** Tap (touch projects) or click (mouse projects) at a map longitude. */
async function tapOnMap(page: import('@playwright/test').Page, project: string, lon: number) {
  const point = await mapPoint(page, lon);
  if (project === 'phone') await page.touchscreen.tap(point.x, point.y);
  else await page.mouse.click(point.x, point.y);
}
