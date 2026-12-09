import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';

import {
  bannerViewBox,
  clientToSvg,
  formatUtcOffset,
  lonAtSvgPoint,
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
import { slotAtLon } from '../../model/map';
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

/** Round 10 "States": the slice under the finger ("scrub"), the mouse ("hover") or keyboard focus. */
interface Probe {
  offsetMinutes: number;
  kind: 'hover' | 'scrub' | 'focus';
}

interface HoverState {
  slice: MapSlice;
  x: number;
  y: number;
}

/** The status line's "Added …" / "Removed …" message after a change. */
interface ChangeStatus {
  action: 'added' | 'removed';
  code: string;
  name: string;
  offsetMinutes: number;
}

/** Round 10: the map is one line, fixed height, never wrapping. */
const IDLE_STATUS = 'Tap a slice, or drag across the map to see each zone.';

const FULL_VIEWBOX_SIZE = 800 + 2 * PAD;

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
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<HoverState | null>(null);
  const [probe, setProbe] = useState<Probe | null>(null);
  const [focusedOffset, setFocusedOffset] = useState<number | null>(null);
  const [changeStatus, setChangeStatus] = useState<ChangeStatus | null>(null);

  /** ADR-0014: the stored setting picks the pole the map is centred on. */
  const { pole } = useMapSettings();
  const south = pole === 'south';
  const isPhone = useIsPhone(phoneProp);
  const isSimplePhone = isPhone || variant === 'banner';
  /** Round 10: the sky ring is desktop start screen only. */
  const showSkyRing = variant === 'hero' && !isPhone;

  /** Live drag state; mirrored in refs because pointer handlers read it synchronously. */
  const dragRef = useRef<{ pointerId: number; cancelled: boolean } | null>(null);
  const probeRef = useRef<Probe | null>(null);
  const setProbeNow = useCallback((next: Probe | null) => {
    probeRef.current = next;
    setProbe(next);
  }, []);

  const addedOffsets = useMemo(() => new Set(added.map((a) => a.offsetMinutes)), [added]);
  const interactive = onPick != null;
  const sliceByOffset = useMemo(() => {
    const map = new Map<number, MapSlice>();
    for (const slice of slices) map.set(slice.offsetMinutes, slice);
    return map;
  }, [slices]);

  /** The slot under a client point, or null when the point is off the disc. */
  const offsetAtClient = useCallback(
    (clientX: number, clientY: number): number | null => {
      const svg = svgRef.current;
      if (svg === null) return null;
      const point = clientToSvg(svg, clientX, clientY);
      if (point === null) return null;
      const lon = lonAtSvgPoint(point[0], point[1], south);
      if (lon === null) return null;
      return slotAtLon(lon, slices)?.offsetMinutes ?? null;
    },
    [slices, south],
  );

  /** Pointerdown fallback: the wedge element the pointer landed on. */
  const offsetFromTarget = useCallback((target: EventTarget | null): number | null => {
    if (!(target instanceof Element)) return null;
    const button = target.closest('.tf-map-slice-btn');
    if (!(button instanceof Element)) return null;
    const raw = button.getAttribute('data-tf-offset');
    if (raw === null) return null;
    const offset = Number(raw);
    return Number.isFinite(offset) ? offset : null;
  }, []);

  /** Anchor the desktop tooltip at the slice's outer midpoint. */
  const tipAtSlice = useCallback(
    (offsetMinutes: number): { x: number; y: number } | null => {
      const container = containerRef.current;
      if (container === null) return null;
      const rect = container.getBoundingClientRect();
      const vbOffset = showSkyRing ? PAD : -40;
      const vbSize = showSkyRing ? FULL_VIEWBOX_SIZE : 720;
      const scale = rect.width / vbSize;
      const [sx, sy] = pt(offsetMinutes / 4, R - 30, south);
      return { x: (sx + vbOffset) * scale, y: (sy + vbOffset) * scale };
    },
    [showSkyRing, south],
  );

  const setHoverFor = useCallback(
    (offsetMinutes: number, x: number, y: number) => {
      const slice = sliceByOffset.get(offsetMinutes);
      if (slice === undefined) {
        setHover(null);
        return;
      }
      setHover({ slice, x, y });
    },
    [sliceByOffset],
  );

  /** ADR-0013 item 3 / ADR-0015: one tap or click toggles the slot under it. */
  const toggleOffset = useCallback(
    (offsetMinutes: number) => {
      const slice = sliceByOffset.get(offsetMinutes);
      if (slice === undefined || !interactive) return;
      const items = added.filter((a) => a.offsetMinutes === offsetMinutes);
      const removing = items.length > 0;
      if (removing) {
        for (const item of items) onRemove?.(item.id);
      } else {
        onPick?.(offsetMinutes);
      }
      setChangeStatus({
        action: removing ? 'removed' : 'added',
        code: slice.code,
        name: slice.name,
        offsetMinutes,
      });
    },
    [added, interactive, onPick, onRemove, sliceByOffset],
  );

  const endDrag = useCallback(() => {
    dragRef.current = null;
  }, []);

  /** Round 10 drag to explore: pointer down probes, moving re-probes, lifting toggles. */
  const handlePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!interactive || dragRef.current !== null) return;
      const offset = offsetAtClient(event.clientX, event.clientY) ?? offsetFromTarget(event.target);
      if (offset === null) return;
      event.preventDefault();
      dragRef.current = { pointerId: event.pointerId, cancelled: false };
      if (typeof event.currentTarget.setPointerCapture === 'function') {
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // Capture is a nicety; the handlers still work without it.
        }
      }
      setHover(null);
      setProbeNow({ offsetMinutes: offset, kind: 'scrub' });
    },
    [interactive, offsetAtClient, offsetFromTarget, setProbeNow],
  );

  const handlePointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (drag !== null) {
        if (event.pointerId !== drag.pointerId) return;
        const offset = offsetAtClient(event.clientX, event.clientY);
        if (offset === null) {
          // Slid off the disc: cancel, lifting toggles nothing.
          drag.cancelled = true;
          setProbeNow(null);
          return;
        }
        if (probeRef.current?.offsetMinutes !== offset) {
          setProbeNow({ offsetMinutes: offset, kind: 'scrub' });
        }
        return;
      }
      if (isSimplePhone || event.pointerType === 'touch') return;
      const offset = offsetAtClient(event.clientX, event.clientY);
      if (offset === null) {
        setProbeNow(null);
        setHover(null);
        return;
      }
      setProbeNow({ offsetMinutes: offset, kind: 'hover' });
      const rect = containerRef.current?.getBoundingClientRect();
      if (rect !== undefined) {
        setHoverFor(
          offset,
          Math.max(80, Math.min(rect.width - 80, event.clientX - rect.left)),
          Math.max(64, event.clientY - rect.top),
        );
      }
    },
    [isSimplePhone, offsetAtClient, setHoverFor, setProbeNow],
  );

  const handlePointerUp = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (drag === null || event.pointerId !== drag.pointerId) return;
      const offset = probeRef.current?.offsetMinutes ?? null;
      endDrag();
      setProbeNow(null);
      if (!drag.cancelled && offset !== null) toggleOffset(offset);
    },
    [endDrag, setProbeNow, toggleOffset],
  );

  const handlePointerCancel = useCallback(() => {
    if (dragRef.current === null) return;
    endDrag();
    setProbeNow(null);
  }, [endDrag, setProbeNow]);

  const handlePointerLeave = useCallback(() => {
    if (dragRef.current !== null) return;
    setProbeNow(null);
    setHover(null);
  }, [setProbeNow]);

  /** Keyboard focus probes the slice too (and anchors the desktop tooltip). */
  const handleFocusChange = useCallback(
    (offsetMinutes: number | null) => {
      setFocusedOffset(offsetMinutes);
      if (offsetMinutes === null) {
        setHover(null);
        if (probeRef.current?.kind === 'hover') setProbeNow(null);
        return;
      }
      const tip = isSimplePhone ? null : tipAtSlice(offsetMinutes);
      if (tip === null) {
        setHover(null);
      } else {
        setHoverFor(offsetMinutes, tip.x, tip.y);
      }
      // Keyboard focus probes like a hover, on every variant: on the phone disc
      // it is the only way to hear a slice named in the status line.
      setProbeNow({ offsetMinutes, kind: 'focus' });
    },
    [isSimplePhone, setHoverFor, setProbeNow, tipAtSlice],
  );

  /** Keyboard: Enter/Space on a focused, added slice removes it. */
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

  const viewBox =
    variant === 'banner'
      ? bannerViewBox(added, south)
      : isSimplePhone || !showSkyRing
        ? SIMPLE_VIEWBOX
        : VIEWBOX;

  const showCodes = variant !== 'card';
  const codeSize = isSimplePhone ? 24 : 22;
  const badgeFontSize = variant === 'hero' ? codeSize * 1.05 : isSimplePhone ? 26 : 22;
  /** Start screen: the code on the rim; result maps: "EST 10a" at 0.64R. */
  const badgeRadius = variant === 'hero' ? R - codeSize * 1.7 : R * 0.64;

  const probedOffset = probe === null ? null : probe.offsetMinutes;

  /** Round 10 status line: probe, then the last change, then the idle hint. */
  const statusText = (() => {
    if (probe !== null) {
      const slice = sliceByOffset.get(probe.offsetMinutes);
      if (slice !== undefined) {
        const verb =
          probe.kind === 'scrub' ? 'lift' : probe.kind === 'focus' ? 'press Enter' : 'click';
        const action = addedOffsets.has(probe.offsetMinutes) ? 'remove' : 'add';
        return `${slice.code} · ${slice.name} · ${formatUtcOffset(slice.offsetMinutes)} · ${slice.timeLabel} now · ${verb} to ${action}`;
      }
    }
    if (changeStatus !== null) {
      return `${changeStatus.action === 'added' ? 'Added' : 'Removed'} ${changeStatus.code} · ${changeStatus.name} · ${formatUtcOffset(changeStatus.offsetMinutes)}`;
    }
    return IDLE_STATUS;
  })();

  /** ADR-0014: the label names the pole the view is centred on. */
  const ariaLabel = south ? label.replace(/North Pole/g, 'South Pole') : label;
  const showStatus = variant === 'hero';

  return (
    <div
      ref={containerRef}
      className={`tf-polar-map tf-polar-map--${variant}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onPointerLeave={handlePointerLeave}
      onKeyDown={handleContainerKeyDown}
    >
      <svg
        ref={svgRef}
        viewBox={viewBox}
        role={interactive ? 'group' : 'img'}
        aria-label={ariaLabel}
      >
        <OceanAndTintLayer instantMs={instantMs} south={south} />
        <LandLayer south={south} />
        <NightLayer instantMs={instantMs} night={night} south={south} />
        <GuttersLayer south={south} />
        {/* Round 10: highlights first; slice codes and added labels above. */}
        <AddedSlicesLayer instantMs={instantMs} added={added} phone={isSimplePhone} south={south} />
        <HoverSliceLayer
          instantMs={instantMs}
          hoveredOffsetMinutes={probedOffset}
          kind={probe === null || probe.kind === 'focus' ? 'hover' : probe.kind}
          phone={isSimplePhone}
          south={south}
        />
        {showSkyRing && <SkyRingLayer instantMs={instantMs} showLabelsAndMarkers south={south} />}
        {showCodes && (
          <SliceCodesLayer slices={slices} added={added} codeSize={codeSize} south={south} />
        )}
        <AddedBadgesLayer
          added={added}
          badgeFontSize={badgeFontSize}
          radius={badgeRadius}
          labelOf={
            variant === 'hero'
              ? (item) => sliceByOffset.get(item.offsetMinutes)?.code ?? item.badge
              : undefined
          }
          south={south}
        />
        {interactive && (
          <InteractiveSlicesLayer
            slices={slices}
            addedOffsets={addedOffsets}
            south={south}
            interactive
            focusedOffset={focusedOffset}
            onFocusChange={handleFocusChange}
            onSlicePick={(offsetMinutes) => toggleOffset(offsetMinutes)}
          />
        )}
      </svg>

      {!isSimplePhone && hover && (
        <div
          className="tf-map-tip"
          style={{ left: `${hover.x}px`, top: `${hover.y}px` }}
          role="status"
        >
          {addedOffsets.has(hover.slice.offsetMinutes)
            ? `Click to remove ${hover.slice.code}`
            : `Click to add ${hover.slice.code}`}
          <span className="tf-map-tip-sub">
            {hover.slice.name} · {formatUtcOffset(hover.slice.offsetMinutes)}
          </span>
        </div>
      )}

      {showStatus && (
        <p className="tf-map-status" aria-live="polite" data-testid="map-tap-status">
          {statusText}
        </p>
      )}
    </div>
  );
}
