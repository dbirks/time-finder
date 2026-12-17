// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { LeastBadGroup, WorksWindow } from '../../model/windows';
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
  it('renders one row per window under "Good times to meet"', () => {
    const { container, getByRole } = setup({ windows });
    expect(getByRole('region', { name: 'Good times to meet' })).toBeTruthy();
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

  it('taps a window onto its first start on the block grid', () => {
    // A window that starts off-grid: 10:15–10:30 (15-minute starts).
    const offGrid: WorksWindow[] = [
      {
        ...windows[0]!,
        startMinute: 615,
        lastStartMinute: 630,
        title: '10:15–10:30 AM EST',
      },
    ];
    const half = setup({ windows: offGrid, selectedStartMinute: 0, snapMinutes: 30 });
    half.container.querySelectorAll('.tf-best-btn').forEach((b) => fireEvent.click(b));
    expect(half.onSelect).toHaveBeenCalledWith(630); // first half-hour start
    const whole = setup({ windows: offGrid, selectedStartMinute: 0 });
    whole.container.querySelectorAll('.tf-best-btn').forEach((b) => fireEvent.click(b));
    // Default 60-minute grid: no whole hour inside 10:15–10:30 -> keep it.
    expect(whole.onSelect).toHaveBeenCalledWith(615);
  });
});

describe('BestTimes — round-11 grouped least-bad rows', () => {
  const groups: LeastBadGroup[] = [
    {
      startMinute: 0,
      outsideMinutes: 60,
      title: 'Around 12:00 AM PST',
      detail: '1 hour outside 7 AM–9 PM, added up across everyone',
      others: 'GMT 8:00 AM · IST 1:30 PM · AEDT 7:00 PM',
    },
    {
      startMinute: 720,
      outsideMinutes: 120,
      title: 'Around 12:00 PM PST',
      detail: '2 hours outside 7 AM–9 PM, added up across everyone',
      others: 'GMT 8:00 PM · IST 9:30 PM · AEDT 5:00 AM',
    },
  ];

  it('renders "Least bad times" rows with the grouped times when there is no window', () => {
    const { getByRole, container } = setup({ windows: [], leastBad: groups });
    const region = getByRole('region', { name: 'Least bad times' });
    expect(region.textContent).toContain('Around 12:00 AM PST');
    expect(region.textContent).toContain('1 hour outside 7 AM–9 PM, added up across everyone');
    expect(region.textContent).toContain('GMT 8:00 AM · IST 1:30 PM · AEDT 7:00 PM');
    expect(region.textContent).toContain('Around 12:00 PM PST');
    const buttons = [...container.querySelectorAll('.tf-best-btn')];
    expect(buttons).toHaveLength(2);
    // The old "No time keeps everyone …" note is gone (ADR-0016).
    expect(region.textContent).not.toContain('No time keeps everyone');
  });

  it('selects the row whose start is the current start', () => {
    const { container } = setup({ windows: [], leastBad: groups, selectedStartMinute: 720 });
    const buttons = [...container.querySelectorAll('.tf-best-btn')];
    expect(buttons[0]?.getAttribute('aria-pressed')).toBe('false');
    expect(buttons[1]?.getAttribute('aria-pressed')).toBe('true');
  });

  it('tapping a row moves the handle to that group start', () => {
    const { container, onSelect } = setup({ windows: [], leastBad: groups });
    const buttons = [...container.querySelectorAll('.tf-best-btn')];
    fireEvent.click(buttons[0]!);
    expect(onSelect).toHaveBeenCalledWith(0);
    fireEvent.click(buttons[1]!);
    expect(onSelect).toHaveBeenCalledWith(720);
  });

  it('windows win over leastBad rows', () => {
    const { getByRole } = setup({ windows, leastBad: groups });
    expect(getByRole('region', { name: 'Good times to meet' })).toBeTruthy();
    expect(getByRole('region', { name: 'Good times to meet' }).textContent).not.toContain('Around');
  });
});

describe('BestTimes — final design variant (ADR-0022 item 5)', () => {
  it('defaults to the phone Compare page rows', () => {
    const { container } = setup({ windows });
    const section = container.querySelector('section');
    expect(section?.className).toBe('tf-best tf-best--phone');
    expect(section?.getAttribute('data-variant')).toBe('phone');
  });

  it('marks the desktop side panel rows for the card2 styling', () => {
    const { container } = setup({ windows, variant: 'desk' });
    const section = container.querySelector('section');
    expect(section?.className).toBe('tf-best tf-best--desk');
    expect(section?.getAttribute('data-variant')).toBe('desk');
    // Same rows, same accessible name: only the surface differs.
    expect(section?.querySelectorAll('.tf-best-btn')).toHaveLength(2);
    expect(section?.textContent).toContain('10:00–10:30 AM EST');
  });

  it('keeps the "Least bad times" title in the desktop variant', () => {
    const { container } = setup({ windows: [], leastBad: [], hasEligible: false, variant: 'desk' });
    const region = container.querySelector('section');
    expect(region?.getAttribute('aria-label')).toBe('Least bad times');
    expect(region?.querySelector('h2')?.textContent).toBe('Least bad times');
  });
});

// jsdom rewrites import.meta.url, so resolve against the vitest root (the repo).
const APP_CSS = readFileSync(resolve(process.cwd(), 'apps/web/src/styles/app.css'), 'utf8');
const DESK_CSS = readFileSync(resolve(process.cwd(), 'apps/web/src/layouts/deskpanel.css'), 'utf8');

/** The rule block for `selector` in `css` (one rule per line-group). */
function ruleFor(css: string, selector: string): string {
  const at = css.indexOf(`${selector} {`);
  expect(at, selector).toBeGreaterThanOrEqual(0);
  return css.slice(at, css.indexOf('}', at));
}

describe('BestTimes — the desktop rows keep the prototype metrics', () => {
  // design/handoff/README.md "Good times to meet" and prototype/src.html `.best …`:
  // the panel row is padding 12 px 14 px with an 18 px title and 13 px lines,
  // so its three lines stand 24 / 18 / 18 px and the row is 84 px tall.
  // The prototype's `.best button` box matches to the pixel at 1440 × 900.
  it('gives the panel rows the prototype padding and type sizes', () => {
    const btn = ruleFor(DESK_CSS, '.dside .tf-best .tf-best-btn');
    expect(btn).toContain('padding: 12px 14px');
    expect(ruleFor(DESK_CSS, '.dside .tf-best .tf-best-title')).toContain('font-size: 18px');
    expect(ruleFor(DESK_CSS, '.dside .tf-best .tf-best-sub')).toContain('font-size: 13px');
  });

  it('leaves the phone rows on the tighter shared metrics', () => {
    const btn = ruleFor(APP_CSS, '.tf-best-btn');
    expect(btn).toContain('padding: 10px 14px');
    expect(btn).toContain('min-height: 60px');
    expect(btn).toContain('gap: var(--tf-space-3)');
    expect(ruleFor(APP_CSS, '.tf-best-title')).toContain('font-size: 17px');
    expect(ruleFor(APP_CSS, '.tf-best-sub')).toContain('font-size: 12px');
  });
});
