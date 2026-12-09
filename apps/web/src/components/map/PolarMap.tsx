import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';

import {
  bannerViewBox,
  formatUtcOffset,
  offsetToLon,
  PAD,
  pt,
  R,
  SIMPLE_VIEWBOX,
  VIEWBOX,
} from './geometry';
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
import { useMapSettings } from './mapSettings';
import './map.css';

export type { MapAdded, MapSlice } from './layers';

export interface PolarMapProps {
  instantMs: number;
  slices: MapSlice[];
  added: MapAdded[];
  night: 'faint' | 'off';
  variant: 'hero' | 'card' | 'big' | 'banner';
  onPick?: ((offsetMinutes: number) => void) | undefined;
  onRemove?: ((id: string) => void) | undefined;
  phone?: boolean | undefined;
  label: string;
}

interface HoverState {
  slice: MapSlice;
  x: number;
  y: number;
}

/** ADR-0013 item 3: the phone status line names the slice last tapped. */
interface TapStatus {
  action: 'added' | 'removed';
  code: string;
  name: string;
  offsetMinutes: number;
}

const FULL_VIEWBOX_SIZE = 800 + 2 * PAD;
const SIMPLE_VIEWBOX_SIZE = 720;

function useIsPhone(phoneProp: boolean | undefined): boolean {
  const [matches, setMatches] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 699px)').matches
      : false,
  );

  useEffect(() => {
    if (phoneProp !== undefined) return undefined;
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia('(max-width: 699px)');
    const update = () => setMatches(mq.matches);
    update();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', update);
      return () => mq.removeEventListener('change', update);
    }
    return undefined;
  }, [phoneProp]);

  return phoneProp ?? matches;
}

