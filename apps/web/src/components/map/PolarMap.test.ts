// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { resetMapSettings, setMapLabelTone, setSkyRing } from './mapSettings';
import { PolarMap, type MapAdded, type MapSlice, type PolarMapProps } from './PolarMap';

afterEach(() => {
  cleanup();
  resetMapSettings();
});

const slices: MapSlice[] = [
  { offsetMinutes: 540, code: 'JST', name: 'Japan', timeLabel: '12:00 AM' },
  { offsetMinutes: -300, code: 'EST', name: 'Eastern', timeLabel: '10:00 AM' },
  { offsetMinutes: 0, code: 'GMT', name: 'UK', timeLabel: '3:00 PM' },
  { offsetMinutes: 60, code: 'CET', name: 'Central Europe', timeLabel: '4:00 PM' },
  { offsetMinutes: 330, code: 'IST', name: 'India', timeLabel: '8:30 PM' },
];

const added: MapAdded[] = [{ id: 'est', offsetMinutes: -300, badge: 'EST 10a' }];

const LABELS = {
  estAdded: 'EST · Eastern · 10:00 AM, added',
  gmt: 'Add GMT · UK · 3:00 PM',
  cet: 'Add CET · Central Europe · 4:00 PM',
  jst: 'Add JST · Japan · 12:00 AM',
};

type SetupOverrides = Omit<Partial<PolarMapProps>, 'onPick'> & {
  onPick?: ((offsetMinutes: number) => void) | undefined;
};

function setup(overrides: SetupOverrides = {}) {
  const onPick = vi.fn();
  const onRemove = vi.fn();
  const utils = render(
    createElement(PolarMap, {
      instantMs: Date.UTC(2026, 11, 7, 15, 0, 0),
      slices,
      added,
      night: 'faint',
      variant: 'hero',
      onPick,
      onRemove,
      label: 'World map seen from above the North Pole.',
      ...overrides,
    } as PolarMapProps),
  );
  const byLabel = (text: string): SVGGElement => {
    const el = utils.container.querySelector(`[aria-label="${text}"]`);
    if (!el) throw new Error(`no slice element with aria-label "${text}"`);
    return el as SVGGElement;
  };
  const tipText = (): string | null =>
    screen.queryByText(/^(Click|Tap) to add/)?.textContent ?? null;
  return { ...utils, onPick, onRemove, byLabel, tipText };
}

