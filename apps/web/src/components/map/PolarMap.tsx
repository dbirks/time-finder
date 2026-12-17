import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';
import type { ReactNode } from 'react';

import { icons } from '@time-finder/ui';

import {
  bannerViewBox,
  clientToSvg,
  FINAL_VIEWBOX,
  formatUtcOffset,
  lonAtSvgPoint,
} from './geometry';
import {
  AddedBadgesLayer,
  AddedSlicesLayer,
  GuttersLayer,
  HoverSliceLayer,
  InteractiveSlicesLayer,
  LandLayer,
  OceanAndTintLayer,
  RimSunLayer,
  SliceCodesLayer,
  type MapAdded,
  type MapSlice,
} from './layers';
import { sunSliderValue, type SunSliderValue } from './layers/RimSunLayer';
import { SLICE_CODE_SIZE } from './layers/SliceLayers';
import { LABEL_FONT_SIZE } from './layers/settleLabels';
import { useMapSettings } from './mapSettings';
import { slotAtLon } from '../../model/map';
import './map.css';

export type { MapAdded, MapSlice } from './layers';

/** Final design hint (README "Status line and hint"); the copy lives here. */
export const MAP_HINT_MANY = 'Tap the map to add or remove time zones.';
export const MAP_HINT_FEW = 'Tap the map or search to add time zones.';
/** README item 14 / "Zones: adding, removing, clearing": messages clear after 2 s. */
export const MAP_MESSAGE_MS = 2000;
/** README "Touch and mouse on the map": the name shows after a 250 ms hold. */
export const MAP_PROBE_HOLD_MS = 250;
/** README item 14: localStorage key that retires the hint for good. */
export const HINT_GONE_KEY = 'tf-hint-gone';

export interface PolarMapProps {
  instantMs: number;
  slices: MapSlice[];
  added: MapAdded[];
  /** @deprecated Final design has no night shading; accepted so old callers compile. */
  night?: 'faint' | 'off';
  variant: 'hero' | 'card' | 'big' | 'banner';
  onPick?: ((offsetMinutes: number) => void) | undefined;
  onRemove?: ((id: string) => void) | undefined;
  /**
   * Final design: the sun is draggable round the rim; called with the new
   * meeting start (epoch ms, snapped to 15 minutes). Wire it to the same
   * handler as the time bar.
   */
  onSunDrag?: ((instantMs: number) => void) | undefined;
  phone?: boolean | undefined;
  /**
   * Round 16 phone one-screen, ADR-0019 item 1 at every width: timed
   * fixed-width pills ("EST 10:15a") at 0.64R instead of the bare code on the rim.
   */
  timedBadges?: boolean | undefined;
  /**
   * The value the sun announces as a slider (README "Accessibility"). When the
   * caller does not hand one over it is read back out of `label`, which already
   * names the same instant in the viewer's clock; `null` when neither carries a
   * time (a decorative map).
   */
  sunValue?: SunSliderValue | null | undefined;
  /** @deprecated Superseded by the final hint copy; accepted so old callers compile. */
  idleStatus?: string | undefined;
  label: string;
  /**
   * Round 22 README "Update notice": a newer build waits in the service
   * worker. The status line then reads "A new version is ready · Reload"
   * (priority 3: under a probe name and a fresh message, above the hint).
   */
  updateReady?: boolean | undefined;
  /** The Reload button's action (App wires `reloadToUpdate`); called once per tap. */
  onReload?: (() => void) | undefined;
}

/** The probed slice; `visible` gates the name in the status line (calmer taps). */
interface Probe {
  offsetMinutes: number;
  kind: 'scrub' | 'focus';
  visible: boolean;
}

/** The status line's "Added …" / "Removed …" message after a change. */
interface ChangeStatus {
  id: number;
  action: 'added' | 'removed';
  code: string;
  name: string;
  offsetMinutes: number;
}

