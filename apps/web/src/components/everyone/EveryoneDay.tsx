import { useEffect, useRef } from 'react';
import type { PointerEvent as ReactPointerEvent, ReactElement, ReactNode } from 'react';

import { BeadLanes } from './BeadLanes';
import { ZoneDayBars } from './ZoneDayBars';
import type { DayZoneRow } from './dayMath';
import './everyone.css';

export type { DayZoneRow } from './dayMath';

export interface EveryoneDayProps {
  open: boolean;
  rows: readonly DayZoneRow[];
  hourRatings: readonly ('best' | 'ok' | null)[];
  rating: 'best' | 'ok' | 'down' | null;
  refLabel: string; // "EST day"
  startMinute: number;
  lengthMinutes: number;
  view: 'bars' | 'beads';
  onView: (v: 'bars' | 'beads') => void;
  onChange: (startMinute: number) => void;
  answer: ReactNode; // the answer line, rendered by the caller
  dateChip: ReactNode;
  children: ReactNode; // When it works + Add to calendar, rendered by the caller
  onClose: () => void;
}

const SWIPE_CLOSE_THRESHOLD_PX = 24;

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

/**
 * Full-screen "Everyone's day" dialog (ADR-0018 item 5, round 16).
 * Slides up over the map with sticky header/footer, Bars | Beads switch,
 * and caller-provided answer line, DateChip, BestTimes, and AddToCalendar.
 */
export function EveryoneDay({
  open,
  rows,
  hourRatings,
  rating,
  refLabel,
  startMinute,
  lengthMinutes,
  view,
  onView,
  onChange,
  answer,
  dateChip,
  children,
  onClose,
}: EveryoneDayProps): ReactElement | null {
  const swipeRef = useRef<{ pointerId: number; startY: number } | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) {
      swipeRef.current = null;
      return undefined;
    }

    const handleKeyDown = (event: globalThis.KeyboardEvent): void => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        event.preventDefault();
        onCloseRef.current();
      }
    };

    const handlePointerUp = (event: globalThis.PointerEvent): void => {
      const swipe = swipeRef.current;
      if (!swipe) return;
      const pointerId = event.pointerId ?? 0;
      if (swipe.pointerId !== pointerId) return;
      swipeRef.current = null;
      if (event.clientY - swipe.startY > SWIPE_CLOSE_THRESHOLD_PX) {
        onCloseRef.current();
      }
    };

    const handlePointerCancel = (event: globalThis.PointerEvent): void => {
      const swipe = swipeRef.current;
      if (!swipe) return;
      const pointerId = event.pointerId ?? 0;
      if (swipe.pointerId === pointerId) {
        swipeRef.current = null;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerCancel);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);
    };
  }, [open]);

  if (!open) return null;

  const handleTopPointerDown = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const target = event.target as HTMLElement | null;
    if (target?.closest('button, input, label, a')) return;
    swipeRef.current = {
      pointerId: event.pointerId ?? 0,
      startY: event.clientY,
    };
  };

  const zoneCount = rows.length;
  const refCode = refLabel.replace(/\s+day$/i, '').trim() || refLabel;

  return (
    <section
      className="tf-fullday tf-fullday--enter"
      role="dialog"
      aria-modal="true"
      aria-label="Everyone's day"
      data-testid="everyone-day"
    >
      <div className="tf-fd-in">
        <div
          className="tf-full-top"
          data-testid="everyone-top"
          onPointerDown={handleTopPointerDown}
        >
          <button
            type="button"
            className="tf-full-back"
            aria-label="Back to the map"
            onClick={onClose}
          >
            <ChevronDownIcon />
          </button>
          <h2>Everyone&apos;s day</h2>
          {dateChip}
        </div>

        <div className="tf-full-ans">{answer}</div>

        <div className="tf-xseg">
          <span className="tf-xseg-label">
            {zoneCount} zone{zoneCount === 1 ? '' : 's'} · {refLabel}
          </span>
          <div className="tf-seg" role="radiogroup" aria-label="View">
            <button
              type="button"
              role="radio"
              aria-checked={view === 'bars'}
              onClick={() => onView('bars')}
            >
              Bars
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={view === 'beads'}
              onClick={() => onView('beads')}
            >
              Beads
            </button>
          </div>
        </div>

        {view === 'bars' ? (
          <ZoneDayBars
            rows={rows}
            hourRatings={hourRatings}
            rating={rating}
            refCode={refCode}
            startMinute={startMinute}
            lengthMinutes={lengthMinutes}
            onChange={onChange}
          />
        ) : (
          <BeadLanes
            rows={rows}
            hourRatings={hourRatings}
            refCode={refCode}
            startMinute={startMinute}
            lengthMinutes={lengthMinutes}
            onChange={onChange}
          />
        )}

        {children}
      </div>
    </section>
  );
}
