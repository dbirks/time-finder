/**
 * The installable app (design/handoff/README.md round 22, "Acceptance
 * checks (name and app)" 2-8; ADR-0023). Runs against the normal base URL
 * (vite preview locally, the deployment in live mode). When the base URL
 * host ends in `.workers.dev`, tests 1-4 are skipped and test 6 checks the
 * workers.dev behaviour instead (ADR-0023 item 2: no manifest, no service
 * worker, no install row there).
 *
 * The update tests (4) use e2e/support/twoBuildServer.ts: a small static
 * server that can "deploy a second build" in memory, because the preview
 * server (workerd) keeps answering 304 for a changed /sw.js. They navigate
 * to that server's own localhost origin (absolute URLs, its own /healthz),
 * so they run against any base URL — the live domain included — and skip
 * only on workers.dev, where ADR-0023 item 2 keeps them off.
 */

import { expect, test, type Page } from '@playwright/test';

import { startTwoBuildServer } from '../support/twoBuildServer';
import {
  addZoneFromSearch,
  expectOneScreen,
  ONE_ZONE_LINK,
  picker,
  searchInput,
  skipIntro,
  statusLine,
  WORKED_LINK,
} from './helpers';

const BASE_URL = process.env.E2E_BASE_URL ?? 'http://localhost:4173';
const HOST = new URL(BASE_URL).hostname;
/** workers.dev runs: ADR-0023 item 2 — no manifest, no worker, no install row. */
const IS_WORKERS_DEV = HOST.endsWith('.workers.dev');

/** The worked example's December offsets: EST, PST, IST on 2026-12-07. */
const WORKED_OFFSETS = [-300, -480, 330] as const;

/** iPhone in Safari (iOS 26 generation); detectIos() accepts this UA. */
const IPHONE_SAFARI_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 ' +
  '(KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';

/** Wait until the page has an active worker that controls it (README "Updates"). */
async function waitForWorker(page: Page): Promise<void> {
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, undefined, {
    timeout: 30_000,
  });
}

/** The entry script path the page currently runs (pwaStore's own check). */
function currentPageEntry(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    return script === null ? null : new URL(script.src, window.location.href).pathname;
  });
}

/** The search surface live at this width: the picker (phone) or the panel. */
async function openSearch(page: Page): Promise<void> {
  if (await searchInput(page).isVisible()) return;
  await page.getByTestId('search-fab').click();
  await expect(picker(page)).toBeVisible();
}

/** Close whatever surface the search lived in, so other controls are reachable. */
async function closeSearchSurface(page: Page): Promise<void> {
  if (await picker(page).isVisible()) {
    await picker(page).getByTestId('zone-picker-done').click();
    await expect(picker(page)).toBeHidden();
  } else {
    await page.keyboard.press('Escape');
  }
}

/** Dispatch Chromium's install prompt as a faked event (README "Installing"). */
async function fakeBeforeInstallPrompt(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as Window & { __promptCalls?: number };
    w.__promptCalls = 0;
    const event = new Event('beforeinstallprompt', { cancelable: true });
    Object.defineProperties(event, {
      prompt: {
        value: () => {
          w.__promptCalls = (w.__promptCalls ?? 0) + 1;
          return Promise.resolve();
        },
      },
      userChoice: { value: Promise.resolve({ outcome: 'dismissed' }) },
    });
    window.dispatchEvent(event);
  });
}

function promptCalls(page: Page): Promise<number> {
  return page.evaluate(() => (window as Window & { __promptCalls?: number }).__promptCalls ?? 0);
}

// 1. The manifest (README acceptance check 2 and 6).

