import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';

import {
  anchoredLabelPosition,
  bannerViewBox,
  C,
  clientToSvg,
  formatUtcOffset,
  lonAtSvgPoint,
  offsetToLon,
  pt,
  R,
  RIM_VIEWBOX,
  SIMPLE_VIEWBOX,
  svgToClient,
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
  RimHoursLayer,
  RimSunLayer,
  SkyRingLayer,
  SliceCodesLayer,
  type MapAdded,
  type MapSlice,
} from './layers';
/** The ring's outer ink, from the layer that draws it (the barrel exports components only). */
import { SKY_RING_EXTENT } from './layers/SkyRingLayer';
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
  /**
   * Round 16 phone one-screen, ADR-0019 item 1 at every width: timed
   * fixed-width pills ("EST 10:15a") at 0.64R instead of the bare code on the rim.
   */
  timedBadges?: boolean | undefined;
  /** Override idle status line under the map. */
  idleStatus?: string | undefined;
  label: string;
}

/** Round 10 "States": the slice under the finger ("scrub"), the mouse ("hover") or keyboard focus. */
interface Probe {
  offsetMinutes: number;
  kind: 'hover' | 'scrub' | 'focus';
}

/** Client pixels, relative to the map container, of the anchored label's centre. */
interface TipPosition {
  x: number;
  y: number;
}

/** Rough label box used until the rendered label can be measured (CSS px). */
const TIP_SIZE_FALLBACK = { width: 190, height: 54 };

/** Just outside the rim when there is no sky ring to clear (card and sheet maps). */
const TIP_OFFSET_NO_RING = 40;

/**
 * ADR-0019 item 1 (r19-polish): the desktop hero's viewBox is as tight as the
 * sky ring allows — `SKY_RING_EXTENT` is the ring's outer ink, measured in the
 * layer that draws it — so the disc fills the height left between the header
 * and the dock instead of floating in `geometry`'s 112-unit padding. The disc
 * stays ~69% of the box: 31% of the ring's diameter is marker pills.
 */
const SKY_RING_HALF = Math.ceil(SKY_RING_EXTENT / 2) * 2;
const SKY_RING_VIEWBOX = `${C - SKY_RING_HALF} ${C - SKY_RING_HALF} ${2 * SKY_RING_HALF} ${2 * SKY_RING_HALF}`;

/** The status line's "Added …" / "Removed …" message after a change. */
interface ChangeStatus {
  action: 'added' | 'removed';
  code: string;
  name: string;
  offsetMinutes: number;
}

