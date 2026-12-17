// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SettingsPopover, type SettingsPopoverProps } from './SettingsPopover';

/**
 * Fakes for the PWA contract (apps/web/src/pwa/usePwa.ts and pwaStore.ts):
 * the row shows on `canInstall`, the subtitle and the tap behaviour switch on
 * `ios`, and the non-iOS tap calls `promptInstall()`.
 */
const pwa = vi.hoisted(() => ({
  state: { canInstall: false, ios: false, installed: false, updateReady: false, online: true },
  promptInstall: vi.fn(() => Promise.resolve()),
}));

vi.mock('../../pwa/usePwa', () => ({ usePwa: () => pwa.state }));
vi.mock('../../pwa/pwaStore', () => ({ promptInstall: () => pwa.promptInstall() }));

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

/** A Settings button in the document, for the focus-return assertions. */
function makeAnchor(): HTMLButtonElement {
  const anchor = document.createElement('button');
  anchor.setAttribute('data-testid', 'anchor');
  document.body.appendChild(anchor);
  return anchor;
}

function normalized(el: Element): string {
  return (el.textContent ?? '').replace(/\s+/g, ' ').trim();
}

beforeEach(() => {
  Object.assign(pwa.state, {
    canInstall: false,
    ios: false,
    installed: false,
    updateReady: false,
    online: true,
  });
  pwa.promptInstall.mockClear();
});

afterEach(() => {
  cleanup();
  document
    .querySelectorAll('[data-testid="outside"], [data-testid="anchor"]')
    .forEach((el) => el.remove());
});

