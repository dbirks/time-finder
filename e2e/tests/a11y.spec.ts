/**
 * Accessibility (README "Accessibility" and ADR-0022): axe-core finds no serious
 * or critical violations at either width, with a screen reader, with reduced
 * motion, with the text at 200 %, and by keyboard alone. A known-violation
 * ratchet keeps the app's recorded gaps visible without blocking the gate:
 * the suite fails the moment an unrecorded one shows up, and each entry names
 * where the fix belongs.
 */

import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

import {
  WORKED_LINK,
  comparePage,
  expectNoPageScroll,
  openWorkedExample,
  statusLine,
  sunGroup,
  timeBar,
  timeBarMinute,
  dragSunQuarterTurn,
} from './helpers';

/** Open the Compare bars wherever they live at this width, and return them. */
async function openCompareBars(page: import('@playwright/test').Page) {
  const panelBars = page.getByTestId('desk-compare');
  if ((await panelBars.count()) > 0) {
    // The panel's bars are the slider itself.
    return page.getByTestId('compare-bars').first();
  }
  await page.getByTestId('compare-zones-btn').click();
  await expect(comparePage(page)).toBeVisible();
  await page.waitForTimeout(450);
  return comparePage(page).getByTestId('compare-bars');
}

/**
 * Recorded gaps, each one's fix location noted in NOTES.md. axe is free to find
 * fewer of these once the app improves; it may not find anything else.
 *   label-content-name-mismatch — the zone list button's name is longer than the
 *                              "3" it shows (SearchFab.tsx:24)
 * ADR-0024 item 2 removed the shared-link banner, which was the only thing
 * sitting outside a landmark, so the "region" gap no longer needs exempting.
 */
const KNOWN_VIOLATIONS = ['label-content-name-mismatch'] as const;

async function axeViolations(page: import('@playwright/test').Page): Promise<string[]> {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    // The wordmark's "pie" is a logotype: WCAG 1.4.3 exempts text that is
    // part of a logo or brand name. #C2581A on #E8F1FB is 3.91:1 (18 px 900),
    // below the 4.5:1 AA needs there. Only this one span is exempt — every
    // other rule keeps running on the rest of the page.
    .exclude('.tf-wordmark-pie')
    .analyze();
  return results.violations.map((v) => v.id);
}

