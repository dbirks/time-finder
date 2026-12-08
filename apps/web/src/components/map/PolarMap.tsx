import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';

import { sky } from '@time-finder/ui';
import { ZoneGlyph } from '../chips/ZoneGlyph';
import { showToastMessage } from '../toast/Toast';
import {
  bannerViewBox,
  formatUtcOffset,
  localHourAtLon,
  offsetToLon,
  PAD,
  pt,
  R,
  SIMPLE_VIEWBOX,
  utcHourFromMs,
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
  TappedSliceLayer,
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
  const [tappedOffset, setTappedOffset] = useState<number | null>(null);

  const { skyRing, labelTone } = useMapSettings();
  const isPhone = useIsPhone(phoneProp);
  const isSimplePhone = isPhone || variant === 'banner';
  const showSkyRing = !isSimplePhone && skyRing;

  // Desktop touch: first tap arms (shows tooltip), second tap picks.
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

  useEffect(() => {
    if (!isSimplePhone || !interactive) {
      setTappedOffset(null);
    }
  }, [isSimplePhone, interactive]);

  useEffect(() => {
    if (tappedOffset === null) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setTappedOffset(null);
      }
    };
    const onDocPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Node && containerRef.current?.contains(target)) return;
      setTappedOffset(null);
    };
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('pointerdown', onDocPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('pointerdown', onDocPointerDown);
    };
  }, [tappedOffset]);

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
      const [sx, sy] = pt(offsetToLon(offsetMinutes), R - 30);
      setHover({ slice, x: (sx + vbOffset) * scale, y: (sy + vbOffset) * scale });
    },
    [isSimplePhone, showSkyRing, slices],
  );

  const handlePointerLeave = useCallback(() => {
    if (lastPointerTypeRef.current === 'touch') return;
    setHover(null);
  }, []);

  const handleSlicePointerDown = useCallback(
    (slice: MapSlice, pointerType: string, clientX: number, clientY: number) => {
      lastPointerTypeRef.current = pointerType;
      setIsTouch(pointerType === 'touch');
      if (pointerType !== 'touch') return;

      if (isSimplePhone) {
        setHover(null);
        setTappedOffset(slice.offsetMinutes);
        return;
      }

      if (tapArmedRef.current === slice.offsetMinutes) {
        tapArmedRef.current = null;
        setHoverAtClient(slice, clientX, clientY);
        if (addedOffsets.has(slice.offsetMinutes)) {
          const addedItem = added.find((a) => a.offsetMinutes === slice.offsetMinutes);
          const code = addedItem ? addedItem.badge.split(' ')[0] : slice.code;
          showToastMessage(`${code} is already in. Remove it from the list above.`);
          return;
        }
        onPick?.(slice.offsetMinutes);
      } else {
        tapArmedRef.current = slice.offsetMinutes;
        setHoverAtClient(slice, clientX, clientY);
      }
    },
    [added, addedOffsets, isSimplePhone, onPick, setHoverAtClient],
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
      // Touch picking/tapping happens on pointerdown, not click.
      if (lastPointerTypeRef.current === 'touch') return;

      if (isSimplePhone) {
        if (addedOffsets.has(slice.offsetMinutes)) {
          setTappedOffset(slice.offsetMinutes);
          return;
        }
        onPick?.(slice.offsetMinutes);
        return;
      }

      if (addedOffsets.has(slice.offsetMinutes)) {
        const addedItem = added.find((a) => a.offsetMinutes === slice.offsetMinutes);
        const code = addedItem ? addedItem.badge.split(' ')[0] : slice.code;
        showToastMessage(`${code} is already in. Remove it from the list above.`);
        return;
      }
      onPick?.(slice.offsetMinutes);
    },
    [added, addedOffsets, isSimplePhone, onPick],
  );

  const handleContainerPointerDown = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    lastPointerTypeRef.current = e.pointerType;
    setIsTouch(e.pointerType === 'touch');
    const target = e.target;
    if (
      target instanceof Element &&
      (target.closest('.tf-map-slice-btn') || target.closest('.tf-tapcard'))
    ) {
      return;
    }
    setTappedOffset(null);
    if (e.pointerType !== 'touch') return;
    tapArmedRef.current = null;
    setHover(null);
  }, []);

  const viewBox =
    variant === 'banner'
      ? bannerViewBox(added)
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

  const tappedSlice =
    isSimplePhone && tappedOffset !== null
      ? (slices.find((s) => s.offsetMinutes === tappedOffset) ?? null)
      : null;
  const tappedAdded =
    tappedSlice !== null
      ? (added.find((a) => a.offsetMinutes === tappedSlice.offsetMinutes) ?? null)
      : null;
  const tappedUnaddedOffset =
    tappedSlice !== null && tappedAdded === null ? tappedSlice.offsetMinutes : null;

  const utcH = utcHourFromMs(instantMs);
  const tappedCode = tappedAdded
    ? (tappedAdded.badge.split(' ')[0] ?? tappedSlice?.code ?? '')
    : (tappedSlice?.code ?? '');

  return (
    <div
      ref={containerRef}
      className={`tf-polar-map tf-polar-map--${variant}`}
      onPointerDown={handleContainerPointerDown}
      onPointerLeave={handlePointerLeave}
    >
      <svg viewBox={viewBox} role={interactive ? 'group' : 'img'} aria-label={label}>
        <defs>
          <filter id={filterId} x="-40%" y="-40%" width="180%" height="180%">
            <feDropShadow dx="0" dy="10" stdDeviation="10" floodColor="#000" floodOpacity="0.45" />
          </filter>
        </defs>

        <OceanAndTintLayer instantMs={instantMs} />
        <LandLayer />
        <NightLayer instantMs={instantMs} night={night} />
        <GuttersLayer />
        {showCodes && <SliceCodesLayer slices={slices} added={added} codeSize={codeSize} />}
        <TappedSliceLayer instantMs={instantMs} tappedOffsetMinutes={tappedUnaddedOffset} />
        <AddedSlicesLayer instantMs={instantMs} added={added} />
        <HoverSliceLayer
          instantMs={instantMs}
          hoveredOffsetMinutes={hoveredUnaddedOffset}
          filterId={filterId}
        />
        {showSkyRing && (
          <SkyRingLayer instantMs={instantMs} showLabelsAndMarkers={variant !== 'card'} />
        )}
        <AddedBadgesLayer
          added={added}
          badgeFontSize={badgeFontSize}
          radiusFactor={badgeRadiusFactor}
          labelTone={labelTone}
        />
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

      {tappedSlice && (
        <div
          className="tf-tapcard"
          role="dialog"
          aria-label="Selected slice"
          data-testid="phone-tap-card"
        >
          <ZoneGlyph
            offsetMinutes={tappedSlice.offsetMinutes}
            size={44}
            color={sky(localHourAtLon(utcH, offsetToLon(tappedSlice.offsetMinutes)))}
          />
          <span className="tf-tapcard-text">
            <span className="tf-tapcard-title">
              {tappedCode} · {tappedSlice.timeLabel}
            </span>
            <span className="tf-tapcard-sub">
              {tappedSlice.name} · {formatUtcOffset(tappedSlice.offsetMinutes)}
              {tappedAdded ? ' · added' : ''}
            </span>
          </span>
          {tappedAdded ? (
            <button
              type="button"
              className="tf-pill-btn tf-tapcard-rm"
              onClick={() => {
                onRemove?.(tappedAdded.id);
                setTappedOffset(null);
              }}
            >
              Remove
            </button>
          ) : (
            <button
              type="button"
              className="tf-pill-btn tf-tapcard-add"
              onClick={() => {
                onPick?.(tappedSlice.offsetMinutes);
                setTappedOffset(null);
              }}
            >
              Add
            </button>
          )}
          <button
            type="button"
            className="tf-tapcard-close"
            aria-label="Close"
            onClick={() => setTappedOffset(null)}
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}
