// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { BEADS_VIEWBOX_WIDTH, minuteToX, round1 } from './beadsMath';
import { SkyBeads, type SkyBeadsProps } from './SkyBeads';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const WINDOWS: SkyBeadsProps['windows'] = [
  { startMinute: 540, lastStartMinute: 585, rating: 'best' },
  { startMinute: 660, lastStartMinute: 690, rating: 'ok' },
];

const baseProps: SkyBeadsProps = {
  startMinute: 615, // 10:15 am
  lengthMinutes: 30,
  nowMinute: 615,
  zoneCode: 'EST',
  rating: 'best',
  windows: WINDOWS,
  leastBadMinutes: [],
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

function mockSvgRect(svg: SVGSVGElement, width = BEADS_VIEWBOX_WIDTH): void {
  vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({
    left: 0,
    top: 0,
    width,
    height: 110,
    right: width,
    bottom: 110,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  } as DOMRect);
  (svg as unknown as Record<string, unknown>).setPointerCapture = vi.fn();
  (svg as unknown as Record<string, unknown>).hasPointerCapture = () => true;
  (svg as unknown as Record<string, unknown>).releasePointerCapture = vi.fn();
}

/** Let the rAF-batched drag redraw land. */
async function settle(): Promise<void> {
  await act(async () => {
    await new Promise<void>((resolve) => {
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => resolve());
      } else {
        setTimeout(resolve, 25);
      }
    });
  });
}

function texts(container: Element, selector: string): string[] {
  return [...container.querySelectorAll(selector)].map((node) => node.textContent ?? '');
}