test('the manifest is served as application/manifest+json, named and shortcut-free', async ({
  request,
}) => {
  test.skip(IS_WORKERS_DEV, 'workers.dev serves no manifest (ADR-0023 item 2)');
  const res = await request.get('/manifest.webmanifest');
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toContain('application/manifest+json');
  const manifest = (await res.json()) as {
    name?: string;
    shortcuts?: unknown;
    icons?: { src: string }[];
  };
  expect(manifest.name).toBe('timezone pie');
  // README acceptance check 6: no home-screen shortcuts.
  expect(manifest.shortcuts).toBeUndefined();
  expect(manifest.icons, 'the manifest lists icons').toBeTruthy();
  for (const icon of manifest.icons ?? []) {
    const iconRes = await request.get(icon.src);
    expect(iconRes.status(), `${icon.src} answers 200`).toBe(200);
    expect(iconRes.headers()['content-type'], `${icon.src} is an image`).toMatch(/^image\//);
  }
});

// 2. Offline (README acceptance check 3, "Offline").

test('the app renders offline from the worker cache after a reload', async ({ page, context }) => {
  test.skip(IS_WORKERS_DEV, 'workers.dev serves no service worker (ADR-0023 item 2)');
  // No script, stylesheet or font may fail: behind Cloudflare/workerd every
  // /assets/* response carries `Vary: Origin`, and the worker matches with
  // ignoreVary so a crossorigin module script (which sends an Origin header)
  // still hits the precache (task r22-fxvary). The one tolerated failure is
  // the tier-2 city catalogue (assets/cities-more-*.js): it is an idle
  // prefetch that may not have run yet on a slow network, so its failure
  // offline is not a regression. Every other failed asset still is.
  const failedAssets: string[] = [];
  page.on('requestfailed', (r) => {
    if (
      r.resourceType() === 'script' ||
      r.resourceType() === 'stylesheet' ||
      r.resourceType() === 'font'
    ) {
      if (/^\/assets\/cities-more-[^/]+\.js$/.test(new URL(r.url()).pathname)) return;
      failedAssets.push(r.url());
    }
  });
  await skipIntro(page);
  await page.goto(WORKED_LINK);
  await expectOneScreen(page);
  await waitForWorker(page);

  await context.setOffline(true);
  await page.reload();
  await expectOneScreen(page);
  // The saved zones render: one slice each for EST, PST and IST.
  for (const offset of WORKED_OFFSETS) {
    await expect(page.locator(`[data-tf-offset="${offset}"]`)).toHaveCount(1);
  }

  // /app?zones=… also works offline (navigation from the cached shell).
  await page.goto(ONE_ZONE_LINK);
  await expectOneScreen(page);
  await expect(page.locator('[data-tf-offset="330"]')).toHaveCount(1);

  // A second share link works offline too: Tokyo + London on 2026-12-14
  // render their added-zone pills with the JST and GMT codes.
  await page.goto('/app?zones=Asia/Tokyo,Europe/London&date=2026-12-14&len=30&at=15:00');
  await expectOneScreen(page);
  const badges = page.locator('.tf-polar-map--hero .tf-map-badge');
  await expect(badges.filter({ hasText: /^JST/ })).toHaveCount(1);
  await expect(badges.filter({ hasText: /^GMT/ })).toHaveCount(1);

  expect(failedAssets).toEqual([]);
});

test('the offline calendar rows, .ics, Copy and city search work offline', async ({
  page,
  context,
}) => {
  test.skip(IS_WORKERS_DEV, 'workers.dev serves no service worker (ADR-0023 item 2)');
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  await skipIntro(page);
  await page.goto(WORKED_LINK);
  await expectOneScreen(page);
  await waitForWorker(page);

  // Warm the tier-2 city catalogue once while online (README "Offline
  // completeness"): the click arms the lazy load deterministically; the
  // idle arm usually already fetched it.
  await openSearch(page);
  await searchInput(page).click();
  if (!requests.some((u) => u.includes('cities-more'))) {
    await page.waitForResponse((r) => r.url().includes('cities-more'), { timeout: 15_000 });
  }
  await closeSearchSurface(page);

  await context.setOffline(true);

  // The three website rows are disabled offline (README "Offline").
  await page.getByTestId('add-to-calendar-btn').click();
  const menu = page.getByTestId('add-to-calendar-menu');
  await expect(menu).toBeVisible();
  for (const id of [
    'calendar-opt-google',
    'calendar-opt-outlook-work',
    'calendar-opt-outlook-personal',
  ]) {
    const row = page.getByTestId(id);
    await expect(row).toHaveAttribute('aria-disabled', 'true');
    await expect(row).toContainText('Needs to be online');
  }
  // A tap on them opens no page. The rows are aria-disabled (correctly), so
  // Playwright's actionability would never click them: dispatch the tap.
  let popped = false;
  page.on('popup', () => {
    popped = true;
  });
  await page.getByTestId('calendar-opt-google').dispatchEvent('click');
  await expect.poll(() => popped, { timeout: 1000, intervals: [200] }).toBe(false);
  expect(popped, 'a disabled calendar row must not open a page').toBe(false);
  await page.getByTestId('calendar-opt-outlook-work').dispatchEvent('click');
  await page.getByTestId('calendar-opt-outlook-personal').dispatchEvent('click');
  await expect.poll(() => popped, { timeout: 500, intervals: [100] }).toBe(false);

  // .ics and Copy keep working offline. Each row closes the menu, so the
  // menu is reopened between the two.
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE_URL });
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('calendar-opt-ics').click(),
  ]);
  expect(download.suggestedFilename().endsWith('.ics')).toBe(true);
  await page.getByTestId('add-to-calendar-btn').click();
  await expect(page.getByTestId('add-to-calendar-menu')).toBeVisible();
  await page.getByTestId('calendar-opt-copy').click();
  await expect
    .poll(async () => page.evaluate(() => navigator.clipboard.readText()), { timeout: 5000 })
    .not.toBe('');

  // A city search works offline once the catalogue has been fetched.
  await openSearch(page);
  await addZoneFromSearch(page, 'Andijon', /Andijon/);
  await closeSearchSurface(page);

  // Back online the rows recover (the `online` event, no reload needed).
  await context.setOffline(false);
  await page.getByTestId('add-to-calendar-btn').click();
  const google = page.getByTestId('calendar-opt-google');
  await expect(google).not.toHaveAttribute('aria-disabled', 'true');
  await expect(google).toContainText('Opens a new event in your browser');
  await expect(page.getByTestId('calendar-opt-outlook-work')).not.toHaveAttribute(
    'aria-disabled',
    'true',
  );
  await expect(page.getByTestId('calendar-opt-outlook-personal')).not.toHaveAttribute(
    'aria-disabled',
    'true',
  );
});
// 3. The install row (README acceptance check 4, "Installing (Settings)").

