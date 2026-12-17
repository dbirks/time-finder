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
  barsEveryoneWord,
  barsHeight,
  barsLeastBadHours,
  barsBottomLabelY,
  barsMinuteToX,
  barsOutlineRect,
  barsSnapHour,
  barsXToMinute,
  clampStartMinute,
  round1,
  stepBarsMinute,
  truncateZoneName,
  type BarsHourRating,
  type DayZoneRow,
} from './dayMath';
import './everyone.css';

/**
 * ADR-0022 items 19–25, handoff "The bars drawing": one row of 24 hour pills
 * per zone plus the Everyone row, as a self-contained, scalable drawing.
 *
 * Props:
 * - `rows` — one entry per zone, in display order, each with its 49 sky stops.
 * - `hourRatings` — the Everyone row's 24 per-hour ratings (`null` under two
 *   zones, where the row is drawn but unrated).
 * - `rating` — the rating of the *chosen* start; drives the word at the right
 *   of the Everyone row (Best / OK / Least bad / nothing).
 * - `leastBad` — the "Least bad times" groups. Their hours get dotted pills,
 *   and only when nothing on the day is Best or OK.
 * - `refCode` — the viewer's zone code, used only for the slider's value text.
 * - `startMinute` / `lengthMinutes` — the chosen start (reference-day minutes)
 *   and meeting length; the outline always covers exactly one hour pill.
 * - `onChange` — the whole hour under a pointer press/drag, or a keyboard step.
 *
 * The SVG carries a 362-unit viewBox and scales to its container, so it renders
 * the same at the phone page's 430 px column and at the desktop panel's
 * 380–440 px width.
 */
export interface CompareBarsProps {
  rows: readonly DayZoneRow[];
  hourRatings: readonly BarsHourRating[];
  rating: BarsHourRating;
  refCode: string;
  startMinute: number;
  lengthMinutes?: number;
  leastBad?: readonly { startMinute: number }[];
  onChange: (startMinute: number) => void;
}

const HOURS = Array.from({ length: 24 }, (_, h) => h);

/** A pill inset into its hour slot by `inset` on every side (handoff: inset 1.2, rx 6). */
function insetPill(x: number, y: number, width: number, height: number, inset: number) {
  return {
    x: round1(x + inset),
    y: round1(y + inset),
    width: round1(width - inset * 2),
    height: round1(height - inset * 2),
    rx: BARS_PILL_RX - 1,
  };
}

