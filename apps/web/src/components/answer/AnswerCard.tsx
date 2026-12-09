/**
 * The round-11/13 answer card (ADR-0016 item 3, ADR-0017 item 3):
 * rating badge (thumb for Best, tilde for OK, and none at all when nothing
 * is good — no moon), the headline (with UTC time in its `title` attribute)
 * + optional least-bad sub-line, "Times for everyone ▾" popover listing
 * every zone's local range, and Date/Length inline. On the phone a mini map
 * disc sits in the corner and opens the map sheet (passed in as `mapTrigger`).
 *
 * Pure presentation: all times and the rating are computed by the model in
 * App.tsx through the tz provider — no host `Intl`, no clock here.
 */

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

import { iconSvg } from '@time-finder/ui';
import type { EveryoneTimeRow } from '../../model/everyone';
import { Controls } from '../controls/Controls';

/** Badge rating of the selected start slot (DayBars `SlotKind`). */
export type AnswerRating = 'best' | 'ok' | 'none';

export interface AnswerCardProps {
  rating: AnswerRating;
  /** e.g. "10:00 AM Eastern (EST) looks like the best time". */
  headlineText: string;
  /** UTC time shown on the headline's `title` attribute. */
  headlineTitle?: string | undefined;
  /** Round 11: the line under the headline in the "nothing works" case —
   *  the remaining least-bad groups and the total time outside 7 AM–9 PM. */
  subText?: string | undefined;
  /** Rows for the "Times for everyone ▾" popover (ADR-0017 item 3). */
  everyoneRows?: readonly EveryoneTimeRow[] | undefined;
  /** e.g. "Mon, Dec 7" for the chosen date (reference-zone wording). */
  dayText: string;
  date: string;
  durationMinutes: number;
  onDateChange: (date: string) => void;
  onDurationChange: (durationMinutes: number) => void;
  /** Phone only: the mini map disc button in the card's corner. */
  mapTrigger?: ReactNode;
}

const RATING_LABEL: Record<'best' | 'ok', string> = {
  best: 'Best time',
  ok: 'OK time',
};

function BadgeIcon({ rating }: { rating: 'best' | 'ok' }) {
  return (
    <span
      className="tf-icon-inline"
      aria-hidden="true"
      // Static handoff SVG icon from @time-finder/ui
      dangerouslySetInnerHTML={{ __html: iconSvg(rating === 'best' ? 'bestThumb' : 'okTilde', 24) }}
    />
  );
}

export function AnswerCard({
  rating,
  headlineText,
  headlineTitle,
  subText,
  everyoneRows,
  dayText,
  date,
  durationMinutes,
  onDateChange,
  onDurationChange,
  mapTrigger,
}: AnswerCardProps) {
  const [open, setOpen] = useState(false);
  const popoverId = useId();
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const hasRows = everyoneRows !== undefined && everyoneRows.length > 0;
  const isOpen = open && hasRows;

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (event: PointerEvent): void => {
      const target = event.target as Node | null;
      if (!target) return;
      if (panelRef.current?.contains(target)) return;
      if (buttonRef.current?.contains(target)) return;
      setOpen(false);
    };
    const handleKeyDown = (event: globalThis.KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  return (
    <section className="tf-card tf-answer" aria-label="Answer" data-testid="answer-card">
      <div className="tf-answer-head">
        {rating === 'none' ? null : (
          <span
            className={`tf-rate tf-rate--${rating}`}
            role="img"
            aria-label={RATING_LABEL[rating]}
          >
            <BadgeIcon rating={rating} />
          </span>
        )}
        <h1 className="tf-headline" aria-live="polite" data-testid="headline" title={headlineTitle}>
          {headlineText}
        </h1>
        {mapTrigger}
      </div>

      {subText !== undefined && subText !== '' ? (
        <p className="tf-answer-sub" data-testid="headline-sub">
          {subText}
        </p>
      ) : null}

      {hasRows ? (
        <div className="tf-everyone-wrap">
          <button
            ref={buttonRef}
            type="button"
            className="tf-everyone-btn"
            aria-expanded={isOpen}
            aria-controls={isOpen ? popoverId : undefined}
            data-testid="everyone-times-btn"
            onClick={() => setOpen((value) => !value)}
          >
            <span>Times for everyone</span>
            <span className="tf-everyone-caret" aria-hidden="true">
              {'\u25be'}
            </span>
          </button>

          {isOpen ? (
            <div
              ref={panelRef}
              id={popoverId}
              className="tf-everyone-pop"
              role="region"
              aria-label="Times for everyone"
              data-testid="everyone-times-popover"
            >
              <ul className="tf-everyone-list">
                {everyoneRows.map((row) => (
                  <li
                    key={row.zone}
                    className="tf-everyone-row"
                    data-testid="everyone-times-row"
                    data-viewer={row.isViewer ? 'true' : undefined}
                  >
                    <span className="tf-everyone-zone">
                      <span className="tf-everyone-name">{row.name}</span>
                      <span className="tf-everyone-meta">
                        <span className="tf-everyone-code">{row.code}</span>
                        {row.isViewer ? <span className="tf-everyone-you">You</span> : null}
                      </span>
                    </span>
                    <span className="tf-everyone-time">
                      {row.dayNote ? <span className="tf-everyone-day">{row.dayNote}</span> : null}
                      <span className="tf-everyone-range">{row.text}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="tf-answer-controls">
        <Controls
          date={date}
          durationMinutes={durationMinutes}
          onDateChange={onDateChange}
          onDurationChange={onDurationChange}
        />
        <span className="tf-day-label">{dayText}</span>
      </div>
    </section>
  );
}
