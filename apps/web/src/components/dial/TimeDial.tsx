import { useMemo, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';

import type { TzProvider } from '@time-finder/timezones';
import { hexToRgb, sky } from '@time-finder/ui';
import { formatTime } from '../../model/format';
import { labelAt } from '../../model/labels';
import type { ZoneNamesService } from '../../model/types';
import {
  DIAL_MAX_OFFSET_MINUTES,
  DIAL_MIN_OFFSET_MINUTES,
  DIAL_PX_PER_HOUR,
  dialHourLabel,
  dragToOffset,
  formatRelativeOffset,
  minutesToPx,
  snapRest,
  stepDialOffset,
} from './dialMath';
import './dial.css';

export interface TimeDialProps {
  nowMs: number;
  offsetMinutes: number | null;
  onChange: (offsetMinutes: number | null) => void;
  zone: string;
  provider: TzProvider;
  names: ZoneNamesService;
}

const TOTAL_SPAN_MINUTES = DIAL_MAX_OFFSET_MINUTES - DIAL_MIN_OFFSET_MINUTES;
const STRIP_WIDTH_PX = minutesToPx(TOTAL_SPAN_MINUTES, DIAL_PX_PER_HOUR);
const NOW_X_PX = minutesToPx(-DIAL_MIN_OFFSET_MINUTES, DIAL_PX_PER_HOUR);
const GRADIENT_STEP_MIN = 30;

function skyInk(hex: string): string {
  const [r, g, b] = hexToRgb(hex);
  const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luma > 135 ? '#14223F' : '#EAF1FF';
}

interface StripTick {
  key: string;
  xPx: number;
  major: boolean;
  label: string | null;
  ink: string;
}

function buildStrip(
  nowMs: number,
  zone: string,
  provider: TzProvider,
): { gradient: string; ticks: StripTick[] } {
  const stops: string[] = [];
  for (let m = DIAL_MIN_OFFSET_MINUTES; m <= DIAL_MAX_OFFSET_MINUTES; m += GRADIENT_STEP_MIN) {
    const f = provider.localFields(zone, nowMs + m * 60_000);
    const colour = sky(f.hour + f.minute / 60);
    const pct = ((m - DIAL_MIN_OFFSET_MINUTES) / TOTAL_SPAN_MINUTES) * 100;
    stops.push(`${colour} ${pct.toFixed(2)}%`);
  }
  const gradient = `linear-gradient(to right, ${stops.join(', ')})`;

  const nowFields = provider.localFields(zone, nowMs);
  const firstHourOffset = -(nowFields.minute + nowFields.second / 60);
  const ticks: StripTick[] = [];

  for (let h = -13; h <= 25; h++) {
    let offsetMin = firstHourOffset + h * 60;
    if (offsetMin < DIAL_MIN_OFFSET_MINUTES - 30 || offsetMin > DIAL_MAX_OFFSET_MINUTES + 30) {
      continue;
    }
    let f = provider.localFields(zone, nowMs + Math.round(offsetMin * 60_000));
    if (f.minute !== 0) {
      offsetMin += f.minute > 30 ? 60 - f.minute : -f.minute;
      f = provider.localFields(zone, nowMs + Math.round(offsetMin * 60_000));
    }
    if (offsetMin < DIAL_MIN_OFFSET_MINUTES || offsetMin > DIAL_MAX_OFFSET_MINUTES) continue;

    const xPx = NOW_X_PX + minutesToPx(offsetMin, DIAL_PX_PER_HOUR);
    const major = f.hour % 3 === 0;
    const ink = skyInk(sky(f.hour));
    ticks.push({
      key: `${h}:${Math.round(offsetMin)}`,
      xPx,
      major,
      label: major ? dialHourLabel(f.hour) : null,
      ink,
    });
  }

  return { gradient, ticks };
}

function SunGlyph() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="12" cy="12" r="4.2" fill="currentColor" stroke="none" />
      <path d="M12 2.5v2.3M12 19.2v2.3M2.5 12h2.3M19.2 12h2.3M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" />
    </svg>
  );
}

function MoonGlyph() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M19.5 14.8A7.6 7.6 0 0 1 9.2 4.5a7.8 7.8 0 1 0 10.3 10.3z" />
    </svg>
  );
}

