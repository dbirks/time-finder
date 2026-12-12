import { expect, test } from '@playwright/test';

import {
  addZoneFromSearch,
  expectLinedUp,
  lineUpButton,
  pinClock,
  setupWorkedExample,
  skipIntro,
  zoneChips,
} from './helpers';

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
    test.skip(
      testInfo.project.name === 'phone',
      'Desktop results flow; phone covered by onescreen.spec.ts',
    );
    await skipIntro(page);
    await pinClock(page);
    await page.goto('/');

    const chips = zoneChips(page);

    // --- add IST through the search combobox (country "India") ---
    // Phone trays hide the zone name (round 10): assert on the code instead.
    await addZoneFromSearch(page, 'india', /^India\b/);
    await expect(chips.getByText('IST', { exact: true })).toBeVisible();

    // --- add PST: pick by option name so the test does not depend on
    // whether "pst" ranks Pacific or Philippine first ---
    await addZoneFromSearch(page, 'pst', /Pacific Standard Time/);
    await expect(chips.getByText('PST', { exact: true })).toBeVisible();

    // --- line up ---
    await expect(lineUpButton(page)).toBeEnabled();
    await lineUpButton(page).click();

    // Length defaults to 30 min; set it explicitly to be deterministic.
    await page.getByLabel('Length', { exact: true }).selectOption('30 min');

    // --- headline ---
    await expect(
      page.getByRole('heading', {
        level: 1,
        name: '10:00 AM Eastern (EST) looks like the best time',
      }),
    ).toBeVisible();

    // --- When it works (round 10, ADR-0015): ranges, Best first ---
    // 10:00 AM EST (best) and 8:30 PM EST (ok), as 30-minute windows.
    const best = page.getByRole('region', { name: 'When it works' });
    const bestButtons = best.getByRole('button');
    await expect(bestButtons.first()).toContainText('10:00–10:30 AM EST');
    await expect(bestButtons.nth(1)).toContainText('8:30–9:00 PM EST');

    // --- slider (round 11 "Snapping": arrows move whole blocks) ---
    const slider = page.getByRole('slider', { name: 'Meeting start' });
    await expect(slider).toHaveAttribute('aria-valuetext', /10:00 AM/);
    await slider.focus();
    await slider.press('ArrowRight');
    // One block = one hour in the Hours view: 10:00 -> 11:00, never 10:15.
    await expect(slider).toHaveAttribute('aria-valuetext', /11:00 AM/);

    // In the Hours view the handle start is always on a whole hour (:00):
    // aria-valuenow is a multiple of the 4-slot hour block, whatever the keys.
    for (let i = 0; i < 4; i++) {
      await slider.press('ArrowRight');
      expect(Number(await slider.getAttribute('aria-valuenow')) % 4).toBe(0);
    }
    await slider.press('End');
    expect(Number(await slider.getAttribute('aria-valuenow')) % 4).toBe(0);
    await slider.press('Home');
    await expect(slider).toHaveAttribute('aria-valuetext', /12:00 AM/);
    await slider.press('ArrowRight');
    await expect(slider).toHaveAttribute('aria-valuetext', /1:00 AM/);

    // --- round-9 Everyone pills: rated by the best start inside each hour ---
    await expect(page.locator('.tf-bars__allpill--best title').first()).toHaveText(
      '10:00 AM: Best',
    );
    await expect(page.locator('.tf-bars__allpill--ok title').first()).toHaveText('8:00 PM: OK');

    // --- 15 min: 10:15 AM becomes Best too, so the Best window covers it
    // ("any 15 min inside"). ---
    await page.getByLabel('Length', { exact: true }).selectOption('15 min');
    const bestButtons15 = page.getByRole('region', { name: 'When it works' }).getByRole('button');
    await expect(bestButtons15.first()).toContainText('10:00–10:30 AM EST');
    await expect(bestButtons15.first()).toContainText('any 15 min inside');

    if (testInfo.project.name === 'phone') {
      // ADR-0009: no swap buttons on phone; the mini map disc in the answer
      // card opens the full-screen sheet (round 10, ADR-0015).
      await expect(page.getByRole('button', { name: /Bigger map/ })).toHaveCount(0);
      await expect(page.getByRole('button', { name: /Bigger timeline/ })).toHaveCount(0);
      // Round 9 (ADR-0012): the Hours | Half hours toggle is desktop-only;
      // phone bars are always hours.
      await expect(page.getByRole('group', { name: 'Block size' })).toHaveCount(0);
      await page.getByTestId('phone-map-trigger').click();
      const sheet = page.getByRole('dialog', { name: 'Time zone map' });
      await expect(sheet).toBeVisible();
      await expect(sheet.getByTestId('map-sheet-title')).toContainText('Map at');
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
      // Round 11: the hint is one constant sentence beside the toggle;
      // the toggle changes the bars, not the hint.
      await expect(barsHint).toHaveText("Drag the handle. Colours follow each place's sky.");
      await blockSizes.getByRole('button', { name: 'Half hours' }).click();
      await expect(blockSizes.getByRole('button', { name: 'Half hours' })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      await expect(barsHint).toHaveText("Drag the handle. Colours follow each place's sky.");
      await blockSizes.getByRole('button', { name: 'Hours', exact: true }).click();

      // --- round 10 (ADR-0015): no swap buttons; a small map card sits in
      // the right column and "‹ Zones" returns to the start screen ---
      await expect(page.getByRole('button', { name: /Bigger map/ })).toHaveCount(0);
      await expect(page.getByRole('button', { name: /Bigger timeline/ })).toHaveCount(0);
      await expect(page.locator('.tf-side .tf-map-card')).toBeVisible();
      await page.getByTestId('zones-back-btn').click();
      await expect(lineUpButton(page)).toBeVisible();
    }
  });
});

