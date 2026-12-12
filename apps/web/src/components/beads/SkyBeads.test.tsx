// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { BEADS_VIEWBOX_WIDTH, minuteToX, nowChipX } from './beadsMath';
import { SkyBeads, type SkyBeadsProps } from './SkyBeads';

afterEach(() => {
  cleanup();
});

const emptyHours: ('best' | 'ok' | null)[] = Array.from({ length: 24 }, () => null);
const sampleHours: ('best' | 'ok' | null)[] = Array.from({ length: 24 }, (_, h) =>
  h === 10 ? 'best' : h === 20 ? 'ok' : null,
);

const baseProps: SkyBeadsProps = {
  startMinute: 615, // 10:15 AM
  lengthMinutes: 30,
  nowMinute: 615,
  zoneCode: 'EST',
  rating: 'best',
  windows: [
    { startMinute: 600, lastStartMinute: 630, rating: 'best' },
    { startMinute: 1200, lastStartMinute: 1200, rating: 'ok' },
  ],
  hourRatings: sampleHours,
  marks: 'brackets',
  onChange: () => {},
  onNow: () => {},
};

function setup(overrides: Partial<SkyBeadsProps> = {}) {
  const onChange = vi.fn();
  const onNow = vi.fn();
  const utils = render(
    <SkyBeads {...baseProps} onChange={onChange} onNow={onNow} {...overrides} />,
  );
  const slider = utils.getByRole('slider');
  return { ...utils, slider, onChange, onNow };
}

function mockSvgRect(svg: SVGSVGElement): void {
  vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({
    left: 0,
    top: 0,
    width: BEADS_VIEWBOX_WIDTH,
    height: 104,
    right: BEADS_VIEWBOX_WIDTH,
    bottom: 104,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  } as DOMRect);
  (svg as unknown as Record<string, unknown>).setPointerCapture = vi.fn();
  (svg as unknown as Record<string, unknown>).hasPointerCapture = () => true;
  (svg as unknown as Record<string, unknown>).releasePointerCapture = vi.fn();
}

