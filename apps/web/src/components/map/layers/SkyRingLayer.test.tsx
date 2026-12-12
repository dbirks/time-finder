// @vitest-environment jsdom
import { render } from '@testing-library/react';
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';

import { subsolarPoint } from '@time-finder/geo';
import { C, pt, R, RING_R, RING_WIDTH } from '../geometry';
import { RimSunLayer } from './RimSunLayer';
import { RING_LABEL_FONT_SIZE, SKY_RING_EXTENT, SkyRingLayer } from './SkyRingLayer';

/** The rim sun (`RimSunLayer`): body at R + 4, ray tips 31 units out. */
const SUN_BODY_R = R + 4;
const SUN_REACH = 33.5;

const MARKER_TEXTS = ['7 AM morning', 'noon', '7 PM evening', 'midnight'];

/** Instants that put the ring's markers round the whole compass. */
const INSTANTS = [
  '2026-12-14T15:00:00Z',
  '2026-12-14T16:15:00Z',
  '2026-12-14T19:30:00Z',
  '2026-12-15T00:45:00Z',
  '2026-06-21T03:45:00Z',
  '2026-03-20T22:00:00Z',
] as const;

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
  text: string;
}

function draw(instantMs: number, south: boolean) {
  const { container } = render(
    createElement(
      'svg',
      null,
      createElement(SkyRingLayer, { instantMs, showLabelsAndMarkers: true, south }),
      createElement(RimSunLayer, { instantMs, south }),
    ),
  );
  const pills: Rect[] = [];
  for (const g of container.querySelectorAll('g > g')) {
    const rect = g.querySelector(':scope > rect');
    const text = g.querySelector(':scope > text');
    if (rect === null || text === null) continue;
    const label = text.textContent ?? '';
    if (!MARKER_TEXTS.includes(label)) continue;
    pills.push({
      x: Number(rect.getAttribute('x')),
      y: Number(rect.getAttribute('y')),
      w: Number(rect.getAttribute('width')),
      h: Number(rect.getAttribute('height')),
      text: label,
    });
  }
  const hours = [...container.querySelectorAll('.tf-map-hour-label')].map((el) => ({
    label: el.textContent ?? '',
    x: Number(el.getAttribute('x')),
    y: Number(el.getAttribute('y')),
    size: Number(el.getAttribute('font-size')),
  }));
  const sun = container.querySelector('.tf-map-rim-sun circle')!;
  return {
    container,
    pills,
    hours,
    sun: { x: Number(sun.getAttribute('cx')), y: Number(sun.getAttribute('cy')) },
  };
}

const centreOf = (box: Rect): [number, number] => [box.x + box.w / 2, box.y + box.h / 2];
const radiusOf = (box: Rect): number => {
  const [x, y] = centreOf(box);
  return Math.hypot(x - C, y - C);
};

/** Shortest distance from the rim sun's circle to a drawn box; negative = overlap. */
function gapToSun(box: Rect, sun: { x: number; y: number }): number {
  const nx = Math.max(box.x, Math.min(sun.x, box.x + box.w));
  const ny = Math.max(box.y, Math.min(sun.y, box.y + box.h));
  return Math.hypot(sun.x - nx, sun.y - ny) - SUN_REACH;
}

/** Corner farthest from the disc centre, plus half the 2-unit pill stroke. */
function outerExtent(box: Rect): number {
  let worst = 0;
  for (const [px = 0, py = 0] of [
    [box.x, box.y],
    [box.x + box.w, box.y],
    [box.x, box.y + box.h],
    [box.x + box.w, box.y + box.h],
  ]) {
    worst = Math.max(worst, Math.hypot(px - C, py - C) + 1);
  }
  return worst;
}

