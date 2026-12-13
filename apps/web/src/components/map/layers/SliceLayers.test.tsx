// @vitest-environment jsdom
/**
 * Handoff (final design) work-list items 12 and 13: added-zone pills dodge one
 * another along their slices (radii 0.64R, 0.79R, 0.49R, 0.9R and 0.38R in
 * turn), and every half-hour zone carries a slice code.
 *
 * The radii asserted below are hand-computed from the projection
 * (`x = C + r·cos(90° − lon)`, `y = C + r·sin(90° − lon)`, C = 400, R = 330) as
 * well as produced by the implementation, so a regression in either shows up.
 */
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { isoToMs } from '@time-finder/contracts';

import {
  AddedBadgesLayer,
  ADDED_LABEL_RADII_FACTORS,
  addedLabelSize,
  InteractiveSlicesLayer,
  placeAddedLabels,
  SliceCodesLayer,
  type AddedLabelInput,
  type InteractiveSlicesLayerProps,
} from './SliceLayers';
import { C, R } from '../geometry';
import { mapSlices } from '../../../model/map';
import { provider, zoneNames } from '../../../services';

/** PolarMap's phone sizes: 24-unit slice codes, timed pills at 24 × 0.95. */
const CODE_SIZE = 24;
const PILL_SIZE = CODE_SIZE * 0.95;

const DECEMBER = isoToMs('2026-12-07T15:00:00Z'); // 10:00 AM in New York
const JULY = isoToMs('2026-07-01T15:00:00Z');

const label = (code: string, offsetMinutes: number, time = '10:00a'): AddedLabelInput => ({
  id: code,
  offsetMinutes,
  code,
  text: `${code} ${time}`,
});

/** Radius of a placed label's centre from the disc centre, in R units. */
const radiusFactor = (item: { x: number; y: number }): number =>
  Number((Math.hypot(item.x - C, item.y - C) / R).toFixed(3));

/** [code, radius factor] per label, in the order the rule works through them. */
function factors(
  items: readonly AddedLabelInput[],
  options: { firstRadius?: number; south?: boolean } = {},
): [string, number][] {
  return placeAddedLabels(items, {
    fontSize: PILL_SIZE,
    fixedTimedWidth: true,
    ...options,
  })
    .sort((a, b) => a.offsetMinutes - b.offsetMinutes || a.id.localeCompare(b.id))
    .map((p) => [p.code, radiusFactor(p)]);
}

/** Codes the slice layer draws on a date, with those zones added. */
function drawnCodes(ms: number, addedZones: readonly string[]): string[] {
  const slices = mapSlices(ms, provider, zoneNames, addedZones);
  const added = addedZones.map((zone) => {
    const slice = slices.find((s) => s.zone === zone)!;
    return { id: zone, offsetMinutes: slice.offsetMinutes, badge: `${slice.code} 10:00a` };
  });
  const { container } = render(
    <svg>
      <SliceCodesLayer slices={slices} added={added} codeSize={CODE_SIZE} />
    </svg>,
  );
  return [...container.querySelectorAll('.tf-map-code')].map((el) => el.textContent ?? '');
}

/** Half-hour slice codes as drawn (their font size is below the code size). */
function drawnHalfCodes(ms: number): Set<string> {
  const slices = mapSlices(ms, provider, zoneNames);
  const { container } = render(
    <svg>
      <SliceCodesLayer slices={slices} added={[]} codeSize={CODE_SIZE} />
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
});

