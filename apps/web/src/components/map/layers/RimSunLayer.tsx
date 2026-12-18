import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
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
  /** The same instant spoken, e.g. '10:00 am EST' (README "Accessibility", ADR-0024). */
  text: string;
}

/**
 * The map's `label` already names the instant the map draws in the viewer's
 * own clock — "Map seen from above the North Pole at 10:00 am EST. …" (README
 * "Map view", ADR-0024) — which is the value the sun stands for. Parse it back
 * out so the sun reports exactly what the time bar reports; a label with no
 * time in it (a decorative map) yields null and the sun carries no value. The
 * marker is accepted in either case and spoken in lower case.
 */
export function sunSliderValue(label: string): SunSliderValue | null {
  const match = /\bat\s+(\d{1,2}):(\d{2})\s+([ap]m)\s+([^\s.]+)/i.exec(label);
  if (match === null) return null;
  const hour12 = Number(match[1]);
  const minute = Number(match[2]);
  const pm = (match[3] ?? '').toLowerCase() === 'pm';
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
    text: `${match[1]}:${match[2]} ${pm ? 'pm' : 'am'} ${code}`,
  };
}

/** Minutes of day the sun's slider may take: a whole day, midnight to 23:45+.
 *  The sun wraps, so unlike the time bar it is not shortened by the length. */
export const SUN_VALUE_MIN = 0;
export const SUN_VALUE_MAX = 1439;

