/**
 * The calendar menu (ADR-0015 item 4) on the one screen: the primary dock
 * button opens it, the compose links carry UTC instants, and the .ics /
 * copy-as-text paths work. ADR-0019: one layout, so this runs on both projects.
 */

import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

import { openWorkedExample, pinClock } from './helpers';

test.describe('add to calendar menu', () => {
  test.beforeEach(async ({ page }) => {
    // Worked example, 30 minutes at 10:00 AM EST = 15:00–15:30 UTC.
    await openWorkedExample(page);
  });

  test('opens with click and keyboard, navigates with arrow keys, and closes on Escape', async ({
    page,
  }) => {
    const trigger = page.getByTestId('add-to-calendar-btn');
    await expect(trigger).toBeVisible();
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');

    await trigger.click();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    const menu = page.getByRole('menu', { name: 'Add to calendar' });
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('menuitem')).toHaveCount(5);

    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(trigger).toBeFocused();

    await trigger.press('ArrowDown');
    await expect(menu).toBeVisible();
    const google = menu.getByRole('menuitem', { name: /Google Calendar/ });
    const outlookWork = menu.getByRole('menuitem', { name: /Outlook · work or school/ });
    const copy = menu.getByRole('menuitem', { name: /Copy as text/ });
    await expect(google).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(outlookWork).toBeFocused();
    await page.keyboard.press('End');
    await expect(copy).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test('provides Google Calendar, Outlook M365 and Outlook.com compose links', async ({ page }) => {
    await page.getByTestId('add-to-calendar-btn').click();
    const menu = page.getByRole('menu', { name: 'Add to calendar' });

    const google = menu.getByRole('menuitem', { name: /Google Calendar/ });
    await expect(google).toHaveAttribute('target', '_blank');
    await expect(google).toHaveAttribute('rel', 'noopener noreferrer');
    const href = await google.getAttribute('href');
    expect(href).toBeTruthy();
    const url = new URL(href!);
    expect(url.origin + url.pathname).toBe('https://calendar.google.com/calendar/render');
    expect(url.searchParams.get('action')).toBe('TEMPLATE');
    expect(url.searchParams.get('dates')).toBe('20261207T150000Z/20261207T153000Z');
    expect(url.searchParams.get('details')).toContain('America/New_York');
    expect(url.searchParams.get('details')).toContain('Asia/Kolkata');
    expect(url.searchParams.get('details')).toContain('Planned with Time Finder');

    const o365 = menu.getByRole('menuitem', { name: /Outlook · work or school/ });
    await expect(o365).toHaveAttribute(
      'href',
      /^https:\/\/outlook\.office\.com\/calendar\/0\/deeplink\/compose/,
    );
    const outlook = menu.getByRole('menuitem', { name: /Outlook\.com/ });
    await expect(outlook).toHaveAttribute(
      'href',
      /^https:\/\/outlook\.live\.com\/calendar\/0\/deeplink\/compose/,
    );
  });

  test('downloads an .ics file with the exact UTC times', async ({ page }) => {
    await page.getByTestId('add-to-calendar-btn').click();
    const menu = page.getByRole('menu', { name: 'Add to calendar' });
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      menu.getByRole('menuitem', { name: /Apple Calendar & others/ }).click(),
    ]);
    const path = await download.path();
    expect(path).toBeTruthy();
    if (path) {
      const content = await readFile(path, 'utf8');
      expect(content).toContain('DTSTART:20261207T150000Z');
      expect(content).toContain('DTEND:20261207T153000Z');
    }
  });

  test('copies the summary text to the clipboard', async ({ page, context }) => {
    const origin = new URL(page.url()).origin;
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });

    await page.getByTestId('add-to-calendar-btn').click();
    const menu = page.getByRole('menu', { name: 'Add to calendar' });
    await menu.getByRole('menuitem', { name: /Copy as text/ }).click();

    const text = await page.evaluate(() => navigator.clipboard.readText());
    expect(text).toContain('Asia/Kolkata');
    expect(text).toContain('tzdb');
  });
});

test.describe('the one screen below two zones', () => {
  test('the primary button adds zones instead of exporting', async ({ page }) => {
    // A clean device: one zone (the device's own), so no export yet.
    await page.addInitScript(() => {
      try {
        window.localStorage.clear();
        window.localStorage.setItem('tf-intro-seen', '1');
      } catch {
        /* ignore */
      }
    });
    await pinClock(page);
    await page.goto('/');
    await expect(page.getByTestId('add-zones-btn')).toBeVisible();
    await expect(page.getByTestId('add-to-calendar-btn')).toHaveCount(0);
    await page.getByTestId('add-zones-btn').click();
    await expect(page.getByTestId('zone-picker')).toBeVisible();
  });
});