describe('added-zone labels dodge one another (handoff item 12)', () => {
  it('tries the five radii in the handoff order', () => {
    expect(ADDED_LABEL_RADII_FACTORS).toEqual([0.64, 0.79, 0.49, 0.9, 0.38]);
  });

  it('sizes a timed pill from the code only, so the digits cannot make it jiggle', () => {
    const ten = addedLabelSize(label('EST', -300), PILL_SIZE, true);
    expect(ten).toEqual(addedLabelSize({ code: 'EST', text: 'EST 2:45p' }, PILL_SIZE, true));
    // (18 + (3 + 7) × 8.6) × 22.8/15 wide, 30 × 22.8/15 high.
    expect(ten.w).toBeCloseTo(158.1, 1);
    expect(ten.h).toBeCloseTo(45.6, 1);
    // One more code character is 8.6 × s/15 units wider.
    expect(addedLabelSize({ code: 'NZDT', text: 'NZDT 4:00a' }, PILL_SIZE, true).w).toBeCloseTo(
      ten.w + 8.6 * (PILL_SIZE / 15),
      1,
    );
    // A code-only pill (the start screen) is as wide as its text.
    expect(addedLabelSize({ code: 'EST', text: 'EST' }, PILL_SIZE, false).w).toBeCloseTo(
      (18 + 3 * 8.6) * (PILL_SIZE / 15),
      1,
    );
  });

  it('leaves a single label on the first radius', () => {
    expect(factors([label('EST', -300)])).toEqual([['EST', 0.64]]);
  });

  it('runs the next label in when the neighbours collide at the bottom of the disc', () => {
    // GMT at 0.64R, then CET: 0.79R still touches the GMT box (40.6 units of
    // gap against 48.6 allowed), so it takes 0.49R, 55 units clear.
    expect(factors([label('GMT', 0), label('CET', 60)])).toEqual([
      ['GMT', 0.64],
      ['CET', 0.49],
    ]);
  });

  it('leaves a west-side row on one ring: those boxes never collide', () => {
    // EST, CST and MST are neighbours in a row, but their centres differ by
    // 54.7 and 51.1 units in y against 48.6 of clearance the rule asks for, so
    // all three legitimately keep the first ring. This is why the e2e dodge test
    // uses the row along the bottom of the disc instead.
    expect(
      factors([label('EST', -300), label('CST', -360), label('MST', -420)]).map(
        ([, factor]) => factor,
      ),
    ).toEqual([0.64, 0.64, 0.64]);
  });

  it('gives a crowded slice the last radius when none of the five is free', () => {
    // EET (+2) is blocked at 0.64R, 0.79R, 0.49R and 0.9R by GMT and CET.
    expect(factors([label('EET', 120), label('CET', 60), label('GMT', 0)])).toEqual([
      ['GMT', 0.64],
      ['CET', 0.49],
      ['EET', 0.38],
    ]);
  });

  it('separates New York, Chicago and Bogotá', () => {
    // Bogotá shares New York's slice (both UTC−5 on 2026-12-07), so it dodges
    // along that slice and lands on the last radius; Chicago is a clear
    // 54.7 units away from New York and stays at 0.64R.
    expect(factors([label('EST', -300), label('CST', -360), label('COT', -300)])).toEqual([
      ['CST', 0.64],
      ['COT', 0.38],
      ['EST', 0.64],
    ]);
  });

  it('keeps a half-hour zone and a quarter-hour zone apart (IST, NPT)', () => {
    expect(factors([label('IST', 330), label('NPT', 345)])).toEqual([
      ['IST', 0.64],
      ['NPT', 0.38],
    ]);
  });

  it('works the zones in offset order, not the order they were added', () => {
    const forward = factors([label('GMT', 0), label('CET', 60), label('EET', 120)]);
    const backward = factors([label('EET', 120), label('CET', 60), label('GMT', 0)]);
    expect(backward).toEqual(forward);
  });

  it('stacks a sixth label on the last radius once no radius is free', () => {
    // Every zone here is on UTC, so all the boxes sit on one radius line. 0.9R
    // is only 0.11R from 0.79R, so it never fits a second label either: three
    // of the six end up on the fallback.
    const six = ['A', 'B', 'C', 'D', 'E', 'F'].map((id) => label(id, 0, '1:00a'));
    const placed = placeAddedLabels(six, { fontSize: PILL_SIZE, fixedTimedWidth: true });
    expect(placed.map(radiusFactor)).toEqual([0.64, 0.79, 0.49, 0.38, 0.38, 0.38]);
  });

  it('never overlaps two labels that were able to find a free radius', () => {
    const placed = placeAddedLabels(
      [
        label('CST', -360),
        label('EST', -300),
        label('AST', -240),
        label('GMT', 0),
        label('CET', 60),
        label('EET', 120),
      ],
      { fontSize: PILL_SIZE, fixedTimedWidth: true },
    );
    for (const a of placed) {
      if (a.radiusFactor === 0.38) continue; // the last radius is allowed to touch
      for (const b of placed) {
        if (a.id === b.id || b.radiusFactor === 0.38) continue;
        const overlaps =
          Math.abs(a.x - b.x) < (a.w + b.w) / 2 + 4 && Math.abs(a.y - b.y) < (a.h + b.h) / 2 + 3;
        expect(overlaps, `${a.code} against ${b.code}`).toBe(false);
      }
    }
  });

  it('tries the start screen rim radius before the dodge list', () => {
    const rim = R - CODE_SIZE * 1.7;
    const lone = placeAddedLabels([label('GMT', 0)], {
      fontSize: PILL_SIZE,
      fixedTimedWidth: true,
      firstRadius: rim,
    });
    expect(lone[0]!.radius).toBeCloseTo(rim, 6);
    expect(factors([label('GMT', 0), label('CET', 60)], { firstRadius: rim })).toEqual([
      ['GMT', 0.876],
      ['CET', 0.64],
    ]);
  });

  it('chooses the same radii on the south-pole mirror', () => {
    const items = [label('GMT', 0), label('CET', 60), label('EET', 120)];
    expect(factors(items, { south: true })).toEqual(factors(items));
  });

  it('renders the dodged pills as white rects with navy text, in zone order', () => {
    const { container } = render(
      <svg>
        <AddedBadgesLayer
          added={[
            { id: 'gmt', offsetMinutes: 0, badge: 'GMT 3:00p', code: 'GMT' },
            { id: 'cet', offsetMinutes: 60, badge: 'CET 4:00p', code: 'CET' },
            { id: 'eet', offsetMinutes: 120, badge: 'EET 5:00p', code: 'EET' },
          ]}
          badgeFontSize={PILL_SIZE}
          fixedTimedWidth
        />
      </svg>,
    );
    const groups = [...container.querySelectorAll('.tf-map-badge')];
    expect(groups.map((g) => g.querySelector('text')?.textContent)).toEqual([
      'GMT 3:00p',
      'CET 4:00p',
      'EET 5:00p',
    ]);
    const factorsOf = (group: Element): number => {
      const rect = group.querySelector('rect')!;
      const x = Number(rect.getAttribute('x')) + Number(rect.getAttribute('width')) / 2;
      const y = Number(rect.getAttribute('y')) + Number(rect.getAttribute('height')) / 2;
      return Number((Math.hypot(x - C, y - C) / R).toFixed(3));
    };
    expect(groups.map(factorsOf)).toEqual([0.64, 0.49, 0.38]);

    const rect = groups[0]!.querySelector('rect')!;
    expect(rect.getAttribute('fill')).toBe('#FFFFFF');
    expect(rect.getAttribute('stroke')).toBe('#0D1530');
    expect(rect.getAttribute('stroke-width')).toBe((2.4 * (PILL_SIZE / 15)).toFixed(1));
    expect(rect.getAttribute('rx')).toBe(((30 * (PILL_SIZE / 15)) / 2).toFixed(1));
    expect(groups[0]!.querySelector('text')?.getAttribute('fill')).toBe('#0D1530');
    expect(groups[0]!.querySelector('text')?.getAttribute('font-weight')).toBe('900');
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
        <SliceCodesLayer slices={slices} added={[]} codeSize={CODE_SIZE} />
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
    { offsetMinutes: -300, code: 'EST', name: 'Eastern', timeLabel: '10:00 AM' },
    { offsetMinutes: -360, code: 'CST', name: 'Central', timeLabel: '9:00 AM' },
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
    expect(cst.getAttribute('aria-label')).toBe('Add CST · Central · 9:00 AM');

    fireEvent.focus(cst);
    expect(focused).toEqual([-360]);
    void props;
  });
});