test.describe('round 10 day bars (ADR-0015)', () => {
  test.beforeEach(async ({}, testInfo) => {
    test.skip(
      testInfo.project.name === 'phone',
      'Desktop results day bars; phone covered by onescreen.spec.ts',
    );
  });

  test('no brackets; rows start 44 units down; the handle frame covers whole blocks', async ({
    page,
  }, testInfo) => {
    await skipIntro(page);
    await pinClock(page);
    await page.goto('/');
    await addZoneFromSearch(page, 'india', /^India\b/);
    await addZoneFromSearch(page, 'pst', /Pacific Standard Time/);
    await expect(lineUpButton(page)).toBeEnabled();
    await lineUpButton(page).click();

    // Round 10 (Q3): the Best/OK brackets above the rows are gone, and the
    // rows start 44 units from the top of the bars viewBox.
    await expect(page.locator('.tf-bars__bracket')).toHaveCount(0);
    await expect(page.locator('.tf-bars__pill').first()).toHaveAttribute('y', '44');

    // Bars viewBox geometry, mirroring components/bars/geometry.ts
    // (desktop 1000/130/112, phone 380/50/6; phone bars are always hours).
    const phone = testInfo.project.name === 'phone';
    const lw = phone ? 50 : 130;
    const ew = phone ? 6 : 112;
    const vb = phone ? 380 : 1000;
    const X = (slot: number): number => lw + (slot / 96) * (vb - lw - ew);
    const frame = page.locator('.tf-bars__frame');

    // Default length 30 min at 10:00 AM EST (slot 40): the frame covers the
    // whole 10:00–11:00 hour block the meeting touches.
    await expect(frame).toHaveAttribute('x', String(X(40) - 2));
    await expect(frame).toHaveAttribute('width', String(X(44) - X(40) + 4));

    // Round 11 "Snapping": the handle moves by whole blocks. On desktop the
    // Half-hours view moves by half hours, so one press reaches 10:30 — the
    // frame covers exactly the 10:30–11:00 block the meeting touches (fix #3,
    // centred on the pill), with the exact time in the slider value.
    const slider = page.getByRole('slider', { name: 'Meeting start' });
    await slider.focus();
    if (phone) {
      // Phone bars are always hours: one press = one hour, start stays :00.
      await slider.press('ArrowRight');
      await expect(slider).toHaveAttribute('aria-valuetext', /11:00 AM/);
      expect(Number(await slider.getAttribute('aria-valuenow')) % 4).toBe(0);
      // Frame follows the 11:00–12:00 block.
      await expect(frame).toHaveAttribute('x', String(X(44) - 2));
      await expect(frame).toHaveAttribute('width', String(X(48) - X(44) + 4));
    } else {
      await page
        .getByRole('group', { name: 'Block size' })
        .getByRole('button', { name: 'Half hours' })
        .click();
      // One press = one half-hour block: 10:00 -> 10:30.
      await slider.press('ArrowRight');
      await expect(slider).toHaveAttribute('aria-valuetext', /10:30 AM/);
      // 10:30–11:00 touches exactly the 10:30–11:00 half-hour block.
      await expect(frame).toHaveAttribute('x', String(X(42) - 2));
      await expect(frame).toHaveAttribute('width', String(X(44) - X(42) + 4));
    }
  });

  // Wired in round 11: App.tsx computes `worksWindows(...)` and passes
  // `windows={works}` to <BestTimes>.
  test('shows "When it works" ranges instead of one row per 15 minutes', async ({ page }) => {
    await skipIntro(page);
    await pinClock(page);
    await page.goto('/');
    await addZoneFromSearch(page, 'india', /^India\b/);
    await addZoneFromSearch(page, 'pst', /Pacific Standard Time/);
    await lineUpButton(page).click();

    const works = page.getByRole('region', { name: 'When it works' });
    await expect(works).toBeVisible();
    const rows = works.getByRole('button');
    // 30 min: one Best window (10:00) and one OK window (8:30 PM).
    await expect(rows).toHaveCount(2);
    await expect(rows.first()).toContainText('10:00–10:30 AM EST');
    await expect(rows.first()).toContainText('Best');
    await expect(rows.first()).toContainText('IST 8:30–9:00 PM · PST 7:00–7:30 AM');
    await expect(rows.nth(1)).toContainText('8:30–9:00 PM EST');
    await expect(rows.nth(1)).toContainText('OK · everyone awake, nobody at work');
    // Tapping the OK window moves the handle to its first start.
    await rows.nth(1).click();
    await expect(page.getByRole('slider', { name: 'Meeting start' })).toHaveAttribute(
      'aria-valuetext',
      /8:30 PM/,
    );
  });
});

