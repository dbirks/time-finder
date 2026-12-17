import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';

import { sky, vivid } from '@time-finder/ui';
import {
  C,
  f1,
  getStaticGuttersPath,
  getStaticTintWedges,
  INNER_GUTTER_R,
  localHourAtLon,
  offsetToLon,
  pt,
  R,
  rsector,
  sector,
  utcHourFromMs,
} from '../geometry';
import { isHalfSlot } from '../../../model/map';
import { labelPillSize, settleLabels, type LabelSettleInput } from './settleLabels';
import landPolar from '../land-polar.json';
import landPolarSouth from '../land-polar-south.json';

/**
 * Round 10 ("States"): every highlight follows the slice's own wedge -- the
 * same inner and outer radius and the same angular edges -- inset a little so
 * neighbouring highlights do not merge, with small corners (3 units outer, 1.5
 * inner) instead of a thick round stroke (ADR-0013 item 4, restated by ADR-0015).
 */
const SLICE_HALF_SPAN_DEG = 7.5;
const HIGHLIGHT_EDGE_INSET_DEG = 0.9;
const HIGHLIGHT_INNER_R = 26;
const HIGHLIGHT_OUTER_R = R - 5;
const HIGHLIGHT_CORNER_OUTER = 3;
const HIGHLIGHT_CORNER_INNER = 1.5;

/** Fill opacity and border width per highlight state (round 10 "States"). */
export type HighlightKind = 'added' | 'scrub' | 'hover';

const HIGHLIGHT_FILL_OPACITY: Record<HighlightKind, number> = {
  added: 0.62,
  scrub: 0.85,
  hover: 0.5,
};

/** Border width in map units: 9 on the phone disc, 7 on desktop. */
export function highlightStrokeWidth(phone: boolean, kind: HighlightKind): number {
  const base = phone ? 9 : 7;
  return kind === 'hover' ? base * 0.7 : base;
}

/** The highlight wedge for the 15° slice centred on longitude `lon`. */
function highlightWedge(lon: number, south = false): string {
  return rsector(
    lon - SLICE_HALF_SPAN_DEG + HIGHLIGHT_EDGE_INSET_DEG,
    lon + SLICE_HALF_SPAN_DEG - HIGHLIGHT_EDGE_INSET_DEG,
    HIGHLIGHT_INNER_R,
    HIGHLIGHT_OUTER_R,
    HIGHLIGHT_CORNER_OUTER,
    HIGHLIGHT_CORNER_INNER,
    south,
  );
}

export interface MapSlice {
  offsetMinutes: number;
  code: string;
  name: string;
  timeLabel: string;
  /** Representative IANA id for this slot; what adding the slot adds. */
  zone?: string | undefined;
}

export interface MapAdded {
  id: string;
  offsetMinutes: number;
  badge: string;
  /** Optional code used for fixed-width timed pills (e.g. "EST" or "UTC−9"). */
  code?: string | undefined;
}

/* ADR-0019: the display code/name of a slice is what `model/map.ts` put in it.
   Fallback slices already read "UTC−9" / "UTC" there (round 19 fix #2), so no
   `Etc/GMT…` special case is needed at draw time any more. */

export const OceanAndTintLayer = memo(function OceanAndTintLayer({
  instantMs,
  south = false,
}: {
  instantMs: number;
  south?: boolean;
}) {
  const utcH = utcHourFromMs(instantMs);
  /**
   * Round 24 (ADR-0024 item 5): 0.5° sub-wedges, so the sky gradient has finer
   * steps. Each wedge path extends one full step under its neighbour (see
   * `getStaticTintWedges`), so anti-aliasing never reveals the ocean between
   * them. Neighbouring wedges that land on the same sky colour are merged
   * into one path (subpaths in a single `d`), which keeps the DOM small even
   * though the gradient is fine-grained. The opacity is on the tint group, so
   * the opaque wedges composite to one coverage before the 75%/85% tint is
   * applied once over the whole sky.
   */
  const wedges = useMemo(() => {
    const groups: { d: string; fill: string }[] = [];
    for (const w of getStaticTintWedges(south)) {
      const fill = sky(localHourAtLon(utcH, w.midLon));
      const last = groups[groups.length - 1];
      if (last !== undefined && last.fill === fill) {
        last.d += w.d;
        continue;
      }
      groups.push({ d: w.d, fill });
    }
    return groups;
  }, [utcH, south]);

  return (
    <g pointerEvents="none">
      <circle cx={C} cy={C} r={R} className="tf-map-ocean" />
      <g className="tf-map-tint">
        {wedges.map((w, idx) => (
          <path key={idx} d={w.d} fill={w.fill} className="tf-slice" />
        ))}
      </g>
    </g>
  );
});

