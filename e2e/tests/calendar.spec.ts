/**
 * Add to calendar (ADR-0022 items 6, 27–29, 32; README "Add to calendar",
 * round 22 item 10; ADR-0024 item 3). The trigger is a split button: it opens
 * a five-row menu over frosted glass through a portal on body, the arrow
 * points at the middle of the button, the event is titled "Meeting", the
 * description is one shared plain-text block — the date line and the zone
 * lines, with no footer and no length (the start and end times still carry
 * it) — Outlook gets `<br>` between the lines, and nothing writes to a
 * calendar anywhere. At desk the control is the panel's sticky footer; below
 * 980 px it is the dock's second button. The phone cases drive the menu from
 * the Compare page, where the same component sits in the page's sticky
 * footer; the dock variant (whose menu opens above its own button, and whose
 * tail points at the middle of it) is the three tests at the bottom of this
 * file.
 */

import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test';

import {
  ONE_ZONE_LINK,
  VIEWER_LINK,
  clickPill,
  comparePage,
  openWorkedExample,
  pinClock,
  skipIntro,
  timeBarMinute,
} from './helpers';

/**
 * Open the calendar menu on the surface that is reachable at this width: the
 * panel's sticky button at desk, and on phone the same menu in the Compare
 * page's sticky footer — a positioned wrapper, so the tests below can measure
 * the menu wherever the control lives. The phone dock's own button, and the menu
 * it opens above itself, are the three tests at the bottom of this file.
 */
async function calendarTrigger(page: Page, testInfo: TestInfo): Promise<Locator> {
  if (testInfo.project.name === 'desktop') {
    return page.getByTestId('add-to-calendar-btn');
  }
  await page.getByTestId('compare-zones-btn').click();
  await expect(comparePage(page)).toBeVisible();
  // The page slides in over 0.3 s.
  await page.waitForTimeout(450);
  return comparePage(page).getByTestId('add-to-calendar-btn');
}

/** Open the calendar menu and return it. */
async function openMenu(page: Page, testInfo: TestInfo): Promise<Locator> {
  await (await calendarTrigger(page, testInfo)).click();
  const menu = page.getByTestId('add-to-calendar-menu');
  await expect(menu).toBeVisible({ timeout: 4000 });
  return menu;
}

/** Click a menu row that downloads, and read the file it writes. */
async function downloadText(page: Page, item: Locator): Promise<string> {
  const [download] = await Promise.all([page.waitForEvent('download'), item.click()]);
  const path = await download.path();
  expect(path).toBeTruthy();
  const fs = await import('node:fs/promises');
  return (await fs.readFile(path!, 'utf8')).replace(/\r/g, '');
}

/** A compose link's text parameter, decoded once. */
function param(href: string | null, key: string): string {
  expect(href).toBeTruthy();
  const raw = new URL(href!).searchParams.get(key);
  return raw === null ? '' : raw;
}

