import { describe, expect, it } from 'vitest';

import {
  BARS_X0,
  BARS_X1,
  LANES_X0,
  LANES_X1,
  barsHeight,
  barsHourIndex,
  barsMinuteToX,
  barsOutlineRect,
  barsSnapHour,
  barsXToMinute,
  compactClockLabel,
  formatDateChipLabel,
  laneBeadRadius,
  lanesHeight,
  lanesMinuteToX,
  lanesXToMinute,
  localDaySuffix,
  round1,
  snapLanesMinute,
  stepBarsMinute,
  stepLanesMinute,
  truncateZoneName,
} from './dayMath';

describe('dayMath bars geometry & snapping', () => {
  it('maps minutes to x and back across [6, 356]', () => {
    expect(barsMinuteToX(0)).toBe(BARS_X0);
    expect(barsMinuteToX(1440)).toBe(BARS_X1);
    expect(barsMinuteToX(720)).toBe((BARS_X0 + BARS_X1) / 2);

    expect(barsXToMinute(BARS_X0)).toBe(0);
    expect(barsXToMinute(BARS_X1)).toBe(1440);
    expect(barsXToMinute((BARS_X0 + BARS_X1) / 2)).toBe(720);
  });

  it('snaps pointer coordinates to whole hours within [0, 1380]', () => {
    expect(barsSnapHour(615, 30)).toBe(600);
    expect(barsSnapHour(599, 30)).toBe(540);
    expect(barsSnapHour(0, 30)).toBe(0);
    expect(barsSnapHour(-25, 30)).toBe(0);
    expect(barsSnapHour(1420, 30)).toBe(1380);
    expect(barsSnapHour(1500, 30)).toBe(1380);
    expect(barsSnapHour(1360, 90)).toBe(1320);
  });

  it('computes hour pill index, outline rect, and height', () => {
    expect(barsHourIndex(615)).toBe(10);
    expect(barsHourIndex(1410)).toBe(23);
    expect(barsHeight(3)).toBe(24 + 4 * 58 + 2);

    const outline = barsOutlineRect(615);
    expect(round1(outline.x)).toBe(round1(barsMinuteToX(600) - 1));
    expect(round1(outline.width)).toBe(round1((BARS_X1 - BARS_X0) / 24 + 2));
  });

  it('steps whole hours on keyboard', () => {
    expect(stepBarsMinute(615, 'ArrowRight', 30)).toBe(660);
    expect(stepBarsMinute(600, 'ArrowUp', 30)).toBe(660);
    expect(stepBarsMinute(615, 'ArrowLeft', 30)).toBe(540);
    expect(stepBarsMinute(600, 'ArrowDown', 30)).toBe(540);
    expect(stepBarsMinute(0, 'ArrowLeft', 30)).toBe(0);
    expect(stepBarsMinute(1380, 'ArrowRight', 30)).toBe(1380);
    expect(stepBarsMinute(600, 'Home', 30)).toBe(0);
    expect(stepBarsMinute(600, 'End', 30)).toBe(1380);
    expect(stepBarsMinute(600, 'Enter', 30)).toBeNull();
  });
});

describe('dayMath lanes geometry & snapping', () => {
  it('maps minutes to x and back across [64, 352]', () => {
    expect(lanesMinuteToX(0)).toBe(LANES_X0);
    expect(lanesMinuteToX(1440)).toBe(LANES_X1);
    expect(lanesMinuteToX(720)).toBe((LANES_X0 + LANES_X1) / 2);

    expect(lanesXToMinute(LANES_X0)).toBe(0);
    expect(lanesXToMinute(LANES_X1)).toBe(1440);
    expect(lanesXToMinute((LANES_X0 + LANES_X1) / 2)).toBe(720);
    expect(lanesHeight(3)).toBe(30 + 4 * 36 + 6);
  });

  it('snaps to 15-minute increments and steps keyboard ±15 / Shift ±60', () => {
    expect(snapLanesMinute(607, 30)).toBe(600);
    expect(snapLanesMinute(608, 30)).toBe(615);
    expect(snapLanesMinute(1430, 30)).toBe(1410);
    expect(snapLanesMinute(-10, 30)).toBe(0);

    expect(stepLanesMinute(600, 'ArrowRight', false, 30)).toBe(615);
    expect(stepLanesMinute(600, 'ArrowLeft', false, 30)).toBe(585);
    expect(stepLanesMinute(600, 'ArrowRight', true, 30)).toBe(660);
    expect(stepLanesMinute(600, 'ArrowLeft', true, 30)).toBe(540);
    expect(stepLanesMinute(600, 'Home', false, 30)).toBe(0);
    expect(stepLanesMinute(600, 'End', false, 30)).toBe(1410);
    expect(stepLanesMinute(600, 'Space', false, 30)).toBeNull();
  });

  it('computes lane bead magnification radius', () => {
    expect(laneBeadRadius(0)).toBeCloseTo(8.4, 5);
    expect(laneBeadRadius(10)).toBeCloseTo(5, 5);
  });
});

describe('dayMath labels & local-day suffix', () => {
  it('returns local-day suffix with real minus sign', () => {
    expect(localDaySuffix(0)).toBe('');
    expect(localDaySuffix(720)).toBe('');
    expect(localDaySuffix(1439)).toBe('');
    expect(localDaySuffix(1440)).toBe(' +1');
    expect(localDaySuffix(1590)).toBe(' +1');
    expect(localDaySuffix(-1)).toBe(' \u22121');
    expect(localDaySuffix(-180)).toBe(' \u22121');
  });

  it('truncates zone names over 20 characters with ellipsis', () => {
    expect(truncateZoneName('Eastern')).toBe('Eastern');
    expect(truncateZoneName('12345678901234567890')).toBe('12345678901234567890');
    expect(truncateZoneName('123456789012345678901')).toBe('1234567890123456789\u2026');
  });

  it('compacts clock labels and formats DateChip labels', () => {
    expect(compactClockLabel('8:30 PM')).toBe('8:30p');
    expect(compactClockLabel('10:15 AM')).toBe('10:15a');
    expect(compactClockLabel('8:30p')).toBe('8:30p');

    expect(formatDateChipLabel('2026-12-12', '2026-12-12')).toBe('Today');
    expect(formatDateChipLabel('2026-12-14', '2026-12-12')).toBe('Dec 14');
    expect(formatDateChipLabel('2027-01-05', '2026-12-12')).toBe('Jan 5, 2027');
  });
});