export const LandLayer = memo(function LandLayer({ south = false }: { south?: boolean }) {
  const land = south ? landPolarSouth.land : landPolar.land;
  return <path d={land} className="tf-map-land" strokeLinejoin="round" pointerEvents="none" />;
});

export const GuttersLayer = memo(function GuttersLayer({ south = false }: { south?: boolean }) {
  return (
    <g pointerEvents="none">
      <path
        d={getStaticGuttersPath(south)}
        className="tf-map-gutter-stroke"
        strokeWidth={3}
        fill="none"
      />
      <circle cx={C} cy={C} r={INNER_GUTTER_R} className="tf-map-gutter-fill" />
    </g>
  );
});

/**
 * Handoff "Slice codes" (final design, work-list item 13): every slice shows
 * the common code for its offset on the chosen date in white with a dark navy
 * halo, pushed out towards the rim (centre at R − 1.15 × font size). A
 * half-hour zone is labelled the same way at 0.82 × the code size and radius
 * R − 3.3 × the code size, on the gutter between its two hour slices — every
 * one of them (NST, IRST, AFT, IST, MMT, ACST/ACDT), not just IST.
 *
 * Hidden: for slices that have an added zone (they get a pill instead), and
 * for the hour slices within 30 minutes of an added half-hour zone, which the
 * pill would sit on.
 */
const HOUR_CODE_INSET = 1.15;
const HALF_CODE_SCALE = 0.82;
const HALF_CODE_INSET = 3.3;

/** README "Slice codes": hour codes at 24 map units on every screen. */
export const SLICE_CODE_SIZE = 24;

/** True when an hour slice sits within 30 minutes of an added half-hour zone. */
function nextToAddedHalf(addedOffsets: readonly number[], offsetMinutes: number): boolean {
  return addedOffsets.some((a) => {
    if (!isHalfSlot(a)) return false;
    const diff = Math.abs(a - offsetMinutes);
    return Math.min(diff, 1440 - diff) <= 30;
  });
}
/** Every slice code the map shows, with the half-hour zones at their own size. */
export const SliceCodesLayer = memo(function SliceCodesLayer({
  slices,
  added,
  south = false,
}: {
  slices: readonly MapSlice[];
  added: readonly MapAdded[];
  south?: boolean;
}) {
  const fontSize = SLICE_CODE_SIZE;

  const visibleCodes = useMemo(() => {
    const addedOffsets = added.map((a) => a.offsetMinutes);
    const out: { key: number; code: string; x: string; y: string; size: number }[] = [];
    for (const slice of slices) {
      const offset = slice.offsetMinutes;
      if (addedOffsets.includes(offset)) continue;
      // A half-hour slice with no zone behind it has no code to show.
      if (isHalfSlot(offset) && slice.zone === undefined) continue;
      if (!isHalfSlot(offset) && nextToAddedHalf(addedOffsets, offset)) {
        // An added half-hour zone owns the gutter: hide its two hour neighbours.
        continue;
      }
      const size = isHalfSlot(offset) ? fontSize * HALF_CODE_SCALE : fontSize;
      const radius = isHalfSlot(offset)
        ? R - fontSize * HALF_CODE_INSET
        : R - fontSize * HOUR_CODE_INSET;
      const [x, y] = pt(offsetToLon(offset), radius, south);
      out.push({
        key: offset,
        code: slice.code,
        x: f1(x),
        y: f1(y + size * 0.36),
        size,
      });
    }
    return out;
  }, [slices, added, fontSize, south]);

  return (
    <g pointerEvents="none">
      {visibleCodes.map((c) => (
        <text
          key={c.key}
          x={c.x}
          y={c.y}
          textAnchor="middle"
          fontSize={f1(c.size)}
          fontWeight={900}
          className="tf-map-code"
          strokeWidth={f1(c.size * 0.28)}
          paintOrder="stroke"
        >
          {c.code}
        </text>
      ))}
    </g>
  );
});