/** '3:00 pm' for a minute of day (0…1439), the app's short clock format (ADR-0024). */
function clockText(minuteOfDay: number): string {
  const m = ((Math.round(minuteOfDay) % 1440) + 1440) % 1440;
  const h24 = Math.floor(m / 60);
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m % 60).padStart(2, '0')} ${h24 < 12 ? 'am' : 'pm'}`;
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

/** Follower: one e-fold of the remaining angle in 60 ms, frame-rate independent. */
export const SUN_FOLLOW_TIME_CONSTANT_MS = 60;
/** The follower stops once it is within this many degrees of the target. */
export const SUN_FOLLOW_STOP_DEG = 0.05;

/**
 * The sun is drawn once at longitude 0 (straight down) at (C, C + R + 30) and
 * rotated by its follower's current angle, written as the SVG `transform`
 * attribute (not a CSS transform: WebKit resolves `transform-box: view-box`
 * percentages without the viewBox offset). There is no CSS transition: the
 * follower always starts from the angle that is drawn now, so a reversal
 * or a drag begun mid-glide is continuous.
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

function prefersReducedMotion(): boolean {
  const matchMedia = (globalThis as { matchMedia?: (query: string) => { matches: boolean } })
    .matchMedia;
  if (typeof matchMedia !== 'function') return false;
  return matchMedia.call(globalThis, '(prefers-reduced-motion: reduce)').matches === true;
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(prefersReducedMotion);
  useEffect(() => {
    const matchMedia = (globalThis as { matchMedia?: (query: string) => MediaQueryList })
      .matchMedia;
    if (typeof matchMedia !== 'function') return undefined;
    const query = matchMedia.call(globalThis, '(prefers-reduced-motion: reduce)');
    if (
      typeof query.addEventListener !== 'function' ||
      typeof query.removeEventListener !== 'function'
    ) {
      return undefined;
    }
    const onChange = (): void => setReduced(prefersReducedMotion());
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

function writeSunAngle(node: SVGGElement | null, angle: number): void {
  if (node === null) return;
  // Written imperatively from the drawn-angle ref, so React never re-renders
  // a frame and a render can never write an old target back. The rotation is
  // the SVG `transform` attribute about the centre (C, C), because iOS
  // Safari/WebKit ignores the viewBox offset for `transform-box: view-box`
  // percentage origins and clipped the sun at the top of the map.
  node.setAttribute('transform', `rotate(${angle.toFixed(2)} ${C} ${C})`);
}

/**
 * The sun on the rim, just outside it (final design item 9): disc r 13 at
 * R + 30, eight short rays 18→24, a transparent r 34 hit circle. Sits at the
 * subsolar longitude — where it is noon — and can be dragged round the rim to
 * change the meeting time. The drawn angle follows its target with a small
 * requestAnimationFrame follower (ADR-0024 item 6); the short way round is
 * kept across ±180.
 */
export const RimSunLayer = memo(function RimSunLayer({
  instantMs,
  south = false,
  onSunDrag,
  value = null,
}: RimSunLayerProps) {
  const sunLon = subsolarPoint(instantMs).lon;
  const rawTarget = sunRotateDeg(sunLon, south);

  const [dragging, setDragging] = useState(false);
  const draggable = onSunDrag !== undefined;
  /** The value announced: the viewer's clock when the map knows it, else UTC. */
  const announced = value ?? utcSunValue(instantMs);
  const dragRef = useRef<{ pointerId: number } | null>(null);
  /** The instant the last drag step started from; re-anchored by every emit. */
  const lastMsRef = useRef(instantMs);
  if (dragRef.current === null) lastMsRef.current = instantMs;

  const reduced = usePrefersReducedMotion();
  const reducedRef = useRef(reduced);
  reducedRef.current = reduced;

  /** The angle currently drawn, and the (unwrapped) angle it is heading to. */
  const angleRef = useRef<number | null>(null);
  const targetRef = useRef<number | null>(null);
  const frameRef = useRef<number | null>(null);
  const lastFrameTsRef = useRef<number | null>(null);
  const sunElRef = useRef<SVGGElement | null>(null);

  if (angleRef.current === null || targetRef.current === null) {
    angleRef.current = rawTarget;
    targetRef.current = rawTarget;
  } else if (!dragging) {
    // A new target only changes where the follower heads; the drawn angle stays.
    targetRef.current = unwrapAngle(angleRef.current, rawTarget);
  }

  const cancelFollower = (): void => {
    if (
      frameRef.current !== null &&
      typeof cancelAnimationFrame === 'function' &&
      typeof requestAnimationFrame === 'function'
    ) {
      cancelAnimationFrame(frameRef.current);
    }
    frameRef.current = null;
    lastFrameTsRef.current = null;
  };

  const tick = (timestamp: number): void => {
    frameRef.current = null;
    const drawn = angleRef.current;
    const target = targetRef.current;
    if (drawn === null || target === null) return;
    if (reducedRef.current) {
      angleRef.current = target;
      writeSunAngle(sunElRef.current, target);
      lastFrameTsRef.current = null;
      return;
    }
    const remaining = target - drawn;
    if (Math.abs(remaining) <= SUN_FOLLOW_STOP_DEG) {
      angleRef.current = target;
      writeSunAngle(sunElRef.current, target);
      lastFrameTsRef.current = null;
      return;
    }
    const previous = lastFrameTsRef.current;
    if (previous === null) {
      // The first frame only establishes the clock; motion starts next frame.
      lastFrameTsRef.current = timestamp;
      frameRef.current =
        typeof requestAnimationFrame === 'function' ? requestAnimationFrame(tick) : null;
      return;
    }
    const dt = Math.max(0, timestamp - previous);
    lastFrameTsRef.current = timestamp;
    const alpha = 1 - Math.exp(-dt / SUN_FOLLOW_TIME_CONSTANT_MS);
    const next = drawn + remaining * alpha;
    if (Math.abs(target - next) <= SUN_FOLLOW_STOP_DEG) {
      angleRef.current = target;
      writeSunAngle(sunElRef.current, target);
      lastFrameTsRef.current = null;
      return;
    }
    angleRef.current = next;
    writeSunAngle(sunElRef.current, next);
    frameRef.current =
      typeof requestAnimationFrame === 'function' ? requestAnimationFrame(tick) : null;
  };

  const requestFollower = (): void => {
    if (reducedRef.current) {
      cancelFollower();
      angleRef.current = targetRef.current;
      writeSunAngle(sunElRef.current, angleRef.current ?? rawTarget);
      return;
    }
    if (frameRef.current !== null) return;
    if (typeof requestAnimationFrame !== 'function') {
      angleRef.current = targetRef.current;
      writeSunAngle(sunElRef.current, angleRef.current ?? rawTarget);
      return;
    }
    lastFrameTsRef.current = null;
    frameRef.current = requestAnimationFrame(tick);
  };

  /** Write the latest drawn angle, never a stale one captured by this render. */
  useLayoutEffect(() => {
    if (angleRef.current === null) return;
    if (reducedRef.current) {
      cancelFollower();
      angleRef.current = targetRef.current;
      writeSunAngle(sunElRef.current, angleRef.current ?? rawTarget);
      return;
    }
    writeSunAngle(sunElRef.current, angleRef.current);
    if (targetRef.current !== null && angleRef.current !== targetRef.current) {
      requestFollower();
    }
  }, [rawTarget, dragging, reduced]);

  useEffect(
    () => () => {
      cancelFollower();
    },
    [],
  );

  const pointerLonAt = (event: ReactPointerEvent<SVGGElement>): number | null => {
    const svg = event.currentTarget.ownerSVGElement;
    if (svg === null) return null;
    const point = clientToSvg(svg, event.clientX, event.clientY);
    if (point === null) return null;
    return screenAngleToLon(point[0] - C, point[1] - C, south);
  };

  /** While dragged (not on release) aim at the finger's angle, swept smoothly. */
  const aimAtPointer = (pointerLon: number): void => {
    const rawAngle = sunRotateDeg(pointerLon, south);
    const reference = targetRef.current ?? angleRef.current;
    const nextTarget = reference === null ? rawAngle : unwrapAngle(reference, rawAngle);
    targetRef.current = nextTarget;
    if (reducedRef.current) {
      cancelFollower();
      angleRef.current = nextTarget;
      writeSunAngle(sunElRef.current, nextTarget);
    } else {
      requestFollower();
    }
  };

  const emitFor = (pointerLon: number): void => {
    if (onSunDrag === undefined) return;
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
    const lon = pointerLonAt(event);
    if (lon !== null) {
      aimAtPointer(lon);
      emitFor(lon);
    }
  };

  const handlePointerMove = (event: ReactPointerEvent<SVGGElement>): void => {
    const drag = dragRef.current;
    if (drag === null || event.pointerId !== drag.pointerId) return;
    const lon = pointerLonAt(event);
    if (lon === null) return;
    aimAtPointer(lon);
    emitFor(lon);
  };

  const endDrag = (event: ReactPointerEvent<SVGGElement>): void => {
    if (dragRef.current === null || event.pointerId !== dragRef.current.pointerId) return;
    dragRef.current = null;
    setDragging(false);
  };

  return (
    <g
      ref={(node) => {
        sunElRef.current = node;
      }}
      className={`tf-map-rim-sun${dragging ? ' dragging' : ''}`}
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
