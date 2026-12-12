// @vitest-environment jsdom
import { cleanup, fireEvent, render, type RenderResult } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { resetMapSettings, setMapRimHours } from '../map/mapSettings';
import { SettingsPopover, type SettingsPopoverProps } from './SettingsPopover';

const KEY = 'time-finder-map-settings';

function renderPopover(overrides: Partial<SettingsPopoverProps> = {}) {
  const props: SettingsPopoverProps = {
    open: true,
    onClose: vi.fn(),
    anchorRef: { current: null },
    theme: 'system',
    onChangeTheme: vi.fn(),
    night: 'faint',
    onChangeNight: vi.fn(),
    tzdbVersion: '2026b',
    ...overrides,
  };
  const utils: RenderResult = render(<SettingsPopover {...props} />);
  const toggle = utils.getByTestId('settings-rim-hours');
  const checkbox = toggle.querySelector('input')!;
  return { ...utils, props, toggle, checkbox };
}

/** A pole radio button, found by the text of the label that wraps it. */
function poleRadio(utils: RenderResult, label: string): HTMLInputElement {
  const inputs = [
    ...utils.container.querySelectorAll<HTMLInputElement>('.tf-settings-radio input'),
  ];
  const input = inputs.find((el) => el.closest('label')?.textContent === label);
  if (!input) throw new Error(`no map-centre radio labelled ${label}`);
  return input;
}

afterEach(() => {
  cleanup();
  resetMapSettings();
  localStorage.removeItem(KEY);
});

describe('SettingsPopover › Hours around the map (ADR-0020)', () => {
  it('is an unchecked checkbox directly under the map-centre option', () => {
    const { checkbox, toggle } = renderPopover();
    expect(checkbox.getAttribute('type')).toBe('checkbox');
    expect(checkbox.checked).toBe(false);
    expect(toggle.textContent).toBe('Hours around the map');

    const panel = toggle.parentElement!;
    const kids = [...panel.children];
    const centre = kids.findIndex((el) => el.querySelector('legend')?.textContent === 'Map centre');
    expect(centre).toBeGreaterThanOrEqual(0);
    expect(kids.indexOf(toggle)).toBe(centre + 1);
  });

  it('checking it persists rimHours and keeps the chosen pole', () => {
    const utils = renderPopover();
    fireEvent.click(utils.checkbox);
    expect(utils.checkbox.checked).toBe(true);
    expect(JSON.parse(localStorage.getItem(KEY) ?? '{}')).toEqual({
      pole: 'north',
      rimHours: true,
    });

    fireEvent.click(poleRadio(utils, 'South Pole'));
    expect(JSON.parse(localStorage.getItem(KEY) ?? '{}')).toEqual({
      pole: 'south',
      rimHours: true,
    });
  });

  it('reads a stored setting back as checked, and unchecking writes false', () => {
    setMapRimHours(true);
    const { checkbox } = renderPopover();
    expect(checkbox.checked).toBe(true);
    fireEvent.click(checkbox);
    expect(checkbox.checked).toBe(false);
    expect(JSON.parse(localStorage.getItem(KEY) ?? '{}')).toEqual({
      pole: 'north',
      rimHours: false,
    });
  });

  it('does not disturb the other settings or close the panel', () => {
    const { props, checkbox } = renderPopover();
    fireEvent.click(checkbox);
    expect(props.onChangeTheme).not.toHaveBeenCalled();
    expect(props.onChangeNight).not.toHaveBeenCalled();
    expect(props.onClose).not.toHaveBeenCalled();
  });
});
