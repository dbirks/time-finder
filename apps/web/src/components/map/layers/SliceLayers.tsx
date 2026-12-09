import { memo, useMemo, useRef } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';

import { sky, vivid } from '@time-finder/ui';
import {
  C,
  f1,
  getStaticGuttersPath,
  getStaticTintWedges,
  INNER_GUTTER_R,
  isWithinOneHour,
  localHourAtLon,
  midRad,
  offsetToLon,
  pt,
  R,
  rsector,
  sector,
  utcHourFromMs,
} from '../geometry';
import type { MapLabelTone } from '../mapSettings';
import landPolar from '../land-polar.json';
import landPolarSouth from '../land-polar-south.json';

/**
 * ADR-0013 item 4: the highlight of a slice (added, tapped, hovered) follows
 * that slice's own wedge -- the same inner and outer radius and the same
 * angular edges -- inset a little so neighbouring highlights do not merge,
 * with corners rounded by a few map units instead of a thick round stroke.
 */
const SLICE_HALF_SPAN_DEG = 7.5;
const HIGHLIGHT_EDGE_INSET_DEG = 1;
const HIGHLIGHT_RADIAL_INSET = 2;
const HIGHLIGHT_CORNER_R = 3;

/** The highlight wedge for the 15° slice centred on longitude `lon`. */
function highlightWedge(lon: number, south = false): string {
  return rsector(
    lon - SLICE_HALF_SPAN_DEG + HIGHLIGHT_EDGE_INSET_DEG,
    lon + SLICE_HALF_SPAN_DEG - HIGHLIGHT_EDGE_INSET_DEG,
    INNER_GUTTER_R + HIGHLIGHT_RADIAL_INSET,
    R - HIGHLIGHT_RADIAL_INSET,
    HIGHLIGHT_CORNER_R,
    HIGHLIGHT_CORNER_R,
    south,
  );
}

export interface MapSlice {
  offsetMinutes: number;
  code: string;
  name: string;
  timeLabel: string;
}

export interface MapAdded {
  id: string;
  offsetMinutes: number;
  badge: string;
}

