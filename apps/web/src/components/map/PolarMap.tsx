import { useCallback, useId, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';

import { offsetToLon, PAD, pt, R, VIEWBOX } from './geometry';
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

/** viewBox is `-PAD -PAD (800+2*PAD) (800+2*PAD)`; svg fills the container width. */
const VIEWBOX_SIZE = 800 + 2 * PAD;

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
  const [focusedOffset, setFocusedOffset] = useState<number | null>(null);

  // Touch: first tap on a slice arms it (shows the hover/tooltip state), a
  // second tap on the same slice picks. Tapping elsewhere disarms and clears.
  const tapArmedRef = useRef<number | null>(null);
  const lastPointerTypeRef = useRef<string>('mouse');
  const [isTouch, setIsTouch] = useState(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches,
  );

  const addedOffsets = useMemo(() => new Set(added.map((a) => a.offsetMinutes)), [added]);
  const interactive = onPick != null;

  const setHoverAtClient = useCallback((slice: MapSlice, clientX: number, clientY: number) => {
    if (!containerRef.current) {
      setHover(null);
      return;
    }
    const rect = containerRef.current.getBoundingClientRect();
    let x = clientX - rect.left;
    let y = clientY - rect.top;
    if (rect.width > 160) {
      x = Math.max(80, Math.min(rect.width - 80, x));
      y = Math.max(64, y);
    }
    setHover({ slice, x, y });
  }, []);

  /** Keyboard focus: anchor the tooltip at the slice's outer midpoint. */
  const handleFocusChange = useCallback(
    (offsetMinutes: number | null) => {
      setFocusedOffset(offsetMinutes);
      if (offsetMinutes == null || !containerRef.current) {
        setHover(null);
        return;
      }
      const slice = slices.find((s) => s.offsetMinutes === offsetMinutes);
      if (!slice) {
        setHover(null);
        return;
      }
      const rect = containerRef.current.getBoundingClientRect();
      const scale = rect.width / VIEWBOX_SIZE;
      const [sx, sy] = pt(offsetToLon(offsetMinutes), R - 30);
      setHover({ slice, x: (sx + PAD) * scale, y: (sy + PAD) * scale });
    },
    [slices],
  );

  const handlePointerLeave = useCallback(() => {
    // Touch taps must keep their tooltip until another tap clears it; the
    // synthetic pointerleave that follows a touch pointerup would erase it.
    if (lastPointerTypeRef.current === 'touch') return;
    setHover(null);
  }, []);

  const handleSlicePointerDown = useCallback(
    (slice: MapSlice, pointerType: string, clientX: number, clientY: number) => {
      lastPointerTypeRef.current = pointerType;
      setIsTouch(pointerType === 'touch');
      if (pointerType !== 'touch') return;
      if (tapArmedRef.current === slice.offsetMinutes) {
        // Second tap on the same slice: pick it.
        tapArmedRef.current = null;
        setHoverAtClient(slice, clientX, clientY);
        onPick?.(slice.offsetMinutes);
      } else {
        // First tap: arm and show the hover/tooltip state only.
        tapArmedRef.current = slice.offsetMinutes;
        setHoverAtClient(slice, clientX, clientY);
      }
    },
    [onPick, setHoverAtClient],
  );

  const handleSlicePointerEnter = useCallback(
    (slice: MapSlice, pointerType: string, clientX: number, clientY: number) => {
      if (pointerType === 'touch') return;
      lastPointerTypeRef.current = pointerType;
      setIsTouch(false);
      setHoverAtClient(slice, clientX, clientY);
    },
    [setHoverAtClient],
  );

  const handleSliceClick = useCallback(
    (slice: MapSlice) => {
      // Touch picking happens on the second tap (pointerdown), not on click.
      if (lastPointerTypeRef.current === 'touch') return;
      if (addedOffsets.has(slice.offsetMinutes)) return;
      onPick?.(slice.offsetMinutes);
    },
    [addedOffsets, onPick],
  );

  const handleContainerPointerDown = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    lastPointerTypeRef.current = e.pointerType;
    setIsTouch(e.pointerType === 'touch');
    if (e.pointerType !== 'touch') return;
    const target = e.target;
    if (target instanceof Element && target.closest('.tf-map-slice-btn')) return;
    // Tap elsewhere: disarm and clear the tooltip.
    tapArmedRef.current = null;
    setHover(null);
  }, []);

  const isCard = variant === 'card';
  const badgeFontSize = isCard ? 26 : 15;
  const hoveredUnaddedOffset =
    hover && !addedOffsets.has(hover.slice.offsetMinutes) ? hover.slice.offsetMinutes : null;

  return (
    <div
      ref={containerRef}
      className={`tf-polar-map tf-polar-map--${variant}`}
      onPointerDown={handleContainerPointerDown}
      onPointerLeave={handlePointerLeave}
    >
      <svg viewBox={VIEWBOX} role={interactive ? 'group' : 'img'} aria-label={label}>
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
          interactive={interactive}
          focusedOffset={focusedOffset}
          onFocusChange={handleFocusChange}
          onSlicePointerDown={handleSlicePointerDown}
          onSlicePointerEnter={handleSlicePointerEnter}
          onSliceClick={handleSliceClick}
          onSlicePick={(offsetMinutes) => onPick?.(offsetMinutes)}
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
            : `${isTouch ? 'Tap' : 'Click'} to add ${hover.slice.code}`}
          <span className="tf-map-tip-sub">
            {hover.slice.name} · {hover.slice.timeLabel}
            {addedOffsets.has(hover.slice.offsetMinutes) ? ' · added' : ''}
          </span>
        </div>
      )}
    </div>
  );
}
