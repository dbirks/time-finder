import { expect, test } from '@playwright/test';

import { expectLinedUp, pinClock, setupWorkedExample, skipIntro } from './helpers';

test.describe('times for everyone popover (ADR-0017 item 3)', () => {
  test.beforeEach(async ({}, testInfo) => {
    test.skip(
      testInfo.project.name === 'phone',
      'Times for everyone popover is desktop-only (ADR-0018)',
    );
  });
  test('viewer in zones: opens, shows zones+1 rows, closes on Escape/re-tap/outside, zero console errors', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await setupWorkedExample(page);

    const headline = page.getByTestId('headline');
    await expect(headline).toHaveText('10:00 AM Eastern (EST) looks like the best time');
    await expect(headline).toHaveAttribute('title', '3:00 PM UTC');

    const btn = page.getByTestId('everyone-times-btn');
    await expect(btn).toBeVisible();
    await expect(btn).toHaveAttribute('aria-expanded', 'false');

    await btn.click();
    await expect(btn).toHaveAttribute('aria-expanded', 'true');

    const popover = page.getByTestId('everyone-times-popover');
    await expect(popover).toBeVisible();
    const popId = await popover.getAttribute('id');
    expect(popId).toBeTruthy();
    await expect(btn).toHaveAttribute('aria-controls', popId!);

    // Viewer (America/New_York) is already one of the 3 listed zones -> 3 + 1 = 4 rows.
    const rows = popover.getByTestId('everyone-times-row');
    await expect(rows).toHaveCount(4);
    await expect(rows.first()).toContainText('Eastern Standard Time');
    await expect(rows.first()).toContainText('EST');
    await expect(rows.first()).toContainText('You');
    await expect(rows.first()).toContainText('10:00 \u2013 10:30 AM');
    await expect(rows.nth(1)).toContainText('India Standard Time');
    await expect(rows.nth(1)).toContainText('8:30 \u2013 9:00 PM');
    await expect(rows.last()).toContainText('Coordinated Universal Time');
    await expect(rows.last()).toContainText('UTC');
    await expect(rows.last()).toContainText('3:00 \u2013 3:30 PM');

    // Escape closes and returns focus to the trigger button.
    await page.keyboard.press('Escape');
    await expect(popover).toBeHidden();
    await expect(btn).toHaveAttribute('aria-expanded', 'false');
    await expect(btn).toBeFocused();

    // Re-tap opens and closes.
    await btn.click();
    await expect(popover).toBeVisible();
    await btn.click();
    await expect(popover).toBeHidden();

    // Outside tap closes.
    await btn.click();
    await expect(popover).toBeVisible();
    await page.getByTestId('headline').click();
    await expect(popover).toBeHidden();

    expect(errors).toEqual([]);
  });

  test('viewer not in zones: shows zones+2 rows with viewer first and dayNote across midnight', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await skipIntro(page);
    await pinClock(page);
    // Device zone is America/New_York, not in the 2 listed zones -> 2 + 2 = 4 rows.
    // 2026-12-07 23:00 GMT = 6:00 PM EST (Mon), 4:30 AM IST (Tue).
    await page.goto('/app?zones=Europe/London,Asia/Kolkata&date=2026-12-07&len=60&at=23:00');
    await expectLinedUp(page);

    await page.getByTestId('everyone-times-btn').click();
    const popover = page.getByTestId('everyone-times-popover');
    await expect(popover).toBeVisible();

    const rows = popover.getByTestId('everyone-times-row');
    await expect(rows).toHaveCount(4);
    await expect(rows.first()).toContainText('Eastern Standard Time');
    await expect(rows.first()).toContainText('You');
    await expect(rows.first()).toContainText('6:00 \u2013 7:00 PM');
    await expect(rows.nth(1)).toContainText('Greenwich Mean Time');
    await expect(rows.nth(1)).toContainText('11:00 PM \u2013 12:00 AM');
    await expect(rows.nth(2)).toContainText('India Standard Time');
    await expect(rows.nth(2)).toContainText('Tue');
    await expect(rows.nth(2)).toContainText('4:30 \u2013 5:30 AM');
    await expect(rows.last()).toContainText('UTC');

    expect(errors).toEqual([]);
  });
});
