import { useRef } from 'react';
import type {
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
  ReactElement,
} from 'react';

import { sky } from '@time-finder/ui';
import { formatTime, shortHour } from '../../model/format';
import {
  BEADS_BUBBLE_WIDTH_PLAIN,
  BEADS_BUBBLE_WIDTH_RATED,
  BEADS_CY,
  BEADS_NOW_CHIP_WIDTH,
  BEADS_RING_R,
  BEADS_VIEWBOX_HEIGHT,
  BEADS_VIEWBOX_HEIGHT_BRACKETS,
  BEADS_VIEWBOX_WIDTH,
  FIXED_HOUR_LABELS,
  MINUTES_PER_DAY,
  beadRadius,
  bubbleCenterX,
  clampStartMinute,
  isFixedLabelVisible,
  minuteToX,
  nearestBeadHour,
  nowChipSide,
  nowChipX,
  round1,
  shouldShowNowChip,
  snapStartMinute,
  stepStartMinute,
  xToMinute,
} from './beadsMath';
import './beads.css';

export type BeadMarks = 'brackets' | 'band' | 'dots';

export interface SkyBeadsProps {
  startMinute: number;
  lengthMinutes: number;
  nowMinute: number | null;
  zoneCode: string;
  rating: 'best' | 'ok' | 'down' | null;
  windows: readonly { startMinute: number; lastStartMinute: number; rating: 'best' | 'ok' }[];
  hourRatings: readonly ('best' | 'ok' | null)[];
  marks: BeadMarks;
  onChange: (startMinute: number) => void;
  onNow: () => void;
}

const RATING_WORD: Record<'best' | 'ok' | 'down', string> = {
  best: 'Best',
  ok: 'OK',
  down: "someone's asleep",
};

const HOURS = Array.from({ length: 24 }, (_, h) => h);
const BEAD_HOURS = Array.from({ length: 25 }, (_, h) => h);

function windowSpanX(
  startMinute: number,
  lastStartMinute: number,
  lengthMinutes: number,
): { x0: number; x1: number } {
  let x0 = minuteToX(startMinute) - 2;
  let x1 = minuteToX(Math.min(MINUTES_PER_DAY, lastStartMinute + lengthMinutes)) + 2;
  if (x1 - x0 < 28) {
    const centre = (x0 + x1) / 2;
    x0 = centre - 14;
    x1 = centre + 14;
  }
  return { x0, x1 };
}

