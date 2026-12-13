import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
  ReactElement,
} from 'react';

import { sky } from '@time-finder/ui';
import { formatTime, shortHour } from '../../model/format';
import {
  BEADS_BUBBLE_HEIGHT,
  BEADS_BUBBLE_RADIUS,
  BEADS_BUBBLE_TEXT_Y,
  BEADS_BUBBLE_Y,
  BEADS_CY,
  BEADS_LABEL_Y,
  BEADS_RING_R,
  BEADS_RING_STROKE,
  BEADS_VIEWBOX_HEIGHT,
  BEADS_VIEWBOX_WIDTH,
  BRACKET_LABEL_Y,
  FIXED_HOUR_LABELS,
  NOW_WORD_Y,
  type BeadWindow,
  beadRadius,
  bracketPath,
  buildBrackets,
  bubbleCenterX,
  bubbleVariant,
  bubbleWidth,
  bubbleWord,
  clampStartMinute,
  isFixedLabelVisible,
  maxStartMinute,
  minuteToX,
  nearestBeadHour,
  nowPointerPath,
  nowWordFaded,
  pointerMinute,
  round1,
  startMinuteFromPointer,
  stepStartMinute,
} from './beadsMath';
import './beads.css';

export interface SkyBeadsProps {
  /** Minute of the viewer's day, 0 … 1440 − lengthMinutes. */
  startMinute: number;
  /** Meeting length in minutes; caps the slider at 1440 − length. */
  lengthMinutes?: number;
  /** Minute of the viewer's day right now, or null when the date is not today. */
  nowMinute: number | null;
  /** Viewer's zone code, for the bubble and the ARIA label ('EST'). */
  zoneCode: string;
  /** Rating of the chosen start; null with fewer than two zones (not rated). */
  rating: 'best' | 'ok' | 'down' | null;
  /** Runs of good starts (every window, not just the top three). */
  windows: readonly BeadWindow[];
  /** Least-bad starts (minutes of the viewer's day); brackets when nothing works. */
  leastBadMinutes?: readonly number[];
  onChange: (startMinute: number) => void;
  /** Clicking the "now" marker. */
  onNow?: () => void;
}

const BEAD_HOURS = Array.from({ length: 25 }, (_, h) => h);

/** The marks group fades in over 0.35 s the first time the zones go 1 → 2. */
const MARKS_FADE_MS = 400;

function scheduleFrame(callback: () => void): number {
  if (typeof requestAnimationFrame === 'function') return requestAnimationFrame(callback);
  return setTimeout(callback, 16) as unknown as number;
}

function cancelFrame(handle: number): void {
  if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(handle);
  else clearTimeout(handle as unknown as ReturnType<typeof setTimeout>);
}

/** 'noon' at 12, '3p' and so on — the names the bar uses for its hour labels. */
function hourLabel(hour: number): string {
  return hour === 12 ? 'noon' : shortHour(hour);
}

/**
 * The time bar (design/handoff/README.md "The time bar", ADR-0022 item 2): a
 * 362 × 110 SVG with 25 sky beads on the viewer's day, a ball ring, a rating
 * bubble ("10:15 AM EST · Best"), hour labels, a grey "now" marker on today's
 * date, and Best / OK / Least-bad brackets under the track. Fixed height: the
 * brackets have their own band of the drawing, so the second zone never jumps
 * the layout. Pointer and keyboard input follow the README's "Input" section.
 */
