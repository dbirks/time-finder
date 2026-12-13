import { memo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';

import { subsolarPoint } from '@time-finder/geo';
import {
  C,
  clientToSvg,
  f1,
  instantFromSunDrag,
  rad,
  screenAngleToLon,
  SUN_DISC_R,
  SUN_DISTANCE,
  SUN_HIT_R,
  SUN_RAY_INNER,
  SUN_RAY_OUTER,
  sunRotateDeg,
  unwrapAngle,
} from '../geometry';

/** The sun's slider value: the meeting start as a minute of the viewer's day. */
export interface SunSliderValue {
  /** 0…1439, minutes from the viewer's midnight. */
  minute: number;
  /** The same instant spoken, e.g. '10:00 AM EST' (README "Accessibility"). */
  text: string;
}

/**
 * The map's `label` already names the instant the map draws in the viewer's
 * own clock — "Map seen from above the North Pole at 10:00 AM EST. …" (README
 * "Map view") — which is the value the sun stands for. Parse it back out so the
 * sun reports exactly what the time bar reports; a label with no time in it
 * (a decorative map) yields null and the sun carries no value.
 */
export function sunSliderValue(label: string): SunSliderValue | null {
  const match = /\bat\s+(\d{1,2}):(\d{2})\s+([AP]M)\s+([^\s.]+)/i.exec(label);
  if (match === null) return null;
  const hour12 = Number(match[1]);
  const minute = Number(match[2]);
  const pm = (match[3] ?? '').toUpperCase() === 'PM';
  const code = match[4] ?? '';
  if (
    !Number.isInteger(hour12) ||
    hour12 < 1 ||
    hour12 > 12 ||
    !Number.isInteger(minute) ||
    minute < 0 ||
    minute > 59 ||
    code === ''
  ) {
    return null;
  }
  return {
    minute: minute + (hour12 % 12) * 60 + (pm ? 720 : 0),
    text: `${match[1]}:${match[2]} ${pm ? 'PM' : 'AM'} ${code}`,
  };
}

/** Minutes of day the sun's slider may take: a whole day, midnight to 23:45+.
 *  The sun wraps, so unlike the time bar it is not shortened by the length. */
export const SUN_VALUE_MIN = 0;
export const SUN_VALUE_MAX = 1439;

/** '3:00 PM' for a minute of day (0…1439), the app's short clock format. */
function clockText(minuteOfDay: number): string {
  const m = ((Math.round(minuteOfDay) % 1440) + 1440) % 1440;
  const h24 = Math.floor(m / 60);
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m % 60).padStart(2, '0')} ${h24 < 12 ? 'AM' : 'PM'}`;
}

/**
 * The fallback the sun announces when its caller gives no viewer clock: the
 * same instant in UTC, which the map always knows. A draggable sun is a slider,
 * so it must never be left without a value.
 */
export function utcSunValue(instantMs: number): SunSliderValue {
  const minute = Math.round((((instantMs / 60_000) % 1440) + 1440) % 1440);
  return { minute, text: `${clockText(minute)} UTC` };
}

export interface RimSunLayerProps {
  instantMs: number;
  /** ADR-0014: mirror position for the south-pole-centred view. */
  south?: boolean;
  /**
   * Slider value to announce (README "Accessibility": the sun is a slider with
   * live aria-valuetext). Absent when the caller has no viewer clock to name.
   */
  value?: SunSliderValue | null | undefined;
  /**
   * Final design (README "The sun"): while the sun is dragged round the rim,
   * called with the new meeting start in epoch milliseconds (snapped to the
   * 15-minute grid). Without it the sun is decorative and not grabbable.
   */
  onSunDrag?: ((instantMs: number) => void) | undefined;
}

const SUN_COLOR = '#F3D27C';

/**
 * The sun is drawn once at longitude 0 (straight down) at (C, C + R + 30) and
 * turned into place by the group's CSS rotation, so `transition: transform
 * .15s linear` can glide it (README "Motion"). Everything below is static.
 */
const SUN_CY = C + SUN_DISTANCE;
const SUN_RAYS = Array.from({ length: 8 }, (_, index) => {
  const angle = rad(index * 45);
  return {
    key: index,
    x1: f1(C + SUN_RAY_INNER * Math.cos(angle)),
    y1: f1(SUN_CY + SUN_RAY_INNER * Math.sin(angle)),
    x2: f1(C + SUN_RAY_OUTER * Math.cos(angle)),
    y2: f1(SUN_CY + SUN_RAY_OUTER * Math.sin(angle)),
  };
});

/**
 * The sun on the rim, just outside it (final design item 9): disc r 13 at
 * R + 30, eight short rays 18→24, a transparent r 34 hit circle. Sits at the
 * subsolar longitude — where it is noon — and can be dragged round the rim to
 * change the meeting time. The group is kept between redraws so the CSS
 * transition runs; the angle is unwrapped to the short way round.
 */
export const RimSunLayer = memo(function RimSunLayer({
  instantMs,
  south = false,
  onSunDrag,
  value = null,
}: RimSunLayerProps) {
  const sunLon = subsolarPoint(instantMs).lon;

  /** Continuous rotation, unwrapped across ±180 so the transition turns the short way. */
  const angleRef = useRef<number | null>(null);
  const target = sunRotateDeg(sunLon, south);
  const angle = angleRef.current === null ? target : unwrapAngle(angleRef.current, target);
  angleRef.current = angle;

  const [dragging, setDragging] = useState(false);
  const draggable = onSunDrag !== undefined;
  /** The value announced: the viewer's clock when the map knows it, else UTC. */
  const announced = value ?? utcSunValue(instantMs);
  const dragRef = useRef<{ pointerId: number } | null>(null);
  /** The instant the last drag step started from; re-anchored by every emit. */
  const lastMsRef = useRef(instantMs);
  if (dragRef.current === null) lastMsRef.current = instantMs;

  const emitFor = (event: ReactPointerEvent<SVGGElement>): void => {
    if (onSunDrag === undefined) return;
    const svg = event.currentTarget.ownerSVGElement;
    if (svg === null) return;
    const point = clientToSvg(svg, event.clientX, event.clientY);
    if (point === null) return;
    const pointerLon = screenAngleToLon(point[0] - C, point[1] - C, south);
    const baseMs = lastMsRef.current;
    const nextMs = instantFromSunDrag(baseMs, subsolarPoint(baseMs).lon, pointerLon);
    if (nextMs === baseMs) return;
    lastMsRef.current = nextMs;
    onSunDrag(nextMs);
  };

  const handlePointerDown = (event: ReactPointerEvent<SVGGElement>): void => {
    if (onSunDrag === undefined || dragRef.current !== null) return;
    // The sun sits above the map: its press must not start a slice probe.
    event.preventDefault();
    event.stopPropagation();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Capture is a nicety; the move/up handlers still work without it.
    }
    dragRef.current = { pointerId: event.pointerId };
    lastMsRef.current = instantMs;
    setDragging(true);
    emitFor(event);
  };

  const handlePointerMove = (event: ReactPointerEvent<SVGGElement>): void => {
    const drag = dragRef.current;
    if (drag === null || event.pointerId !== drag.pointerId) return;
    emitFor(event);
  };

  const endDrag = (event: ReactPointerEvent<SVGGElement>): void => {
    if (dragRef.current === null || event.pointerId !== dragRef.current.pointerId) return;
    dragRef.current = null;
    setDragging(false);
  };

  return (
    <g
      className={`tf-map-rim-sun${dragging ? ' dragging' : ''}`}
      style={{ transform: `rotate(${f1(angle)}deg)` }}
      data-subsolar-lon={sunLon.toFixed(2)}
      pointerEvents={draggable ? undefined : 'none'}
      role={draggable ? 'slider' : undefined}
      aria-label={draggable ? 'Drag the sun to change the time' : undefined}
      aria-valuemin={draggable ? SUN_VALUE_MIN : undefined}
      aria-valuemax={draggable ? SUN_VALUE_MAX : undefined}
      aria-valuenow={draggable ? announced.minute : undefined}
      aria-valuetext={draggable ? announced.text : undefined}
      onPointerDown={draggable ? handlePointerDown : undefined}
      onPointerMove={draggable ? handlePointerMove : undefined}
      onPointerUp={draggable ? endDrag : undefined}
      onPointerCancel={draggable ? endDrag : undefined}
    >
      <circle cx={C} cy={SUN_CY} r={SUN_HIT_R} fill="transparent" />
      <circle
        className="tf-map-sun-body"
        cx={C}
        cy={SUN_CY}
        r={SUN_DISC_R}
        fill={SUN_COLOR}
        strokeWidth={4}
      />
      {SUN_RAYS.map((ray) => (
        <line
          key={ray.key}
          x1={ray.x1}
          y1={ray.y1}
          x2={ray.x2}
          y2={ray.y2}
          stroke={SUN_COLOR}
          strokeWidth={4}
          strokeLinecap="round"
        />
      ))}
    </g>
  );
});
