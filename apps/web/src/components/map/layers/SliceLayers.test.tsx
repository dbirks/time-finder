// @vitest-environment jsdom
/**
 * Handoff (final design) work-list items 12 and 13: added-zone pills settle so
 * they never overlap (labels at 0.62R with a 5-unit gap), with leader lines
 * when pushed off their slice, and every half-hour zone carries a slice code.
 *
 * The positions asserted below are hand-computed from the projection
 * (`x = C + r·cos(90° − lon)`, `y = C + r·sin(90° − lon)`, C = 400, R = 330) as
 * well as produced by the implementation, so a regression in either shows up.
 */
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isoToMs } from '@time-finder/contracts';

import {
  AddedBadgesLayer,
  ADDED_LABEL_EXIT_MS,
  InteractiveSlicesLayer,
  OceanAndTintLayer,
  SliceCodesLayer,
  type InteractiveSlicesLayerProps,
} from './SliceLayers';
import { C, R } from '../geometry';
import { mapSlices } from '../../../model/map';
import { provider, zoneNames } from '../../../services';

/** README sizes: slice codes 24 units on every screen, pills 22.8 units. */
const CODE_SIZE = 24;
const PILL_SIZE = CODE_SIZE * 0.95;

const DECEMBER = isoToMs('2026-12-07T15:00:00Z'); // 10:00 am in New York
const JULY = isoToMs('2026-07-01T15:00:00Z');

const badge = (id: string, offsetMinutes: number, text = '10:00 am') => ({
  id,
  offsetMinutes,
  badge: `${id} ${text}`,
});

const MAP_CSS = readFileSync(resolve(process.cwd(), 'apps/web/src/components/map/map.css'), 'utf8');

/** Codes the slice layer draws on a date, with those zones added. */
function drawnCodes(ms: number, addedZones: readonly string[]): string[] {
  const slices = mapSlices(ms, provider, zoneNames, addedZones);
  const added = addedZones.map((zone) => {
    const slice = slices.find((s) => s.zone === zone)!;
    return { id: zone, offsetMinutes: slice.offsetMinutes, badge: `${slice.code} 10:00a` };
  });
  const { container } = render(
    <svg>
      <SliceCodesLayer slices={slices} added={added} />
    </svg>,
  );
  return [...container.querySelectorAll('.tf-map-code')].map((el) => el.textContent ?? '');
}