test('the install row appears only when the browser can install', async ({ page, browser }) => {
  test.skip(IS_WORKERS_DEV, 'workers.dev serves no install row (ADR-0023 item 2)');
  await skipIntro(page);
  await page.goto(WORKED_LINK);
  await expectOneScreen(page);

  // A plain page without the event shows no row, and no banner anywhere.
  await page.getByTestId('settings-button').click();
  await expect(page.getByTestId('settings-popover')).toBeVisible();
  await expect(page.getByTestId('settings-install')).toHaveCount(0);
  await page.keyboard.press('Escape');

  // A faked beforeinstallprompt shows the row and prompt() is called once.
  await fakeBeforeInstallPrompt(page);
  await page.getByTestId('settings-button').click();
  const row = page.getByTestId('settings-install');
  await expect(row).toBeVisible();
  await expect(page.getByTestId('settings-install-sub')).toHaveText(
    'Opens in its own window, works offline',
  );
  await row.click();
  await expect.poll(() => promptCalls(page)).toBe(1);

  // An iPhone Safari user agent shows the three-step sheet.
  const iphone = await browser.newContext({
    userAgent: IPHONE_SAFARI_UA,
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const phone = await iphone.newPage();
  await skipIntro(phone);
  await phone.goto(WORKED_LINK);
  await expectOneScreen(phone);
  await phone.getByTestId('settings-button').click();
  await expect(phone.getByTestId('settings-install')).toBeVisible();
  await expect(phone.getByTestId('settings-install-sub')).toHaveText('Add it to your Home Screen');
  await phone.getByTestId('settings-install').click();
  const sheet = phone.getByTestId('ios-install-overlay');
  await expect(sheet).toBeVisible();
  await expect(sheet.locator('h2')).toHaveText('Add timezone pie to your Home Screen');
  await expect(sheet.locator('ol.tf-ios-steps li')).toHaveCount(3);
  await expect(sheet).toContainText('Add to Home Screen');
  await expect(sheet).toContainText('Open as Web App');
  await sheet.getByTestId('ios-install-got-it').click();
  await expect(sheet).toBeHidden();
  await iphone.close();

  // Running installed (standalone faked through matchMedia) hides the row,
  // even with a kept prompt event.
  const standalone = await browser.newContext();
  const installed = await standalone.newPage();
  await installed.addInitScript(() => {
    const original = window.matchMedia.bind(window);
    window.matchMedia = ((query: string) => {
      if (/display-mode:\s*(?:standalone|window-controls-overlay)/.test(query)) {
        return {
          matches: true,
          media: query,
          onchange: null,
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
          addListener: () => undefined,
          removeListener: () => undefined,
          dispatchEvent: () => false,
        };
      }
      return original(query);
    }) as unknown as typeof window.matchMedia;
  });
  await skipIntro(installed);
  await installed.goto(WORKED_LINK);
  await expectOneScreen(installed);
  await fakeBeforeInstallPrompt(installed);
  await installed.getByTestId('settings-button').click();
  await expect(installed.getByTestId('settings-popover')).toBeVisible();
  await expect(installed.getByTestId('settings-install')).toHaveCount(0);
  await standalone.close();
});

// 4. The update notice (README acceptance check 5, "Update notice"), against
// the two-build server: a real deploy cannot be faked behind vite preview,
// whose workerd keeps answering 304 for a changed /sw.js.

test('a new build shows the update notice and Reload switches exactly once', async ({ page }) => {
  test.skip(IS_WORKERS_DEV, 'the two-build server test needs a local origin');
  const server = await startTwoBuildServer();
  try {
    await skipIntro(page);
    await page.goto(`${server.baseUrl}${WORKED_LINK}`);
    await expectOneScreen(page);
    await waitForWorker(page);
    const firstEntry = await currentPageEntry(page);
    expect(firstEntry).toContain('/assets/index-');

    await server.deploySecondBuild();
    await page.evaluate(() => navigator.serviceWorker.ready.then((r) => r.update()));

    // The notice sits in the status line, with an inline Reload button.
    const status = statusLine(page);
    await expect(status).toContainText('A new version is ready');
    const reload = page.getByTestId('map-update-reload');
    await expect(reload).toBeVisible();
    await expect(reload).toHaveText('Reload');

    // Reload reloads exactly once: SKIP_WAITING -> controllerchange ->
    // one location.reload() (pwaStore reloadRequested guard).
    let navigations = 0;
    page.on('framenavigated', (frame) => {
      if (frame === page.mainFrame()) navigations += 1;
    });
    await reload.click();
    await page.waitForFunction(
      () =>
        document
          .querySelector<HTMLScriptElement>('script[type="module"][src]')
          ?.getAttribute('src') === '/assets/index-SECOND.js',
      undefined,
      { timeout: 15_000 },
    );
    await page.waitForTimeout(1000);
    expect(navigations, 'Reload must reload exactly once').toBe(1);

    // The page now runs the second build's entry.
    expect(await currentPageEntry(page)).toBe('/assets/index-SECOND.js');
    // Only one tzpie- cache is left: the old build's was deleted on activate.
    await expect
      .poll(
        () =>
          page.evaluate(
            async () => (await caches.keys()).filter((k) => k.startsWith('tzpie-')).length,
          ),
        { timeout: 10_000 },
      )
      .toBe(1);
    // The notice is gone after the restart.
    await expect(statusLine(page)).not.toContainText('A new version is ready');
  } finally {
    await server.close();
  }
});

test('a fresh navigation onto the new build shows no update notice', async ({ page }) => {
  test.skip(IS_WORKERS_DEV, 'the two-build server test needs a local origin');
  const server = await startTwoBuildServer();
  try {
    await skipIntro(page);
    await page.goto(`${server.baseUrl}${WORKED_LINK}`);
    await expectOneScreen(page);
    await waitForWorker(page);

    await server.deploySecondBuild();
    // A fresh navigation (not a reload of the old page): the page already
    // runs build 2, so the waiting worker is the SAME build and takes over
    // quietly (pwaStore inspectWaiting: same entry -> SKIP_WAITING).
    await page.goto(`${server.baseUrl}${WORKED_LINK}`);
    await expectOneScreen(page);
    await page.waitForFunction(
      () =>
        document
          .querySelector<HTMLScriptElement>('script[type="module"][src]')
          ?.getAttribute('src') === '/assets/index-SECOND.js',
      undefined,
      { timeout: 15_000 },
    );

    // Push the registration to notice the new worker, then wait past any
    // notice that could appear.
    await page.evaluate(() => navigator.serviceWorker.ready.then((r) => r.update()));
    await page.waitForTimeout(2000);
    await expect(statusLine(page)).not.toContainText('A new version is ready');
    // The same-build worker took over: still exactly one tzpie- cache.
    await expect
      .poll(
        () =>
          page.evaluate(
            async () => (await caches.keys()).filter((k) => k.startsWith('tzpie-')).length,
          ),
        { timeout: 10_000 },
      )
      .toBe(1);
  } finally {
    await server.close();
  }
});

// 5. Local-first: nothing leaves the origin (README acceptance check 8).

test('no request leaves the origin during load and a zone add', async ({ page, baseURL }) => {
  test.skip(
    IS_WORKERS_DEV,
    'the workers.dev host redirects to the domain by design (acceptance check 1)',
  );
  const origin = new URL(baseURL ?? BASE_URL).origin;
  const offOrigin: string[] = [];
  page.on('request', (r) => {
    let url: URL;
    try {
      url = new URL(r.url());
    } catch {
      return;
    }
    if ((url.protocol === 'http:' || url.protocol === 'https:') && url.origin !== origin) {
      offOrigin.push(r.url());
    }
  });
  await skipIntro(page);
  await page.goto(WORKED_LINK);
  await expectOneScreen(page);
  await openSearch(page);
  await addZoneFromSearch(page, 'india', /^India\b/);
  // Give lazy requests (tier-2 catalogue, fonts, worker fetches) time to show.
  await page.waitForTimeout(1500);
  expect(offOrigin, `off-origin requests: ${offOrigin.join(', ')}`).toEqual([]);
});

// 6. The workers.dev host (ADR-0023 item 2): no manifest, no worker, no row.

test('workers.dev serves no service worker and no manifest', async ({ request, browser }) => {
  test.skip(!IS_WORKERS_DEV, 'local runs cover the full PWA in tests 1-5');
  const sw = await request.get('/sw.js');
  expect(sw.status()).toBe(404);
  const manifest = await request.get('/manifest.webmanifest');
  expect(manifest.status()).toBe(404);

  // An iPhone gets no install row there either.
  const ctx = await browser.newContext({
    userAgent: IPHONE_SAFARI_UA,
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const p = await ctx.newPage();
  await skipIntro(p);
  await p.goto(WORKED_LINK);
  await expectOneScreen(p);
  await p.getByTestId('settings-button').click();
  await expect(p.getByTestId('settings-install')).toHaveCount(0);
  await ctx.close();
});