test.describe('round 11 answer card and result chips (ADR-0016)', () => {
  test.beforeEach(async ({}, testInfo) => {
    test.skip(
      testInfo.project.name === 'phone',
      'Desktop answer card; phone covered by onescreen.spec.ts',
    );
  });

  test('result chips have ×: 3→2 stays on results, 2→1 returns to the start screen', async ({
    page,
  }) => {
    await setupWorkedExample(page);
    const chips = zoneChips(page);
    await expect(chips.getByRole('listitem')).toHaveCount(3);

    // 3 → 2: still lined up, the removed chip is gone.
    await chips.getByRole('button', { name: /Remove India/ }).click();
    await expect(chips.getByRole('listitem')).toHaveCount(2);
    await expectLinedUp(page);

    // 2 → 1: below two zones the start screen comes back (the × is the only
    // way out — "‹ Zones" also works, but the store guards the stage).
    await chips.getByRole('button', { name: /Remove Pacific/ }).click();
    await expect(page.getByRole('slider', { name: 'Meeting start' })).toBeHidden();
    await expect(page.getByRole('button', { name: /Add one more zone/ })).toBeVisible();
  });

  test('nothing works: the headline leads with the least-bad group and the sub-line', async ({
    page,
  }) => {
    // PST/GMT/IST/AEDT on 7 Dec 2026, 60 min: no start works for everyone.
    await skipIntro(page);
    await pinClock(page);
    await page.goto(
      '/app?zones=America/Los_Angeles,Europe/London,Asia/Kolkata,Australia/Sydney&date=2026-12-07&len=60',
    );
    await expectLinedUp(page);

    await expect(page.getByTestId('headline')).toHaveText(
      'No great time. Least bad: around 3:00 AM Eastern (EST)',
    );
    await expect(page.getByTestId('headline-sub')).toHaveText(
      'Or around 3:00 PM Eastern (EST), or 9:00 PM Eastern (EST). ' +
        'Everyone stays between 7 AM and 9 PM except for 1 hour in total, added up across everyone.',
    );
    // No badge at all when nothing is good (the moon is gone).
    await expect(page.locator('.tf-rate')).toHaveCount(0);
    // The grouped least-bad rows carry the tied clusters, in hours not minutes.
    await expect(page.getByRole('region', { name: 'Least bad times' })).toContainText(
      'Around 12:00 AM PST',
    );
    await expect(page.getByRole('region', { name: 'Least bad times' })).toContainText(
      'Around 6:00 PM PST',
    );
  });

  test('clicking anywhere on the date field opens the picker', async ({ page }) => {
    // Stub showPicker before the app loads, so the click is observable.
    await page.addInitScript(() => {
      const w = window as unknown as { __datePickerCalls: number };
      w.__datePickerCalls = 0;
      HTMLInputElement.prototype.showPicker = function (this: HTMLInputElement) {
        void this;
        w.__datePickerCalls += 1;
      };
    });
    await setupWorkedExample(page);

    // Click on the text part of the field (not the native indicator).
    await page.getByLabel('Date', { exact: true }).click({ position: { x: 8, y: 8 } });
    await expect
      .poll(() =>
        page.evaluate(() => (window as unknown as { __datePickerCalls: number }).__datePickerCalls),
      )
      .toBeGreaterThan(0);
  });

  test('the per-zone time list is gone from the answer card', async ({ page }) => {
    await setupWorkedExample(page);
    await expect(page.locator('.tf-per')).toHaveCount(0);
    await expect(page.getByTestId('headline')).toHaveText(
      '10:00 AM Eastern (EST) looks like the best time',
    );
    // The badge is the thumb for Best.
    await expect(page.locator('.tf-rate--best')).toBeVisible();
  });
});