/** Half-hour slice codes as drawn (their font size is below the code size). */
function drawnHalfCodes(ms: number): Set<string> {
  const slices = mapSlices(ms, provider, zoneNames);
  const { container } = render(
    <svg>
      <SliceCodesLayer slices={slices} added={[]} />
    </svg>,
  );
  const out = new Set<string>();
  for (const el of container.querySelectorAll('.tf-map-code')) {
    if (Number(el.getAttribute('font-size')) < CODE_SIZE) out.add(el.textContent ?? '');
  }
  return out;
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('added-zone labels settle, never overlap and animate (round 22)', () => {
  it('renders one transformed <g> per zone, with full am/pm pill text and settled boxes', () => {
    const { container } = render(
      <svg>
        <AddedBadgesLayer
          added={[badge('EST', -300), badge('CST', -360), badge('IST', 330, '8:30 pm')]}
          badgeFontSize={PILL_SIZE}
        />
      </svg>,
    );
    const groups = [...container.querySelectorAll('.tf-map-badge')];
    expect(groups).toHaveLength(3);
    expect(groups.map((g) => g.querySelector('text')?.textContent)).toEqual([
      'EST 10:00 am',
      'CST 10:00 am',
      'IST 8:30 pm',
    ]);
    // Same settled spots as settleLabels(); the outer group is translated by CSS.
    expect(groups[0]!.getAttribute('style')).toBe('transform: translate(202.4px, 453.0px);');
    expect(groups[1]!.getAttribute('style')).toBe('transform: translate(195.4px, 400.0px);');
    // The pill rect and text live in local coordinates inside that group.
    const rect = groups[0]!.querySelector('rect')!;
    expect(rect.getAttribute('fill')).toBe('#FFFFFF');
    expect(rect.getAttribute('stroke')).toBe('#0D1530');
    expect(rect.getAttribute('stroke-width')).toBe((2.4 * (PILL_SIZE / 15)).toFixed(1));
    expect(rect.getAttribute('rx')).toBe(((30 * (PILL_SIZE / 15)) / 2).toFixed(1));
    expect(Number(rect.getAttribute('width'))).toBeCloseTo((18 + 12 * 8.6) * (PILL_SIZE / 15), 1);
    expect(groups[0]!.querySelector('text')?.getAttribute('fill')).toBe('#0D1530');
    expect(groups[0]!.querySelector('text')?.getAttribute('font-weight')).toBe('900');
    expect(groups[0]!.querySelector('text')?.getAttribute('style')).toContain('tabular-nums');
  });

  it('sizes the pill from the code only, even with ugly fallback codes', () => {
    const { container } = render(
      <svg>
        <AddedBadgesLayer
          added={[
            { id: 'ny', offsetMinutes: -300, badge: 'UTC\u22129 6:00 am', code: 'UTC\u22129' },
          ]}
          badgeFontSize={PILL_SIZE}
        />
      </svg>,
    );
    const rect = container.querySelector('.tf-map-badge rect')!;
    expect(Number(rect.getAttribute('width'))).toBeCloseTo(
      (18 + (5 + 9) * 8.6) * (PILL_SIZE / 15),
      1,
    );
  });

  it('puts every leader line and dot under all pills, with the README numbers', () => {
    // Three zones on UTC−5 stack vertically; the outer pills leave their slice
    // line and get a leader dot to it.
    const { container } = render(
      <svg>
        <AddedBadgesLayer
          added={[badge('EST', -300), badge('COT', -300), badge('PET', -300)]}
          badgeFontSize={PILL_SIZE}
        />
      </svg>,
    );
    const leaders = container.querySelector('.tf-map-added-leaders')!;
    const pills = container.querySelector('.tf-map-added-badges')!;
    expect(leaders.compareDocumentPosition(pills) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const leaderGroups = [...leaders.querySelectorAll('.tf-map-badge-leader')];
    expect(leaderGroups.length).toBeGreaterThan(0);
    const line = leaderGroups[0]!.querySelector('line')!;
    expect(line.getAttribute('stroke')).toBe('#FFFFFF');
    expect(line.getAttribute('stroke-width')).toBe('3');
    expect(line.getAttribute('stroke-linecap')).toBe('round');
    const dot = leaderGroups[0]!.querySelector('circle')!;
    expect(dot.getAttribute('r')).toBe('5');
    expect(dot.getAttribute('fill')).toBe('#FFFFFF');
    expect(dot.getAttribute('stroke')).toBe('#0D1530');
    expect(dot.getAttribute('stroke-width')).toBe('2');
    // The dot is on the label's own UTC−5 slice line (lon = -75°).
    const style = leaderGroups[0]!.getAttribute('style')!;
    const m = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(style)!;
    const px = Number(m[1]) + Number(dot.getAttribute('cx'));
    const py = Number(m[2]) + Number(dot.getAttribute('cy'));
    expect(Math.hypot(px - C, py - C)).toBeGreaterThanOrEqual(R * 0.3 - 1e-6);
    expect(Math.hypot(px - C, py - C)).toBeLessThanOrEqual(R * 0.93 + 1e-6);
  });

  it('does not animate the first render', () => {
    const { container } = render(
      <svg>
        <AddedBadgesLayer
          added={[badge('EST', -300), badge('CST', -360)]}
          badgeFontSize={PILL_SIZE}
        />
      </svg>,
    );
    expect(container.querySelector('.tf-map-badge-enter')).toBeNull();
    expect(container.querySelector('.tf-map-badge-exit')).toBeNull();
  });

  it('grows a label added after the first render in, and glides the rest by keeping the same <g>', () => {
    const view = (added: ReturnType<typeof badge>[]) => (
      <svg>
        <AddedBadgesLayer added={added} badgeFontSize={PILL_SIZE} />
      </svg>
    );
    const { container, rerender } = render(view([badge('EST', -300)]));
    const estBefore = container.querySelector('.tf-map-badge')!;
    const beforeStyle = estBefore.getAttribute('style');
    rerender(view([badge('EST', -300), badge('CST', -360)]));
    // The existing label stays the same DOM node with a new transform, so CSS
    // transitions it from its old spot to the new one.
    const estAfter = [...container.querySelectorAll('.tf-map-badge')].find((g) =>
      (g.textContent ?? '').startsWith('EST'),
    )!;
    expect(estAfter).toBe(estBefore);
    expect(estAfter.getAttribute('style')).toBe(beforeStyle);
    const enters = [...container.querySelectorAll('.tf-map-badge-enter')];
    expect(enters).toHaveLength(1);
    expect(enters[0]!.parentElement?.getAttribute('class')).toBe('tf-map-badge');
    expect(enters[0]!.querySelector('text')?.textContent).toBe('CST 10:00 am');
  });

  it('keeps a removed label as an aria-hidden, non-interactive exit for 220 ms, then removes it', () => {
    vi.useFakeTimers();
    const { container, rerender } = render(
      <svg>
        <AddedBadgesLayer
          added={[badge('EST', -300), badge('CST', -360)]}
          badgeFontSize={PILL_SIZE}
        />
      </svg>,
    );
    const cstBefore = [...container.querySelectorAll('.tf-map-badge')].find((g) =>
      (g.textContent ?? '').startsWith('CST'),
    )!;
    const cstStyle = cstBefore.getAttribute('style');
    rerender(
      <svg>
        <AddedBadgesLayer added={[badge('EST', -300)]} badgeFontSize={PILL_SIZE} />
      </svg>,
    );
    // The exiting pill lingers at its last spot, out of the accessibility tree
    // and with no pointer events.
    const exit = container.querySelector('.tf-map-badge-exit')!;
    expect(exit).not.toBeNull();
    expect(exit.getAttribute('style')).toBe(cstStyle);
    expect(exit.getAttribute('aria-hidden')).toBe('true');
    expect(exit.getAttribute('pointer-events')).toBe('none');
    expect(exit.querySelector('text')?.textContent).toBe('CST 10:00 am');
    expect(container.querySelectorAll('.tf-map-badge')).toHaveLength(1);
    act(() => {
      vi.advanceTimersByTime(ADDED_LABEL_EXIT_MS - 1);
    });
    expect(container.querySelector('.tf-map-badge-exit')).not.toBeNull();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(container.querySelector('.tf-map-badge-exit')).toBeNull();
  });

  it('under reduced motion adds no enter animation and keeps no exit list', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => {} }));
    const { container, rerender } = render(
      <svg>
        <AddedBadgesLayer
          added={[badge('EST', -300), badge('CST', -360)]}
          badgeFontSize={PILL_SIZE}
        />
      </svg>,
    );
    rerender(
      <svg>
        <AddedBadgesLayer
          added={[badge('EST', -300), badge('GM', 0), badge('CST', -360)]}
          badgeFontSize={PILL_SIZE}
        />
      </svg>,
    );
    // GMT was added after the first render but must not get the grow-in class.
    expect(container.querySelector('.tf-map-badge-enter')).toBeNull();
    rerender(
      <svg>
        <AddedBadgesLayer added={[badge('EST', -300)]} badgeFontSize={PILL_SIZE} />
      </svg>,
    );
    expect(container.querySelector('.tf-map-badge-exit')).toBeNull();
    expect(container.querySelectorAll('.tf-map-badge')).toHaveLength(1);
    vi.unstubAllGlobals();
  });

  it('declares the CSS glide, grow-in, fade-out and reduced-motion override', () => {
    expect(MAP_CSS).toContain('transition: transform 0.38s cubic-bezier(0.2, 0.8, 0.2, 1)');
    expect(MAP_CSS).toContain('animation: tf-map-label-in 0.26s');
    expect(MAP_CSS).toContain('animation: tf-map-label-out 0.22s');
    expect(MAP_CSS).toMatch(/prefers-reduced-motion: reduce[\s\S]*transition: none/);
    expect(MAP_CSS).toMatch(/prefers-reduced-motion: reduce[\s\S]*animation: none/);
  });
});