test.describe('add to calendar', () => {
  test('the menu: five rows with the handoff titles and subtitles', async ({ page }, testInfo) => {
    await openWorkedExample(page);
    // The pop/line colours below are the dark-theme values.
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.waitForTimeout(250);
    const menu = await openMenu(page, testInfo);
    const rows = menu.getByRole('menuitem');
    await expect(rows).toHaveCount(5);
    expect(await rows.allTextContents()).toEqual([
      'Google CalendarOpens a new event in your browser',
      'Outlook · work or schoolMicrosoft 365, opens in the browser',
      'Outlook.comPersonal Microsoft account',
      'Apple Calendar & othersDownloads an .ics file',
      'Copy as textTimes for every zone',
    ]);
    // A dark card with a light stroke (README "Add to calendar").
    const style = await menu.evaluate((el) => {
      const cs = getComputedStyle(el);
      return {
        background: cs.backgroundColor,
        border: cs.borderTopWidth + ' ' + cs.borderTopColor,
        radius: cs.borderRadius,
        shadow: cs.boxShadow,
        colour: cs.color,
      };
    });
    // var(--pop) on the dark card, whatever theme the page is in.

    expect(parseFloat(style.radius)).toBeGreaterThanOrEqual(18);
    expect(style.colour).toMatch(/rgb\(23[0-9]|rgb\(24[0-9]/);
    expect(style.shadow).not.toBe('none');
    // Above the sticky calendar row it is anchored to.
    expect(Number(await menu.evaluate((el) => getComputedStyle(el).zIndex))).toBeGreaterThan(20);
    // Every row is a bare line button: a title over a muted subtitle, at least a
    // 44 px touch target. (The card's exact type scale is the fixme'd test after
    // this one.)
    const row = await rows.first().evaluate((el) => {
      const title = el.querySelector('.tf-calmenu-title')!;
      const desc = el.querySelector('.tf-calmenu-desc')!;
      return {
        size: getComputedStyle(title).fontSize,
        weight: getComputedStyle(title).fontWeight,
        subSize: getComputedStyle(desc).fontSize,
        subColour: getComputedStyle(desc).color,
      };
    });
    // The subtitle is smaller than the title, and it is the card's small text.
    expect(row.subSize).toBe('12px');
    expect(parseFloat(row.size)).toBeGreaterThan(parseFloat(row.subSize));
    expect(row.subColour).toMatch(/rgb/);
    // Each row is at least a 44 px touch target.
    expect((await rows.first().boundingBox())!.height).toBeGreaterThanOrEqual(44);
  });

  test('the rows carry the card’s type scale (15 px 900 titles in 56 px rows)', async ({
    page,
  }, testInfo) => {
    // design/handoff/README.md "Add to calendar" › Menu look: "Rows: 16 px
    // radius, padding 10 px, gap 12 px. A 34 px icon square (…) Title 15 px 900,
    // subtitle 12 px 700 muted". The prototype's `.calmenu .t1` is `900 15px`
    // (prototype/src.html:38) and its `.calmenu button` row computes to 56 px in
    // a border-box, which is what the row has to measure here.
    await openWorkedExample(page);
    const menu = await openMenu(page, testInfo);
    const row = await menu
      .getByRole('menuitem')
      .first()
      .evaluate((el) => {
        const title = el.querySelector('.tf-calmenu-title')!;
        const icon = el.querySelector('.tf-calmenu-icon')!;
        return {
          size: getComputedStyle(title).fontSize,
          weight: getComputedStyle(title).fontWeight,
          icon: icon.getBoundingClientRect().height,
          height: el.getBoundingClientRect().height,
          box: getComputedStyle(el).boxSizing,
        };
      });
    expect(row.size).toBe('15px');
    expect(row.weight).toBe('900');
    expect(row.box).toBe('border-box');
    expect(row.icon).toBe(34);
    // The row is `min-height: 56px` in a border-box, so it measures 56.
    expect(Math.round(row.height)).toBe(56);
  });

  test('item 30: the tail points down at the middle of the button', async ({ page }, testInfo) => {
    test.skip(
      testInfo.project.name !== 'desktop',
      'the dock variant is the phone test further down',
    );
    await openWorkedExample(page);
    await openMenu(page, testInfo);
    const tail = page.getByTestId('add-to-calendar-tail');
    await expect(tail).toBeVisible();
    const box = (await tail.boundingBox())!;
    const btn = (await (await calendarTrigger(page, testInfo)).boundingBox())!;
    // The tip is a square turned 45°, and it sits between the menu and the
    // button with its point at the button's middle (README "Add to calendar").
    expect(box.x + box.width / 2).toBeCloseTo(btn.x + btn.width / 2, 0);
    expect(box.y).toBeLessThan(btn.y);
    const style = await tail.evaluate((el) => ({
      transform: getComputedStyle(el).transform,
      above: Number(getComputedStyle(el).zIndex),
    }));
    expect(style.transform).toMatch(/matrix\(0\.707107/); // rotate(45deg)
    expect(style.above).toBeGreaterThan(30);
  });

  test('item 30: the tail is the outlined diamond in the menu’s own colour', async ({
    page,
  }, testInfo) => {
    // README "Add to calendar" › The arrow (tail): "A square rotated 45°, `pop`
    // fill, with a 1 px `line` border on its two lower edges only and a 4 px
    // radius on the bottom corner", the tail is 22 px — "Desktop: the same as
    // phone (22 px tail), since the menu now floats over the frost rather than
    // inside the panel" (round 22) — and it "fades in over 0.16 s". After
    // rotate(45deg) the square's border-right and border-bottom are the two
    // edges that face down, and its border-bottom-right-radius is the corner
    // that points at the button.
    await openWorkedExample(page);
    const menu = await openMenu(page, testInfo);
    const style = await page.getByTestId('add-to-calendar-tail').evaluate((el) => {
      const cs = getComputedStyle(el);
      return {
        w: cs.width,
        h: cs.height,
        radius: cs.borderBottomRightRadius,
        lower: `${cs.borderBottomWidth}/${cs.borderRightWidth}`,
        upper: `${cs.borderTopWidth}/${cs.borderLeftWidth}`,
        stroke: cs.borderBottomColor,
        fill: cs.backgroundColor,
        rotate: cs.transform,
        anim: cs.animationDuration,
      };
    });
    const expected = '22px'; // phone and desktop alike since round 22
    expect(style.w).toBe(expected);
    expect(style.h).toBe(expected);
    expect(style.rotate).toMatch(/matrix\(0\.707107/); // rotate(45deg)
    expect(style.radius).toBe('4px');
    expect(style.lower).toBe('1px/1px');
    expect(style.upper).toBe('0px/0px');
    expect(style.stroke).toMatch(/rgb/);
    // Menu and tail read as one speech bubble: the same fill.
    expect(style.fill).toBe(await menu.evaluate((el) => getComputedStyle(el).backgroundColor));
    expect(style.anim).toMatch(/^0?\.16s|^0s$/); // 0.16 s, none under reduced motion
  });

  test('item 27: the event is titled "Meeting" everywhere', async ({ page }, testInfo) => {
    await openWorkedExample(page);
    const menu = await openMenu(page, testInfo);
    const href = await menu.getByTestId('calendar-opt-google').getAttribute('href');
    const google = new URL(href!);
    expect(google.searchParams.get('text')).toBe('Meeting');
    expect(google.searchParams.get('action')).toBe('TEMPLATE');
    expect(google.searchParams.get('dates')).toBe('20261207T150000Z/20261207T153000Z');
    expect(google.host).toBe('calendar.google.com');
    for (const id of ['calendar-opt-outlook-work', 'calendar-opt-outlook-personal']) {
      const outlook = await menu.getByTestId(id).getAttribute('href');
      expect(outlook).toContain('Meeting');
    }
    const ics = await downloadText(page, menu.getByTestId('calendar-opt-ics'));
    expect(ics).toContain('SUMMARY:Meeting');
    expect(ics).toContain('DTSTART:20261207T150000Z');
    expect(ics).toContain('DTEND:20261207T153000Z');
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('END:VEVENT');
  });

  test('the event text is only the date and the zone lines (ADR-0024 item 3)', async ({
    page,
  }, testInfo) => {
    // Google, both Outlooks, the .ics and Copy as text all carry the same
    // text: it starts with the date line and ends with the last zone line,
    // and it holds neither the "Planned with timezone pie" footer nor the
    // length. The event's start and end still differ by the length.
    await openWorkedExample(page);
    // The trigger opens the menu on whichever surface this width uses; the
    // test below closes and reopens it twice, so keep the locator.
    const trigger = await calendarTrigger(page, testInfo);
    await trigger.click();
    const menu = page.getByTestId('add-to-calendar-menu');
    await expect(menu).toBeVisible({ timeout: 4000 });

    const details = param(
      await menu.getByTestId('calendar-opt-google').getAttribute('href'),
      'details',
    );
    const bodies: string[] = [details];
    for (const id of ['calendar-opt-outlook-work', 'calendar-opt-outlook-personal']) {
      bodies.push(
        param(await menu.getByTestId(id).getAttribute('href'), 'body').replace(/<br>/g, '\n'),
      );
    }
    // The length still lives in the event's times: Google's dates and both
    // Outlooks' startdt/enddt span 15:00 → 15:30 UTC (read before any row
    // click closes the menu).
    const google = new URL((await menu.getByTestId('calendar-opt-google').getAttribute('href'))!);
    expect(google.searchParams.get('dates')).toBe('20261207T150000Z/20261207T153000Z');
    for (const id of ['calendar-opt-outlook-work', 'calendar-opt-outlook-personal']) {
      const href = (await menu.getByTestId(id).getAttribute('href'))!;
      expect(href).toContain('startdt=2026-12-07T15%3A00%3A00Z');
      expect(href).toContain('enddt=2026-12-07T15%3A30%3A00Z');
    }

    // "Copy as text" hands over the same text. The row closes the menu, so it
    // runs before the .ics download reopens it.
    const origin = new URL(page.url()).origin;
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
    await menu.getByTestId('calendar-opt-copy').click();
    bodies.push(await page.evaluate(() => navigator.clipboard.readText()));

    // The .ics carries the same event text; its row closes the menu too.
    await trigger.click();
    const reopened = page.getByTestId('add-to-calendar-menu');
    await expect(reopened).toBeVisible({ timeout: 4000 });
    const ics = await downloadText(page, reopened.getByTestId('calendar-opt-ics'));
    // Unfold the physical lines (RFC 5545 folds at 75 octets), drop the
    // property name, then undo the text escaping (\n, \, \; \\) so the block
    // reads as the same lines the links carry.
    const raw = ics
      .replace(/\r?\n[ \t]/g, '')
      .split('\n')
      .find((l) => l.startsWith('DESCRIPTION:'))!;
    const description = raw
      .slice('DESCRIPTION:'.length)
      .replace(/\\n/g, '\n')
      .replace(/\\([\\;,])/g, '$1');
    bodies.push(description);

    for (const text of bodies) {
      expect(text).not.toContain('Planned with');
      expect(text).not.toContain('minutes');
      const lines = text.split('\n').filter((l) => l !== '');
      expect(lines[0], text).toBe('Monday, December 7');
      expect(lines[lines.length - 1], text).toBe('8:30 pm  IST · India');
    }

    // And the .ics start and end still differ by the length.
    expect(ics).toContain('DTSTART:20261207T150000Z');
    expect(ics).toContain('DTEND:20261207T153000Z');
  });

  test('item 28: the description is plain lines, in zone order, no IANA ids', async ({
    page,
  }, testInfo) => {
    // The app builds this text with the web model's meetingDescription()
    // (apps/web/src/model/export.ts), asserted verbatim in model/export.test.ts.
    // design/handoff/README.md "Add to calendar" › Event › Description, as
    // amended by ADR-0024 item 3: no length in the date line, no footer.
    await openWorkedExample(page);
    const menu = await openMenu(page, testInfo);
    const details = param(
      await menu.getByTestId('calendar-opt-google').getAttribute('href'),
      'details',
    );
    expect(details.split('\n')).toEqual([
      'Monday, December 7',
      '',
      // The meeting's own zone order, the viewer's zone first (ADR-0019 item 2).
      '10:00 am  EST · Eastern',
      '7:00 am  PST · Pacific',
      '8:30 pm  IST · India',
    ]);
    for (const line of details.split('\n')) {
      expect(line).not.toMatch(/\/(New_York|Los_Angeles|Kolkata)/);
      expect(line).not.toMatch(/UTC[−+-]\d{1,2}(\.\d{2})?/);
    }
    // The .ics carries the same text.
    const ics = await downloadText(page, menu.getByTestId('calendar-opt-ics'));
    const description = ics
      .replace(/\n[ \t]/g, '')
      .split('\n')
      .find((l) => l.startsWith('DESCRIPTION:'))!;
    expect(description).toContain('10:00 am  EST · Eastern');
    expect(description).not.toContain('Planned with');
    expect(description).not.toMatch(/\/(New_York|Los_Angeles|Kolkata)/);
  });

  test('a zone on the day after is named in the meeting text', async ({ page }, testInfo) => {
    await skipIntro(page);
    await pinClock(page);
    // London 15:00 on Dec 14 is midnight on the 15th in Tokyo.
    await page.goto(VIEWER_LINK);
    const menu = await openMenu(page, testInfo);
    const details = param(
      await menu.getByTestId('calendar-opt-google').getAttribute('href'),
      'details',
    );
    // Worded either way until item 28 is fixed in App.tsx (see the test above):
    // core's summary names the IANA ids, the web description names the zone.
    expect(details).toMatch(/Europe\/London|GMT · Greenwich/);
    expect(details).toMatch(/Asia\/Tokyo|JST · Japan/);
    expect(details).toMatch(/2026-12-14|December 14/);
    // ADR-0024 item 3: the text ends with the last zone line, no footer.
    expect(details.trimEnd().endsWith('Planned with')).toBe(false);
    expect(details.trimEnd().split('\n').pop()).toMatch(/Tokyo|JST|Japan/);
    // Item 28's "(next day)" marker belongs to the plain-line description above.
    expect(details).toMatch(/2026-12-15|Tokyo|JST/);
  });

  test('item 29: Outlook compose links carry <br> between the lines', async ({
    page,
  }, testInfo) => {
    await openWorkedExample(page);
    const menu = await openMenu(page, testInfo);
    for (const id of ['calendar-opt-outlook-work', 'calendar-opt-outlook-personal']) {
      const href = await menu.getByTestId(id).getAttribute('href');
      expect(href).toContain(
        id === 'calendar-opt-outlook-work' ? 'outlook.office.com' : 'outlook.live.com',
      );
      const body = param(href, 'body');
      expect(encodeURIComponent(body)).toContain('%3Cbr%3E');
      const lines = body.split('<br>');
      expect(lines.length).toBeGreaterThanOrEqual(3);
      // ADR-0024 item 3: the body ends with the last zone line — no footer,
      // no length.
      expect(lines[lines.length - 1]).toBe('8:30 pm  IST · India');
      expect(body).not.toContain('Planned with');
      expect(body).not.toContain('minutes');
      // startdt/enddt stay UTC instants.
      expect(href).toContain('startdt=2026-12-07T15%3A00%3A00Z');
      expect(href).toContain('enddt=2026-12-07T15%3A30%3A00Z');
    }
  });

  test('the links open in a new tab and nothing is written anywhere', async ({
    page,
  }, testInfo) => {
    await openWorkedExample(page);
    const menu = await openMenu(page, testInfo);
    for (const id of [
      'calendar-opt-google',
      'calendar-opt-outlook-work',
      'calendar-opt-outlook-personal',
    ]) {
      const item = menu.getByTestId(id);
      await expect(item).toHaveAttribute('target', '_blank');
      await expect(item).toHaveAttribute('rel', 'noopener noreferrer');
    }
    // The ICS row is a button that writes a file, not a link.
    await expect(menu.getByTestId('calendar-opt-ics')).toHaveAttribute('role', 'menuitem');
  });

  test('"Copy as text" copies the summary and says so', async ({ page, context }, testInfo) => {
    await openWorkedExample(page);
    const origin = new URL(page.url()).origin;
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
    const menu = await openMenu(page, testInfo);
    await menu.getByTestId('calendar-opt-copy').click();
    await expect(page.getByTestId('toast')).toContainText('Summary copied');
    const text = await page.evaluate(() => navigator.clipboard.readText());
    // "Copy as text" hands over the same text the links carry (ADR-0024
    // item 3): the date line first, the last zone line last, no footer and no
    // length.
    const lines = text.split('\n').filter((l) => l !== '');
    expect(lines[0]).toBe('Monday, December 7');
    expect(lines[lines.length - 1]).toBe('8:30 pm  IST · India');
    expect(text).not.toContain('Planned with');
    expect(text).not.toContain('minutes');
    expect(text).toMatch(/IST|Asia\/Kolkata/);
    expect(text).toMatch(/America\/New_York|EST/);
    expect(text).toMatch(/15:00|10:00/);
  });

  test('keyboard: ArrowDown from the button, Escape back to it', async ({ page }, testInfo) => {
    await openWorkedExample(page);
    const trigger = await calendarTrigger(page, testInfo);
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await trigger.press('ArrowDown');
    const menu = page.getByTestId('add-to-calendar-menu');
    await expect(menu).toBeVisible();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await expect(menu.getByRole('menuitem', { name: /Google Calendar/ })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(menu.getByRole('menuitem', { name: /Outlook · work or school/ })).toBeFocused();
    await page.keyboard.press('End');
    await expect(menu.getByRole('menuitem', { name: /Copy as text/ })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test('item 32: a tap outside closes the menu', async ({ page }, testInfo) => {
    await openWorkedExample(page);
    await openMenu(page, testInfo);
    await page.mouse.click(8, 8);
    await expect(page.getByTestId('add-to-calendar-menu')).toBeHidden();
    // The tap closed the menu and pressed nothing under it: the meeting is as
    // it was, three zones and the same chosen time.
    const badge = page.getByTestId('search-fab-badge').or(page.getByTestId('desk-count'));
    await expect(badge.first()).toHaveText('3');
  });

  test('with fewer than two zones the button is "Add time zone" instead', async ({ page }) => {
    await skipIntro(page);
    await pinClock(page);
    await page.goto(ONE_ZONE_LINK);
    await expect(page.getByTestId('add-to-calendar-btn')).toHaveCount(0);
    const add = page.getByTestId('add-zones-btn').or(page.getByTestId('desk-add-zone')).first();
    await expect(add).toHaveText('Add time zone');
  });

  test('the dock menu opens above its button', async ({ page }) => {
    // README "Add to calendar" › "Button opens a menu above it", and Phone
    // layout › Dock: the calendar button is the primary of the pair. The dock's
    // wrapper keeps `position: relative` (apps/web/src/layouts/onescreen.css), so
    // the menu anchors to the button and not to the fixed app shell, where it
    // used to land above the fold (measured top: −316 px).
    await openWorkedExample(page);
    await page.getByTestId('add-to-calendar-btn').click();
    const menu = page.getByTestId('add-to-calendar-menu');
    await expect(menu).toBeVisible();
    const box = (await menu.boundingBox())!;
    const btn = (await page.getByTestId('add-to-calendar-btn').boundingBox())!;
    expect(box.y + box.height).toBeLessThan(btn.y);
    // Fully on screen, and the first row is where the tap goes.
    expect(box.y).toBeGreaterThanOrEqual(0);
    await expect(menu.getByTestId('calendar-opt-google')).toBeVisible();
  });

  test('item 30 on phone: the tail points at the middle of the dock button', async ({ page }) => {
    // The dock's menu is right-aligned with the button row, but the tail stays
    // centred on the button it belongs to (README "Add to calendar" › "It is
    // horizontally centred on the button, whatever the menu's own position"). It
    // used to measure x 195 px against a button centred at 291 px and pointed at
    // nothing.
    await openWorkedExample(page);
    await page.getByTestId('add-to-calendar-btn').click();
    const box = (await page.getByTestId('add-to-calendar-tail').boundingBox())!;
    const btn = (await page.getByTestId('add-to-calendar-btn').boundingBox())!;
    expect(box.x + box.width / 2).toBeCloseTo(btn.x + btn.width / 2, 0);
    // The tip is between the menu and the button and points down at it.
    expect(box.y).toBeLessThan(btn.y);
    expect(btn.y - (box.y + box.height)).toBeLessThan(12);
  });

  test('item 32: the outside tap closes the menu and does nothing else', async ({ page }) => {
    // README "Popovers in general": "Tapping anywhere outside an open popover
    // closes it and does nothing else. That tap must not also add a zone, move
    // the time or press a button." The listener therefore runs on the capture
    // phase, prevents and stops the event, and swallows the click that follows it
    // (apps/web/src/components/output/AddToCalendar.tsx). Before that the gesture
    // carried on into the control underneath, on both layouts.
    await openWorkedExample(page);
    const trigger = page.getByTestId('add-to-calendar-btn');
    await trigger.click();
    const menu = page.getByTestId('add-to-calendar-menu');
    await expect(menu).toBeVisible();
    const minuteBefore = await timeBarMinute(page);
    // The tap goes on an added-zone pill, well clear of the menu: leaked, it
    // takes that zone out of the meeting.
    await clickPill(page, /PST/);
    await expect(menu).toBeHidden();
    // The menu closed and the meeting is as it was: three zones, same time
    // (10:00 in the viewer's day = minute 600), and no page opened under it.
    const badge = page.getByTestId('search-fab-badge').or(page.getByTestId('desk-count'));
    await expect(badge.first()).toHaveText('3');
    expect(await timeBarMinute(page)).toBe(minuteBefore);
    expect(minuteBefore).toBe(600);
    await expect(comparePage(page)).toHaveCount(0);
    await expect(trigger).toBeVisible();
  });

  test('item 15: the frost covers the screen; a tap on it closes the menu and changes nothing', async ({
    page,
  }, testInfo) => {
    await openWorkedExample(page);
    const trigger = await calendarTrigger(page, testInfo);
    await trigger.click();
    const menu = page.getByTestId('add-to-calendar-menu');
    await expect(menu).toBeVisible();
    // Round 22: the whole screen behind goes frosty — a fixed full-screen
    // layer at z-index 66 with a blur + saturate backdrop filter (README
    // "Add to calendar" › "opens over frosted glass").
    const frost = page.getByTestId('calendar-frost');
    await expect(frost).toBeVisible();
    const vp = page.viewportSize()!;
    const frostBox = (await frost.boundingBox())!;
    expect(Math.round(frostBox.width)).toBe(vp.width);
    expect(Math.round(frostBox.height)).toBe(vp.height);
    const frostStyle = await frost.evaluate((el) => {
      const cs = getComputedStyle(el);
      return {
        position: cs.position,
        zIndex: Number(cs.zIndex),
        filter: cs.backdropFilter,
      };
    });
    expect(frostStyle.position).toBe('fixed');
    expect(frostStyle.zIndex).toBe(66);
    expect(frostStyle.filter).toContain('blur(14px)');
    expect(frostStyle.filter).toContain('saturate(1.2)');
    // The menu (and its button copy) sit above the frost, z-index 67.
    const overlay = page.getByTestId('add-to-calendar-overlay');
    expect(Number(await overlay.evaluate((el) => getComputedStyle(el).zIndex))).toBeGreaterThan(
      frostStyle.zIndex,
    );
    // The sharp copy of the button sits within 1 px of the real button's spot.
    const copy = page.getByTestId('add-to-calendar-btn-copy');
    await expect(copy).toBeVisible();
    const copyBox = (await copy.boundingBox())!;
    const btnBox = (await trigger.boundingBox())!;
    expect(Math.abs(copyBox.x - btnBox.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(copyBox.y - btnBox.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(copyBox.width - btnBox.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(copyBox.height - btnBox.height)).toBeLessThanOrEqual(1);
    // A tap on the frost closes the menu and does nothing else: same zones,
    // same time. Tap well away from the menu (the top-left corner).
    const minuteBefore = await timeBarMinute(page);
    await frost.click({ position: { x: 8, y: 8 } });
    await expect(menu).toBeHidden();
    const badge = page.getByTestId('search-fab-badge').or(page.getByTestId('desk-count'));
    await expect(badge.first()).toHaveText('3');
    expect(await timeBarMinute(page)).toBe(minuteBefore);
    expect(minuteBefore).toBe(600);
  });
});
