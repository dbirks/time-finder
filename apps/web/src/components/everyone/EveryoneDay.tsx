import type { ReactElement, ReactNode } from 'react';

import { CompareZones } from './CompareZones';
import type { BarsHourRating, DayZoneRow } from './dayMath';

export type { BarsHourRating, DayZoneRow } from './dayMath';

/**
 * @deprecated Round-16 prop bag, kept so `OneScreen.tsx` compiles untouched
 * while the wave-2 layout lands (ADR-0022 items 19–25). It feeds
 * {@link CompareZones}, which now ignores `view`/`onView` (bars only) and
 * `answer` (the answer row is gone). New callers use `CompareZones` directly;
 * the desktop side panel uses `CompareBars`.
 */
export interface EveryoneDayProps {
  open: boolean;
  rows: readonly DayZoneRow[];
  hourRatings: readonly BarsHourRating[];
  rating: BarsHourRating;
  /** `'EST day'` — the trailing `' day'` is dropped for the slider's value text. */
  refLabel: string;
  startMinute: number;
  lengthMinutes: number;
  /** Ignored: the page is bars only. */
  view?: 'bars' | 'beads';
  /** Ignored: the page is bars only. */
  onView?: (v: 'bars' | 'beads') => void;
  onChange: (startMinute: number) => void;
  /** Ignored: the answer row left the design with ADR-0022 item 21. */
  answer?: ReactNode;
  /** "Least bad times" groups; dotted pills on the Everyone row (item 24). */
  leastBad?: readonly { startMinute: number }[];
  dateChip: ReactNode;
  children: ReactNode;
  onClose: () => void;
}

/**
 * @deprecated Use {@link CompareZones} ("Compare time zones", ADR-0022 item 19).
 * Adapter only: it maps the round-16 props onto the new page and drops the
 * Bars/Beads switch and the answer row.
 */
export function EveryoneDay({
  view: _view,
  onView: _onView,
  answer: _answer,
  refLabel,
  ...rest
}: EveryoneDayProps): ReactElement | null {
  return (
    <CompareZones
      {...rest}
      refLabel={refLabel}
      refCode={refLabel.replace(/\s+day$/i, '').trim() || refLabel}
    />
  );
}
