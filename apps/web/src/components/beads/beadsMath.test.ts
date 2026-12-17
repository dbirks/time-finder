import { describe, expect, it } from 'vitest';

import {
  BEADS_BUBBLE_WIDTH_PLAIN,
  BEADS_BUBBLE_WIDTH_RATED,
  BEADS_CY,
  BEADS_LABEL_Y,
  BEADS_VIEWBOX_HEIGHT,
  BEADS_VIEWBOX_WIDTH,
  BEADS_X0,
  BEADS_X1,
  BRACKET_LABEL_Y,
  type BeadWindow,
  beadRadius,
  bracketPath,
  buildBrackets,
  bubbleCenterX,
  bubbleVariant,
  bubbleWidth,
  bubbleWord,
  clampStartMinute,
  FIXED_HOUR_LABELS,
  hourName,
  isFixedLabelVisible,
  maxStartMinute,
  minuteToX,
  nearestBeadHour,
  nowPointerPath,
  nowWordFaded,
  pointerMinute,
  round1,
  snapStartMinute,
  snapTo15,
  startMinuteFromPointer,
  stepStartMinute,
  xToMinute,
} from './beadsMath';

const WINDOWS: readonly BeadWindow[] = [
  { startMinute: 540, lastStartMinute: 585, rating: 'best' },
  { startMinute: 660, lastStartMinute: 690, rating: 'ok' },
];

describe('bar geometry', () => {
  it('is always 362 × 110 with the track at y 56 and labels at y 107', () => {
    expect(BEADS_VIEWBOX_WIDTH).toBe(362);
    expect(BEADS_VIEWBOX_HEIGHT).toBe(110); // fixed: no jump when the second zone arrives
    expect(BEADS_CY).toBe(56);
    expect(BEADS_LABEL_Y).toBe(107);
    expect(BRACKET_LABEL_Y).toBe(90);
  });

  it('maps minutes <-> x linearly between 22 and 340', () => {
    expect(minuteToX(0)).toBe(BEADS_X0);
    expect(minuteToX(1440)).toBe(BEADS_X1);
    expect(minuteToX(720)).toBe(BEADS_VIEWBOX_WIDTH / 2);
    expect(minuteToX(60)).toBeCloseTo(35.25, 6);
    expect(minuteToX(600)).toBeCloseTo(154.5, 6);

    expect(xToMinute(BEADS_X0)).toBe(0);
    expect(xToMinute(BEADS_X1)).toBe(1440);
    expect(xToMinute(minuteToX(615))).toBeCloseTo(615, 6);
  });

  it('reads the pointer minute back and clamps it to the day', () => {
    expect(pointerMinute(minuteToX(615))).toBeCloseTo(615, 6);
    expect(pointerMinute(0)).toBe(0);
    expect(pointerMinute(400)).toBe(1440);
  });

  it('computes dock magnification radius with 11.4 at d=0', () => {
    expect(beadRadius(0)).toBe(11.4);
    expect(beadRadius(1)).toBeCloseTo(5.4 + 6 * Math.exp(-1 / 3.2), 6);
    expect(beadRadius(-2)).toBeCloseTo(beadRadius(2), 6);
    expect(beadRadius(10)).toBeCloseTo(5.4, 6);
  });

  it('rounds to one decimal place and keeps -0 out of the output', () => {
    expect(round1(147.46875)).toBe(147.5);
    expect(round1(-0.02)).toBe(0);
  });
});