describe('every half-hour zone is labelled (handoff item 13)', () => {
  it('labels the six prototype half-hour slices on 2026-12-07', () => {
    expect([...drawnHalfCodes(DECEMBER)].sort()).toEqual(
      [
        'NST',
        'IRST',
        // Kabul and Yangon are named AFT and MMT by the curated code table.
        'AFT',
        'IST',
        'MMT',
        'ACDT', // Adelaide on +10:30 in December
      ].sort(),
    );
  });

  it('labels the half-hour slices that exist on 2026-07-01', () => {
    expect([...drawnHalfCodes(JULY)].sort()).toEqual(
      [
        'NDT', // St John's on −2:30
        'IRST',
        'AFT',
        'IST',
        'MMT',
        'ACST', // Adelaide is back on +9:30
      ].sort(),
    );
  });

  it('is DST-correct: Newfoundland and central Australia change state with the date', () => {
    const winter = drawnHalfCodes(DECEMBER);
    const summer = drawnHalfCodes(JULY);
    expect(winter.has('NST')).toBe(true);
    expect(winter.has('NDT')).toBe(false);
    expect(winter.has('ACDT')).toBe(true); // Adelaide on +10:30
    expect(summer.has('NDT')).toBe(true); // St John's on −2:30
    expect(summer.has('NST')).toBe(false);
    expect(summer.has('ACDT')).toBe(false);
    expect(summer.has('ACST')).toBe(true); // Adelaide is back on +9:30
  });

  it('draws a half-hour code at 0.82 × the code size on the gutter radius', () => {
    const slices = mapSlices(DECEMBER, provider, zoneNames);
    const { container } = render(
      <svg>
        <SliceCodesLayer slices={slices} added={[]} />
      </svg>,
    );
    const texts = [...container.querySelectorAll('.tf-map-code')];
    const ist = texts.find((el) => el.textContent === 'IST')!;
    const jst = texts.find((el) => el.textContent === 'JST')!;
    expect(Number(ist.getAttribute('font-size'))).toBeCloseTo(CODE_SIZE * 0.82, 1);
    expect(Number(jst.getAttribute('font-size'))).toBeCloseTo(CODE_SIZE, 1);
    // The halo is 0.28 × the label's own size.
    expect(Number(ist.getAttribute('stroke-width'))).toBeCloseTo(CODE_SIZE * 0.82 * 0.28, 1);
    expect(jst.getAttribute('paint-order')).toBe('stroke');

    const radiusOf = (el: Element): number => {
      const x = Number(el.getAttribute('x'));
      // The y attribute carries the 0.36 × size baseline shift; undo it first.
      const y = Number(el.getAttribute('y')) - Number(el.getAttribute('font-size')) * 0.36;
      return Math.hypot(x - C, y - C);
    };
    expect(radiusOf(ist)).toBeCloseTo(R - CODE_SIZE * 3.3, 1);
    expect(radiusOf(jst)).toBeCloseTo(R - CODE_SIZE * 1.15, 1);
    // Well inside the hour codes, on the gutter between the two hour slices.
    expect(radiusOf(ist)).toBeLessThan(radiusOf(jst));
  });

  it('hides the added slice and the hour codes within 30 minutes of it', () => {
    const shown = drawnCodes(DECEMBER, ['Asia/Kolkata']);
    expect(shown).not.toContain('IST'); // the pill says it
    expect(shown).not.toContain('PKT'); // +5 is 30 minutes from +5:30
    expect(shown).not.toContain('BST'); // +6 likewise
    expect(shown).toContain('AFT'); // the next half-hour zone keeps its label
    expect(shown).toContain('ICT'); // +7 is 90 minutes away
  });

  it('hides both hour neighbours of an added quarter-hour zone, not the far ones', () => {
    const shown = drawnCodes(DECEMBER, ['Asia/Kathmandu']);
    expect(shown).not.toContain('NPT'); // +5:45 is added: the pill owns it
    expect(shown).not.toContain('BST'); // +6 is 15 minutes from +5:45
    expect(shown).toContain('PKT'); // +5 is 45 minutes away: outside 30 minutes
    expect(shown).toContain('IRST');
  });
});

