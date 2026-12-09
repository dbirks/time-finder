// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { DayBars, type BarRow, type SlotKind } from './DayBars';
import { GranularityToggle } from './GranularityToggle';
import { barGeom, slotToX } from './geometry';

/** Desktop bar geometry x(slot), matching the component's default layout. */
const geom = barGeom({});
const X = (slot: number): number => slotToX(slot, geom);

afterEach(() => {
  cleanup();
});

const hours = (delta: number): number[] => Array.from({ length: 97 }, (_, i) => i * 0.25 + delta);

const rows: BarRow[] = [
  {
    id: 'est',
    code: 'EST',
    name: 'Eastern',
    offsetLabel: 'UTC−5',
    localHours: hours(0),
    endLabel: '10:00 AM',
  },
  {
    id: 'pst',
    code: 'PST',
    name: 'Pacific',
    offsetLabel: 'UTC−8',
    localHours: hours(-3),
    endLabel: '7:00 AM',
  },
];

const everyone: SlotKind[] = Array.from({ length: 96 }, (_, i) =>
  i === 40 || i === 41 ? 'best' : i === 82 ? 'ok' : 'none',
);

const baseProps = {
  rows,
  everyone,
  startSlot: 40,
  durationSlots: 2,
  axisLabels: [
    { slot: 0, text: 'midnight' },
    { slot: 48, text: 'noon' },
    { slot: 96, text: 'midnight' },
  ],
  label: 'Meeting start',
  valueText: '10:00 AM EST, 30 minutes',
};

function setup(overrides: Partial<Parameters<typeof DayBars>[0]> = {}) {
  const onChange = vi.fn();
  const utils = render(createElement(DayBars, { ...baseProps, onChange, ...overrides }));
  const handle = utils.getByRole('slider');
  /** Re-render with new props (keeps the same component instance). */
  const setProps = (next: Partial<Parameters<typeof DayBars>[0]>): void => {
    utils.rerender(createElement(DayBars, { ...baseProps, onChange, ...next }));
  };
  return { ...utils, onChange, handle, setProps };
}

describe('DayBars accessibility', () => {
  it('exposes the handle as a slider with the current value', () => {
    const { handle } = setup();
    expect(handle.getAttribute('aria-label')).toBe('Meeting start');
    expect(handle.getAttribute('aria-valuemin')).toBe('0');
    expect(handle.getAttribute('aria-valuemax')).toBe('94');
    expect(handle.getAttribute('aria-valuenow')).toBe('40');
    expect(handle.getAttribute('aria-valuetext')).toBe('10:00 AM EST, 30 minutes');
    expect(handle.getAttribute('tabindex')).toBe('0');
  });

  it('clamps aria-valuemax for a longer meeting', () => {
    const { handle } = setup({ durationSlots: 8 });
    expect(handle.getAttribute('aria-valuemax')).toBe('88');
  });

  it('labels the bars group and shows the axis labels supplied by the caller', () => {
    const { getAllByText } = setup();
    const group = document.querySelector('svg[role="group"]');
    expect(group?.getAttribute('aria-label')).toMatch(/midnight to midnight/);
    expect(getAllByText('midnight').length).toBe(2);
    expect(getAllByText('noon').length).toBe(1);
  });

  it('shows codes, names, offsets and right-end times', () => {
    const { getByText } = setup();
    expect(getByText('EST')).toBeTruthy();
    expect(getByText(/Eastern · UTC−5/)).toBeTruthy();
    expect(getByText('10:00 AM')).toBeTruthy();
    expect(getByText('Everyone')).toBeTruthy();
  });
});