describe('snapping and clamping', () => {
  it('snaps to 15-minute increments (snap(22)=15, snap(23)=30)', () => {
    expect(snapTo15(22)).toBe(15);
    expect(snapTo15(23)).toBe(30);
    expect(snapTo15(0)).toBe(0);
    expect(snapTo15(-0)).toBe(0);
    expect(snapTo15(Number.NaN)).toBe(0);
  });

  it('clamps to 0..1440-lengthMinutes', () => {
    expect(maxStartMinute(30)).toBe(1410);
    expect(clampStartMinute(-10, 30)).toBe(0);
    expect(clampStartMinute(615, 30)).toBe(615);
    expect(clampStartMinute(1440, 30)).toBe(1410);
    expect(clampStartMinute(1400, 60)).toBe(1380);
    expect(snapStartMinute(1430, 30)).toBe(1410);
    expect(snapStartMinute(22, 30)).toBe(15);
  });

  it('snaps a pointer time to 15 minutes when now is farther than 10 minutes away', () => {
    expect(startMinuteFromPointer(604, { lengthMinutes: 30, nowMinute: 615 })).toBe(600);
    expect(startMinuteFromPointer(626, { lengthMinutes: 30, nowMinute: 615 })).toBe(630);
    expect(startMinuteFromPointer(607, { lengthMinutes: 30, nowMinute: null })).toBe(600);
    expect(startMinuteFromPointer(607, { lengthMinutes: 30 })).toBe(600);
  });

  it('snaps onto now exactly within 10 minutes, on today only', () => {
    expect(startMinuteFromPointer(613, { lengthMinutes: 30, nowMinute: 615 })).toBe(615);
    expect(startMinuteFromPointer(605.1, { lengthMinutes: 30, nowMinute: 615 })).toBe(615);
    // exactly 10 minutes away is outside the snap
    expect(startMinuteFromPointer(605, { lengthMinutes: 30, nowMinute: 615 })).toBe(600);
    // now itself is clamped into the day
    expect(startMinuteFromPointer(1432, { lengthMinutes: 30, nowMinute: 1435 })).toBe(1410);
  });
});

describe('hour labels', () => {
  it('finds the hour nearest the ball', () => {
    expect(nearestBeadHour(615)).toBe(10);
    expect(nearestBeadHour(705)).toBe(12);
    expect(nearestBeadHour(1440)).toBe(24);
  });

  it('hides fixed labels within 2 hours of the ball', () => {
    expect(isFixedLabelVisible(12, 615)).toBe(false); // noon is 2 hours from 10:15
    expect(isFixedLabelVisible(6, 615)).toBe(true);
    expect(isFixedLabelVisible(18, 705)).toBe(true);
    expect(isFixedLabelVisible(12, 705)).toBe(false);
    expect(isFixedLabelVisible(6, 705)).toBe(true);
  });

  it('spells out am and pm on the fixed labels, never "a"/"p" (round 22)', () => {
    expect(FIXED_HOUR_LABELS.map((l) => l.text)).toEqual([
      '12 am',
      '6 am',
      'noon',
      '6 pm',
      '12 am',
    ]);
    expect(FIXED_HOUR_LABELS.map((l) => l.hour)).toEqual([0, 6, 12, 18, 24]);
    for (const label of FIXED_HOUR_LABELS) {
      expect(label.text).toMatch(/^(noon|\d{1,2} (am|pm))$/);
    }
  });

  it('names hours for the bold label under the ball: "10 am", "noon", "3 pm", "12 am"', () => {
    expect(hourName(10)).toBe('10 am');
    expect(hourName(12)).toBe('noon');
    expect(hourName(15)).toBe('3 pm');
    expect(hourName(0)).toBe('12 am');
    expect(hourName(24)).toBe('12 am');
    expect(hourName(13)).toBe('1 pm');
    expect(hourName(23)).toBe('11 pm');
    expect(hourName(6)).toBe('6 am');
  });
});

