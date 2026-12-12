import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

import { addZoneFromSearch, lineUpButton, pinClock, skipIntro } from './helpers';

/**
 * Round 10 (ADR-0015): the results dock has one primary button, Add to
 * calendar. These tests verify App wires its props from the engine
 * (buildTextSummary / buildIcs); the menu itself is covered by
 * calendar.spec.ts.
 */
test.describe('output', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(
      testInfo.project.name === 'phone',
      'Desktop results output; phone covered by onescreen.spec.ts',
    );
    await skipIntro(page);
    await pinClock(page);
    await page.goto('/');
    // Worked example: device zone (New York) + IST + PST, lined up.
    await addZoneFromSearch(page, 'india', /^India\b/);
    await addZoneFromSearch(page, 'pst', /Pacific Standard Time/);
    await lineUpButton(page).click();
    // Start at 10:00 AM EST, 30 minutes (the worked example): tap the
    // first "When it works" window (round 10, ADR-0015).
    await page.getByLabel('Length', { exact: true }).selectOption('30 min');
    await page
      .getByRole('region', { name: 'When it works' })
      .getByRole('button')
      .filter({ hasText: '10:00–10:30 AM EST' })
      .first()
      .click();
  });

  test('the old Copy summary / Download .ics buttons are gone', async ({ page }) => {
    await expect(page.getByRole('button', { name: 'Copy summary' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Download .ics' })).toHaveCount(0);
    await expect(page.getByTestId('add-to-calendar-btn')).toBeVisible();
  });

  test('Copy as text writes the working summary to the clipboard', async ({ page, context }) => {
    const origin = new URL(page.url()).origin;
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
    await page.getByTestId('add-to-calendar-btn').click();
    await page.getByTestId('calendar-opt-copy').click();
    const text = await page.evaluate(() => navigator.clipboard.readText());
    expect(text).toContain('Asia/Kolkata');
    expect(text).toContain('tzdb');
  });

  test('Apple Calendar & others saves a calendar file with the exact UTC times', async ({
    page,
  }) => {
    await page.getByTestId('add-to-calendar-btn').click();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('calendar-opt-ics').click(),
    ]);
    const path = await download.path();
    expect(path).toBeTruthy();
    if (path) {
      const content = await readFile(path, 'utf8');
      expect(content).toContain('DTSTART:20261207T150000Z');
      expect(content).toContain('DTEND:20261207T153000Z');
    }
  });

  test('the Google Calendar link carries the meeting as UTC instants', async ({ page }) => {
    await page.getByTestId('add-to-calendar-btn').click();
    const href = await page.getByTestId('calendar-opt-google').getAttribute('href');
    expect(href).toContain('calendar.google.com');
    expect(href).toContain('dates=20261207T150000Z/20261207T153000Z');
  });
});