function readHintGone(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(HINT_GONE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeHintGone(): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(HINT_GONE_KEY, '1');
  } catch {
    // Storage blocked: the hint still goes away for this session.
  }
}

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
  variant,
  onPick,
  onRemove,
  onSunDrag,
  phone: phoneProp,
  timedBadges = false,
  sunValue,
  label,
  updateReady = false,
  onReload,
}: PolarMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [probe, setProbe] = useState<Probe | null>(null);
  const [focusedOffset, setFocusedOffset] = useState<number | null>(null);
  const [changeStatus, setChangeStatus] = useState<ChangeStatus | null>(null);
  const [hintGone, setHintGone] = useState(readHintGone);

  /** ADR-0014: the stored setting picks the pole the map is centred on. */
  const { pole } = useMapSettings();
  const south = pole === 'south';
  const isPhone = useIsPhone(phoneProp);
  const isSimplePhone = isPhone || variant === 'banner';

  /** Live drag state; mirrored in refs because pointer handlers read it synchronously. */
  const dragRef = useRef<{ pointerId: number; cancelled: boolean } | null>(null);
  const probeRef = useRef<Probe | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const messageCountRef = useRef(0);
  const setProbeNow = useCallback((next: Probe | null) => {
    probeRef.current = next;
    setProbe(next);
  }, []);

  const clearHoldTimer = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }, []);

  /** Calmer taps: the probed slice's name appears only after a 250 ms hold. */
  const armHold = useCallback(() => {
    clearHoldTimer();
    holdTimerRef.current = window.setTimeout(() => {
      holdTimerRef.current = null;
      const current = probeRef.current;
      if (current !== null && current.kind === 'scrub' && !current.visible) {
        setProbeNow({ ...current, visible: true });
      }
    }, MAP_PROBE_HOLD_MS);
  }, [clearHoldTimer, setProbeNow]);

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
      messageCountRef.current += 1;
      setChangeStatus({
        id: messageCountRef.current,
        action: removing ? 'removed' : 'added',
        code: slice.code,
        name: slice.name,
        offsetMinutes,
      });
      // The hint goes away for good on the first toggle (README item 14).
      setHintGone((wasGone) => {
        if (!wasGone) writeHintGone();
        return true;
      });
    },
    [added, interactive, onPick, onRemove, sliceByOffset],
  );

  /** The change message clears after 2 s (README item 14). */
  useEffect(() => {
    if (changeStatus === null) return undefined;
    const timer = window.setTimeout(() => setChangeStatus(null), MAP_MESSAGE_MS);
    return () => window.clearTimeout(timer);
  }, [changeStatus]);

  const endDrag = useCallback(() => {
    dragRef.current = null;
    clearHoldTimer();
  }, [clearHoldTimer]);

  /**
   * Round 10 drag to explore, calmed in the final design: pointer down probes
   * the slot (name after 250 ms), moving re-probes (name at once from then on),
   * lifting toggles. Mouse and touch behave the same — no desktop hover.
   */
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
      setProbeNow({ offsetMinutes: offset, kind: 'scrub', visible: false });
      armHold();
    },
    [armHold, interactive, offsetAtClient, offsetFromTarget, setProbeNow],
  );

  const handlePointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (drag === null) return;
      if (event.pointerId !== drag.pointerId) return;
      const offset = offsetAtClient(event.clientX, event.clientY);
      if (offset === null) {
        // Slid off the disc: cancel, lifting toggles nothing.
        drag.cancelled = true;
        setProbeNow(null);
        clearHoldTimer();
        return;
      }
      const current = probeRef.current;
      if (current === null || current.offsetMinutes !== offset) {
        // Moving onto another slice names it at once (README item 14).
        setProbeNow({ offsetMinutes: offset, kind: 'scrub', visible: true });
      }
    },
    [clearHoldTimer, offsetAtClient, setProbeNow],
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
  }, [setProbeNow]);

  /** Keyboard focus probes the slice too, and names it at once. */
  const handleFocusChange = useCallback(
    (offsetMinutes: number | null) => {
      setFocusedOffset(offsetMinutes);
      if (offsetMinutes === null) {
        if (probeRef.current?.kind === 'focus') setProbeNow(null);
        return;
      }
      setProbeNow({ offsetMinutes, kind: 'focus', visible: true });
    },
    [setProbeNow],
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

  const viewBox = variant === 'banner' ? bannerViewBox(added, south) : FINAL_VIEWBOX;

  const showCodes = variant !== 'card';
  const showRimSun = variant !== 'banner';
  /**
   * README "Added-zone labels": timed pills ("EST 10:00 AM") use 22.8 map
   * units on phone and desktop alike, in the final design's `FINAL_VIEWBOX`.
   */
  const badgeFontSize =
    variant === 'hero'
      ? timedBadges
        ? LABEL_FONT_SIZE
        : SLICE_CODE_SIZE * 1.05
      : isSimplePhone
        ? 26
        : 22;

  /**
   * Round 22 badge text: timed pills always read "EST 10:00 AM" (code from the
   * added item, full local 12-hour time from its slice); the start screen keeps
   * the bare slice code. Older callers that still pass short badges are fixed
   * here without touching their state.
   */
  const badgeTextOf = (item: MapAdded): string => {
    const slice = sliceByOffset.get(item.offsetMinutes);
    if (variant === 'hero' && !timedBadges) return slice ? slice.code : item.badge;
    if (!timedBadges) return item.badge;
    const code = item.code ?? item.badge.split(' ')[0] ?? item.badge;
    return slice && slice.timeLabel ? `${code} ${slice.timeLabel}` : item.badge;
  };

  const probedOffset = probe === null ? null : probe.offsetMinutes;

  /** The sun's slider value: what the caller says, else the time the label names. */
  const sunValueText = sunValue ?? sunSliderValue(label);

  /**
   * Round 22 status line, per the final design (README "Status line and
   * hint", "Update notice"): the probe name while the finger is held, then a
   * fresh Added/Removed message, then the update notice, then the hint,
   * then empty. The "Added …" / "Removed …" message of a toggle wins over
   * the name of a slice that is merely *focused* (README "Touch and mouse
   * on the map": the line says "Added EST · Eastern · UTC−5" after a toggle,
   * and on the keyboard the focus never leaves, so the message would never be
   * read otherwise). A live pointer probe still names the slice it is on.
   */
  const probeIsLivePointer = probe !== null && probe.visible && probe.kind === 'scrub';
  const statusIsMessage = changeStatus !== null && !probeIsLivePointer;
  const statusContent: ReactNode = (() => {
    if (statusIsMessage && changeStatus !== null) {
      return changeStatus.action === 'added'
        ? `Added ${changeStatus.code} · ${changeStatus.name} · ${formatUtcOffset(changeStatus.offsetMinutes)}`
        : `Removed ${changeStatus.code} · ${changeStatus.name}`;
    }
    if (probe !== null && probe.visible) {
      const slice = sliceByOffset.get(probe.offsetMinutes);
      if (slice !== undefined) {
        return `${slice.code} · ${slice.name} · ${formatUtcOffset(slice.offsetMinutes)}`;
      }
    }
    if (updateReady) {
      // README "Update notice": a link-style button in the line itself, never
      // a toast. The press is stopped here so it never reaches the map's
      // pointer handlers — a tap on Reload is not a map tap.
      return (
        <>
          A new version is ready ·{' '}
          <button
            type="button"
            className="tf-map-reload"
            data-testid="map-update-reload"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={() => onReload?.()}
          >
            <span
              className="tf-icon-inline"
              aria-hidden="true"
              // Static handoff SVG icon from @time-finder/ui (`ic.refresh`)
              dangerouslySetInnerHTML={{ __html: icons.refresh }}
            />
            Reload
          </button>
        </>
      );
    }
    if (!hintGone) return added.length >= 2 ? MAP_HINT_MANY : MAP_HINT_FEW;
    return '';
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
        {showCodes && <SliceCodesLayer slices={slices} added={added} south={south} />}
        <AddedBadgesLayer
          added={added}
          badgeFontSize={badgeFontSize}
          fixedTimedWidth={timedBadges}
          labelOf={badgeTextOf}
          south={south}
        />
        {showRimSun && (
          <RimSunLayer
            instantMs={instantMs}
            south={south}
            onSunDrag={onSunDrag}
            value={sunValueText}
          />
        )}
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

      {showStatus && (
        <p
          key={statusIsMessage ? `msg-${changeStatus?.id}` : 'status'}
          className={`tf-map-status${statusIsMessage ? ' tf-map-status--message' : ''}`}
          role="status"
          aria-live="polite"
          data-testid="map-tap-status"
        >
          {statusContent}
        </p>
      )}
    </div>
  );
}