export const AddedSlicesLayer = memo(function AddedSlicesLayer({
  instantMs,
  added,
  phone = false,
  south = false,
}: {
  instantMs: number;
  added: readonly MapAdded[];
  phone?: boolean;
  south?: boolean;
}) {
  const utcH = utcHourFromMs(instantMs);
  const rims = useMemo(
    () =>
      added.map((a) => {
        const lon = offsetToLon(a.offsetMinutes);
        const col = sky(localHourAtLon(utcH, lon));
        return {
          id: a.id,
          d: highlightWedge(lon, south),
          fill: vivid(col),
          // Round 10: a lighter vivid border on the same wedge.
          edge: vivid(col, 0.14),
        };
      }),
    [added, utcH, south],
  );

  return (
    <g pointerEvents="none">
      {rims.map((item) => (
        <path
          key={item.id}
          d={item.d}
          className="tf-map-added-wedge"
          fill={item.fill}
          fillOpacity={HIGHLIGHT_FILL_OPACITY.added}
          stroke={item.edge}
          strokeWidth={highlightStrokeWidth(phone, 'added')}
          strokeLinejoin="round"
        />
      ))}
    </g>
  );
});

/**
 * The probe highlight: the slice under the finger ("scrub", 85%) or under the
 * mouse ("hover", 50%). Round 10 dropped the old outward lift.
 */
export const HoverSliceLayer = memo(function HoverSliceLayer({
  instantMs,
  hoveredOffsetMinutes,
  kind = 'hover',
  phone = false,
  south = false,
}: {
  instantMs: number;
  hoveredOffsetMinutes: number | null;
  kind?: HighlightKind;
  phone?: boolean;
  south?: boolean;
}) {
  if (hoveredOffsetMinutes === null) return null;

  const utcH = utcHourFromMs(instantMs);
  const lon = offsetToLon(hoveredOffsetMinutes);
  const col = sky(localHourAtLon(utcH, lon));
  const vv = vivid(col);

  return (
    <g className="tf-map-hover" pointerEvents="none">
      <path
        d={highlightWedge(lon, south)}
        fill={vv}
        fillOpacity={HIGHLIGHT_FILL_OPACITY[kind]}
        stroke={vv}
        strokeWidth={highlightStrokeWidth(phone, kind)}
        strokeLinejoin="round"
      />
    </g>
  );
});

/**
 * Round 22 "Added-zone labels": labels settle at 0.62R on their slices and push
 * one another apart (settleLabels); each label is an outer <g> keyed by zone id
 * that glides with a CSS transform transition, and an inner <g> that grows in
 * when a label appears after the first render. Removed labels linger for 220 ms
 * as fading exits unless reduced motion is requested.
 */

/** How long a removed label stays in the exit list (README "Added-zone labels"). */
export const ADDED_LABEL_EXIT_MS = 220;

const LEADER_STROKE = 3;
const LEADER_DOT_RADIUS = 5;
const LEADER_DOT_STROKE = 2;

interface BadgeLabel {
  id: string;
  text: string;
  code: string;
  x: number;
  y: number;
  w: number;
  h: number;
  leader: { x: number; y: number } | null;
}

interface ExitBadgeLabel extends BadgeLabel {
  seq: number;
}

/** The code part of an added-zone pill: item.code, or the first word of the text. */
function badgeCode(item: MapAdded, text: string): string {
  if (item.code !== undefined) return item.code;
  const space = text.indexOf(' ');
  return space === -1 ? text : text.slice(0, space);
}

