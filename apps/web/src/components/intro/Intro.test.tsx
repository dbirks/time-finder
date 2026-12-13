// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { hasSeenIntro, INTRO_SEEN_KEY, Intro, markIntroSeen } from './Intro';

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

describe('Intro', () => {
  afterEach(() => {
    cleanup();
  });

  it('tracks seen state in storage safely', () => {
    const storage = memoryStorage();
    expect(hasSeenIntro(storage)).toBe(false);
    markIntroSeen(storage);
    expect(storage.getItem(INTRO_SEEN_KEY)).toBe('1');
    expect(hasSeenIntro(storage)).toBe(true);
    expect(hasSeenIntro(null)).toBe(false);
  });

  it('renders nothing when closed and shows the final copy + 92 px logo when open', () => {
    const { container, rerender } = render(<Intro open={false} onClose={vi.fn()} />);
    expect(container.firstChild).toBeNull();

    rerender(<Intro open onClose={vi.fn()} />);
    const dialog = screen.getByRole('dialog', { name: 'Time Finder' });
    expect(dialog).toBeTruthy();
    expect(dialog.querySelector('svg')?.getAttribute('width')).toBe('92');
    expect(screen.getByText('Find a good time to meet with your team.')).toBeTruthy();
    expect(
      screen.getByText(
        'A top-down view of the world, with the time zones spread out like slices of a pie.',
      ),
    ).toBeTruthy();

    const steps = [...dialog.querySelectorAll('ol li')].map((li) => li.textContent);
    expect(steps).toHaveLength(4);
    expect(steps[0]).toBe("Add everyone's time zones. Tap the map, or use search.");
    expect(steps[1]).toBe('Slide the time bar at the bottom to try different times.');
    expect(steps[2]).toBe('Compare time zones for a closer look.');
    expect(steps[3]).toBe('Pick a time and add it to your calendar.');

    // The old fine-print line is gone with the final copy.
    expect(screen.queryByText(/Settings › About/)).toBeNull();
  });

  it('marks storage and calls onClose when Get started is clicked', () => {
    const storage = memoryStorage();
    const onClose = vi.fn();
    render(<Intro open onClose={onClose} storage={storage} />);

    fireEvent.click(screen.getByRole('button', { name: 'Get started' }));
    expect(storage.getItem(INTRO_SEEN_KEY)).toBe('1');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes on Escape without throwing', () => {
    const onClose = vi.fn();
    render(<Intro open onClose={onClose} storage={memoryStorage()} />);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
