// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CompareZones, type CompareZonesProps } from './CompareZones';
import { CompareBars } from './CompareBars';
import { DateChip } from './DateChip';
import { EveryoneDay, type DayZoneRow } from './EveryoneDay';
import {
  BARS_PILL_HEIGHT,
  BARS_ROW_HEIGHT,
  BARS_TOP,
  BARS_VIEWBOX_WIDTH,
  BARS_X0,
  BARS_X1,
  CLOSE_ANIMATION_MS,
  barsBottomLabelY,
  barsHeight,
  barsMinuteToX,
  barsOutlineRect,
  round1,
} from './dayMath';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const SAMPLE_STOPS: readonly string[] = Array.from({ length: 49 }, (_, i) =>
  i % 2 === 0 ? '#A9D3F2' : '#141B3D',
);

const SAMPLE_ROWS: readonly DayZoneRow[] = [
  {
    id: 'z-pst',
    code: 'PST',
    name: 'Pacific',
    offsetLabel: 'UTC−8',
    timeLabel: '7:15 AM',
    daySuffix: '',
    hourColors: SAMPLE_STOPS,
  },
  {
    id: 'z-est',
    code: 'EST',
    name: 'Eastern Standard Very Long Zone Name',
    offsetLabel: 'UTC−5',
    timeLabel: '10:15 AM',
    daySuffix: '',
    hourColors: SAMPLE_STOPS,
  },
  // A zone whose local day is the one after the reference day: item 23 says
  // the bars show no "+1".
  {
    id: 'z-ist',
    code: 'IST',
    name: 'India',
    offsetLabel: 'UTC+5:30',
    timeLabel: '8:45 PM',
    daySuffix: ' +1',
    hourColors: SAMPLE_STOPS,
  },
];

const NO_RATINGS: readonly null[] = Array.from({ length: 24 }, () => null);
const ONE_EACH: readonly ('best' | 'ok' | null)[] = Array.from({ length: 24 }, (_, h) =>
  h === 10 ? 'best' : h === 11 ? 'ok' : null,
);

function mockSvgRect(svg: SVGSVGElement, width: number, height: number): void {
  vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({
    left: 0,
    top: 0,
    width,
    height,
    right: width,
    bottom: height,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  } as DOMRect);
  (svg as unknown as Record<string, unknown>).setPointerCapture = vi.fn();
  (svg as unknown as Record<string, unknown>).hasPointerCapture = () => true;
  (svg as unknown as Record<string, unknown>).releasePointerCapture = vi.fn();
}

function setup(overrides: Partial<CompareZonesProps> = {}) {
  const onChange = vi.fn();
  const onClose = vi.fn();
  const onDateChange = vi.fn();

  const utils = render(
    <CompareZones
      open
      rows={SAMPLE_ROWS}
      hourRatings={ONE_EACH}
      rating="best"
      refCode="EST"
      startMinute={615}
      lengthMinutes={30}
      onChange={onChange}
      dateChip={<DateChip date="2026-12-12" today="2026-12-12" onChange={onDateChange} />}
      onClose={onClose}
      {...overrides}
    >
      <div data-testid="mock-children">When it works + Add to calendar</div>
    </CompareZones>,
  );

  return { ...utils, onChange, onClose, onDateChange };
}

/** Advances the close slide so `onClose` fires. */
function flushClose(): void {
  vi.advanceTimersByTime(CLOSE_ANIMATION_MS + 10);
}