function prefersReducedMotion(): boolean {
  const matchMedia = (globalThis as { matchMedia?: (query: string) => { matches: boolean } })
    .matchMedia;
  if (typeof matchMedia !== 'function') return false;
  return matchMedia.call(globalThis, '(prefers-reduced-motion: reduce)').matches === true;
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(prefersReducedMotion);
  useEffect(() => {
    const matchMedia = (globalThis as { matchMedia?: (query: string) => MediaQueryList })
      .matchMedia;
    if (typeof matchMedia !== 'function') return undefined;
    const query = matchMedia.call(globalThis, '(prefers-reduced-motion: reduce)');
    if (
      typeof query.addEventListener !== 'function' ||
      typeof query.removeEventListener !== 'function'
    ) {
      return undefined;
    }
    const onChange = (): void => setReduced(prefersReducedMotion());
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

/**
 * Added-zone labels (handoff "Added-zone labels"): a white pill per added zone
 * with its code and local time, settled so the pills never overlap, each with a
 * leader line and dot when pushed off its own slice.
 */
export const AddedBadgesLayer = memo(function AddedBadgesLayer({
  added,
  badgeFontSize,
  labelOf,
  fixedTimedWidth = false,
  south = false,
}: {
  added: readonly MapAdded[];
  badgeFontSize: number;
  /** Label text per added zone; defaults to the zone's "EST 10:00 am" badge. */
  labelOf?: ((item: MapAdded) => string) | undefined;
  /** Size pills for `code + " 12:45 am"` so digits never jiggle while scrubbing. */
  fixedTimedWidth?: boolean | undefined;
  south?: boolean;
}) {
  const reduced = usePrefersReducedMotion();

  const badges = useMemo<BadgeLabel[]>(() => {
    const prepared = added.map((item) => {
      const text = labelOf?.(item) ?? item.badge;
      const code = badgeCode(item, text);
      const timed = fixedTimedWidth || text.includes(' ');
      const { w, h } = labelPillSize(code.length, badgeFontSize, timed);
      return { item, text, code, w, h };
    });
    const inputs: LabelSettleInput[] = prepared.map((p) => ({
      id: p.item.id,
      angle: p.item.offsetMinutes / 4,
      w: p.w,
      h: p.h,
    }));
    const settled = settleLabels(inputs, R, south);
    return settled.map((s, index) => {
      const p = prepared[index]!;
      return {
        id: s.id,
        text: p.text,
        code: p.code,
        x: s.x,
        y: s.y,
        w: p.w,
        h: p.h,
        leader: s.leader,
      };
    });
  }, [added, badgeFontSize, labelOf, fixedTimedWidth, south]);

  const [enterIds, setEnterIds] = useState<ReadonlySet<string>>(() => new Set());
  const [exits, setExits] = useState<ExitBadgeLabel[]>([]);
  const lastBadgesRef = useRef<ReadonlyMap<string, BadgeLabel>>(new Map());
  const renderedRef = useRef(false);
  const exitSeqRef = useRef(0);
  const exitTimersRef = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  useLayoutEffect(() => {
    const current = new Map(badges.map((b) => [b.id, b]));
    const prev = lastBadgesRef.current;
    if (reduced) {
      lastBadgesRef.current = current;
      renderedRef.current = true;
      return;
    }
    let fresh: string[] = [];
    if (renderedRef.current) {
      fresh = [...current.keys()].filter((id) => !prev.has(id));
      const removed = [...prev.values()].filter((b) => !current.has(b.id));
      if (removed.length > 0) {
        const entries = removed.map((b) => ({ ...b, seq: ++exitSeqRef.current }));
        setExits((list) => [...list, ...entries]);
        for (const entry of entries) {
          const timer = setTimeout(() => {
            exitTimersRef.current.delete(entry.seq);
            setExits((list) => list.filter((x) => x.seq !== entry.seq));
          }, ADDED_LABEL_EXIT_MS);
          exitTimersRef.current.set(entry.seq, timer);
        }
      }
    }
    setEnterIds((previous) => {
      const next = new Set([...previous].filter((id) => current.has(id)));
      for (const id of fresh) next.add(id);
      if (next.size === previous.size && [...previous].every((id) => next.has(id))) {
        return previous;
      }
      return next;
    });
    renderedRef.current = true;
    lastBadgesRef.current = current;
  }, [badges, reduced]);

  // Reduced motion: no exit list, no timers.
  useEffect(() => {
    if (!reduced) return;
    for (const timer of exitTimersRef.current.values()) clearTimeout(timer);
    exitTimersRef.current.clear();
    setExits([]);
  }, [reduced]);

  useEffect(
    () => () => {
      for (const timer of exitTimersRef.current.values()) clearTimeout(timer);
      exitTimersRef.current.clear();
    },
    [],
  );

  const strokeWidth = f1(2.4 * (badgeFontSize / 15));
  const textY = f1(badgeFontSize * 0.36);

  const pill = (b: BadgeLabel, key: string, exiting = false) => (
    <g
      key={key}
      className={exiting ? 'tf-map-badge-exit' : 'tf-map-badge'}
      style={{ transform: `translate(${f1(b.x)}px, ${f1(b.y)}px)` }}
      aria-hidden={exiting ? 'true' : undefined}
      pointerEvents="none"
    >
      <g
        className={`tf-map-badge-inner${!exiting && enterIds.has(b.id) ? ' tf-map-badge-enter' : ''}`}
      >
        <rect
          x={f1(-b.w / 2)}
          y={f1(-b.h / 2)}
          width={f1(b.w)}
          height={f1(b.h)}
          rx={f1(b.h / 2)}
          fill="#FFFFFF"
          stroke="#0D1530"
          strokeWidth={strokeWidth}
        />
        <text
          x={0}
          y={textY}
          textAnchor="middle"
          fontSize={f1(badgeFontSize)}
          fontWeight={900}
          fill="#0D1530"
          style={{ fontVariantNumeric: 'tabular-nums' }}
        >
          {b.text}
        </text>
      </g>
    </g>
  );

  const leader = (b: BadgeLabel, key: string, exiting = false) =>
    b.leader === null ? null : (
      <g
        key={key}
        className={exiting ? 'tf-map-badge-leader tf-map-badge-exit' : 'tf-map-badge-leader'}
        style={{ transform: `translate(${f1(b.x)}px, ${f1(b.y)}px)` }}
        aria-hidden={exiting ? 'true' : undefined}
        pointerEvents="none"
      >
        <line
          x1={0}
          y1={0}
          x2={f1(b.leader.x - b.x)}
          y2={f1(b.leader.y - b.y)}
          stroke="#FFFFFF"
          strokeWidth={LEADER_STROKE}
          strokeLinecap="round"
        />
        <circle
          cx={f1(b.leader.x - b.x)}
          cy={f1(b.leader.y - b.y)}
          r={LEADER_DOT_RADIUS}
          fill="#FFFFFF"
          stroke="#0D1530"
          strokeWidth={LEADER_DOT_STROKE}
        />
      </g>
    );

  return (
    <g pointerEvents="none">
      <g className="tf-map-added-leaders">
        {badges.map((b) => leader(b, b.id))}
        {exits.map((b) => leader(b, `exit-${b.seq}`, true))}
      </g>
      <g className="tf-map-added-badges">
        {exits.map((b) => pill(b, `exit-${b.seq}`, true))}
        {badges.map((b) => pill(b, b.id))}
      </g>
    </g>
  );
});

export interface InteractiveSlicesLayerProps {
  slices: readonly MapSlice[];
  addedOffsets: ReadonlySet<number>;
  /** ADR-0014: draw and hit-test the mirrored (south-pole) projection. */
  south?: boolean;
  /**
   * When false (no onPick), slices carry no role, no tab stop and no
   * interaction; the SVG stays a plain role="img".
   */
  interactive: boolean;
  /** Roving keyboard focus target (offsetMinutes), or null. */
  focusedOffset: number | null;
  /** Keyboard focus moved (or left the map). Drives the tooltip in the parent. */
  onFocusChange: (offsetMinutes: number | null) => void;
  /** Enter/Space on a focused, pickable slice. */
  onSlicePick: (offsetMinutes: number) => void;
}

/**
 * Accessibility pattern: roving tabindex over role="button" slices inside one
 * role="group", NOT role="listbox"/"option". A listbox announces "selected" and
 * implies single-choice selection state, but each slice is an action ("add this
 * zone") that toggles membership of the chosen list; buttons with roving
 * tabindex are announced correctly by NVDA/JAWS/VoiceOver, keep native
 * Enter/Space activation, and give exactly one tab stop into the map.
 *
 * Angular navigation order is the offset order (UTC-11 -> UTC+12): offset maps
 * monotonically to the slice angle, so Left/Up and Right/Down walk the ring in
 * one consistent rotational direction. Round 10 adds the half-hour slots to
 * this order too (fix #1: IST could not be reached by keyboard either).
 *
 * Pointer handling lives in the parent (round 10 drag-to-explore): the whole
 * map is one probe surface resolved from the pointer angle, so a drag that
 * crosses several wedges keeps working. These buttons are the keyboard and
 * accessibility surface only.
 */
export const InteractiveSlicesLayer = memo(function InteractiveSlicesLayer({
  slices,
  addedOffsets,
  south = false,
  interactive,
  focusedOffset,
  onFocusChange,
  onSlicePick,
}: InteractiveSlicesLayerProps) {
  const sliceRefs = useRef(new Map<number, SVGGElement>());

  const hitSlices = useMemo(
    () =>
      [...slices]
        .sort((a, b) => a.offsetMinutes - b.offsetMinutes)
        .map((s) => {
          const lon = offsetToLon(s.offsetMinutes);
          const isAdded = addedOffsets.has(s.offsetMinutes);
          return {
            slice: s,
            isAdded,
            hitPath: sector(lon - 7.5, lon + 7.5, INNER_GUTTER_R, R, south),
            focusPath: sector(lon - 7.5 + 1.5, lon + 7.5 - 1.5, INNER_GUTTER_R + 3, R - 3, south),
          };
        }),
    [slices, addedOffsets, south],
  );

  const moveFocus = (offsetMinutes: number) => {
    onFocusChange(offsetMinutes);
    const el = sliceRefs.current.get(offsetMinutes);
    if (typeof el?.focus === 'function') el.focus();
  };

  const handleKeyDown = (slice: MapSlice, isAdded: boolean) => (e: KeyboardEvent<SVGGElement>) => {
    if (!interactive) return;
    const offsets = hitSlices.map((h) => h.slice.offsetMinutes);
    const index = offsets.indexOf(slice.offsetMinutes);
    switch (e.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        e.preventDefault();
        moveFocus(offsets[(index + 1) % offsets.length]!);
        return;
      case 'ArrowLeft':
      case 'ArrowUp':
        e.preventDefault();
        moveFocus(offsets[(index - 1 + offsets.length) % offsets.length]!);
        return;
      case 'Home':
        e.preventDefault();
        moveFocus(offsets[0]!);
        return;
      case 'End':
        e.preventDefault();
        moveFocus(offsets[offsets.length - 1]!);
        return;
      case 'Enter':
      case ' ':
        e.preventDefault();
        if (!isAdded) onSlicePick(slice.offsetMinutes);
        return;
    }
  };

  return (
    <g>
      {hitSlices.map(({ slice, isAdded, hitPath, focusPath }) => {
        const tabbable =
          interactive &&
          slice.offsetMinutes === (focusedOffset ?? hitSlices[0]?.slice.offsetMinutes);
        return (
          <g
            key={slice.offsetMinutes}
            ref={(el) => {
              if (el) sliceRefs.current.set(slice.offsetMinutes, el);
              else sliceRefs.current.delete(slice.offsetMinutes);
            }}
            role={interactive ? 'button' : undefined}
            tabIndex={interactive ? (tabbable ? 0 : -1) : undefined}
            aria-disabled={interactive && isAdded ? true : undefined}
            aria-label={
              isAdded
                ? `${slice.code} · ${slice.name} · ${slice.timeLabel}, added`
                : `Add ${slice.code} · ${slice.name} · ${slice.timeLabel}`
            }
            className="tf-map-slice-btn"
            data-tf-offset={slice.offsetMinutes}
            onFocus={() => {
              if (interactive) onFocusChange(slice.offsetMinutes);
            }}
            onBlur={() => {
              if (interactive) onFocusChange(null);
            }}
            onKeyDown={handleKeyDown(slice, isAdded)}
          >
            <path d={hitPath} fill="transparent" pointerEvents="all" />
            <path d={focusPath} fill="none" className="tf-map-focus-ring" pointerEvents="none" />
          </g>
        );
      })}
    </g>
  );
});
