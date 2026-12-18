// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { subsolarPoint } from '@time-finder/geo';

import { PolarMap } from '../PolarMap';
import { C, R, rad, sunRotateDeg, unwrapAngle } from '../geometry';
import {
  RimSunLayer,
  SUN_FOLLOW_STOP_DEG,
  SUN_FOLLOW_TIME_CONSTANT_MS,
  SUN_VALUE_MAX,
  SUN_VALUE_MIN,
  sunSliderValue,
  utcSunValue,
} from './RimSunLayer';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const WORKED_LABEL =
  'Map seen from above the North Pole at 10:00 am EST. Pie slices are hourly ' +
  'time zones, shaded like the sky there. Added: EST, PST, IST.';

describe('sunSliderValue (README "The sun", "Accessibility")', () => {
  it("reads the instant the map is labelled with, as the sun's value", () => {
    expect(sunSliderValue(WORKED_LABEL)).toEqual({ minute: 600, text: '10:00 am EST' });
  });

  it('parses the lower-case label and speaks am/pm in lower case (ADR-0024)', () => {
    expect(sunSliderValue('Map ... at 10:00 am EST.')).toEqual({
      minute: 600,
      text: '10:00 am EST',
    });
    expect(sunSliderValue('Map ... at 6:07 pm EST.')).toEqual({
      minute: 1087,
      text: '6:07 pm EST',
    });
  });

  it('handles the midnight and noon edges of the 12-hour clock', () => {
    expect(sunSliderValue('Map ... at 12:00 am EST.')).toEqual({
      minute: 0,
      text: '12:00 am EST',
    });
    expect(sunSliderValue('Map ... at 12:07 am EST.')).toEqual({
      minute: 7,
      text: '12:07 am EST',
    });
    expect(sunSliderValue('Map ... at 12:00 pm EST.')).toEqual({
      minute: 720,
      text: '12:00 pm EST',
    });
    expect(sunSliderValue('Map ... at 11:45 pm UTC−9.')).toEqual({
      minute: 1425,
      text: '11:45 pm UTC−9',
    });
  });

  it('says nothing when the label names no time', () => {
    expect(sunSliderValue('World map seen from above the North Pole.')).toBeNull();
  });

  it('falls back to the same instant in UTC, never to no value', () => {
    const value = utcSunValue(Date.UTC(2026, 11, 7, 15, 0, 0));
    expect(value.minute).toBe(900);
    expect(value.text).toBe('3:00 pm UTC');
    // Just before midnight UTC wraps to the start of the day.
    expect(utcSunValue(Date.UTC(2026, 11, 8, 0, 0, 0)).minute).toBe(0);
  });
});