describe('PolarMap accessibility', () => {
  it('exposes exactly one tab stop into the slice group', () => {
    const { container, byLabel } = setup();
    const buttons = container.querySelectorAll('[role="button"]');
    expect(buttons).toHaveLength(4); // hour-offset slices only (IST is a half-hour)
    const tabStops = [...buttons].filter((b) => b.getAttribute('tabindex') === '0');
    expect(tabStops).toHaveLength(1);
    expect(tabStops[0]).toBe(byLabel(LABELS.estAdded));
    expect(container.querySelector('svg')?.getAttribute('role')).toBe('group');
  });

  it('moves focus between slices in angular (offset) order with arrows, Home and End', () => {
    const { container, byLabel } = setup();
    const tabStop = (): SVGGElement => {
      const els = [...container.querySelectorAll('[role="button"]')];
      const stop = els.find((el) => el.getAttribute('tabindex') === '0');
      if (!stop) throw new Error('no tab stop');
      return stop as SVGGElement;
    };

    expect(tabStop().getAttribute('aria-label')).toBe(LABELS.estAdded);

    // ArrowRight walks -300 -> 0 -> 60 -> 540 -> wraps.
    fireEvent.keyDown(byLabel(LABELS.estAdded), { key: 'ArrowRight' });
    expect(tabStop().getAttribute('aria-label')).toBe(LABELS.gmt);
    fireEvent.keyDown(tabStop(), { key: 'ArrowRight' });
    expect(tabStop().getAttribute('aria-label')).toBe(LABELS.cet);
    fireEvent.keyDown(tabStop(), { key: 'ArrowRight' });
    expect(tabStop().getAttribute('aria-label')).toBe(LABELS.jst);
    fireEvent.keyDown(tabStop(), { key: 'ArrowRight' });
    expect(tabStop().getAttribute('aria-label')).toBe(LABELS.estAdded);

    // ArrowLeft goes back.
    fireEvent.keyDown(byLabel(LABELS.estAdded), { key: 'ArrowUp' });
    fireEvent.keyDown(byLabel(LABELS.estAdded), { key: 'ArrowLeft' });
    expect(tabStop().getAttribute('aria-label')).toBe(LABELS.jst);

    // Home / End jump.
    fireEvent.keyDown(tabStop(), { key: 'End' });
    expect(tabStop().getAttribute('aria-label')).toBe(LABELS.jst);
    fireEvent.keyDown(tabStop(), { key: 'Home' });
    expect(tabStop().getAttribute('aria-label')).toBe(LABELS.estAdded);
  });

  it('shows the lifted hover state and tooltip for the focused slice', () => {
    const { container, byLabel } = setup();
    expect(container.querySelector('.tf-map-hover')).toBeNull();
    expect(screen.queryByText(/^Click to add/)).toBeNull();

    fireEvent.keyDown(byLabel(LABELS.estAdded), { key: 'ArrowRight' }); // focus GMT

    expect(container.querySelector('.tf-map-hover')).not.toBeNull();
    expect(screen.queryByText(/Click to add GMT/)).not.toBeNull();
    expect(container.querySelector('.tf-map-tip-sub')?.textContent).toContain('UK · 3:00 PM');
  });

  it('Enter and Space pick an unadded slice; on an added slice they remove it', () => {
    const { onPick, onRemove, byLabel } = setup();

    fireEvent.keyDown(byLabel(LABELS.cet), { key: 'Enter' });
    expect(onPick).toHaveBeenCalledWith(60);
    fireEvent.keyDown(byLabel(LABELS.jst), { key: ' ' });
    expect(onPick).toHaveBeenCalledWith(540);
    expect(onPick).toHaveBeenCalledTimes(2);

    // Added slice: keyboard toggles it off.
    fireEvent.focus(byLabel(LABELS.estAdded));
    fireEvent.keyDown(byLabel(LABELS.estAdded), { key: 'Enter' });
    fireEvent.keyDown(byLabel(LABELS.estAdded), { key: ' ' });
    expect(onRemove).toHaveBeenCalledWith('est');
    expect(onRemove).toHaveBeenCalledTimes(2);
    expect(onPick).toHaveBeenCalledTimes(2);
    expect(byLabel(LABELS.cet).hasAttribute('aria-disabled')).toBe(false);
  });

  it('mouse click picks an unadded slice and removes an added one', () => {
    const { onPick, onRemove, byLabel } = setup();
    fireEvent.click(byLabel(LABELS.cet));
    expect(onPick).toHaveBeenCalledWith(60);
    fireEvent.click(byLabel(LABELS.estAdded));
    expect(onPick).toHaveBeenCalledTimes(1);
    expect(onRemove).toHaveBeenCalledWith('est');
    // No "already in" toast and no tap card, ever.
    expect(screen.queryByTestId('toast')).toBeNull();
    expect(document.querySelector('.tf-tapcard')).toBeNull();
  });

  it('one touch tap toggles immediately: pick, pick, remove', () => {
    const { onPick, onRemove, byLabel } = setup();

    fireEvent.pointerDown(byLabel(LABELS.cet), { pointerType: 'touch', clientX: 120, clientY: 80 });
    expect(onPick).toHaveBeenCalledWith(60);

    fireEvent.pointerDown(byLabel(LABELS.gmt), { pointerType: 'touch', clientX: 200, clientY: 90 });
    expect(onPick).toHaveBeenCalledWith(0);
    expect(onPick).toHaveBeenCalledTimes(2);

    fireEvent.pointerDown(byLabel(LABELS.estAdded), {
      pointerType: 'touch',
      clientX: 100,
      clientY: 60,
    });
    expect(onRemove).toHaveBeenCalledWith('est');
    expect(onPick).toHaveBeenCalledTimes(2);
  });

  it('a tap outside a slice does nothing and no tap card exists', () => {
    const { container, onPick } = setup();
    const svg = container.querySelector('svg')!;
    fireEvent.pointerDown(svg, { pointerType: 'touch', clientX: 10, clientY: 10 });
    expect(onPick).not.toHaveBeenCalled();
    expect(screen.queryByTestId('phone-tap-card')).toBeNull();
    expect(container.querySelector('.tf-tapcard')).toBeNull();
  });

  it('mouse hover shows the "Click to add" tooltip; a touch tap toggles instead', () => {
    const { container, onPick, byLabel, tipText } = setup();
    fireEvent.pointerEnter(byLabel(LABELS.cet), {
      pointerType: 'mouse',
      clientX: 120,
      clientY: 80,
    });
    expect(tipText()).toContain('Click to add CET');

    fireEvent.pointerDown(byLabel(LABELS.gmt), {
      pointerType: 'touch',
      clientX: 200,
      clientY: 90,
    });
    expect(onPick).toHaveBeenCalledWith(0);
    expect(container.querySelector('.tf-map-tip')).toBeNull();
    expect(tipText()).toBeNull();
  });

  it('without onPick the map is a plain image with no tab stops', () => {
    const { container } = setup({ onPick: undefined });
    expect(container.querySelector('svg')?.getAttribute('role')).toBe('img');
    expect(container.querySelector('[role="button"]')).toBeNull();
    expect(container.querySelector('[tabindex]')).toBeNull();
  });

  it('gives every slice an accessible name matching the tooltip text', () => {
    const { byLabel } = setup();
    expect(byLabel(LABELS.cet).getAttribute('aria-label')).toBe(
      'Add CET · Central Europe · 4:00 PM',
    );
    expect(byLabel(LABELS.estAdded).getAttribute('aria-label')).toBe(
      'EST · Eastern · 10:00 AM, added',
    );
  });
});

