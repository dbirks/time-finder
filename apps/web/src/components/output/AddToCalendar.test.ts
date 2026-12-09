// @vitest-environment jsdom
/**
 * Add to calendar menu button (handoff round 10, ADR-0015).
 * Rendered with `createElement` (root vitest runs `.test.ts`, not `.tsx`).
 */

import { cleanup, fireEvent, render } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AddToCalendar, type AddToCalendarProps } from './AddToCalendar';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const PROPS: AddToCalendarProps = {
  title: 'Meeting (EST / IST / PST)',
  startMs: Date.UTC(2026, 11, 7, 15, 0, 0),
  endMs: Date.UTC(2026, 11, 7, 15, 30, 0),
  summaryText:
    'Meeting: Meeting\nWhen: 2026-12-07 15:00–15:30 UTC (30 min)\n- Eastern (America/New_York): Mon 2026-12-07 10:00–10:30 (UTC-05:00)',
  icsText: 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR\r\n',
  fileName: 'time-finder-2026-12-07.ics',
  onToast: vi.fn(),
};

function setup(overrides: Partial<AddToCalendarProps> = {}) {
  const onToast = vi.fn();
  const utils = render(createElement(AddToCalendar, { ...PROPS, onToast, ...overrides }));
  const trigger = utils.getByTestId('add-to-calendar-btn');
  return { ...utils, trigger, onToast };
}

describe('AddToCalendar', () => {
  it('renders a single Add to calendar menu button that opens the 5-item menu', () => {
    const { getByTestId, queryByTestId, trigger } = setup();
    expect(trigger.textContent).toContain('Add to calendar');
    expect(trigger.getAttribute('aria-haspopup')).toBe('menu');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(queryByTestId('add-to-calendar-menu')).toBeNull();

    fireEvent.click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    const menu = getByTestId('add-to-calendar-menu');
    expect(menu.getAttribute('role')).toBe('menu');
    expect(menu.querySelectorAll('[role="menuitem"]')).toHaveLength(5);
  });

  it('renders Google, Outlook work/school and Outlook.com as new-tab links with rel=noopener noreferrer', () => {
    const { getByTestId, trigger } = setup();
    fireEvent.click(trigger);

    const google = getByTestId('calendar-opt-google') as HTMLAnchorElement;
    const o365 = getByTestId('calendar-opt-outlook-work') as HTMLAnchorElement;
    const outlook = getByTestId('calendar-opt-outlook-personal') as HTMLAnchorElement;

    for (const anchor of [google, o365, outlook]) {
      expect(anchor.tagName).toBe('A');
      expect(anchor.getAttribute('target')).toBe('_blank');
      expect(anchor.getAttribute('rel')).toBe('noopener noreferrer');
    }

    expect(google.href).toContain('https://calendar.google.com/calendar/render');
    expect(google.href).toContain('dates=20261207T150000Z/20261207T153000Z');
    expect(o365.href).toContain('https://outlook.office.com/calendar/0/deeplink/compose');
    expect(outlook.href).toContain('https://outlook.live.com/calendar/0/deeplink/compose');
  });

  it('supports keyboard navigation: ArrowDown/ArrowUp/Home/End and Escape returns focus', () => {
    const { getAllByRole, getByTestId, queryByTestId, trigger } = setup();
    trigger.focus();

    // ArrowDown opens and focuses the first item.
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    const menu = getByTestId('add-to-calendar-menu');
    const items = getAllByRole('menuitem');
    expect(document.activeElement).toBe(items[0]);

    // ArrowDown moves through all items and wraps around.
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(items[1]);
    fireEvent.keyDown(menu, { key: 'End' });
    expect(document.activeElement).toBe(items[4]);
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(items[0]);

    // ArrowUp wraps back to last; Home jumps to first.
    fireEvent.keyDown(menu, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(items[4]);
    fireEvent.keyDown(menu, { key: 'Home' });
    expect(document.activeElement).toBe(items[0]);

    // Escape closes and returns focus to the trigger button.
    fireEvent.keyDown(menu, { key: 'Escape' });
    expect(queryByTestId('add-to-calendar-menu')).toBeNull();
    expect(document.activeElement).toBe(trigger);

    // ArrowUp on closed button opens and focuses the last item.
    fireEvent.keyDown(trigger, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(getAllByRole('menuitem')[4]);
  });

  it('closes on outside pointerdown without stealing focus', () => {
    const { getByTestId, queryByTestId, trigger } = setup();
    fireEvent.click(trigger);
    expect(getByTestId('add-to-calendar-menu')).toBeTruthy();
    fireEvent.pointerDown(document.body);
    expect(queryByTestId('add-to-calendar-menu')).toBeNull();
  });

  it('downloads the .ics file and fires onToast', () => {
    const createObjectURL = vi.fn(() => 'blob:mock-ics');
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectURL });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revokeObjectURL });
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    const { getByTestId, queryByTestId, trigger, onToast } = setup();
    fireEvent.click(trigger);
    fireEvent.click(getByTestId('calendar-opt-ics'));

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-ics');
    expect(onToast).toHaveBeenCalledWith('Calendar invite downloaded');
    expect(queryByTestId('add-to-calendar-menu')).toBeNull();
  });

  it('copies the summary text to the clipboard and fires onToast', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    const { getByTestId, queryByTestId, trigger, onToast } = setup();
    fireEvent.click(trigger);
    fireEvent.click(getByTestId('calendar-opt-copy'));

    await vi.waitFor(() => {
      expect(onToast).toHaveBeenCalledWith('Summary copied');
    });
    expect(writeText).toHaveBeenCalledWith(PROPS.summaryText);
    expect(queryByTestId('add-to-calendar-menu')).toBeNull();
  });
});