export function TimeDial({ nowMs, offsetMinutes, onChange, zone, provider, names }: TimeDialProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startOffset: number;
    moved: boolean;
  } | null>(null);
  const [dragging, setDragging] = useState(false);

  const activeOffset = offsetMinutes ?? 0;
  const shownMs = nowMs + activeOffset * 60_000;

  const safeZone = useMemo(() => {
    try {
      return provider.canonicalId(zone);
    } catch {
      return 'UTC';
    }
  }, [provider, zone]);

  const { gradient, ticks } = useMemo(
    () => buildStrip(nowMs, safeZone, provider),
    [nowMs, safeZone, provider],
  );

  const fields = provider.localFields(safeZone, shownMs);
  const zoneCode = labelAt(names, provider, safeZone, shownMs).code;
  const timeText = `${formatTime(fields)} ${zoneCode}`;
  const isDay = fields.hour >= 6 && fields.hour < 18;
  const valueText = `${timeText}, ${formatRelativeOffset(activeOffset)}`;

  const stripTranslateX = -(NOW_X_PX + minutesToPx(activeOffset, DIAL_PX_PER_HOUR));
  const showNowButton = offsetMinutes !== null && offsetMinutes !== 0;

  const commitOffset = (next: number): void => {
    if (next === 0) {
      if (offsetMinutes !== null && offsetMinutes !== 0) onChange(0);
      return;
    }
    if (next !== offsetMinutes) onChange(next);
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>): void => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startOffset: activeOffset,
      moved: false,
    };
    setDragging(true);
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>): void => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    if (Math.abs(dx) >= 2) drag.moved = true;
    commitOffset(dragToOffset(drag.startOffset, dx, DIAL_PX_PER_HOUR));
  };

  const finishDrag = (e: ReactPointerEvent<HTMLDivElement>): void => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setDragging(false);
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (!drag.moved) return;
    const dx = e.clientX - drag.startX;
    const raw = dragToOffset(drag.startOffset, dx, DIAL_PX_PER_HOUR);
    const snapped = snapRest(raw);
    if (snapped === 0) {
      if (offsetMinutes !== null) onChange(null);
    } else if (snapped !== offsetMinutes) {
      onChange(snapped);
    }
  };

  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>): void => {
    const next = stepDialOffset(activeOffset, e.key);
    if (next === null) return;
    e.preventDefault();
    if (next === 0) {
      if (offsetMinutes !== null) onChange(null);
    } else {
      onChange(next);
    }
  };

  const handleNowClick = (): void => {
    onChange(null);
    trackRef.current?.focus({ preventScroll: true });
  };

  return (
    <div className="tf-dial" data-testid="time-dial">
      <div
        ref={trackRef}
        className={`tf-dial-track${dragging ? ' tf-dial-track--dragging' : ''}`}
        role="slider"
        tabIndex={0}
        aria-label="Time dial"
        aria-valuemin={DIAL_MIN_OFFSET_MINUTES}
        aria-valuemax={DIAL_MAX_OFFSET_MINUTES}
        aria-valuenow={activeOffset}
        aria-valuetext={valueText}
        data-testid="time-dial-slider"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onKeyDown={onKeyDown}
      >
        <div
          className="tf-dial-strip"
          aria-hidden="true"
          style={{
            width: `${STRIP_WIDTH_PX}px`,
            background: gradient,
            transform: `translateX(${stripTranslateX}px)`,
          }}
        >
          {ticks.map((t) => (
            <span
              key={t.key}
              className={`tf-dial-tick${t.major ? ' tf-dial-tick--major' : ''}`}
              style={{ left: `${t.xPx}px`, backgroundColor: t.ink }}
            />
          ))}
          {ticks.map((t) =>
            t.label !== null ? (
              <span
                key={`lbl-${t.key}`}
                className="tf-dial-hlabel"
                style={{ left: `${t.xPx}px`, color: t.ink }}
              >
                {t.label}
              </span>
            ) : null,
          )}
          <span
            className="tf-dial-notch"
            data-testid="time-dial-now-notch"
            style={{ left: `${NOW_X_PX}px` }}
          />
        </div>

        <div className="tf-dial-needle" aria-hidden="true">
          <span className="tf-dial-needle-line" />
          <span className="tf-dial-pill" data-testid="time-dial-readout">
            <span className="tf-dial-glyph">{isDay ? <SunGlyph /> : <MoonGlyph />}</span>
            <span>{timeText}</span>
          </span>
        </div>
      </div>

      {showNowButton ? (
        <button
          type="button"
          className="tf-dial-now"
          data-testid="time-dial-now"
          onClick={handleNowClick}
        >
          Now
        </button>
      ) : null}
    </div>
  );
}
