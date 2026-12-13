// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PolarMap } from '../PolarMap';
import {
  RimSunLayer,
  SUN_VALUE_MAX,
  SUN_VALUE_MIN,
  sunSliderValue,
  utcSunValue,
} from './RimSunLayer';

afterEach(() => {
  cleanup();
});

const WORKED_LABEL =
  'Map seen from above the North Pole at 10:00 AM EST. Pie slices are hourly ' +
  'time zones, shaded like the sky there. Added: EST, PST, IST.';

describe('sunSliderValue (README "The sun", "Accessibility")', () => {
  it("reads the instant the map is labelled with, as the sun's value", () => {
    expect(sunSliderValue(WORKED_LABEL)).toEqual({ minute: 600, text: '10:00 AM EST' });
  });

  it('handles the midnight and noon edges of the 12-hour clock', () => {
    expect(sunSliderValue('Map ... at 12:00 AM EST.')).toEqual({
      minute: 0,
      text: '12:00 AM EST',
    });
    expect(sunSliderValue('Map ... at 12:07 AM EST.')).toEqual({
      minute: 7,
      text: '12:07 AM EST',
    });
    expect(sunSliderValue('Map ... at 12:00 PM EST.')).toEqual({
      minute: 720,
      text: '12:00 PM EST',
    });
    expect(sunSliderValue('Map ... at 11:45 PM UTC−9.')).toEqual({
      minute: 1425,
      text: '11:45 PM UTC−9',
    });
  });

  it('says nothing when the label names no time', () => {
    expect(sunSliderValue('World map seen from above the North Pole.')).toBeNull();
  });

  it('falls back to the same instant in UTC, never to no value', () => {
    const value = utcSunValue(Date.UTC(2026, 11, 7, 15, 0, 0));
    expect(value.minute).toBe(900);
    expect(value.text).toBe('3:00 PM UTC');
    // Just before midnight UTC wraps to the start of the day.
    expect(utcSunValue(Date.UTC(2026, 11, 8, 0, 0, 0)).minute).toBe(0);
  });
});

describe('the sun as a slider', () => {
  it('carries role, name and the live value the design promises', () => {
    const { container } = render(
      <svg>
        <RimSunLayer
          instantMs={Date.UTC(2026, 11, 7, 15, 0, 0)}
          onSunDrag={vi.fn()}
          value={{ minute: 600, text: '10:00 AM EST' }}
        />
      </svg>,
    );
    const sun = container.querySelector<SVGGElement>('.tf-map-rim-sun')!;
    expect(sun.getAttribute('role')).toBe('slider');
    expect(sun.getAttribute('aria-label')).toBe('Drag the sun to change the time');
    expect(sun.getAttribute('aria-valuemin')).toBe(String(SUN_VALUE_MIN));
    expect(sun.getAttribute('aria-valuemax')).toBe(String(SUN_VALUE_MAX));
    expect(SUN_VALUE_MIN).toBe(0);
    expect(SUN_VALUE_MAX).toBe(1439);
    expect(sun.getAttribute('aria-valuenow')).toBe('600');
    expect(sun.getAttribute('aria-valuetext')).toBe('10:00 AM EST');
  });

  it('still names a value when the caller gives no viewer clock', () => {
    const { container } = render(
      <svg>
        <RimSunLayer instantMs={Date.UTC(2026, 11, 7, 15, 0, 0)} onSunDrag={vi.fn()} />
      </svg>,
    );
    const sun = container.querySelector<SVGGElement>('.tf-map-rim-sun')!;
    expect(sun.getAttribute('aria-valuenow')).toBe('900');
    expect(sun.getAttribute('aria-valuetext')).toBe('3:00 PM UTC');
  });

  it('is silent and unlabelled when it cannot be dragged', () => {
    const { container } = render(
      <svg>
        <RimSunLayer instantMs={Date.UTC(2026, 11, 7, 15, 0, 0)} />
      </svg>,
    );
    const sun = container.querySelector<SVGGElement>('.tf-map-rim-sun')!;
    expect(sun.getAttribute('role')).toBeNull();
    expect(sun.getAttribute('aria-valuenow')).toBeNull();
    expect(sun.getAttribute('aria-valuemin')).toBeNull();
    expect(sun.getAttribute('aria-valuetext')).toBeNull();
  });

  it('the hero map announces the time its own label names', () => {
    const { container } = render(
      <PolarMap
        instantMs={Date.UTC(2026, 11, 7, 15, 0, 0)}
        slices={[]}
        added={[]}
        variant="hero"
        onPick={vi.fn()}
        onSunDrag={vi.fn()}
        label={WORKED_LABEL}
      />,
    );
    const sun = container.querySelector<SVGGElement>('.tf-map-rim-sun')!;
    expect(sun.getAttribute('aria-valuenow')).toBe('600');
    expect(sun.getAttribute('aria-valuetext')).toBe('10:00 AM EST');
  });

  it('the announced value follows the meeting start', () => {
    const { container, rerender } = render(
      <PolarMap
        instantMs={Date.UTC(2026, 11, 7, 15, 15, 0)}
        slices={[]}
        added={[]}
        variant="hero"
        onPick={vi.fn()}
        onSunDrag={vi.fn()}
        label="Map seen from above the North Pole at 10:15 AM EST. Added: none."
      />,
    );
    expect(
      container.querySelector<SVGGElement>('.tf-map-rim-sun')!.getAttribute('aria-valuenow'),
    ).toBe('615');
    rerender(
      <PolarMap
        instantMs={Date.UTC(2026, 11, 7, 15, 30, 0)}
        slices={[]}
        added={[]}
        variant="hero"
        onPick={vi.fn()}
        onSunDrag={vi.fn()}
        label="Map seen from above the North Pole at 10:30 AM EST. Added: none."
      />,
    );
    expect(
      container.querySelector<SVGGElement>('.tf-map-rim-sun')!.getAttribute('aria-valuenow'),
    ).toBe('630');
  });
});