describe('PolarMap round 9 features', () => {
  it('renders added slices as the slice wedge with a thin outline and 16% fill', () => {
    const { container } = setup();
    const wedge = container.querySelector('.tf-map-added-wedge');
    expect(wedge).not.toBeNull();
    expect(wedge?.getAttribute('stroke-width')).toBe('2');
    expect(wedge?.getAttribute('fill-opacity')).toBe('0.16');
    // Rounded wedge corners of ~3 units (ADR-0013 item 4), not a thick stroke.
    expect(wedge?.getAttribute('d')).toContain('Q');
    expect(Number(wedge?.getAttribute('stroke-width'))).toBeLessThanOrEqual(2);
  });

  it('renders black chips by default and flips to white chips via settings', () => {
    const { container, rerender } = setup();
    const rect = container.querySelector('.tf-map-badge rect');
    const text = container.querySelector('.tf-map-badge text');
    expect(rect?.getAttribute('fill')).toBe('#0D1530');
    expect(rect?.getAttribute('stroke')).toBe('#FFFFFF');
    expect(text?.getAttribute('fill')).toBe('#FFFFFF');

    setMapLabelTone('white');
    rerender(
      createElement(PolarMap, {
        instantMs: Date.UTC(2026, 11, 7, 15, 0, 0),
        slices,
        added,
        night: 'faint',
        variant: 'hero',
        label: 'World map',
      }),
    );
    expect(container.querySelector('.tf-map-badge rect')?.getAttribute('fill')).toBe('#FFFFFF');
    expect(container.querySelector('.tf-map-badge rect')?.getAttribute('stroke')).toBe('#0D1530');
    expect(container.querySelector('.tf-map-badge text')?.getAttribute('fill')).toBe('#0D1530');
  });

  it('toggles sky ring and viewBox on desktop via settings and persists in localStorage', () => {
    const { container, rerender } = setup();
    expect(container.querySelector('svg')?.getAttribute('viewBox')).toBe('-112 -112 1024 1024');
    expect(container.querySelectorAll('.tf-map-hour-label').length).toBeGreaterThan(0);

    setSkyRing(false);
    rerender(
      createElement(PolarMap, {
        instantMs: Date.UTC(2026, 11, 7, 15, 0, 0),
        slices,
        added,
        night: 'faint',
        variant: 'hero',
        label: 'World map',
      }),
    );
    expect(container.querySelector('svg')?.getAttribute('viewBox')).toBe('40 40 720 720');
    expect(container.querySelectorAll('.tf-map-hour-label')).toHaveLength(0);
    expect(JSON.parse(localStorage.getItem('time-finder-map-settings') ?? '{}')).toEqual({
      skyRing: false,
      labelTone: 'black',
    });
  });

  it('renders simple disc on phone without ring or hover, with 22-unit slice codes', () => {
    const { container, byLabel } = setup({ phone: true });
    expect(container.querySelector('svg')?.getAttribute('viewBox')).toBe('40 40 720 720');
    expect(container.querySelectorAll('.tf-map-hour-label')).toHaveLength(0);
    const code = container.querySelector('.tf-map-code');
    expect(code?.getAttribute('font-size')).toBe('22');

    fireEvent.pointerEnter(byLabel(LABELS.cet), {
      pointerType: 'mouse',
      clientX: 120,
      clientY: 80,
    });
    expect(container.querySelector('.tf-map-hover')).toBeNull();
    expect(container.querySelector('.tf-map-tip')).toBeNull();
  });

  it('phone: one tap adds, another removes; the status line names the slice', () => {
    const { container, onPick, onRemove, byLabel } = setup({ phone: true });

    // Empty until the first tap, height reserved.
    const status = screen.getByTestId('map-tap-status');
    expect(status.getAttribute('aria-live')).toBe('polite');
    expect(status.textContent).toBe('');

    // Tap unadded JST slice -> added at once, no tap card.
    fireEvent.pointerDown(byLabel(LABELS.jst), {
      pointerType: 'touch',
      clientX: 200,
      clientY: 120,
    });
    expect(onPick).toHaveBeenCalledWith(540);
    expect(screen.queryByTestId('phone-tap-card')).toBeNull();
    expect(container.querySelector('.tf-tapcard')).toBeNull();
    expect(status.textContent).toBe('Added JST · Japan · UTC+9');

    // Tap the added EST slice -> removed.
    fireEvent.pointerDown(byLabel(LABELS.estAdded), {
      pointerType: 'touch',
      clientX: 100,
      clientY: 200,
    });
    expect(onRemove).toHaveBeenCalledWith('est');
    expect(status.textContent).toBe('Removed EST · Eastern · UTC\u22125');
  });

  it('renders slice codes and added chips above the highlight layers', () => {
    const { container, byLabel } = setup();
    const svgKids = [...container.querySelectorAll('svg > g')];
    const indexOf = (selector: string): number =>
      svgKids.findIndex((el) => el.matches(selector) || el.querySelector(selector) !== null);
    const codeIdx = indexOf('.tf-map-code');
    const badgeIdx = indexOf('.tf-map-badge');
    const wedgeIdx = indexOf('.tf-map-added-wedge');
    expect(wedgeIdx).toBeGreaterThanOrEqual(0);
    expect(codeIdx).toBeGreaterThan(wedgeIdx);
    expect(badgeIdx).toBeGreaterThan(wedgeIdx);

    // Hover highlight also stays below the codes.
    fireEvent.pointerEnter(byLabel(LABELS.cet), {
      pointerType: 'mouse',
      clientX: 120,
      clientY: 80,
    });
    const svgKidsAfterHover = [...container.querySelectorAll('svg > g')];
    const hoverIdx = svgKidsAfterHover.findIndex(
      (el) => el.matches('.tf-map-hover') || el.querySelector('.tf-map-hover') !== null,
    );
    expect(hoverIdx).toBeGreaterThanOrEqual(0);
    expect(codeIdx).toBeGreaterThan(hoverIdx);
    expect(badgeIdx).toBeGreaterThan(hoverIdx);
  });

  it('computes cropped banner viewBox below centre and below lowest added chip', () => {
    const { container } = setup({ variant: 'banner', phone: true });
    const vb = container.querySelector('svg')?.getAttribute('viewBox') ?? '';
    const parts = vb.split(' ').map(Number);
    expect(parts[0]).toBe(40);
    expect(parts[1]).toBe(40);
    expect(parts[2]).toBe(720);
    expect(parts[3]).toBeGreaterThanOrEqual(430);
    expect(parts[3]).toBeLessThanOrEqual(720);
  });
});
