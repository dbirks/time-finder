/**
 * The installed app's header (design/handoff/README.md round 22, item 7;
 * "Installed app", "Safe areas", "Dock"; ADR-0023): standalone clears the
 * status bar; under Window Controls Overlay it drags the window while its
 * controls stay clickable; the safe-area layout and the normal tab too.
 *
 * This Chromium cannot emulate `display-mode` (crbug 494012779), so the
 * display-mode tests rewrite the CSS instead: a route turns each
 * `(display-mode: <wanted>)` condition into `(min-width: 0px)` before the
 * page sees it, failing when no rule matched. matchMedia is not emulated —
 * JS detection is covered by pwa.spec.ts; safe areas are real CDP emulation.
 */

import { expect, test, type Page } from '@playwright/test';

import { expectNoPageScroll, expectOneScreen, skipIntro, WORKED_LINK } from './helpers';

// The app registers /sw.js on localhost (pwaStore); a controlling worker
// could answer the CSS from its cache, so the rewrite route below would
// never see the request.
test.use({ serviceWorkers: 'block' });

/** The phone safe area used for the standalone emulation. */
const TOP_INSET = 47;
const BOTTOM_INSET = 34;

/** The app's own detection (README "Installed app › Detecting it"). */
async function displayModeMatches(page: Page, mode: string): Promise<boolean> {
  return page.evaluate((m) => matchMedia(`(display-mode: ${m})`).matches, mode);
}

/**
 * Fake a manifest `display` value in the page's CSS. Chromium ignores
 * `display-mode` in Emulation.setEmulatedMedia (crbug 494012779), so the
 * mode is faked where the layout reads it: every stylesheet's
 * `(display-mode: <mode>)` condition — minified CSS may drop the space
 * after the colon — becomes the always-true `(min-width: 0px)`. The rest
 * of a compound query (`and (min-width: 980px)`) stays intact, and only
 * the wanted mode's rules switch on. The returned counter says how many
 * rules matched; the tests assert it is > 0, so a rule deleted from
 * app.css fails the test instead of passing without the mode.
 */
async function fakeDisplayMode(
  page: Page,
  mode: 'standalone' | 'window-controls-overlay',
): Promise<{ replaced: number }> {
  const counter = { replaced: 0 };
  const pattern = new RegExp(`\\(display-mode:\\s*${mode}\\)`, 'g');
  await page.route('**/*.css', async (route) => {
    const response = await route.fetch();
    const text = (await response.text()).replace(pattern, () => {
      counter.replaced += 1;
      return '(min-width: 0px)';
    });
    // The rewritten body is plain text: drop the original content-encoding
    // and content-length so the browser cannot misread it.
    const headers = Object.fromEntries(
      Object.entries(response.headers()).filter(
        ([name]) => name !== 'content-length' && name !== 'content-encoding',
      ),
    );
    headers['content-length'] = String(new TextEncoder().encode(text).length);
    await route.fulfill({ status: response.status(), headers, body: text });
  });
  return counter;
}

/**
 * Read `env(safe-area-inset-*)` in the page with a hidden probe; proves the
 * CDP safe-area override took effect.
 */
async function safeAreaInsets(page: Page): Promise<Record<string, string>> {
  return page.evaluate(() => {
    const probe = document.createElement('div');
    probe.style.cssText =
      'position:fixed;top:0;left:0;visibility:hidden;' +
      'padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) ' +
      'env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)';
    document.body.append(probe);
    const style = getComputedStyle(probe);
    const insets = {
      top: style.paddingTop,
      right: style.paddingRight,
      bottom: style.paddingBottom,
      left: style.paddingLeft,
    };
    probe.remove();
    return insets;
  });
}

/** The computed `app-region` of an element (`-webkit-` prefixed in Chromium). */
function computedAppRegion(el: Element): string {
  const style = getComputedStyle(el);
  return style.getPropertyValue('-webkit-app-region') || style.getPropertyValue('app-region');
}

/** Open the worked example with the intro skipped, then wait for the app. */
async function openApp(page: Page): Promise<void> {
  await skipIntro(page);
  await page.goto(WORKED_LINK);
  await expectOneScreen(page);
}

