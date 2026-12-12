import { useId, useRef } from 'react';
import type {
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
  ReactElement,
} from 'react';

import { formatTime } from '../../model/format';
import {
  BARS_OUTLINE_HEIGHT,
  BARS_OUTLINE_RX,
  BARS_OUTLINE_STROKE,
  BARS_PILL_HEIGHT,
  BARS_PILL_RX,
  BARS_ROW_HEIGHT,
  BARS_TOP,
  BARS_VIEWBOX_WIDTH,
  BARS_X0,
  BARS_X1,
  DAY_AXIS_LABELS,
  MINUTES_PER_DAY,
  barsHeight,
  barsMinuteToX,
  barsOutlineRect,
  barsSnapHour,
  barsXToMinute,
  clampStartMinute,
  round1,
  stepBarsMinute,
  truncateZoneName,
  type DayZoneRow,
} from './dayMath';
import './everyone.css';

export interface ZoneDayBarsProps {
  rows: readonly DayZoneRow[];
  hourRatings: readonly ('best' | 'ok' | null)[];
  rating: 'best' | 'ok' | 'down' | null;
  refCode: string;
  startMinute: number;
  lengthMinutes: number;
  onChange: (startMinute: number) => void;
}

const HOURS = Array.from({ length: 24 }, (_, h) => h);

const RATING_WORD: Record<'best' | 'ok' | 'down', string> = {
  best: 'Best',
  ok: 'OK',
  down: "someone's asleep",
};

/**
 * Multi-zone day bars for Everyone's day (ADR-0018 item 5, round 16).
 * Renders per-zone 24-hour sky-gradient pills, the Everyone rating row, and a
 * single-hour outline on every row; pointer and keyboard pick whole hours.
 */
