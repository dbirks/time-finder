import { expect, test } from '@playwright/test';

import { pinClock, skipIntro } from './helpers';

const WORKED_SHARE =
  '/app?zones=America/New_York,America/Los_Angeles,Asia/Kolkata&date=2026-12-07&len=30&at=10:00';

test.describe('phone one-screen flow (ADR-0018, round 16)', () => {
  test.beforeEach(async ({}, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'Phone-only one-screen tests');
  });

  test('intro appears on a fresh context and Get started hides it; Settings › About reopens it', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await pinClock(page);
    await page.goto('/');

    const intro = page.getByTestId('intro-dialog');
    await expect(intro).toBeVisible();
    await expect(intro).toContainText('Time Finder');
    await expect(intro).toContainText('Slide the beads');

    await page.getByTestId('intro-get-started').click();
    await expect(intro).toBeHidden();

    // Persists across reload.
    await page.reload();
    await expect(intro).toBeHidden();

    // Settings › About Time Finder reopens it.
    await page.getByTestId('settings-button').click();
    await page.getByTestId('settings-about').click();
    await expect(intro).toBeVisible();
    await page.getByTestId('intro-get-started').click();
    await expect(intro).toBeHidden();

    expect(errors).toEqual([]);
  });

  test('FAB opens picker, adds two zones without closing, Done closes, badge shows 3, beads move map labels', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await skipIntro(page);
    await pinClock(page);
    await page.goto('/');

    await expect(page.getByTestId('one-screen')).toBeVisible();
    await expect(page.getByTestId('search-fab-badge')).toHaveText('1');

    // Open ZonePicker via SearchFab.
    await page.getByTestId('search-fab').click();
    const picker = page.getByTestId('zone-picker');
    await expect(picker).toBeVisible();

    // Add two zones via search without the picker closing.
    const input = picker.getByTestId('zone-search-input');
    await input.fill('pst');
    const listbox = picker.getByRole('listbox', { name: 'Time zone matches' });
    await listbox
      .getByRole('option', { name: /Pacific Standard Time/ })
      .first()
      .click();
    await expect(picker).toBeVisible();

    await input.fill('india');
    await listbox
      .getByRole('option', { name: /^India\b/ })
      .first()
      .click();
    await expect(picker).toBeVisible();

    // Done closes picker and badge shows 3.
    await picker.getByTestId('zone-picker-done').click();
    await expect(picker).toBeHidden();
    await expect(page.getByTestId('search-fab-badge')).toHaveText('3');

    // Beads keyboard ArrowRight moves bubble time by 15 min and updates map label.
    const slider = page.locator('.tf-beads__svg[role="slider"]');
    await expect(slider).toHaveAttribute('aria-valuetext', '10:00 AM EST');
    await expect(page.locator('.tf-map-badge', { hasText: 'EST 10:00a' })).toBeVisible();

    await slider.focus();
    await slider.press('ArrowRight');
    await expect(slider).toHaveAttribute('aria-valuetext', '10:15 AM EST');
    await expect(page.locator('.tf-beads__bubble-text')).toContainText('10:15 AM EST');
    await expect(page.locator('.tf-map-badge', { hasText: 'EST 10:15a' })).toBeVisible();

    // No page scroll.
    const scroll = await page.evaluate(() => ({
      scrollHeight: document.documentElement.scrollHeight,
      innerHeight: window.innerHeight,
    }));
    expect(scroll.scrollHeight).toBeLessThanOrEqual(scroll.innerHeight);

    expect(errors).toEqual([]);
  });

  test('worked example share link: Best answer line, Best › jump, Everyone’s day, Share copy, no scroll', async ({
    page,
    context,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await skipIntro(page);
    await pinClock(page);
    await page.goto(WORKED_SHARE);

    const origin = new URL(page.url()).origin;
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });

    // Answer line shows Best at 10:00 AM EST.
    const answerLine = page.getByTestId('answer-line');
    await expect(answerLine).toContainText('Best 10:00–10:30 AM EST');
    await expect(page.getByTestId('answer-jump')).toHaveCount(0);

    // Move away with ArrowRight -> "Best ›" appears and jumps back to 10:00 AM EST.
    const slider = page.locator('.tf-beads__svg[role="slider"]');
    await slider.focus();
    await slider.press('ArrowRight');
    await expect(slider).toHaveAttribute('aria-valuetext', '10:15 AM EST');

    const jump = page.getByTestId('answer-jump');
    await expect(jump).toHaveText('Best ›');
    await jump.click();
    await expect(slider).toHaveAttribute('aria-valuetext', '10:00 AM EST');
    await expect(answerLine).toContainText('Best 10:00–10:30 AM EST');

    // Everyone's day opens, shows 3 zone rows + Everyone, chevron closes.
    await page.getByTestId('everyone-day-btn').click();
    const everyone = page.getByTestId('everyone-day');
    await expect(everyone).toBeVisible();
    await expect(everyone.locator('[data-zone-row]')).toHaveCount(3);
    await expect(everyone.locator('[data-everyone-row="true"]')).toHaveCount(1);

    await everyone.getByRole('button', { name: 'Back to the map' }).click();
    await expect(everyone).toBeHidden();

    // Share copies at once and toasts "Link copied", carrying at=10:00.
    await page.getByTestId('share-button').click();
    await expect(page.getByTestId('toast')).toContainText('Link copied');
    await expect(page.getByTestId('share-popover')).toHaveCount(0);
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toContain('at=10:00');

    // No page scroll.
    const scroll = await page.evaluate(() => ({
      scrollHeight: document.documentElement.scrollHeight,
      innerHeight: window.innerHeight,
    }));
    expect(scroll.scrollHeight).toBeLessThanOrEqual(scroll.innerHeight);

    expect(errors).toEqual([]);
  });
});
