/**
 * Date and Length fields, shown inline in the answer card.
 *
 * The round-9 "Check a time" input is removed (ADR-0015): the time is set by
 * dragging the day-bar handle, tapping a best-time range, or the Best-times
 * list — never by typing a clock time.
 *
 * Round 11 (ADR-0016 item 3): a click anywhere on the date field opens the
 * picker (`showPicker()` when the browser has it). The length select draws
 * its own chevron 16 px in from the right edge (see styles/app.css).
 */

export interface ControlsProps {
  date: string;
  durationMinutes: number;
  onDateChange: (date: string) => void;
  onDurationChange: (durationMinutes: number) => void;
}

const DURATION_OPTIONS = [15, 30, 45, 60, 90] as const;

export function Controls({ date, durationMinutes, onDateChange, onDurationChange }: ControlsProps) {
  return (
    <div className="tf-controls" data-testid="controls-row">
      <label htmlFor="tf-date">Date</label>
      <input
        id="tf-date"
        className="tf-field tf-field--date"
        type="date"
        value={date}
        onClick={(e) => {
          // Click anywhere on the field (not just the native indicator) opens
          // the picker. Guarded: showPicker needs a user gesture and does not
          // exist in every browser; the native handler still covers those.
          const el = e.currentTarget;
          if (typeof el.showPicker === 'function') {
            try {
              el.showPicker();
            } catch {
              // Not a user gesture (e.g. synthetic click): ignore.
            }
          }
        }}
        onChange={(e) => {
          if (e.target.value) onDateChange(e.target.value);
        }}
      />

      <label htmlFor="tf-dur">Length</label>
      <select
        id="tf-dur"
        className="tf-field tf-field--dur"
        value={durationMinutes}
        onChange={(e) => onDurationChange(Number(e.target.value))}
      >
        {DURATION_OPTIONS.map((d) => (
          <option key={d} value={d}>
            {d} min
          </option>
        ))}
      </select>
    </div>
  );
}
