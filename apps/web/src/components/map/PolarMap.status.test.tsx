// @vitest-environment jsdom
/**
 * The status line under the map (README "Status line and hint", "Touch and
 * mouse on the map"): a toggle says "Added EST · Eastern · UTC−5" / "Removed
 * EST · Eastern" for 2 s. The keyboard keeps the slice focused, so the fresh
 * message has to win over the focus probe — and a live pointer probe still
 * wins over a message left over from the tap before it.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { pt, R } from './geometry';
import { PolarMap, type MapAdded, type MapSlice } from './PolarMap';

const slices: MapSlice[] = [
  {
    offsetMinutes: -300,
    code: 'EST',
    name: 'Eastern',
    timeLabel: '10:00 am',
    zone: 'America/New_York',
  },
  { offsetMinutes: 0, code: 'GMT', name: 'UK', timeLabel: '3:00 pm', zone: 'Europe/London' },
];
const added: MapAdded[] = [{ id: 'est', offsetMinutes: -300, badge: 'EST 10:00a', code: 'EST' }];

function setup(overrides: Record<string, unknown> = {}) {
  const onPick = vi.fn();
  const onRemove = vi.fn();
  const utils = render(
    createElement(PolarMap, {
      instantMs: Date.UTC(2026, 11, 7, 15, 0, 0),
      slices,
      added,
      variant: 'hero',
      onPick,
      onRemove,
      label: 'Map seen from above the North Pole at 10:00 am EST. Added: EST.',
      ...overrides,
    }),
  );
  const offset = (offsetMinutes: number): SVGGElement =>
    utils.container.querySelector(`[data-tf-offset="${offsetMinutes}"]`) as SVGGElement;
  const status = (): HTMLElement => screen.getByTestId('map-tap-status');
  return { ...utils, onPick, onRemove, offset, status };
}

/** jsdom has no layout: map client pixels onto the final viewBox 1:1. */
function stubGeometry(container: HTMLElement, size = 780): void {
  const rect = (): DOMRect =>
    ({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: size,
      bottom: size,
      width: size,
      height: size,
      toJSON: () => ({}),
    }) as DOMRect;
  container.querySelector('svg')!.getBoundingClientRect = rect;
  container.getBoundingClientRect = rect;
}

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('the toggle message in the status line', () => {
  it('names the added zone even while the keyboard holds the slice focused', () => {
    const { offset, status } = setup();
    const est = offset(-300);
    fireEvent.focus(est);
    expect(status().textContent).toBe('EST · Eastern · UTC−5');

    fireEvent.keyDown(est, { key: 'Enter' });
    expect(status().textContent).toBe('Removed EST · Eastern');
    // The focus never moved, and the message still shows.
    expect(est.querySelector('path') !== null).toBe(true);
  });

  it('gives way to a live pointer probe over the slice the finger is on', () => {
    const { container, offset, status } = setup();
    stubGeometry(container);
    fireEvent.focus(offset(-300));
    fireEvent.keyDown(offset(-300), { key: 'Enter' });
    expect(status().textContent).toBe('Removed EST · Eastern');

    const surface = container.querySelector('.tf-polar-map')!;
    const at = (lon: number): { clientX: number; clientY: number } => {
      const [x, y] = pt(lon, R * 0.7);
      // viewBox '10 10 780 780' at 1:1 scale.
      return { clientX: x - 10, clientY: y - 10 };
    };
    // Press the slice it is on: the name only comes after a hold, so the fresh
    // message is still what the line says.
    fireEvent.pointerDown(surface, { pointerId: 3, pointerType: 'touch', ...at(-75) });
    expect(status().textContent).toBe('Removed EST · Eastern');
    // Moving onto another slice names it at once, message or not.
    fireEvent.pointerMove(surface, { pointerId: 3, pointerType: 'touch', ...at(0) });
    expect(status().textContent).toBe('GMT · UK · UTC+0');
  });
});

