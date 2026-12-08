import { useCallback, useEffect, useId, useRef } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, RefObject } from 'react';

import { ZoneChips, type ZoneChipItem } from '../chips/ZoneChips';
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
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const pushedHistoryRef = useRef(false);
  const wasOpenRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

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

      <ZoneChips
        items={chips}
        onRemove={onRemoveZone}
        ariaLabel="Zones in this meeting"
        scrollable
      />

      <div className="tf-map-sheet-body">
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
  );
}
