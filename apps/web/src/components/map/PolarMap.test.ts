// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { subsolarPoint } from '@time-finder/geo';

import { C, FINAL_VIEWBOX, pt, R } from './geometry';
import { resetMapSettings, setMapPole } from './mapSettings';
import {
  HINT_GONE_KEY,
  MAP_HINT_FEW,
  MAP_HINT_MANY,
  PolarMap,
  type MapAdded,
  type MapSlice,
  type PolarMapProps,
} from './PolarMap';
import landPolarSouth from './land-polar-south.json';

afterEach(() => {
  cleanup();
  resetMapSettings();
  localStorage.clear();
  vi.useRealTimers();
});

const slices: MapSlice[] = [
  { offsetMinutes: 540, code: 'JST', name: 'Japan', timeLabel: '12:00 am', zone: 'Asia/Tokyo' },
  {
    offsetMinutes: -300,
    code: 'EST',
    name: 'Eastern',
    timeLabel: '10:00 am',
    zone: 'America/New_York',
  },
  { offsetMinutes: 0, code: 'GMT', name: 'UK', timeLabel: '3:00 pm', zone: 'Europe/London' },
  {
    offsetMinutes: 60,
    code: 'CET',
    name: 'Central Europe',
    timeLabel: '4:00 pm',
    zone: 'Europe/Berlin',
  },
  { offsetMinutes: 300, code: 'PKT', name: 'Pakistan', timeLabel: '8:00 pm', zone: 'Asia/Karachi' },
  { offsetMinutes: 360, code: 'BST', name: 'Bangladesh', timeLabel: '9:00 pm', zone: 'Asia/Dhaka' },
  // Round 10 fix #1: India is a half-hour slot, pickable like any other.
  { offsetMinutes: 330, code: 'IST', name: 'India', timeLabel: '8:30 pm', zone: 'Asia/Kolkata' },
];

const added: MapAdded[] = [{ id: 'est', offsetMinutes: -300, badge: 'EST 10:00 am' }];

const LABELS = {
  estAdded: 'EST · Eastern · 10:00 am, added',
  gmt: 'Add GMT · UK · 3:00 pm',
  cet: 'Add CET · Central Europe · 4:00 pm',
  jst: 'Add JST · Japan · 12:00 am',
  ist: 'Add IST · India · 8:30 pm',
};

/** Offset order the keyboard walks (UTC−11 … UTC+12, half-hour slots included). */
const ORDER = [-300, 0, 60, 300, 330, 360, 540];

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
  const status = (): HTMLElement => screen.getByTestId('map-tap-status');
  return { ...utils, onPick, onRemove, byLabel, byOffset, status };
}

/**
 * jsdom has no layout: give the SVG a 1:1 box on the final disc viewBox so
 * `clientToSvg` maps client pixels onto map units offset by the viewBox min
 * (10,10). Then a pointer can be placed by angle, which is what the probe
 * and the sun drag resolve from.
 */
function stubGeometry(container: HTMLElement, size = 780): void {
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
  container.querySelector('svg')!.getBoundingClientRect = () => rect(size, size);
  container.getBoundingClientRect = () => rect(size, size);
}

/** Client point over the disc at a longitude (degrees east) and radius. */
function atLon(lon: number, radius = 200): { clientX: number; clientY: number } {
  const [x, y] = pt(lon, radius);
  // viewBox '10 10 780 780' at 1:1 scale.
  return { clientX: x - 10, clientY: y - 10 };
}

/** A tap: pointer down and up on the same point. */
function tap(
  element: Element,
  point: { clientX: number; clientY: number } = { clientX: 120, clientY: 120 },
): void {
  fireEvent.pointerDown(element, { pointerType: 'touch', ...point });
  fireEvent.pointerUp(element, { pointerType: 'touch', ...point });
}

