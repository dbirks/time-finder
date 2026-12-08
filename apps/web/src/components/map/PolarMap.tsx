import { useCallback, useId, useMemo, useRef, useState } from 'react';

import { VIEWBOX } from './geometry';
import {
  AddedBadgesLayer,
  AddedSlicesLayer,
  GuttersLayer,
  HoverSliceLayer,
  InteractiveSlicesLayer,
  LandLayer,
  NightLayer,
  OceanAndTintLayer,
  SkyRingLayer,
  SliceCodesLayer,
  type MapAdded,
  type MapSlice,
} from './layers';
import './map.css';

export type { MapAdded, MapSlice } from './layers';

export interface PolarMapProps {
  instantMs: number;
  slices: MapSlice[];
  added: MapAdded[];
  night: 'faint' | 'off';
  variant: 'hero' | 'card' | 'big';
  onPick?: (offsetMinutes: number) => void;
  label: string;
}

interface HoverState {
  slice: MapSlice;
  x: number;
  y: number;
}

export function PolarMap({
  instantMs,
  slices,
  added,
  night,
  variant,
  onPick,
  label,
}: PolarMapProps) {
  const filterId = useId().replace(/:/g, '');
  const containerRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<HoverState | null>(null);

  const addedOffsets = useMemo(() => new Set(added.map((a) => a.offsetMinutes)), [added]);

  const handleSliceHover = useCallback(
    (slice: MapSlice | null, clientX: number, clientY: number) => {
      if (!slice || !containerRef.current) {
        setHover(null);
        return;
      }
      const rect = containerRef.current.getBoundingClientRect();
      setHover({
        slice,
        x: clientX - rect.left,
        y: clientY - rect.top,
      });
    },
    [],
  );

  const handlePointerLeave = useCallback(() => {
    setHover(null);
  }, []);

  const handleSlicePick = useCallback(
    (offsetMinutes: number) => {
      onPick?.(offsetMinutes);
    },
    [onPick],
  );

  const isCard = variant === 'card';
  const badgeFontSize = isCard ? 26 : 15;
  const hoveredUnaddedOffset =
    hover && !addedOffsets.has(hover.slice.offsetMinutes) ? hover.slice.offsetMinutes : null;

  return (
    <div
      ref={containerRef}
      className={`tf-polar-map tf-polar-map--${variant}`}
      onPointerLeave={handlePointerLeave}
    >
      <svg viewBox={VIEWBOX} role="img" aria-label={label}>
        <defs>
          <filter id={filterId} x="-40%" y="-40%" width="180%" height="180%">
            <feDropShadow dx="0" dy="10" stdDeviation="10" floodColor="#000" floodOpacity="0.45" />
          </filter>
        </defs>

        <OceanAndTintLayer instantMs={instantMs} />
        <LandLayer />
        <NightLayer instantMs={instantMs} night={night} />
        <GuttersLayer />
        {!isCard && <SliceCodesLayer slices={slices} added={added} />}
        <AddedSlicesLayer instantMs={instantMs} added={added} />
        <HoverSliceLayer
          instantMs={instantMs}
          hoveredOffsetMinutes={hoveredUnaddedOffset}
          filterId={filterId}
        />
        <SkyRingLayer instantMs={instantMs} showLabelsAndMarkers={!isCard} />
        <AddedBadgesLayer instantMs={instantMs} added={added} badgeFontSize={badgeFontSize} />
        <InteractiveSlicesLayer
          slices={slices}
          addedOffsets={addedOffsets}
          onSliceHover={handleSliceHover}
          onSlicePick={handleSlicePick}
        />
      </svg>

      {hover && (
        <div
          className="tf-map-tip"
          style={{ left: `${hover.x}px`, top: `${hover.y}px` }}
          role="status"
        >
          {addedOffsets.has(hover.slice.offsetMinutes)
            ? hover.slice.code
            : `Click to add ${hover.slice.code}`}
          <span className="tf-map-tip-sub">
            {hover.slice.name} · {hover.slice.timeLabel}
            {addedOffsets.has(hover.slice.offsetMinutes) ? ' · added' : ''}
          </span>
        </div>
      )}
    </div>
  );
}
