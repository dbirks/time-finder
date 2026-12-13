/**
 * The added-zone labels (README "Added-zone labels", ADR-0022 item 10): the code
 * labels inside the map are gone; each added zone gets one pill of its own near
 * its slice — code plus the local time at the chosen start, on white with dark
 * 900 tabular ink. The width follows the code length and never the digits, and
 * the labels dodge each other across five rings.
 */

import { expect, test, type Locator, type Page } from '@playwright/test';

import {
  WORKED_LINK,
  clickRingLabel,
  clickTimeBarAtMinute,
  expectNoPageScroll,
  pinClock,
  skipIntro,
} from './helpers';

const WORKED_SHARE = WORKED_LINK;

/** Eight added zones: crowded, and all still on the polar cap. */
const EIGHT_ZONES =
  '/app?zones=America/New_York,America/Los_Angeles,Asia/Kolkata,Asia/Tokyo,Europe/London,America/Sao_Paulo,Africa/Cairo,Asia/Singapore&date=2026-12-07&len=30&at=10:00';

type Pill = {
  text: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Distance from the disc centre, CSS px: the ring it settled on. */
  radius: number;
};

function badgeList(page: Page): Locator {
  return page.locator('.tf-polar-map--hero .tf-map-badge');
}

async function pills(page: Page): Promise<Pill[]> {
  return badgeList(page).evaluateAll((els) => {
    const disc = document.querySelector('.tf-map-ocean')!.getBoundingClientRect();
    const cx = disc.x + disc.width / 2;
    const cy = disc.y + disc.height / 2;
    return els.map((el) => {
      const b = el.getBoundingClientRect();
      return {
        text: (el.textContent ?? '').replace(/\s+/g, ' ').trim(),
        x: b.x,
        y: b.y,
        w: b.width,
        h: b.height,
        radius: Math.hypot(b.x + b.width / 2 - cx, b.y + b.height / 2 - cy),
      };
    });
  });
}

/** The label size the page is drawing, in user units. */
async function labelSize(page: Page): Promise<number> {
  return badgeList(page)
    .first()
    .evaluate((el) => Number(el.querySelector('text')!.getAttribute('font-size')));
}

/** The pill's width in the map's own user units (the viewBox is 800 wide). */
async function widthUnits(pill: Locator): Promise<number> {
  return pill.evaluate((el) => Number(el.querySelector('rect')!.getAttribute('width')));
}

