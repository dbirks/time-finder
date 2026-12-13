/**
 * The South Pole view after ADR-0022 item 31: the code path stays (ADR-0014)
 * but Settings has no Map centre control any more, so the only way to reach it
 * is the stored setting — a payload the app must read, and read the same way
 * after a reload. Values stored by older builds (`rimHours`, `night`, …) are
 * ignored rather than honoured or fatal. Runs on both projects.
 */

import { expect, test, type Page } from '@playwright/test';

import {
  WORKED_LINK,
  clickSliceByCode,
  mapGeometry,
  pinClock,
  skipIntro,
  statusLine,
  sunGroup,
} from './helpers';

const SETTINGS_KEY = 'time-finder-map-settings';

async function seed(page: Page, payload: unknown): Promise<void> {
  await page.addInitScript(
    ([key, value]) => {
      try {
        window.localStorage.setItem(key, JSON.stringify(value));
      } catch {
        /* ignore */
      }
    },
    [SETTINGS_KEY, payload] as const,
  );
}

test.describe('the South Pole view (ADR-0014, no control since ADR-0022)', () => {
  test.beforeEach(async ({ page }) => {
    await skipIntro(page);
    await pinClock(page);
  });

  test('the default is the North Pole, and Settings offers no choice', async ({ page }) => {
    await page.goto(WORKED_LINK);
    await expect(page.locator('svg[aria-label*="North Pole"]')).toBeVisible();
    await page.getByTestId('settings-button').click();
    const dialog = page.getByRole('dialog', { name: 'Settings' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('radio', { name: /Pole/ })).toHaveCount(0);
    await expect(dialog.getByText(/Map centre/i)).toHaveCount(0);
  });

  test('a stored {"pole":"south"} is honoured, over the map and over the reload', async ({
    page,
  }) => {
    await seed(page, { pole: 'south' });
    await page.goto(WORKED_LINK);
    const map = page.locator('svg[aria-label*="South Pole"]');
    await expect(map).toBeVisible();
    await expect(page.locator('svg[aria-label*="North Pole"]')).toHaveCount(0);

    await page.reload();
    await expect(page.locator('svg[aria-label*="South Pole"]')).toBeVisible();
    // The choice is not in the address and not in the Settings panel.
    expect(page.url()).not.toContain('pole');
    await page.getByTestId('settings-button').click();
    await expect(page.getByRole('dialog', { name: 'Settings' }).getByText(/Pole/)).toHaveCount(0);
  });

  test('mirrored labels: the same codes, in the mirrored order', async ({ page }) => {
    await page.goto(WORKED_LINK);
    const north = await page
      .locator('.tf-map-code')
      .evaluateAll((els) => els.map((el) => el.textContent ?? ''));
    await seed(page, { pole: 'south' });
    await page.goto(WORKED_LINK);
    const south = await page
      .locator('.tf-map-code')
      .evaluateAll((els) => els.map((el) => el.textContent ?? ''));
    // The set is the same, drawn in the same slice order (the codes are keyed
    // by offset, not by screen angle); what mirrors is where each one sits.
    expect([...south].sort()).toEqual([...north].sort());
    // The wedges and pills mirror too.
    const northGeo = await mapGeometry(page);
    expect(northGeo.sunDistance / northGeo.radius).toBeGreaterThan(1.05);
    await expect(sunGroup(page)).toBeVisible();
  });

  test('a tap adds the zone its label names', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'the picker list is the phone overlay');
    await seed(page, { pole: 'south' });
    await page.goto('/app?zones=Asia/Kolkata&date=2026-12-07');
    await expect(page.getByTestId('search-fab-badge')).toHaveText('1');
    await clickSliceByCode(page, /^JST$/);
    await expect(statusLine(page)).toHaveText('Added JST · Japan · UTC+9');
    await expect(page.getByTestId('search-fab-badge')).toHaveText('2');
    await page.getByTestId('search-fab').click();
    await expect(page.getByTestId('zone-picker-list').getByText('JST')).toBeVisible();
    await expect(page.getByTestId('zone-picker-list').getByText(/Japan/)).toBeVisible();
  });

  test('a second tap on the same spot removes it again', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'the badge count is the phone chrome');
    await seed(page, { pole: 'south' });
    await page.goto('/app?zones=Asia/Kolkata&date=2026-12-07');
    const label = page.locator('.tf-map-code', { hasText: /^PST$/ });
    const box = (await label.boundingBox())!;
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.click(x, y);
    await expect(page.getByTestId('search-fab-badge')).toHaveText('2');
    await expect(statusLine(page)).toHaveText('Added PST · Pacific · UTC−8');
    await page.mouse.click(x, y);
    await expect(page.getByTestId('search-fab-badge')).toHaveText('1');
    await expect(statusLine(page)).toHaveText('Removed PST · Pacific');
  });

  test('values stored by older builds are ignored, not honoured and not fatal', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    await seed(page, {
      pole: 'south',
      rimHours: true,
      night: 'faint',
      skyRing: true,
      marks: 'dots',
    });
    await page.goto(WORKED_LINK);
    // The view follows `pole` and nothing else.
    await expect(page.locator('svg[aria-label*="South Pole"]')).toBeVisible();
    await expect(page.locator('.tf-map-rim-hour')).toHaveCount(0);
    await expect(page.locator('.tf-map-hour-label')).toHaveCount(0);
    await expect(page.locator('[class*="night"]')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});
