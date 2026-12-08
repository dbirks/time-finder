import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

import { addZoneFromSearch, lineUpButton, pinClock } from './helpers';

test.describe('output', () => {
  test.beforeEach(async ({ page }) => {
    await pinClock(page);
    await page.goto('/');
    // Worked example: device zone (New York) + IST + PST, lined up.
    await addZoneFromSearch(page, 'india', /^India\b/);
    await addZoneFromSearch(page, 'pst', /Pacific Standard Time/);
    await lineUpButton(page).click();
    // Start at 10:00 AM EST, 30 minutes (the worked example).
    await page.getByLabel('Length', { exact: true }).selectOption('30 min');
    await page
      .getByRole('region', { name: 'Best times' })
      .getByRole('button')
      .filter({ hasText: '10:00 AM EST' })
      .first()
      .click();
  });

  test('Copy summary writes the working summary to the clipboard', async ({ page, context }) => {
    const origin = new URL(page.url()).origin;
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
    await page.getByRole('button', { name: 'Copy summary' }).click();
    const text = await page.evaluate(() => navigator.clipboard.readText());
    expect(text).toContain('Asia/Kolkata');
    expect(text).toContain('tzdb');
  });

  test('Download .ics saves a calendar file with the exact UTC times', async ({ page }) => {
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download .ics' }).click(),
    ]);
    const path = await download.path();
    expect(path).toBeTruthy();
    if (path) {
      const content = await readFile(path, 'utf8');
      expect(content).toContain('DTSTART:20261207T150000Z');
      expect(content).toContain('DTEND:20261207T153000Z');
    }
  });
});
