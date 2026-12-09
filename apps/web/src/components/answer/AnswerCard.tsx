/**
 * The round-10 answer card (ADR-0015, handoff "Product flow" item 2):
 * rating badge, the headline, every zone's local time with day shifts, and
 * Date/Length inline. On the phone a mini map disc sits in the corner and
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

/** One zone's local time at the meeting instant. */
export interface AnswerZoneTime {
  id: string;
  /** Common code, e.g. "EST". */
  code: string;
  /** Formatted local time, e.g. "10:00 AM". */
  timeText: string;
  /** Civil-day shift relative to the chosen date. */
  dayShift: -1 | 0 | 1;
}

export interface AnswerCardProps {
  rating: AnswerRating;
  /** e.g. "10:00 AM EST works for everyone". */
  headlineText: string;
  zoneTimes: readonly AnswerZoneTime[];
  /** e.g. "Mon, Dec 7" for the chosen date (reference-zone wording). */
  dayText: string;
  date: string;
  durationMinutes: number;
  onDateChange: (date: string) => void;
  onDurationChange: (durationMinutes: number) => void;
  /** Phone only: the mini map disc button in the card's corner. */
  mapTrigger?: ReactNode;
}

const RATING_LABEL: Record<AnswerRating, string> = {
  best: 'Best time',
  ok: 'OK time',
  none: 'No good time at this start',
};

/** Crescent moon for the "none" badge (prototype `ic.moon`; not in @time-finder/ui yet). */
const MOON_ICON =
  '<svg focusable="false" xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';

function BadgeIcon({ rating }: { rating: AnswerRating }) {
  if (rating === 'best') {
    return (
      <span
        className="tf-icon-inline"
        aria-hidden="true"
        // Static handoff SVG icon from @time-finder/ui
        dangerouslySetInnerHTML={{ __html: iconSvg('bestThumb', 24) }}
      />
    );
  }
  if (rating === 'ok') {
    return (
      <span
        className="tf-icon-inline"
        aria-hidden="true"
        // Static handoff SVG icon from @time-finder/ui
        dangerouslySetInnerHTML={{ __html: iconSvg('okTilde', 24) }}
      />
    );
  }
  return (
    <span
      className="tf-icon-inline"
      aria-hidden="true"
      // Static prototype SVG icon (moon), same stroke style as @time-finder/ui
      dangerouslySetInnerHTML={{ __html: MOON_ICON }}
    />
  );
}

export function AnswerCard({
  rating,
  headlineText,
  zoneTimes,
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
        <span className={`tf-rate tf-rate--${rating}`} role="img" aria-label={RATING_LABEL[rating]}>
          <BadgeIcon rating={rating} />
        </span>
        <h1 className="tf-headline" aria-live="polite" data-testid="headline">
          {headlineText}
        </h1>
        {mapTrigger}
      </div>

      <p className="tf-per" aria-label="Local time in each zone">
        {zoneTimes.map((zone) => (
          <span className="tf-per-item" key={zone.id}>
            <b>{zone.code}</b> {zone.timeText}
            {zone.dayShift !== 0 ? (
              <span className="tf-day-shift">{zone.dayShift > 0 ? ' +1 day' : ' −1 day'}</span>
            ) : null}
          </span>
        ))}
      </p>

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
