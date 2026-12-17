// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { hasSeenIntro, INTRO_SEEN_KEY, Intro, markIntroSeen } from './Intro';

const INTRO_CSS = readFileSync(
  resolve(process.cwd(), 'apps/web/src/components/intro/intro.css'),
  'utf8',
);
const WORDMARK_CSS = readFileSync(
  resolve(process.cwd(), 'apps/web/src/components/header/Wordmark.css'),
  'utf8',
);

/** The rule block for `selector` in `css` (one rule per line-group). */
function ruleFor(css: string, selector: string): string {
  const at = css.indexOf(`${selector} {`);
  expect(at, selector).toBeGreaterThanOrEqual(0);
  return css.slice(at, css.indexOf('}', at));
}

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
    // The dialog is labelled by the wordmark element whose accessible name is
    // "timezone pie" (ADR-0024 item 4); the h1 is the promise headline.
    const dialog = screen.getByRole('dialog', { name: 'timezone pie' });
    expect(dialog).toBeTruthy();
    const heading = screen.getByRole('heading', {
      level: 1,
      name: 'Find a good time to meet with your team.',
    });
    expect(heading.textContent).toBe('Find a good time to meet with your team.');
    // Exactly one h1, and it comes before the wordmark name.
    expect(dialog.querySelectorAll('h1')).toHaveLength(1);
    const name = dialog.querySelector('.tf-intro-name');
    expect(name?.textContent).toBe('timezone pie');
    expect(name?.querySelector('.tf-wordmark-pie')?.textContent).toBe('pie');
    expect(name?.getAttribute('id')).toBe(dialog.getAttribute('aria-labelledby'));
    expect(
      heading.compareDocumentPosition(name as Node) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(dialog.textContent).not.toContain('Time Finder');
    const logo = dialog.querySelector('.tf-intro-logo svg');
    expect(logo?.getAttribute('width')).toBe('92');
    expect(logo?.getAttribute('height')).toBe('92');
    expect(logo?.getAttribute('viewBox')).toBe('44 44 424 424');
    expect(logo?.getAttribute('class')).toBe('logo');
    expect(screen.getByRole('heading', { level: 1 }).className).toContain('tf-intro-lead');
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

  it('sets the intro logo 92 px, the headline h1 30 px Nunito 900 and the name 22 px', () => {
    const logoSvg = ruleFor(INTRO_CSS, '.tf-intro-logo svg');
    expect(logoSvg).toContain('width: 92px;');
    expect(logoSvg).toContain('height: 92px;');
    const h1 = ruleFor(INTRO_CSS, '.tf-intro-card h1');
    expect(h1).toContain('font-size: 30px;');
    expect(h1).toContain('font-weight: 900;');
    expect(h1).toContain('letter-spacing: -0.02em;');
    expect(h1).toContain('text-wrap: balance;');
    const name = ruleFor(INTRO_CSS, '.tf-intro-name');
    expect(name).toContain('font-size: 22px;');
    expect(name).toContain('margin: 6px 0 0;');
    expect(ruleFor(WORDMARK_CSS, '.tf-wordmark')).toContain('letter-spacing: -0.02em;');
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
