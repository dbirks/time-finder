import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, ReactElement, ReactNode } from 'react';

import { CompareBars } from './CompareBars';
import type { BarsHourRating, DayZoneRow } from './dayMath';
import { CLOSE_ANIMATION_MS, GRAB_DRAG_MIN_PX, grabCloses, grabDragOffset } from './dayMath';
import './everyone.css';

export type { BarsHourRating, DayZoneRow } from './dayMath';

export interface CompareZonesProps {
  open: boolean;
  rows: readonly DayZoneRow[];
  hourRatings: readonly BarsHourRating[];
  /** Rating of the chosen start; shows as Best / OK / Least bad on the Everyone row. */
  rating: BarsHourRating;
  /** Viewer's zone code, e.g. `'EST'` — the slider's value text. */
  refCode?: string;
  /** @deprecated Legacy label (`'EST day'`); the page shows no day line. Ignored when `refCode` is given. */
  refLabel?: string;
  startMinute: number;
  lengthMinutes: number;
  /** "Least bad times" groups — dotted pills on the Everyone row (item 24). */
  leastBad?: readonly { startMinute: number }[];
  onChange: (startMinute: number) => void;
  dateChip: ReactNode;
  /** Good times to meet / Least bad times + Add to calendar, rendered by the caller. */
  children: ReactNode;
  onClose: () => void;
  /** @deprecated Bars only (item 20); accepted and ignored. */
  view?: 'bars' | 'beads';
  /** @deprecated Bars only (item 20); never called. */
  onView?: (v: 'bars' | 'beads') => void;
  /** @deprecated The answer row is gone (item 21); never rendered. */
  answer?: ReactNode;
}