describe('SkyRingLayer layout (ADR-0019 item 1, r19-polish)', () => {
  it('sizes the ring text for the desktop disc', () => {
    // 24 units of the ~960 unit box PolarMap draws: 12 px on the 479 px map at
    // 1440x900, 9.5 px at 1280x800. Below ~22 the brief's floor is missed.
    expect(RING_LABEL_FONT_SIZE).toBeGreaterThanOrEqual(22);
    const { hours } = draw(Date.parse(INSTANTS[0]), false);
    expect(hours.length).toBeGreaterThan(6);
    for (const hour of hours) expect(hour.size).toBe(RING_LABEL_FONT_SIZE);
  });

  it('keeps every pill corner inside the extent the viewBox is built from', () => {
    for (const iso of INSTANTS) {
      for (const south of [false, true]) {
        const { pills } = draw(Date.parse(iso), south);
        expect(pills, iso).toHaveLength(4);
        for (const box of pills) {
          expect(
            outerExtent(box),
            `${iso} ${south ? 'south' : 'north'} ${box.text}`,
          ).toBeLessThanOrEqual(SKY_RING_EXTENT);
        }
      }
    }
  });

  it('sits the pills on the sky band; the noon pill steps outside the rim sun', () => {
    for (const iso of INSTANTS) {
      const { pills, sun } = draw(Date.parse(iso), false);
      for (const box of pills) {
        if (box.text === 'noon') {
          // Same meridian as the sun, so it is pushed out instead of covering it.
          expect(radiusOf(box), `${iso} noon`).toBeGreaterThan(RING_R);
          expect(gapToSun(box, sun), `${iso} noon vs sun`).toBeGreaterThan(0);
        } else {
          expect(radiusOf(box), `${iso} ${box.text}`).toBeCloseTo(RING_R, 0);
          expect(gapToSun(box, sun), `${iso} ${box.text} vs sun`).toBeGreaterThan(0);
        }
      }
    }
  });

  it('never draws an hour label into a marker pill or the sun', () => {
    for (const iso of INSTANTS) {
      const { hours, pills, sun } = draw(Date.parse(iso), false);
      for (const hour of hours) {
        // A label is anchored mid-baseline: bound it by one font size either
        // side and by its own cap height above the baseline.
        const half = RING_LABEL_FONT_SIZE;
        const box = {
          x: hour.x - half,
          y: hour.y - 0.8 * RING_LABEL_FONT_SIZE,
          w: half * 2,
          h: 1.1 * RING_LABEL_FONT_SIZE,
          text: hour.label,
        };
        for (const pill of pills) {
          const ox = Math.min(box.x + box.w, pill.x + pill.w) - Math.max(box.x, pill.x);
          const oy = Math.min(box.y + box.h, pill.y + pill.h) - Math.max(box.y, pill.y);
          expect(ox > 0 && oy > 0, `${iso} label ${hour.label} under ${pill.text}`).toBe(false);
        }
        expect(gapToSun(box, sun) > 0, `${iso} label ${hour.label} on the sun`).toBe(true);
      }
    }
  });

  it('advertises an extent that also covers the band and the hour labels', () => {
    expect(SKY_RING_EXTENT).toBeGreaterThanOrEqual(RING_R + RING_WIDTH / 2 + 2);
    expect(SKY_RING_EXTENT).toBeGreaterThanOrEqual(RING_R + RING_LABEL_FONT_SIZE);
    // The ring still leaves the disc's own edge room: the outermost ink is the
    // marker pills, not the map.
    expect(SKY_RING_EXTENT).toBeGreaterThan(R);
  });

  it('moves the pills and labels round the ring with the instant', () => {
    const early = draw(Date.parse('2026-12-14T15:00:00Z'), false);
    const later = draw(Date.parse('2026-12-14T18:00:00Z'), false);
    const at = (pills: Rect[], text: string): [number, number] => {
      const box = pills.find((p) => p.text === text)!;
      return centreOf(box);
    };
    for (const text of MARKER_TEXTS) {
      const [x1, y1] = at(early.pills, text);
      const [x2, y2] = at(later.pills, text);
      expect(Math.hypot(x1 - x2, y1 - y2)).toBeGreaterThan(100);
    }
    // And the sun with them (subsolar point moves ~45° in three hours).
    const sun = subsolarPoint(Date.parse('2026-12-14T18:00:00Z'));
    const [sx, sy] = pt(sun.lon, SUN_BODY_R);
    expect(Math.hypot(later.sun.x - sx, later.sun.y - sy)).toBeLessThan(1);
  });
});
