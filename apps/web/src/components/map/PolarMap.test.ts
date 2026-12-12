// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { C, midRad, offsetToLon, R, RIM_VIEWBOX, SIMPLE_VIEWBOX } from './geometry';
import { resetMapSettings, setMapPole, setMapRimHours } from './mapSettings';
import { PolarMap, type MapAdded, type MapSlice, type PolarMapProps } from './PolarMap';
import landPolarSouth from './land-polar-south.json';

afterEach(() => {
  cleanup();
  resetMapSettings();
});

const slices: MapSlice[] = [
  { offsetMinutes: 540, code: 'JST', name: 'Japan', timeLabel: '12:00 AM', zone: 'Asia/Tokyo' },
  {
    offsetMinutes: -300,
    code: 'EST',
    name: 'Eastern',
    timeLabel: '10:00 AM',
    zone: 'America/New_York',
  },
  { offsetMinutes: 0, code: 'GMT', name: 'UK', timeLabel: '3:00 PM', zone: 'Europe/London' },
  {
    offsetMinutes: 60,
    code: 'CET',
    name: 'Central Europe',
    timeLabel: '4:00 PM',
    zone: 'Europe/Berlin',
  },
  { offsetMinutes: 300, code: 'PKT', name: 'Pakistan', timeLabel: '8:00 PM', zone: 'Asia/Karachi' },
  { offsetMinutes: 360, code: 'BST', name: 'Bangladesh', timeLabel: '9:00 PM', zone: 'Asia/Dhaka' },
  // Round 10 fix #1: India is a half-hour slot, pickable like any other.
  { offsetMinutes: 330, code: 'IST', name: 'India', timeLabel: '8:30 PM', zone: 'Asia/Kolkata' },
];

const added: MapAdded[] = [{ id: 'est', offsetMinutes: -300, badge: 'EST 10a' }];

const LABELS = {
  estAdded: 'EST · Eastern · 10:00 AM, added',
  gmt: 'Add GMT · UK · 3:00 PM',
  cet: 'Add CET · Central Europe · 4:00 PM',
  jst: 'Add JST · Japan · 12:00 AM',
  ist: 'Add IST · India · 8:30 PM',
};

/** Offset order the keyboard walks (UTC−11 … UTC+12, half-hour slots included). */
const ORDER = [-300, 0, 60, 300, 330, 360, 540];

type SetupOverrides = Omit<Partial<PolarMapProps>, 'onPick'> & {
  onPick?: ((offsetMinutes: number) => void) | undefined;
};

/** Phone hero props, for rerenders that must not change anything else. */
function heroPhoneProps(overrides: Partial<PolarMapProps> = {}): PolarMapProps {
  return {
    instantMs: Date.UTC(2026, 11, 7, 15, 0, 0),
    slices,
    added,
    night: 'faint',
    variant: 'hero',
    phone: true,
    onPick: vi.fn(),
    onRemove: vi.fn(),
    label: 'World map seen from above the North Pole.',
    ...overrides,
  } as PolarMapProps;
}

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
  const byOffset = (offsetMinutes: number): SVGGElement => {
    const el = utils.container.querySelector(`[data-tf-offset="${offsetMinutes}"]`);
    if (!el) throw new Error(`no slice element for offset ${offsetMinutes}`);
    return el as SVGGElement;
  };
  const tipText = (): string | null => screen.queryByText(/^(Click|Tap) to/)?.textContent ?? null;
  return { ...utils, onPick, onRemove, byLabel, byOffset, tipText };
}

/**
 * jsdom has no layout: give the SVG a 1:1 box on the simple disc viewBox so
 * `clientToSvg` maps client pixels straight onto map units. Then a pointer can
 * be placed by angle, which is what the round-10 probe resolves from.
 */
function stubGeometry(container: HTMLElement): void {
  const rect = (width: number, height: number): DOMRect =>
    ({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: width,
      bottom: height,
      width,
      height,
      toJSON: () => ({}),
    }) as DOMRect;
  container.querySelector('svg')!.getBoundingClientRect = () => rect(720, 720);
  container.getBoundingClientRect = () => rect(720, 720);
}

/** Client point over the disc at a longitude (degrees east) and radius. */
function atLon(lon: number, radius = 200): { clientX: number; clientY: number } {
  const angle = midRad(lon);
  const x = C + radius * Math.cos(angle);
  const y = C + radius * Math.sin(angle);
  // Simple disc viewBox '40 40 720 720' at 1:1 scale.
  return { clientX: x - 40, clientY: y - 40 };
}

/** A tap: pointer down and up on the same point. */
function tap(
  element: Element,
  point: { clientX: number; clientY: number } = { clientX: 120, clientY: 120 },
): void {
  fireEvent.pointerDown(element, { pointerType: 'touch', ...point });
  fireEvent.pointerUp(element, { pointerType: 'touch', ...point });
}