export const OceanAndTintLayer = memo(function OceanAndTintLayer({
  instantMs,
  south = false,
}: {
  instantMs: number;
  south?: boolean;
}) {
  const utcH = utcHourFromMs(instantMs);
  const wedges = useMemo(
    () =>
      getStaticTintWedges(south).map((w) => ({
        key: w.key,
        d: w.d,
        fill: sky(localHourAtLon(utcH, w.midLon)),
      })),
    [utcH, south],
  );

  return (
    <g pointerEvents="none">
      <circle cx={C} cy={C} r={R} className="tf-map-ocean" />
      {wedges.map((w) => (
        <path key={w.key} d={w.d} fill={w.fill} className="tf-slice" />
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
  const fontSize = codeSize ?? 13;
  const radius = codeSize !== undefined ? R - codeSize * 1.75 : R - 24;
  const haloWidth = codeSize !== undefined ? f1(codeSize * 0.25) : 3;

  const visibleCodes = useMemo(() => {
    return slices
      .filter((s) => s.offsetMinutes % 60 === 0)
      .filter((s) => !added.some((a) => isWithinOneHour(a.offsetMinutes, s.offsetMinutes)))
      .map((s) => {
        const [x, y] = pt(offsetToLon(s.offsetMinutes), radius, south);
        return {
          offsetMinutes: s.offsetMinutes,
          code: s.code,
          x: f1(x),
          y: f1(y + fontSize * 0.35),
        };
      });
  }, [slices, added, radius, fontSize, south]);

  return (
    <g pointerEvents="none">
      {visibleCodes.map((c) => (
        <text
          key={c.offsetMinutes}
          x={c.x}
          y={c.y}
          textAnchor="middle"
          fontSize={fontSize}
          fontWeight={900}
          className="tf-map-code"
          strokeWidth={haloWidth}
          paintOrder="stroke"
        >
          {c.code}
        </text>
      ))}
    </g>
  );
});

export const TappedSliceLayer = memo(function TappedSliceLayer({
  instantMs,
  tappedOffsetMinutes,
  south = false,
}: {
  instantMs: number;
  tappedOffsetMinutes: number | null;
  south?: boolean;
}) {
  if (tappedOffsetMinutes === null) return null;

  const utcH = utcHourFromMs(instantMs);
  const lon = offsetToLon(tappedOffsetMinutes);
  const vv = vivid(sky(localHourAtLon(utcH, lon)));

  return (
    <path
      className="tf-map-tapped"
      d={highlightWedge(lon, south)}
      fill={vv}
      fillOpacity={0.4}
      stroke={vv}
      strokeWidth={2}
      strokeLinejoin="round"
      pointerEvents="none"
    />
  );
});

export const AddedSlicesLayer = memo(function AddedSlicesLayer({
  instantMs,
  added,
  south = false,
}: {
  instantMs: number;
  added: readonly MapAdded[];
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
          br: vivid(col),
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
          fill={item.br}
          fillOpacity={0.16}
          stroke={item.br}
          strokeWidth={2}
          strokeLinejoin="round"
        />
      ))}
    </g>
  );
});

export const HoverSliceLayer = memo(function HoverSliceLayer({
  instantMs,
  hoveredOffsetMinutes,
  filterId,
  south = false,
}: {
  instantMs: number;
  hoveredOffsetMinutes: number | null;
  filterId: string;
  south?: boolean;
}) {
  if (hoveredOffsetMinutes === null) return null;

  const utcH = utcHourFromMs(instantMs);
  const lon = offsetToLon(hoveredOffsetMinutes);
  const col = sky(localHourAtLon(utcH, lon));
  const mid = midRad(lon, south);
  const d = highlightWedge(lon, south);
  const vv = vivid(col);

  return (
    <g
      className="tf-map-hover"
      transform={`translate(${f1(10 * Math.cos(mid))} ${f1(10 * Math.sin(mid))})`}
      filter={`url(#${filterId})`}
      pointerEvents="none"
    >
      <path d={d} fill={vv} fillOpacity={0.4} stroke={vv} strokeWidth={2} strokeLinejoin="round" />
    </g>
  );
});

export const AddedBadgesLayer = memo(function AddedBadgesLayer({
  added,
  badgeFontSize,
  radiusFactor = 0.68,
  labelTone = 'black',
  south = false,
}: {
  added: readonly MapAdded[];
  badgeFontSize: number;
  radiusFactor?: number;
  labelTone?: MapLabelTone;
  south?: boolean;
}) {
  const [bg, border, ink] =
    labelTone === 'white' ? ['#FFFFFF', '#0D1530', '#0D1530'] : ['#0D1530', '#FFFFFF', '#FFFFFF'];

  const badges = useMemo(
    () =>
      added.map((a) => {
        const lon = offsetToLon(a.offsetMinutes);
        const [bx, by] = pt(lon, R * radiusFactor, south);
        const w = (20 + a.badge.length * 8.4) * (badgeFontSize / 15);
        const h = 32 * (badgeFontSize / 15);
        const strokeWidth = f1(2.6 * (badgeFontSize / 15));
        return {
          id: a.id,
          badge: a.badge,
          bx,
          by,
          w,
          h,
          strokeWidth,
        };
      }),
    [added, badgeFontSize, radiusFactor, south],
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
  /** Keyboard focus moved (or left the map). Drives lift + tooltip in the parent. */
  onFocusChange: (offsetMinutes: number | null) => void;
  onSlicePointerDown: (
    slice: MapSlice,
    pointerType: string,
    clientX: number,
    clientY: number,
  ) => void;
  onSlicePointerEnter: (
    slice: MapSlice,
    pointerType: string,
    clientX: number,
    clientY: number,
  ) => void;
  onSliceClick: (slice: MapSlice) => void;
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
 * one consistent rotational direction.
 */
export const InteractiveSlicesLayer = memo(function InteractiveSlicesLayer({
  slices,
  addedOffsets,
  south = false,
  interactive,
  focusedOffset,
  onFocusChange,
  onSlicePointerDown,
  onSlicePointerEnter,
  onSliceClick,
  onSlicePick,
}: InteractiveSlicesLayerProps) {
  const sliceRefs = useRef(new Map<number, SVGGElement>());

  const hitSlices = useMemo(
    () =>
      slices
        .filter((s) => s.offsetMinutes % 60 === 0)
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
            onPointerDown={(e: PointerEvent<SVGGElement>) =>
              onSlicePointerDown(slice, e.pointerType, e.clientX, e.clientY)
            }
            onPointerEnter={(e: PointerEvent<SVGGElement>) =>
              onSlicePointerEnter(slice, e.pointerType, e.clientX, e.clientY)
            }
            onClick={() => onSliceClick(slice)}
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