/** Round 10: the map is one line, fixed height, never wrapping. */
const IDLE_STATUS = 'Tap a slice, or drag across the map to see each zone.';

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
  timedBadges = false,
  idleStatus,
  label,
}: PolarMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<MapSlice | null>(null);
  const [tipPosition, setTipPosition] = useState<TipPosition | null>(null);
  const [probe, setProbe] = useState<Probe | null>(null);
  const [focusedOffset, setFocusedOffset] = useState<number | null>(null);
  const [changeStatus, setChangeStatus] = useState<ChangeStatus | null>(null);

  /** ADR-0014: the stored setting picks the pole the map is centred on. */
  const { pole, rimHours } = useMapSettings();
  const south = pole === 'south';
  const isPhone = useIsPhone(phoneProp);
  const isSimplePhone = isPhone || variant === 'banner';
  /** Round 10: the sky ring is desktop start screen only. */
  const showSkyRing = variant === 'hero' && !isPhone;
  /**
   * ADR-0017 item 2 drew the compact 3-hour rim labels on the phone start
   * screen; ADR-0020 made them the "Hours around the map" setting, off by
   * default, so the default phone hero matches the round-16 prototype. With
   * them off the disc gets the larger `SIMPLE_VIEWBOX`.
   */
  const showRimHours = variant === 'hero' && isSimplePhone && rimHours;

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

  /**
   * Round 11: the desktop label is anchored, not attached to the pointer. It
   * is centred on pt(lon, R + 96) -- just outside the hovered slice and the
   * sky ring -- so it sits still while the pointer moves inside the slice.
   * The anchor is only recomputed when the hovered slice changes.
   */
  const tipRadius = showSkyRing ? R + 96 : R + TIP_OFFSET_NO_RING;

  const placeTip = useCallback(() => {
    const container = containerRef.current;
    const svg = svgRef.current;
    if (container === null || svg === null) return;
    const slice = hoverRef.current;
    if (slice === null) {
      setTipPosition(null);
      return;
    }
    const [ax, ay] = pt(offsetToLon(slice.offsetMinutes), tipRadius, south);
    const client = svgToClient(svg, ax, ay);
    if (client === null) {
      setTipPosition(null);
      return;
    }
    const rect = container.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const tip = tipRef.current;
    const size =
      tip !== null && tip.offsetWidth > 0
        ? { width: tip.offsetWidth, height: tip.offsetHeight }
        : TIP_SIZE_FALLBACK;
    // Clamp so the whole label stays inside the map container (near the edges
    // of the disc the anchor would otherwise hang outside the viewBox).
    const next = anchoredLabelPosition(
      [client[0] - rect.left, client[1] - rect.top],
      { width: rect.width, height: rect.height },
      size,
    );
    setTipPosition((prev) =>
      prev !== null && prev.x === next.x && prev.y === next.y ? prev : next,
    );
  }, [south, tipRadius]);

  /** The hovered slice lives in a ref too: pointer handlers read it synchronously. */
  const hoverRef = useRef<MapSlice | null>(null);
  const setHoverSlice = useCallback((slice: MapSlice | null) => {
    hoverRef.current = slice;
    setHover(slice);
  }, []);

  const setHoverFor = useCallback(
    (offsetMinutes: number) => {
      setHoverSlice(sliceByOffset.get(offsetMinutes) ?? null);
    },
    [setHoverSlice, sliceByOffset],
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
      setHoverSlice(null);
      setProbeNow({ offsetMinutes: offset, kind: 'scrub' });
    },
    [interactive, offsetAtClient, offsetFromTarget, setHoverSlice, setProbeNow],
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
        setHoverSlice(null);
        return;
      }
      setProbeNow({ offsetMinutes: offset, kind: 'hover' });
      setHoverFor(offset);
    },
    [isSimplePhone, offsetAtClient, setHoverFor, setHoverSlice, setProbeNow],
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
    setHoverSlice(null);
  }, [setHoverSlice, setProbeNow]);

  /** Keyboard focus probes the slice too (and anchors the desktop tooltip). */
  const handleFocusChange = useCallback(
    (offsetMinutes: number | null) => {
      setFocusedOffset(offsetMinutes);
      if (offsetMinutes === null) {
        setHoverSlice(null);
        if (probeRef.current?.kind === 'hover') setProbeNow(null);
        return;
      }
      if (isSimplePhone) setHoverSlice(null);
      else setHoverFor(offsetMinutes);
      // Keyboard focus probes like a hover, on every variant: on the phone disc
      // it is the only way to hear a slice named in the status line.
      setProbeNow({ offsetMinutes, kind: 'focus' });
    },
    [isSimplePhone, setHoverFor, setHoverSlice, setProbeNow],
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
      : showSkyRing
        ? SKY_RING_VIEWBOX
        : showRimHours
          ? RIM_VIEWBOX
          : SIMPLE_VIEWBOX;

  const showCodes = variant !== 'card';
  const showRimSun = variant !== 'banner';
  const codeSize = isSimplePhone ? 24 : 22;
  /**
   * Timed pills ("EST 10:00a") are the one screen's added-zone label at every
   * width (ADR-0019 item 1, r19-polish item 2). The phone draws them at
   * 22.8 units in a 784 unit box; the desktop hero box is 960 units across, so
   * 28 units keeps the same share of the disc and reads ≥ 11 px at both
   * 1280x800 and 1440x900.
   */
  const timedBadgeSize = isSimplePhone ? codeSize * 0.95 : 28;
  const badgeFontSize =
    variant === 'hero' ? (timedBadges ? timedBadgeSize : codeSize * 1.05) : isSimplePhone ? 26 : 22;
  /** Start screen: the code on the rim; timed / result maps: "EST 10:15a" at 0.64R. */
  const badgeRadius = variant === 'hero' && !timedBadges ? R - codeSize * 1.7 : R * 0.64;

  const probedOffset = probe === null ? null : probe.offsetMinutes;

  /**
   * The anchored label is re-placed whenever the hovered slice, the pole or
   * the container size changes (before paint, so there is no flash).
   */
  useLayoutEffect(() => {
    placeTip();
  }, [placeTip, hover, south, showSkyRing]);

  /**
   * The first placement can only guess the label's box. Once it is on screen
   * its real size is known, so place it again from that (before the next
   * paint) — otherwise a label clamped at an edge would keep the guessed box.
   */
  useEffect(() => {
    const tip = tipRef.current;
    if (hover === null || tip === null) return;
    if (
      Math.abs(tip.offsetWidth - TIP_SIZE_FALLBACK.width) < 1 &&
      Math.abs(tip.offsetHeight - TIP_SIZE_FALLBACK.height) < 1
    ) {
      return;
    }
    placeTip();
  }, [hover, placeTip]);

  useEffect(() => {
    const container = containerRef.current;
    if (container === null || typeof ResizeObserver !== 'function') return undefined;
    const observer = new ResizeObserver(() => placeTip());
    observer.observe(container);
    return () => observer.disconnect();
  }, [placeTip]);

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
    return idleStatus ?? IDLE_STATUS;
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
        {showRimHours && <RimHoursLayer instantMs={instantMs} south={south} />}
        {showCodes && (
          <SliceCodesLayer slices={slices} added={added} codeSize={codeSize} south={south} />
        )}
        <AddedBadgesLayer
          added={added}
          badgeFontSize={badgeFontSize}
          radius={badgeRadius}
          fixedTimedWidth={timedBadges}
          labelOf={
            variant === 'hero' && !timedBadges
              ? (item) => {
                  const slice = sliceByOffset.get(item.offsetMinutes);
                  return slice ? slice.code : item.badge;
                }
              : undefined
          }
          south={south}
        />
        {showRimSun && <RimSunLayer instantMs={instantMs} south={south} />}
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
          ref={tipRef}
          style={{
            left: `${tipPosition?.x ?? 0}px`,
            top: `${tipPosition?.y ?? 0}px`,
          }}
          role="status"
        >
          {addedOffsets.has(hover.offsetMinutes)
            ? `Click to remove ${hover.code}`
            : `Click to add ${hover.code}`}
          <span className="tf-map-tip-sub">
            {hover.name} · {formatUtcOffset(hover.offsetMinutes)}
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
