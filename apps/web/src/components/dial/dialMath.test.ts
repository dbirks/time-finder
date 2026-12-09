import { describe, expect, it } from 'vitest';

import {
  DIAL_DETENT_MINUTES,
  DIAL_MAX_OFFSET_MINUTES,
  DIAL_MIN_OFFSET_MINUTES,
  DIAL_PX_PER_HOUR,
  applyDetent,
  clampDialOffset,
  dialHourLabel,
  dragToOffset,
  formatRelativeOffset,
  invertDetent,
  minutesToPx,
  pxToMinutes,
  snapRest,
  stepDialOffset,
} from './dialMath';

describe('dialMath', () => {
  it('maps minutes <-> px linearly for a strip of N px per hour', () => {
    expect(minutesToPx(60, 48)).toBe(48);
    expect(minutesToPx(-90, 48)).toBe(-72);
    expect(minutesToPx(0, 48)).toBe(0);
    expect(minutesToPx(30, 60)).toBe(30);

    expect(pxToMinutes(48, 48)).toBe(60);
    expect(pxToMinutes(-72, 48)).toBe(-90);
    expect(pxToMinutes(0, 48)).toBe(0);
    expect(pxToMinutes(10, 48)).toBe(12.5);
    expect(pxToMinutes(15, 60)).toBe(15);
    expect(pxToMinutes(minutesToPx(135, DIAL_PX_PER_HOUR))).toBe(135);
  });

  it('clamps offsets to [-12h, +24h]', () => {
    expect(clampDialOffset(-720)).toBe(-720);
    expect(clampDialOffset(-721)).toBe(DIAL_MIN_OFFSET_MINUTES);
    expect(clampDialOffset(1440)).toBe(1440);
    expect(clampDialOffset(1441)).toBe(DIAL_MAX_OFFSET_MINUTES);
    expect(clampDialOffset(0)).toBe(0);
    expect(clampDialOffset(-0)).toBe(0);
    expect(clampDialOffset(Number.NaN)).toBe(0);
  });

  it('applies continuous rubber-band detent within +-20 min of now', () => {
    expect(applyDetent(0)).toBe(0);
    expect(applyDetent(12.5)).toBe(0);
    expect(applyDetent(-12.5)).toBe(0);
    expect(applyDetent(DIAL_DETENT_MINUTES)).toBe(0);
    expect(applyDetent(-DIAL_DETENT_MINUTES)).toBe(0);

    expect(applyDetent(20.5)).toBe(0.5);
    expect(applyDetent(-20.5)).toBe(-0.5);
    expect(applyDetent(35)).toBe(15);
    expect(applyDetent(-45)).toBe(-25);
  });

  it('inverts detent cleanly and drags left into future, right into past', () => {
    expect(invertDetent(0)).toBe(0);
    expect(invertDetent(30)).toBe(50);
    expect(invertDetent(-30)).toBe(-50);

    // Dragging 10 px from now at 48 px/h (12.5 min) stays inside detent (0).
    expect(dragToOffset(0, -10, 48)).toBe(0);
    expect(dragToOffset(0, 10, 48)).toBe(0);

    // Dragging 48 px left (-48 px -> +60 raw min) clears detent -> +40 min.
    expect(dragToOffset(0, -48, 48)).toBe(40);
    // Dragging 48 px right (+48 px -> -60 raw min) clears detent -> -40 min.
    expect(dragToOffset(0, 48, 48)).toBe(-40);

    // Clamps at bounds even on huge drags.
    expect(dragToOffset(0, -5000, 48)).toBe(1440);
    expect(dragToOffset(0, 5000, 48)).toBe(-720);

    // Returning from +40 by dragging 48 px right lands back on 0.
    expect(dragToOffset(40, 48, 48)).toBe(0);
  });

  it('snaps rest offsets to the nearest 5 minutes and clamps', () => {
    expect(snapRest(0)).toBe(0);
    expect(snapRest(2)).toBe(0);
    expect(snapRest(-2)).toBe(0);
    expect(snapRest(3)).toBe(5);
    expect(snapRest(17)).toBe(15);
    expect(snapRest(18)).toBe(20);
    expect(snapRest(-13)).toBe(-15);
    expect(snapRest(1442)).toBe(1440);
    expect(snapRest(-722)).toBe(-720);
  });

  it('computes keyboard steps per ADR-0017', () => {
    expect(stepDialOffset(0, 'ArrowRight')).toBe(15);
    expect(stepDialOffset(0, 'ArrowUp')).toBe(15);
    expect(stepDialOffset(0, 'ArrowLeft')).toBe(-15);
    expect(stepDialOffset(0, 'ArrowDown')).toBe(-15);
    expect(stepDialOffset(0, 'PageUp')).toBe(60);
    expect(stepDialOffset(0, 'PageDown')).toBe(-60);
    expect(stepDialOffset(180, 'Home')).toBe(0);
    expect(stepDialOffset(1435, 'ArrowRight')).toBe(1440);
    expect(stepDialOffset(-715, 'ArrowLeft')).toBe(-720);
    expect(stepDialOffset(0, 'Enter')).toBeNull();
  });

  it('formats 3-hour dial labels and relative valuetext', () => {
    expect(dialHourLabel(0)).toBe('12A');
    expect(dialHourLabel(3)).toBe('3A');
    expect(dialHourLabel(6)).toBe('6A');
    expect(dialHourLabel(9)).toBe('9A');
    expect(dialHourLabel(12)).toBe('12P');
    expect(dialHourLabel(15)).toBe('3P');
    expect(dialHourLabel(18)).toBe('6P');
    expect(dialHourLabel(21)).toBe('9P');

    expect(formatRelativeOffset(0)).toBe('now');
    expect(formatRelativeOffset(15)).toBe('in 15 minutes');
    expect(formatRelativeOffset(60)).toBe('in 1 hour');
    expect(formatRelativeOffset(120)).toBe('in 2 hours');
    expect(formatRelativeOffset(90)).toBe('in 1 hour 30 minutes');
    expect(formatRelativeOffset(-60)).toBe('1 hour ago');
    expect(formatRelativeOffset(-15)).toBe('15 minutes ago');
  });
});
