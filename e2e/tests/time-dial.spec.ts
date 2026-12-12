import { expect, test } from '@playwright/test';

import { pinClock, skipIntro } from './helpers';

test.describe('24-hour time dial on the start screen (ADR-0017 item 1)', () => {
  test('slides time, updates map and night shading, keeps detent, and returns to now', async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name === 'phone',
      'Time dial is desktop-only (ADR-0018); phone uses SkyBeads',
    );
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => {
      consoleErrors.push(err.message);
    });

    await skipIntro(page);
    await pinClock(page);
    await page.goto('/');

    const slider = page.getByRole('slider', { name: 'Time dial' });
    await expect(slider).toBeVisible();

    const dialBox = await page.getByTestId('time-dial').boundingBox();
    expect(dialBox).not.toBeNull();
    if (testInfo.project.name === 'phone') {
      expect(dialBox!.height).toBeLessThanOrEqual(56);
    }

    const readout = page.getByTestId('time-dial-readout');
    const mapSvg = page.locator('.tf-hero-map svg');
    const nightPath = page.locator('.tf-hero-map svg .tf-map-night').first();

    await expect(readout).toHaveText('10:00 AM EST');
    await expect(slider).toHaveAttribute('aria-valuetext', '10:00 AM EST, now');
    await expect(mapSvg).toHaveAttribute('aria-label', /at 10:00 AM EST/);
    await expect(page.getByRole('button', { name: 'Now' })).toHaveCount(0);

    const nightDBefore = await nightPath.getAttribute('d');
    expect(nightDBefore).toBeTruthy();

    // ArrowRight x8 = +2 hours (8 * 15 min)
    await slider.focus();
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press('ArrowRight');
    }

    await expect(readout).toHaveText('12:00 PM EST');
    await expect(slider).toHaveAttribute('aria-valuetext', '12:00 PM EST, in 2 hours');
    await expect(mapSvg).toHaveAttribute('aria-label', /at 12:00 PM EST/);
    await expect(page.getByRole('button', { name: 'Now' })).toBeVisible();

    const nightDAfter = await nightPath.getAttribute('d');
    expect(nightDAfter).toBeTruthy();
    expect(nightDAfter).not.toBe(nightDBefore);

    // Home returns to now
    await page.keyboard.press('Home');
    await expect(readout).toHaveText('10:00 AM EST');
    await expect(slider).toHaveAttribute('aria-valuetext', '10:00 AM EST, now');
    await expect(mapSvg).toHaveAttribute('aria-label', /at 10:00 AM EST/);
    await expect(nightPath).toHaveAttribute('d', nightDBefore!);
    await expect(page.getByRole('button', { name: 'Now' })).toHaveCount(0);

    // Drag 10 px off now stays on now (detent)
    const sliderBox = await slider.boundingBox();
    expect(sliderBox).not.toBeNull();
    const cx = sliderBox!.x + sliderBox!.width / 2;
    const cy = sliderBox!.y + sliderBox!.height / 2;

    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx - 10, cy, { steps: 3 });
    await page.mouse.up();

    await expect(readout).toHaveText('10:00 AM EST');
    await expect(slider).toHaveAttribute('aria-valuetext', '10:00 AM EST, now');
    await expect(nightPath).toHaveAttribute('d', nightDBefore!);
    await expect(page.getByRole('button', { name: 'Now' })).toHaveCount(0);

    // Drag past detent moves time, and the Now button returns to live now
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx - 120, cy, { steps: 6 });
    await page.mouse.up();

    await expect(readout).not.toHaveText('10:00 AM EST');
    const nowBtn = page.getByRole('button', { name: 'Now' });
    await expect(nowBtn).toBeVisible();
    await expect(nightPath).not.toHaveAttribute('d', nightDBefore!);

    await nowBtn.click();
    await expect(readout).toHaveText('10:00 AM EST');
    await expect(slider).toHaveAttribute('aria-valuetext', '10:00 AM EST, now');
    await expect(mapSvg).toHaveAttribute('aria-label', /at 10:00 AM EST/);
    await expect(nightPath).toHaveAttribute('d', nightDBefore!);
    await expect(nowBtn).toHaveCount(0);

    expect(consoleErrors).toEqual([]);
  });
});
