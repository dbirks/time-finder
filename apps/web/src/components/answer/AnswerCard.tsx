/**
 * The round-11 answer card (ADR-0016 item 3, handoff "Product flow" item 2):
 * rating badge (thumb for Best, tilde for OK, and none at all when nothing
 * is good — no moon), the headline with its optional least-bad sub-line, and
 * Date/Length inline. The per-zone time list is removed: per-zone times live
 * in the ranges below. On the phone a mini map disc sits in the corner and
 * opens the map sheet (the button is passed in as `mapTrigger`).
 *
 * Pure presentation: all times and the rating are computed by the model in
 * App.tsx through the tz provider — no host `Intl`, no clock here.
 */

import type { ReactNode } from 'react';

import { iconSvg } from '@time-finder/ui';
import { Controls } from '../controls/Controls';

/** Badge rating of the selected start slot (DayBars `SlotKind`). */
export type AnswerRating = 'best' | 'ok' | 'none';

export interface AnswerCardProps {
  rating: AnswerRating;
  /** e.g. "10:00 AM EST works for everyone". */
  headlineText: string;
  /** Round 11: the line under the headline in the "nothing works" case —
   *  the remaining least-bad groups and the total time outside 7 AM–9 PM. */
  subText?: string | undefined;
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
  subText,
  dayText,
  date,
  durationMinutes,
  onDateChange,
  onDurationChange,
  mapTrigger,
}: AnswerCardProps) {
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
        <h1 className="tf-headline" aria-live="polite" data-testid="headline">
          {headlineText}
        </h1>
        {mapTrigger}
      </div>

      {subText !== undefined && subText !== '' ? (
        <p className="tf-answer-sub" data-testid="headline-sub">
          {subText}
        </p>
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
