// @vitest-environment jsdom
/**
 * The status line under the map (README "Status line and hint", "Touch and
 * mouse on the map"): a toggle says "Added EST · Eastern · UTC−5" / "Removed
 * EST · Eastern" for 2 s. The keyboard keeps the slice focused, so the fresh
 * message has to win over the focus probe — and a live pointer probe still
 * wins over a message left over from the tap before it.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { pt, R } from './geometry';
import { PolarMap, type MapAdded, type MapSlice } from './PolarMap';

const slices: MapSlice[] = [
  {
    offsetMinutes: -300,
    code: 'EST',
    name: 'Eastern',
    timeLabel: '10:00 AM',
    zone: 'America/New_York',
  },
  { offsetMinutes: 0, code: 'GMT', name: 'UK', timeLabel: '3:00 PM', zone: 'Europe/London' },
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
      label: 'Map seen from above the North Pole at 10:00 AM EST. Added: EST.',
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