describe('SettingsPopover (ADR-0022 item 31)', () => {
  it('shows only the Theme segmented control and About timezone pie', () => {
    renderPopover();
    const dialog = screen.getByRole('dialog', { name: 'Settings' });
    const radios = dialog.querySelectorAll('[role="radio"], input[type="radio"]');
    const labels = [...radios].map((el) => (el.closest('label') ?? el).textContent?.trim());
    expect(labels.sort()).toEqual(['Dark', 'Light', 'System']);
    expect(screen.getByTestId('settings-about').textContent).toBe('About timezone pie');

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

  it('holds the three theme radios in one segmented track, not loose pills', () => {
    // Round 22 README "Settings" item 1: Theme is one segmented control —
    // a single radiogroup track (prototype .seg) wrapping all three radios.
    renderPopover();
    const dialog = screen.getByTestId('settings-popover');
    const tracks = dialog.querySelectorAll('[role="radiogroup"]');
    expect(tracks).toHaveLength(1);
    const track = tracks[0]!;
    expect(track.getAttribute('aria-label')).toBe('Theme');
    expect(track.className).toContain('tf-settings-radios');
    const inputs = [...track.querySelectorAll('input[type="radio"]')];
    expect(inputs).toHaveLength(3);
    // Every radio keeps its native input and wrapping label (name tf-theme),
    // and no radio sits outside the track.
    for (const input of inputs) {
      expect(input.getAttribute('name')).toBe('tf-theme');
      expect(input.closest('label')?.parentElement).toBe(track);
    }
    // The track is the Theme group's only control row: legend, then track.
    const group = dialog.querySelector('fieldset.tf-settings-group');
    expect(group).not.toBeNull();
    expect([...group!.children].map((el) => el.tagName)).toEqual(['LEGEND', 'DIV']);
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

    const anchor = makeAnchor();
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
  });

  it('Escape closes and returns focus to the anchor button', () => {
    const anchor = makeAnchor();
    const { props } = renderPopover({ anchorRef: { current: anchor } });
    anchor.focus();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(props.onClose).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(anchor);
  });

  it('About timezone pie closes the popover and opens the intro', () => {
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

describe('Install app row (README "Installing (Settings)")', () => {
  it('a plain browser shows no install row', () => {
    renderPopover();
    expect(screen.queryByTestId('settings-install')).toBeNull();
    const dialog = screen.getByTestId('settings-popover');
    expect(dialog.querySelector('hr')).toBeNull();
    // Theme, then About: the two children of the panel.
    expect(dialog.children).toHaveLength(2);
  });

  it('with the install prompt available, the row shows under Theme behind a rule', () => {
    Object.assign(pwa.state, { canInstall: true, ios: false });
    renderPopover();
    const dialog = screen.getByTestId('settings-popover');
    // Theme fieldset, 1 px rule, install row, About.
    expect(dialog.children).toHaveLength(4);
    expect(dialog.children[0]?.tagName).toBe('FIELDSET');
    expect(dialog.querySelector('hr')?.className).toBe('tf-settings-rule');
    const row = screen.getByTestId('settings-install');
    expect(dialog.contains(row)).toBe(true);
    expect(dialog.children[2]).toBe(row);
    // The rule sits between Theme and the row.
    expect(normalized(row.parentElement!.querySelector('fieldset')!)).toContain('Theme');
    expect(screen.getByTestId('settings-install-title').textContent).toBe('Install app');
    expect(screen.getByTestId('settings-install-sub').textContent).toBe(
      'Opens in its own window, works offline',
    );
  });

  it('on iOS the row reads "Add it to your Home Screen"', () => {
    Object.assign(pwa.state, { canInstall: true, ios: true });
    renderPopover();
    expect(screen.getByTestId('settings-install-title').textContent).toBe('Install app');
    expect(screen.getByTestId('settings-install-sub').textContent).toBe(
      'Add it to your Home Screen',
    );
  });

  it('the installed app shows no install row', () => {
    Object.assign(pwa.state, { canInstall: false, installed: true });
    renderPopover();
    expect(screen.queryByTestId('settings-install')).toBeNull();
  });

  it('tapping the row closes Settings and calls promptInstall exactly once', () => {
    Object.assign(pwa.state, { canInstall: true, ios: false });
    const { props } = renderPopover();
    fireEvent.click(screen.getByTestId('settings-install'));
    expect(props.onClose).toHaveBeenCalledTimes(1);
    expect(pwa.promptInstall).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('ios-install-overlay')).toBeNull();
  });

  it('on iOS the tap closes Settings and opens the sheet instead of prompting', () => {
    Object.assign(pwa.state, { canInstall: true, ios: true });
    const { props, rerender } = renderPopover();
    fireEvent.click(screen.getByTestId('settings-install'));
    expect(props.onClose).toHaveBeenCalledTimes(1);
    expect(pwa.promptInstall).not.toHaveBeenCalled();
    expect(screen.queryByTestId('ios-install-overlay')).not.toBeNull();
    // The app honours the close: the panel unmounts, and the sheet — rendered
    // outside the open branch — survives.
    rerender(<SettingsPopover {...{ ...props, open: false }} />);
    expect(screen.queryByRole('dialog', { name: 'Settings' })).toBeNull();
    expect(screen.queryByTestId('ios-install-overlay')).not.toBeNull();
  });
});

describe('IosInstallSheet (README "Installing (Settings)")', () => {
  function openSheet(anchor: HTMLButtonElement) {
    Object.assign(pwa.state, { canInstall: true, ios: true });
    const onClose = vi.fn();
    const { rerender } = renderPopover({ onClose, anchorRef: { current: anchor } });
    fireEvent.click(screen.getByTestId('settings-install'));
    expect(onClose).toHaveBeenCalledTimes(1);
    // The app honours the close: from here on only the sheet is mounted,
    // exactly as in the app after the install tap.
    rerender(
      <SettingsPopover
        open={false}
        onClose={onClose}
        anchorRef={{ current: anchor }}
        theme="system"
        onChangeTheme={vi.fn()}
      />,
    );
    expect(screen.queryByTestId('ios-install-overlay')).not.toBeNull();
  }

  it('has the exact copy: title, three steps, Got it', () => {
    const anchor = makeAnchor();
    openSheet(anchor);
    const sheet = screen.getByRole('dialog', { name: 'Add timezone pie to your Home Screen' });
    expect(sheet.querySelector('.tf-ios-hd h2')?.textContent).toBe(
      'Add timezone pie to your Home Screen',
    );
    const steps = [...sheet.querySelectorAll('ol > li')];
    expect(steps).toHaveLength(3);
    expect(normalized(steps[0]!)).toBe('Tap next to the address bar, then Share');
    expect(normalized(steps[1]!)).toBe('Scroll down and tap Add to Home Screen');
    expect(normalized(steps[2]!)).toBe('Leave Open as Web App on and tap Add');
    // Small key icons inline: dots, Share, plus square, toggle.
    expect(sheet.querySelectorAll('.tf-ios-key')).toHaveLength(4);
    expect(screen.getByTestId('ios-install-got-it').textContent).toBe('Got it');
  });

  it('focus goes to Got it on open', () => {
    const anchor = makeAnchor();
    openSheet(anchor);
    expect(document.activeElement).toBe(screen.getByTestId('ios-install-got-it'));
  });

  it('Escape closes it and returns focus to the Settings button', () => {
    const anchor = makeAnchor();
    openSheet(anchor);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByTestId('ios-install-overlay')).toBeNull();
    expect(document.activeElement).toBe(anchor);
  });

  it('Got it closes it and returns focus to the Settings button', () => {
    const anchor = makeAnchor();
    openSheet(anchor);
    fireEvent.click(screen.getByTestId('ios-install-got-it'));
    expect(screen.queryByTestId('ios-install-overlay')).toBeNull();
    expect(document.activeElement).toBe(anchor);
  });

  it('a tap on the frost closes it; a tap on the card does not', () => {
    const anchor = makeAnchor();
    openSheet(anchor);
    const overlay = screen.getByTestId('ios-install-overlay');
    fireEvent.click(overlay.querySelector('.tf-ios-card')!);
    expect(screen.queryByTestId('ios-install-overlay')).not.toBeNull();
    fireEvent.click(overlay);
    expect(screen.queryByTestId('ios-install-overlay')).toBeNull();
    expect(document.activeElement).toBe(anchor);
  });

  it('renders in a portal onto document.body, not inside the popover', () => {
    const anchor = makeAnchor();
    openSheet(anchor);
    const overlay = screen.getByTestId('ios-install-overlay');
    expect(overlay.parentElement).toBe(document.body);
    expect(overlay.getAttribute('aria-modal')).toBe('true');
  });
});
