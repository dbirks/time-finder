// @vitest-environment jsdom
/**
 * Add to calendar: the primary button, its five-row menu and the arrow that
 * points at the button (final design, ADR-0022 item 6).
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

/** The README worked example: Mon 7 Dec 2026, 30 min at 10:00 AM EST. */
const PROPS: AddToCalendarProps = {
  title: 'Meeting',
  startMs: Date.UTC(2026, 11, 7, 15, 0, 0),
  endMs: Date.UTC(2026, 11, 7, 15, 30, 0),
  summaryText: [
    'Monday, December 7, 30 minutes',
    '',
    '10:00 AM  EST · Eastern',
    '7:00 AM  PST · Pacific',
    '8:30 PM  IST · India',
    '',
    'Planned with Time Finder',
  ].join('\n'),
  icsText: 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR\r\n',
  fileName: 'meeting.ics',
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

  it('shows an arrow pointing at the button only while the menu is open', () => {
    const { getByTestId, queryByTestId, trigger } = setup();
    expect(queryByTestId('add-to-calendar-tail')).toBeNull();
    expect(getByTestId('add-to-calendar').getAttribute('data-open')).toBe('false');

    fireEvent.click(trigger);
    const tail = getByTestId('add-to-calendar-tail');
    expect(tail.getAttribute('aria-hidden')).toBe('true');
    // The tail is a sibling of the menu inside the raised wrapper, so it stays
    // centred on the button while the menu itself is right-aligned (phone).
    expect(tail.parentElement).toBe(getByTestId('add-to-calendar'));
    expect(getByTestId('add-to-calendar').getAttribute('data-open')).toBe('true');
    expect(getByTestId('add-to-calendar-menu')).toBeTruthy();

    fireEvent.click(trigger);
    expect(queryByTestId('add-to-calendar-tail')).toBeNull();
  });

  it('labels the five rows exactly as the README table', () => {
    const { getByTestId, trigger } = setup();
    fireEvent.click(trigger);
    const rows = [
      ['calendar-opt-google', 'Google Calendar', 'Opens a new event in your browser'],
      [
        'calendar-opt-outlook-work',
        'Outlook · work or school',
        'Microsoft 365, opens in the browser',
      ],
      ['calendar-opt-outlook-personal', 'Outlook.com', 'Personal Microsoft account'],
      ['calendar-opt-ics', 'Apple Calendar & others', 'Downloads an .ics file'],
      ['calendar-opt-copy', 'Copy as text', 'Times for every zone'],
    ] as const;
    for (const [testId, title, subtitle] of rows) {
      const row = getByTestId(testId);
      expect(row.getAttribute('role')).toBe('menuitem');
      expect(row.textContent).toContain(title);
      expect(row.textContent).toContain(subtitle);
    }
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

  // Item 32 / README "Popovers in general": the tap that closes an open popover
  // "must not also add a zone, move the time or press a button", and the
  // prototype's recipe is a capture-phase pointerdown that prevents, stops and
  // swallows the next click.
  it('stops and prevents the outside pointerdown, and swallows the click after it', () => {
    const { getByTestId, queryByTestId, trigger } = setup();
    const control = document.createElement('button');
    control.type = 'button';
    const seen: string[] = [];
    control.addEventListener('pointerdown', () => seen.push('pointerdown'));
    control.addEventListener('click', () => seen.push('click'));
    document.body.appendChild(control);
    try {
      fireEvent.click(trigger);
      expect(getByTestId('add-to-calendar-menu')).toBeTruthy();

      const cancelled = fireEvent.pointerDown(control);
      expect(cancelled, 'pointerdown was not preventDefault()d').toBe(false);
      expect(seen, 'the pointerdown reached the control underneath').toEqual([]);
      expect(queryByTestId('add-to-calendar-menu')).toBeNull();

      // The click that the same tap generates must not reach the control either.
      expect(fireEvent.click(control), 'the click was not swallowed').toBe(false);
      expect(seen, 'the click after the outside tap reached the control').toEqual([]);
    } finally {
      control.remove();
    }
  });

  it('lets taps on the menu and on its own button through', () => {
    const { getByTestId, trigger } = setup();
    fireEvent.click(trigger);
    const menu = getByTestId('add-to-calendar-menu');
    // A pointerdown inside the menu leaves it open and is not prevented.
    expect(fireEvent.pointerDown(menu)).toBe(true);
    expect(getByTestId('add-to-calendar-menu')).toBeTruthy();
    // A tap on the button itself still toggles the menu closed.
    fireEvent.pointerDown(trigger);
    fireEvent.click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    // …and the next tap on the button opens it again (the swallowed click is
    // limited to the one that closed the menu).
    fireEvent.click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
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