export function ZoneDayBars({
  rows,
  hourRatings,
  rating,
  refCode,
  startMinute,
  lengthMinutes = 30,
  onChange,
}: ZoneDayBarsProps): ReactElement {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<{ pointerId: number; lastEmitted: number } | null>(null);

  const start = clampStartMinute(startMinute, lengthMinutes);
  const maxStart = Math.max(0, MINUTES_PER_DAY - Math.max(0, lengthMinutes));
  const height = barsHeight(rows.length);
  const pillStep = (BARS_X1 - BARS_X0) / 24;
  const pillWidth = pillStep - 2.4;
  const outline = barsOutlineRect(start);
  const outlineX = round1(outline.x);
  const outlineWidth = round1(outline.width);
  const timeText = formatTime({ hour: Math.floor(start / 60), minute: start % 60 });
  const valueText = `${timeText} ${refCode}`;

  const minuteAt = (clientX: number): number | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width === 0) return null;
    const svgX = ((clientX - rect.left) * BARS_VIEWBOX_WIDTH) / rect.width;
    return barsSnapHour(barsXToMinute(svgX), lengthMinutes);
  };

  const onPointerDown = (e: ReactPointerEvent<SVGSVGElement>): void => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    const pointerId = e.pointerId ?? 0;
    let lastEmitted = start;
    try {
      e.currentTarget.setPointerCapture?.(pointerId);
    } catch {
      // Ignore synthetic events in environments without pointer capture.
    }
    const next = minuteAt(e.clientX);
    if (next !== null && next !== start) {
      lastEmitted = next;
      onChange(next);
    }
    dragRef.current = { pointerId, lastEmitted };
  };

  const onPointerMove = (e: ReactPointerEvent<SVGSVGElement>): void => {
    const drag = dragRef.current;
    const pointerId = e.pointerId ?? 0;
    if (!drag || drag.pointerId !== pointerId) return;
    const next = minuteAt(e.clientX);
    if (next !== null && next !== drag.lastEmitted) {
      drag.lastEmitted = next;
      onChange(next);
    }
  };

  const endDrag = (e: ReactPointerEvent<SVGSVGElement>): void => {
    const drag = dragRef.current;
    const pointerId = e.pointerId ?? 0;
    if (!drag || drag.pointerId !== pointerId) return;
    dragRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture?.(pointerId)) {
        e.currentTarget.releasePointerCapture(pointerId);
      }
    } catch {
      // Ignore synthetic events in environments without pointer capture.
    }
    svgRef.current?.focus({ preventScroll: true });
  };

  const onKeyDown = (e: ReactKeyboardEvent<SVGSVGElement>): void => {
    const next = stepBarsMinute(start, e.key, lengthMinutes);
    if (next === null) return;
    e.preventDefault();
    if (next !== start) {
      onChange(next);
    }
  };

  const everyoneY0 = BARS_TOP + rows.length * BARS_ROW_HEIGHT;
  const everyoneY = everyoneY0 + 22;
  const showRating = rows.length >= 2;

  return (
    <svg
      ref={svgRef}
      className="tf-everyone-svg tf-everyone-bars"
      data-testid="everyone-bars"
      viewBox={`0 0 ${BARS_VIEWBOX_WIDTH} ${height}`}
      tabIndex={0}
      role="slider"
      aria-label="Meeting time on everyone's day"
      aria-valuemin={0}
      aria-valuemax={maxStart}
      aria-valuenow={start}
      aria-valuetext={valueText}
      style={{ touchAction: 'none' }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onKeyDown={onKeyDown}
    >
      <defs>
        {rows.map((row, i) => {
          const gradId = `tf-zday-g-${uid}-${i}`;
          const stops = row.hourColors;
          const denom = Math.max(1, stops.length - 1);
          return (
            <linearGradient
              key={row.id}
              id={gradId}
              gradientUnits="userSpaceOnUse"
              x1={BARS_X0}
              y1={0}
              x2={BARS_X1}
              y2={0}
            >
              {stops.map((color, q) => (
                <stop key={q} offset={(q / denom).toFixed(4)} stopColor={color} />
              ))}
            </linearGradient>
          );
        })}
      </defs>

      {DAY_AXIS_LABELS.map(({ hour, text, anchor }) => (
        <text
          key={`axis-${hour}`}
          className={`tf-everyone-axis${hour === 12 ? ' tf-everyone-axis--noon' : ''}`}
          x={round1(barsMinuteToX(hour * 60))}
          y={13}
          textAnchor={anchor}
        >
          {text}
        </text>
      ))}

      {rows.map((row, i) => {
        const y0 = BARS_TOP + i * BARS_ROW_HEIGHT;
        const y = y0 + 22;
        const gradId = `tf-zday-g-${uid}-${i}`;
        const truncatedName = truncateZoneName(row.name);
        return (
          <g key={row.id} data-zone-row={row.id}>
            <text x={BARS_X0} y={y0 + 14} className="tf-everyone-bars__label">
              {row.code}
              <tspan className="tf-everyone-bars__meta" dx={7}>
                {truncatedName} · {row.offsetLabel}
              </tspan>
            </text>
            <text
              x={BARS_X1}
              y={y0 + 14}
              textAnchor="end"
              className="tf-everyone-bars__time"
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {row.timeLabel}
              {row.daySuffix}
            </text>
            {HOURS.map((h) => (
              <rect
                key={h}
                className="tf-everyone-bars__pill"
                x={round1(BARS_X0 + h * pillStep + 1.2)}
                y={y}
                width={round1(pillWidth)}
                height={BARS_PILL_HEIGHT}
                rx={BARS_PILL_RX}
                fill={`url(#${gradId})`}
              />
            ))}
            <rect
              className="tf-everyone-bars__outline"
              x={outlineX}
              y={y - 4}
              width={outlineWidth}
              height={BARS_OUTLINE_HEIGHT}
              rx={BARS_OUTLINE_RX}
              fill="none"
              strokeWidth={BARS_OUTLINE_STROKE}
            />
          </g>
        );
      })}

      <g data-everyone-row="true">
        <text x={BARS_X0} y={everyoneY0 + 14} className="tf-everyone-bars__label">
          Everyone
        </text>
        {showRating && rating !== null ? (
          <text
            x={BARS_X1}
            y={everyoneY0 + 14}
            textAnchor="end"
            className="tf-everyone-bars__rating"
          >
            {RATING_WORD[rating]}
          </text>
        ) : null}
        {HOURS.map((h) => {
          const hourRating = showRating ? (hourRatings[h] ?? null) : null;
          const x = BARS_X0 + h * pillStep + 1.2;
          if (hourRating === 'best') {
            return (
              <rect
                key={h}
                className="tf-everyone-bars__all-best"
                x={round1(x)}
                y={everyoneY}
                width={round1(pillWidth)}
                height={BARS_PILL_HEIGHT}
                rx={BARS_PILL_RX}
              />
            );
          }
          if (hourRating === 'ok') {
            return (
              <rect
                key={h}
                className="tf-everyone-bars__all-ok"
                x={round1(x + 1.2)}
                y={round1(everyoneY + 1.2)}
                width={round1(pillWidth - 2.4)}
                height={23.6}
                rx={6}
              />
            );
          }
          return (
            <rect
              key={h}
              className="tf-everyone-bars__all-empty"
              x={round1(x)}
              y={everyoneY}
              width={round1(pillWidth)}
              height={BARS_PILL_HEIGHT}
              rx={BARS_PILL_RX}
            />
          );
        })}
        <rect
          className="tf-everyone-bars__outline"
          x={outlineX}
          y={everyoneY - 4}
          width={outlineWidth}
          height={BARS_OUTLINE_HEIGHT}
          rx={BARS_OUTLINE_RX}
          fill="none"
          strokeWidth={BARS_OUTLINE_STROKE}
        />
      </g>
    </svg>
  );
}