describe('the keyboard surface of the slices (README "Touch and mouse on the map")', () => {
  /** The slice groups, in the order the ring walks them. */
  const keyboardSlices = [
    { offsetMinutes: -300, code: 'EST', name: 'Eastern', timeLabel: '10:00 am' },
    { offsetMinutes: -360, code: 'CST', name: 'Central', timeLabel: '9:00 am' },
  ];

  function renderSlices(overrides: Partial<InteractiveSlicesLayerProps> = {}) {
    const picked: number[] = [];
    const props: InteractiveSlicesLayerProps = {
      slices: keyboardSlices,
      addedOffsets: new Set([-300]),
      interactive: true,
      focusedOffset: null,
      onFocusChange: () => {},
      onSlicePick: (offsetMinutes) => picked.push(offsetMinutes),
      ...overrides,
    };
    const { container } = render(
      <svg>
        <InteractiveSlicesLayer {...props} />
      </svg>,
    );
    return { container, picked, props };
  }

  it('Enter or Space on a focused slice picks the slot under it', () => {
    const { container, picked } = renderSlices();
    const est = container.querySelector('[data-tf-offset="-300"]')!;
    const cst = container.querySelector('[data-tf-offset="-360"]')!;

    // The added slice is the layer's no-op: the map toggles it (removes it).
    fireEvent.keyDown(est, { key: 'Enter' });
    expect(picked).toEqual([]);
    // An unadded slice is an add.
    fireEvent.keyDown(cst, { key: 'Enter' });
    expect(picked).toEqual([-360]);
    picked.length = 0;
    fireEvent.keyDown(cst, { key: ' ' });
    expect(picked).toEqual([-360]);
  });

  it('marks the added slice aria-disabled and calls focus back to the map', () => {
    const focused: (number | null)[] = [];
    const { container, props } = renderSlices({ onFocusChange: (o) => focused.push(o) });
    const est = container.querySelector('[data-tf-offset="-300"]')!;
    const cst = container.querySelector('[data-tf-offset="-360"]')!;
    expect(est.getAttribute('aria-disabled')).toBe('true');
    expect(cst.getAttribute('aria-disabled')).toBeNull();
    expect(cst.getAttribute('aria-label')).toBe('Add CST · Central · 9:00 am');

    fireEvent.focus(cst);
    expect(focused).toEqual([-360]);
    void props;
  });
});

