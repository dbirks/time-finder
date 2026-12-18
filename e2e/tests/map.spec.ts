/**
 * The map (ADR-0022 item 3, README "The map", "The sun", "Touch and mouse on
 * the map"): the sun sits outside the rim and drags the time; nothing of the
 * removed layers is drawn; taps are calm (no name on a quick tap, the name
 * after a 250 ms hold) and the hint goes away for good after the first tap.
 * Runs on both projects.
 */

import { expect, test, type Page } from '@playwright/test';

import {
  ONE_ZONE_LINK,
  WORKED_LINK,
  clickPill,
  clickSliceByCode,
  clickTimeBarAtMinute,
  expectOneScreen,
  mapGeometry,
  pinClock,
  skipIntro,
  statusLine,
  sunGroup,
  timeBarMinute,
} from './helpers';

/** Press and hold the pointer on a slice's code label for `ms`. */
async function holdOnSlice(page: Page, code: RegExp, ms: number): Promise<void> {
  const box = await page.locator('.tf-map-code', { hasText: code }).boundingBox();
  expect(box, `code label ${code.source}`).not.toBeNull();
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(ms);
}

test.describe('the map', () => {
  test.beforeEach(async ({ page }) => {
    await skipIntro(page);
    await pinClock(page);
  });

  test('the sun is outside the rim, round, rayed and a slider', async ({ page }) => {
    await page.goto(WORKED_LINK);
    const geo = await mapGeometry(page);
    // README "The sun": centre at R + 30, disc r 13, 8 rays, a r 34 hit circle.
    expect(geo.sunDistance).toBeGreaterThan(geo.radius * 1.05);
    expect(geo.sunDistance).toBeLessThan(geo.radius * 1.25);
    expect(geo.sunWidth).toBeLessThanOrEqual(Math.round(geo.radius * 0.2));

    const shape = await sunGroup(page).evaluate((g) => ({
      rays: g.querySelectorAll('line').length,
      hit: g.querySelector('circle')?.getAttribute('r'),
      role: g.getAttribute('role'),
      label: g.getAttribute('aria-label'),
      transition: getComputedStyle(g).transitionDuration,
      color: g.querySelector('.tf-map-sun-body')?.getAttribute('fill'),
      view: (g.ownerSVGElement?.getAttribute('viewBox') ?? '') as string,
    }));
    expect(shape.rays).toBe(8);
    expect(shape.hit).toBe('34');
    expect(shape.role).toBe('slider');
    expect(shape.label).toBe('Drag the sun to change the time');
    // ADR-0024 item 6: the glide is the rAF follower's, not a CSS transition
    // any more, so the group carries no transition at all.
    expect(shape.transition).toBe('0s'); // no CSS transition; the follower glides it
    expect(shape.color).toBe('#F3D27C');
    // The viewBox leaves room for it: 10 10 780 780 around a 330-rim at 400,400.
    expect(shape.view).toBe('10 10 780 780');
  });

  test('dragging the sun a quarter turn moves the time by about six hours', async ({ page }) => {
    await page.goto(WORKED_LINK);
    const before = await timeBarMinute(page);
    expect(before).toBe(600);

    const geo = await mapGeometry(page);
    const sx = geo.sun.x - geo.cx;
    const sy = geo.sun.y - geo.cy;
    // Rotate the sun's offset by −90° (clockwise on screen) around the centre.
    const target = { x: geo.cx + sy, y: geo.cy - sx };
    await page.mouse.move(geo.sun.x, geo.sun.y);
    await page.mouse.down();
    await page.mouse.move(target.x, target.y, { steps: 12 });
    // The dragged sun follows the finger with no glide (README "Motion",
    // ADR-0024 item 6: the follower aims at the finger, and there is no CSS
    // transition to lag behind).
    const dragging = await sunGroup(page).evaluate((g) => ({
      cls: g.getAttribute('class') ?? '',
      duration: getComputedStyle(g).transitionDuration,
    }));
    expect(dragging.cls).toContain('dragging');
    expect(dragging.duration).toBe('0s');
    await page.mouse.up();

    const after = await timeBarMinute(page);
    const delta = Math.abs(after - before);
    expect(delta).toBeGreaterThanOrEqual(330); // ≈ 360 minutes
    expect(delta).toBeLessThanOrEqual(390);
    await expect(sunGroup(page)).toHaveClass(/tf-map-rim-sun/);
    expect((await sunGroup(page).getAttribute('class')) ?? '').not.toContain('dragging');
  });

  test('no night shading, no rim hours, no sky ring, no hover label (items 10–11)', async ({
    page,
  }) => {
    await page.goto(WORKED_LINK);
    await expect(page.locator('.tf-map-rim-hour')).toHaveCount(0);
    await expect(page.locator('.tf-map-hour-label')).toHaveCount(0);
    await expect(page.locator('[class*="night"]')).toHaveCount(0);
    await expect(page.locator('.tf-map-tip')).toHaveCount(0);
    // The disc still carries the ocean, the tint, the land, the gutters, the
    // codes, the added pills and the sun — in that order.
    const layers = await page.evaluate(() => ({
      ocean: document.querySelectorAll('.tf-map-ocean').length,
      tint: document.querySelectorAll('#tint path, .tf-slice').length,
      land: document.querySelectorAll('.tf-map-land').length,
      gutter: document.querySelectorAll('.tf-map-gutter-stroke').length,
      codes: document.querySelectorAll('.tf-map-code').length,
      pills: document.querySelectorAll('.tf-map-badge').length,
    }));
    expect(layers.ocean).toBe(1);
    expect(layers.tint).toBeGreaterThan(200);
    expect(layers.land).toBe(1);
    expect(layers.gutter).toBe(1);
    expect(layers.codes).toBeGreaterThanOrEqual(24);
    expect(layers.pills).toBe(3);
  });

  test('every half-hour zone is labelled (item 13)', async ({ page }) => {
    await page.goto(WORKED_LINK);
    const codes = await page
      .locator('.tf-map-code')
      .evaluateAll((els) => els.map((el) => el.textContent ?? ''));
    for (const code of ['NST', 'IRST', 'AFT', 'MMT']) {
      expect(codes, codes.join(',')).toContain(code);
    }
    // AEST/ACDT/ACST for the half-hour-down-under zones on this date.
    expect(codes.filter((c) => /^AC/.test(c)).length).toBeGreaterThanOrEqual(1);
    // Added zones show a pill instead of a bare code.
    for (const added of ['EST', 'PST']) {
      expect(codes).not.toContain(added);
    }
  });

  test('a quick tap never flashes the name; a 250 ms hold does (item 14)', async ({ page }) => {
    await page.goto(ONE_ZONE_LINK);
    await expect(statusLine(page)).toHaveText('Tap the map or search to add time zones.');

    await holdOnSlice(page, /^JST$/, 90);
    await expect(statusLine(page)).toHaveText('Tap the map or search to add time zones.');
    await page.waitForTimeout(300);
    await expect(statusLine(page)).toHaveText('JST · Japan · UTC+9');
    await page.mouse.up();
    await expect(statusLine(page)).toHaveText('Added JST · Japan · UTC+9');

    // The message clears after 2 s, and the hint is gone for good.
    await expect(statusLine(page)).toHaveText('', { timeout: 4000 });
    const stored = await page.evaluate(() => window.localStorage.getItem('tf-hint-gone'));
    expect(stored).toBe('1');
    await page.reload();
    await expectOneScreen(page);
    await expect(statusLine(page)).toHaveText('');
  });

  test('a tap on a slice toggles it, and the pill and count follow', async ({ page }) => {
    await page.goto(WORKED_LINK);
    const badge = page.getByTestId('search-fab-badge');
    const deskCount = page.getByTestId('desk-count');
    const count = async (): Promise<string | null> =>
      (await badge.count()) > 0 ? await badge.textContent() : await deskCount.textContent();
    expect(await count()).toBe('3');

    await clickSliceByCode(page, /^JST$/);
    expect(await count()).toBe('4');
    await expect(statusLine(page)).toHaveText('Added JST · Japan · UTC+9');
    const pill = page.locator('.tf-map-badge', { hasText: 'JST' });
    await expect(pill).toBeVisible();

    // Tapping the same slice again removes it: the status line goes quiet and
    // its code label is back on the ring. The pill is pointer-events: none, so
    // the tap goes in at the point it covers.
    await expect(statusLine(page)).toHaveText('', { timeout: 4000 });
    await clickPill(page, /^JST/);
    expect(await count()).toBe('3');
    await expect(statusLine(page)).toHaveText('Removed JST · Japan');
    await expect(page.locator('.tf-map-code', { hasText: /^JST$/ })).toBeVisible();
  });

  test('the hint differs below and from two zones up', async ({ page }) => {
    await page.goto(ONE_ZONE_LINK);
    await expect(statusLine(page)).toHaveText('Tap the map or search to add time zones.');
    await clickSliceByCode(page, /^JST$/);
    await expect(statusLine(page)).toHaveText('Added JST · Japan · UTC+9');
    await expect(statusLine(page)).toHaveText('', { timeout: 4000 });
    // With two zones and the hint retired, the line stays empty (README
    // "Status line and hint": the hint never comes back).
    await page.reload();
    await expect(statusLine(page)).toHaveText('');
  });

  test('moving from slice to slice names the new one at once', async ({ page }) => {
    await page.goto(ONE_ZONE_LINK);
    const jst = await page.locator('.tf-map-code', { hasText: /^JST$/ }).boundingBox();
    const gst = await page.locator('.tf-map-code', { hasText: /^GMT$/ }).boundingBox();
    expect(jst).not.toBeNull();
    expect(gst).not.toBeNull();
    await page.mouse.move(jst!.x + jst!.width / 2, jst!.y + jst!.height / 2);
    await page.mouse.down();
    await page.mouse.move(gst!.x + gst!.width / 2, gst!.y + gst!.height / 2, { steps: 20 });
    await expect(statusLine(page)).toHaveText('GMT · Greenwich · UTC+0');
    await page.mouse.up();
    await expect(statusLine(page)).toContainText('Added GMT');
  });

  test('the map label names the time and the added zones', async ({ page }) => {
    await page.goto(WORKED_LINK);
    const label = await page.getByRole('group', { name: /Pie slices/ }).getAttribute('aria-label');
    expect(label).toContain('Map seen from above the North Pole at 10:00 am EST.');
    expect(label).toContain('Added: EST, PST, IST.');
  });

  test('the sun never jumps: a fast scrub keeps every frame inside the follower limit (ADR-0024 item 6)', async ({
    page,
  }) => {
    await page.goto(WORKED_LINK);
    await expect(timeBarMinute(page)).resolves.toBe(600);

    // Watch the follower's own writes: it sets the SVG `transform` attribute
    // imperatively (never through React), so every transform-attribute
    // mutation on the group is one follower tick, with the longitude it is
    // heading to (data-subsolar-lon; north draws −lon) beside it. Sampling
    // the ticks this way avoids racing the follower inside a frame, and the
    // mutation times are the frame deltas the follower itself used — dropped
    // frames show up as bigger dt.
    await page.evaluate(() => {
      const sun = document.querySelector('.tf-map-rim-sun')!;
      const w = window as unknown as {
        __sunTicks?: { t: number; angle: number; lon: number }[];
      };
      const ticks: { t: number; angle: number; lon: number }[] = [];
      w.__sunTicks = ticks;
      const observer = new MutationObserver((mutations) => {
        for (const m of mutations) {
          if (m.attributeName !== 'transform') continue;
          const match = /rotate\((-?[\d.]+) /.exec(sun.getAttribute('transform') ?? '');
          if (match === null) continue;
          ticks.push({
            t: performance.now(),
            angle: Number(match[1]),
            lon: Number(sun.getAttribute('data-subsolar-lon')),
          });
        }
      });
      observer.observe(sun, { attributes: true, attributeFilter: ['transform'] });
    });

    // Scrub the bar quickly forwards and back: each jump is hours of meeting
    // time, so the sun has degrees to catch up.
    for (const minute of [1000, 300, 1200, 600]) {
      await clickTimeBarAtMinute(page, minute);
    }
    await page.waitForTimeout(700); // let every glide settle

    const ticks = await page.evaluate(
      () =>
        (window as unknown as { __sunTicks: { t: number; angle: number; lon: number }[] })
          .__sunTicks,
    );
    expect(ticks.length).toBeGreaterThan(10);

    // The follower (RimSunLayer.tsx): one e-fold of the remaining angle in
    // 60 ms, frame-rate independent — alpha = 1 − e^(−dt/60) ≈ 0.24 per 60 fps
    // frame. A fair per-frame limit is therefore a quarter of the distance
    // still to go, scaled up for dropped frames by the tick's own time
    // difference, plus 2° of slack. A jump (teleporting to the target, or
    // keeping a stale target) moves the whole remaining angle and fails it.
    const wrap180 = (deg: number): number => ((((deg + 180) % 360) + 360) % 360) - 180;
    const worst: { moved: number; limit: number; dt: number }[] = [];
    for (let i = 1; i < ticks.length; i++) {
      const prev = ticks[i - 1]!;
      const cur = ticks[i]!;
      // Unwrap the drawn angle across ±180 the way the follower does.
      const angle = prev.angle + Math.round((prev.angle - cur.angle) / 360) * 360;
      const moved = Math.abs(angle - prev.angle);
      // The target this tick heads for: −lon, unwrapped the short way from
      // the drawn angle (a new target only re-aims; it never moves the draw).
      const target = prev.angle + wrap180(-prev.lon - prev.angle);
      const remaining = Math.abs(target - prev.angle);
      const dt = cur.t - prev.t;
      const limit = 0.25 * remaining * Math.max(1, dt / 16.7) + 2;
      if (moved > limit) worst.push({ moved, limit, dt });
    }
    expect(worst, JSON.stringify(worst.slice(0, 5))).toEqual([]);

    // And it settles on its target: the last tick sits on −lon.
    const final = ticks[ticks.length - 1]!;
    expect(Math.abs(wrap180(-final.lon - final.angle))).toBeLessThanOrEqual(0.1);
  });

  test('with reduced motion the sun is at its place at once (ADR-0024 item 6)', async ({
    browser,
  }) => {
    const context = await browser.newContext({
      reducedMotion: 'reduce',
      viewport: { width: 1440, height: 1000 },
      timezoneId: 'America/New_York',
    });
    const page = await context.newPage();
    await page.addInitScript(() => {
      window.localStorage.setItem('tf-intro-seen', '1');
    });
    await page.clock.setFixedTime(new Date('2026-12-07T15:00:00Z'));
    await page.route('**/healthz', async (route) => {
      if (route.request().method() === 'HEAD') {
        await route.fulfill({ status: 200, headers: { date: 'Mon, 07 Dec 2026 15:00:00 GMT' } });
        return;
      }
      await route.fallback();
    });
    await page.goto(WORKED_LINK);
    await expect(page.getByTestId('one-screen')).toBeVisible();

    // One big jump: the very next frame the sun is already at its target —
    // no glide, no in-between frames. The follower writes the SVG `transform`
    // attribute (getComputedStyle no longer reflects it), about (400, 400).
    const before = await page
      .locator('.tf-map-rim-sun')
      .evaluate((g) => g.getAttribute('transform'));
    expect(before).not.toBeNull();
    await clickTimeBarAtMinute(page, 1000);
    await page.waitForTimeout(50);
    const samples = await page.evaluate(() => {
      const sun = document.querySelector('.tf-map-rim-sun')!;
      const match = /rotate\((-?[\d.]+) /.exec(sun.getAttribute('transform') ?? '');
      return {
        drawn: match === null ? Number.NaN : Number(match[1]),
        lon: Number(sun.getAttribute('data-subsolar-lon')),
      };
    });
    const wrap180 = (deg: number): number => ((((deg + 180) % 360) + 360) % 360) - 180;
    expect(Math.abs(wrap180(-samples.lon - samples.drawn))).toBeLessThanOrEqual(0.1);
    await context.close();
  });

  test('the sun turns about the map centre via the transform attribute (WebKit fix)', async ({
    page,
  }) => {
    await page.goto(WORKED_LINK);
    // iOS Safari/WebKit resolved `transform-box: view-box` percentages without
    // the viewBox offset and clipped the sun; the rotation is now the SVG
    // transform attribute about the centre (400, 400), so the attribute must
    // always carry that explicit centre.
    const attr = await page.locator('.tf-map-rim-sun').evaluate((g) => g.getAttribute('transform'));
    expect(attr).not.toBeNull();
    expect(attr!.endsWith(' 400 400)')).toBe(true);
  });
});
