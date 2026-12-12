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

  it('renders nothing when closed and shows copy + 92 px logo when open', () => {
    const { container, rerender } = render(<Intro open={false} onClose={vi.fn()} />);
    expect(container.firstChild).toBeNull();

    rerender(<Intro open onClose={vi.fn()} />);
    const dialog = screen.getByRole('dialog', { name: 'Time Finder' });
    expect(dialog).toBeTruthy();
    expect(dialog.querySelector('svg')?.getAttribute('width')).toBe('92');
    expect(screen.getByText(/top-down view of the world/i)).toBeTruthy();
    expect(screen.getByText(/Settings › About/)).toBeTruthy();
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
