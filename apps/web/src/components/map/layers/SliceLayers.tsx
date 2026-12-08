import { memo, useMemo, useRef } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';

import { sky, vivid } from '../../../../../../packages/ui/src/sky';
import {
  C,
  f1,
  INNER_GUTTER_R,
  isWithinOneHour,
  localHourAtLon,
  offsetToLon,
  pt,
  R,
  rad,
  sector,
  STATIC_GUTTERS_PATH,
  STATIC_TINT_WEDGES,
  utcHourFromMs,
} from '../geometry';
import landPolar from '../land-polar.json';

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
}: {
  instantMs: number;
}) {
  const utcH = utcHourFromMs(instantMs);
  const wedges = useMemo(
    () =>
      STATIC_TINT_WEDGES.map((w) => ({
        key: w.key,
        d: w.d,
        fill: sky(localHourAtLon(utcH, w.midLon)),
      })),
    [utcH],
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

export const LandLayer = memo(function LandLayer() {
  return (
    <path d={landPolar.land} className="tf-map-land" strokeLinejoin="round" pointerEvents="none" />
  );
});

export const GuttersLayer = memo(function GuttersLayer() {
  return (
    <g pointerEvents="none">
      <path d={STATIC_GUTTERS_PATH} className="tf-map-gutter-stroke" strokeWidth={3} fill="none" />
      <circle cx={C} cy={C} r={INNER_GUTTER_R} className="tf-map-gutter-fill" />
    </g>
  );
});

export const SliceCodesLayer = memo(function SliceCodesLayer({
  slices,
  added,
}: {
  slices: readonly MapSlice[];
  added: readonly MapAdded[];
}) {
  const visibleCodes = useMemo(() => {
    return slices
      .filter((s) => s.offsetMinutes % 60 === 0)
      .filter((s) => !added.some((a) => isWithinOneHour(a.offsetMinutes, s.offsetMinutes)))
      .map((s) => {
        const [x, y] = pt(offsetToLon(s.offsetMinutes), R - 24);
        return {
          offsetMinutes: s.offsetMinutes,
          code: s.code,
          x: f1(x),
          y: f1(y + 4.5),
        };
      });
  }, [slices, added]);

  return (
    <g pointerEvents="none">
      {visibleCodes.map((c) => (
        <text
          key={c.offsetMinutes}
          x={c.x}
          y={c.y}
          textAnchor="middle"
          fontSize={13}
          fontWeight={900}
          className="tf-map-code"
          strokeWidth={3}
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
}: {
  instantMs: number;
  added: readonly MapAdded[];
}) {
  const utcH = utcHourFromMs(instantMs);
  const rims = useMemo(
    () =>
      added.map((a) => {
        const lon = offsetToLon(a.offsetMinutes);
        const col = sky(localHourAtLon(utcH, lon));
        const br = vivid(col);
        return {
          id: a.id,
          d: sector(lon - 7.5 + 1.1, lon + 7.5 - 1.1, 30, R - 5),
          br,
        };
      }),
    [added, utcH],
  );

  return (
    <g pointerEvents="none">
      {rims.map((item) => (
        <path
          key={item.id}
          d={item.d}
          fill={item.br}
          fillOpacity={0.22}
          stroke={item.br}
          strokeWidth={7}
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
}: {
  instantMs: number;
  hoveredOffsetMinutes: number | null;
  filterId: string;
}) {
  if (hoveredOffsetMinutes === null) return null;

  const utcH = utcHourFromMs(instantMs);
  const lon = offsetToLon(hoveredOffsetMinutes);
  const col = sky(localHourAtLon(utcH, lon));
  const mid = rad(90 - lon);
  const d = sector(lon - 7.5 + 1, lon + 7.5 - 1, 34, R - 8);
  const vv = vivid(col);
  const vvInner = vivid(col, 0.14);

  return (
    <g
      className="tf-map-hover"
      transform={`translate(${f1(10 * Math.cos(mid))} ${f1(10 * Math.sin(mid))})`}
      filter={`url(#${filterId})`}
      pointerEvents="none"
    >
      <path d={d} fill={vv} fillOpacity={0.9} stroke={vv} strokeWidth={14} strokeLinejoin="round" />
      <path d={d} fill="none" stroke={vvInner} strokeWidth={3} strokeLinejoin="round" />
    </g>
  );
});

export const AddedBadgesLayer = memo(function AddedBadgesLayer({
  instantMs,
  added,
  badgeFontSize,
}: {
  instantMs: number;
  added: readonly MapAdded[];
  badgeFontSize: number;
}) {
  const utcH = utcHourFromMs(instantMs);
  const badges = useMemo(
    () =>
      added.map((a) => {
        const lon = offsetToLon(a.offsetMinutes);
        const [bx, by] = pt(lon, R * 0.68);
        const w = (18 + a.badge.length * 8.4) * (badgeFontSize / 15);
        const h = 32 * (badgeFontSize / 15);
        const ring = vivid(sky(localHourAtLon(utcH, lon)));
        return {
          id: a.id,
          badge: a.badge,
          bx,
          by,
          w,
          h,
          ring,
        };
      }),
    [added, badgeFontSize, utcH],
  );

  return (
    <g pointerEvents="none">
      {badges.map((b) => (
        <g key={b.id}>
          <rect
            x={f1(b.bx - b.w / 2)}
            y={f1(b.by - b.h / 2)}
            width={f1(b.w)}
            height={f1(b.h)}
            rx={f1(b.h / 2)}
            className="tf-map-badge-bg"
            stroke={b.ring}
            strokeWidth={3}
          />
          <text
            x={f1(b.bx)}
            y={f1(b.by + badgeFontSize * 0.36)}
            textAnchor="middle"
            fontSize={badgeFontSize}
            fontWeight={900}
            className="tf-map-badge-ink"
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
            hitPath: sector(lon - 7.5, lon + 7.5, INNER_GUTTER_R, R),
            focusPath: sector(lon - 7.5 + 1.5, lon + 7.5 - 1.5, INNER_GUTTER_R + 3, R - 3),
          };
        }),
    [slices, addedOffsets],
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