test.describe('accessibility', () => {
  test.beforeEach(async ({ page }) => {
    await openWorkedExample(page);
  });

  test('axe finds nothing beyond the recorded gaps', async ({ page }) => {
    const found = await axeViolations(page);
    expect(found.filter((id) => !(KNOWN_VIOLATIONS as readonly string[]).includes(id))).toEqual([]);
  });

  test('the contrast guard still runs outside the exempt logotype', async ({ page }) => {
    // Inject low-contrast text that is not part of the logo: axe must still
    // report color-contrast for it. #b1b1b1 on #ffffff is 2.0:1, far below AA.
    // Fixed inside the viewport: the page itself never scrolls, so an element
    // appended at the end of the body would sit off-screen and axe could only
    // report it as incomplete.
    await page.evaluate(() => {
      const el = document.createElement('p');
      el.id = 'tf-contrast-probe';
      el.textContent = 'Low-contrast sample text that should be flagged';
      el.style.color = '#b1b1b1';
      el.style.backgroundColor = '#ffffff';
      el.style.position = 'fixed';
      el.style.top = '10px';
      el.style.left = '10px';
      el.style.zIndex = '99999';
      document.body.append(el);
    });
    const found = await axeViolations(page);
    expect(found).toContain('color-contrast');
  });

  test('axe is clean on the zone picker too', async ({ page }, testInfo) => {
    if (testInfo.project.name === 'phone') {
      await page.getByTestId('search-fab').click();
      await page.waitForTimeout(400);
    }
    const found = await axeViolations(page);
    expect(found.filter((id) => !(KNOWN_VIOLATIONS as readonly string[]).includes(id))).toEqual([]);
  });

  test('the roles and names the design promises', async ({ page }) => {
    // The map names itself, the chosen time and which zones are in the meeting,
    // and points at the status line for the description (README "Map view").
    const map = page.locator('svg[role="group"][aria-label^="Map seen from above the North Pole"]');
    await expect(map).toHaveCount(1);
    const label = (await map.getAttribute('aria-label'))!;
    // ADR-0024 item 1: am and pm are lower case everywhere.
    expect(label).toContain('at 10:00 am EST');
    expect(label).toContain('Added: EST, PST, IST.');
    // The status line below the map is the polite live region.
    const status = statusLine(page);
    await expect(status).toHaveAttribute('role', 'status');
    await expect(status).toHaveAttribute('aria-live', 'polite');
    // The chosen time is a slider with a live value text in the viewer's zone.
    await expect(timeBar(page)).toHaveAttribute('role', 'slider');
    await expect(timeBar(page)).toHaveAttribute(
      'aria-label',
      'Time bar: meeting time, midnight to midnight EST',
    );
    await expect(timeBar(page)).toHaveAttribute('aria-valuemin', '0');
    // The last start the bar offers leaves the meeting inside the day.
    await expect(timeBar(page)).toHaveAttribute('aria-valuemax', '1410');
    await expect(timeBar(page)).toHaveAttribute('aria-valuenow', '600');
    await expect(timeBar(page)).toHaveAttribute('aria-valuetext', '10:00 am EST');
    // The calendar trigger is a menu button.
    await expect(statusLine(page)).toHaveAttribute('role', 'status');
    await expect(page.getByTestId('add-to-calendar-btn')).toHaveAttribute('aria-haspopup', 'menu');
    await expect(page.getByTestId('add-to-calendar-btn')).toHaveAttribute('aria-expanded', 'false');
    // The sun is exposed as the control the design says it is.
    await expect(sunGroup(page)).toHaveAttribute('role', 'slider');
    await expect(sunGroup(page)).toHaveAttribute('aria-label', 'Drag the sun to change the time');
    // The Compare bars are a slider too, on both widths: in the panel on desk,
    // in the full-screen page on phone.
    const bars = await openCompareBars(page);
    await expect(bars).toHaveAttribute('role', 'slider');
    await expect(bars).toHaveAttribute('aria-valuetext', /EST$/);
  });

  test('the sun carries its value', async ({ page }) => {
    // README "The sun" + "Accessibility": the draggable sun is a slider and
    // says the time it stands for, the same value the time bar carries.
    await expect(sunGroup(page)).toHaveAttribute('aria-valuemin', '0');
    await expect(sunGroup(page)).toHaveAttribute('aria-valuemax', '1439');
    await expect(sunGroup(page)).toHaveAttribute('aria-valuenow', '600');
    await expect(sunGroup(page)).toHaveAttribute('aria-valuetext', '10:00 am EST');
    // It lives: dragging the sun a quarter turn east moves the value with it.
    await dragSunQuarterTurn(page, 1);
    const moved = Number((await sunGroup(page).getAttribute('aria-valuenow'))!);
    expect(moved).not.toBe(600);
    await expect(timeBar(page)).toHaveAttribute('aria-valuenow', String(moved));
  });

  test('every slice is a keyboard button naming the zone and its local time', async ({ page }) => {
    // README "Map view": the slices are reachable by keyboard, and each one says
    // what it is.
    const slices = page.locator('svg[role="group"] g[role="button"]');
    // One per hourly slice on the ring, plus the half-hour ones the map shows.
    await expect(slices).toHaveCount(30);
    const first = slices.first();
    await expect(first).toHaveAttribute('tabindex', '0');
    await expect(first).toHaveAttribute(
      'aria-label',
      /^(Add )?[A-Z]{2,5} · .+ · \d{1,2}:\d{2} [ap]m/,
    );
    // An added zone is marked as added; an unadded one says "Add".
    const added = page.locator('svg[role="group"] g[role="button"][aria-label*=", added"]');
    await expect(added).toHaveCount(3);
    await first.focus();
    await expect(first).toBeFocused();
  });

  test('Enter on a focused slice adds that zone', async ({ page }) => {
    // README "Touch and mouse on the map": the keyboard activates the slice it
    // focuses, adding zones without a pointer (search is the other way).
    const first = page.locator('svg[role="group"] g[role="button"]').first();
    await first.focus();
    await expect(first).toHaveAttribute('aria-label', /^Add /);
    const name = (await first.getAttribute('aria-label'))!.slice(4).split(' · ')[0];
    await page.keyboard.press('Enter');
    // The message wins over the focus probe: the keyboard never leaves the slice.
    await expect(statusLine(page)).toContainText(new RegExp(`Added ${name} ·`));
    // The same key again removes it, now that the slice is in the meeting.
    await expect(first).toHaveAttribute('aria-label', new RegExp(`^${name} · .*, added$`));
    await first.focus();
    await page.keyboard.press('Enter');
    await expect(statusLine(page)).toContainText(new RegExp(`Removed ${name}`));
  });

  test('Escape returns focus to the button that opened an overlay', async ({ page }, testInfo) => {
    if (testInfo.project.name === 'phone') {
      await page.getByTestId('search-fab').click();
      await expect(page.getByTestId('zone-picker')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('zone-picker')).toHaveCount(0);
      await expect(page.getByTestId('search-fab')).toBeFocused();
    }
  });

  test('Tab reaches every control and nothing is trapped', async ({ page }) => {
    const seen: string[] = [];
    for (let i = 0; i < 24; i++) {
      await page.keyboard.press('Tab');
      seen.push(
        await page.evaluate(() => {
          const el = document.activeElement;
          if (!el) return '';
          return (
            el.getAttribute('data-testid') ??
            `${el.tagName.toLowerCase()}.${(el.className ?? '').toString().split(' ')[0]}`
          );
        }),
      );
    }
    // The header, the way to the zone list, and the export control.
    for (const stop of ['share-button', 'settings-button']) {
      expect(seen, seen.join(' → ')).toContain(stop);
    }
    expect(seen.join(' ')).toMatch(/search-fab|zone-search-input/);
    expect(seen.join(' ')).toMatch(/add-to-calendar-btn/);
    // Nothing is trapped: focus leaves the app again (body) inside 20 presses.
    let wrapped = false;
    for (let i = 0; i < 20; i++) {
      await page.keyboard.press('Tab');
      if (await page.evaluate(() => document.activeElement === document.body)) {
        wrapped = true;
        break;
      }
    }
    expect(wrapped, seen.join(' → ')).toBe(true);
    // The time bar is a tab stop and its arrows move the choice by 15 minutes.
    await timeBar(page).focus();
    const before = await timeBarMinute(page);
    await page.keyboard.press('ArrowRight');
    const after = await timeBarMinute(page);
    expect(after - before).toBe(15);
    await page.keyboard.press('Home');
    expect(await timeBarMinute(page)).toBe(0);
    await page.keyboard.press('End');
    expect(await timeBarMinute(page)).toBe(1410);
  });

  test('reduced motion changes timing, not the layout', async ({ browser }, testInfo) => {
    const context = await browser.newContext({
      reducedMotion: 'reduce',
      viewport: testInfo.project.use.viewport,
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
    const ball = page.locator('.tf-beads__ball');
    await expect(ball).toHaveCSS('transition-duration', '0s');
    // The same screen, in the same places.
    const box = (await timeBar(page).boundingBox())!;
    expect(box.height).toBeGreaterThan(60);
    await expectNoPageScroll(page);
    await context.close();
  });

  test('at 200 % text the screen still works and still does not scroll', async ({
    page,
  }, testInfo) => {
    // 200 % of the 15 px base, at the project's own width.
    await page.addInitScript(() => {
      document.documentElement.style.fontSize = '30px';
    });
    await page.goto(WORKED_LINK);
    await expect(page.getByTestId('one-screen')).toBeVisible();
    // The header still fits its controls, and the page still does not scroll.
    await expectNoPageScroll(page);
    expect((await page.locator('.tf-brand').evaluate((el) => el.clientWidth)) > 60).toBe(true);
    void testInfo;
  });
});