/** Advance fake timers inside act() so pending state updates flush. */
function tick(ms: number): void {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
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
    expect(tabStop().getAttribute('aria-label')).toBe('Add PKT · Pakistan · 8:00 pm');
    // The half-hour slot is reachable from the keyboard (fix #1).
    fireEvent.keyDown(tabStop(), { key: 'ArrowRight' });
    expect(tabStop().getAttribute('aria-label')).toBe(LABELS.ist);
    fireEvent.keyDown(tabStop(), { key: 'ArrowRight' });
    expect(tabStop().getAttribute('aria-label')).toBe('Add BST · Bangladesh · 9:00 pm');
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

  it('keyboard focus probes the slice and names it in the status line at once', () => {
    const { container, byLabel } = setup();
    expect(container.querySelector('.tf-map-hover')).toBeNull();

    fireEvent.keyDown(byLabel(LABELS.estAdded), { key: 'ArrowRight' }); // focus GMT

    expect(container.querySelector('.tf-map-hover')).not.toBeNull();
    expect(screen.getByTestId('map-tap-status').textContent).toBe('GMT · UK · UTC+0');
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
    tap(svg, { clientX: 5, clientY: 5 });
    expect(onPick).not.toHaveBeenCalled();
    expect(screen.queryByTestId('phone-tap-card')).toBeNull();
    expect(container.querySelector('.tf-tapcard')).toBeNull();
  });

  it('without onPick the map is a plain image with no tab stops', () => {
    const { container } = setup({ onPick: undefined });
    expect(container.querySelector('svg')?.getAttribute('role')).toBe('img');
    expect(container.querySelector('[role="button"]')).toBeNull();
    // The sun keeps its slider role only when it can be dragged.
    expect(container.querySelector('.tf-map-rim-sun')?.getAttribute('role')).toBeNull();
  });
});

describe('final design map chrome (ADR-0022 item 3)', () => {
  it('uses one viewBox for the phone and the desktop hero, with room for the sun', () => {
    const { container } = setup();
    expect(container.querySelector('svg')?.getAttribute('viewBox')).toBe(FINAL_VIEWBOX);
    cleanup();
    const phone = setup({ phone: true });
    expect(phone.container.querySelector('svg')?.getAttribute('viewBox')).toBe(FINAL_VIEWBOX);
  });

  it('draws no night shading, no rim hours and no sky ring, on phone or desktop', () => {
    for (const phone of [false, true]) {
      const { container } = setup({ phone });
      expect(container.querySelector('.tf-map-night')).toBeNull();
      expect(container.querySelectorAll('.tf-map-rim-hour')).toHaveLength(0);
      expect(container.querySelectorAll('.tf-map-hour-label')).toHaveLength(0);
      cleanup();
    }
  });

  it('has no desktop hover tooltip: moving the mouse without a press does nothing', () => {
    const { container, status } = setup({ phone: false });
    stubGeometry(container);
    const svg = container.querySelector('svg')!;
    fireEvent.pointerMove(svg, { pointerType: 'mouse', ...atLon(15) });
    expect(container.querySelector('.tf-map-tip')).toBeNull();
    expect(container.querySelector('.tf-map-hover')).toBeNull();
    expect(status().textContent).toBe(MAP_HINT_FEW); // added.length is 1
  });

  it('on the desktop a mouse press probes and the click toggles like touch', () => {
    vi.useFakeTimers();
    const { container, onPick, status } = setup({ phone: false });
    stubGeometry(container);
    const svg = container.querySelector('svg')!;
    fireEvent.pointerDown(svg, { pointerType: 'mouse', ...atLon(15) });
    expect(container.querySelector('.tf-map-hover')).not.toBeNull();
    // A quick click never flashes the name.
    fireEvent.pointerUp(svg, { pointerType: 'mouse', ...atLon(15) });
    expect(onPick).toHaveBeenCalledWith(60);
    expect(status().textContent).toBe('Added CET · Central Europe · UTC+1');
  });

  it('renders slice codes, badges and the probe below the sun in layer order', () => {
    const { container } = setup();
    const svgKids = [...container.querySelectorAll('svg > g')];
    const indexOf = (selector: string): number =>
      svgKids.findIndex((el) => el.matches(selector) || el.querySelector(selector) !== null);
    const codeIdx = indexOf('.tf-map-code');
    const badgeIdx = indexOf('.tf-map-badge');
    const wedgeIdx = indexOf('.tf-map-added-wedge');
    const sunIdx = indexOf('.tf-map-rim-sun');
    expect(wedgeIdx).toBeGreaterThanOrEqual(0);
    expect(codeIdx).toBeGreaterThan(wedgeIdx);
    expect(badgeIdx).toBeGreaterThan(wedgeIdx);
    expect(sunIdx).toBeGreaterThan(badgeIdx);

    // The probe highlight also stays below the codes and the sun.
    stubGeometry(container);
    const svg = container.querySelector('svg')!;
    fireEvent.pointerDown(svg, { pointerType: 'touch', ...atLon(15) });
    const svgKidsAfterProbe = [...container.querySelectorAll('svg > g')];
    const indexOfAfter = (selector: string): number =>
      svgKidsAfterProbe.findIndex(
        (el) => el.matches(selector) || el.querySelector(selector) !== null,
      );
    const hoverIdx = indexOfAfter('.tf-map-hover');
    expect(hoverIdx).toBeGreaterThanOrEqual(0);
    expect(indexOfAfter('.tf-map-code')).toBeGreaterThan(hoverIdx);
    expect(indexOfAfter('.tf-map-badge')).toBeGreaterThan(hoverIdx);
    expect(indexOfAfter('.tf-map-rim-sun')).toBeGreaterThan(hoverIdx);
  });
});