describe('bubble', () => {
  it('is 206 wide when rated and 146 when not', () => {
    expect(bubbleWidth(true)).toBe(BEADS_BUBBLE_WIDTH_RATED);
    expect(bubbleWidth(false)).toBe(BEADS_BUBBLE_WIDTH_PLAIN);
    expect(BEADS_BUBBLE_WIDTH_RATED).toBe(206);
    expect(BEADS_BUBBLE_WIDTH_PLAIN).toBe(146);
  });

  it('centres on the ball but keeps 4 units inside each end', () => {
    expect(bubbleCenterX(615, true)).toBeCloseTo(157.8125, 4);
    expect(bubbleCenterX(0, true)).toBe(107); // 4 + 206/2
    expect(bubbleCenterX(1440, true)).toBe(255); // 362 - 4 - 206/2
    expect(bubbleCenterX(0, false)).toBe(77); // 4 + 146/2
    expect(bubbleCenterX(1440, false)).toBe(285);
  });

  it('picks the style variant from the rating', () => {
    expect(bubbleVariant(null)).toBe('plain');
    expect(bubbleVariant('best')).toBe('best');
    expect(bubbleVariant('ok')).toBe('ok');
    expect(bubbleVariant('down')).toBe('bad');
  });

  it('words the bubble Best / OK / Least bad and nothing else', () => {
    expect(
      bubbleWord({ rating: 'best', windows: WINDOWS, leastBadMinutes: [], startMinute: 615 }),
    ).toBe('Best');
    expect(
      bubbleWord({ rating: 'ok', windows: WINDOWS, leastBadMinutes: [], startMinute: 615 }),
    ).toBe('OK');
    // a bad time just shows the time …
    expect(
      bubbleWord({ rating: 'down', windows: WINDOWS, leastBadMinutes: [600], startMinute: 615 }),
    ).toBeNull();
    // … unless nothing is Best or OK and the ball is within 30 minutes of least bad
    expect(
      bubbleWord({ rating: 'down', windows: [], leastBadMinutes: [615], startMinute: 645 }),
    ).toBe('Least bad');
    expect(
      bubbleWord({ rating: 'down', windows: [], leastBadMinutes: [615], startMinute: 646 }),
    ).toBeNull();
    expect(
      bubbleWord({ rating: null, windows: [], leastBadMinutes: [615], startMinute: 615 }),
    ).toBeNull();
  });
});

describe('now marker', () => {
  it('fades the word while the ball is within 26 units of it', () => {
    expect(nowWordFaded(615, 615)).toBe(true);
    expect(nowWordFaded(615, 730)).toBe(true); // 25.4 units apart
    expect(nowWordFaded(615, 735)).toBe(false); // 26.5 units apart
    expect(nowWordFaded(615, null)).toBe(false);
  });

  it('draws a 9-wide down-pointing pointer from y 39.5 to 45', () => {
    expect(nowPointerPath(0)).toBe('M17.5 39.5h9l-4.5 5.5z');
    expect(nowPointerPath(615)).toBe('M153.3 39.5h9l-4.5 5.5z');
  });

  // ADR-0024 item 7: the pointer is a symmetric triangle centred on now. The
  // old path drew the third segment to the right (`l4.5 5.5`), which skewed
  // it; it now goes left (`l-4.5 5.5`), so the tip sits at minuteToX(now).
  it('centres the triangle on now: the tip x equals minuteToX(now)', () => {
    // Parse `M<x> <y>h<W>l<dx> <dy>z` into the three corners.
    const corners = (path: string): { left: number; right: number; tipX: number; tipY: number } => {
      const m = /^M([\d.]+) ([\d.]+)h([\d.]+)l(-[\d.]+) ([\d.]+)z$/.exec(path);
      expect(m).not.toBeNull();
      const x = Number(m![1]);
      const y = Number(m![2]);
      const w = Number(m![3]);
      const dx = Number(m![4]);
      const dy = Number(m![5]);
      return { left: x, right: x + w, tipX: x + w + dx, tipY: y + dy };
    };
    // Around both ends of the day as well as the middle.
    for (const nowMinute of [0, 0.5, 1, 15, 615, 720, 1424, 1439.5, 1440]) {
      const c = corners(nowPointerPath(nowMinute));
      const now = minuteToX(nowMinute);
      // The tip is exactly at the rounded minute-to-x position, and within
      // the 1-decimal rounding of the true position.
      expect(c.tipX).toBe(round1(now));
      expect(Math.abs(c.tipX - now)).toBeLessThanOrEqual(0.05);
      // Isosceles: the two corners are the same distance from the tip's x.
      expect(c.tipX - c.left).toBe(c.right - c.tipX);
      expect(c.tipX - c.left).toBe(4.5);
      // Down-pointing: the tip is below the two corners.
      expect(c.tipY).toBe(45);
    }
  });
});