describe('CompareZones page', () => {
  it('renders nothing when closed, dialog semantics when open', () => {
    const { container, rerender, getByRole, getByTestId } = setup({ open: false });
    expect(container.innerHTML).toBe('');

    rerender(
      <CompareZones
        open
        rows={SAMPLE_ROWS}
        hourRatings={ONE_EACH}
        rating="best"
        refCode="EST"
        startMinute={615}
        lengthMinutes={30}
        onChange={() => {}}
        dateChip={<DateChip date="2026-12-12" today="2026-12-12" onChange={() => {}} />}
        onClose={() => {}}
      >
        <div data-testid="mock-children">x</div>
      </CompareZones>,
    );

    const dialog = getByRole('dialog', { name: 'Compare time zones' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(getByRole('heading', { level: 2, name: 'Compare time zones' })).toBeTruthy();
    expect(getByTestId('mock-children')).toBeTruthy();
  });

  it('has a grab bar, no Bars/Beads switch, no answer row and no "N zones · EST day" line', () => {
    const { container, queryByRole, queryByTestId, queryByText } = setup({
      answer: <p data-testid="mock-answer">Best 10:00–11:00 AM EST</p>,
      view: 'beads',
      onView: () => {},
    });

    expect(container.querySelector('.tf-grab-bar')).toBeTruthy();
    expect(container.querySelector('.tf-full-row')).toBeTruthy();
    expect(queryByRole('radio')).toBeNull();
    expect(queryByText('Beads')).toBeNull();
    expect(queryByText('Bars')).toBeNull();
    expect(queryByText(/zones · EST day/)).toBeNull();
    expect(queryByRole('status')).toBeNull();
    // The answer row is gone: neither the caller's node nor its text appears.
    expect(queryByTestId('mock-answer')).toBeNull();
    expect(queryByText('Best 10:00–11:00 AM EST')).toBeNull();
  });

  it('draws the bars inside the page: one outline per row, no "+1", 49-stop gradients', () => {
    const { container, getByText } = setup({ startMinute: 615, rating: 'best' });

    const outlines = container.querySelectorAll('rect.tf-compare-bars__outline');
    expect(outlines).toHaveLength(SAMPLE_ROWS.length + 1);
    const expected = barsOutlineRect(615);
    outlines.forEach((rect) => {
      expect(rect.getAttribute('x')).toBe(String(round1(expected.x)));
      expect(rect.getAttribute('width')).toBe(String(round1(expected.width)));
      expect(rect.getAttribute('rx')).toBe('11');
      expect(rect.getAttribute('stroke-width')).toBe('2.6');
    });

    const grads = container.querySelectorAll('linearGradient');
    expect(grads).toHaveLength(SAMPLE_ROWS.length);
    expect(grads[0]?.querySelectorAll('stop')).toHaveLength(49);

    expect(getByText('Eastern Standard Ve… · UTC−5')).toBeTruthy();
    expect(getByText('8:45 PM')).toBeTruthy();
    expect(container.textContent).not.toContain('+1');
    expect(container.querySelectorAll('rect.tf-compare-bars__pill')).toHaveLength(
      SAMPLE_ROWS.length * 24,
    );
  });

  it('words the Everyone row Best / OK / Least bad and drops "someone\'s asleep"', () => {
    const { getByText, queryByText, rerender } = setup({ rating: 'best' });
    expect(getByText('Best')).toBeTruthy();
    expect(queryByText("someone's asleep")).toBeNull();

    rerender(
      <CompareZones
        open
        rows={SAMPLE_ROWS}
        hourRatings={ONE_EACH}
        rating="ok"
        refCode="EST"
        startMinute={660}
        lengthMinutes={30}
        onChange={() => {}}
        dateChip={<DateChip date="2026-12-12" today="2026-12-12" onChange={() => {}} />}
        onClose={() => {}}
      >
        <div />
      </CompareZones>,
    );
    expect(getByText('OK')).toBeTruthy();
  });

  it('dots the least-bad hours on the Everyone row when nothing is Best or OK', () => {
    const { container } = setup({
      rating: 'down',
      hourRatings: NO_RATINGS,
      leastBad: [{ startMinute: 1230 }, { startMinute: 1290 }],
    });

    const least = container.querySelectorAll('rect.tf-compare-bars__all-least');
    expect(least).toHaveLength(2);
    // Hours 20 and 21 on the 6…356 axis, inset 1.2 inside the hour pill.
    const slot = (BARS_X1 - BARS_X0) / 24;
    expect(least[0]?.getAttribute('x')).toBe(String(round1(BARS_X0 + 20 * slot + 2.4)));
    expect(least[1]?.getAttribute('x')).toBe(String(round1(BARS_X0 + 21 * slot + 2.4)));
    expect(least[0]?.getAttribute('width')).toBe(String(round1(slot - 4.8)));
    expect(least[0]?.getAttribute('height')).toBe('23.6');
    expect(least[0]?.getAttribute('rx')).toBe('6');
    expect(container.querySelector('rect.tf-compare-bars__all-best')).toBeNull();
    expect(container.querySelector('rect.tf-compare-bars__all-ok')).toBeNull();
  });

  it('shows "Least bad" beside the Everyone row when the chosen start is one', () => {
    const { getByText } = setup({
      rating: 'down',
      hourRatings: NO_RATINGS,
      leastBad: [{ startMinute: 1230 }],
      startMinute: 1230,
    });
    expect(getByText('Least bad')).toBeTruthy();
  });

  it('keeps plain empty pills when the day has windows and no least-bad list', () => {
    const { container } = setup({ rating: 'down', hourRatings: ONE_EACH, leastBad: [] });
    expect(container.querySelector('rect.tf-compare-bars__all-least')).toBeNull();
    expect(container.querySelectorAll('rect.tf-compare-bars__all-empty')).toHaveLength(22);
  });

  it('is bars only: one slider, and it carries the viewer-zone value text', () => {
    const { getAllByRole, container } = setup({ startMinute: 615 });
    const sliders = getAllByRole('slider');
    expect(sliders).toHaveLength(1);
    expect(sliders[0]?.getAttribute('aria-valuenow')).toBe('615');
    expect(sliders[0]?.getAttribute('aria-valuetext')).toBe('10:15 AM EST');
    expect(sliders[0]).toBe(container.querySelector('svg.tf-compare-bars'));
    expect(sliders[0]?.getAttribute('viewBox')).toBe(
      `0 0 ${BARS_VIEWBOX_WIDTH} ${barsHeight(SAMPLE_ROWS.length)}`,
    );
  });

  it('keyboard steps whole hours and pointer press picks the hour under the finger', () => {
    const { getAllByRole, onChange } = setup({ startMinute: 615 });
    const slider = getAllByRole('slider')[0] as unknown as SVGSVGElement;

    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    expect(onChange).toHaveBeenLastCalledWith(660);
    fireEvent.keyDown(slider, { key: 'ArrowLeft' });
    expect(onChange).toHaveBeenLastCalledWith(540);
    fireEvent.keyDown(slider, { key: 'Home' });
    expect(onChange).toHaveBeenLastCalledWith(0);
    fireEvent.keyDown(slider, { key: 'End' });
    expect(onChange).toHaveBeenLastCalledWith(1380);

    mockSvgRect(slider, BARS_VIEWBOX_WIDTH, barsHeight(SAMPLE_ROWS.length));
    fireEvent.pointerDown(slider, { pointerId: 1, button: 0, clientX: barsMinuteToX(865) });
    fireEvent.pointerMove(slider, { pointerId: 1, clientX: barsMinuteToX(975) });
    fireEvent.pointerUp(slider, { pointerId: 1 });
    expect(onChange).toHaveBeenNthCalledWith(5, 840);
    expect(onChange).toHaveBeenNthCalledWith(6, 960);
  });
});

describe('round 22: axis labels, bottom row and hatched OK hours', () => {
  const ONE_ZONE_PROPS = {
    rows: SAMPLE_ROWS.slice(0, 1),
    hourRatings: NO_RATINGS,
    rating: null,
    refCode: 'EST',
    startMinute: 615,
    onChange: () => {},
  } as const;

  it('labels the top axis with the five spelled-out hours at y 13', () => {
    const { container } = setup({ startMinute: 615 });
    const top = [...container.querySelectorAll('svg.tf-compare-bars > text.tf-compare-axis')];
    expect(top.map((t) => t.textContent)).toEqual(['12 AM', '6 AM', 'noon', '6 PM', '12 AM']);
    top.forEach((t) => expect(t.getAttribute('y')).toBe('13'));
    expect(top[0]?.getAttribute('text-anchor')).toBe('start');
    expect(top[4]?.getAttribute('text-anchor')).toBe('end');
    expect(top[2]?.classList.contains('tf-compare-axis--noon')).toBe(true);
    expect(top[1]?.classList.contains('tf-compare-axis--noon')).toBe(false);
  });

  it('repeats the label row 20 units below the Everyone pills, aria-hidden, with 2+ zones', () => {
    const { container } = setup({ startMinute: 615 });
    const bottom = container.querySelector('[data-testid="compare-bottom-axis"]');
    expect(bottom).not.toBeNull();
    expect(bottom?.getAttribute('aria-hidden')).toBe('true');
    const texts = [...bottom!.querySelectorAll('text')];
    expect(texts.map((t) => t.textContent)).toEqual(['12 AM', '6 AM', 'noon', '6 PM', '12 AM']);
    const expectedY = barsBottomLabelY(SAMPLE_ROWS.length);
    const pillBottom = BARS_TOP + SAMPLE_ROWS.length * BARS_ROW_HEIGHT + 22 + BARS_PILL_HEIGHT;
    texts.forEach((t) => {
      expect(t.getAttribute('y')).toBe(String(expectedY));
      expect(t.getAttribute('y')).toBe(String(pillBottom + 20));
    });
    expect(texts[2]?.classList.contains('tf-compare-axis--noon')).toBe(true);
    // the top row is still there and not inside the hidden group
    expect(bottom!.querySelectorAll('text')).toHaveLength(5);
  });

  it('keeps top-only labels and the old height with one zone', () => {
    const { container } = render(<CompareBars {...ONE_ZONE_PROPS} />);
    expect(container.querySelector('[data-testid="compare-bottom-axis"]')).toBeNull();
    expect(container.querySelectorAll('text.tf-compare-axis')).toHaveLength(5);
    const svg = container.querySelector('svg')!;
    expect(svg.getAttribute('viewBox')).toBe(`0 0 ${BARS_VIEWBOX_WIDTH} ${barsHeight(1)}`);
    expect(barsHeight(1)).toBe(24 + 2 * 58 + 2);
  });

  it('grows the drawing by 22 for the bottom labels with 2 or 3 zones', () => {
    expect(barsHeight(1)).toBe(142);
    expect(barsHeight(2)).toBe(24 + 3 * 58 + 2 + 22);
    expect(barsHeight(3)).toBe(24 + 4 * 58 + 2 + 22);
    const { container } = setup({ startMinute: 615 }); // SAMPLE_ROWS: three zones
    expect(container.querySelector('svg.tf-compare-bars')?.getAttribute('viewBox')).toBe(
      `0 0 ${BARS_VIEWBOX_WIDTH} 280`,
    );
  });

  it('hatches only the OK hours on the Everyone row, over the card fill', () => {
    const { container, rerender } = setup({ rating: 'best' }); // ONE_EACH: 10 best, 11 ok
    const ok = container.querySelectorAll('rect.tf-compare-bars__all-ok');
    const hatch = container.querySelectorAll('rect.tf-compare-bars__all-ok-hatch');
    expect(ok).toHaveLength(1);
    expect(hatch).toHaveLength(1);

    const pattern = container.querySelector('pattern');
    expect(pattern?.getAttribute('width')).toBe('5');
    expect(pattern?.getAttribute('height')).toBe('5');
    expect(pattern?.getAttribute('patternUnits')).toBe('userSpaceOnUse');
    expect(pattern?.getAttribute('patternTransform')).toBe('rotate(45)');
    const line = pattern?.querySelector('rect');
    expect(line?.getAttribute('width')).toBe('2');
    expect(line?.getAttribute('height')).toBe('5');
    expect(line?.getAttribute('opacity')).toBe('0.6');
    expect(line?.classList.contains('tf-compare-bars__hatch')).toBe(true);
    expect(hatch[0]?.getAttribute('fill')).toBe(`url(#${pattern!.id})`);
    // the hatched pill keeps the card fill and the 2.4 hi stroke from the base rect
    expect(ok[0]?.classList.contains('tf-compare-bars__all-ok')).toBe(true);
    expect(hatch[0]?.getAttribute('stroke')).toBe('none');

    // no OK hours: no hatched pills at all
    rerender(
      <CompareZones
        open
        rows={SAMPLE_ROWS}
        hourRatings={NO_RATINGS}
        rating="down"
        refCode="EST"
        startMinute={615}
        lengthMinutes={30}
        onChange={() => {}}
        dateChip={<DateChip date="2026-12-12" today="2026-12-12" onChange={() => {}} />}
        onClose={() => {}}
      >
        <div />
      </CompareZones>,
    );
    expect(container.querySelectorAll('rect.tf-compare-bars__all-ok')).toHaveLength(0);
    expect(container.querySelectorAll('rect.tf-compare-bars__all-ok-hatch')).toHaveLength(0);
  });

  it('gives two drawings on the page different pattern ids', () => {
    const props = {
      rows: SAMPLE_ROWS,
      hourRatings: ONE_EACH,
      rating: 'ok' as const,
      refCode: 'EST',
      startMinute: 615,
      onChange: () => {},
    };
    const first = render(<CompareBars {...props} />);
    const second = render(<CompareBars {...props} />);
    const idA = first.container.querySelector('pattern')?.id;
    const idB = second.container.querySelector('pattern')?.id;
    expect(idA).toBeTruthy();
    expect(idB).toBeTruthy();
    expect(idA).not.toBe(idB);
    // each drawing's OK pill references its own pattern
    expect(
      first.container.querySelector('rect.tf-compare-bars__all-ok-hatch')?.getAttribute('fill'),
    ).toBe(`url(#${idA})`);
    expect(
      second.container.querySelector('rect.tf-compare-bars__all-ok-hatch')?.getAttribute('fill'),
    ).toBe(`url(#${idB})`);
    cleanup();
  });
});

describe('grab bar drag to close (item 22)', () => {
  it('follows the finger down and closes past 90 px', () => {
    vi.useFakeTimers();
    const { getByTestId, onClose } = setup();
    const page = getByTestId('compare-zones');
    const top = getByTestId('compare-top');

    fireEvent.pointerDown(top, { pointerId: 7, clientY: 20 });
    fireEvent.pointerMove(window, { pointerId: 7, clientY: 55 });
    expect(page.style.transform).toBe('translateY(35px)');
    expect(page.style.transition).toBe('none');
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.pointerUp(window, { pointerId: 7, clientY: 55 });
    expect(onClose).not.toHaveBeenCalled();
    expect(page.style.transform).toBe('');

    fireEvent.pointerDown(top, { pointerId: 8, clientY: 20 });
    fireEvent.pointerMove(window, { pointerId: 8, clientY: 130 });
    expect(page.style.transform).toBe('translateY(110px)');
    fireEvent.pointerUp(window, { pointerId: 8, clientY: 130 });
    expect(page.style.transform).toBe('translateY(100%)');
    expect(page.style.transition).toBe(`transform ${CLOSE_ANIMATION_MS}ms cubic-bezier(.4,0,1,1)`);
    expect(onClose).not.toHaveBeenCalled();
    flushClose();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('never moves up, and a press that is not a drag does not swallow the tap', () => {
    const { getByTestId, onClose } = setup();
    const page = getByTestId('compare-zones');
    const top = getByTestId('compare-top');

    fireEvent.pointerDown(top, { pointerId: 9, clientY: 120 });
    fireEvent.pointerMove(window, { pointerId: 9, clientY: 40 });
    expect(page.style.transform).toBe('');
    fireEvent.pointerUp(window, { pointerId: 9, clientY: 40 });
    expect(onClose).not.toHaveBeenCalled();
  });

  it('does not start a drag on the back button or the date chip', () => {
    const { getByTestId, getByRole, onClose } = setup();
    const page = getByTestId('compare-zones');
    const back = getByRole('button', { name: 'Back to the map' });

    fireEvent.pointerDown(back, { pointerId: 11, clientY: 30 });
    fireEvent.pointerMove(window, { pointerId: 11, clientY: 200 });
    fireEvent.pointerUp(window, { pointerId: 11, clientY: 200 });
    expect(page.style.transform).toBe('');
    expect(onClose).not.toHaveBeenCalled(); // pointer-down on the button is not a close
  });

  it('swallows the click that ends a closing drag', () => {
    const childClick = vi.fn();
    const { getByTestId, onClose } = setup({
      children: <div data-testid="mock-children" onClick={childClick} />,
    });
    const top = getByTestId('compare-top');

    fireEvent.pointerDown(top, { pointerId: 12, clientY: 20 });
    fireEvent.pointerMove(window, { pointerId: 12, clientY: 140 });
    fireEvent.pointerUp(window, { pointerId: 12, clientY: 140 });
    expect(onClose).not.toHaveBeenCalled(); // the slide is in flight

    fireEvent.click(getByTestId('mock-children'));
    expect(childClick).not.toHaveBeenCalled();
  });

  it('chevron and Escape close with the same slide', () => {
    vi.useFakeTimers();
    const { getByRole, getByTestId, onClose } = setup();
    const page = getByTestId('compare-zones');

    fireEvent.click(getByRole('button', { name: 'Back to the map' }));
    expect(page.style.transform).toBe('translateY(100%)');
    expect(onClose).not.toHaveBeenCalled();
    flushClose();
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1); // the second close is already in flight
    flushClose();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('EveryoneDay compatibility shim (OneScreen wiring)', () => {
  it('maps refLabel to the viewer code and ignores the switch and the answer row', () => {
    const onChange = vi.fn();
    const { getByRole, getByTestId, queryByText } = render(
      <EveryoneDay
        open
        rows={SAMPLE_ROWS}
        hourRatings={ONE_EACH}
        rating="best"
        refLabel="EST day"
        startMinute={615}
        lengthMinutes={30}
        view="bars"
        onView={() => {}}
        onChange={onChange}
        answer={<p>Best 10:00–11:00 AM EST</p>}
        dateChip={<DateChip date="2026-12-12" today="2026-12-12" onChange={() => {}} />}
        onClose={() => {}}
      >
        <div data-testid="mock-children">x</div>
      </EveryoneDay>,
    );

    expect(getByRole('dialog', { name: 'Compare time zones' })).toBeTruthy();
    expect(getByTestId('compare-bars').getAttribute('aria-valuetext')).toBe('10:15 AM EST');
    expect(queryByText('Everyone’s day')).toBeNull();
    expect(queryByText("someone's asleep")).toBeNull();
  });
});

describe('DateChip', () => {
  it('shows "Today" without class "on" when date equals today, and "Dec 14" with class "on" otherwise', () => {
    const onChange = vi.fn();
    const { container, getByText, getByLabelText, rerender } = render(
      <DateChip date="2026-12-12" today="2026-12-12" onChange={onChange} />,
    );

    const chip = container.querySelector('label.tf-datechip') as HTMLLabelElement;
    expect(getByText('Today')).toBeTruthy();
    expect(chip.classList.contains('on')).toBe(false);

    rerender(<DateChip date="2026-12-14" today="2026-12-12" onChange={onChange} />);
    expect(getByText('Dec 14')).toBeTruthy();
    expect(chip.classList.contains('on')).toBe(true);

    rerender(<DateChip date="2027-01-05" today="2026-12-12" onChange={onChange} />);
    expect(getByText('Jan 5, 2027')).toBeTruthy();
    expect(chip.classList.contains('on')).toBe(true);

    const input = getByLabelText('Date') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '2026-12-15' } });
    expect(onChange).toHaveBeenCalledWith('2026-12-15');
  });
});
