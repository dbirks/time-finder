import { memo, useMemo, useRef } from 'react';
import type { KeyboardEvent } from 'react';

import { sky, vivid } from '@time-finder/ui';
import {
  C,
  f1,
  formatUtcOffset,
  getStaticGuttersPath,
  getStaticTintWedges,
  INNER_GUTTER_R,
  isWithinOneHour,
  localHourAtLon,
  offsetToLon,
  pt,
  R,
  rsector,
  sector,
  utcHourFromMs,
} from '../geometry';
import { isHalfSlot, LABELLED_HALF_SLOTS } from '../../../model/map';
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

/** Display code for a slice: `Etc/GMT…` fallbacks show as e.g. "UTC−9" (ADR-0018 item 6). */
export function sliceDisplayCode(slice: Pick<MapSlice, 'offsetMinutes' | 'code' | 'zone'>): string {
  if (slice.zone?.startsWith('Etc/GMT')) return formatUtcOffset(slice.offsetMinutes);
  return slice.code;
}

/** Display name for a slice: `Etc/GMT…` fallbacks show as e.g. "UTC−9". */
export function sliceDisplayName(slice: Pick<MapSlice, 'offsetMinutes' | 'name' | 'zone'>): string {
  if (slice.zone?.startsWith('Etc/GMT')) return formatUtcOffset(slice.offsetMinutes);
  return slice.name;
}

export const OceanAndTintLayer = memo(function OceanAndTintLayer({
  instantMs,
  south = false,
}: {
  instantMs: number;
  south?: boolean;
}) {
  const utcH = utcHourFromMs(instantMs);
  /**
   * Round 11: 1.25° sub-wedges, so 288 colours across the ocean instead of 72
   * blocks. Neighbouring wedges that land on the same sky colour are merged
   * into one path (subpaths in a single `d`), which keeps the DOM small even
   * though the gradient is fine-grained.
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
      {wedges.map((w, idx) => (
        <path key={idx} d={w.d} fill={w.fill} className="tf-slice" />
      ))}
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
 * Round 10 ("Slice codes"): every slice shows the common code for its offset
 * on the chosen date in white with a dark navy halo, pushed out towards the
 * rim (centre at R − 1.15 × font size). A labelled half-hour slot sits on the
 * gutter between two hour slices at 0.9 × the code size and a bit further in.
 * Slices that are added, and the hour slices next to an added half-hour zone,
 * are hidden (fix #4: labels used to overlap there).
 */
export const SliceCodesLayer = memo(function SliceCodesLayer({
  slices,
  added,
  codeSize,
  south = false,
}: {
  slices: readonly MapSlice[];
  added: readonly MapAdded[];
  codeSize?: number | undefined;
  south?: boolean;
}) {
  const fontSize = codeSize ?? 22;

  const visibleCodes = useMemo(() => {
    const addedOffsets = added.map((a) => a.offsetMinutes);
    const out: { key: number; code: string; x: string; y: string; size: number }[] = [];
    for (const slice of slices) {
      const offset = slice.offsetMinutes;
      const addedHere = addedOffsets.includes(offset);
      if (addedHere) continue;
      if (isHalfSlot(offset)) {
        // Only the common half-hour zone is labelled (ADR-0015 Q4, option A).
        if (slice.zone === undefined || !LABELLED_HALF_SLOTS.includes(slice.zone)) continue;
      } else if (
        addedOffsets.some(
          (addedOffset) => isHalfSlot(addedOffset) && isWithinOneHour(addedOffset, offset),
        )
      ) {
        // An added half-hour zone owns the gutter: hide its two hour neighbours.
        continue;
      }
      const size = isHalfSlot(offset) ? fontSize * 0.9 : fontSize;
      const radius = isHalfSlot(offset) ? R - fontSize * 2.7 : R - fontSize * 1.15;
      const [x, y] = pt(offsetToLon(offset), radius, south);
      out.push({
        key: offset,
        code: sliceDisplayCode(slice),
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
 * Added-zone labels (round 10): white pill, navy text, 2.4-unit navy border.
 * The start screen shows the code only, at R − 1.7 × code size; result maps
 * show "EST 10a" at 0.64R. The black/white label setting is gone.
 */
export const AddedBadgesLayer = memo(function AddedBadgesLayer({
  added,
  badgeFontSize,
  radiusFactor = 0.64,
  radius,
  labelOf,
  fixedTimedWidth = false,
  south = false,
}: {
  added: readonly MapAdded[];
  badgeFontSize: number;
  radiusFactor?: number;
  /** Explicit radius (overrides `radiusFactor * R`) — the start screen's rim position. */
  radius?: number | undefined;
  /** Label text per added zone; defaults to the zone's "EST 10a" badge. */
  labelOf?: ((item: MapAdded) => string) | undefined;
  /** Size pills for `code + " 12:45p"` so digits never jiggle while scrubbing. */
  fixedTimedWidth?: boolean | undefined;
  south?: boolean;
}) {
  const bg = '#FFFFFF';
  const border = '#0D1530';
  const ink = '#0D1530';

  const badges = useMemo(
    () =>
      added.map((a) => {
        const lon = offsetToLon(a.offsetMinutes);
        const text = labelOf?.(a) ?? a.badge;
        const [bx, by] = pt(lon, radius ?? R * radiusFactor, south);
        const codePart =
          a.code ?? (text.includes(' ') ? text.slice(0, text.lastIndexOf(' ')) : text);
        const charCount = fixedTimedWidth ? codePart.length + 7 : text.length;
        const w = (18 + charCount * 8.6) * (badgeFontSize / 15);
        const h = 30 * (badgeFontSize / 15);
        const strokeWidth = f1(2.4 * (badgeFontSize / 15));
        return {
          id: a.id,
          badge: text,
          bx,
          by,
          w,
          h,
          strokeWidth,
        };
      }),
    [added, badgeFontSize, radius, radiusFactor, labelOf, fixedTimedWidth, south],
  );

  return (
    <g pointerEvents="none">
      {badges.map((b) => (
        <g key={b.id} className="tf-map-badge">
          <rect
            x={f1(b.bx - b.w / 2)}
            y={f1(b.by - b.h / 2)}
            width={f1(b.w)}
            height={f1(b.h)}
            rx={f1(b.h / 2)}
            fill={bg}
            stroke={border}
            strokeWidth={b.strokeWidth}
          />
          <text
            x={f1(b.bx)}
            y={f1(b.by + badgeFontSize * 0.36)}
            textAnchor="middle"
            fontSize={f1(badgeFontSize)}
            fontWeight={900}
            fill={ink}
            style={{ fontVariantNumeric: 'tabular-nums' }}
          >
            {b.badge}
          </text>
        </g>
      ))}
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
                ? `${sliceDisplayCode(slice)} · ${sliceDisplayName(slice)} · ${slice.timeLabel}, added`
                : `Add ${sliceDisplayCode(slice)} · ${sliceDisplayName(slice)} · ${slice.timeLabel}`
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
