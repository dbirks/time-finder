import { memo, useMemo } from 'react';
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
  onSliceHover: (slice: MapSlice | null, clientX: number, clientY: number) => void;
  onSlicePick: (offsetMinutes: number) => void;
}

export const InteractiveSlicesLayer = memo(function InteractiveSlicesLayer({
  slices,
  addedOffsets,
  onSliceHover,
  onSlicePick,
}: InteractiveSlicesLayerProps) {
  const hitSlices = useMemo(
    () =>
      slices
        .filter((s) => s.offsetMinutes % 60 === 0)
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

  return (
    <g>
      {hitSlices.map(({ slice, isAdded, hitPath, focusPath }) => {
        const handlePointer = (e: PointerEvent<SVGGElement>) => {
          onSliceHover(slice, e.clientX, e.clientY);
        };
        const handleKeyDown = (e: KeyboardEvent<SVGGElement>) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSlicePick(slice.offsetMinutes);
          }
        };
        return (
          <g
            key={slice.offsetMinutes}
            role="button"
            tabIndex={0}
            aria-label={
              isAdded
                ? `${slice.code}, ${slice.name}, ${slice.timeLabel} (added)`
                : `Add ${slice.code}, ${slice.name}, ${slice.timeLabel}`
            }
            className="tf-map-slice-btn"
            onPointerEnter={handlePointer}
            onPointerMove={handlePointer}
            onClick={() => onSlicePick(slice.offsetMinutes)}
            onKeyDown={handleKeyDown}
          >
            <path d={hitPath} fill="transparent" pointerEvents="all" />
            <path d={focusPath} fill="none" className="tf-map-focus-ring" pointerEvents="none" />
          </g>
        );
      })}
    </g>
  );
});
