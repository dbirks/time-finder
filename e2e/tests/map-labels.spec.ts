/**
 * The added-zone labels (README "Added-zone labels", round 22): the code
 * labels inside the map are gone; each added zone gets one pill of its own
 * near its slice — code plus the zone's local time at the chosen start, with
 * am/pm spelled out and lower case ("EST 10:00 am", ADR-0024 item 1). The width follows the code length only
 * and every screen draws the pill at the design card's size, 22.8 map units;
 * the pills settle side by side so no two boxes intersect (item 13), and an
 * added zone's code label on the ring is hidden while its pill stands in.
 */

import { expect, test, type Locator, type Page } from '@playwright/test';

import {
  WORKED_LINK,
  addZoneFromSearch,
  clickRingLabel,
  clickTimeBarAtMinute,
  expectNoPageScroll,
  picker,
  pinClock,
  skipIntro,
} from './helpers';

const WORKED_SHARE = WORKED_LINK;

/** Eight added zones: crowded, and all still on the polar cap. */
const EIGHT_ZONES =
  '/app?zones=America/New_York,America/Los_Angeles,Asia/Kolkata,Asia/Tokyo,Europe/London,America/Sao_Paulo,Africa/Cairo,Asia/Singapore&date=2026-12-07&len=30&at=10:00';

/**
 * The twelve zones of `18-phone-twelve-zones.png` (README item 13): the codes
 * EST CST MST PST GMT CET EET IST BST JST KST AEDT on the pinned date. BST
 * here is Bangladesh Standard Time (Asia/Dhaka, UTC+6), as in the app's
 * catalogue; JST and KST share the +9 slice and settle side by side.
 */
const TWELVE_ZONES =
  '/app?zones=America/New_York,America/Chicago,America/Denver,America/Los_Angeles,Europe/London,Europe/Berlin,Europe/Athens,Asia/Kolkata,Asia/Dhaka,Asia/Tokyo,Asia/Seoul,Australia/Sydney&date=2026-12-07&len=30&at=10:00';

/**
 * README "Added-zone labels": the pill font size is 24 × 0.95 = 22.8 map
 * units on phone and desktop alike, so every pill is drawn at s = 22.8/15 and
 * its width is (18 + (code length + 9) × 8.6) × s — the timed suffix " 10:00
 * am" is nine characters, so the digits never jiggle the box.
 */
const S = 22.8 / 15;
const pillWidth = (codeLength: number): number => (18 + (codeLength + 9) * 8.6) * S;

type Pill = {
  text: string;
  /** The code part of the text: "EST" of "EST 10:00 am". */
  code: string;
  x: number;
  y: number;
  w: number;
  h: number;
};

function badgeList(page: Page): Locator {
  return page.locator('.tf-polar-map--hero .tf-map-badge');
}

async function pills(page: Page): Promise<Pill[]> {
  return badgeList(page).evaluateAll((els) =>
    els.map((el) => {
      const b = el.getBoundingClientRect();
      const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
      return {
        text,
        code: text.split(' ')[0] ?? '',
        x: b.x,
        y: b.y,
        w: b.width,
        h: b.height,
      };
    }),
  );
}

/**
 * Wait until `count` pills are on screen and they are still: the outer <g>
 * glides over 0.38 s and a removed label lives on as an exit for 220 ms, so
 * nothing is measured until two reads 200 ms apart agree.
 */
async function settledPills(page: Page, count: number): Promise<Pill[]> {
  await expect.poll(async () => badgeList(page).count(), { message: 'pill count' }).toBe(count);
  let previous = '';
  for (let attempt = 0; attempt < 12; attempt++) {
    await page.waitForTimeout(200);
    const current = JSON.stringify(await pills(page));
    if (current === previous) return JSON.parse(current) as Pill[];
    previous = current;
  }
  return pills(page);
}

/** The pill's width in the map's own user units (the rect attribute). */
async function widthUnits(pill: Locator): Promise<number> {
  return pill.evaluate((el) => Number(el.querySelector('rect')!.getAttribute('width')));
}