// @vitest-environment jsdom is set at the top of this file; the block below
// covers the round-22 README "Update notice" (item 11).
describe('the update notice in the status line', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows the notice instead of the hint, steps aside for a message and comes back', () => {
    vi.useFakeTimers();
    const { offset, status } = setup({ updateReady: true });
    // Priority 3: the notice replaces the hint (added.length is 1).
    expect(status().textContent).toBe('A new version is ready · Reload');
    // Priority 1: a focused slice is named over the notice.
    fireEvent.focus(offset(-300));
    expect(status().textContent).toBe('EST · Eastern · UTC−5');
    // Priority 2: the fresh message wins over the focus probe.
    fireEvent.keyDown(offset(-300), { key: 'Enter' });
    expect(status().textContent).toBe('Removed EST · Eastern');
    // Once the focus lets go and the 2 s message clears, the notice returns.
    fireEvent.blur(offset(-300));
    act(() => {
      vi.advanceTimersByTime(2100);
    });
    expect(status().textContent).toBe('A new version is ready · Reload');
  });

  it('a live pointer probe still names the slice over the notice', () => {
    const { container, status } = setup({ updateReady: true });
    stubGeometry(container);
    const surface = container.querySelector('.tf-polar-map')!;
    const at = (lon: number): { clientX: number; clientY: number } => {
      const [x, y] = pt(lon, R * 0.7);
      // viewBox '10 10 780 780' at 1:1 scale.
      return { clientX: x - 10, clientY: y - 10 };
    };
    fireEvent.pointerDown(surface, { pointerId: 3, pointerType: 'touch', ...at(-75) });
    // The hold has not finished: the name is not up yet, the notice still is.
    expect(status().textContent).toBe('A new version is ready · Reload');
    fireEvent.pointerMove(surface, { pointerId: 3, pointerType: 'touch', ...at(0) });
    expect(status().textContent).toBe('GMT · UK · UTC+0');
  });

  it('Reload calls onReload once, and a press on it is not a map tap', () => {
    const onReload = vi.fn();
    const { container, status, onPick, onRemove } = setup({ updateReady: true, onReload });
    stubGeometry(container);
    const reload = screen.getByTestId('map-update-reload');
    expect(reload.tagName).toBe('BUTTON');
    // Press and lift on the button, over the disc: the map must not see a tap.
    const [x, y] = pt(0, R * 0.7);
    const at = { clientX: x - 10, clientY: y - 10 };
    fireEvent.pointerDown(reload, { pointerId: 9, pointerType: 'touch', ...at });
    fireEvent.pointerUp(reload, { pointerId: 9, pointerType: 'touch', ...at });
    fireEvent.click(reload);
    expect(onReload).toHaveBeenCalledTimes(1);
    expect(onPick).not.toHaveBeenCalled();
    expect(onRemove).not.toHaveBeenCalled();
    expect(status().textContent).toBe('A new version is ready · Reload');
  });

  it('Reload stays a real button that the keyboard can reach and use', () => {
    const onReload = vi.fn();
    const { onRemove, onPick } = setup({ updateReady: true, onReload });
    const reload = screen.getByTestId('map-update-reload');
    expect(reload.getAttribute('type')).toBe('button');
    reload.focus();
    expect(document.activeElement).toBe(reload);
    // Enter on the button must not reach the map's keyboard handlers.
    fireEvent.keyDown(reload, { key: 'Enter' });
    fireEvent.click(reload);
    expect(onReload).toHaveBeenCalledTimes(1);
    expect(onPick).not.toHaveBeenCalled();
    expect(onRemove).not.toHaveBeenCalled();
  });

  it('does not retire the hint on its own', () => {
    const { status } = setup({ updateReady: true });
    expect(status().textContent).toBe('A new version is ready · Reload');
    expect(localStorage.getItem('tf-hint-gone')).toBeNull();
  });

  it('still shows with the hint retired for good, and the hint stays gone without it', () => {
    localStorage.setItem('tf-hint-gone', '1');
    const { status } = setup({ updateReady: true });
    expect(status().textContent).toBe('A new version is ready · Reload');
    cleanup();
    const { status: plain } = setup();
    expect(plain().textContent).toBe('');
    expect(localStorage.getItem('tf-hint-gone')).toBe('1');
  });
});
