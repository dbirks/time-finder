/**
 * Round-10 map sheet (ADR-0015): tapping the mini map disc in the answer
 * card opens a bottom sheet with the full disc at the meeting time and a
 * close button. The sheet is a view, not a picker — zones are added and
 * removed from the start screen and the results chips row.
 *
 * Kept from round 9: the focus trap, Escape, browser-back (popstate) and
 * focus return to the trigger.
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, RefObject } from 'react';

import { PolarMap, type MapAdded, type MapSlice } from './PolarMap';

export interface MapSheetProps {
  open: boolean;
  onClose: () => void;
  returnFocusRef: RefObject<HTMLElement | null>;
  instantMs: number;
  mapSlices: MapSlice[];
  mapAdded: MapAdded[];
  night: 'faint' | 'off';
  mapLabel: string;
  /** e.g. "Map at 10:00 AM EST" — the meeting time the disc shows. */
  titleText: string;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';
/** Reserved height of the (empty, non-interactive) status line under the disc. */
const SHEET_STATUS_LINE_H = 26;
const SHEET_SIDE_GUTTER = 7;

export function MapSheet({
  open,
  onClose,
  returnFocusRef,
  instantMs,
  mapSlices,
  mapAdded,
  night,
  mapLabel,
  titleText,
}: MapSheetProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const pushedHistoryRef = useRef(false);
  const wasOpenRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [mapSize, setMapSize] = useState<number | null>(null);

  const updateMapSize = useCallback(() => {
    const body = bodyRef.current;
    if (!body) return;
    const cs = getComputedStyle(body);
    const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
    const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
    const availW = body.clientWidth - padX;
    const availH = body.clientHeight - padY - SHEET_STATUS_LINE_H;
    if (availW <= 0 || availH <= 0) return;

    const availHalfW = Math.max(0, availW / 2 - SHEET_SIDE_GUTTER);
    const availHalfH = Math.max(0, availH / 2 - SHEET_SIDE_GUTTER);
    const nextSize = Math.max(160, Math.round(Math.min(availHalfW, availHalfH) * 2));
    setMapSize((prev) => (prev === nextSize ? prev : nextSize));
  }, []);

  useEffect(() => {
    if (!open) setMapSize(null);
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
  }, [open, updateMapSize]);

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

  return (
    <div
      ref={dialogRef}
      className="tf-map-sheet"
      role="dialog"
      aria-modal="true"
      aria-label="Time zone map"
      data-testid="map-sheet"
      onKeyDown={handleKeyDown}
    >
      <div className="tf-map-sheet-head">
        <div className="tf-map-sheet-titles">
          <h2 className="tf-map-sheet-title" data-testid="map-sheet-title">
            {titleText}
          </h2>
          <p className="tf-map-sheet-sub">
            Each slice is shaded like the sky there at the meeting time.
          </p>
        </div>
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

      <div ref={bodyRef} className="tf-map-sheet-body">
        <div
          className="tf-map-sheet-stage"
          style={
            mapSize != null
              ? { width: `${mapSize}px`, height: `${mapSize + SHEET_STATUS_LINE_H}px` }
              : undefined
          }
        >
          <PolarMap
            instantMs={instantMs}
            slices={mapSlices}
            added={mapAdded}
            night={night}
            variant="big"
            phone
            label={mapLabel}
          />
        </div>
      </div>
    </div>
  );
}
