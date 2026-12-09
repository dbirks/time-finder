// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { WorksWindow } from '../../model/windows';
import { BestTimes, type BestTimeItem } from './BestTimes';

afterEach(() => {
  cleanup();
});

/** The worked example's two windows (Mon 7 Dec 2026, EST/PST/IST, 15 min). */
const windows: WorksWindow[] = [
  {
    kind: 'best',
    startMinute: 600,
    lastStartMinute: 615,
    endMinute: 630,
    preferredMinutes: 15,
    title: '10:00–10:30 AM EST',
    rating: 'Best · any 15 min inside',
    others: 'IST 8:30–9:00 PM · PST 7:00–7:30 AM',
  },
  {
    kind: 'ok',
    startMinute: 1230,
    lastStartMinute: 1245,
    endMinute: 1260,
    preferredMinutes: 0,
    title: '8:30–9:00 PM EST',
    rating: 'OK · everyone awake, nobody at work · any 15 min inside',
    others: 'IST 7:00–7:30 AM · PST 5:30–6:00 PM',
  },
];

const legacyItems: BestTimeItem[] = [
  {
    startMinute: 600,
    title: '10:00 AM EST',
    detail: 'Everyone awake · 1 of 3 at work',
    kind: 'best',
  },
  {
    startMinute: 1230,
    title: '8:30 PM EST',
    detail: 'Everyone awake · nobody at work',
    kind: 'ok',
  },
];

function setup(props: Partial<Parameters<typeof BestTimes>[0]> = {}) {
  const onSelect = vi.fn();
  const utils = render(
    createElement(BestTimes, {
      items: legacyItems,
      hasEligible: true,
      selectedStartMinute: 600,
      onSelect,
      ...props,
    }),
  );
  return { ...utils, onSelect };
}

describe('BestTimes — round-10 windows', () => {
  it('renders one row per window under "When it works"', () => {
    const { container, getByRole } = setup({ windows });
    expect(getByRole('region', { name: 'When it works' })).toBeTruthy();
    const buttons = container.querySelectorAll('.tf-best-btn');
    expect(buttons.length).toBe(2);
    expect(buttons[0]?.textContent).toContain('10:00–10:30 AM EST');
    expect(buttons[0]?.textContent).toContain('Best · any 15 min inside');
    expect(buttons[0]?.textContent).toContain('IST 8:30–9:00 PM · PST 7:00–7:30 AM');
    expect(buttons[1]?.textContent).toContain('8:30–9:00 PM EST');
    expect(buttons[1]?.textContent).toContain('OK · everyone awake, nobody at work');
  });

  it('selects the window containing the current start (solid row)', () => {
    const { container } = setup({ windows, selectedStartMinute: 610 });
    const buttons = [...container.querySelectorAll('.tf-best-btn')];
    expect(buttons[0]?.getAttribute('aria-pressed')).toBe('true');
    expect(buttons[1]?.getAttribute('aria-pressed')).toBe('false');
  });

  it('tapping a window outside the current start moves the handle to its first start', () => {
    const { container, onSelect } = setup({ windows, selectedStartMinute: 0 });
    const buttons = [...container.querySelectorAll('.tf-best-btn')];
    fireEvent.click(buttons[0]!);
    expect(onSelect).toHaveBeenCalledWith(600);
    fireEvent.click(buttons[1]!);
    expect(onSelect).toHaveBeenCalledWith(1230);
  });

  it('tapping the selected window keeps the current start', () => {
    const { container, onSelect } = setup({ windows, selectedStartMinute: 610 });
    const buttons = [...container.querySelectorAll('.tf-best-btn')];
    fireEvent.click(buttons[0]!);
    expect(onSelect).toHaveBeenCalledWith(610);
  });

  it('falls back to the legacy list when windows are empty', () => {
    const { getByRole, container } = setup({ windows: [] });
    expect(getByRole('region', { name: 'Best times' })).toBeTruthy();
    expect(container.querySelectorAll('.tf-best-btn').length).toBe(2);
    expect(container.textContent).toContain('10:00 AM EST');
  });

  it('keeps the legacy list and "Least bad times" without the windows prop', () => {
    const { getByRole } = setup({ windows: undefined, hasEligible: false });
    expect(getByRole('region', { name: 'Least bad times' })).toBeTruthy();
    expect(getByRole('region', { name: 'Least bad times' }).textContent).toContain(
      'No time keeps everyone between 7 AM and 9 PM',
    );
  });
});
