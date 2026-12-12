import { useRef } from 'react';
import type {
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
  ReactElement,
} from 'react';

import { formatTime } from '../../model/format';
import {
  DAY_AXIS_LABELS,
  LANES_ROW_HEIGHT,
  LANES_TOP,
  LANES_VIEWBOX_WIDTH,
  MINUTES_PER_DAY,
  clampStartMinute,
  compactClockLabel,
  laneBeadRadius,
  lanesHeight,
  lanesMinuteToX,
  lanesXToMinute,
  round1,
  snapLanesMinute,
  stepLanesMinute,
  type DayZoneRow,
} from './dayMath';
import './everyone.css';

export interface BeadLanesProps {
  rows: readonly DayZoneRow[];
  hourRatings: readonly ('best' | 'ok' | null)[];
  refCode: string;
  startMinute: number;
  lengthMinutes: number;
  onChange: (startMinute: number) => void;
}

const HOURS = Array.from({ length: 24 }, (_, h) => h);
const BEAD_HOURS = Array.from({ length: 25 }, (_, h) => h);

/**
 * Multi-zone bead lanes for Everyone's day (ADR-0018 item 5, round 16).
 * One string of 25 sky-coloured beads per zone, an All row, and a meeting
 * frame across all rows; snaps to 15-minute steps.
 */
export function BeadLanes({
  rows,
  hourRatings,
  refCode,
  startMinute,
  lengthMinutes = 30,
  onChange,
}: BeadLanesProps): ReactElement {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<{ pointerId: number; lastEmitted: number } | null>(null);

  const start = clampStartMinute(startMinute, lengthMinutes);
  const maxStart = Math.max(0, MINUTES_PER_DAY - Math.max(0, lengthMinutes));
  const height = lanesHeight(rows.length);
  const frameLeft = lanesMinuteToX(start) - 8;
  const frameRight = lanesMinuteToX(Math.min(MINUTES_PER_DAY, start + lengthMinutes)) + 8;
  const timeText = formatTime({ hour: Math.floor(start / 60), minute: start % 60 });
  const valueText = `${timeText} ${refCode}`;
  const showRating = rows.length >= 2;

  const minuteAt = (clientX: number): number | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width === 0) return null;
    const svgX = ((clientX - rect.left) * LANES_VIEWBOX_WIDTH) / rect.width;
    return snapLanesMinute(lanesXToMinute(svgX), lengthMinutes);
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
    const next = stepLanesMinute(start, e.key, e.shiftKey, lengthMinutes);
    if (next === null) return;
    e.preventDefault();
    if (next !== start) {
      onChange(next);
    }
  };

  const allY = LANES_TOP + rows.length * LANES_ROW_HEIGHT + LANES_ROW_HEIGHT / 2;

  return (
    <svg
      ref={svgRef}
      className="tf-everyone-svg tf-everyone-lanes"
      data-testid="everyone-lanes"
      viewBox={`0 0 ${LANES_VIEWBOX_WIDTH} ${height}`}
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
      {DAY_AXIS_LABELS.map(({ hour, text }) => (
        <text
          key={`axis-${hour}`}
          className={`tf-everyone-axis${hour === 12 ? ' tf-everyone-axis--noon' : ''}`}
          x={round1(lanesMinuteToX(hour * 60))}
          y={16}
          textAnchor="middle"
        >
          {text}
        </text>
      ))}

      <rect
        className="tf-everyone-lanes__frame"
        x={round1(frameLeft)}
        y={LANES_TOP - 6}
        width={round1(frameRight - frameLeft)}
        height={round1(height - LANES_TOP + 2)}
        rx={13}
      />

      {rows.map((row, i) => {
        const y = LANES_TOP + i * LANES_ROW_HEIGHT + LANES_ROW_HEIGHT / 2;
        return (
          <g key={row.id} data-zone-lane={row.id}>
            <text x={6} y={y - 2} className="tf-everyone-lanes__code">
              {row.code}
            </text>
            <text
              x={6}
              y={y + 13}
              className="tf-everyone-lanes__time"
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {compactClockLabel(row.timeLabel)}
            </text>
            {BEAD_HOURS.map((h) => {
              const distanceHours = Math.abs(h * 60 - start) / 60;
              const r = round1(laneBeadRadius(distanceHours));
              const fill =
                row.hourColors[h * 2] ?? row.hourColors[row.hourColors.length - 1] ?? '#141B3D';
              return (
                <circle
                  key={h}
                  className="tf-everyone-lanes__bead"
                  cx={round1(lanesMinuteToX(h * 60))}
                  cy={y}
                  r={r}
                  fill={fill}
                />
              );
            })}
          </g>
        );
      })}

      <g data-all-lane="true">
        <text x={6} y={allY + 5} className="tf-everyone-lanes__code">
          All
        </text>
        {HOURS.map((h) => {
          const hourRating = showRating ? (hourRatings[h] ?? null) : null;
          const x = lanesMinuteToX(h * 60 + 30);
          if (hourRating === 'best') {
            return (
              <rect
                key={h}
                className="tf-everyone-lanes__all-best"
                x={round1(x - 5.5)}
                y={allY - 7}
                width={11}
                height={14}
                rx={5.5}
              />
            );
          }
          if (hourRating === 'ok') {
            return (
              <rect
                key={h}
                className="tf-everyone-lanes__all-ok"
                x={round1(x - 4.5)}
                y={allY - 6}
                width={9}
                height={12}
                rx={4.5}
              />
            );
          }
          return (
            <circle
              key={h}
              className="tf-everyone-lanes__all-empty"
              cx={round1(x)}
              cy={allY}
              r={2.4}
            />
          );
        })}
      </g>
    </svg>
  );
}
