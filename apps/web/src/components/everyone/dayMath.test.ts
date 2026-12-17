import { describe, expect, it } from 'vitest';

import {
  BARS_X0,
  BARS_X1,
  DAY_AXIS_LABELS,
  GRAB_CLOSE_THRESHOLD_PX,
  barsBottomLabelY,
  barsEveryoneWord,
  barsHasWindows,
  barsHeight,
  barsHourIndex,
  barsLeastBadHours,
  barsMaxStartMinute,
  barsMinuteToX,
  barsOutlineRect,
  barsSnapHour,
  barsXToMinute,
  clampStartMinute,
  formatDateChipLabel,
  grabCloses,
  grabDragOffset,
  round1,
  stepBarsMinute,
  truncateZoneName,
} from './dayMath';

const NO_WINDOWS: readonly null[] = Array.from({ length: 24 }, () => null);
const ONE_BEST: (null | 'best')[] = Array.from({ length: 24 }, (_, h) =>
  h === 10 ? 'best' : null,
);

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
    // Round 22 (item 8): one zone keeps the old height; 2+ zones grow by 22.
    expect(barsHeight(0)).toBe(24 + 1 * 58 + 2);
    expect(barsHeight(1)).toBe(24 + 2 * 58 + 2);
    expect(barsHeight(2)).toBe(24 + 3 * 58 + 2 + 22);
    expect(barsHeight(3)).toBe(24 + 4 * 58 + 2 + 22);

    const outline = barsOutlineRect(615);
    expect(round1(outline.x)).toBe(round1(barsMinuteToX(600) - 1));
    expect(round1(outline.width)).toBe(round1((BARS_X1 - BARS_X0) / 24 + 2));
  });

  it('repeats the axis labels under the Everyone row with 2+ zones', () => {
    // 20 units below the bottom of the Everyone row's pills (y0 + 22 + 26 + 20).
    expect(barsBottomLabelY(2)).toBe(24 + 2 * 58 + 22 + 26 + 20);
    expect(barsBottomLabelY(3)).toBe(24 + 3 * 58 + 22 + 26 + 20);
    // and it stays inside the grown viewBox
    expect(barsBottomLabelY(2)).toBeLessThan(barsHeight(2));
  });

  it('labels the compare axis with spelled-out AM/PM, noon at 12 (round 22)', () => {
    expect(DAY_AXIS_LABELS.map((l) => l.text)).toEqual(['12 AM', '6 AM', 'noon', '6 PM', '12 AM']);
    expect(DAY_AXIS_LABELS.map((l) => l.hour)).toEqual([0, 6, 12, 18, 24]);
    expect(DAY_AXIS_LABELS.map((l) => l.anchor)).toEqual([
      'start',
      'middle',
      'middle',
      'middle',
      'end',
    ]);
  });

  it('steps whole hours on keyboard', () => {
    expect(stepBarsMinute(615, 'ArrowRight', 30)).toBe(660);
    expect(stepBarsMinute(615, 'ArrowUp', 30)).toBe(660);
    expect(stepBarsMinute(615, 'ArrowLeft', 30)).toBe(540);
    expect(stepBarsMinute(615, 'ArrowDown', 30)).toBe(540);
    expect(stepBarsMinute(615, 'Home', 30)).toBe(0);
    expect(stepBarsMinute(615, 'End', 30)).toBe(1380);
    expect(stepBarsMinute(1380, 'ArrowRight', 30)).toBe(1380);
    expect(stepBarsMinute(615, 'PageDown', 30)).toBeNull();
    expect(barsMaxStartMinute(90)).toBe(1320);
    expect(clampStartMinute(1435, 30)).toBe(1410);
  });
});

describe('dayMath Everyone row (ADR-0022 item 24)', () => {
  it('reads "no windows" from the hour ratings', () => {
    expect(barsHasWindows(NO_WINDOWS)).toBe(false);
    expect(barsHasWindows(ONE_BEST)).toBe(true);
    expect(barsHasWindows(Array.from({ length: 24 }, () => 'ok' as const))).toBe(true);
  });

  it('takes least-bad hours only while nothing is Best or OK', () => {
    const groups = [{ startMinute: 1230 }, { startMinute: 1290 }, { startMinute: 60 }];
    expect(barsLeastBadHours(groups, NO_WINDOWS)).toEqual([1, 20, 21]);
    expect(barsLeastBadHours(groups, ONE_BEST)).toEqual([]);
    expect(barsLeastBadHours([], NO_WINDOWS)).toEqual([]);
    expect(
      barsLeastBadHours([{ startMinute: 1440 }, { startMinute: Number.NaN }], NO_WINDOWS),
    ).toEqual([23]);
  });

  it('words the Everyone row Best / OK / Least bad / nothing', () => {
    const base = { zoneCount: 3, hourRatings: NO_WINDOWS, leastBad: [{ startMinute: 1230 }] };
    expect(barsEveryoneWord({ ...base, rating: 'best', startMinute: 600 })).toBe('Best');
    expect(barsEveryoneWord({ ...base, rating: 'ok', startMinute: 600 })).toBe('OK');
    expect(barsEveryoneWord({ ...base, rating: 'down', startMinute: 1215 })).toBe('Least bad');
    expect(barsEveryoneWord({ ...base, rating: 'down', startMinute: 1230 })).toBe('Least bad');
    expect(barsEveryoneWord({ ...base, rating: 'down', startMinute: 1290 })).toBeNull();
    expect(barsEveryoneWord({ ...base, rating: null, startMinute: 1230 })).toBe('Least bad');
    // A rated day never shows the least-bad word, and one zone has no word at all.
    expect(
      barsEveryoneWord({ ...base, hourRatings: ONE_BEST, rating: 'down', startMinute: 1230 }),
    ).toBeNull();
    expect(
      barsEveryoneWord({
        zoneCount: 1,
        hourRatings: NO_WINDOWS,
        leastBad: [],
        rating: null,
        startMinute: 0,
      }),
    ).toBeNull();
  });
});

describe('dayMath grab-bar drag (ADR-0022 item 22)', () => {
  it('follows the finger down only and closes past 90 px', () => {
    expect(grabDragOffset(100, 160)).toBe(60);
    expect(grabDragOffset(100, 100)).toBe(0);
    expect(grabDragOffset(100, 40)).toBe(0); // upwards never moves the page
    expect(grabDragOffset(100, Number.NaN)).toBe(0);
    expect(GRAB_CLOSE_THRESHOLD_PX).toBe(90);
    expect(grabCloses(90)).toBe(false);
    expect(grabCloses(91)).toBe(true);
  });
});

describe('dayMath labels', () => {
  it('truncates zone names over 20 characters with ellipsis', () => {
    expect(truncateZoneName('Eastern Standard Very Long Zone Name')).toBe('Eastern Standard Ve…');
    expect(truncateZoneName('Eastern')).toBe('Eastern');
    expect(truncateZoneName('12345678901234567890')).toBe('12345678901234567890');
    expect(truncateZoneName('123456789012345678901')).toBe('1234567890123456789…');
  });

  it('formats DateChip labels', () => {
    expect(formatDateChipLabel('2026-12-12', '2026-12-12')).toBe('Today');
    expect(formatDateChipLabel('2026-12-14', '2026-12-12')).toBe('Dec 14');
    expect(formatDateChipLabel('2027-01-05', '2026-12-12')).toBe('Jan 5, 2027');
    expect(formatDateChipLabel('nope', '2026-12-12')).toBe('nope');
  });
});
