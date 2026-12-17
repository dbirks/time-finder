// @vitest-environment jsdom
/**
 * Add to calendar: the primary button, its five-row menu, the arrow that
 * points at the button, the round-22 frost/portal overlay and the offline rows
 * (final design, ADR-0022 item 6; handoff README "Add to calendar" and
 * "Offline"). Rendered with `createElement` (root vitest runs `.test.ts`, not
 * `.tsx`).
 */

import { cleanup, fireEvent, render } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AddToCalendar, type AddToCalendarProps } from './AddToCalendar';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** The worked example: Mon 7 Dec 2026, 30 min at 10:00 am EST. ADR-0024
 *  item 3: date line without the length, no footer. */
const PROPS: AddToCalendarProps = {
  title: 'Meeting',
  startMs: Date.UTC(2026, 11, 7, 15, 0, 0),
  endMs: Date.UTC(2026, 11, 7, 15, 30, 0),
  summaryText: [
    'Monday, December 7',
    '',
    '10:00 am  EST · Eastern',
    '7:00 am  PST · Pacific',
    '8:30 pm  IST · India',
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
    // The tail is a sibling of the menu inside the portal overlay (the fixed
    // wrapper at the button's rect), so it stays centred on the button while
    // the menu itself may be left- or right-aligned.
    expect(tail.parentElement).toBe(getByTestId('add-to-calendar-overlay'));
    expect(tail.parentElement).toBe(getByTestId('add-to-calendar-btn-copy').parentElement);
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

describe('AddToCalendar round 22: frost, portal copy, alignment, offline', () => {
  /** jsdom has no layout: feed the component a measured button rect. */
  function mockRect(trigger: HTMLElement, rect: Partial<DOMRect>): void {
    trigger.getBoundingClientRect = () =>
      ({
        x: 0,
        y: 0,
        left: 0,
        top: 0,
        right: 0,
        bottom: 0,
        width: 0,
        height: 0,
        toJSON: () => ({}),
        ...rect,
      }) as DOMRect;
  }

  it('portals the frost and the button copy onto document.body, exactly once each', () => {
    const { getByTestId, queryByTestId, trigger } = setup();
    expect(queryByTestId('calendar-frost')).toBeNull();
    expect(queryByTestId('add-to-calendar-overlay')).toBeNull();
    expect(document.querySelectorAll('[data-testid="add-to-calendar-btn"]')).toHaveLength(1);

    fireEvent.click(trigger);
    const frost = getByTestId('calendar-frost');
    const overlay = getByTestId('add-to-calendar-overlay');
    const copy = getByTestId('add-to-calendar-btn-copy');
    expect(frost.parentElement).toBe(document.body);
    expect(overlay.parentElement).toBe(document.body);
    expect(copy.parentElement).toBe(overlay);
    // Exactly one element matches the real button's testid, and the copy has
    // its own: the button is never readable twice.
    expect(document.querySelectorAll('[data-testid="add-to-calendar-btn"]')).toHaveLength(1);
    expect(document.querySelectorAll('[data-testid="add-to-calendar-btn-copy"]')).toHaveLength(1);
    // The semantics stay on the real button (it can hold focus, so it must not
    // be aria-hidden); the copy is a visual duplicate only.
    expect(copy.getAttribute('aria-hidden')).toBe('true');
    expect((copy as HTMLButtonElement).tabIndex).toBe(-1);
    expect(trigger.hasAttribute('aria-hidden')).toBe(false);
    expect(trigger.getAttribute('aria-haspopup')).toBe('menu');
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    // Menu and tail live in the overlay, above the frost.
    expect(overlay.contains(getByTestId('add-to-calendar-menu'))).toBe(true);
    expect(overlay.contains(getByTestId('add-to-calendar-tail'))).toBe(true);

    fireEvent.click(trigger);
    expect(queryByTestId('calendar-frost')).toBeNull();
    expect(queryByTestId('add-to-calendar-overlay')).toBeNull();
  });

  it('positions the overlay at the button\u2019s measured rect', () => {
    const { getByTestId, trigger } = setup();
    mockRect(trigger, { left: 24, top: 760, width: 342, height: 56 });
    fireEvent.click(trigger);
    const overlay = getByTestId('add-to-calendar-overlay');
    expect(overlay.style.left).toBe('24px');
    expect(overlay.style.top).toBe('760px');
    expect(overlay.style.width).toBe('342px');
    expect(overlay.style.height).toBe('56px');
  });

  // Round 22: the copy lives in a portal on body, so the context rules that
  // draw the real button (dock, desktop panel, Compare footer) never reach
  // it. The component measures the real button's computed style when the menu
  // opens and sets it inline on the copy.
  it('copies the real button\u2019s computed style onto the portal copy', () => {
    const { getByTestId, trigger } = setup();
    // The phone dock's computed values for the real button (onescreen.css
    // ".tf-dock2-btns .tf-cal-btn" and its icon rule).
    const buttonComputed = {
      fontSize: '14.5px',
      gap: '5px',
      padding: '0px 8px',
      borderRadius: '999px',
      letterSpacing: '-0.145px',
      lineHeight: 'normal',
      boxShadow: 'rgba(0, 0, 0, 0.22) 0px 6px 18px 0px',
    };
    const iconComputed = { width: '18px', height: '18px' };
    const spy = vi
      .spyOn(window, 'getComputedStyle')
      .mockImplementation(
        ((el: Element) =>
          (el.tagName.toLowerCase() === 'svg'
            ? iconComputed
            : buttonComputed) as CSSStyleDeclaration) as unknown as typeof window.getComputedStyle,
      );
    mockRect(trigger, { left: 199, top: 760, width: 173, height: 52 });
    fireEvent.click(trigger);

    const copy = getByTestId('add-to-calendar-btn-copy') as HTMLButtonElement;
    expect(copy.style.fontSize).toBe('14.5px');
    expect(copy.style.gap).toBe('5px');
    expect(copy.style.padding).toBe('0px 8px');
    expect(copy.style.borderRadius).toBe('999px');
    expect(copy.style.letterSpacing).toBe('-0.145px');
    expect(copy.style.lineHeight).toBe('normal');
    expect(copy.style.boxShadow).toBe('rgba(0, 0, 0, 0.22) 0px 6px 18px 0px');
    // The icon svg's size travels as custom properties (the svg is injected
    // markup), read by AddToCalendar.css on the copy.
    expect(copy.style.getPropertyValue('--tf-cal-icon-w')).toBe('18px');
    expect(copy.style.getPropertyValue('--tf-cal-icon-h')).toBe('18px');
    // The measurements come from the real button and its icon, not the copy.
    const measured = spy.mock.calls.map(([el]) => el);
    expect(measured).toContain(trigger);
    expect(measured).toContain(trigger.querySelector('svg'));
    expect(measured).not.toContain(copy);
  });

  it('sets no inline style on the copy when the button computes to nothing', () => {
    // Empty measurements (the defensive case) leave the copy to the class
    // rules instead of writing empty inline styles.
    const { getByTestId, trigger } = setup();
    vi.spyOn(window, 'getComputedStyle').mockReturnValue({} as CSSStyleDeclaration);
    mockRect(trigger, { left: 24, top: 760, width: 342, height: 56 });
    fireEvent.click(trigger);
    const copy = getByTestId('add-to-calendar-btn-copy') as HTMLButtonElement;
    expect(copy.getAttribute('style')).toBeFalsy();
  });

  it('aligns the menu with the button edge by which half of the window it is on', () => {
    // jsdom reports innerWidth 1024. A 300 px button in the right half lines
    // its menu up with the right edge; in the left half, the left edge.
    const right = setup();
    mockRect(right.trigger, { left: 700, top: 400, width: 300, height: 56 });
    fireEvent.click(right.trigger);
    expect(right.getByTestId('add-to-calendar-overlay').className).toContain('right');
    cleanup();

    const left = setup();
    mockRect(left.trigger, { left: 24, top: 400, width: 300, height: 56 });
    fireEvent.click(left.trigger);
    expect(left.getByTestId('add-to-calendar-overlay').className).toContain('left');
    cleanup();

    // A button at least 60% of the window wide is centred, whichever half it is
    // in (a 390 px phone dock button is 342 px of 390).
    const wide = setup();
    mockRect(wide.trigger, { left: 24, top: 400, width: 700, height: 56 });
    fireEvent.click(wide.trigger);
    expect(wide.getByTestId('add-to-calendar-overlay').className).not.toMatch(/ (left|right)$/);
    cleanup();
  });

  it('a tap on the frost closes the menu and is swallowed', () => {
    const { getByTestId, queryByTestId, trigger } = setup();
    fireEvent.click(trigger);
    const frost = getByTestId('calendar-frost');
    // The capture-phase pointerdown prevents and stops the gesture, so nothing
    // under the frost sees it, and the menu only closes.
    expect(fireEvent.pointerDown(frost)).toBe(false);
    expect(queryByTestId('add-to-calendar-menu')).toBeNull();
    expect(queryByTestId('calendar-frost')).toBeNull();
    expect(document.activeElement).not.toBe(trigger);
  });

  it('a tap on the button copy closes the menu', () => {
    const { getByTestId, queryByTestId, trigger } = setup();
    fireEvent.click(trigger);
    const copy = getByTestId('add-to-calendar-btn-copy');
    // A pointerdown inside the overlay is not swallowed.
    expect(fireEvent.pointerDown(copy)).toBe(true);
    expect(queryByTestId('add-to-calendar-menu')).toBeTruthy();
    fireEvent.click(copy);
    expect(queryByTestId('add-to-calendar-menu')).toBeNull();
    expect(queryByTestId('calendar-frost')).toBeNull();
  });

  it('closes on window resize', () => {
    const { getByTestId, queryByTestId, trigger } = setup();
    fireEvent.click(trigger);
    expect(getByTestId('add-to-calendar-menu')).toBeTruthy();
    fireEvent(window, new Event('resize'));
    expect(queryByTestId('add-to-calendar-menu')).toBeNull();
    expect(queryByTestId('calendar-frost')).toBeNull();
  });

  describe('offline', () => {
    function setOnline(value: boolean): void {
      Object.defineProperty(navigator, 'onLine', { configurable: true, value });
    }

    afterEach(() => {
      setOnline(true);
    });

    it('disables the three web rows: aria-disabled, 45% row, "Needs to be online"', () => {
      setOnline(false);
      const { getByTestId, trigger } = setup();
      fireEvent.click(trigger);
      for (const id of [
        'calendar-opt-google',
        'calendar-opt-outlook-work',
        'calendar-opt-outlook-personal',
      ]) {
        const row = getByTestId(id);
        expect(row.getAttribute('aria-disabled')).toBe('true');
        expect(row.className).toContain('tf-calmenu-item-disabled');
        expect(row.textContent).toContain('Needs to be online');
        expect(row.textContent).not.toContain('browser');
      }
      // The offline-only rows keep their subtitles.
      expect(getByTestId('calendar-opt-ics').textContent).toContain('Downloads an .ics file');
      expect(getByTestId('calendar-opt-copy').textContent).toContain('Times for every zone');
      expect(getByTestId('calendar-opt-ics').hasAttribute('aria-disabled')).toBe(false);
    });

    it('offline web rows do not navigate or close on tap, Enter or Space, but arrow keys reach them', () => {
      setOnline(false);
      const { getByTestId, onToast, trigger } = setup();
      fireEvent.click(trigger);
      const google = getByTestId('calendar-opt-google');

      // Tap: the menu stays open, nothing happens.
      fireEvent.click(google);
      expect(getByTestId('add-to-calendar-menu')).toBeTruthy();
      expect(onToast).not.toHaveBeenCalled();
      // Space on the row: prevented, swallowed by the same click path.
      fireEvent.keyDown(google, { key: ' ' });
      expect(getByTestId('add-to-calendar-menu')).toBeTruthy();
      // The arrow keys still move through all five rows.
      fireEvent.keyDown(trigger, { key: 'ArrowDown' });
      expect(document.activeElement).toBe(google);
      const menu = getByTestId('add-to-calendar-menu');
      fireEvent.keyDown(menu, { key: 'End' });
      expect(document.activeElement).toBe(getByTestId('calendar-opt-copy'));
      expect(getByTestId('add-to-calendar-menu')).toBeTruthy();
    });

    it('.ics and Copy keep working offline', () => {
      setOnline(false);
      const createObjectURL = vi.fn(() => 'blob:mock-ics');
      const revokeObjectURL = vi.fn();
      Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectURL });
      Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revokeObjectURL });
      const clickSpy = vi
        .spyOn(HTMLAnchorElement.prototype, 'click')
        .mockImplementation(() => undefined);
      const writeText = vi.fn(() => Promise.resolve());
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText },
      });

      const { getByTestId, queryByTestId, trigger, onToast } = setup();
      fireEvent.click(trigger);
      fireEvent.click(getByTestId('calendar-opt-ics'));
      expect(createObjectURL).toHaveBeenCalledTimes(1);
      expect(clickSpy).toHaveBeenCalledTimes(1);
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-ics');
      expect(onToast).toHaveBeenCalledWith('Calendar invite downloaded');

      fireEvent.click(trigger);
      fireEvent.click(getByTestId('calendar-opt-copy'));
      expect(writeText).toHaveBeenCalledWith(PROPS.summaryText);
      expect(queryByTestId('add-to-calendar-menu')).toBeNull();
    });

    it('the rows come back on the online event', () => {
      setOnline(false);
      const { getByTestId, trigger } = setup();
      fireEvent.click(trigger);
      const google = getByTestId('calendar-opt-google');
      expect(google.getAttribute('aria-disabled')).toBe('true');
      expect(google.textContent).toContain('Needs to be online');

      setOnline(true);
      fireEvent(window, new Event('online'));
      expect(google.getAttribute('aria-disabled')).toBeNull();
      expect(google.className).not.toContain('tf-calmenu-item-disabled');
      expect(google.textContent).toContain('Opens a new event in your browser');
    });
  });
});