describe('the time bar', () => {
  it('draws a fixed 362 × 110 bar of 25 beads on the viewer’s day', () => {
    const { container, slider } = setup();
    expect(slider.getAttribute('viewBox')).toBe('0 0 362 110');
    const beads = container.querySelectorAll('circle.tf-beads__bead');
    expect(beads).toHaveLength(25);
    expect(beads[0]?.getAttribute('cx')).toBe('22');
    expect(beads[12]?.getAttribute('cx')).toBe('181');
    expect(beads[24]?.getAttribute('cx')).toBe('340');
    beads.forEach((bead) => expect(bead.getAttribute('cy')).toBe('56'));
    // the bead under the ball swells, the far ones sit at rest
    expect(container.querySelector('circle.tf-beads__bead')?.getAttribute('r')).toBe('5.4');
    expect(beads[10]?.getAttribute('r')).toBe('11.3'); // 0.25 h from the ball
  });

  it('keeps the same height before and after the second zone arrives', () => {
    const { container, rerender } = setup({ rating: null, windows: [], leastBadMinutes: [615] });
    const before = container.querySelector('svg')?.getAttribute('viewBox');
    const bottomBefore = texts(container, '.tf-beads__label')[0];
    rerender(<SkyBeads {...baseProps} />);
    expect(container.querySelector('svg')?.getAttribute('viewBox')).toBe(before);
    expect(texts(container, '.tf-beads__label')[0]).toBe(bottomBefore);
    expect(texts(container, '.tf-beads__label')).toEqual([
      '12 am',
      '6 am',
      'noon',
      '6 pm',
      '12 am',
    ]);
  });

  it('exposes the slider semantics the README asks for', () => {
    const { slider } = setup({ startMinute: 615 });
    expect(slider.getAttribute('role')).toBe('slider');
    expect(slider.getAttribute('tabindex')).toBe('0');
    expect(slider.getAttribute('aria-label')).toBe(
      'Time bar: meeting time, midnight to midnight EST',
    );
    expect(slider.getAttribute('aria-valuemin')).toBe('0');
    expect(slider.getAttribute('aria-valuemax')).toBe('1410');
    expect(slider.getAttribute('aria-valuenow')).toBe('615');
    expect(slider.getAttribute('aria-valuetext')).toBe('10:15 am EST');
    expect((slider as unknown as SVGSVGElement).style.touchAction).toBe('none');
  });

  it('words the bubble only Best / OK / Least bad, and sizes it 206 / 146', () => {
    const { container, rerender } = setup();
    const bubble = () => container.querySelector('rect.tf-beads__bubble');
    expect(bubble()?.getAttribute('width')).toBe('206');
    expect(bubble()?.getAttribute('height')).toBe('27');
    expect(bubble()?.getAttribute('y')).toBe('1');
    expect(bubble()?.getAttribute('rx')).toBe('13.5');
    expect(texts(container, '.tf-beads__bubble-text')).toEqual(['10:15 am EST · Best']);

    rerender(<SkyBeads {...baseProps} rating="ok" />);
    expect(texts(container, '.tf-beads__bubble-text')).toEqual(['10:15 am EST · OK']);

    // a bad time just shows the time
    rerender(<SkyBeads {...baseProps} rating="down" />);
    expect(texts(container, '.tf-beads__bubble-text')).toEqual(['10:15 am EST']);

    // least bad only when nothing is Best or OK and the ball is near a least-bad start
    rerender(<SkyBeads {...baseProps} rating="down" windows={[]} leastBadMinutes={[600]} />);
    expect(texts(container, '.tf-beads__bubble-text')).toEqual(['10:15 am EST · Least bad']);

    // not rated: 146 wide, plain time
    rerender(<SkyBeads {...baseProps} rating={null} windows={[]} leastBadMinutes={[]} />);
    expect(bubble()?.getAttribute('width')).toBe('146');
    expect(texts(container, '.tf-beads__bubble-text')).toEqual(['10:15 am EST']);

    expect(container.textContent).not.toContain("someone's asleep");
  });

  it('keeps the bubble 4 units inside each end of the bar', () => {
    const { container, rerender } = setup({ startMinute: 0 });
    const bubble = container.querySelector('rect.tf-beads__bubble')!;
    expect(bubble.getAttribute('x')).toBe('4');
    rerender(<SkyBeads {...baseProps} startMinute={1410} />);
    expect(container.querySelector('rect.tf-beads__bubble')?.getAttribute('x')).toBe('152');
  });

  it('draws Best solid and OK dotted brackets at y 70 with labels at y 90', () => {
    const { container } = setup();
    const paths = [...container.querySelectorAll('path.tf-beads__bracket')];
    expect(paths).toHaveLength(2);
    expect(paths[0]?.getAttribute('d')).toBe('M135.9 70v6h21.9v-6');
    expect(paths[0]?.getAttribute('stroke-width')).toBe('2.4');
    expect(paths[0]?.getAttribute('stroke-dasharray')).toBeNull();
    expect(paths[0]?.getAttribute('stroke-linecap')).toBe('round');
    expect(paths[1]?.getAttribute('stroke-width')).toBe('2.8');
    expect(paths[1]?.getAttribute('stroke-dasharray')).toBe('0.1 5');
    expect(texts(container, '.tf-beads__bracket-text')).toEqual(['Best', 'OK']);
    const labels = [...container.querySelectorAll('text.tf-beads__bracket-text')];
    expect(labels[0]?.getAttribute('y')).toBe('90');
    expect(labels[0]?.getAttribute('x')).toBe('146.8');
    expect(labels[1]?.getAttribute('x')).toBe('177.8');
  });

  it('labels every least-bad bracket in grey dotted when nothing is Best or OK', () => {
    const { container } = setup({ rating: 'down', windows: [], leastBadMinutes: [480, 1200] });
    const paths = [...container.querySelectorAll('path.tf-beads__bracket')];
    expect(paths).toHaveLength(2);
    expect(paths[0]?.getAttribute('d')).toBe('M117.7 70v6h24v-6');
    expect(paths[0]?.getAttribute('class')).toContain('tf-beads__bracket--least-bad');
    expect(paths[0]?.getAttribute('stroke-width')).toBe('2.8');
    expect(paths[0]?.getAttribute('stroke-dasharray')).toBe('0.1 5');
    expect(texts(container, '.tf-beads__bracket-text')).toEqual(['Least bad', 'Least bad']);
  });

  it('shows no brackets while the meeting has fewer than two zones', () => {
    const { container } = setup({ rating: null, windows: [], leastBadMinutes: [600] });
    expect(container.querySelectorAll('path.tf-beads__bracket')).toHaveLength(0);
    expect(container.querySelector('.tf-beads__marks')).toBeNull();
  });

  it('fades the brackets in when they first appear', () => {
    const { container, rerender } = setup({ rating: null, windows: [] });
    expect(container.querySelector('.tf-beads__marks')).toBeNull();
    rerender(<SkyBeads {...baseProps} />);
    expect(container.querySelector('.tf-beads__marks--fresh')).not.toBeNull();
    // and not on a bar that was rated from the start
    const second = render(<SkyBeads {...baseProps} />);
    expect(second.container.querySelector('.tf-beads__marks--fresh')).toBeNull();
  });

  it('always shows all five fixed labels, in the regular label style (ADR-0027)', () => {
    const { container, rerender } = setup({ startMinute: 600 });
    expect(texts(container, '.tf-beads__label')).toEqual([
      '12 am',
      '6 am',
      'noon',
      '6 pm',
      '12 am',
    ]);
    expect(container.querySelector('.tf-beads__label--strong')).toBeNull();
    // the fixed labels sit at y 107
    const fixed = [...container.querySelectorAll('text.tf-beads__label')];
    fixed.forEach((label) => expect(label.getAttribute('y')).toBe('107'));
    rerender(<SkyBeads {...baseProps} startMinute={1140} rating="ok" />); // 19:00
    expect(texts(container, '.tf-beads__label')).toEqual([
      '12 am',
      '6 am',
      'noon',
      '6 pm',
      '12 am',
    ]);
    expect(container.querySelector('.tf-beads__label--strong')).toBeNull();
  });

  it('shows the now marker only on today, and fades its word under the ball', () => {
    const { container, rerender } = setup({ startMinute: 615, nowMinute: 615 });
    const marker = container.querySelector<SVGGElement>('.tf-beads__now')!;
    expect(marker.getAttribute('visibility')).toBe('visible');
    expect(texts(marker, '.tf-beads__now-word')).toEqual(['now']);
    expect(marker.querySelector('text')?.getAttribute('y')).toBe('37');
    expect(marker.querySelector('path')?.getAttribute('d')).toBe('M153.3 39.5h9l-4.5 5.5z');
    expect(marker.querySelector('text')?.style.opacity).toBe('0'); // the ball sits on it

    rerender(<SkyBeads {...baseProps} startMinute={615} nowMinute={900} />);
    expect(marker.querySelector('text')?.style.opacity).toBe('1');
    expect(container.querySelector('.tf-beads__now')).toBe(marker); // kept between redraws

    rerender(<SkyBeads {...baseProps} nowMinute={null} />);
    expect(container.querySelector('.tf-beads__now')?.getAttribute('visibility')).toBe('hidden');
  });

  it('fades the now word and the pointer together under the ball (ADR-0028)', () => {
    const { container, rerender } = setup({ startMinute: 615, nowMinute: 615 });
    const word = container.querySelector<SVGGraphicsElement>('.tf-beads__now-word')!;
    const pointer = container.querySelector<SVGGraphicsElement>('.tf-beads__now-pointer')!;
    expect(word.style.opacity).toBe('0');
    expect(pointer.style.opacity).toBe('0');

    rerender(<SkyBeads {...baseProps} startMinute={900} nowMinute={615} />);
    expect(word.style.opacity).toBe('1');
    expect(pointer.style.opacity).toBe('1');
  });

  it('clicking the now marker moves the time to now', () => {
    const { container, onNow } = setup({ startMinute: 900, nowMinute: 615 });
    const marker = container.querySelector<SVGGElement>('.tf-beads__now')!;
    fireEvent.click(marker as unknown as HTMLElement);
    expect(onNow).toHaveBeenCalledTimes(1);
  });

  it('steps with the keyboard (15 / Shift 60 / Home / End) and never onto now', () => {
    const { slider, onChange } = setup({ startMinute: 600, nowMinute: 613 });
    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    expect(onChange).toHaveBeenLastCalledWith(615);
    fireEvent.keyDown(slider, { key: 'ArrowLeft' });
    expect(onChange).toHaveBeenLastCalledWith(585);
    fireEvent.keyDown(slider, { key: 'ArrowUp', shiftKey: true });
    expect(onChange).toHaveBeenLastCalledWith(660);
    fireEvent.keyDown(slider, { key: 'ArrowDown', shiftKey: true });
    expect(onChange).toHaveBeenLastCalledWith(540);
    fireEvent.keyDown(slider, { key: 'Home' });
    expect(onChange).toHaveBeenLastCalledWith(0);
    fireEvent.keyDown(slider, { key: 'End' });
    expect(onChange).toHaveBeenLastCalledWith(1410);
    expect(onChange.mock.calls.flat()).not.toContain(613);
  });

  it('jumps on press, drags in 15-minute steps and never replaces the bar', async () => {
    const seen: number[] = [];
    function Harness() {
      const [start, setStart] = useState(600);
      return (
        <SkyBeads
          {...baseProps}
          startMinute={start}
          nowMinute={null}
          onChange={(m) => {
            seen.push(m);
            setStart(m);
          }}
        />
      );
    }
    const { container } = render(<Harness />);
    const svgBefore = container.querySelector('svg') as SVGSVGElement;
    mockSvgRect(svgBefore);

    // press at 6:04 → jumps to 6:00 at once
    fireEvent.pointerDown(svgBefore, { pointerId: 1, button: 0, clientX: minuteToX(364) });
    expect(seen).toEqual([360]);

    // two moves inside one frame are batched into one change
    fireEvent.pointerMove(svgBefore, { pointerId: 1, clientX: minuteToX(604) });
    fireEvent.pointerMove(svgBefore, { pointerId: 1, clientX: minuteToX(734) });
    expect(seen).toEqual([360]);
    await settle();
    expect(seen).toEqual([360, 735]);

    fireEvent.pointerUp(svgBefore, { pointerId: 1 });
    expect(container.querySelector('svg')).toBe(svgBefore);
    expect(svgBefore.isConnected).toBe(true);
    expect(svgBefore.getAttribute('aria-valuenow')).toBe('735');
    expect(svgBefore.getAttribute('aria-valuetext')).toBe('12:15 pm EST');
    expect(round1(minuteToX(735))).toBe(184.3);
  });

  it('snaps onto now within 10 minutes while dragging on today', async () => {
    const onChange = vi.fn();
    const { slider } = setup({ startMinute: 300, nowMinute: 613, onChange });
    mockSvgRect(slider as unknown as SVGSVGElement);
    fireEvent.pointerDown(slider as unknown as SVGSVGElement, {
      pointerId: 7,
      button: 0,
      clientX: minuteToX(604), // 9 minutes before now → exactly now
    });
    expect(onChange).toHaveBeenLastCalledWith(613);
    await settle();
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('scales pointer x by the rendered width, not the viewBox', () => {
    const onChange = vi.fn();
    const { slider } = setup({ startMinute: 0, nowMinute: null, onChange });
    mockSvgRect(slider as unknown as SVGSVGElement, 724); // 2× the viewBox
    fireEvent.pointerDown(slider as unknown as SVGSVGElement, {
      pointerId: 3,
      button: 0,
      clientX: minuteToX(360) * 2,
    });
    expect(onChange).toHaveBeenLastCalledWith(360);
  });
});
