// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { DateChip } from './DateChip';
import { EveryoneDay, type DayZoneRow, type EveryoneDayProps } from './EveryoneDay';
import {
  BARS_VIEWBOX_WIDTH,
  LANES_VIEWBOX_WIDTH,
  barsHeight,
  barsMinuteToX,
  barsOutlineRect,
  lanesHeight,
  lanesMinuteToX,
  round1,
} from './dayMath';

afterEach(() => {
  cleanup();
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

const SAMPLE_HOUR_RATINGS: readonly ('best' | 'ok' | null)[] = Array.from({ length: 24 }, (_, h) =>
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

function setupEveryoneDay(overrides: Partial<EveryoneDayProps> = {}) {
  const onView = vi.fn();
  const onChange = vi.fn();
  const onClose = vi.fn();
  const onDateChange = vi.fn();

  const utils = render(
    <EveryoneDay
      open
      rows={SAMPLE_ROWS}
      hourRatings={SAMPLE_HOUR_RATINGS}
      rating="best"
      refLabel="EST day"
      startMinute={615}
      lengthMinutes={30}
      view="bars"
      onView={onView}
      onChange={onChange}
      answer={<p data-testid="mock-answer">Best 10:00–11:00 AM EST</p>}
      dateChip={<DateChip date="2026-12-12" today="2026-12-12" onChange={onDateChange} />}
      onClose={onClose}
      {...overrides}
    >
      <div data-testid="mock-children">When it works + Add to calendar</div>
    </EveryoneDay>,
  );

  return { ...utils, onView, onChange, onClose, onDateChange };
}

describe('EveryoneDay', () => {
  it('renders nothing when closed and dialog semantics when open', () => {
    const { container, rerender, getByRole, getByText, getByTestId } = setupEveryoneDay({
      open: false,
    });
    expect(container.innerHTML).toBe('');

    rerender(
      <EveryoneDay
        open
        rows={SAMPLE_ROWS}
        hourRatings={SAMPLE_HOUR_RATINGS}
        rating="best"
        refLabel="EST day"
        startMinute={615}
        lengthMinutes={30}
        view="bars"
        onView={() => {}}
        onChange={() => {}}
        answer={<p data-testid="mock-answer">Best 10:00–11:00 AM EST</p>}
        dateChip={<DateChip date="2026-12-12" today="2026-12-12" onChange={() => {}} />}
        onClose={() => {}}
      >
        <div data-testid="mock-children">When it works + Add to calendar</div>
      </EveryoneDay>,
    );

    const dialog = getByRole('dialog', { name: "Everyone's day" });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(getByText('3 zones · EST day')).toBeTruthy();
    expect(getByTestId('mock-answer')).toBeTruthy();
    expect(getByTestId('mock-children')).toBeTruthy();
  });

  it('bars render one outline rect per row + Everyone row at the right x for startMinute 615', () => {
    const { container, getByText } = setupEveryoneDay({ startMinute: 615, rating: 'best' });

    const outlines = container.querySelectorAll('rect.tf-everyone-bars__outline');
    expect(outlines).toHaveLength(SAMPLE_ROWS.length + 1);

    const expectedOutline = barsOutlineRect(615);
    const expectedX = String(round1(expectedOutline.x));
    const expectedW = String(round1(expectedOutline.width));

    // startMinute 615 is in the 10:00 pill (hour 10), x = 150.8
    expect(expectedX).toBe(String(round1(barsMinuteToX(600) - 1)));
    outlines.forEach((rect) => {
      expect(rect.getAttribute('x')).toBe(expectedX);
      expect(rect.getAttribute('width')).toBe(expectedW);
      expect(rect.getAttribute('rx')).toBe('11');
      expect(rect.getAttribute('stroke-width')).toBe('2.6');
    });

    // Per-zone gradients with 49 stops
    const grads = container.querySelectorAll('linearGradient');
    expect(grads).toHaveLength(SAMPLE_ROWS.length);
    expect(grads[0]?.querySelectorAll('stop')).toHaveLength(49);

    // Zone labels: truncation at 20 chars + timeLabel + daySuffix
    expect(getByText('Eastern Standard Ve… · UTC−5')).toBeTruthy();
    expect(getByText('8:45 PM +1')).toBeTruthy();

    // Everyone row pills and rating word
    expect(container.querySelectorAll('rect.tf-everyone-bars__all-best')).toHaveLength(1);
    expect(container.querySelectorAll('rect.tf-everyone-bars__all-ok')).toHaveLength(1);
    expect(container.querySelectorAll('rect.tf-everyone-bars__all-empty')).toHaveLength(22);
    expect(getByText('Best')).toBeTruthy();
  });

  it('shows rating word OK and "someone\'s asleep" on Everyone row', () => {
    const { getByText, rerender } = setupEveryoneDay({ rating: 'ok' });
    expect(getByText('OK')).toBeTruthy();

    rerender(
      <EveryoneDay
        open
        rows={SAMPLE_ROWS}
        hourRatings={SAMPLE_HOUR_RATINGS}
        rating="down"
        refLabel="EST day"
        startMinute={615}
        lengthMinutes={30}
        view="bars"
        onView={() => {}}
        onChange={() => {}}
        answer={<p>IST 8:45 PM too late</p>}
        dateChip={<DateChip date="2026-12-12" today="2026-12-12" onChange={() => {}} />}
        onClose={() => {}}
      >
        <div />
      </EveryoneDay>,
    );
    expect(getByText("someone's asleep")).toBeTruthy();
  });

  it('ArrowRight on bars with startMinute 615 calls onChange(660) and pointer picks whole hours', () => {
    const { getByRole, onChange } = setupEveryoneDay({ startMinute: 615, view: 'bars' });
    const slider = getByRole('slider') as unknown as SVGSVGElement;

    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    expect(onChange).toHaveBeenLastCalledWith(660);

    fireEvent.keyDown(slider, { key: 'ArrowLeft' });
    expect(onChange).toHaveBeenLastCalledWith(540);

    fireEvent.keyDown(slider, { key: 'Home' });
    expect(onChange).toHaveBeenLastCalledWith(0);

    fireEvent.keyDown(slider, { key: 'End' });
    expect(onChange).toHaveBeenLastCalledWith(1380);

    mockSvgRect(slider, BARS_VIEWBOX_WIDTH, barsHeight(SAMPLE_ROWS.length));
    // Click inside 2:00 PM hour pill (e.g. 14:25 = 865 min) -> snaps to 14:00 (840)
    fireEvent.pointerDown(slider, { pointerId: 1, button: 0, clientX: barsMinuteToX(865) });
    fireEvent.pointerMove(slider, { pointerId: 1, clientX: barsMinuteToX(975) });
    fireEvent.pointerUp(slider, { pointerId: 1 });
    expect(onChange).toHaveBeenNthCalledWith(5, 840);
    expect(onChange).toHaveBeenNthCalledWith(6, 960);
  });

  it('view switch calls onView and BeadLanes uses 15-min snap and ±15 arrows', () => {
    const { getByRole, rerender, onView, onChange } = setupEveryoneDay({
      startMinute: 600,
      view: 'bars',
    });

    const beadsRadio = getByRole('radio', { name: 'Beads' });
    const barsRadio = getByRole('radio', { name: 'Bars' });
    expect(barsRadio.getAttribute('aria-checked')).toBe('true');
    expect(beadsRadio.getAttribute('aria-checked')).toBe('false');

    fireEvent.click(beadsRadio);
    expect(onView).toHaveBeenCalledWith('beads');

    rerender(
      <EveryoneDay
        open
        rows={SAMPLE_ROWS}
        hourRatings={SAMPLE_HOUR_RATINGS}
        rating="best"
        refLabel="EST day"
        startMinute={600}
        lengthMinutes={30}
        view="beads"
        onView={onView}
        onChange={onChange}
        answer={<p>Best 10:00–11:00 AM EST</p>}
        dateChip={<DateChip date="2026-12-12" today="2026-12-12" onChange={() => {}} />}
        onClose={() => {}}
      >
        <div />
      </EveryoneDay>,
    );

    const slider = getByRole('slider') as unknown as SVGSVGElement;
    expect(slider.querySelectorAll('circle.tf-everyone-lanes__bead')).toHaveLength(
      SAMPLE_ROWS.length * 25,
    );
    expect(slider.querySelector('rect.tf-everyone-lanes__frame')).toBeTruthy();

    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    expect(onChange).toHaveBeenLastCalledWith(615);

    fireEvent.keyDown(slider, { key: 'ArrowLeft' });
    expect(onChange).toHaveBeenLastCalledWith(585);

    fireEvent.keyDown(slider, { key: 'ArrowRight', shiftKey: true });
    expect(onChange).toHaveBeenLastCalledWith(660);

    mockSvgRect(slider, LANES_VIEWBOX_WIDTH, lanesHeight(SAMPLE_ROWS.length));
    fireEvent.pointerDown(slider, { pointerId: 2, button: 0, clientX: lanesMinuteToX(732) });
    fireEvent.pointerUp(slider, { pointerId: 2 });
    expect(onChange).toHaveBeenLastCalledWith(735);
  });

  it('chevron, Escape, and downward swipe > 24 px on top bar call onClose', () => {
    const { getByRole, getByTestId, onClose } = setupEveryoneDay();

    fireEvent.click(getByRole('button', { name: 'Back to the map' }));
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);

    const topBar = getByTestId('everyone-top');
    // Small drag <= 24 px does not close
    fireEvent.pointerDown(topBar, { pointerId: 3, clientY: 20 });
    fireEvent.pointerUp(window, { pointerId: 3, clientY: 44 });
    expect(onClose).toHaveBeenCalledTimes(2);

    // Downward swipe > 24 px closes
    fireEvent.pointerDown(topBar, { pointerId: 4, clientY: 20 });
    fireEvent.pointerUp(window, { pointerId: 4, clientY: 45 });
    expect(onClose).toHaveBeenCalledTimes(3);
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