describe('SkyBeads', () => {
  it('renders 25 bead circles and slider ARIA attributes', () => {
    const { container, slider } = setup();
    expect(container.querySelectorAll('circle.tf-beads__bead')).toHaveLength(25);
    expect(slider.getAttribute('tabindex')).toBe('0');
    expect(slider.getAttribute('aria-label')).toBe('Meeting time, midnight to midnight EST');
    expect(slider.getAttribute('aria-valuemin')).toBe('0');
    expect(slider.getAttribute('aria-valuemax')).toBe('1410');
    expect(slider.getAttribute('aria-valuenow')).toBe('615');
    expect(slider.getAttribute('aria-valuetext')).toBe('10:15 AM EST');
    expect(slider.getAttribute('viewBox')).toBe('0 0 362 104');
    expect((slider as unknown as SVGSVGElement).style.touchAction).toBe('none');
  });

  it('handles keyboard steps (15 min, Shift 60 min, Home, End)', () => {
    const { slider, onChange } = setup({ startMinute: 600 });

    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    expect(onChange).toHaveBeenLastCalledWith(615);

    fireEvent.keyDown(slider, { key: 'ArrowUp' });
    expect(onChange).toHaveBeenLastCalledWith(615);

    fireEvent.keyDown(slider, { key: 'ArrowLeft' });
    expect(onChange).toHaveBeenLastCalledWith(585);

    fireEvent.keyDown(slider, { key: 'ArrowDown' });
    expect(onChange).toHaveBeenLastCalledWith(585);

    fireEvent.keyDown(slider, { key: 'ArrowRight', shiftKey: true });
    expect(onChange).toHaveBeenLastCalledWith(660);

    fireEvent.keyDown(slider, { key: 'ArrowLeft', shiftKey: true });
    expect(onChange).toHaveBeenLastCalledWith(540);

    fireEvent.keyDown(slider, { key: 'Home' });
    expect(onChange).toHaveBeenLastCalledWith(0);

    fireEvent.keyDown(slider, { key: 'End' });
    expect(onChange).toHaveBeenLastCalledWith(1410);
  });

  it('shows bubble text for each rating and omits rating when null', () => {
    const { getByText, rerender } = setup({ rating: null });
    expect(getByText('10:15 AM EST')).toBeTruthy();

    rerender(<SkyBeads {...baseProps} rating="best" />);
    expect(getByText('10:15 AM EST · Best')).toBeTruthy();

    rerender(<SkyBeads {...baseProps} rating="ok" />);
    expect(getByText('10:15 AM EST · OK')).toBeTruthy();

    rerender(<SkyBeads {...baseProps} rating="down" />);
    expect(getByText("10:15 AM EST · someone's asleep")).toBeTruthy();
  });

  it('shows Now chip when >= 15 min from snapped now, absent when close or null', () => {
    // At nowMinute=615 and startMinute=615: triangle shown, Now chip absent.
    const { container, queryByRole, rerender } = setup({ startMinute: 615, nowMinute: 615 });
    expect(container.querySelector('.tf-beads__now-tri')).toBeTruthy();
    expect(queryByRole('button', { name: 'Back to now' })).toBeNull();

    // Date is not today (nowMinute=null): no triangle, no Now chip.
    rerender(<SkyBeads {...baseProps} startMinute={615} nowMinute={null} />);
    expect(container.querySelector('.tf-beads__now-tri')).toBeNull();
    expect(queryByRole('button', { name: 'Back to now' })).toBeNull();
  });

  it('places Now chip on the far side, calls onNow on click, and does not start a drag', () => {
    const onChange = vi.fn();
    const onNow = vi.fn();
    const { container, getByRole, rerender } = render(
      <SkyBeads
        {...baseProps}
        startMinute={300}
        nowMinute={900}
        onChange={onChange}
        onNow={onNow}
      />,
    );
    const svg = container.querySelector('svg') as SVGSVGElement;
    mockSvgRect(svg);

    const nowBtn = getByRole('button', { name: 'Back to now' });
    expect(nowBtn.querySelector('rect')?.getAttribute('x')).toBe(String(nowChipX('right')));

    // pointerdown on Now chip must not start a drag or call onChange.
    fireEvent.pointerDown(nowBtn, { pointerId: 1, button: 0, clientX: 320 });
    fireEvent.pointerMove(svg, { pointerId: 1, clientX: minuteToX(120) });
    fireEvent.pointerUp(svg, { pointerId: 1 });
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.click(nowBtn);
    expect(onNow).toHaveBeenCalledTimes(1);

    // Ball on right half -> Now chip moves to left side.
    rerender(
      <SkyBeads
        {...baseProps}
        startMinute={1080}
        nowMinute={300}
        onChange={onChange}
        onNow={onNow}
      />,
    );
    expect(
      getByRole('button', { name: 'Back to now' }).querySelector('rect')?.getAttribute('x'),
    ).toBe(String(nowChipX('left')));
  });

  it('renders brackets, band, dots when rated and hides marks when rating is null', () => {
    const { container, getByText, queryByText, rerender } = setup({ marks: 'brackets' });
    expect(getByText('Best')).toBeTruthy();
    expect(getByText('OK')).toBeTruthy();
    expect(container.querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 362 104');

    rerender(<SkyBeads {...baseProps} marks="band" />);
    expect(container.querySelectorAll('.tf-beads__band')).toHaveLength(2);
    expect(container.querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 362 88');

    rerender(<SkyBeads {...baseProps} marks="dots" />);
    expect(container.querySelectorAll('.tf-beads__dot--best')).toHaveLength(1);
    expect(container.querySelectorAll('.tf-beads__dot--ok')).toHaveLength(1);

    // Unrated (fewer than 2 zones): no marks rendered even with brackets/windows.
    rerender(<SkyBeads {...baseProps} rating={null} marks="brackets" hourRatings={emptyHours} />);
    expect(queryByText('Best')).toBeNull();
    expect(queryByText('OK')).toBeNull();
    expect(container.querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 362 88');
  });

  it('never re-mounts the <svg> element across a pointer drag', () => {
    const seen: number[] = [];
    function Harness() {
      const [start, setStart] = useState(600);
      return (
        <SkyBeads
          {...baseProps}
          startMinute={start}
          onChange={(m) => {
            seen.push(m);
            setStart(m);
          }}
        />
      );
    }

    const { container, getByRole } = render(<Harness />);
    const svgBefore = getByRole('slider') as unknown as SVGSVGElement;
    mockSvgRect(svgBefore);

    // Pointer down near 6:00 AM (360 min), drag to 12:15 PM (735 min), release.
    fireEvent.pointerDown(svgBefore, { pointerId: 1, button: 0, clientX: minuteToX(364) });
    fireEvent.pointerMove(svgBefore, { pointerId: 1, clientX: minuteToX(734) });
    fireEvent.pointerUp(svgBefore, { pointerId: 1 });

    const svgAfter = container.querySelector('svg') as unknown as SVGSVGElement;
    expect(svgAfter).toBe(svgBefore);
    expect(svgBefore.isConnected).toBe(true);
    expect(seen).toEqual([360, 735]);
    expect(svgAfter.getAttribute('aria-valuenow')).toBe('735');
    expect(svgAfter.getAttribute('aria-valuetext')).toBe('12:15 PM EST');
  });
});
