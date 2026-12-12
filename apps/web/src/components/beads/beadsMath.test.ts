import { describe, expect, it } from 'vitest';

import {
  BEADS_BUBBLE_WIDTH_PLAIN,
  BEADS_BUBBLE_WIDTH_RATED,
  BEADS_NOW_CHIP_WIDTH,
  BEADS_VIEWBOX_WIDTH,
  BEADS_X0,
  BEADS_X1,
  beadRadius,
  bubbleCenterX,
  clampStartMinute,
  isFixedLabelVisible,
  minuteToX,
  nowChipSide,
  nowChipX,
  shouldShowNowChip,
  snapStartMinute,
  snapTo15,
  stepStartMinute,
  xToMinute,
} from './beadsMath';

describe('beadsMath', () => {
  it('maps minutes <-> x linearly between 22 and 340', () => {
    expect(minuteToX(0)).toBe(BEADS_X0);
    expect(minuteToX(1440)).toBe(BEADS_X1);
    expect(minuteToX(720)).toBe(BEADS_VIEWBOX_WIDTH / 2);

    expect(xToMinute(BEADS_X0)).toBe(0);
    expect(xToMinute(BEADS_X1)).toBe(1440);
    expect(xToMinute(minuteToX(615))).toBeCloseTo(615, 6);
  });

  it('computes dock magnification radius with 11.4 at d=0', () => {
    expect(beadRadius(0)).toBe(11.4);
    expect(beadRadius(1)).toBeCloseTo(5.4 + 6 * Math.exp(-1 / 3.2), 6);
    expect(beadRadius(-2)).toBeCloseTo(beadRadius(2), 6);
    expect(beadRadius(10)).toBeCloseTo(5.4, 6);
  });

  it('snaps to 15-minute increments (snap(22)=15, snap(23)=30)', () => {
    expect(snapTo15(22)).toBe(15);
    expect(snapTo15(23)).toBe(30);
    expect(snapTo15(0)).toBe(0);
    expect(snapTo15(-0)).toBe(0);
    expect(snapTo15(Number.NaN)).toBe(0);
  });

  it('clamps to 0..1440-lengthMinutes', () => {
    expect(clampStartMinute(-10, 30)).toBe(0);
    expect(clampStartMinute(0, 30)).toBe(0);
    expect(clampStartMinute(615, 30)).toBe(615);
    expect(clampStartMinute(1410, 30)).toBe(1410);
    expect(clampStartMinute(1440, 30)).toBe(1410);
    expect(clampStartMinute(1400, 60)).toBe(1380);

    expect(snapStartMinute(-20, 30)).toBe(0);
    expect(snapStartMinute(1430, 30)).toBe(1410);
    expect(snapStartMinute(22, 30)).toBe(15);
    expect(snapStartMinute(23, 30)).toBe(30);
  });

  it('hides fixed hour labels within 2 hours of the chosen hour', () => {
    // At 10:00 AM (near = 10), noon (12) is 2 h away -> hidden; 6a (6) is 4 h -> visible.
    expect(isFixedLabelVisible(12, 600)).toBe(false);
    expect(isFixedLabelVisible(6, 600)).toBe(true);
    expect(isFixedLabelVisible(0, 600)).toBe(true);
    expect(isFixedLabelVisible(18, 600)).toBe(true);
    expect(isFixedLabelVisible(24, 600)).toBe(true);

    // At 9:00 AM (near = 9), both 6a and noon are 3 h away -> both visible.
    expect(isFixedLabelVisible(6, 540)).toBe(true);
    expect(isFixedLabelVisible(12, 540)).toBe(true);

    // At 11:30 PM (near = 24), trailing 12a (24) is hidden.
    expect(isFixedLabelVisible(24, 1410)).toBe(false);
    expect(isFixedLabelVisible(18, 1410)).toBe(true);
  });

  it('places the Now chip on the far side from the ball when >= 15 min from snapped now', () => {
    expect(shouldShowNowChip(600, null, 30)).toBe(false);
    expect(shouldShowNowChip(600, 605, 30)).toBe(false); // snap(605)=600, diff=0
    expect(shouldShowNowChip(600, 608, 30)).toBe(true); // snap(608)=615, diff=15
    expect(shouldShowNowChip(615, 600, 30)).toBe(true);

    // Ball on left half -> Now chip on right; ball on right half -> Now chip on left.
    expect(nowChipSide(360)).toBe('right');
    expect(nowChipSide(720)).toBe('right');
    expect(nowChipSide(1080)).toBe('left');
    expect(nowChipX('left')).toBe(4);
    expect(nowChipX('right')).toBe(BEADS_VIEWBOX_WIDTH - 4 - BEADS_NOW_CHIP_WIDTH);
  });

  it('clamps bubble x inside row bounds and clear of the Now chip', () => {
    // Near midnight (left edge), unrated (width 146), no Now chip: min cx = 4 + 73 = 77
    expect(bubbleCenterX({ startMinute: 0, rated: false, showNow: false, nowSide: 'right' })).toBe(
      4 + BEADS_BUBBLE_WIDTH_PLAIN / 2,
    );

    // Near end of day (right edge), rated (width 236), Now chip on left: max cx = 358 - 118 = 240
    expect(bubbleCenterX({ startMinute: 1410, rated: true, showNow: true, nowSide: 'left' })).toBe(
      BEADS_VIEWBOX_WIDTH - 4 - BEADS_BUBBLE_WIDTH_RATED / 2,
    );

    // Ball at 6:00 AM with Now chip on right: hi = 362 - 4 - (58 + 6) = 294, max cx = 294 - 118 = 176
    const cxRightNow = bubbleCenterX({
      startMinute: 600,
      rated: true,
      showNow: true,
      nowSide: 'right',
    });
    expect(cxRightNow + BEADS_BUBBLE_WIDTH_RATED / 2).toBeLessThanOrEqual(nowChipX('right') - 6);

    // Ball at 6:00 PM with Now chip on left: lo = 4 + 58 + 6 = 68, min cx = 68 + 118 = 186
    const cxLeftNow = bubbleCenterX({
      startMinute: 1080,
      rated: true,
      showNow: true,
      nowSide: 'left',
    });
    expect(cxLeftNow - BEADS_BUBBLE_WIDTH_RATED / 2).toBeGreaterThanOrEqual(
      nowChipX('left') + BEADS_NOW_CHIP_WIDTH + 6,
    );
  });

  it('steps keyboard navigation by 15 min, Shift +-60 min, Home 0, End max', () => {
    expect(stepStartMinute(600, 'ArrowRight', false, 30)).toBe(615);
    expect(stepStartMinute(600, 'ArrowUp', false, 30)).toBe(615);
    expect(stepStartMinute(600, 'ArrowLeft', false, 30)).toBe(585);
    expect(stepStartMinute(600, 'ArrowDown', false, 30)).toBe(585);
    expect(stepStartMinute(600, 'ArrowRight', true, 30)).toBe(660);
    expect(stepStartMinute(600, 'ArrowLeft', true, 30)).toBe(540);
    expect(stepStartMinute(600, 'Home', false, 30)).toBe(0);
    expect(stepStartMinute(600, 'End', false, 30)).toBe(1410);
    expect(stepStartMinute(600, 'Enter', false, 30)).toBeNull();
  });
});