/** The header clears the top inset and keeps its 44×44 buttons below it. */
async function expectHeaderClearsStatusBar(page: Page, headerHeight: number): Promise<void> {
  const header = page.getByTestId('app-header');
  await expect(header).toBeVisible();
  const headerStyle = await header.evaluate((el) => {
    const style = getComputedStyle(el);
    return { paddingTop: style.paddingTop, height: style.height };
  });
  expect(headerStyle).toEqual({ paddingTop: `${TOP_INSET}px`, height: `${headerHeight}px` });

  // Logo, wordmark and both header buttons sit fully below the status bar.
  const belowStatusBar = [
    page.locator('.tf-brand svg'),
    page.locator('.tf-wordmark'),
    page.getByTestId('share-button'),
    page.getByTestId('settings-button'),
  ];
  for (const locator of belowStatusBar) {
    const box = await locator.boundingBox();
    expect(box, 'element has no bounding box').not.toBeNull();
    expect(box!.y, 'content overlaps the status bar').toBeGreaterThanOrEqual(TOP_INSET);
  }

  // The buttons stay 44×44 (README "Header": 44 × 44 px icon buttons).
  for (const testid of ['share-button', 'settings-button']) {
    const box = await page.getByTestId(testid).boundingBox();
    expect(box!.width).toBe(44);
    expect(box!.height).toBe(44);
  }

  // The page does not scroll.
  await expectNoPageScroll(page);
}

/** The dock keeps its README padding: 12 px + env(safe-area-inset-bottom). */
async function expectDockClearsBottomInset(page: Page): Promise<void> {
  const dock = page.locator('.tf-dock2');
  await expect(dock).toBeVisible();
  const dockPadding = await dock.evaluate((el) => getComputedStyle(el).paddingBottom);
  expect(dockPadding).toBe(`${12 + BOTTOM_INSET}px`);
  const viewport = page.viewportSize()!;
  const dockBox = await dock.boundingBox();
  expect(dockBox!.y + dockBox!.height).toBeLessThanOrEqual(viewport.height);
}

test.describe('installed app › display-mode: standalone (item 7)', () => {
  // README "Installed app › Safe areas": the header grows by the status-bar
  // inset — a 56 px phone/tablet header, a 64 px desktop header at 980 px
  // and up (app.css). The desktop grid replaces the dock up there, so the
  // dock check only runs at phone width.
  const cases = [
    { label: 'phone 390×844', width: 390, height: 844, headerHeight: 56 + TOP_INSET, dock: true },
    {
      label: 'desktop 1440×900',
      width: 1440,
      height: 900,
      headerHeight: 64 + TOP_INSET,
      dock: false,
    },
  ] as const;

  for (const c of cases) {
    test(`header clears the status bar (${c.label}); buttons stay 44×44${
      c.dock ? '; dock clears the bottom inset' : ''
    }`, async ({ page }) => {
      await page.setViewportSize({ width: c.width, height: c.height });
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Emulation.setSafeAreaInsetsOverride', {
        insets: { top: TOP_INSET, bottom: BOTTOM_INSET },
      });
      const fake = await fakeDisplayMode(page, 'standalone');

      await openApp(page);

      // The rewrite must have happened: a standalone rule deleted from
      // app.css fails here instead of the layout passing without it.
      expect(fake.replaced, 'no (display-mode: standalone) rule in the served CSS').toBeGreaterThan(
        0,
      );

      expect(await safeAreaInsets(page)).toEqual({
        top: `${TOP_INSET}px`,
        right: '0px',
        bottom: `${BOTTOM_INSET}px`,
        left: '0px',
      });

      await expectHeaderClearsStatusBar(page, c.headerHeight);
      if (c.dock) {
        await expectDockClearsBottomInset(page);
      }
    });
  }
});