describe('the sun as a slider', () => {
  it('carries role, name and the live value the design promises', () => {
    const { container } = render(
      <svg>
        <RimSunLayer
          instantMs={Date.UTC(2026, 11, 7, 15, 0, 0)}
          onSunDrag={vi.fn()}
          value={{ minute: 600, text: '10:00 am EST' }}
        />
      </svg>,
    );
    const sun = container.querySelector<SVGGElement>('.tf-map-rim-sun')!;
    expect(sun.getAttribute('role')).toBe('slider');
    expect(sun.getAttribute('aria-label')).toBe('Drag the sun to change the time');
    expect(sun.getAttribute('aria-valuemin')).toBe(String(SUN_VALUE_MIN));
    expect(sun.getAttribute('aria-valuemax')).toBe(String(SUN_VALUE_MAX));
    expect(SUN_VALUE_MIN).toBe(0);
    expect(SUN_VALUE_MAX).toBe(1439);
    expect(sun.getAttribute('aria-valuenow')).toBe('600');
    expect(sun.getAttribute('aria-valuetext')).toBe('10:00 am EST');
  });

  it('still names a value when the caller gives no viewer clock', () => {
    const { container } = render(
      <svg>
        <RimSunLayer instantMs={Date.UTC(2026, 11, 7, 15, 0, 0)} onSunDrag={vi.fn()} />
      </svg>,
    );
    const sun = container.querySelector<SVGGElement>('.tf-map-rim-sun')!;
    expect(sun.getAttribute('aria-valuenow')).toBe('900');
    expect(sun.getAttribute('aria-valuetext')).toBe('3:00 pm UTC');
  });

  it('is silent and unlabelled when it cannot be dragged', () => {
    const { container } = render(
      <svg>
        <RimSunLayer instantMs={Date.UTC(2026, 11, 7, 15, 0, 0)} />
      </svg>,
    );
    const sun = container.querySelector<SVGGElement>('.tf-map-rim-sun')!;
    expect(sun.getAttribute('role')).toBeNull();
    expect(sun.getAttribute('aria-valuenow')).toBeNull();
    expect(sun.getAttribute('aria-valuemin')).toBeNull();
    expect(sun.getAttribute('aria-valuetext')).toBeNull();
  });

  it('the hero map announces the time its own label names', () => {
    const { container } = render(
      <PolarMap
        instantMs={Date.UTC(2026, 11, 7, 15, 0, 0)}
        slices={[]}
        added={[]}
        variant="hero"
        onPick={vi.fn()}
        onSunDrag={vi.fn()}
        label={WORKED_LABEL}
      />,
    );
    const sun = container.querySelector<SVGGElement>('.tf-map-rim-sun')!;
    expect(sun.getAttribute('aria-valuenow')).toBe('600');
    expect(sun.getAttribute('aria-valuetext')).toBe('10:00 am EST');
  });

  it('the announced value follows the meeting start', () => {
    const { container, rerender } = render(
      <PolarMap
        instantMs={Date.UTC(2026, 11, 7, 15, 15, 0)}
        slices={[]}
        added={[]}
        variant="hero"
        onPick={vi.fn()}
        onSunDrag={vi.fn()}
        label="Map seen from above the North Pole at 10:15 am EST. Added: none."
      />,
    );
    expect(
      container.querySelector<SVGGElement>('.tf-map-rim-sun')!.getAttribute('aria-valuenow'),
    ).toBe('615');
    rerender(
      <PolarMap
        instantMs={Date.UTC(2026, 11, 7, 15, 30, 0)}
        slices={[]}
        added={[]}
        variant="hero"
        onPick={vi.fn()}
        onSunDrag={vi.fn()}
        label="Map seen from above the North Pole at 10:30 am EST. Added: none."
      />,
    );
    expect(
      container.querySelector<SVGGElement>('.tf-map-rim-sun')!.getAttribute('aria-valuenow'),
    ).toBe('630');
  });
});

/** Fake rAF: callbacks run only when `frame(ts)` is called. */
function fakeRaf() {
  let nextId = 1;
  const callbacks = new Map<number, FrameRequestCallback>();
  const requestAnimationFrame = vi.fn((callback: FrameRequestCallback): number => {
    const id = nextId++;
    callbacks.set(id, callback);
    return id;
  });
  const cancelAnimationFrame = vi.fn((id: number): void => {
    callbacks.delete(id);
  });
  vi.stubGlobal('requestAnimationFrame', requestAnimationFrame);
  vi.stubGlobal('cancelAnimationFrame', cancelAnimationFrame);
  return {
    requestAnimationFrame,
    cancelAnimationFrame,
    pending: () => callbacks.size,
    frame(timestamp: number) {
      const current = [...callbacks.entries()];
      callbacks.clear();
      for (const [, callback] of current) callback(timestamp);
    },
  };
}

/** The raw rotation target for an instant, north view. */
function targetAt(instantMs: number): number {
  return sunRotateDeg(subsolarPoint(instantMs).lon);
}

/** The angle the follower has drawn: the SVG transform attribute about (400, 400). */
function styleAngle(sun: Element): number {
  const match = /rotate\((-?[\d.]+) 400 400\)/.exec(sun.getAttribute('transform') ?? '');
  if (match === null) throw new Error('the sun has no transform attribute rotation');
  return Number(match[1]);
}

function stubSvgRect(container: HTMLElement): void {
  container.querySelector('svg')!.getBoundingClientRect = () =>
    ({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 780,
      bottom: 780,
      width: 780,
      height: 780,
      toJSON: () => ({}),
    }) as DOMRect;
}

/** Client point at the sun's drawn position for a rotation `angle`. */
function sunPointer(angle: number): { clientX: number; clientY: number } {
  const screen = rad(90 + angle);
  const radius = R + 30;
  return {
    clientX: C + radius * Math.cos(screen) - 10,
    clientY: C + radius * Math.sin(screen) - 10,
  };
}

function sunView(instantMs: number, onSunDrag?: (ms: number) => void) {
  return (
    <svg viewBox="10 10 780 780">
      <RimSunLayer instantMs={instantMs} onSunDrag={onSunDrag} />
    </svg>
  );
}