describe('buildBrackets', () => {
  it('spans start times (first start → last start + 15), widened to 24 units', () => {
    const brackets = buildBrackets([WINDOWS[0]!], []);
    expect(brackets).toHaveLength(1);
    const first = brackets[0]!;
    // 540 → 600 is 13.25 units, so it is widened to 24 around its centre
    expect(first.x0).toBeCloseTo(135.875, 3);
    expect(first.x1).toBeCloseTo(159.875, 3);
    expect(bracketPath(first)).toBe('M135.9 70v6h24v-6');
    expect(first.kind).toBe('best');
    expect(first.label).toBe('Best');

    const ok = buildBrackets([WINDOWS[1]!], [])[0]!;
    expect(ok.kind).toBe('ok');
    expect(ok.label).toBe('OK');
    // the bracket spans the starts only: 660 → 705 widened to 24
    expect(bracketPath(ok)).toBe('M160.7 70v6h24v-6');
  });

  it('cuts neighbours that come within 5 units of each other at the midpoint', () => {
    const [first, second] = buildBrackets(WINDOWS, []);
    expect(first!.x1 + 5).toBeCloseTo(second!.x0, 6);
    expect(first!.x1).toBeCloseTo(157.797, 3);
    expect(second!.x0).toBeCloseTo(162.797, 3);
    expect(bracketPath(first!)).toBe('M135.9 70v6h21.9v-6');
    expect(second!.x1 - second!.x0).toBeGreaterThan(0);
  });

  it('uses least-bad starts, every one labelled, when there is no window', () => {
    const brackets = buildBrackets([], [480, 1200]);
    expect(brackets.map((b) => b.label)).toEqual(['Least bad', 'Least bad']);
    expect(brackets.map((b) => b.kind)).toEqual(['least-bad', 'least-bad']);
    expect(bracketPath(brackets[0]!)).toBe('M117.7 70v6h24v-6');
    expect(brackets[1]!.x0).toBeCloseTo(276.656, 3);
  });

  it('pushes labels apart and never squashes them', () => {
    const brackets = buildBrackets([], [480, 495]); // two least-bad starts 15 min apart
    const [a, b] = brackets;
    expect(a!.labelX).toBeCloseTo(123.2, 1);
    // "Least bad" is 54 wide: the second label starts 8 units clear of the first
    expect(b!.labelX - a!.labelX).toBeGreaterThanOrEqual(8 + 27 + 27);
    expect(b!.labelX).toBeCloseTo(185.2, 1);
  });

  it('clamps labels inside the bar', () => {
    const brackets = buildBrackets([{ startMinute: 0, lastStartMinute: 0, rating: 'best' }], []);
    expect(brackets[0]!.labelX).toBeGreaterThanOrEqual(2 + 28 / 2);
    const last = buildBrackets([{ startMinute: 1395, lastStartMinute: 1395, rating: 'ok' }], []);
    expect(last[0]!.labelX).toBeLessThanOrEqual(362 - 2 - 18 / 2);
  });
});

describe('keyboard steps', () => {
  it('steps ±15, ±60 with Shift, Home = 0, End = 1410', () => {
    expect(stepStartMinute(600, 'ArrowRight', false, 30)).toBe(615);
    expect(stepStartMinute(600, 'ArrowUp', false, 30)).toBe(615);
    expect(stepStartMinute(600, 'ArrowLeft', false, 30)).toBe(585);
    expect(stepStartMinute(600, 'ArrowDown', false, 30)).toBe(585);
    expect(stepStartMinute(600, 'ArrowRight', true, 30)).toBe(660);
    expect(stepStartMinute(600, 'ArrowLeft', true, 30)).toBe(540);
    expect(stepStartMinute(600, 'Home', false, 30)).toBe(0);
    expect(stepStartMinute(600, 'End', false, 30)).toBe(1410);
    expect(stepStartMinute(600, 'a', false, 30)).toBeNull();
  });

  it('never snaps to now from the keyboard', () => {
    expect(stepStartMinute(600, 'ArrowRight', false, 30)).toBe(615);
  });
});
