// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SettingsPopover, type SettingsPopoverProps } from './SettingsPopover';

function renderPopover(overrides: Partial<SettingsPopoverProps> = {}) {
  const props: SettingsPopoverProps = {
    open: true,
    onClose: vi.fn(),
    anchorRef: { current: null },
    theme: 'system',
    onChangeTheme: vi.fn(),
    tzdbVersion: '2026b',
    ...overrides,
  };
  const utils = render(<SettingsPopover {...props} />);
  return { ...utils, props };
}

/** A bubble-phase document listener, to observe what the capture handler
 *  lets through. */
function listenBubbles(type: string): { calls: number; detach: () => void } {
  const state = { calls: 0, detach: () => {} };
  const handler = (): void => {
    state.calls += 1;
  };
  document.addEventListener(type, handler);
  state.detach = () => document.removeEventListener(type, handler);
  return state;
}

function outsideTarget(): HTMLElement {
  const el = document.createElement('div');
  el.setAttribute('data-testid', 'outside');
  document.body.appendChild(el);
  return el;
}

function dispatch(el: Element, type: string): Event {
  const event = new Event(type, { bubbles: true, cancelable: true });
  el.dispatchEvent(event);
  return event;
}

afterEach(() => {
  cleanup();
  document.querySelectorAll('[data-testid="outside"]').forEach((el) => el.remove());
});

describe('SettingsPopover (ADR-0022 item 31)', () => {
  it('shows only the Theme segmented control and About Time Finder', () => {
    renderPopover();
    const dialog = screen.getByRole('dialog', { name: 'Settings' });
    const radios = dialog.querySelectorAll('[role="radio"], input[type="radio"]');
    const labels = [...radios].map((el) => (el.closest('label') ?? el).textContent?.trim());
    expect(labels.sort()).toEqual(['Dark', 'Light', 'System']);
    expect(screen.getByTestId('settings-about').textContent).toBe('About Time Finder');

    // The removed controls are gone.
    for (const gone of [
      'Night shading',
      'Hours around the map',
      'Map centre',
      'South Pole',
      'Best and OK',
      'Brackets',
      'Band',
      'Dots',
    ]) {
      expect(dialog.textContent, gone).not.toContain(gone);
    }
    // The tzdb note is not part of the panel either.
    expect(dialog.textContent).not.toContain('2026b');
  });

  it('marks the chosen theme pressed and reports the new one on tap', () => {
    const { props } = renderPopover({ theme: 'dark' });
    const checked = [
      ...screen
        .getAllByRole('radio')
        .filter((el) => (el as HTMLInputElement).checked)
        .map((el) => el.closest('label')?.textContent?.trim() ?? el.textContent?.trim()),
    ];
    expect(checked).toEqual(['Dark']);

    const light = screen
      .getAllByRole('radio')
      .find((el) => (el.closest('label')?.textContent ?? el.textContent)?.includes('Light'))!;
    fireEvent.click(light);
    expect(props.onChangeTheme).toHaveBeenCalledWith('light');
  });

  it('an outside pointerdown closes it, is cancelled, and never reaches the document', () => {
    const { props } = renderPopover();
    const outside = outsideTarget();
    const bubbled = listenBubbles('pointerdown');

    const event = dispatch(outside, 'pointerdown');
    expect(props.onClose).toHaveBeenCalledTimes(1);
    expect(event.defaultPrevented).toBe(true);
    expect(bubbled.calls).toBe(0);
    bubbled.detach();
  });

  it('the click following an outside tap is swallowed; later clicks are not', () => {
    const { props } = renderPopover();
    const outside = outsideTarget();
    dispatch(outside, 'pointerdown');

    const bubbled = listenBubbles('click');
    const click = dispatch(outside, 'click');
    expect(click.defaultPrevented).toBe(true);
    expect(bubbled.calls).toBe(0);
    expect(props.onClose).toHaveBeenCalledTimes(1);

    const click2 = dispatch(outside, 'click');
    expect(click2.defaultPrevented).toBe(false);
    expect(bubbled.calls).toBe(1);
    bubbled.detach();
  });

  it('the click after an outside tap is swallowed even once the popover has closed', () => {
    // The app flow: the outside pointerdown closes the popover, the open-effect
    // is torn down, and the click the released pointer produces must still not
    // press the button underneath (README "Popovers in general").
    const onClose = vi.fn();
    const { rerender, props } = renderPopover({ onClose });
    const outside = outsideTarget();
    dispatch(outside, 'pointerdown');
    expect(onClose).toHaveBeenCalledTimes(1);

    // The parent honours the close: the panel unmounts, the effect cleans up.
    rerender(<SettingsPopover {...{ ...props, open: false }} />);
    expect(screen.queryByRole('dialog', { name: 'Settings' })).toBeNull();

    const bubbled = listenBubbles('click');
    const click = dispatch(outside, 'click');
    expect(click.defaultPrevented, 'the click reached the button underneath').toBe(true);
    expect(bubbled.calls).toBe(0);
    bubbled.detach();
  });

  it('lets taps inside the popover and on the anchor through', () => {
    const { props } = renderPopover();
    const inside = dispatch(screen.getByTestId('settings-popover'), 'pointerdown');
    expect(inside.defaultPrevented).toBe(false);
    expect(props.onClose).not.toHaveBeenCalled();
    cleanup();

    const anchor = document.createElement('button');
    anchor.setAttribute('data-testid', 'anchor');
    document.body.appendChild(anchor);
    render(
      <SettingsPopover
        open
        onClose={props.onClose}
        anchorRef={{ current: anchor }}
        theme="system"
        onChangeTheme={vi.fn()}
      />,
    );
    const onAnchor = dispatch(anchor, 'pointerdown');
    expect(onAnchor.defaultPrevented).toBe(false);
    expect(props.onClose).not.toHaveBeenCalled();
    anchor.remove();
  });

  it('Escape closes and returns focus to the anchor button', () => {
    const anchor = document.createElement('button');
    document.body.appendChild(anchor);
    const { props } = renderPopover({ anchorRef: { current: anchor } });
    anchor.focus();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(props.onClose).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(anchor);
    anchor.remove();
  });

  it('About Time Finder closes the popover and opens the intro', () => {
    const onAbout = vi.fn();
    const { props } = renderPopover({ onAbout });
    fireEvent.click(screen.getByTestId('settings-about'));
    expect(props.onClose).toHaveBeenCalledTimes(1);
    expect(onAbout).toHaveBeenCalledTimes(1);
  });

  it('never writes the map settings it no longer shows', () => {
    const { props } = renderPopover({ theme: 'light' });
    fireEvent.click(screen.getByTestId('settings-about'));
    expect(localStorage.getItem('time-finder-map-settings')).toBeNull();
    expect(props.onChangeNight).toBeUndefined();
  });
});