describe('the sun (README item 9)', () => {
  it('is a disc of radius 13 at R + 30 with eight rays and a grab circle', () => {
    const { container } = setup();
    const sun = container.querySelector('.tf-map-rim-sun')!;
    expect(sun).not.toBeNull();
    const disc = sun.querySelector('.tf-map-sun-body')!;
    expect(Number(disc.getAttribute('r'))).toBe(13);
    expect(Number(disc.getAttribute('cx'))).toBe(C);
    expect(Number(disc.getAttribute('cy'))).toBe(C + R + 30);
    expect(disc.getAttribute('fill')).toBe('#F3D27C');
    expect(Number(disc.getAttribute('stroke-width'))).toBe(4);
    const rays = [...sun.querySelectorAll('line')];
    expect(rays).toHaveLength(8);
    for (const ray of rays) {
      expect(ray.getAttribute('stroke-width')).toBe('4');
      expect(ray.getAttribute('stroke-linecap')).toBe('round');
      const x1 = Number(ray.getAttribute('x1'));
      const y1 = Number(ray.getAttribute('y1'));
      const x2 = Number(ray.getAttribute('x2'));
      const y2 = Number(ray.getAttribute('y2'));
      expect(Math.hypot(x2 - x1, y2 - y1)).toBeCloseTo(6, 0); // 18 -> 24, f1-rounded
    }
    const hit = [...sun.querySelectorAll('circle')].find(
      (c) => c.getAttribute('fill') === 'transparent',
    );
    expect(Number(hit!.getAttribute('r'))).toBe(34);
  });

  it('sits at the subsolar longitude: drawn down, turned by the transform attribute', () => {
    const instantMs = Date.parse('2026-12-07T12:00:00Z');
    const { container } = setup({ instantMs });
    const sun = container.querySelector('.tf-map-rim-sun')!;
    const lon = Number(sun.getAttribute('data-subsolar-lon'));
    expect(Math.abs(lon)).toBeLessThan(6); // around noon UTC the sun is near lon 0
    // The follower writes the SVG transform attribute about the centre (400, 400).
    const transform = sun.getAttribute('transform') ?? '';
    expect(transform).toMatch(/rotate\(-?[\d.]+ 400 400\)/);
    const angle = Number(/rotate\((-?[\d.]+) 400 400\)/.exec(transform)![1]);
    expect(angle).toBeCloseTo(-lon, 1);

    // Six hours later the subsolar longitude is near 90°W: the sun has quartered.
    cleanup();
    const later = setup({ instantMs: Date.parse('2026-12-07T18:00:00Z') });
    const laterSun = later.container.querySelector('.tf-map-rim-sun')!;
    const laterLon = Number(laterSun.getAttribute('data-subsolar-lon'));
    expect(laterLon).toBeLessThan(-80);
    expect(
      Number(/rotate\((-?[\d.]+) 400 400\)/.exec(laterSun.getAttribute('transform')!)![1]),
    ).toBeCloseTo(-laterLon, 1);
  });

  it('unwraps across the seam: rerendering keeps the rotation continuous, no remount', () => {
    const t1 = Date.parse('2026-12-07T00:15:00Z'); // subsolar near -176°
    const { container, rerender } = setup({ instantMs: t1 });
    const first = Number(
      /rotate\((-?[\d.]+) 400 400\)/.exec(
        container.querySelector('.tf-map-rim-sun')!.getAttribute('transform')!,
      )![1],
    );
    rerender(createElement(PolarMap, baseProps({ instantMs: Date.parse('2026-12-07T00:30:00Z') })));
    const second = Number(
      /rotate\((-?[\d.]+) 400 400\)/.exec(
        container.querySelector('.tf-map-rim-sun')!.getAttribute('transform')!,
      )![1],
    );
    // 15 minutes moves the sun ~3.75°; an unwrapped step of ~4° (not ~356°).
    expect(Math.abs(second - first)).toBeLessThan(10);
  });

  it('is drawn on the card map too, not on the results banner', () => {
    const { container } = setup({ variant: 'card' });
    expect(container.querySelector('.tf-map-rim-sun')).not.toBeNull();
    cleanup();
    const banner = setup({ variant: 'banner', phone: true });
    expect(banner.container.querySelector('.tf-map-rim-sun')).toBeNull();
  });

  it('is a slider while draggable, and its press does not probe a slice', () => {
    const onSunDrag = vi.fn();
    const { container, onPick } = setup({ onSunDrag });
    stubGeometry(container);
    const sun = container.querySelector('.tf-map-rim-sun')!;
    expect(sun.getAttribute('role')).toBe('slider');
    expect(sun.getAttribute('aria-label')).toBe('Drag the sun to change the time');

    // Press on the sun itself (lon 0, straight down, at the sun's radius).
    const [x, y] = pt(0, R + 30);
    fireEvent.pointerDown(sun, {
      pointerId: 1,
      pointerType: 'touch',
      clientX: x - 10,
      clientY: y - 10,
    });
    expect(onPick).not.toHaveBeenCalled();
    expect(container.querySelector('.tf-map-hover')).toBeNull(); // no slice probe started
    fireEvent.pointerUp(sun, {
      pointerId: 1,
      pointerType: 'touch',
      clientX: x - 10,
      clientY: y - 10,
    });
  });

  it('dragging the sun east moves the meeting time earlier, snapped to 15 minutes', () => {
    vi.useFakeTimers();
    const instantMs = Date.UTC(2026, 11, 7, 15, 0, 0);
    const onSunDrag = vi.fn();
    const { container } = setup({ instantMs, onSunDrag });
    stubGeometry(container);
    const sun = container.querySelector('.tf-map-rim-sun')!;
    const baseLon = subsolarPoint(instantMs).lon;
    expect(baseLon).toBeLessThan(-40); // 15:00Z on 7 Dec: noon is around 45°W

    // Press where the sun is, then slide 15° east of it.
    fireEvent.pointerDown(sun, { pointerId: 1, pointerType: 'touch', ...lonPoint(baseLon) });
    fireEvent.pointerMove(sun, { pointerId: 1, pointerType: 'touch', ...lonPoint(baseLon + 15) });
    fireEvent.pointerUp(sun, { pointerId: 1, pointerType: 'touch', ...lonPoint(baseLon + 15) });

    expect(onSunDrag).toHaveBeenCalled();
    const last = onSunDrag.mock.calls.at(-1)![0] as number;
    expect(last % 900_000).toBe(0); // snapped to the 15-minute grid
    // One hour of longitude ≈ one hour of time, and it was a tiny drag.
    expect(Math.abs((instantMs - last) / 3_600_000)).toBeLessThan(2);
    expect(last).toBeLessThan(instantMs); // east = earlier
  });

  it('class "dragging" turns the glide off while the sun is held', () => {
    const instantMs = Date.UTC(2026, 11, 7, 15, 0, 0);
    const onSunDrag = vi.fn();
    const { container } = setup({ instantMs, onSunDrag });
    stubGeometry(container);
    const sun = container.querySelector('.tf-map-rim-sun')!;
    const baseLon = subsolarPoint(instantMs).lon;
    fireEvent.pointerDown(sun, { pointerId: 1, pointerType: 'touch', ...lonPoint(baseLon) });
    expect(sun.getAttribute('class')).toContain('dragging');
    fireEvent.pointerUp(sun, { pointerId: 1, pointerType: 'touch', ...lonPoint(baseLon) });
    expect(sun.getAttribute('class')).not.toContain('dragging');
  });
});