export function CompareBars({
  rows,
  hourRatings,
  rating,
  refCode,
  startMinute,
  lengthMinutes = 30,
  leastBad = [],
  onChange,
}: CompareBarsProps): ReactElement {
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
  const word = barsEveryoneWord({
    rating,
    zoneCount: rows.length,
    startMinute: start,
    hourRatings,
    leastBad,
  });
  const leastBadHours = new Set(barsLeastBadHours(leastBad, hourRatings));
  const hatchId = `tf-compare-okhatch-${uid}`;
  const bottomLabels = rows.length >= 2;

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

  return (
    <svg
      ref={svgRef}
      className="tf-compare-svg tf-compare-bars"
      data-testid="compare-bars"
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
          const gradId = `tf-compare-g-${uid}-${i}`;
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
        {/* Round 22 (item 9): the 45° hatch inside OK pills. A 2-unit `hi`
            line every 5 units at 60% opacity, drawn over the `card` fill.
            The id is per-instance (useId) so two drawings can share a page. */}
        <pattern
          id={hatchId}
          patternUnits="userSpaceOnUse"
          width={5}
          height={5}
          patternTransform="rotate(45)"
        >
          <rect className="tf-compare-bars__hatch" width={2} height={5} opacity={0.6} />
        </pattern>
      </defs>

      {DAY_AXIS_LABELS.map(({ hour, text, anchor }) => (
        <text
          key={`axis-${hour}`}
          className={`tf-compare-axis${hour === 12 ? ' tf-compare-axis--noon' : ''}`}
          x={round1(barsMinuteToX(hour * 60))}
          y={13}
          textAnchor={anchor}
        >
          {text}
        </text>
      ))}

      {/* Round 22 (item 8): with 2+ zones the same label row repeats under
          the Everyone row so a long list reads without scrolling back up.
          aria-hidden so screen readers do not hear it twice. */}
      {bottomLabels ? (
        <g aria-hidden="true" data-testid="compare-bottom-axis">
          {DAY_AXIS_LABELS.map(({ hour, text, anchor }) => (
            <text
              key={`axis-bottom-${hour}`}
              className={`tf-compare-axis${hour === 12 ? ' tf-compare-axis--noon' : ''}`}
              x={round1(barsMinuteToX(hour * 60))}
              y={barsBottomLabelY(rows.length)}
              textAnchor={anchor}
            >
              {text}
            </text>
          ))}
        </g>
      ) : null}

      {rows.map((row, i) => {
        const y0 = BARS_TOP + i * BARS_ROW_HEIGHT;
        const y = y0 + 22;
        const gradId = `tf-compare-g-${uid}-${i}`;
        return (
          <g key={row.id} data-zone-row={row.id}>
            <text x={BARS_X0} y={y0 + 14} className="tf-compare-bars__label">
              {row.code}
              <tspan className="tf-compare-bars__meta" dx={7}>
                {`${truncateZoneName(row.name)} \u00b7 ${row.offsetLabel}`}
              </tspan>
            </text>
            {/* ADR-0022 item 23: no "+1" after a zone's time. */}
            <text
              x={BARS_X1}
              y={y0 + 14}
              textAnchor="end"
              className="tf-compare-bars__time"
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {row.timeLabel}
            </text>
            {HOURS.map((h) => (
              <rect
                key={h}
                className="tf-compare-bars__pill"
                x={round1(BARS_X0 + h * pillStep + 1.2)}
                y={y}
                width={round1(pillWidth)}
                height={BARS_PILL_HEIGHT}
                rx={BARS_PILL_RX}
                fill={`url(#${gradId})`}
              />
            ))}
            <rect
              className="tf-compare-bars__outline"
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
        <text x={BARS_X0} y={everyoneY0 + 14} className="tf-compare-bars__label">
          Everyone
        </text>
        {word !== null ? (
          <text
            x={BARS_X1}
            y={everyoneY0 + 14}
            textAnchor="end"
            className="tf-compare-bars__rating"
          >
            {word}
          </text>
        ) : null}
        {HOURS.map((h) => {
          const hourRating = rows.length >= 2 ? (hourRatings[h] ?? null) : null;
          const x = BARS_X0 + h * pillStep + 1.2;
          const inset = insetPill(x, everyoneY, pillWidth, BARS_PILL_HEIGHT, 1.2);
          if (hourRating === 'best') {
            return (
              <rect
                key={h}
                className="tf-compare-bars__all-best"
                x={round1(x)}
                y={everyoneY}
                width={round1(pillWidth)}
                height={BARS_PILL_HEIGHT}
                rx={BARS_PILL_RX}
              />
            );
          }
          if (leastBadHours.has(h)) {
            return <rect key={h} className="tf-compare-bars__all-least" {...inset} height={23.6} />;
          }
          if (hourRating === 'ok') {
            return (
              <g key={h}>
                <rect className="tf-compare-bars__all-ok" {...inset} height={23.6} />
                {/* The hatch sits over the card fill and stroke-free. */}
                <rect
                  className="tf-compare-bars__all-ok-hatch"
                  {...inset}
                  height={23.6}
                  fill={`url(#${hatchId})`}
                  stroke="none"
                />
              </g>
            );
          }
          return (
            <rect
              key={h}
              className="tf-compare-bars__all-empty"
              x={round1(x)}
              y={everyoneY}
              width={round1(pillWidth)}
              height={BARS_PILL_HEIGHT}
              rx={BARS_PILL_RX}
            />
          );
        })}
        <rect
          className="tf-compare-bars__outline"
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