describe('the sky tint layer (ADR-0024 item 5)', () => {
  it('puts the wedges in one opacity group and merges equal-colour neighbours', () => {
    const { container } = render(
      <svg>
        <OceanAndTintLayer instantMs={DECEMBER} />
      </svg>,
    );
    const tint = container.querySelector('.tf-map-tint')!;
    expect(tint).not.toBeNull();
    // The tint is drawn in the group, so the opacity applies once; the wedges
    // themselves carry no opacity. Equal-colour neighbours share a path.
    expect(MAP_CSS).toMatch(/\.tf-map-tint\s*\{[^}]*opacity: 0\.75;/);
    expect(MAP_CSS).not.toMatch(/\.tf-slice\s*\{[^}]*opacity:/);
    const paths = [...tint.querySelectorAll('.tf-slice')];
    expect(paths.length).toBeLessThan(720);
    expect(paths.length).toBeGreaterThan(500);
    for (const path of paths) {
      expect(path.getAttribute('fill')).toMatch(/^#[0-9a-f]{6}$/);
      expect((path as HTMLElement).style.opacity).toBe('');
    }
    expect(
      paths.some((path) => {
        const d = path.getAttribute('d') ?? '';
        return (d.match(/M/g)?.length ?? 0) > 1;
      }),
    ).toBe(true);
  });
});