/** Client point at the sun's distance for a longitude (1:1 viewBox box). */
function lonPoint(lon: number): { clientX: number; clientY: number } {
  const [x, y] = pt(lon, R + 30);
  return { clientX: x - 10, clientY: y - 10 };
}

function baseProps(overrides: Partial<PolarMapProps> = {}): PolarMapProps {
  return {
    instantMs: Date.UTC(2026, 11, 7, 15, 0, 0),
    slices,
    added,
    variant: 'hero',
    onPick: vi.fn(),
    onRemove: vi.fn(),
    label: 'World map seen from above the North Pole.',
    ...overrides,
  } as PolarMapProps;
}

describe('calmer taps and the status line (README item 14)', () => {
  it('a quick tap never flashes the name: hold 250 ms and it appears', () => {
    vi.useFakeTimers();
    const { container, status } = setup();
    stubGeometry(container);
    const svg = container.querySelector('svg')!;
    fireEvent.pointerDown(svg, { pointerType: 'touch', ...atLon(75) }); // PKT
    // The probe highlight shows at once…
    expect(container.querySelector('.tf-map-hover')).not.toBeNull();
    // …but the name does not.
    expect(status().textContent).toBe(MAP_HINT_FEW);
    tick(249);
    expect(status().textContent).toBe(MAP_HINT_FEW);
    tick(1);
    expect(status().textContent).toBe('PKT · Pakistan · UTC+5');
  });

  it('moving to another slice names it without waiting out the hold', () => {
    vi.useFakeTimers();
    const { container, status } = setup();
    stubGeometry(container);
    const svg = container.querySelector('svg')!;
    fireEvent.pointerDown(svg, { pointerType: 'touch', ...atLon(75) }); // PKT
    expect(status().textContent).toBe(MAP_HINT_FEW);
    // Still inside the first hold window, slide onto IST's ±12-minute window.
    fireEvent.pointerMove(svg, { pointerType: 'touch', ...atLon(80) });
    expect(status().textContent).toBe('IST · India · UTC+5:30');
  });

  it('added and removed messages, then the line empties once the hint is gone', () => {
    vi.useFakeTimers();
    const { container, status } = setup();
    stubGeometry(container);
    const svg = container.querySelector('svg')!;
    expect(status().textContent).toBe(MAP_HINT_FEW);

    // Add GMT by tap-and-release (a quick tap: no name flash before the message).
    fireEvent.pointerDown(svg, { pointerType: 'touch', ...atLon(0) });
    fireEvent.pointerUp(svg, { pointerType: 'touch', ...atLon(0) });
    expect(status().textContent).toBe('Added GMT · UK · UTC+0');
    expect(status().getAttribute('class')).toContain('tf-map-status--message');
    expect(localStorage.getItem(HINT_GONE_KEY)).toBe('1');

    tick(1999);
    expect(status().textContent).toBe('Added GMT · UK · UTC+0');
    tick(1);
    expect(status().textContent).toBe('');
    expect(status().getAttribute('class')).not.toContain('tf-map-status--message');
  });

  it('a second message replaces the first and restarts its 2 s life', () => {
    vi.useFakeTimers();
    const { container, status } = setup({
      added: [
        { id: 'est', offsetMinutes: -300, badge: 'EST 10:00 am' },
        { id: 'gmt', offsetMinutes: 0, badge: 'GMT 3:00 pm' },
      ],
    });
    stubGeometry(container);
    const svg = container.querySelector('svg')!;
    expect(status().textContent).toBe(MAP_HINT_MANY);

    fireEvent.pointerDown(svg, { pointerType: 'touch', ...atLon(0) });
    fireEvent.pointerUp(svg, { pointerType: 'touch', ...atLon(0) });
    expect(status().textContent).toBe('Removed GMT · UK');

    tick(1000);
    fireEvent.pointerDown(svg, { pointerType: 'touch', ...atLon(135) }); // JST
    fireEvent.pointerUp(svg, { pointerType: 'touch', ...atLon(135) });
    expect(status().textContent).toBe('Added JST · Japan · UTC+9');
    tick(1000);
    expect(status().textContent).toBe('Added JST · Japan · UTC+9');
    tick(1000);
    expect(status().textContent).toBe('');
  });

  it('the hint depends on the zone count, and a stored tf-hint-gone silences it for good', () => {
    const one = setup();
    expect(one.status().textContent).toBe(MAP_HINT_FEW);
    cleanup();

    localStorage.setItem(HINT_GONE_KEY, '1');
    const gone = setup({
      added: [
        { id: 'a', offsetMinutes: -300, badge: 'EST 10:00 am' },
        { id: 'b', offsetMinutes: 0, badge: 'GMT 3:00 pm' },
      ],
    });
    expect(gone.status().textContent).toBe('');
  });

  it('the status line is one fixed line with a polite live region', () => {
    const { container, status } = setup();
    expect(status().getAttribute('aria-live')).toBe('polite');
    expect(status().getAttribute('role')).toBe('status');
    expect(container.querySelectorAll('.tf-map-status')).toHaveLength(1);
  });

  it('the status line renders on the hero only', () => {
    const { container } = setup();
    expect(container.querySelectorAll('.tf-map-status')).toHaveLength(1);
    cleanup();
    const card = setup({ variant: 'card' });
    expect(card.container.querySelectorAll('.tf-map-status')).toHaveLength(0);
  });

  it('dragging off the disc cancels: lifting toggles nothing', () => {
    const { container, onPick, onRemove } = setup();
    stubGeometry(container);
    const svg = container.querySelector('svg')!;
    fireEvent.pointerDown(svg, { pointerType: 'touch', ...atLon(-60) });
    fireEvent.pointerMove(svg, { pointerType: 'touch', clientX: 2, clientY: 2 });
    fireEvent.pointerUp(svg, { pointerType: 'touch', clientX: 2, clientY: 2 });
    expect(onPick).not.toHaveBeenCalled();
    expect(onRemove).not.toHaveBeenCalled();
  });

  it('added slices light up: vivid fill at 62% with a lighter vivid border', () => {
    const { container } = setup();
    const wedge = container.querySelector('.tf-map-added-wedge')!;
    expect(wedge.getAttribute('fill-opacity')).toBe('0.62');
    expect(Number(wedge.getAttribute('stroke-width'))).toBe(7); // desktop (SliceLayers)
    expect(wedge.getAttribute('stroke')).not.toBe(wedge.getAttribute('fill'));
    expect(wedge.getAttribute('d')).toContain('Q'); // rounded corners, not a stroke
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
});

/**
 * Live-site regression: a path whose `d` starts `ML…` is rejected by the
 * browser with "Expected number" and the shape is never drawn. Every `d` the
 * map renders must start with `M` followed by a number and must never put two
 * command letters together.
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
});

describe('Etc/GMT fallback display (round 16)', () => {
  it('draws the fallback slice code the model gives (UTC−9) and renders timed badges with fixed width', () => {
    // ADR-0019: `model/map.ts` spells fallback slices 'UTC−9' / 'UTC' itself, so
    // the layer no longer rewrites `Etc/GMT…` zones at draw time.
    const slicesWithEtc: MapSlice[] = [
      ...slices,
      {
        offsetMinutes: -540,
        code: 'UTC\u22129',
        name: 'UTC\u22129',
        timeLabel: '6:00 am',
        zone: 'Etc/GMT+9',
      },
    ];
    const timedAdded: MapAdded[] = [
      { id: 'ny', offsetMinutes: -300, badge: 'EST 10:00 am', code: 'EST' },
      { id: 'ny2', offsetMinutes: -300, badge: 'EST 7:00 am', code: 'EST' },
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

describe('label placement dodge (README item 12, via badge radii)', () => {
  it('hides hour codes next to an added half-hour zone and labels every half-hour slot', () => {
    const { container } = setup();
    const codeTexts = () =>
      [...container.querySelectorAll('.tf-map-code')].map((el) => el.textContent).sort();
    expect(codeTexts()).toEqual(['BST', 'CET', 'GMT', 'IST', 'JST', 'PKT']);

    cleanup();
    const withIst = setup({
      added: [...added, { id: 'ist', offsetMinutes: 330, badge: 'IST 8:30 pm' }],
    });
    const texts = [...withIst.container.querySelectorAll('.tf-map-code')]
      .map((el) => el.textContent)
      .sort();
    expect(texts).not.toContain('IST');
    expect(texts).not.toContain('PKT');
    expect(texts).not.toContain('BST');
  });
});

describe('round 22 map text sizes (README "Slice codes", "Added-zone labels")', () => {
  it.each([
    { label: 'desktop', phone: false },
    { label: 'phone', phone: true },
  ])(
    'uses 24-unit slice codes (19.68 half-hour) and 22.8-unit timed pills on $label',
    ({ phone }) => {
      const { container } = setup({
        phone,
        timedBadges: true,
        added: [{ id: 'est', offsetMinutes: -300, badge: 'EST 10:00 am', code: 'EST' }],
      });
      const codes = [...container.querySelectorAll('.tf-map-code')];
      const jst = codes.find((el) => el.textContent === 'JST')!;
      const ist = codes.find((el) => el.textContent === 'IST')!;
      expect(Number(jst.getAttribute('font-size'))).toBe(24);
      expect(Number(ist.getAttribute('font-size'))).toBeCloseTo(24 * 0.82, 1);
      const pill = container.querySelector('.tf-map-badge')!;
      const text = pill.querySelector('text')!;
      expect(text.getAttribute('font-size')).toBe('22.8');
      const rect = pill.querySelector('rect')!;
      expect(Number(rect.getAttribute('width'))).toBeCloseTo((18 + 12 * 8.6) * (22.8 / 15), 1);
      expect(Number(rect.getAttribute('height'))).toBeCloseTo(30 * (22.8 / 15), 1);
    },
  );

  it('renders full am/pm time on timed pills, even from a legacy short badge', () => {
    const { container } = setup({
      added: [{ id: 'est', offsetMinutes: -300, badge: 'EST 10a', code: 'EST' }],
      timedBadges: true,
      phone: true,
    });
    const pill = container.querySelector('.tf-map-badge');
    expect(pill?.querySelector('text')?.textContent).toBe('EST 10:00 am');
  });
});
