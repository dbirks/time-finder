/**
 * The first-visit intro (ADR-0022 item 8, README "First-visit intro"): the
 * final copy — title, lead, sub and four steps — over frosted glass, closed by
 * Get started or Escape, and never shown again on that device. Settings › About
 * opens it again. Runs on both projects.
 */

import { expect, test } from '@playwright/test';

import { pinClock } from './helpers';

test.describe('the first-visit intro', () => {
  test('the final copy, in the right order, with four steps', async ({ page }) => {
    await pinClock(page);
    await page.goto('/');
    const intro = page.getByTestId('intro-dialog');
    await expect(intro).toBeVisible();
    await expect(intro).toHaveAttribute('aria-modal', 'true');
    const card = intro.locator('.tf-intro-card');
    await expect(card.locator('.tf-intro-logo svg')).toBeVisible();
    // Round 22 (ADR-0023): the wordmark reads "timezone pie", lower case.
    await expect(card.getByRole('heading', { level: 1, name: 'timezone pie' })).toBeVisible();
    await expect(intro.locator('.tf-intro-lead')).toHaveText(
      'Find a good time to meet with your team.',
    );
    await expect(intro.locator('.tf-intro-sub')).toHaveText(
      'A top-down view of the world, with the time zones spread out like slices of a pie.',
    );
    // Item 33: four steps, and no leftovers from the earlier copy decks.
    const steps = intro.locator('.tf-intro-steps li');
    await expect(steps).toHaveText([
      "Add everyone's time zones. Tap the map, or use search.",
      'Slide the time bar at the bottom to try different times.',
      'Compare time zones for a closer look.',
      'Pick a time and add it to your calendar.',
    ]);
    expect(await steps.count()).toBe(4);
    await expect(intro.getByText(/Slide the beads/i)).toHaveCount(0);
    await expect(intro.getByRole('button', { name: 'Get started' })).toHaveCount(1);

    const sizes = await card.evaluate((el) => {
      const cs = (sel: string) => {
        const node = el.querySelector(sel)!;
        const style = getComputedStyle(node);
        return { size: style.fontSize, weight: style.fontWeight };
      };
      const box = el.getBoundingClientRect();
      return {
        h1: cs('h1'),
        lead: cs('.tf-intro-lead'),
        sub: cs('.tf-intro-sub'),
        step: cs('li'),
        radius: getComputedStyle(el).borderTopLeftRadius,
        width: Math.round(box.width),
        inner: window.innerWidth,
      };
    });
    expect(sizes.h1.size).toBe('30px');
    expect(sizes.lead.size).toBe('21px');
    expect(sizes.lead.weight).toBe('900');
    expect(sizes.sub.size).toBe('16px');
    expect(sizes.step.size).toBe('15px');
    expect(sizes.radius).toBe('32px');
    expect(sizes.width).toBeLessThanOrEqual(Math.min(400, sizes.inner - 28));
  });

  test('Get started closes it, sets tf-intro-seen, and survives a reload', async ({
    page,
  }, testInfo) => {
    await pinClock(page);
    await page.goto('/');
    await page.getByTestId('intro-get-started').click();
    await expect(page.getByTestId('intro-dialog')).toBeHidden();
    expect(await page.evaluate(() => localStorage.getItem('tf-intro-seen'))).toBe('1');
    await page.reload();
    await expect(page.getByTestId('intro-dialog')).toBeHidden();
    // The screen underneath is the one screen with the device's own zone.
    await expect(page.getByTestId('one-screen')).toBeVisible();
    if (testInfo.project.name === 'phone') {
      await expect(page.getByTestId('search-fab-badge')).toHaveText('1');
    } else {
      await expect(page.getByTestId('desk-count')).toHaveText('1');
    }
  });

  test('Escape closes it too, without marking it seen', async ({ page }) => {
    await pinClock(page);
    await page.goto('/');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('intro-dialog')).toBeHidden();
    expect(await page.evaluate(() => localStorage.getItem('tf-intro-seen'))).toBeNull();
    // So a fresh load asks again.
    await page.reload();
    await expect(page.getByTestId('intro-dialog')).toBeVisible();
  });

  test('Settings › About timezone pie opens it again', async ({ page }) => {
    await pinClock(page);
    await page.goto('/');
    await page.getByTestId('intro-get-started').click();
    await page.getByTestId('settings-button').click();
    await page.getByTestId('settings-about').click();
    await expect(page.getByTestId('intro-dialog')).toBeVisible();
    await expect(page.getByRole('dialog', { name: 'Settings' })).toBeHidden();
    await page.getByTestId('intro-get-started').click();
  });

  test('it does not move the screen behind it', async ({ page }) => {
    await pinClock(page);
    await page.goto('/');
    const withIntro = await page.evaluate(() => {
      const b = document.querySelector('.tf-header')!.getBoundingClientRect();
      return { x: b.x, y: b.y, w: b.width, scroll: document.documentElement.scrollHeight };
    });
    await page.getByTestId('intro-get-started').click();
    await expect(page.getByTestId('intro-dialog')).toBeHidden();
    const without = await page.evaluate(() => {
      const b = document.querySelector('.tf-header')!.getBoundingClientRect();
      return { x: b.x, y: b.y, w: b.width, scroll: document.documentElement.scrollHeight };
    });
    expect(without).toEqual(withIntro);
  });
});
