export interface ControlsProps {
  date: string;
  durationMinutes: number;
  startMinute: number;
  onDateChange: (date: string) => void;
  onDurationChange: (durationMinutes: number) => void;
  onStartChange: (startMinute: number) => void;
}

const DURATION_OPTIONS = [15, 30, 45, 60, 90] as const;

function formatTimeInput(minute: number): string {
  const clamped = Math.max(0, Math.min(1439, Math.round(minute)));
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
  const mm = String(clamped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function Controls({
  date,
  durationMinutes,
  startMinute,
  onDateChange,
  onDurationChange,
  onStartChange,
}: ControlsProps) {
  return (
    <div className="tf-controls" data-testid="controls-row">
      <label htmlFor="tf-date">Date</label>
      <input
        id="tf-date"
        className="tf-field tf-field--date"
        type="date"
        value={date}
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

      <label htmlFor="tf-time">Check a time</label>
      <input
        id="tf-time"
        className="tf-field tf-field--time"
        type="time"
        step={900}
        value={formatTimeInput(startMinute)}
        onChange={(e) => {
          if (!e.target.value) return;
          const [hhStr, mmStr] = e.target.value.split(':');
          const hh = Number(hhStr);
          const mm = Number(mmStr);
          if (!Number.isFinite(hh) || !Number.isFinite(mm)) return;
          const snapped = Math.round((hh * 60 + mm) / 15) * 15;
          const clamped = Math.max(0, Math.min(1440 - durationMinutes, snapped));
          onStartChange(clamped);
        }}
      />
    </div>
  );
}
