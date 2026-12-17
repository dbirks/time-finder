/**
 * The first-visit intro (ADR-0022 item 8, README "First-visit intro", as
 * amended by ADR-0024 item 4 and ADR-0025): the promise headline leads, then
 * the logo, the name, then the sub line and the four steps — over frosted
 * glass, closed by Get started or Escape, and never shown again on that
 * device. Settings › About opens it again. Runs on both projects.
 */

import { expect, test } from '@playwright/test';

import { pinClock } from './helpers';

test.describe('the first-visit intro', () => {
  test('the final copy, in the ADR-0025 order, with four steps', async ({ page }) => {
    await pinClock(page);
    await page.goto('/');
    const intro = page.getByTestId('intro-dialog');
    await expect(intro).toBeVisible();
    await expect(intro).toHaveAttribute('aria-modal', 'true');
    // ADR-0024 item 4: the dialog is named "timezone pie" — lower case — via
    // the wordmark element; the h1 is the promise headline.
    await expect(page.getByRole('dialog', { name: 'timezone pie' })).toBeVisible();
    const card = intro.locator('.tf-intro-card');
    await expect(card.locator('.tf-intro-logo svg')).toBeVisible();
    // ADR-0025: the headline leads, then the logo, then the name, then the
    // sub line.
    const heading = card.getByRole('heading', { level: 1 });
    await expect(heading).toHaveText('Find a good time to meet with your team.');
    await expect(heading).toHaveCount(1);
    const name = card.locator('.tf-intro-name');
    await expect(name).toHaveText('timezone pie');
    const order = await intro.evaluate((el) => {
      const card = el.querySelector('.tf-intro-card')!;
      const h = card.querySelector('h1')!;
      const l = card.querySelector('.tf-intro-logo')!;
      const n = card.querySelector('.tf-intro-name')!;
      const s = card.querySelector('.tf-intro-sub')!;
      const before = (a: Element, b: Element) =>
        !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
      return {
        label: el.getAttribute('aria-labelledby') === n.id,
        hBeforeLogo: before(h, l),
        logoBeforeName: before(l, n),
        hBeforeName: before(h, n),
        nameBeforeSub: before(n, s),
      };
    });
    expect(order.label).toBe(true);
    expect(order.hBeforeLogo).toBe(true);
    expect(order.logoBeforeName).toBe(true);
    expect(order.hBeforeName).toBe(true);
    expect(order.nameBeforeSub).toBe(true);
    // The vertical order matches the DOM order: headline above logo above
    // name above sub (bounding boxes), and the logo sits closer to the name
    // than to the headline so the two read as one unit (ADR-0025).
    const hb = (await heading.boundingBox())!;
    const lb = (await card.locator('.tf-intro-logo').boundingBox())!;
    const nb = (await name.boundingBox())!;
    const sb = (await intro.locator('.tf-intro-sub').boundingBox())!;
    expect(hb.y + hb.height).toBeLessThanOrEqual(lb.y);
    expect(lb.y + lb.height).toBeLessThanOrEqual(nb.y);
    expect(nb.y + nb.height).toBeLessThanOrEqual(sb.y);
    const headToLogo = lb.y - (hb.y + hb.height);
    const logoToName = nb.y - (lb.y + lb.height);
    expect(logoToName).toBeLessThan(headToLogo);
    expect(logoToName).toBeGreaterThanOrEqual(0);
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
        name: cs('.tf-intro-name'),
        sub: cs('.tf-intro-sub'),
        step: cs('li'),
        radius: getComputedStyle(el).borderTopLeftRadius,
        width: Math.round(box.width),
        inner: window.innerWidth,
      };
    });
    // The headline keeps the old wordmark heading's 30 px 900; the name under
    // it is about 22 px (ADR-0024 item 4).
    expect(sizes.h1.size).toBe('30px');
    expect(sizes.h1.weight).toBe('900');
    expect(sizes.name.size).toBe('22px');
    expect(sizes.sub.size).toBe('16px');
    expect(sizes.step.size).toBe('15px');
    expect(sizes.radius).toBe('32px');
    expect(sizes.width).toBeLessThanOrEqual(Math.min(400, sizes.inner - 28));
  });

  test('it fits 390×844 and 375×667 without scrolling (ADR-0024 item 4, ADR-0025)', async ({
    page,
  }) => {
    await pinClock(page);
    for (const viewport of [
      { width: 390, height: 844 },
      { width: 375, height: 667 },
    ]) {
      await page.setViewportSize(viewport);
      // Each round starts unseen: the previous round's Get started click set
      // tf-intro-seen.
      await page.addInitScript(() => {
        window.localStorage.removeItem('tf-intro-seen');
      });
      await page.goto('/');
      const intro = page.getByTestId('intro-dialog');
      await expect(intro).toBeVisible();
      // The whole card is on screen and nothing scrolls: the overlay is fixed
      // and the document keeps its viewport size.
      const box = (await intro.locator('.tf-intro-card').boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
      const metrics = await page.evaluate(() => ({
        scrollHeight: document.documentElement.scrollHeight,
        scrollWidth: document.documentElement.scrollWidth,
        innerHeight: window.innerHeight,
        innerWidth: window.innerWidth,
      }));
      expect(metrics.scrollHeight, JSON.stringify(metrics)).toBeLessThanOrEqual(
        metrics.innerHeight,
      );
      expect(metrics.scrollWidth, JSON.stringify(metrics)).toBeLessThanOrEqual(metrics.innerWidth);
      await page.getByTestId('intro-get-started').click();
      await expect(page.getByTestId('intro-dialog')).toBeHidden();
    }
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
