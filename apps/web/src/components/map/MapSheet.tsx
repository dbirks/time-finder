import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, RefObject } from 'react';

import { ZoneChips, type ZoneChipItem } from '../chips/ZoneChips';
import { C, PAD } from './geometry';
import { PolarMap, type MapAdded, type MapSlice } from './PolarMap';

export interface MapSheetProps {
  open: boolean;
  onClose: () => void;
  returnFocusRef: RefObject<HTMLElement | null>;
  chips: readonly ZoneChipItem[];
  onRemoveZone: (id: string) => void;
  instantMs: number;
  mapSlices: MapSlice[];
  mapAdded: MapAdded[];
  night: 'faint' | 'off';
  onMapPick: (offsetMinutes: number) => void;
  mapLabel: string;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';
const VIEWBOX_SIZE = 800 + 2 * PAD;
const SHEET_SIDE_GUTTER = 7;

export function MapSheet({
  open,
  onClose,
  returnFocusRef,
  chips,
  onRemoveZone,
  instantMs,
  mapSlices,
  mapAdded,
  night,
  onMapPick,
  mapLabel,
}: MapSheetProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const pushedHistoryRef = useRef(false);
  const wasOpenRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [zoomed, setZoomed] = useState(false);
  const [mapSize, setMapSize] = useState<number | null>(null);

  const updateMapSize = useCallback(() => {
    const body = bodyRef.current;
    if (!body) return;
    const cs = getComputedStyle(body);
    const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
    const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
    const availW = body.clientWidth - padX;
    const availH = body.clientHeight - padY;
    if (availW <= 0 || availH <= 0) return;

    const svg = body.querySelector<SVGSVGElement>('.tf-polar-map svg');
    // SkyRingLayer's <g> encloses the outer ring, hour labels and marker badges.
    const skyGroup = svg?.querySelector('.tf-map-hour-label')?.parentElement as SVGGElement | null;

    let halfExtentX = 422;
    let halfExtentY = 422;
    if (skyGroup && typeof skyGroup.getBBox === 'function') {
      const bbox = skyGroup.getBBox();
      if (bbox.width > 0 && bbox.height > 0) {
        // Add 2 SVG units for outer 1px stroke on marker pills.
        halfExtentX = Math.max(C - bbox.x, bbox.x + bbox.width - C) + 2;
        halfExtentY = Math.max(C - bbox.y, bbox.y + bbox.height - C) + 2;
      }
    }

    const availHalfW = Math.max(0, availW / 2 - SHEET_SIDE_GUTTER);
    const availHalfH = Math.max(0, availH / 2 - SHEET_SIDE_GUTTER);
    const scale = Math.min(availHalfW / halfExtentX, availHalfH / halfExtentY);
    const nextSize = Math.max(160, Math.round(VIEWBOX_SIZE * scale));
    setMapSize((prev) => (prev === nextSize ? prev : nextSize));
  }, []);

  useEffect(() => {
    if (!open) {
      setZoomed(false);
      setMapSize(null);
    }
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return undefined;
    updateMapSize();
    const body = bodyRef.current;
    if (!body) return undefined;

    let cancelled = false;
    document.fonts?.ready?.then(() => {
      if (!cancelled) updateMapSize();
    });

    let ro: ResizeObserver | undefined;
    if (typeof ResizeObserver === 'function') {
      ro = new ResizeObserver(() => updateMapSize());
      ro.observe(body);
    }
    window.addEventListener('resize', updateMapSize);
    return () => {
      cancelled = true;
      ro?.disconnect();
      window.removeEventListener('resize', updateMapSize);
    };
  }, [open, instantMs, updateMapSize]);

  useLayoutEffect(() => {
    if (!open) return;
    const body = bodyRef.current;
    if (!body) return;
    if (zoomed) {
      body.scrollLeft = Math.max(0, (body.scrollWidth - body.clientWidth) / 2);
      body.scrollTop = Math.max(0, (body.scrollHeight - body.clientHeight) / 2);
    } else {
      body.scrollLeft = 0;
      body.scrollTop = 0;
    }
  }, [open, zoomed, mapSize]);

  const closeFromUi = useCallback(() => {
    if (pushedHistoryRef.current) {
      pushedHistoryRef.current = false;
      window.history.back();
    }
    onCloseRef.current();
  }, []);

  // Focus entry on open, focus return on close, and body scroll lock.
  useEffect(() => {
    if (open) {
      wasOpenRef.current = true;
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      const raf = requestAnimationFrame(() => {
        closeBtnRef.current?.focus();
      });
      return () => {
        cancelAnimationFrame(raf);
        document.body.style.overflow = prevOverflow;
      };
    }
    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      returnFocusRef.current?.focus();
    }
    return undefined;
  }, [open, returnFocusRef]);