export function SkyBeads(props: SkyBeadsProps): ReactElement {
  const {
    startMinute,
    lengthMinutes = 30,
    nowMinute,
    zoneCode,
    rating,
    windows,
    hourRatings,
    marks,
    onChange,
    onNow,
  } = props;

  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<{ pointerId: number; lastEmitted: number } | null>(null);

  const start = clampStartMinute(startMinute, lengthMinutes);
  const maxStart = Math.max(0, MINUTES_PER_DAY - Math.max(0, lengthMinutes));
  const rated = rating !== null;
  const viewBoxHeight =
    rated && marks === 'brackets' ? BEADS_VIEWBOX_HEIGHT_BRACKETS : BEADS_VIEWBOX_HEIGHT;
  const labelY = rated && marks === 'brackets' ? 101 : 85;

  const nearHour = nearestBeadHour(start);
  const timeText = formatTime({ hour: Math.floor(start / 60), minute: start % 60 });
  const valueText = `${timeText} ${zoneCode}`;
  const bubbleText = rating !== null ? `${valueText} \u00b7 ${RATING_WORD[rating]}` : valueText;

  const showNow = shouldShowNowChip(start, nowMinute, lengthMinutes);
  const nowSide = nowChipSide(start);
  const bubbleWidth = rated ? BEADS_BUBBLE_WIDTH_RATED : BEADS_BUBBLE_WIDTH_PLAIN;
  const bubbleCx = round1(bubbleCenterX({ startMinute: start, rated, showNow, nowSide }));
  const ratingVariant = rating ?? 'plain';

  const minuteAt = (clientX: number): number | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width === 0) return null;
    const svgX = ((clientX - rect.left) * BEADS_VIEWBOX_WIDTH) / rect.width;
    return snapStartMinute(xToMinute(svgX), lengthMinutes);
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
    const next = stepStartMinute(start, e.key, e.shiftKey, lengthMinutes);
    if (next === null) return;
    e.preventDefault();
    if (next !== start) {
      onChange(next);
    }
  };

  const handleNowPointerDown = (e: ReactPointerEvent<SVGGElement>): void => {
    e.stopPropagation();
  };

  const handleNowClick = (e: React.MouseEvent<SVGGElement>): void => {
    e.stopPropagation();
    onNow();
  };

  const clampedNow =
    nowMinute !== null && Number.isFinite(nowMinute)
      ? Math.max(0, Math.min(MINUTES_PER_DAY, nowMinute))
      : null;

  return (
    <div className="tf-beads">
      <svg
        ref={svgRef}
        className="tf-beads__svg"
        viewBox={`0 0 ${BEADS_VIEWBOX_WIDTH} ${viewBoxHeight}`}
        tabIndex={0}
        role="slider"
        aria-label={`Meeting time, midnight to midnight ${zoneCode}`}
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
        {rated && marks === 'dots'
          ? HOURS.map((h) => {
              const hourRating = hourRatings[h] ?? null;
              if (hourRating === null) return null;
              const cx = round1(minuteToX(h * 60 + 30));
              if (hourRating === 'best') {
                return (
                  <circle
                    key={`dot-${h}`}
                    className="tf-beads__dot tf-beads__dot--best"
                    cx={cx}
                    cy={68}
                    r={3.8}
                  />
                );
              }
              return (
                <circle
                  key={`dot-${h}`}
                  className="tf-beads__dot tf-beads__dot--ok"
                  cx={cx}
                  cy={68}
                  r={3.2}
                />
              );
            })
          : null}

        {rated && marks !== 'dots'
          ? windows.map((w, idx) => {
              const { x0, x1 } = windowSpanX(w.startMinute, w.lastStartMinute, lengthMinutes);
              const isBest = w.rating === 'best';
              if (marks === 'band') {
                return (
                  <rect
                    key={`win-${idx}-${w.startMinute}`}
                    className={`tf-beads__band tf-beads__band--${w.rating}`}
                    x={round1(x0 - 8)}
                    y={35}
                    width={round1(x1 - x0 + 16)}
                    height={30}
                    rx={15}
                    strokeDasharray={isBest ? undefined : '4 3'}
                  />
                );
              }
              return (
                <g key={`win-${idx}-${w.startMinute}`} className="tf-beads__bracket-group">
                  <path
                    className={`tf-beads__bracket tf-beads__bracket--${w.rating}`}
                    d={`M${round1(x0)} 64v6h${round1(x1 - x0)}v-6`}
                    strokeDasharray={isBest ? undefined : '4 3'}
                  />
                  <text
                    className="tf-beads__bracket-text"
                    x={round1((x0 + x1) / 2)}
                    y={84}
                    textAnchor="middle"
                  >
                    {isBest ? 'Best' : 'OK'}
                  </text>
                </g>
              );
            })
          : null}

        {BEAD_HOURS.map((h) => {
          const distanceHours = Math.abs(h * 60 - start) / 60;
          const r = round1(beadRadius(distanceHours));
          return (
            <circle
              key={h}
              className="tf-beads__bead"
              cx={round1(minuteToX(h * 60))}
              cy={BEADS_CY}
              r={r}
              fill={sky(h % 24)}
            />
          );
        })}

        {FIXED_HOUR_LABELS.map(({ hour, text }) =>
          isFixedLabelVisible(hour, start) ? (
            <text
              key={`fixed-${hour}`}
              className="tf-beads__label"
              x={round1(minuteToX(hour * 60))}
              y={labelY}
              textAnchor="middle"
            >
              {text}
            </text>
          ) : null,
        )}

        <text
          className="tf-beads__label--strong"
          x={round1(minuteToX(nearHour * 60))}
          y={labelY}
          textAnchor="middle"
        >
          {nearHour === 12 ? 'noon' : shortHour(nearHour % 24)}
        </text>

        {clampedNow !== null ? (
          <path
            className="tf-beads__now-tri"
            d={`M${round1(minuteToX(clampedNow) - 5)} 31h10l-5 6z`}
          />
        ) : null}

        <circle
          className="tf-beads__ring"
          cx={round1(minuteToX(start))}
          cy={BEADS_CY}
          r={BEADS_RING_R}
        />

        <rect
          className={`tf-beads__bubble-bg tf-beads__bubble-bg--${ratingVariant}`}
          x={round1(bubbleCx - bubbleWidth / 2)}
          y={1}
          width={bubbleWidth}
          height={28}
          rx={14}
        />
        <text
          className={`tf-beads__bubble-text tf-beads__bubble-text--${ratingVariant}`}
          x={bubbleCx}
          y={20}
          textAnchor="middle"
          style={{ fontVariantNumeric: 'tabular-nums' }}
        >
          {bubbleText}
        </text>

        {showNow ? (
          <g
            role="button"
            aria-label="Back to now"
            className="tf-beads__now"
            onPointerDown={handleNowPointerDown}
            onClick={handleNowClick}
          >
            <rect
              className="tf-beads__now-bg"
              x={nowChipX(nowSide)}
              y={1}
              width={BEADS_NOW_CHIP_WIDTH}
              height={28}
              rx={14}
            />
            <text
              className="tf-beads__now-text"
              x={nowChipX(nowSide) + BEADS_NOW_CHIP_WIDTH / 2}
              y={20}
              textAnchor="middle"
            >
              Now
            </text>
          </g>
        ) : null}
      </svg>
    </div>
  );
}