export function PolarMap({
  instantMs,
  slices,
  added,
  night,
  variant,
  onPick,
  onRemove,
  phone: phoneProp,
  label,
}: PolarMapProps) {
  const filterId = useId().replace(/:/g, '');
  const containerRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<HoverState | null>(null);
  const [focusedOffset, setFocusedOffset] = useState<number | null>(null);
  const [tapStatus, setTapStatus] = useState<TapStatus | null>(null);

  const { skyRing, labelTone, pole } = useMapSettings();
  /** ADR-0014: the stored setting picks the pole the map is centred on. */
  const south = pole === 'south';
  const isPhone = useIsPhone(phoneProp);
  const isSimplePhone = isPhone || variant === 'banner';
  const showSkyRing = !isSimplePhone && skyRing;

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

  /** Keyboard focus: anchor the tooltip at the slice's outer midpoint (desktop only). */
  const handleFocusChange = useCallback(
    (offsetMinutes: number | null) => {
      setFocusedOffset(offsetMinutes);
      if (isSimplePhone || offsetMinutes == null || !containerRef.current) {
        setHover(null);
        return;
      }
      const slice = slices.find((s) => s.offsetMinutes === offsetMinutes);
      if (!slice) {
        setHover(null);
        return;
      }
      const rect = containerRef.current.getBoundingClientRect();
      const vbOffset = showSkyRing ? PAD : -40;
      const vbSize = showSkyRing ? FULL_VIEWBOX_SIZE : SIMPLE_VIEWBOX_SIZE;
      const scale = rect.width / vbSize;
      const [sx, sy] = pt(offsetToLon(offsetMinutes), R - 30, south);
      setHover({ slice, x: (sx + vbOffset) * scale, y: (sy + vbOffset) * scale });
    },
    [isSimplePhone, showSkyRing, slices, south],
  );

  const handlePointerLeave = useCallback(() => {
    if (lastPointerTypeRef.current === 'touch') return;
    setHover(null);
  }, []);

  /** ADR-0013 item 3: one tap or click toggles — add when unadded, otherwise
   * remove every added zone shown by that slice. Same on phone and desktop. */
  const toggleSlice = useCallback(
    (slice: MapSlice) => {
      if (!interactive) return;
      const items = added.filter((a) => a.offsetMinutes === slice.offsetMinutes);
      const removing = items.length > 0;
      if (removing) {
        for (const item of items) onRemove?.(item.id);
      } else {
        onPick?.(slice.offsetMinutes);
      }
      setTapStatus({
        action: removing ? 'removed' : 'added',
        code: slice.code,
        name: slice.name,
        offsetMinutes: slice.offsetMinutes,
      });
    },
    [added, interactive, onPick, onRemove],
  );

  const toggleOffset = useCallback(
    (offsetMinutes: number) => {
      const slice = slices.find((s) => s.offsetMinutes === offsetMinutes);
      if (slice) toggleSlice(slice);
    },
    [slices, toggleSlice],
  );

  const handleSlicePointerDown = useCallback(
    (slice: MapSlice, pointerType: string) => {
      lastPointerTypeRef.current = pointerType;
      setIsTouch(pointerType === 'touch');
      if (pointerType !== 'touch') return; // mouse toggles on click
      setHover(null);
      toggleSlice(slice);
    },
    [toggleSlice],
  );

  const handleSlicePointerEnter = useCallback(
    (slice: MapSlice, pointerType: string, clientX: number, clientY: number) => {
      if (isSimplePhone || pointerType === 'touch') return;
      lastPointerTypeRef.current = pointerType;
      setIsTouch(false);
      setHoverAtClient(slice, clientX, clientY);
    },
    [isSimplePhone, setHoverAtClient],
  );

  const handleSliceClick = useCallback(
    (slice: MapSlice) => {
      // Touch taps toggle on pointerdown, not on click.
      if (lastPointerTypeRef.current === 'touch') return;
      toggleSlice(slice);
    },
    [toggleSlice],
  );

  /** Keyboard: Enter/Space on a focused, added slice removes it (the slices
   * layer only fires onSlicePick for unadded slices). */
  const handleContainerKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLDivElement>) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      if (!interactive) return;
      const target = event.target;
      if (!(target instanceof Element) || !target.closest('.tf-map-slice-btn')) return;
      if (focusedOffset == null || !addedOffsets.has(focusedOffset)) return;
      event.preventDefault();
      toggleOffset(focusedOffset);
    },
    [addedOffsets, focusedOffset, interactive, toggleOffset],
  );

  const handleContainerPointerDown = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    lastPointerTypeRef.current = e.pointerType;
    setIsTouch(e.pointerType === 'touch');
    const target = e.target;
    if (target instanceof Element && target.closest('.tf-map-slice-btn')) return;
    if (e.pointerType !== 'touch') return;
    setHover(null);
  }, []);

  const viewBox =
    variant === 'banner'
      ? bannerViewBox(added, south)
      : isSimplePhone || !showSkyRing
        ? SIMPLE_VIEWBOX
        : VIEWBOX;

  const showCodes = variant !== 'card';
  const codeSize = isSimplePhone ? 22 : !showSkyRing ? 15 : undefined;
  const badgeFontSize = isSimplePhone ? 30 : variant === 'card' ? 26 : 22;
  const badgeRadiusFactor = isSimplePhone ? 0.62 : 0.68;

  const hoveredUnaddedOffset =
    !isSimplePhone && hover && !addedOffsets.has(hover.slice.offsetMinutes)
      ? hover.slice.offsetMinutes
      : null;

  const statusText =
    tapStatus === null
      ? ''
      : `${tapStatus.action === 'added' ? 'Added' : 'Removed'} ${tapStatus.code} · ${tapStatus.name} · ${formatUtcOffset(tapStatus.offsetMinutes)}`;

  /** ADR-0014: the label names the pole the view is centred on. */
  const ariaLabel = south ? label.replace(/North Pole/g, 'South Pole') : label;

  return (
    <div
      ref={containerRef}
      className={`tf-polar-map tf-polar-map--${variant}`}
      onPointerDown={handleContainerPointerDown}
      onPointerLeave={handlePointerLeave}
      onKeyDown={handleContainerKeyDown}
    >
      <svg viewBox={viewBox} role={interactive ? 'group' : 'img'} aria-label={ariaLabel}>
        <defs>
          <filter id={filterId} x="-40%" y="-40%" width="180%" height="180%">
            <feDropShadow dx="0" dy="10" stdDeviation="10" floodColor="#000" floodOpacity="0.45" />
          </filter>
        </defs>

        <OceanAndTintLayer instantMs={instantMs} south={south} />
        <LandLayer south={south} />
        <NightLayer instantMs={instantMs} night={night} south={south} />
        <GuttersLayer south={south} />
        {/* ADR-0013 item 4: highlights first; slice codes and added chips above. */}
        <AddedSlicesLayer instantMs={instantMs} added={added} south={south} />
        <HoverSliceLayer
          instantMs={instantMs}
          hoveredOffsetMinutes={hoveredUnaddedOffset}
          filterId={filterId}
          south={south}
        />
        {showSkyRing && (
          <SkyRingLayer
            instantMs={instantMs}
            showLabelsAndMarkers={variant !== 'card'}
            south={south}
          />
        )}
        {showCodes && (
          <SliceCodesLayer slices={slices} added={added} codeSize={codeSize} south={south} />
        )}
        <AddedBadgesLayer
          added={added}
          badgeFontSize={badgeFontSize}
          radiusFactor={badgeRadiusFactor}
          labelTone={labelTone}
          south={south}
        />
        <InteractiveSlicesLayer
          slices={slices}
          addedOffsets={addedOffsets}
          south={south}
          interactive={interactive}
          focusedOffset={focusedOffset}
          onFocusChange={handleFocusChange}
          onSlicePointerDown={handleSlicePointerDown}
          onSlicePointerEnter={handleSlicePointerEnter}
          onSliceClick={handleSliceClick}
          onSlicePick={(offsetMinutes) => toggleOffset(offsetMinutes)}
        />
      </svg>

      {!isSimplePhone && hover && (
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

      {isSimplePhone && (
        <p className="tf-map-status" aria-live="polite" data-testid="map-tap-status">
          {statusText}
        </p>
      )}
    </div>
  );
}
