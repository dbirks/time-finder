/**
 * Share links (ADR-0011): hydration from the URL, the header Share popover and
 * the "opened from a shared link" banner. Desktop and phone projects.
 */

import { expect, test } from '@playwright/test';

import { expectLinedUp, pinClock, skipIntro } from './helpers';

const ORIGIN_PATH = '/app';

const WORKED_LINK =
  '?zones=America/New_York,America/Los_Angeles,Asia/Kolkata&date=2026-12-07&len=30&at=10:00';

const shareUrl = (query: string): string => `${ORIGIN_PATH}${query}`;

const slider = (page: import('@playwright/test').Page) =>
  page.getByRole('slider', { name: 'Meeting start' });

test.describe('share links', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(
      testInfo.project.name === 'phone',
      'Desktop share popover; phone copy-at-once covered by onescreen.spec.ts',
    );
    await skipIntro(page);
    await pinClock(page);
  });

  test('opens the lined-up view on the linked time and keeps the URL', async ({ page }) => {
    await page.goto(shareUrl(WORKED_LINK));
    await expectLinedUp(page);

    const opened = page.url();
    expect(opened).toContain(ORIGIN_PATH);
    expect(opened).toContain('zones=America/New_York,America/Los_Angeles,Asia/Kolkata');

    // The link's date, length and time are applied. Round 10 removed the
    // "Check a time" input; the picked time shows in the answer headline.
    await expect(page.getByLabel('Date', { exact: true })).toHaveValue('2026-12-07');
    await expect(page.getByLabel('Length', { exact: true })).toHaveValue('30');
    await expect(page.getByTestId('headline')).toContainText('10:00 AM Eastern (EST)');
    await expect(slider(page)).toHaveAttribute('aria-valuetext', /10:00 AM EST, 30 minutes/);

    // Nothing in the app rewrote the address it was opened with.
    expect(page.url()).toBe(opened);
  });

  test('shows the opened-from-link banner and dismisses it', async ({ page }) => {
    await page.goto(shareUrl(WORKED_LINK));
    const banner = page.getByTestId('share-link-banner');
    await expect(banner).toBeVisible();
    await expect(banner).toContainText(
      'Opened from a shared link. Change anything; it’s only on your screen.',
    );
    await page.getByTestId('share-banner-dismiss').click();
    await expect(banner).toBeHidden();
    // Dismissing does not touch the address.
    expect(page.url()).toContain('at=10:00');
  });

  test('without at, opens on the best time and the popover then carries one', async ({ page }) => {
    await page.goto(
      shareUrl('?zones=America/New_York,America/Los_Angeles,Asia/Kolkata&date=2026-12-07&len=30'),
    );
    await expectLinedUp(page);
    // Worked example, 30 min: 10:00 AM EST is Best.
    await expect(slider(page)).toHaveAttribute('aria-valuetext', /10:00 AM EST/);

    await page.getByTestId('share-button').click();
    const popover = page.getByTestId('share-popover');
    await expect(popover).toBeVisible();
    expect(await page.getByTestId('share-url').textContent()).toMatch(/&at=10:00$/);
    await expect(popover).toContainText('Includes the time you picked');
  });

  test('on the add screen the link has no at and says so', async ({ page }) => {
    // One zone: no timeline, so nothing is picked yet.
    await page.goto(shareUrl('?zones=Asia/Kolkata&date=2026-12-07'));
    // Round 10: with one zone the dock button says what is missing
    // ("Add one more zone"), so anchor on its testid.
    await expect(page.getByTestId('line-up-btn')).toBeVisible();
    await page.getByTestId('share-button').click();
    const address = await page.getByTestId('share-url').textContent();
    expect(address).not.toContain('&at=');
    await expect(page.getByTestId('share-popover')).toContainText('No time picked yet');
  });

  test('drops zone ids the pinned tzdb does not know', async ({ page }) => {
    await page.goto(
      shareUrl('?zones=Asia/Kolkata,Mars/Olympus_Mons,America/New_York&date=2026-12-07&at=10:00'),
    );
    await expectLinedUp(page);
    await expect(page.getByRole('list', { name: /Zones/ }).getByRole('listitem')).toHaveCount(2);
    // The reference zone is the first surviving id, Asia/Kolkata.
    await expect(slider(page)).toHaveAttribute('aria-valuetext', /10:00 AM IST/);
  });

  test('resolves a wall time inside a DST gap to the first valid instant', async ({ page }) => {
    // America/New_York springs forward at 02:00 on 2027-03-14: 02:30 never
    // happens, so the linked meeting starts at 03:00 EDT.
    await page.goto(
      shareUrl('?zones=America/New_York,America/Los_Angeles&date=2027-03-14&at=02:30'),
    );
    await expectLinedUp(page);
    await expect(slider(page)).toHaveAttribute('aria-valuetext', /3:00 AM EDT/);
  });

  test('the Share popover copies the exact address', async ({ page, context }) => {
    await page.goto(shareUrl(WORKED_LINK));
    const origin = new URL(page.url()).origin;
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });

    const button = page.getByTestId('share-button');
    await expect(button).toBeVisible();
    await expect(button).toHaveAccessibleName('Share');
    await button.click();

    const popover = page.getByTestId('share-popover');
    await expect(popover).toBeVisible();
    await expect(popover).toContainText('Includes the time you picked');
    const address = await page.getByTestId('share-url').textContent();
    expect(address).toBe(`${origin}${shareUrl(WORKED_LINK)}`);

    await page.getByTestId('share-copy').click();
    await expect(page.getByTestId('share-copy')).toHaveText('Copied');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      `${origin}${shareUrl(WORKED_LINK)}`,
    );
  });

  test('Share is present from the first zone and Escape closes the popover', async ({ page }) => {
    await page.goto('/');
    // The device zone is pre-added, so Share is already there; removing every
    // zone is what hides it again.
    await expect(page.getByTestId('share-button')).toBeVisible();
    await page.getByTestId('share-button').click();
    await expect(page.getByTestId('share-popover')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('share-popover')).toBeHidden();
    await expect(page.getByTestId('share-button')).toBeFocused();
  });
});

test.describe('share links on phone', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(
      true,
      'Round-10 phone share popover superseded by copy-at-once (ADR-0018); covered by onescreen.spec.ts',
    );
    test.skip(testInfo.project.name !== 'phone', 'Phone-only share layout checks');
    await skipIntro(page);
    await pinClock(page);
    await page.goto(shareUrl(WORKED_LINK));
    await expectLinedUp(page);
  });

  test('the button is icon-only with the name still "Share", and the popover fits', async ({
    page,
  }) => {
    const button = page.getByTestId('share-button');
    await expect(button).toBeVisible();
    await expect(button).toHaveAccessibleName('Share');
    const box = await button.boundingBox();
    expect(box).not.toBeNull();
    // Icon only: a square touch target, no room for the word.
    expect(box!.width).toBeLessThanOrEqual(60);

    await button.click();
    const popover = page.getByTestId('share-popover');
    await expect(popover).toBeVisible();
    const panel = await popover.boundingBox();
    const viewport = page.viewportSize()!;
    expect(panel).not.toBeNull();
    expect(panel!.x).toBeGreaterThanOrEqual(0);
    expect(panel!.x + panel!.width).toBeLessThanOrEqual(viewport.width);
    expect(panel!.width).toBeLessThanOrEqual(viewport.width - 16);
  });
});