test.describe('installed app › display-mode: window-controls-overlay (item 7)', () => {
  test('header is the drag region; its buttons stay clickable', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const fake = await fakeDisplayMode(page, 'window-controls-overlay');

    await openApp(page);

    // The rewrite must have happened (see fakeDisplayMode).
    expect(
      fake.replaced,
      'no (display-mode: window-controls-overlay) rule in the served CSS',
    ).toBeGreaterThan(0);

    const header = page.getByTestId('app-header');
    await expect(header).toBeVisible();

    // The header computes `drag` (README "Window Controls Overlay"; app.css).
    expect(await header.evaluate(computedAppRegion)).toBe('drag');

    // … and every control inside it computes `no-drag`
    // (`.tf-header button, .tf-header .tf-panel` in app.css). Chromium
    // inherits `app-region`, so a link or other control the rule misses
    // would inherit `drag` from the header and swallow clicks: find any
    // control that does not compute no-drag and fail on it.
    const controls = await header.evaluate((el) =>
      Array.from(
        el.querySelectorAll(
          'button, a, input, select, textarea, [role="button"], [role="link"], [tabindex]',
        ),
      ).map((node) => {
        const style = getComputedStyle(node);
        return {
          control: node.tagName.toLowerCase(),
          region:
            style.getPropertyValue('-webkit-app-region') || style.getPropertyValue('app-region'),
        };
      }),
    );
    expect(controls.length, 'the header has controls to check').toBeGreaterThan(0);
    for (const { control, region } of controls) {
      expect(region, `<${control}> in the header is not no-drag`).toBe('no-drag');
    }

    // The env(titlebar-area-*) values cannot be emulated; the README's
    // fallbacks (max(28px, …) with the width fallback 100vw) must keep the
    // header content on screen at 1440 px.
    const padding = await header.evaluate((el) => {
      const style = getComputedStyle(el);
      return { left: style.paddingLeft, right: style.paddingRight };
    });
    expect(padding).toEqual({ left: '28px', right: '28px' });
    const viewport = page.viewportSize()!;
    for (const testid of ['share-button', 'settings-button']) {
      const box = await page.getByTestId(testid).boundingBox();
      expect(box!.x, 'button sits off the left edge').toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width, 'button sits off the right edge').toBeLessThanOrEqual(
        viewport.width,
      );
    }

    // Both header buttons are clickable. Settings opens (and toggles closed;
    // the outside-pointerdown handler ignores its own anchor button).
    const settings = page.getByTestId('settings-button');
    await settings.click();
    await expect(page.getByTestId('settings-popover')).toBeVisible();
    await settings.click();
    await expect(page.getByTestId('settings-popover')).toBeHidden();

    // … and Share opens or copies (shareCopyOnTap: a tap copies at once and
    // opens the fallback popover only when the clipboard is blocked).
    await page.getByTestId('share-button').click();
    await expect(page.getByTestId('share-popover').or(page.getByTestId('toast'))).toBeVisible();
  });
});

test.describe('safe-area layout (the emulatable half of item 7)', () => {
  test('header grows by the top inset; dock keeps 12px + bottom inset; normal tab stays flat', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setSafeAreaInsetsOverride', {
      insets: { top: TOP_INSET, bottom: BOTTOM_INSET },
    });

    await openApp(page);

    // A normal tab: neither installed mode matches (README "Installed app").
    expect(await displayModeMatches(page, 'standalone')).toBe(false);
    expect(await displayModeMatches(page, 'window-controls-overlay')).toBe(false);

    // The safe-area override took effect (proven in-page, not assumed).
    expect(await safeAreaInsets(page)).toEqual({
      top: `${TOP_INSET}px`,
      right: '0px',
      bottom: `${BOTTOM_INSET}px`,
      left: '0px',
    });

    // The base .tf-header rule applies env(safe-area-inset-top) in every
    // display mode (app.css; the standalone media query only restates it),
    // so this exercises the same layout rule an installed app gets.
    await expectHeaderClearsStatusBar(page, 56 + TOP_INSET);
    await expectDockClearsBottomInset(page);
  });
});

test.describe('normal browser tab (item 7)', () => {
  test('header is not a drag region and has no extra top padding', async ({ page }) => {
    await openApp(page);

    // No emulation at all: neither installed mode matches.
    expect(await displayModeMatches(page, 'standalone')).toBe(false);
    expect(await displayModeMatches(page, 'window-controls-overlay')).toBe(false);

    const header = page.getByTestId('app-header');
    await expect(header).toBeVisible();
    expect(await header.evaluate(computedAppRegion)).toBe('none');
    const paddingTop = await header.evaluate((el) => getComputedStyle(el).paddingTop);
    expect(paddingTop).toBe('0px');
  });
});
