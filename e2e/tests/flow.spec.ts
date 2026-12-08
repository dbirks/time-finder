import { expect, test } from '@playwright/test';

import { addZoneFromSearch, lineUpButton, pinClock, zoneChips } from './helpers';

/**
 * Worked example (docs/SCHEDULER_SPEC + design/handoff/README.md "Scoring
 * shown in the UI"): Mon 7 Dec 2026, reference zone EST (device = New
 * York), plus IST and PST. Fixed truth: Best 10:00 AM EST (15:00Z),
 * OK 8:30 PM EST; with a 15-minute length 10:15 AM EST is Best too.
 */
test.describe('worked example flow', () => {
  test('add IST + PST, line up, check headline, best times, slider and lengths', async ({
    page,
  }, testInfo) => {
    await pinClock(page);
    await page.goto('/');

    const chips = zoneChips(page);

    // --- add IST through the search combobox (country "India") ---
    await addZoneFromSearch(page, 'india', /^India\b/);
    await expect(chips.getByText('India')).toBeVisible();

    // --- add PST: pick by option name so the test does not depend on
    // whether "pst" ranks Pacific or Philippine first ---
    await addZoneFromSearch(page, 'pst', /Pacific Standard Time/);
    await expect(chips.getByText('Pacific')).toBeVisible();

    // --- line up ---
    await expect(lineUpButton(page)).toBeEnabled();
    await lineUpButton(page).click();

    // Length defaults to 30 min; set it explicitly to be deterministic.
    await page.getByLabel('Length', { exact: true }).selectOption('30 min');

    // --- headline ---
    await expect(
      page.getByRole('heading', { level: 1, name: '10:00 AM EST works for everyone' }),
    ).toBeVisible();

    // --- best times: 10:00 AM EST (best), 8:30 PM EST (ok) ---
    const best = page.getByRole('region', { name: 'Best times' });
    const bestButtons = best.getByRole('button');
    await expect(bestButtons.first()).toContainText('10:00 AM EST');
    await expect(bestButtons.nth(1)).toContainText('8:30 PM EST');

    // --- slider ---
    const slider = page.getByRole('slider', { name: 'Meeting start' });
    await expect(slider).toHaveAttribute('aria-valuetext', /10:00 AM/);
    await slider.focus();
    await slider.press('ArrowRight');
    await expect(slider).toHaveAttribute('aria-valuetext', /10:15 AM/);

    // --- round-9 Everyone pills: rated by the best start inside each hour ---
    await expect(page.locator('.tf-bars__allpill--best title').first()).toHaveText(
      '10:00 AM: Best',
    );
    await expect(page.locator('.tf-bars__allpill--ok title').first()).toHaveText('8:00 PM: OK');

    // --- 15 min: 10:15 AM becomes Best as well ---
    await page.getByLabel('Length', { exact: true }).selectOption('15 min');
    const bestButtons15 = page.getByRole('region', { name: 'Best times' }).getByRole('button');
    await expect(bestButtons15.nth(1)).toContainText('10:15 AM EST');

    if (testInfo.project.name === 'phone') {
      // ADR-0009: no swap buttons on phone; tapping the map opens the full-screen sheet.
      await expect(page.getByRole('button', { name: /Bigger map/ })).toHaveCount(0);
      await expect(page.getByRole('button', { name: /Bigger timeline/ })).toHaveCount(0);
      // Round 9 (ADR-0012): the Hours | Half hours toggle is desktop-only;
      // phone bars are always hours.
      await expect(page.getByRole('group', { name: 'Block size' })).toHaveCount(0);
      await page.getByTestId('phone-map-trigger').click();
      const sheet = page.getByRole('dialog', { name: 'Time zone map' });
      await expect(sheet).toBeVisible();
      await sheet.getByRole('button', { name: 'Close map' }).click();
      await expect(sheet).toBeHidden();
    } else {
      // --- round-9 desktop toggle: Hours | Half hours on the hint row below the bars ---
      const blockSizes = page.getByRole('group', { name: 'Block size' });
      const barsHint = page.locator('.tf-bars-hint');
      await expect(blockSizes).toBeVisible();
      await expect(blockSizes.getByRole('button', { name: 'Hours', exact: true })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      // The hint follows the granularity: "Blocks are hours; …".
      await expect(barsHint).toContainText('Blocks are hours');
      await blockSizes.getByRole('button', { name: 'Half hours' }).click();
      await expect(blockSizes.getByRole('button', { name: 'Half hours' })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      await expect(barsHint).toContainText('Blocks are half hours');
      await blockSizes.getByRole('button', { name: 'Hours', exact: true }).click();
      await expect(barsHint).toContainText('Blocks are hours');

      // --- bigger map swap ---
      await page.getByRole('button', { name: /Bigger map/ }).click();
      await expect(page.getByRole('button', { name: /Bigger timeline/ })).toBeVisible();
      // back to the normal timeline layout
      await page.getByRole('button', { name: /Bigger timeline/ }).click();
      await expect(page.getByRole('button', { name: /Bigger map/ }).first()).toBeVisible();
    }
  });
});