function ChevronDownIcon(): ReactElement {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

/** prefers-reduced-motion without a matchMedia hook (jsdom) still closes at once. */
function prefersReducedMotion(): boolean {
  const matchMedia = (globalThis as { matchMedia?: (q: string) => { matches: boolean } })
    .matchMedia;
  if (typeof matchMedia !== 'function') return false;
  try {
    return matchMedia.call(globalThis, '(prefers-reduced-motion: reduce)').matches === true;
  } catch {
    return false;
  }
}

/**
 * The full-screen "Compare time zones" page (ADR-0022 items 19–25, handoff
 * "Compare time zones > Phone page"). It slides up over the map, shows the
 * Compare bars, and drags down from its grab bar: the page follows the finger
 * and closes past 90 px.
 */
export function CompareZones({
  open,
  rows,
  hourRatings,
  rating,
  refCode,
  refLabel,
  startMinute,
  lengthMinutes,
  leastBad = [],
  onChange,
  dateChip,
  children,
  onClose,
}: CompareZonesProps): ReactElement | null {
  const pageRef = useRef<HTMLElement | null>(null);
  const dragRef = useRef<{ pointerId: number; startY: number; offset: number } | null>(null);
  const swallowRef = useRef<((event: Event) => void) | null>(null);
  const [closing, setClosing] = useState(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  /** After a drag the browser still fires a click; it must not reach the map. */
  const swallowNextClick = useCallback((): void => {
    if (typeof document === 'undefined') return;
    if (swallowRef.current) document.removeEventListener('click', swallowRef.current, true);
    const handler = (event: Event): void => {
      document.removeEventListener('click', handler, true);
      swallowRef.current = null;
      event.stopPropagation();
      event.preventDefault();
    };
    swallowRef.current = handler;
    document.addEventListener('click', handler, true);
    window.setTimeout(() => {
      if (swallowRef.current !== handler) return;
      document.removeEventListener('click', handler, true);
      swallowRef.current = null;
    }, 400);
  }, []);

  const slideAway = useCallback((): void => {
    const page = pageRef.current;
    if (page) {
      page.style.transition = `transform ${CLOSE_ANIMATION_MS}ms cubic-bezier(.4,0,1,1)`;
      page.style.transform = 'translateY(100%)';
    }
  }, []);

  /** The chevron and Escape close with the same slide as a drag past 90 px. */
  const close = useCallback((): void => {
    if (closing) return;
    setClosing(true);
    if (prefersReducedMotion()) {
      onCloseRef.current();
      return;
    }
    slideAway();
    window.setTimeout(() => {
      onCloseRef.current();
    }, CLOSE_ANIMATION_MS);
  }, [closing, slideAway]);

  useEffect(() => {
    if (open) {
      setClosing(false);
      dragRef.current = null;
      return undefined;
    }
    const page = pageRef.current;
    if (page) {
      page.style.transition = '';
      page.style.transform = '';
    }
    return undefined;
  }, [open]);

  // Never leave a pending click-swallow behind when the page goes away.
  useEffect(
    () => () => {
      if (swallowRef.current && typeof document !== 'undefined') {
        document.removeEventListener('click', swallowRef.current, true);
        swallowRef.current = null;
      }
    },
    [],
  );

  useEffect(() => {
    if (!open) return undefined;
    const handleKeyDown = (event: globalThis.KeyboardEvent): void => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        event.preventDefault();
        close();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, close]);

  /** Follow the finger with the page (no transition) while the grab bar is held. */
  useEffect(() => {
    if (!open) return undefined;

    const handlePointerMove = (event: globalThis.PointerEvent): void => {
      const drag = dragRef.current;
      const page = pageRef.current;
      if (!drag || !page || drag.pointerId !== (event.pointerId ?? 0)) return;
      const offset = grabDragOffset(drag.startY, event.clientY ?? 0);
      if (offset === drag.offset) return;
      drag.offset = offset;
      if (offset > GRAB_DRAG_MIN_PX) {
        page.style.transition = 'none';
        page.style.transform = `translateY(${offset}px)`;
      }
    };

    const stopDrag = (event: globalThis.PointerEvent): void => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== (event.pointerId ?? 0)) return;
      dragRef.current = null;
      const page = pageRef.current;
      if (grabCloses(drag.offset)) {
        swallowNextClick();
        close();
        return;
      }
      if (page && drag.offset > GRAB_DRAG_MIN_PX) {
        page.style.transition = 'transform .2s ease-out';
        page.style.transform = '';
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', stopDrag);
    window.addEventListener('pointercancel', stopDrag);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', stopDrag);
      window.removeEventListener('pointercancel', stopDrag);
    };
  }, [open, close, swallowNextClick]);

  if (!open) return null;

  const handleTopPointerDown = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const target = event.target as HTMLElement | null;
    if (target?.closest('button, input, label, a')) return;
    dragRef.current = {
      pointerId: event.pointerId ?? 0,
      startY: event.clientY ?? 0,
      offset: 0,
    };
    const node = event.currentTarget as HTMLElement & {
      setPointerCapture?: (pointerId: number) => void;
    };
    try {
      node.setPointerCapture?.(event.pointerId ?? 0);
    } catch {
      // Synthetic events without pointer capture still drag via window listeners.
    }
  };

  const code = refCode ?? (refLabel ?? '').replace(/\s+day$/i, '').trim();

  return (
    <section
      ref={pageRef}
      className="tf-fullday tf-fullday--enter"
      role="dialog"
      aria-modal="true"
      aria-label="Compare time zones"
      data-testid="compare-zones"
    >
      <div className="tf-fd-in">
        <div className="tf-full-top" data-testid="compare-top" onPointerDown={handleTopPointerDown}>
          <span className="tf-grab-bar" aria-hidden="true" />
          <div className="tf-full-row">
            <button
              type="button"
              className="tf-full-back"
              aria-label="Back to the map"
              onClick={close}
            >
              <ChevronDownIcon />
            </button>
            <h2>Compare time zones</h2>
            {dateChip}
          </div>
        </div>

        <CompareBars
          rows={rows}
          hourRatings={hourRatings}
          rating={rating}
          refCode={code}
          startMinute={startMinute}
          lengthMinutes={lengthMinutes}
          leastBad={leastBad}
          onChange={onChange}
        />

        {children}
      </div>
    </section>
  );
}