describe('DayBars keyboard (round 11 snapping: Hours view)', () => {
  it('moves by one block — a whole hour — per arrow key', () => {
    const { handle, onChange } = setup();
    fireEvent.keyDown(handle, { key: 'ArrowRight' });
    expect(onChange).toHaveBeenLastCalledWith(44); // 10:00 -> 11:00, never 10:15
    fireEvent.keyDown(handle, { key: 'ArrowLeft' });
    expect(onChange).toHaveBeenLastCalledWith(36);
    fireEvent.keyDown(handle, { key: 'ArrowUp' });
    expect(onChange).toHaveBeenLastCalledWith(44);
    fireEvent.keyDown(handle, { key: 'ArrowDown' });
    expect(onChange).toHaveBeenLastCalledWith(36);
  });

  it('moves by 60 minutes with Shift (same as an arrow in the Hours view)', () => {
    const { handle, onChange } = setup();
    fireEvent.keyDown(handle, { key: 'ArrowRight', shiftKey: true });
    expect(onChange).toHaveBeenLastCalledWith(44);
  });

  it('moves by an hour with PageUp/PageDown', () => {
    const { handle, onChange } = setup();
    fireEvent.keyDown(handle, { key: 'PageUp' });
    expect(onChange).toHaveBeenLastCalledWith(44);
    fireEvent.keyDown(handle, { key: 'PageDown' });
    expect(onChange).toHaveBeenLastCalledWith(36);
  });

  it('jumps to the ends with Home and End, on the grid', () => {
    const { handle, onChange } = setup();
    handle.focus();
    fireEvent.keyDown(handle, { key: 'Home' });
    expect(onChange).toHaveBeenLastCalledWith(0);
    fireEvent.keyDown(handle, { key: 'End' });
    // Last whole-hour start that still fits: slot 92 = 11:00 PM.
    expect(onChange).toHaveBeenLastCalledWith(92);
  });

  it('clamps at the start of the day', () => {
    const { handle, onChange } = setup({ startSlot: 0 });
    fireEvent.keyDown(handle, { key: 'ArrowLeft' });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.keyDown(handle, { key: 'End' });
    expect(onChange).toHaveBeenLastCalledWith(92);
  });

  it('clamps at the end of the day so the meeting still fits', () => {
    const { handle, onChange } = setup({ startSlot: 92, durationSlots: 2 });
    fireEvent.keyDown(handle, { key: 'ArrowRight' });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.keyDown(handle, { key: 'PageDown' });
    expect(onChange).toHaveBeenLastCalledWith(88);
  });

  it('ignores unrelated keys', () => {
    const { handle, onChange } = setup();
    fireEvent.keyDown(handle, { key: 'a' });
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('DayBars keyboard (round 11 snapping: Half hours view)', () => {
  it('moves by half an hour per arrow and an hour with Shift', () => {
    const { handle, onChange } = setup({ gran: 'half' });
    fireEvent.keyDown(handle, { key: 'ArrowRight' });
    expect(onChange).toHaveBeenLastCalledWith(42); // 10:00 -> 10:30
    fireEvent.keyDown(handle, { key: 'ArrowLeft' });
    expect(onChange).toHaveBeenLastCalledWith(38); // still measured from the 10:00 prop
    fireEvent.keyDown(handle, { key: 'ArrowRight', shiftKey: true });
    expect(onChange).toHaveBeenLastCalledWith(44);
  });

  it('End lands on the last half-hour start that fits', () => {
    const { handle, onChange } = setup({ gran: 'half' });
    fireEvent.keyDown(handle, { key: 'End' });
    expect(onChange).toHaveBeenLastCalledWith(94); // 11:30 PM + 30 min = midnight
  });
});

describe('DayBars view switching (round 11: round to the new grid when it keeps a good time)', () => {
  const allOk: SlotKind[] = Array.from({ length: 96 }, () => 'ok');

  it('rounds a :30 start to the hour grid when the rounded start stays good', () => {
    const { onChange, setProps } = setup({ startSlot: 42, gran: 'half', everyone: allOk });
    expect(onChange).not.toHaveBeenCalled(); // mounting never moves the start
    setProps({ startSlot: 42, gran: 'hours', everyone: allOk });
    // 10:30 sits between 10:00 and 11:00; Math.round(42/4)*4 = 44 = 11:00,
    // still good -> the start moves.
    expect(onChange).toHaveBeenLastCalledWith(44);
  });

  it('keeps the start when rounding would lose the good time', () => {
    // Nothing on the day is good: rounding must not fire.
    const { onChange, setProps } = setup({ startSlot: 42, gran: 'half' });
    setProps({ startSlot: 42, gran: 'hours' });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('leaves an on-grid start alone', () => {
    const { onChange, setProps } = setup({ startSlot: 40, gran: 'half', everyone: allOk });
    setProps({ startSlot: 40, gran: 'hours', everyone: allOk });
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('DayBars drag (round 11 snapping)', () => {
  it('snaps drags to whole-hour blocks in the Hours view', () => {
    // jsdom has no pointer capture; stub it on the SVG element.
    const { container, onChange } = setup();
    const svg = container.querySelector('svg.tf-bars__svg') as unknown as SVGSVGElement;
    vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      width: 1000, // viewBox is 1000 wide, so clientX maps 1:1 to slots
      top: 0,
      height: 400,
      right: 1000,
      bottom: 400,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect);
    (svg as unknown as Record<string, unknown>).setPointerCapture = () => {};

    // Grab the handle near slot 41 (within start 40 ± the meeting), grab
    // offset 1, then drag to raw slot 46: raw-snapped 45 would be 11:15 —
    // the hour grid must round it to 44 (11:00 AM).
    fireEvent.pointerDown(svg, { pointerId: 1, button: 0, clientX: slotToX(41, geom) });
    fireEvent.pointerMove(svg, { pointerId: 1, clientX: slotToX(46, geom) });
    expect(onChange).toHaveBeenLastCalledWith(44);
    for (const call of onChange.mock.calls) {
      expect(call[0]! % 4).toBe(0);
    }
  });

  it('snaps drags to half-hour blocks in the Half hours view', () => {
    const { container, onChange } = setup({ gran: 'half' });
    const svg = container.querySelector('svg.tf-bars__svg') as unknown as SVGSVGElement;
    vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      width: 1000,
      top: 0,
      height: 400,
      right: 1000,
      bottom: 400,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect);
    (svg as unknown as Record<string, unknown>).setPointerCapture = () => {};

    // Grab at slot 40.5 (grab offset 0.5), then drag to slot 42: raw 41.5
    // -> the half grid rounds to 42 (10:30), never an off-grid quarter hour.
    fireEvent.pointerDown(svg, { pointerId: 1, button: 0, clientX: slotToX(40.5, geom) });
    fireEvent.pointerMove(svg, { pointerId: 1, clientX: slotToX(42, geom) });
    expect(onChange).toHaveBeenLastCalledWith(42);
    for (const call of onChange.mock.calls) {
      expect(call[0]! % 2).toBe(0);
    }
  });
});

describe('DayBars rendering', () => {
  it('draws 24 gradient pills per row sharing one gradient (Hours default)', () => {
    const { container } = setup();
    const pills = container.querySelectorAll('.tf-bars__pill');
    expect(pills.length).toBe(48);
    const first = pills[0]?.getAttribute('fill') ?? '';
    const secondRowFirst = pills[24]?.getAttribute('fill') ?? '';
    expect(first).toMatch(/^url\(#tf-bars-g-/);
    expect(secondRowFirst).not.toBe(first);
    expect(container.querySelectorAll('linearGradient').length).toBe(2);
    expect(container.querySelectorAll('stop').length).toBe(194);
  });

  it('draws 48 half-hour pills per row when granularity is half', () => {
    const { container } = setup({ gran: 'half' });
    expect(container.querySelectorAll('.tf-bars__pill').length).toBe(96); // 2 rows x 48
    expect(container.querySelectorAll('.tf-bars__allpill').length).toBe(48);
  });

  it('GranularityToggle reports the pressed option and change calls', () => {
    const onChange = vi.fn();
    const utils = render(createElement(GranularityToggle, { gran: 'hours', onChange }));
    expect(utils.getByRole('button', { name: 'Hours' }).getAttribute('aria-pressed')).toBe('true');
    expect(utils.getByRole('button', { name: 'Half hours' }).getAttribute('aria-pressed')).toBe(
      'false',
    );
    fireEvent.click(utils.getByRole('button', { name: 'Half hours' }));
    expect(onChange).toHaveBeenCalledWith('half');
    fireEvent.click(utils.getByRole('button', { name: 'Hours' }));
    expect(onChange).toHaveBeenCalledWith('hours');
  });

  it('marks local 12a/7a/12p/7p where the zone crosses those hours', () => {
    const { container } = setup();
    const marks = [...container.querySelectorAll('.tf-bars__mark')].map((el) => el.textContent);
    expect(marks).toEqual(['12a', '7a', '12p', '7p', '12a', '7a', '12p', '7p']);
  });

  it('rates each hour pill by the best start inside it, with a title', () => {
    const { container } = setup();
    const pills = container.querySelectorAll('.tf-bars__allpill');
    expect(pills.length).toBe(24);
    expect(container.querySelectorAll('.tf-bars__allpill--best').length).toBe(1);
    expect(container.querySelectorAll('.tf-bars__allpill--ok').length).toBe(1);
    const titles = [...container.querySelectorAll('.tf-bars__allpill title')].map(
      (t) => t.textContent,
    );
    // everyone: best at slots 40-41 (pill 10:00-10:45), ok at slot 82 (pill 8:00-8:45 PM).
    expect(titles[10]).toBe('10:00 AM: Best');
    expect(titles[20]).toBe('8:00 PM: OK');
    expect(titles[0]).toBe('12:00 AM: someone is asleep');
  });

  it('draws no brackets or window pills (round 10, ADR-0015 Q3)', () => {
    // The deprecated `windows` prop is ignored.
    const { container, queryByText } = setup({
      windows: [
        { startSlot: 40, endSlot: 42, kind: 'best' },
        { startSlot: 82, endSlot: 84, kind: 'ok' },
      ],
    });
    expect(container.querySelectorAll('.tf-bars__bracket').length).toBe(0);
    expect(container.querySelectorAll('.tf-bars__pillwin').length).toBe(0);
    expect(queryByText('Best')).toBeNull();
  });

  it('starts the rows 44 units from the top (brackets removed)', () => {
    const { container } = setup();
    const firstPill = container.querySelector('.tf-bars__pill');
    expect(firstPill?.getAttribute('y')).toBe('44');
  });

  it('covers the whole pills the meeting touches with the handle frame', () => {
    const { container } = setup();
    const frame = container.querySelector('.tf-bars__frame');
    // Default: hours (4-slot blocks), start slot 40, 30-minute meeting
    // -> the frame covers the whole 10:00–11:00 block it touches.
    expect(frame?.getAttribute('x')).toBe(String(X(40) - 2));
    expect(frame?.getAttribute('width')).toBe(String(X(44) - X(40) + 4));
  });

  it('rounds the frame out to whole blocks when the meeting starts at :15', () => {
    const { container } = setup({ startSlot: 41 });
    const frame = container.querySelector('.tf-bars__frame');
    // 10:15 + 30 min touches the 10:00–11:00 block: floor(41/4)*4 = 40,
    // ceil(43/4)*4 = 44.
    expect(frame?.getAttribute('x')).toBe(String(X(40) - 2));
    expect(frame?.getAttribute('width')).toBe(String(X(44) - X(40) + 4));
  });

  it('keeps the frame on the same blocks for 10:00 and 10:30 (fix #3)', () => {
    const { container } = setup({ startSlot: 42 });
    const frame = container.querySelector('.tf-bars__frame');
    // 10:30 + 30 min ends exactly at 11:00: the same 10:00–11:00 block as a
    // 10:00 start — centred on the pill, not half-covering it.
    expect(frame?.getAttribute('x')).toBe(String(X(40) - 2));
    expect(frame?.getAttribute('width')).toBe(String(X(44) - X(40) + 4));
  });

  it('uses half-hour blocks for the frame when granularity is half', () => {
    const { container } = setup({ gran: 'half', startSlot: 41 });
    const frame = container.querySelector('.tf-bars__frame');
    // 10:15 + 30 min with half-hour blocks: floor(41/2)*2 = 40, ceil(43/2)*2 = 44.
    expect(frame?.getAttribute('x')).toBe(String(X(40) - 2));
    expect(frame?.getAttribute('width')).toBe(String(X(44) - X(40) + 4));
  });

  it('drops names, local marks and the second label line when compact', () => {
    // jsdom has no ResizeObserver, so the phone branch is exercised via compact.
    const { container, queryByText, getByText } = setup({ compact: true });
    expect(queryByText('Everyone')).toBeTruthy();
    expect(container.querySelector('.tf-bars__meta')).toBeNull();
    expect(container.querySelectorAll('.tf-bars__mark').length).toBe(0);
    expect(getByText('10:00 AM')).toBeTruthy();
  });
});