export function SkyBeads(props: SkyBeadsProps): ReactElement {
  const {
    startMinute,
    lengthMinutes = 30,
    nowMinute,
    zoneCode,
    rating,
    windows,
    leastBadMinutes = [],
    onChange,
    onNow,
  } = props;

  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<{ pointerId: number; lastEmitted: number } | null>(null);
  const frameRef = useRef<number | null>(null);
  const pendingRef = useRef<number | null>(null);
  const changeRef = useRef(onChange);
  changeRef.current = onChange;

  const [marksFresh, setMarksFresh] = useState(false);
  const wasRatedRef = useRef(rating !== null);

  const start = clampStartMinute(startMinute, lengthMinutes);
  const maxStart = maxStartMinute(lengthMinutes);
  const rated = rating !== null;
  const today = nowMinute !== null && Number.isFinite(nowMinute);
  const clampedNow = today ? clampStartMinute(nowMinute ?? 0, lengthMinutes) : null;

  // The marks fade in when they first appear (1 → 2 zones), never on the
  // first draw and never again while the rating holds.
  useEffect(() => {
    const wasRated = wasRatedRef.current;
    wasRatedRef.current = rated;
    if (rated && !wasRated) {
      setMarksFresh(true);
      const timer = setTimeout(() => setMarksFresh(false), MARKS_FADE_MS);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [rated]);

  useEffect(() => {
    return () => {
      if (frameRef.current !== null) cancelFrame(frameRef.current);
      frameRef.current = null;
      pendingRef.current = null;
    };
  }, []);

  const emit = useCallback((minute: number): void => {
    const drag = dragRef.current;
    if (drag !== null && drag.lastEmitted === minute) return;
    if (drag !== null) drag.lastEmitted = minute;
    changeRef.current(minute);
  }, []);

  /** Drag redraws are batched into one change per animation frame. */
  const emitSoon = useCallback(
    (minute: number): void => {
      pendingRef.current = minute;
      if (frameRef.current !== null) return;
      frameRef.current = scheduleFrame(() => {
        frameRef.current = null;
        const pending = pendingRef.current;
        pendingRef.current = null;
        if (pending !== null) emit(pending);
      });
    },
    [emit],
  );

  const flushPending = useCallback((): void => {
    if (frameRef.current === null) return;
    cancelFrame(frameRef.current);
    frameRef.current = null;
    const pending = pendingRef.current;
    pendingRef.current = null;
    if (pending !== null) emit(pending);
  }, [emit]);

  const rawMinuteAt = (clientX: number): number | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width === 0) return null;
    const svgX = ((clientX - rect.left) * BEADS_VIEWBOX_WIDTH) / rect.width;
    return pointerMinute(svgX);
  };

  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>): void => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    flushPending();
    const pointerId = event.pointerId ?? 0;
    try {
      event.currentTarget.setPointerCapture?.(pointerId);
    } catch {
      // Ignore synthetic events in environments without pointer capture.
    }
    const raw = rawMinuteAt(event.clientX);
    dragRef.current = { pointerId, lastEmitted: start };
    if (raw !== null) {
      const next = startMinuteFromPointer(raw, { lengthMinutes, nowMinute: clampedNow });
      if (next !== start) emit(next);
    }
  };

  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>): void => {
    const drag = dragRef.current;
    if (drag === null || drag.pointerId !== (event.pointerId ?? 0)) return;
    const raw = rawMinuteAt(event.clientX);
    if (raw === null) return;
    emitSoon(startMinuteFromPointer(raw, { lengthMinutes, nowMinute: clampedNow }));
  };

  const endDrag = (event: ReactPointerEvent<SVGSVGElement>): void => {
    const drag = dragRef.current;
    if (drag === null || drag.pointerId !== (event.pointerId ?? 0)) return;
    dragRef.current = null;
    flushPending();
    try {
      const pointerId = event.pointerId ?? 0;
      if (event.currentTarget.hasPointerCapture?.(pointerId)) {
        event.currentTarget.releasePointerCapture(pointerId);
      }
    } catch {
      // Ignore synthetic events in environments without pointer capture.
    }
    svgRef.current?.focus({ preventScroll: true });
  };

  const onKeyDown = (event: ReactKeyboardEvent<SVGSVGElement>): void => {
    const next = stepStartMinute(start, event.key, event.shiftKey, lengthMinutes);
    if (next === null) return;
    event.preventDefault();
    if (next !== start) onChange(next);
  };

  const handleNowClick = (event: React.MouseEvent<SVGGElement>): void => {
    event.stopPropagation();
    onNow?.();
  };

  const nearHour = nearestBeadHour(start);
  const timeText = formatTime({ hour: Math.floor(start / 60), minute: start % 60 });
  const valueText = `${timeText} ${zoneCode}`;
  const word = bubbleWord({ rating, windows, leastBadMinutes, startMinute: start });
  const variant = bubbleVariant(rating);
  const bw = bubbleWidth(rated);
  const bubbleCx = round1(bubbleCenterX(start, rated));
  const brackets = rated ? buildBrackets(windows, leastBadMinutes) : [];
  const nowFaded = clampedNow === null ? false : nowWordFaded(start, clampedNow);

  return (
    <div className="tf-beads">
      <svg
        ref={svgRef}
        className="tf-beads__svg"
        viewBox={`0 0 ${BEADS_VIEWBOX_WIDTH} ${BEADS_VIEWBOX_HEIGHT}`}
        tabIndex={0}
        role="slider"
        aria-label={`Time bar: meeting time, midnight to midnight ${zoneCode}`}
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
        {rated ? (
          <g
            className={`tf-beads__marks${marksFresh ? ' tf-beads__marks--fresh' : ''}`}
            data-testid="beads-marks"
          >
            {brackets.map((bracket, idx) => (
              <g key={`bracket-${idx}-${round1(bracket.x0)}`} className="tf-beads__bracket-group">
                <path
                  className={`tf-beads__bracket tf-beads__bracket--${bracket.kind}`}
                  d={bracketPath(bracket)}
                  strokeWidth={bracket.kind === 'best' ? 2.4 : 2.8}
                  strokeDasharray={bracket.kind === 'best' ? undefined : '0.1 5'}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <text
                  className={`tf-beads__bracket-text tf-beads__bracket-text--${bracket.kind}`}
                  x={round1(bracket.labelX)}
                  y={BRACKET_LABEL_Y}
                  textAnchor="middle"
                >
                  {bracket.label}
                </text>
              </g>
            ))}
          </g>
        ) : null}

        {BEAD_HOURS.map((h) => {
          const distanceHours = Math.abs(h * 60 - start) / 60;
          return (
            <circle
              key={h}
              className="tf-beads__bead"
              cx={round1(minuteToX(h * 60))}
              cy={BEADS_CY}
              r={round1(beadRadius(distanceHours))}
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
              y={BEADS_LABEL_Y}
              textAnchor="middle"
            >
              {text}
            </text>
          ) : null,
        )}

        <text
          className="tf-beads__label--strong"
          x={round1(minuteToX(nearHour * 60))}
          y={BEADS_LABEL_Y}
          textAnchor="middle"
        >
          {hourLabel(nearHour % 24)}
        </text>

        {/* The now marker keeps its DOM node between redraws so the word's
            opacity transition runs; it is hidden on other dates. */}
        <g
          id="nowmk"
          className="tf-beads__now"
          role="button"
          aria-label="Now"
          data-testid="beads-now"
          visibility={today ? 'visible' : 'hidden'}
          onClick={today ? handleNowClick : undefined}
        >
          <text
            className="tf-beads__now-word"
            x={clampedNow === null ? 0 : round1(minuteToX(clampedNow))}
            y={NOW_WORD_Y}
            textAnchor="middle"
            style={{ opacity: nowFaded ? 0 : 1 }}
          >
            now
          </text>
          <path className="tf-beads__now-pointer" d={nowPointerPath(clampedNow ?? 0)} />
        </g>

        <circle
          className="tf-beads__ball"
          cx={round1(minuteToX(start))}
          cy={BEADS_CY}
          r={BEADS_RING_R}
          strokeWidth={BEADS_RING_STROKE}
        />

        <rect
          className={`tf-beads__bubble tf-beads__bubble--${variant}`}
          x={round1(bubbleCx - bw / 2)}
          y={BEADS_BUBBLE_Y}
          width={bw}
          height={BEADS_BUBBLE_HEIGHT}
          rx={BEADS_BUBBLE_RADIUS}
        />
        <text
          className={`tf-beads__bubble-text tf-beads__bubble-text--${variant}`}
          x={bubbleCx}
          y={BEADS_BUBBLE_TEXT_Y}
          textAnchor="middle"
          style={{ fontVariantNumeric: 'tabular-nums' }}
        >
          {word === null ? valueText : `${valueText} · ${word}`}
        </text>
      </svg>
    </div>
  );
}
