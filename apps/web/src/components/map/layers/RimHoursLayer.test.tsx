import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { subsolarPoint } from '@time-finder/geo';

import { RimHoursLayer } from './RimHoursLayer';

/** The labels the layer actually drew, in document order. */
function drawnLabels(html: string): string[] {
  return [...html.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((match) => match[1]!);
}

/**
 * Round 19 fix #1: the '12P' rim label and the rim sun both sit on the noon
 * meridian, so on the phone they printed on top of each other. The label yields
 * to the sun; the neighbours 45° away stay.
 */
describe('RimHoursLayer vs the rim sun (round 19 fix #1)', () => {
  const render = (iso: string, south = false) =>
    drawnLabels(
      renderToStaticMarkup(createElement(RimHoursLayer, { instantMs: Date.parse(iso), south })),
    );

  it('hides 12P under the sun at noon UTC and keeps 3P/9A', () => {
    const iso = '2026-12-09T12:00:00Z';
    expect(Math.abs(subsolarPoint(Date.parse(iso)).lon)).toBeLessThan(5); // noon near lon 0
    const labels = render(iso);
    expect(labels).not.toContain('12P');
    expect(labels).toContain('3P');
    expect(labels).toContain('9A');
    expect(labels).toHaveLength(7);
  });

  it('hides the noon label at every season (equation of time stays inside the clearance)', () => {
    for (const iso of [
      '2026-02-12T12:00:00Z', // eqt ~ +14 min, the largest westward wobble
      '2026-05-14T12:00:00Z',
      '2026-07-04T12:00:00Z',
      '2026-11-01T12:00:00Z',
    ]) {
      const labels = render(iso);
      expect(labels, iso).toHaveLength(7);
      expect(labels, iso).not.toContain('12P');
    }
  });

  it('hides it on the south-pole mirror too and shifts the remaining labels', () => {
    const north = render('2026-12-09T02:30:00Z');
    const south = render('2026-12-09T02:30:00Z', true);
    expect(north).toEqual(south);
    expect(north).not.toContain('12P');
    expect(north).toContain('3A');
  });
});