describe('PolarMap accessibility', () => {
  it('exposes exactly one tab stop into the slice group, half-hour slots included', () => {
    const { container, byLabel } = setup();
    const buttons = container.querySelectorAll('[role="button"]');
    expect(buttons).toHaveLength(7); // 6 whole-hour slices + the IST half-hour slot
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

    // ArrowRight walks -300 -> 0 -> 60 -> 300 -> 330 -> 360 -> 540 -> wraps.
    fireEvent.keyDown(byLabel(LABELS.estAdded), { key: 'ArrowRight' });
    expect(tabStop().getAttribute('aria-label')).toBe(LABELS.gmt);
    fireEvent.keyDown(tabStop(), { key: 'ArrowRight' });
    expect(tabStop().getAttribute('aria-label')).toBe(LABELS.cet);
    fireEvent.keyDown(tabStop(), { key: 'ArrowRight' });
    expect(tabStop().getAttribute('aria-label')).toBe('Add PKT · Pakistan · 8:00 PM');
    // The half-hour slot is reachable from the keyboard (fix #1).
    fireEvent.keyDown(tabStop(), { key: 'ArrowRight' });
    expect(tabStop().getAttribute('aria-label')).toBe(LABELS.ist);
    fireEvent.keyDown(tabStop(), { key: 'ArrowRight' });
    expect(tabStop().getAttribute('aria-label')).toBe('Add BST · Bangladesh · 9:00 PM');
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

    expect(ORDER).toEqual([-300, 0, 60, 300, 330, 360, 540]);
  });

  it('keyboard focus probes the slice and shows the tooltip', () => {
    const { container, byLabel } = setup();
    expect(container.querySelector('.tf-map-hover')).toBeNull();
    expect(screen.queryByText(/^Click to/)).toBeNull();

    fireEvent.keyDown(byLabel(LABELS.estAdded), { key: 'ArrowRight' }); // focus GMT

    expect(container.querySelector('.tf-map-hover')).not.toBeNull();
    expect(screen.queryByText(/Click to add GMT/)).not.toBeNull();
    expect(container.querySelector('.tf-map-tip-sub')?.textContent).toBe('UK · UTC+0');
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

  it('click picks an unadded slice and removes an added one', () => {
    const { onPick, onRemove, byOffset } = setup();
    tap(byOffset(60));
    expect(onPick).toHaveBeenCalledWith(60);
    tap(byOffset(-300));
    expect(onPick).toHaveBeenCalledTimes(1);
    expect(onRemove).toHaveBeenCalledWith('est');
    // No "already in" toast and no tap card, ever.
    expect(screen.queryByTestId('toast')).toBeNull();
    expect(document.querySelector('.tf-tapcard')).toBeNull();
  });

  it('a tap outside a slice does nothing and no tap card exists', () => {
    const { container, onPick } = setup();
    const svg = container.querySelector('svg')!;
    tap(svg, { clientX: 10, clientY: 10 });
    expect(onPick).not.toHaveBeenCalled();
    expect(screen.queryByTestId('phone-tap-card')).toBeNull();
    expect(container.querySelector('.tf-tapcard')).toBeNull();
  });

  it('without onPick the map is a plain image with no tab stops', () => {
    const { container } = setup({ onPick: undefined });
    expect(container.querySelector('svg')?.getAttribute('role')).toBe('img');
    expect(container.querySelector('[role="button"]')).toBeNull();
    expect(container.querySelector('[tabindex]')).toBeNull();
  });

  it('gives every slice an accessible name matching the tooltip text', () => {
    const { byOffset } = setup();
    expect(byOffset(60).getAttribute('aria-label')).toBe('Add CET · Central Europe · 4:00 PM');
    expect(byOffset(-300).getAttribute('aria-label')).toBe('EST · Eastern · 10:00 AM, added');
  });
});

describe('PolarMap round 10 (ADR-0015)', () => {
  it('tapping the IST slice adds India, and tapping it again removes only IST', () => {
    const { onPick, onRemove, byOffset } = setup();
    tap(byOffset(330));
    expect(onPick).toHaveBeenCalledWith(330);
    expect(onPick).toHaveBeenCalledTimes(1);
    expect(onRemove).not.toHaveBeenCalled();

    // IST added: its own slice now reads "added" and toggles it off.
    cleanup();
    const withIst = setup({
      added: [...added, { id: 'ist', offsetMinutes: 330, badge: 'IST 8:30p' }],
    });
    tap(withIst.byOffset(330));
    expect(withIst.onRemove).toHaveBeenCalledWith('ist');
    expect(withIst.onRemove).toHaveBeenCalledTimes(1);
    expect(withIst.onPick).not.toHaveBeenCalled();
    // The hour slices either side of IST are untouched.
    expect(withIst.container.querySelectorAll('.tf-map-added-wedge')).toHaveLength(2);
  });

  it('drag across the map probes live and lifting toggles the slot under the finger', () => {
    const { container, onPick, onRemove } = setup();
    stubGeometry(container);
    const svg = container.querySelector('svg')!;

    // Finger lands on PKT (+5:00, lon 75).
    fireEvent.pointerDown(svg, { pointerType: 'touch', ...atLon(75) });
    expect(container.querySelector('.tf-map-hover')).not.toBeNull();
    expect(onPick).not.toHaveBeenCalled();

    // Sliding to 80° is still inside IST's ±12 minute window.
    fireEvent.pointerMove(svg, { pointerType: 'touch', ...atLon(80) });
    expect(screen.getByTestId('map-tap-status').textContent).toBe(
      'IST · India · UTC+5:30 · 8:30 PM now · lift to add',
    );

    // Lifting toggles the slot under the finger, not the one it started on.
    fireEvent.pointerUp(svg, { pointerType: 'touch', ...atLon(80) });
    expect(onPick).toHaveBeenCalledWith(330);
    expect(container.querySelector('.tf-map-hover')).toBeNull();

    // Sliding off the disc cancels: lifting toggles nothing.
    fireEvent.pointerDown(svg, { pointerType: 'touch', ...atLon(-60) });
    fireEvent.pointerMove(svg, { pointerType: 'touch', clientX: 5, clientY: 5 });
    fireEvent.pointerUp(svg, { pointerType: 'touch', clientX: 5, clientY: 5 });
    expect(onPick).toHaveBeenCalledTimes(1);
    expect(onRemove).not.toHaveBeenCalled();
  });

  it('a plain tap is a short drag: one down, one up, one toggle', () => {
    const { container, onPick } = setup();
    stubGeometry(container);
    const svg = container.querySelector('svg')!;
    fireEvent.pointerDown(svg, { pointerType: 'touch', ...atLon(0) });
    expect(screen.getByTestId('map-tap-status').textContent).toBe(
      'GMT · UK · UTC+0 · 3:00 PM now · lift to add',
    );
    fireEvent.pointerUp(svg, { pointerType: 'touch', ...atLon(0) });
    expect(onPick).toHaveBeenCalledWith(0);
  });

  it('desktop hover probes and shows "click to add"; mouse drag toggles on release', () => {
    const { container, onPick } = setup();
    stubGeometry(container);
    const svg = container.querySelector('svg')!;

    fireEvent.pointerMove(svg, { pointerType: 'mouse', ...atLon(15) }); // CET, lon 15
    expect(screen.queryByText(/Click to add CET/)).not.toBeNull();
    expect(container.querySelector('.tf-map-tip-sub')?.textContent).toBe('Central Europe · UTC+1');
    expect(screen.getByTestId('map-tap-status').textContent).toBe(
      'CET · Central Europe · UTC+1 · 4:00 PM now · click to add',
    );

    fireEvent.pointerDown(svg, { pointerType: 'mouse', ...atLon(15) });
    expect(onPick).not.toHaveBeenCalled();
    fireEvent.pointerUp(svg, { pointerType: 'mouse', ...atLon(15) });
    expect(onPick).toHaveBeenCalledWith(60);
  });

  it('the status line is one fixed line: idle hint, then the change', () => {
    const { container, byOffset } = setup();
    const status = screen.getByTestId('map-tap-status');
    expect(status.getAttribute('aria-live')).toBe('polite');
    expect(status.textContent).toBe('Tap a slice, or drag across the map to see each zone.');

    tap(byOffset(540));
    expect(status.textContent).toBe('Added JST · Japan · UTC+9');

    tap(byOffset(-300));
    expect(status.textContent).toBe('Removed EST · Eastern · UTC\u22125');
    expect(container.querySelectorAll('.tf-map-status')).toHaveLength(1);
  });

  it('the status line renders on the desktop start screen too', () => {
    const { container } = setup({ phone: false });
    expect(container.querySelectorAll('.tf-map-status')).toHaveLength(1);
    const card = setup({ variant: 'card' });
    expect(card.container.querySelectorAll('.tf-map-status')).toHaveLength(0);
  });

  it('added slices light up: vivid fill at 62% with a lighter vivid border', () => {
    const { container, rerender } = setup();
    const wedge = container.querySelector('.tf-map-added-wedge')!;
    expect(wedge.getAttribute('fill-opacity')).toBe('0.62');
    expect(Number(wedge.getAttribute('stroke-width'))).toBe(7); // desktop
    expect(wedge.getAttribute('stroke')).not.toBe(wedge.getAttribute('fill'));
    expect(wedge.getAttribute('d')).toContain('Q'); // rounded corners, not a stroke

    cleanup();
    const phone = setup({ phone: true });
    expect(phone.container.querySelector('.tf-map-added-wedge')?.getAttribute('stroke-width')).toBe(
      '9',
    );
    expect(rerender).toBeDefined();
  });

  it('labels only IST among the half-hour slots, and hides the hour codes next to an added one', () => {
    const { container } = setup();
    const codeTexts = () =>
      [...container.querySelectorAll('.tf-map-code')].map((el) => el.textContent).sort();
    expect(codeTexts()).toEqual(['BST', 'CET', 'GMT', 'IST', 'JST', 'PKT']);

    // The IST label is 0.9 x the code size and sits further in, on the gutter.
    const ist = [...container.querySelectorAll('.tf-map-code')].find(
      (el) => el.textContent === 'IST',
    )!;
    const jst = [...container.querySelectorAll('.tf-map-code')].find(
      (el) => el.textContent === 'JST',
    )!;
    expect(Number(ist.getAttribute('font-size'))).toBeCloseTo(
      Number(jst.getAttribute('font-size')) * 0.9,
    );
    expect(ist.getAttribute('stroke-width')).toBeCloseTo(
      (Number(ist.getAttribute('font-size')) * 0.28).toFixed(1) as unknown as number,
      1,
    );

    // Once IST is added, its own label and its two hour neighbours are hidden.
    cleanup();
    const withIst = setup({
      added: [...added, { id: 'ist', offsetMinutes: 330, badge: 'IST 8:30p' }],
    });
    const texts = [...withIst.container.querySelectorAll('.tf-map-code')]
      .map((el) => el.textContent)
      .sort();
    expect(texts).not.toContain('IST');
    expect(texts).not.toContain('PKT');
    expect(texts).not.toContain('BST');
  });

  it('codes are white with a navy halo; added labels are white pills with navy text', () => {
    const { container } = setup();
    const code = container.querySelector('.tf-map-code')!;
    expect(code.getAttribute('font-weight')).toBe('900');
    expect(code.getAttribute('paint-order')).toBe('stroke');
    // Hour codes sit at R - 1.15 x font size (22 on desktop).
    const hourRadius = Math.hypot(
      Number(code.getAttribute('x')) - C,
      Number(code.getAttribute('y')) - C,
    );
    expect(hourRadius).toBeGreaterThan(R - 22 * 1.15 - 20);
    expect(hourRadius).toBeLessThan(R);

    const rect = container.querySelector('.tf-map-badge rect')!;
    const text = container.querySelector('.tf-map-badge text')!;
    expect(rect.getAttribute('fill')).toBe('#FFFFFF');
    expect(rect.getAttribute('stroke')).toBe('#0D1530');
    expect(text.getAttribute('fill')).toBe('#0D1530');
    // Start screen: the code only, at R - 1.7 x code size.
    expect(text.textContent).toBe('EST');
  });

  it('result maps show "EST 10a" at 0.64R and the card variant has no ring or codes', () => {
    const { container } = setup({ variant: 'big' });
    const text = container.querySelector('.tf-map-badge text')!;
    expect(text.textContent).toBe('EST 10a');
    const rect = container.querySelector('.tf-map-badge rect')!;
    const badgeRadius = Math.hypot(
      Number(rect.getAttribute('x')) + Number(rect.getAttribute('width')) / 2 - C,
      Number(rect.getAttribute('y')) + Number(rect.getAttribute('height')) / 2 - C,
    );
    expect(badgeRadius).toBeCloseTo(R * 0.64, 0);

    cleanup();
    const card = setup({ variant: 'card' });
    expect(card.container.querySelectorAll('.tf-map-code')).toHaveLength(0);
    expect(card.container.querySelectorAll('.tf-map-hour-label')).toHaveLength(0);
  });

  it('the sky ring is desktop hero only; rim hours are the opt-in phone setting', () => {
    const { container } = setup();
    // r19-polish: the ring labels yield two neighbours to each wide marker pill,
    // so 24 hours draw 14 labels.
    expect(container.querySelectorAll('.tf-map-hour-label')).toHaveLength(14);
    expect(container.querySelectorAll('.tf-map-rim-hour')).toHaveLength(0);
    // r19-polish item 1: the desktop box is tight around the ring, not padded 112.
    expect(container.querySelector('svg')?.getAttribute('viewBox')).toBe('-80 -80 960 960');

    cleanup();
    // ADR-0020: "Hours around the map" is off by default, so the phone hero is
    // the round-16 screen: no rim labels and the larger viewBox.
    const bare = setup({ phone: true });
    expect(bare.container.querySelectorAll('.tf-map-rim-hour')).toHaveLength(0);
    expect(bare.container.querySelectorAll('.tf-map-hour-label')).toHaveLength(0);
    expect(bare.container.querySelector('svg')?.getAttribute('viewBox')).toBe(SIMPLE_VIEWBOX);

    cleanup();
    const phone = setup({ phone: true });
    setMapRimHours(true);
    phone.rerender(createElement(PolarMap, heroPhoneProps()));
    const rimLabels = [...phone.container.querySelectorAll('.tf-map-hour-label')];
    // Round 19 fix #1: the 12P label sits on the rim sun at this instant, so it
    // hides and the seven neighbours stay.
    expect(rimLabels).toHaveLength(7);
    expect(rimLabels.map((el) => el.textContent)).toEqual([
      '12A',
      '3A',
      '6A',
      '9A',
      '3P',
      '6P',
      '9P',
    ]);
    expect(phone.container.querySelector('.tf-map-rim-hours')?.getAttribute('pointer-events')).toBe(
      'none',
    );
    // With the labels back the box widens again so they are not clipped.
    expect(phone.container.querySelector('svg')?.getAttribute('viewBox')).toBe(RIM_VIEWBOX);

    cleanup();
    const big = setup({ variant: 'big' });
    expect(big.container.querySelectorAll('.tf-map-hour-label')).toHaveLength(0);
    expect(big.container.querySelector('svg')?.getAttribute('viewBox')).toBe(SIMPLE_VIEWBOX);

    cleanup();
    const bigPhone = setup({ variant: 'big', phone: true });
    expect(bigPhone.container.querySelectorAll('.tf-map-hour-label')).toHaveLength(0);
    expect(bigPhone.container.querySelector('svg')?.getAttribute('viewBox')).toBe(SIMPLE_VIEWBOX);

    cleanup();
    // The setting only reaches the phone hero: with it on, a result map and the
    // desktop hero still draw no rim hours.
    const bigOn = setup({ variant: 'big', phone: true });
    setMapRimHours(true);
    bigOn.rerender(createElement(PolarMap, heroPhoneProps({ variant: 'big' })));
    expect(bigOn.container.querySelectorAll('.tf-map-rim-hour')).toHaveLength(0);
    expect(bigOn.container.querySelector('svg')?.getAttribute('viewBox')).toBe(SIMPLE_VIEWBOX);
  });

  /** ADR-0020: the setting redraws the phone hero in place, with no remount. */
  it('toggles the phone rim hours and the disc size live with the setting', () => {
    const { container, rerender } = render(createElement(PolarMap, heroPhoneProps()));
    expect(container.querySelectorAll('.tf-map-rim-hour')).toHaveLength(0);
    expect(container.querySelector('svg')?.getAttribute('viewBox')).toBe(SIMPLE_VIEWBOX);

    setMapRimHours(true);
    rerender(createElement(PolarMap, heroPhoneProps()));
    expect(container.querySelectorAll('.tf-map-rim-hour')).toHaveLength(7);
    expect(container.querySelector('svg')?.getAttribute('viewBox')).toBe(RIM_VIEWBOX);

    setMapRimHours(false);
    rerender(createElement(PolarMap, heroPhoneProps()));
    expect(container.querySelectorAll('.tf-map-rim-hour')).toHaveLength(0);
    expect(container.querySelector('svg')?.getAttribute('viewBox')).toBe(SIMPLE_VIEWBOX);
  });

  /**
   * r19-polish item 1: the desktop hero box is as tight as the ring allows, and
   * still swallows the widest marker pill ('7 AM morning', 234 map units on the
   * band) when it points due east — the one instant at which it reaches the box
   * edge. The extent itself is SkyRingLayer's promise (see its own test).
   */
  it('keeps the widest sky-ring marker pill inside the tight desktop viewBox', () => {
    // UTC hour 1 puts the 7 AM pill due east (longitude (7 - 1) * 15 = 90).
    const { container } = setup({ instantMs: Date.UTC(2026, 11, 7, 1, 0, 0) });
    const vb = (container.querySelector('svg')?.getAttribute('viewBox') ?? '').split(' ');
    const [minX = 0, minY = 0, width = 0, height = 0] = vb.map(Number);
    expect(minX).toBe(-80);
    expect(minY).toBe(-80);
    expect(width).toBe(960);
    expect(height).toBe(960);

    const pillText = [...container.querySelectorAll('svg text')].find(
      (el) => el.textContent === '7 AM morning',
    );
    expect(pillText).toBeDefined();
    const pill = pillText!.closest('g')!.querySelector('rect')!;
    // +1 for half of the pill's 2-unit stroke.
    const inkRight = Number(pill.getAttribute('x')) + Number(pill.getAttribute('width')) + 1;
    expect(inkRight).toBeLessThanOrEqual(minX + width);
    // Tight, not sloppy: the old 1024 box left 48 units of dead padding here.
    expect(minX + width - inkRight).toBeLessThan(10);
  });

  /** r19-polish item 2: the desktop one screen labels added zones like the phone. */
  it('draws timed added-zone pills on the desktop hero, ring and all', () => {
    const { container } = setup({
      timedBadges: true,
      added: [{ id: 'est', offsetMinutes: -300, code: 'EST', badge: 'EST 10:00a' }],
    });

    // The sky ring is still the desktop map chrome (ADR-0019 item 1).
    expect(container.querySelectorAll('.tf-map-hour-label').length).toBeGreaterThan(0);

    const text = container.querySelector('.tf-map-badge text')!;
    const rect = container.querySelector('.tf-map-badge rect')!;
    expect(text.textContent).toBe('EST 10:00a');
    // Same place and same fixed width as the phone: sized for "CODE 12:45p".
    const radius = Math.hypot(
      Number(rect.getAttribute('x')) + Number(rect.getAttribute('width')) / 2 - C,
      Number(rect.getAttribute('y')) + Number(rect.getAttribute('height')) / 2 - C,
    );
    expect(radius).toBeCloseTo(R * 0.64, 0);
    expect(Number(rect.getAttribute('width'))).toBeCloseTo((18 + 10 * 8.6) * (28 / 15), 1);
    // The desktop disc is drawn at ~480 px from a 960 unit box: 28 units is the
    // same share of the map the phone's 22.8 units in its 784 unit box come to,
    // and it clears 11 px at 1280x800 as well as at 1440x900.
    expect(Number(text.getAttribute('font-size'))).toBeGreaterThanOrEqual(27);
  });

  it('moves desktop and phone rim hour labels continuously with instantMs and mirrors on south pole', () => {
    const t1 = Date.parse('2026-12-09T02:30:00Z');
    const t2 = Date.parse('2026-12-09T05:30:00Z');

    const findLabel = (root: HTMLElement, text: string) =>
      [...root.querySelectorAll('.tf-map-hour-label')].find((el) => el.textContent === text);

    // Phone hero (ADR-0020: the rim hours are opt-in): 3A moves when instantMs
    // shifts by 3 hours, and mirrors on south pole. (Round 19 fix #1: 12P hides
    // under the rim sun, so 3A tracks the motion.)
    setMapRimHours(true);
    const phone = setup({ phone: true, instantMs: t1 });
    const p1 = findLabel(phone.container, '3A')!;
    const x1 = Number(p1.getAttribute('x'));
    const y1 = Number(p1.getAttribute('y'));

    phone.rerender(
      createElement(PolarMap, {
        instantMs: t2,
        slices,
        added,
        night: 'faint',
        variant: 'hero',
        phone: true,
        onPick: phone.onPick,
        onRemove: phone.onRemove,
        label: 'World map seen from above the North Pole.',
      }),
    );
    const p2 = findLabel(phone.container, '3A')!;
    expect(Number(p2.getAttribute('x'))).not.toBeCloseTo(x1, 0);
    expect(Number(p2.getAttribute('y'))).not.toBeCloseTo(y1, 0);

    setMapPole('south');
    phone.rerender(
      createElement(PolarMap, {
        instantMs: t1,
        slices,
        added,
        night: 'faint',
        variant: 'hero',
        phone: true,
        onPick: phone.onPick,
        onRemove: phone.onRemove,
        label: 'World map seen from above the North Pole.',
      }),
    );
    const pSouth = findLabel(phone.container, '3A')!;
    expect(Number(pSouth.getAttribute('y'))).toBeCloseTo(y1, 1);
    expect(Number(pSouth.getAttribute('x'))).toBeCloseTo(2 * C - x1, 1);

    // Desktop hero: labels sit at continuous positions at t1 (02:30Z) and move at t2 (05:30Z).
    cleanup();
    resetMapSettings();
    const desktop = setup({ phone: false, instantMs: t1 });
    const d1 = findLabel(desktop.container, '1p')!;
    const dx1 = Number(d1.getAttribute('x'));
    desktop.rerender(
      createElement(PolarMap, {
        instantMs: t2,
        slices,
        added,
        night: 'faint',
        variant: 'hero',
        phone: false,
        onPick: desktop.onPick,
        onRemove: desktop.onRemove,
        label: 'World map seen from above the North Pole.',
      }),
    );
    const d2 = findLabel(desktop.container, '1p')!;
    expect(Number(d2.getAttribute('x'))).not.toBeCloseTo(dx1, 0);
  });

  it('old stored skyRing/labelTone settings are ignored and pole survives', () => {
    localStorage.setItem(
      'time-finder-map-settings',
      JSON.stringify({ skyRing: false, labelTone: 'black', pole: 'south' }),
    );
    const { container } = setup();
    expect(container.querySelector('svg')?.getAttribute('aria-label')).toContain('South Pole');
    // Reading never rewrites; the next write stores only what ADR-0020 keeps.
    setMapPole('north');
    expect(JSON.parse(localStorage.getItem('time-finder-map-settings') ?? '{}')).toEqual({
      pole: 'north',
      rimHours: false,
    });
  });

  it('renders slice codes and added chips above the highlight layers', () => {
    const { container } = setup();
    const svgKids = [...container.querySelectorAll('svg > g')];
    const indexOf = (selector: string): number =>
      svgKids.findIndex((el) => el.matches(selector) || el.querySelector(selector) !== null);
    const codeIdx = indexOf('.tf-map-code');
    const badgeIdx = indexOf('.tf-map-badge');
    const wedgeIdx = indexOf('.tf-map-added-wedge');
    expect(wedgeIdx).toBeGreaterThanOrEqual(0);
    expect(codeIdx).toBeGreaterThan(wedgeIdx);
    expect(badgeIdx).toBeGreaterThan(wedgeIdx);

    // The probe highlight also stays below the codes.
    stubGeometry(container);
    const svg = container.querySelector('svg')!;
    fireEvent.pointerMove(svg, { pointerType: 'mouse', ...atLon(15) });
    const svgKidsAfterProbe = [...container.querySelectorAll('svg > g')];
    const hoverIdx = svgKidsAfterProbe.findIndex(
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

describe('PolarMap south pole (ADR-0014)', () => {
  it('the stored pole setting draws the south land and renames the label', () => {
    setMapPole('south');
    const { container } = setup();
    const svg = container.querySelector('svg');
    expect(svg?.getAttribute('aria-label')).toContain('South Pole');
    expect(svg?.getAttribute('aria-label')).not.toContain('North Pole');
    expect(container.querySelector('.tf-map-land')?.getAttribute('d')).toBe(landPolarSouth.land);
  });

  it('defaults to the north view, including for values stored before ADR-0014', () => {
    localStorage.setItem('time-finder-map-settings', JSON.stringify({ pole: 'north' }));
    const { container } = setup();
    expect(container.querySelector('svg')?.getAttribute('aria-label')).toContain('North Pole');
    expect(container.querySelector('.tf-map-land')?.getAttribute('d')).not.toBe(
      landPolarSouth.land,
    );
  });

  /**
   * Regression for the stale-memo bug: switching the pole setting must
   * redraw every layer in the same render. The slice codes, hit buttons and
   * added badges must land inside the angular range (centre +/- 7.5 deg) of
   * their own slice's wedge in the south projection -- not stay at their
   * north-pole positions.
   */
  it('rerendering with pole south moves codes, hit buttons and badges onto the mirrored wedges', () => {
    const HALF_SLICE_DEG = 7.5;
    const angleDeg = (x: number, y: number): number => (Math.atan2(y - C, x - C) * 180) / Math.PI;
    const angularDistance = (a: number, b: number): number => {
      const diff = Math.abs(a - b) % 360;
      return diff > 180 ? 360 - diff : diff;
    };
    /** Circular mean of screen angles, so wedges crossing +/-180 deg work. */
    const meanAngleDeg = (points: readonly [number, number][]): number => {
      let sx = 0;
      let sy = 0;
      for (const [x, y] of points) {
        const a = Math.atan2(y - C, x - C);
        sx += Math.cos(a);
        sy += Math.sin(a);
      }
      return (Math.atan2(sy, sx) * 180) / Math.PI;
    };
    const pathCorners = (d: string): [number, number][] => {
      const pts: [number, number][] = [];
      const re = /[ML]([-\d.]+)[ ,]([-\d.]+)/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(d)) !== null) pts.push([Number(m[1]), Number(m[2])]);
      return pts;
    };
    const centreAngleDeg = (offsetMinutes: number): number =>
      (midRad(offsetToLon(offsetMinutes), true) * 180) / Math.PI;

    const props = {
      instantMs: Date.UTC(2026, 11, 7, 15, 0, 0),
      slices,
      added,
      night: 'faint' as const,
      variant: 'hero' as const,
      onPick: vi.fn(),
      onRemove: vi.fn(),
      label: 'World map seen from above the North Pole.',
    } satisfies PolarMapProps;

    const { container, rerender } = render(createElement(PolarMap, props));
    const northTintD = container.querySelector('.tf-slice')?.getAttribute('d');

    // Same render tree, new setting: no remount, just rerender.
    setMapPole('south');
    rerender(createElement(PolarMap, props));

    // The ocean tint wedges themselves must be the south projection.
    expect(container.querySelector('.tf-slice')?.getAttribute('d')).not.toBe(northTintD);

    // Slice codes: every visible code sits in its own wedge's angular range.
    const codes = [...container.querySelectorAll('.tf-map-code')];
    // JST, GMT, CET and PKT/BST show; EST is added (hidden) and IST is a
    // half-hour slot, labelled on the gutter between PKT and BST.
    expect(codes.map((el) => el.textContent).sort()).toEqual([
      'BST',
      'CET',
      'GMT',
      'IST',
      'JST',
      'PKT',
    ]);
    for (const el of codes) {
      const slice = slices.find((s) => s.code === el.textContent);
      expect(slice, `code ${el.textContent} maps to a slice`).toBeDefined();
      const angle = angleDeg(Number(el.getAttribute('x')), Number(el.getAttribute('y')));
      expect(
        angularDistance(angle, centreAngleDeg(slice!.offsetMinutes)),
        `${el.textContent} label angle ${angle.toFixed(1)} vs wedge centre`,
      ).toBeLessThanOrEqual(HALF_SLICE_DEG);
    }

    // Hit buttons: the wedge path corners average onto the centre angle.
    const buttons = [...container.querySelectorAll('.tf-map-slice-btn')];
    expect(buttons).toHaveLength(7);
    for (const btn of buttons) {
      const label = btn.getAttribute('aria-label') ?? '';
      const code = label.match(/^(?:Add )?([A-Z]+) ·/)?.[1];
      const slice = slices.find((s) => s.code === code);
      expect(slice, `button "${label}" maps to a slice`).toBeDefined();
      const hitPath = btn.querySelector('path')!;
      const angle = meanAngleDeg(pathCorners(hitPath.getAttribute('d') ?? ''));
      expect(
        angularDistance(angle, centreAngleDeg(slice!.offsetMinutes)),
        `${code} hit wedge angle ${angle.toFixed(1)} vs centre`,
      ).toBeLessThanOrEqual(HALF_SLICE_DEG);
    }

    // Added badges: the EST chip sits on the EST wedge.
    const badges = [...container.querySelectorAll('.tf-map-badge rect')];
    expect(badges).toHaveLength(1);
    const rect = badges[0]!;
    const bx = Number(rect.getAttribute('x')) + Number(rect.getAttribute('width')) / 2;
    const by = Number(rect.getAttribute('y')) + Number(rect.getAttribute('height')) / 2;
    expect(
      angularDistance(angleDeg(bx, by), centreAngleDeg(-300)),
      'EST badge angle vs wedge centre',
    ).toBeLessThanOrEqual(HALF_SLICE_DEG);
  });
});

/**
 * Live-site regression: a path whose `d` starts `ML…` is rejected by the
 * browser with "Expected number" and the shape is never drawn (the night
 * bands vanished that way). Every `d` the map renders must start with `M`
 * followed by a number and must never put two command letters together.
 */
describe('every rendered path is valid SVG path data', () => {
  const instantMs = Date.parse('2026-12-09T02:00:00Z');

  const variants = [
    { variant: 'hero', phone: false },
    { variant: 'hero', phone: true },
    { variant: 'card', phone: false },
    { variant: 'big', phone: false },
    { variant: 'banner', phone: true },
  ] as const;

  /** Static markup for one pole/variant/phone combination. */
  function markupFor(pole: 'north' | 'south', options: (typeof variants)[number]): string {
    const props = {
      instantMs,
      slices,
      added,
      night: 'faint' as const,
      label: 'World map.',
      ...options,
    } as PolarMapProps;
    if (pole === 'north') {
      // Server render: the pole always reads north on the server snapshot.
      return renderToStaticMarkup(createElement(PolarMap, props));
    }
    setMapPole('south');
    const { container } = render(createElement(PolarMap, props));
    return container.innerHTML;
  }

  it('starts every d with M<number> and never joins two command letters', () => {
    let checked = 0;
    for (const pole of ['north', 'south'] as const) {
      for (const options of variants) {
        const html = markupFor(pole, options);
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const paths = [...doc.querySelectorAll('path')];
        expect(paths.length, `${pole} ${options.variant} draws paths`).toBeGreaterThan(0);
        for (const path of paths) {
          const d = path.getAttribute('d') ?? '';
          const where = `${pole} pole, ${options.variant}${options.phone ? ' phone' : ''}`;
          expect(d, `${where}: d starts with M then a number`).toMatch(/^M-?\d/);
          expect(d, `${where}: no ML`).not.toMatch(/M[A-Za-z]/);
          expect(d, `${where}: no letter right after L`).not.toMatch(/L[A-Za-z]/);
        }
        checked += paths.length;
      }
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('draws the night bands at 2026-12-09T02:00Z on both poles', () => {
    for (const pole of ['north', 'south'] as const) {
      const html = markupFor(pole, variants[0]!);
      const night = [...html.matchAll(/class="tf-map-night tf-map-night-\d"/g)].length;
      expect(night, `${pole} pole night bands`).toBeGreaterThan(0);
    }
  });
});

describe('RimSunLayer and Etc/GMT fallback display (round 16)', () => {
  it('draws the rim sun near lon 0 at noon UTC and moves it with time', () => {
    const noonUtc = Date.parse('2026-12-07T12:00:00Z');
    const noonMap = setup({ variant: 'hero', instantMs: noonUtc });
    const sunGroup = noonMap.container.querySelector('.tf-map-rim-sun');
    expect(sunGroup).not.toBeNull();
    const lon = Number(sunGroup!.getAttribute('data-subsolar-lon'));
    expect(Math.abs(lon)).toBeLessThan(5);
    const circle = sunGroup!.querySelector('.tf-map-sun-body')!;
    const cx = Number(circle.getAttribute('cx'));
    const cy = Number(circle.getAttribute('cy'));
    // lon ~ 0 points down: x near C (400), y near C + R + 4 (734)
    expect(Math.abs(cx - C)).toBeLessThan(30);
    expect(cy).toBeGreaterThan(C + R - 2);

    // 6 hours later (18:00 UTC), subsolar longitude is near -90 deg (left side of disc).
    const laterMap = setup({
      variant: 'hero',
      instantMs: Date.parse('2026-12-07T18:00:00Z'),
    });
    const laterCircle = laterMap.container.querySelector('.tf-map-sun-body')!;
    expect(Number(laterCircle.getAttribute('cx'))).toBeLessThan(C - R + 30);

    // Banner variant omits the rim sun.
    const banner = setup({ variant: 'banner', phone: true, instantMs: noonUtc });
    expect(banner.container.querySelector('.tf-map-rim-sun')).toBeNull();
  });

  it('draws the fallback slice code the model gives (UTC−9) and renders timed badges with fixed width', () => {
    // ADR-0019: `model/map.ts` spells fallback slices 'UTC−9' / 'UTC' itself, so
    // the layer no longer rewrites `Etc/GMT…` zones at draw time.
    const slicesWithEtc: MapSlice[] = [
      ...slices,
      {
        offsetMinutes: -540,
        code: 'UTC\u22129',
        name: 'UTC\u22129',
        timeLabel: '6:00 AM',
        zone: 'Etc/GMT+9',
      },
    ];
    const timedAdded: MapAdded[] = [
      { id: 'ny', offsetMinutes: -300, badge: 'EST 10:00a', code: 'EST' },
      { id: 'ny2', offsetMinutes: -300, badge: 'EST 7:00a', code: 'EST' },
    ];
    const { container } = setup({
      variant: 'hero',
      phone: true,
      timedBadges: true,
      slices: slicesWithEtc,
      added: timedAdded,
    });
    const codes = [...container.querySelectorAll('.tf-map-code')].map((el) => el.textContent);
    expect(codes).toContain('UTC\u22129');
    expect(codes).not.toContain('\u22129');
    const rects = [...container.querySelectorAll('.tf-map-badge rect')];
    expect(rects).toHaveLength(2);
    expect(rects[0]!.getAttribute('width')).toBe(rects[1]!.getAttribute('width'));
  });
});
