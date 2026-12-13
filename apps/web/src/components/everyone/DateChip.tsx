import type { ReactElement } from 'react';

import { formatDateChipLabel } from './dayMath';
import './everyone.css';

export interface DateChipProps {
  date: string; /* YYYY-MM-DD */
  today: string;
  onChange: (date: string) => void;
  /**
   * Where the chip is drawn. `'bar'` (the default) is the Compare top bar
   * (34 px, `card2`); `'map'` is the final design's chip at the top left of the
   * map area (40 px, quiet `card` at 55% with a 1 px `line` border), sized and
   * coloured per design/handoff/README.md "Date chip". The positioning itself
   * lives with the layout (`layouts/onescreen.css`), which owns the container.
   */
  variant?: 'bar' | 'map';
}

function CalendarIcon(): ReactElement {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <rect x="3.5" y="5" width="17" height="15" rx="3.5" />
      <path d="M3.5 10h17M8 3v4M16 3v4M12 13v5M9.5 15.5h5" />
    </svg>
  );
}

/**
 * Compact date chip ("Today" or "Dec 14", with the year when it is not this
 * year) with a full-bleed transparent `<input type="date">` overlay, so tapping
 * anywhere opens the native picker. When the date is not today the chip fills
 * `hi`/`hiInk`, which is how the screen says "not today".
 */
export function DateChip({ date, today, onChange, variant = 'bar' }: DateChipProps): ReactElement {
  const isOtherDay = date !== today;
  const label = formatDateChipLabel(date, today);

  return (
    <label
      className={`tf-datechip tf-datechip--${variant}${isOtherDay ? ' on' : ''}`}
      title="Change the date"
      data-testid="date-chip"
      data-variant={variant}
    >
      <CalendarIcon />
      <span>{label}</span>
      <input
        type="date"
        value={date}
        aria-label="Date"
        onClick={(e) => {
          const el = e.currentTarget;
          if (typeof el.showPicker === 'function') {
            try {
              el.showPicker();
            } catch {
              // Ignore when browser blocks showPicker or lacks user gesture.
            }
          }
        }}
        onChange={(e) => {
          if (e.target.value) {
            onChange(e.target.value);
          }
        }}
      />
    </label>
  );
}