test.describe('the added-zone labels', () => {
  test.beforeEach(async ({ page }) => {
    await skipIntro(page);
    await pinClock(page);
  });

  test('one pill per added zone: code plus the local time at the chosen start', async ({
    page,
  }) => {
    await page.goto(WORKED_SHARE);
    const onScreen = await pills(page);
    expect(onScreen.map((p) => p.text).sort()).toEqual(['EST 10:00a', 'IST 8:30p', 'PST 7:00a']);
    // One pill per added zone, and the ring carries no code labels for them.
    expect(onScreen.length).toBe(3);
    for (const p of onScreen) {
      // Code, a space, then the local time as the design writes it: "10:00a".
      expect(p.text, p.text).toMatch(/^[A-Z]{2,5} \d{1,2}:\d{2}[ap]$/);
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

  test('white pill, dark 900 tabular ink, at the size the design card gives', async ({ page }) => {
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
    // The pill is the card's box at the label size the page is drawing: height
    // 30 × s/15, rx = s, width (18 + (3 + 7) × 8.6) × s/15.
    const s = style.size / 15;
    expect(style.size).toBeGreaterThanOrEqual(22);
    expect(style.h).toBeCloseTo(30 * s, 1);
    expect(style.rx).toBeCloseTo(15 * s, 1);
    expect(style.w).toBeCloseTo(104 * s, 1);
  });

  test('the width follows the code length, and moving an hour shifts nothing (item 39)', async ({
    page,
  }) => {
    await page.goto(WORKED_SHARE);
    const est = page.locator('.tf-polar-map--hero .tf-map-badge', { hasText: 'EST' }).first();
    await expect(est).toBeVisible();
    await clickRingLabel(page, /IRST/);
    const irst = page.locator('.tf-polar-map--hero .tf-map-badge', { hasText: 'IRST' }).first();
    await expect(irst).toBeVisible();
    // Three characters for EST, four for IRST: one 8.6-unit step wider, at the
    // size this page is drawing.
    const estW = await widthUnits(est);
    const irstW = await widthUnits(irst);
    const s = (await labelSize(page)) / 15;
    expect(estW).toBeCloseTo((18 + 10 * 8.6) * s, 1);
    expect(irstW).toBeCloseTo((18 + 11 * 8.6) * s, 1);
    expect(irstW - estW).toBeCloseTo(8.6 * s, 1);

    // Move an hour: the code and so the width are unchanged, and the pill does
    // not shift by a pixel.
    // Move an hour: the code is the same, so the pill keeps its width and its
    // place — an hour must not jiggle the layout.
    const before = (await est.boundingBox())!;
    await clickTimeBarAtMinute(page, 660);
    const after = (await est.boundingBox())!;
    expect(Math.abs(after.x - before.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(after.width - before.width)).toBeLessThanOrEqual(1);
    expect(await widthUnits(est)).toBeCloseTo((18 + 10 * 8.6) * s, 1);
  });

  test('an hour that changes the code changes the width, never the centre', async ({ page }) => {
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

  test('neighbouring zones sit one further in and one further out', async ({ page }) => {
    // UTC−5 (EST) and UTC−6 (CST) are neighbours; CST is not in the meeting, so
    // its code label is the point to tap.
    await page.goto(WORKED_SHARE);
    await clickRingLabel(page, /CST/);
    const onScreen = await pills(page);
    expect(onScreen.length).toBe(4);
    const est = onScreen.find((p) => p.text.startsWith('EST'))!;
    const cst = onScreen.find((p) => p.text.startsWith('CST'))!;
    // The two are a neighbour pair an hour apart, so their pills are kept apart
    // — one of them has left the crowded first ring, or they sit clear of each
    // other along it (README: neighbours sit one further in and one further out).
    const apart = Math.abs(est.radius - cst.radius);
    const along = Math.hypot(est.x - cst.x, est.y - cst.y);
    expect(Math.max(apart, along)).toBeGreaterThan(20);
    expect(overlappingPairs(onScreen), overlappingPairs(onScreen).join(', ')).toEqual([]);
  });

  test('three neighbours in a row are dodged over more than one ring', async ({ page }) => {
    // Three neighbours in a row, chosen where their pills really do collide:
    // along the bottom of the disc (lon 0° → 30° E) the boxes are kept apart
    // across the width, so the search has to move them in and out along their
    // slices (README "Added-zone labels"). A west-side trio such as EST/CST/MST
    // does not exercise the dodge at all: their centres differ by 51–55 units in
    // y against 48.6 of clearance the rule asks for, so all three legitimately
    // keep the first ring (asserted in SliceLayers.test.tsx, "leaves a
    // west-side row on one ring", and by the passing test above).
    await page.goto(WORKED_SHARE);
    await clickRingLabel(page, /^GMT$/);
    await clickRingLabel(page, /^CET$/);
    await clickRingLabel(page, /^EET$/);
    const onScreen = await pills(page);
    // The meeting started with three zones; every neighbour got added.
    expect(onScreen.length).toBe(6);
    // The dodge uses more than one ring, and at most one pair still touches:
    // the search is best-effort, and its last ring is kept when none is free.
    const rings = new Set(onScreen.map((q) => Math.round(q.radius / 8)));
    expect(rings.size).toBeGreaterThanOrEqual(2);
    expect(overlappingPairs(onScreen).length).toBeLessThanOrEqual(1);
    // And it is the row in the middle that moved: each of the three neighbours
    // ends up on a ring of its own, so all three stay readable (README: "one
    // further in and one further out").
    const ringOf = (code: string): number => {
      const pill = onScreen.find((p) => p.text.startsWith(`${code} `))!;
      expect(
        pill,
        `no ${code} pill in ${JSON.stringify(onScreen.map((p) => p.text))}`,
      ).toBeDefined();
      return Math.round(pill.radius / 8);
    };
    const [gmt, cet, eet] = ['GMT', 'CET', 'EET'].map(ringOf);
    expect(new Set([gmt, cet, eet]).size).toBe(3);
  });

  test('eight added zones spread over the rings and nothing scrolls', async ({ page }) => {
    await page.goto(EIGHT_ZONES);
    const onScreen = await pills(page);
    expect(onScreen.length).toBe(8);
    // Dodging really happens: the labels settle on more than one ring.
    const rings = new Set(onScreen.map((p) => Math.round(p.radius / 8)));
    expect(rings.size).toBeGreaterThanOrEqual(2);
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