  // Back gesture / browser history support while the sheet is open.
  useEffect(() => {
    if (!open) return undefined;

    window.history.pushState({ tfMapSheet: true }, '');
    pushedHistoryRef.current = true;

    const handlePopState = () => {
      if (!pushedHistoryRef.current) return;
      pushedHistoryRef.current = false;
      onCloseRef.current();
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      if (pushedHistoryRef.current) {
        pushedHistoryRef.current = false;
        window.history.back();
      }
    };
  }, [open]);

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeFromUi();
      return;
    }

    if (event.key !== 'Tab' || !dialogRef.current) return;
    const focusables = [
      ...dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
    ].filter((el) => el.offsetParent !== null || el.tagName.toLowerCase() === 'g');
    if (focusables.length === 0) return;

    const first = focusables[0]!;
    const last = focusables[focusables.length - 1]!;
    const active = document.activeElement as HTMLElement | null;

    if (event.shiftKey) {
      if (!active || active === first || !dialogRef.current.contains(active)) {
        event.preventDefault();
        last.focus();
      }
    } else if (!active || active === last || !dialogRef.current.contains(active)) {
      event.preventDefault();
      first.focus();
    }
  };

  if (!open) return null;

  const displaySize = mapSize != null ? (zoomed ? mapSize * 2 : mapSize) : null;

  return (
    <div
      ref={dialogRef}
      className="tf-map-sheet"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      data-testid="map-sheet"
      onKeyDown={handleKeyDown}
    >
      <div className="tf-map-sheet-head">
        <div className="tf-map-sheet-titles">
          <h2 id={titleId} className="tf-map-sheet-title">
            Time zone map
          </h2>
          <p className="tf-map-sheet-sub">Tap a slice twice to add a zone</p>
        </div>
        <div className="tf-map-sheet-actions">
          <button
            type="button"
            className="tf-icon-btn tf-map-sheet-zoom"
            aria-label="2× map zoom"
            aria-pressed={zoomed}
            data-testid="map-sheet-zoom-btn"
            onClick={() => setZoomed((z) => !z)}
          >
            2×
          </button>
          <button
            ref={closeBtnRef}
            type="button"
            className="tf-icon-btn tf-map-sheet-close"
            aria-label="Close map"
            data-testid="close-map-sheet-btn"
            onClick={closeFromUi}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              aria-hidden="true"
              focusable="false"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
      </div>

      <ZoneChips
        items={chips}
        onRemove={onRemoveZone}
        ariaLabel="Zones in this meeting"
        scrollable
      />

      <div
        ref={bodyRef}
        className={`tf-map-sheet-body${zoomed ? ' tf-map-sheet-body--zoomed' : ''}`}
      >
        <div
          className="tf-map-sheet-stage"
          style={
            displaySize != null
              ? { width: `${displaySize}px`, height: `${displaySize}px` }
              : undefined
          }
        >
          <PolarMap
            instantMs={instantMs}
            slices={mapSlices}
            added={mapAdded}
            night={night}
            variant="big"
            onPick={onMapPick}
            label={mapLabel}
          />
        </div>
      </div>
    </div>
  );
}