describe('the sun follower (ADR-0024 item 6)', () => {
  it('moves exponentially with the frame timestamp and reverses mid-glide continuously', () => {
    const raf = fakeRaf();
    const t0 = Date.UTC(2026, 11, 7, 15, 0, 0);
    const t1 = t0 + 2 * 3_600_000;
    const start = targetAt(t0);
    const target1 = unwrapAngle(start, targetAt(t1));
    expect(Math.abs(target1 - start)).toBeGreaterThan(20);

    const { container, rerender } = render(sunView(t0));
    const sun = container.querySelector('.tf-map-rim-sun')!;
    expect(styleAngle(sun)).toBeCloseTo(start, 2);

    rerender(sunView(t1));
    // A new target changes only the target; the drawn angle stays put.
    expect(styleAngle(sun)).toBeCloseTo(start, 2);

    // First frame only establishes the clock.
    raf.frame(0);
    expect(styleAngle(sun)).toBeCloseTo(start, 2);

    const alpha16 = 1 - Math.exp(-16 / SUN_FOLLOW_TIME_CONSTANT_MS);
    const at16 = start + (target1 - start) * alpha16;
    raf.frame(16);
    expect(styleAngle(sun)).toBeCloseTo(at16, 2);
    const at32 = at16 + (target1 - at16) * alpha16;
    raf.frame(32);
    expect(styleAngle(sun)).toBeCloseTo(at32, 2);
    raf.frame(48);
    const beforeReverse = styleAngle(sun);
    let previous = beforeReverse;

    // Reverse towards t0 while still gliding towards t1.
    rerender(sunView(t0));
    expect(styleAngle(sun)).toBeCloseTo(beforeReverse, 2);
    const reverseTarget = targetAt(t0);
    let maxStep = 0;
    for (const ts of [64, 80, 96, 112]) {
      raf.frame(ts);
      const current = styleAngle(sun);
      const step = Math.abs(current - previous);
      const remaining = Math.abs(reverseTarget - previous);
      const allowed = remaining * alpha16;
      expect(step).toBeLessThanOrEqual(allowed + 0.02);
      expect(step).toBeGreaterThan(0);
      if (step > maxStep) maxStep = step;
      previous = current;
    }
    // The first reversal frame turns back towards the start, not further away.
    expect(previous).toBeLessThan(beforeReverse);
    expect(maxStep).toBeLessThanOrEqual(Math.abs(target1 - start) * alpha16 + 0.02);
  });

  it('grabs from the drawn angle mid-glide without a jump, follows the finger, then glides on release', () => {
    const raf = fakeRaf();
    const t0 = Date.UTC(2026, 11, 7, 15, 0, 0);
    const t1 = t0 + 2 * 3_600_000;
    const onSunDrag = vi.fn();
    const { container, rerender } = render(sunView(t0, onSunDrag));
    stubSvgRect(container);
    const sun = container.querySelector<SVGGElement>('.tf-map-rim-sun')!;
    rerender(sunView(t1, onSunDrag));
    raf.frame(0);
    raf.frame(16);
    raf.frame(32);
    const mid = styleAngle(sun);
    const target1 = unwrapAngle(mid, targetAt(t1));
    expect(Math.abs(target1 - mid)).toBeGreaterThan(10);

    // Grab the sun where it is drawn now.
    const down = sunPointer(mid);
    fireEvent.pointerDown(sun, { pointerId: 1, pointerType: 'touch', ...down });
    expect(sun.getAttribute('class')).toContain('dragging');
    // The grab starts from the drawn angle: no jump to the glide target or a snap.
    expect(styleAngle(sun)).toBeCloseTo(mid, 2);

    // The emitted time is snapped to the 15-minute grid; the drawn angle moves on.
    if (onSunDrag.mock.calls.length > 0) {
      expect((onSunDrag.mock.calls.at(-1)![0] as number) % 900_000).toBe(0);
    }
    const alpha16 = 1 - Math.exp(-16 / SUN_FOLLOW_TIME_CONSTANT_MS);
    raf.frame(48);
    const afterGrab = styleAngle(sun);
    expect(Math.abs(afterGrab - mid)).toBeLessThanOrEqual(Math.abs(mid - target1) * alpha16 + 0.02);
    expect(Math.abs(afterGrab - mid)).toBeLessThan(0.5);

    // Move the finger 12° round from the drawn sun: the follower heads there smoothly.
    const pointerTargetAngle = afterGrab + 12;
    const move = sunPointer(pointerTargetAngle);
    fireEvent.pointerMove(sun, { pointerId: 1, pointerType: 'touch', ...move });
    let previous = afterGrab;
    for (const ts of [64, 80]) {
      raf.frame(ts);
      const current = styleAngle(sun);
      expect(Math.abs(current - previous)).toBeLessThanOrEqual(
        Math.abs(pointerTargetAngle - previous) * alpha16 + 0.02,
      );
      previous = current;
    }
    expect(previous).toBeGreaterThan(afterGrab);

    // Release: the drawn angle does not jump, then it glides to the snapped target.
    const released = styleAngle(sun);
    fireEvent.pointerUp(sun, { pointerId: 1, pointerType: 'touch', ...move });
    expect(sun.getAttribute('class')).not.toContain('dragging');
    expect(styleAngle(sun)).toBeCloseTo(released, 2);
    expect(raf.pending()).toBeGreaterThan(0);
    let glidePrev = released;
    const glideTarget = unwrapAngle(glidePrev, targetAt(t1));
    for (const ts of [96, 112, 128]) {
      raf.frame(ts);
      const current = styleAngle(sun);
      expect(Math.abs(current - glidePrev)).toBeLessThanOrEqual(
        Math.abs(glideTarget - glidePrev) * alpha16 + 0.02,
      );
      glidePrev = current;
    }
  });

  it('takes the short way round across ±180 instead of jumping to the other branch', () => {
    const raf = fakeRaf();
    // The subsolar longitude wraps from about +174° to about -176° between these.
    const tA = Date.parse('2026-12-06T23:45:00Z');
    const tB = Date.parse('2026-12-07T00:15:00Z');
    const start = targetAt(tA);
    const rawEnd = targetAt(tB);
    expect(Math.abs(start - rawEnd)).toBeGreaterThan(300);
    const branch = unwrapAngle(start, rawEnd);
    expect(Math.abs(branch - rawEnd)).toBeGreaterThan(300);
    expect(Math.abs(branch - start)).toBeLessThan(20);

    const { container, rerender } = render(sunView(tA));
    const sun = container.querySelector('.tf-map-rim-sun')!;
    rerender(sunView(tB));
    const alpha16 = 1 - Math.exp(-16 / SUN_FOLLOW_TIME_CONSTANT_MS);
    let previous = styleAngle(sun);
    let ts = 16;
    let biggest = 0;
    const bound = Math.abs(branch - start) * alpha16 + 0.02;
    for (let i = 0; i < 200 && raf.pending() > 0; i++) {
      raf.frame(ts);
      ts += 16;
      const current = styleAngle(sun);
      const step = Math.abs(current - previous);
      if (step > biggest) biggest = step;
      previous = current;
    }
    expect(biggest).toBeLessThanOrEqual(bound);
    // It walks the short arc (~7.5°) and stops on the branch, never at rawEnd.
    expect(styleAngle(sun)).toBeCloseTo(branch, 1);
    expect(Math.abs(styleAngle(sun) - rawEnd)).toBeGreaterThan(300);
    expect(Math.abs(branch - start)).toBeLessThan(20);
    expect(raf.pending()).toBe(0);
  });

  it('under reduced motion sets the angle at once, with no frame scheduled', () => {
    const raf = fakeRaf();
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    const t0 = Date.UTC(2026, 11, 7, 15, 0, 0);
    const t1 = t0 + 2 * 3_600_000;
    const { container, rerender } = render(sunView(t0));
    const sun = container.querySelector('.tf-map-rim-sun')!;
    expect(styleAngle(sun)).toBeCloseTo(targetAt(t0), 2);
    rerender(sunView(t1));
    expect(styleAngle(sun)).toBeCloseTo(targetAt(t1), 2);
    expect(raf.requestAnimationFrame).not.toHaveBeenCalled();
    expect(raf.pending()).toBe(0);
  });

  it('stops when within 0.05° and cancels the pending frame on unmount', () => {
    const raf = fakeRaf();
    const t0 = Date.UTC(2026, 11, 7, 15, 0, 0);
    const t1 = t0 + 1_000; // about 0.004°: already within the stop distance
    expect(SUN_FOLLOW_STOP_DEG).toBe(0.05);
    const { container, rerender, unmount } = render(sunView(t0));
    const sun = container.querySelector('.tf-map-rim-sun')!;
    rerender(sunView(t1));
    raf.frame(0);
    expect(styleAngle(sun)).toBeCloseTo(targetAt(t1), 2);
    expect(raf.pending()).toBe(0);

    // A larger move leaves a pending frame; unmounting cancels it.
    rerender(sunView(t0 + 2 * 3_600_000));
    expect(raf.pending()).toBe(1);
    unmount();
    expect(raf.cancelAnimationFrame).toHaveBeenCalled();
    expect(raf.pending()).toBe(0);
  });
});