test.describe('the added-zone labels', () => {
  test.beforeEach(async ({ page }) => {
    await skipIntro(page);
    await pinClock(page);
  });

  test('one pill per added zone: code plus the local time, am/pm spelled out and lower case', async ({
    page,
  }) => {
    await page.goto(WORKED_SHARE);
    const onScreen = await settledPills(page, 3);
    expect(onScreen.map((p) => p.text).sort()).toEqual([
      'EST 10:00 am',
      'IST 8:30 pm',
      'PST 7:00 am',
    ]);
    // One pill per added zone, and the ring carries no code labels for them.
    expect(onScreen.length).toBe(3);
    for (const p of onScreen) {
      // Code, a space, then the local time as the design writes it: "10:00 am".
      expect(p.text, p.text).toMatch(/^[A-Z]{2,5} \d{1,2}:\d{2} (am|pm)$/);
    }
    expect(await page.locator('.tf-map-code').count()).toBe(25);
    for (const code of ['EST', 'PST', 'IST']) {
      const labels = await page.locator('.tf-map-code', { hasText: new RegExp(`^${code}$`) }).all();
      for (const label of labels) {
        // An added zone's code label is hidden; its pill stands in (README).
        expect(await label.isVisible()).toBe(false);
      }
    }
  });

  test('white pill, dark 900 tabular ink, at the design card size on every screen', async ({
    page,
  }) => {
    await page.goto(WORKED_SHARE);
    const style = await badgeList(page)
      .first()
      .evaluate((g) => {
        const bg = g.querySelector('rect')!;
        const ink = g.querySelector('text')!;
        return {
          fill: bg.getAttribute('fill'),
          stroke: bg.getAttribute('stroke'),
          ink: ink.getAttribute('fill'),
          weight: ink.getAttribute('font-weight'),
          size: Number(ink.getAttribute('font-size')),
          w: Number(bg.getAttribute('width')),
          h: Number(bg.getAttribute('height')),
          rx: Number(bg.getAttribute('rx')),
          numeric: getComputedStyle(ink).fontVariantNumeric,
        };
      });
    expect(style.fill).toBe('#FFFFFF');
    expect(style.stroke).toBe('#0D1530');
    expect(style.ink).toBe('#0D1530');
    expect(style.weight).toBe('900');
    expect(style.numeric).toContain('tabular-nums');
    // The pill is the card's box at the one size every screen draws at: font
    // size 22.8, height 30 × s/15, rx half of it, width (18 + (3 + 9) × 8.6)
    // × s/15 for the three-letter code EST (README "Added-zone labels").
    expect(style.size).toBe(22.8);
    expect(style.h).toBeCloseTo(30 * S, 1);
    expect(style.rx).toBeCloseTo((30 * S) / 2, 1);
    expect(style.w).toBeCloseTo(pillWidth(3), 1);
  });

  test('the width follows the code length, and moving an hour shifts nothing', async ({ page }) => {
    await page.goto(WORKED_SHARE);
    const est = page.locator('.tf-polar-map--hero .tf-map-badge', { hasText: 'EST' }).first();
    await expect(est).toBeVisible();
    await clickRingLabel(page, /IRST/);
    const irst = page.locator('.tf-polar-map--hero .tf-map-badge', { hasText: 'IRST' }).first();
    await expect(irst).toBeVisible();
    await settledPills(page, 4);
    // Three characters for EST, four for IRST: one 8.6-unit step wider, at the
    // size every screen draws at.
    const estW = await widthUnits(est);
    const irstW = await widthUnits(irst);
    expect(estW).toBeCloseTo(pillWidth(3), 1);
    expect(irstW).toBeCloseTo(pillWidth(4), 1);
    expect(irstW - estW).toBeCloseTo(8.6 * S, 1);

    // Move an hour: the code is the same, so the pill keeps its width and its
    // place — an hour must not jiggle the layout.
    const before = (await est.boundingBox())!;
    await clickTimeBarAtMinute(page, 660);
    const after = (await est.boundingBox())!;
    expect(Math.abs(after.x - before.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(after.width - before.width)).toBeLessThanOrEqual(1);
    expect(await widthUnits(est)).toBeCloseTo(pillWidth(3), 1);
  });

  test('an hour move keeps the code, the width and the centre', async ({ page }) => {
    // 10:00 EST is UTC−5 (EST); at 04:00 the same slice still reads EST.
    await page.goto(WORKED_SHARE);
    const est = page.locator('.tf-polar-map--hero .tf-map-badge', { hasText: 'EST' }).first();
    const w1 = await widthUnits(est);
    const c1 = (await est.boundingBox())!;
    await clickTimeBarAtMinute(page, 240);
    const w2 = await widthUnits(est);
    const c2 = (await est.boundingBox())!;
    expect(w2).toBeCloseTo(w1, 1);
    expect(Math.abs(c2.x + c2.width / 2 - (c1.x + c1.width / 2))).toBeLessThanOrEqual(1);
  });

  test('neighbouring zones settle side by side without touching', async ({ page }) => {
    // UTC−5 (EST) and UTC−6 (CST) are neighbours; CST is not in the meeting,
    // so its code label is the point to tap. Round 22 settles the pills with a
    // 5-unit gap instead of the old ring dodge: the claim is that the boxes
    // simply do not intersect (README item 13).
    await page.goto(WORKED_SHARE);
    await clickRingLabel(page, /CST/);
    const onScreen = await settledPills(page, 4);
    expect(overlappingPairs(onScreen), overlappingPairs(onScreen).join(', ')).toEqual([]);
  });

  test('three neighbours in a row all stay readable', async ({ page }) => {
    // Three neighbours in a row along the bottom of the disc (lon 0° → 30° E):
    // GMT, CET and EET. They settle with the 5-unit gap and leaders where
    // pushed off their slice; none of the three boxes intersects another.
    await page.goto(WORKED_SHARE);
    await clickRingLabel(page, /^GMT$/);
    await clickRingLabel(page, /^CET$/);
    await clickRingLabel(page, /^EET$/);
    const onScreen = await settledPills(page, 6);
    expect(overlappingPairs(onScreen), overlappingPairs(onScreen).join(', ')).toEqual([]);
    for (const code of ['GMT', 'CET', 'EET']) {
      expect(
        onScreen.some((p) => p.code === code),
        `no ${code} pill`,
      ).toBe(true);
    }
  });

  test('eight added zones settle clear of each other and nothing scrolls', async ({ page }) => {
    await page.goto(EIGHT_ZONES);
    const onScreen = await settledPills(page, 8);
    expect(overlappingPairs(onScreen), overlappingPairs(onScreen).join(', ')).toEqual([]);
    // Every pill stays inside the map's own box.
    const hero = (await page.locator('.tf-hero-map').boundingBox())!;
    for (const p of onScreen) {
      expect(p.x).toBeGreaterThanOrEqual(hero.x - 1);
      expect(p.y).toBeGreaterThanOrEqual(hero.y - 1);
      expect(p.x + p.w).toBeLessThanOrEqual(hero.x + hero.width + 1);
      expect(p.y + p.h).toBeLessThanOrEqual(hero.y + hero.height + 1);
    }
    await expectNoPageScroll(page);
  });

  test('twelve zones at 390 × 844: no two label boxes intersect; an add and a remove restore the spots (item 13)', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'the twelve-zone screenshot is the phone layout');
    await page.goto(TWELVE_ZONES);
    const before = await settledPills(page, 12);
    expect(before.map((p) => p.code).sort()).toEqual(
      ['AEDT', 'BST', 'CST', 'CET', 'EET', 'EST', 'GMT', 'IST', 'JST', 'KST', 'MST', 'PST'].sort(),
    );
    expect(overlappingPairs(before), overlappingPairs(before).join(', ')).toEqual([]);

    // Add a thirteenth (Moscow, +3): the labels move to new spots and still
    // none of the thirteen boxes intersects.
    await page.getByTestId('search-fab').click();
    await expect(picker(page)).toBeVisible();
    await addZoneFromSearch(page, 'moscow', /Moscow/);
    await page.getByTestId('zone-picker-done').click();
    await expect(picker(page)).toBeHidden();
    const added = await settledPills(page, 13);
    expect(added.some((p) => p.code === 'MSK')).toBe(true);
    expect(overlappingPairs(added), overlappingPairs(added).join(', ')).toEqual([]);

    // Remove it again: every label comes back to within 1 px of its first
    // spot (the settle depends only on the zones, never on the time).
    await page.getByTestId('search-fab').click();
    await expect(picker(page)).toBeVisible();
    await picker(page)
      .getByTestId('zone-picker-list')
      .locator('li', { hasText: 'Moscow' })
      .getByTestId('zone-picker-remove')
      .click();
    await page.getByTestId('zone-picker-done').click();
    const restored = await settledPills(page, 12);
    expect(restored.map((p) => p.code).sort()).toEqual(before.map((p) => p.code).sort());
    for (const p of before) {
      const q = restored.find((r) => r.code === p.code);
      expect(q, `no ${p.code} pill after the remove`).toBeDefined();
      expect(Math.abs(q!.x + q!.w / 2 - (p.x + p.w / 2)), p.text).toBeLessThanOrEqual(1);
      expect(Math.abs(q!.y + q!.h / 2 - (p.y + p.h / 2)), p.text).toBeLessThanOrEqual(1);
    }
  });
});

function overlappingPairs(list: Pill[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i];
      const b = list[j];
      const hit = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
      if (hit) out.push(`${a.text} / ${b.text}`);
    }
  }
  return out;
}
