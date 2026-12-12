import type { ReactElement } from 'react';

import { formatDateChipLabel } from './dayMath';
import './everyone.css';

export interface DateChipProps {
  date: string; /* YYYY-MM-DD */
  today: string;
  onChange: (date: string) => void;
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
 * Compact date chip ("Today" or "Dec 14") with a full-bleed transparent
 * `<input type="date">` overlay so tapping anywhere opens the native picker.
 */
export function DateChip({ date, today, onChange }: DateChipProps): ReactElement {
  const isOtherDay = date !== today;
  const label = formatDateChipLabel(date, today);

  return (
    <label className={`tf-datechip${isOtherDay ? ' on' : ''}`} title="Change the date">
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
