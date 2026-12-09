import { expect, test } from '@playwright/test';

import { pinClock, setupWorkedExample } from './helpers';

const PHONE_VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 375, height: 667 },
] as const;

test.describe('phone scroll and viewport fit (ADR-0013 item 5)', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'Phone-only ADR-0013 scroll tests');
    await pinClock(page);
  });

  for (const vp of PHONE_VIEWPORTS) {
    test(`landing fits without document scroll at ${vp.width}x${vp.height}`, async ({ page }) => {
      await page.setViewportSize(vp);
      await page.goto('/');

      const svg = page.locator('.tf-hero-map svg');
      await expect(svg).toBeVisible();

      await expect(page.locator('.tf-hero-sub')).toHaveCount(0);
      await expect(page.locator('.tf-hero-helper')).toHaveCount(0);
      await expect(
        page.getByRole('heading', { level: 1, name: /Add everyone.s time zones/ }),
      ).toHaveClass(/tf-sr/);
      await expect(page.getByRole('button', { name: /Find a time/ })).toBeDisabled();

      const metrics = await page.evaluate(() => {
        const se = document.scrollingElement!;
        const htmlCs = getComputedStyle(document.documentElement);
        const bodyCs = getComputedStyle(document.body);
        const header = document
          .querySelector('[data-testid="app-header"]')!
          .getBoundingClientRect();
        const hero = document.querySelector('.tf-hero')!.getBoundingClientRect();
        const disc = document.querySelector('.tf-hero-map svg')!.getBoundingClientRect();
        const landing = document.querySelector('.tf-landing')!;
        return {
          innerHeight: window.innerHeight,
          scrollHeight: se.scrollHeight,
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
          htmlOverscroll: htmlCs.overscrollBehavior,
          bodyOverscroll: bodyCs.overscrollBehavior,
          headerBottom: header.bottom,
          heroBottom: hero.bottom,
          discTop: disc.top,
          discBottom: disc.bottom,
          landingClientH: landing.clientHeight,
          landingScrollH: landing.scrollHeight,
        };
      });

      expect(metrics.scrollHeight).toBeLessThanOrEqual(metrics.innerHeight + 1);
      expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth);
      expect(metrics.htmlOverscroll).toBe('none');
      expect(metrics.bodyOverscroll).toBe('none');
      expect(metrics.discTop).toBeGreaterThanOrEqual(metrics.headerBottom - 1);
      expect(metrics.discTop).toBeGreaterThanOrEqual(metrics.heroBottom - 1);
      expect(metrics.discBottom).toBeLessThanOrEqual(metrics.innerHeight + 1);
      expect(metrics.landingScrollH).toBeLessThanOrEqual(metrics.landingClientH + 1);

      await page.evaluate(() => window.scrollTo(0, 200));
      const scrollY = await page.evaluate(() => window.scrollY);
      expect(scrollY).toBe(0);
    });

    test(`results keep header and bottom bar pinned after scrolling at ${vp.width}x${vp.height}`, async ({
      page,
    }) => {
      await page.setViewportSize(vp);
      await setupWorkedExample(page);

      const before = await page.evaluate(() => {
        const header = document
          .querySelector('[data-testid="app-header"]')!
          .getBoundingClientRect();
        const bottom = document
          .querySelector('[data-testid="output-actions"]')!
          .getBoundingClientRect();
        return {
          innerHeight: window.innerHeight,
          headerTop: header.top,
          bottomBottom: bottom.bottom,
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
        };
      });

      expect(before.scrollWidth).toBeLessThanOrEqual(before.clientWidth);
      expect(Math.abs(before.headerTop)).toBeLessThanOrEqual(1);
      expect(Math.abs(before.bottomBottom - before.innerHeight)).toBeLessThanOrEqual(1);

      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));

      const after = await page.evaluate(() => {
        const header = document
          .querySelector('[data-testid="app-header"]')!
          .getBoundingClientRect();
        const bottom = document
          .querySelector('[data-testid="output-actions"]')!
          .getBoundingClientRect();
        return {
          scrollY: window.scrollY,
          innerHeight: window.innerHeight,
          headerTop: header.top,
          bottomBottom: bottom.bottom,
        };
      });

      expect(after.scrollY).toBeGreaterThan(0);
      expect(Math.abs(after.headerTop)).toBeLessThanOrEqual(1);
      expect(Math.abs(after.bottomBottom - after.innerHeight)).toBeLessThanOrEqual(1);
    });
  }

  test('short viewport (320x568) scrolls middle landing region without sliding the document', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto('/?zones=America/New_York');
    await expect(page.locator('.tf-hero-map svg')).toBeVisible();

    const metrics = await page.evaluate(() => {
      const se = document.scrollingElement!;
      const landing = document.querySelector('.tf-landing')!;
      landing.scrollTop = 40;
      return {
        innerHeight: window.innerHeight,
        scrollHeight: se.scrollHeight,
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
        landingClientH: landing.clientHeight,
        landingScrollH: landing.scrollHeight,
        landingScrollTop: landing.scrollTop,
        docScrollY: window.scrollY,
      };
    });

    expect(metrics.scrollHeight).toBeLessThanOrEqual(metrics.innerHeight + 1);
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth);
    expect(metrics.landingScrollH).toBeGreaterThan(metrics.landingClientH);
    expect(metrics.landingScrollTop).toBeGreaterThan(0);
    expect(metrics.docScrollY).toBe(0);
  });
});
