import { memo, useMemo } from 'react';

import { subsolarPoint } from '@time-finder/geo';
import { sky } from '@time-finder/ui';
import {
  angularDistanceDeg,
  f1,
  getStaticRingArcs,
  getStaticRingNotches,
  hourLabel,
  localHourAtLon,
  midRad,
  normaliseLon,
  pt,
  R,
  rimHourPositions,
  RING_R,
  RING_WIDTH,
  utcHourFromMs,
} from '../geometry';

export interface SkyRingLayerProps {
  instantMs: number;
  showLabelsAndMarkers: boolean;
  /** ADR-0014: mirror the ring for the south-pole-centred view. */
  south?: boolean;
}

const MARKERS = [
  { hour: 7, kind: 'rise' as const, text: '7 AM morning' },
  { hour: 12, kind: null, text: 'noon' },
  { hour: 19, kind: 'set' as const, text: '7 PM evening' },
  { hour: 0, kind: null, text: 'midnight' },
] as const;

/**
 * ADR-0019 item 1 (r19-polish): the ring's text is sized so that it reads at
 * ≥ 11 px on a 1440×900 desktop disc (~480 px of map) and ≥ 9 px at 1280×800
 * (~380 px). The viewBox is derived from `SKY_RING_EXTENT` below, so these are
 * the same number for every screen: 24 map units of that box.
 *
 * The pills are drawn centred on the sky band (radius `RING_R`) instead of
 * floating 45 units outside it: what they cover, they cover with the sky colour
 * of their own hour, and it buys the disc ~45 units of viewBox back.
 */
export const RING_LABEL_FONT_SIZE = 24;

/** Measured on Nunito 900: 0.52–0.58 units per character; 0.58 with slack. */
const PILL_CHAR_W = 0.58 * RING_LABEL_FONT_SIZE;
/** Pill padding, glyph block (glyph + gap) and height, in map units. */
const PILL_PAD_X = 0.55 * RING_LABEL_FONT_SIZE;
const PILL_ICON_W = 1.7 * RING_LABEL_FONT_SIZE;
const PILL_H = 2.3 * RING_LABEL_FONT_SIZE;
const PILL_STROKE = 2;
/** The sun/moon glyph is drawn in a 21.2 × 15 box and scaled with the text. */
const PILL_ICON_SCALE = (1.3 * RING_LABEL_FONT_SIZE) / 21.2;
/** Widest half-width of an hour label ('10p', '11a') and its halo. */
const HOUR_HALF_W = 1.05 * RING_LABEL_FONT_SIZE;
const HOUR_STROKE = 0.26 * RING_LABEL_FONT_SIZE;
/** Radial slack kept inside the viewBox around the outermost ink. */
const CLEARANCE = 3;
/** The rim sun (`RimSunLayer`): centre at R + 4, ray tips 31 + half a 5-unit stroke. */
const SUN_R = R + 4;
const SUN_HALF_W = 33.5;
const SUN_TIP_R = SUN_R + SUN_HALF_W;

function pillWidth(text: string, kind: 'rise' | 'set' | null): number {
  return 2 * PILL_PAD_X + text.length * PILL_CHAR_W + (kind === null ? 0 : PILL_ICON_W);
}

/** Widest marker pill, and the one that may have to step outside the sun. */
const PILL_W_MAX = Math.max(...MARKERS.map((m) => pillWidth(m.text, m.kind)));
const PILL_W_NOON = pillWidth('noon', null);
/** Radius of a pill that would otherwise sit on the rim sun, and its worst case. */
function sunPushRadius(w: number, lon: number, south: boolean): number {
  const phi = midRad(lon, south);
  const corner = (w / 2) * Math.abs(Math.cos(phi)) + (PILL_H / 2) * Math.abs(Math.sin(phi));
  return SUN_TIP_R + CLEARANCE + corner;
}
/** Only the noon marker can ever reach the sun, so the noon pill bounds this: the
 * near corner sets how far out the pill is pushed, the far corner how far the box
 * has to reach past it. */
const SUN_PUSH_CORNER_MAX = Math.hypot(PILL_W_NOON / 2, PILL_H / 2) * 2;
const SUN_PUSH_EXTENT = SUN_TIP_R + CLEARANCE + SUN_PUSH_CORNER_MAX + CLEARANCE;

/** Angular half-width (degrees) of `halfW` map units on a circle of radius `r`. */
function angularHalfDeg(halfW: number, r: number): number {
  return (Math.asin(Math.min(0.99, halfW / r)) * 180) / Math.PI;
}

/**
 * How far outside the disc the ring's ink reaches, in map units from the centre:
 * the widest marker pill on the band, the noon pill pushed clear of the sun, an
 * hour label, or the band itself. `PolarMap` turns this into the viewBox.
 */
export const SKY_RING_EXTENT = Math.max(
  RING_R + PILL_W_MAX / 2 + PILL_STROKE / 2 + CLEARANCE,
  SUN_PUSH_EXTENT,
  RING_R + HOUR_HALF_W + CLEARANCE,
  RING_R + RING_WIDTH / 2 + PILL_STROKE / 2 + CLEARANCE,
);

export const SkyRingLayer = memo(function SkyRingLayer({
  instantMs,
  showLabelsAndMarkers,
  south = false,
}: SkyRingLayerProps) {
  const utcH = utcHourFromMs(instantMs);

  const ringStrokes = useMemo(
    () =>
      getStaticRingArcs(south).map((seg) => ({
        key: seg.key,
        d: seg.d,
        stroke: sky(localHourAtLon(utcH, seg.midLon)),
      })),
    [utcH, south],
  );

  const { markerItems, hourItems } = useMemo(() => {
    if (!showLabelsAndMarkers) {
      return { markerItems: [], hourItems: [] };
    }
    const sunLon = subsolarPoint(instantMs).lon;
    const sunHalfDeg = angularHalfDeg(SUN_HALF_W, RING_R);
    const markers = MARKERS.map((m) => {
      const lon = normaliseLon((m.hour - utcH) * 15);
      const w = pillWidth(m.text, m.kind);
      // The noon pill marks the same meridian as the rim sun: it steps outside
      // the sun's reach rather than covering it (round 19 fix #1, the rule the
      // phone's rim hours follow). The other three markers sit 5 or 12 hours off
      // it, so only noon can ever need the push — which is what lets
      // SKY_RING_EXTENT bound it.
      const onSun =
        m.hour === 12 &&
        angularDistanceDeg(lon, sunLon) < angularHalfDeg(w / 2, RING_R) + sunHalfDeg + 1;
      const r = onSun ? sunPushRadius(w, lon, south) : RING_R;
      const [x, y] = pt(lon, r, south);
      const ink = m.hour === 0 || m.hour === 19 ? '#FFFFFF' : '#14223F';
      const fill = sky(m.hour);
      const boxX = x - w / 2;
      const txStart = boxX + PILL_PAD_X + (m.kind === null ? 0 : PILL_ICON_W);
      /** The glyph's own box starts 2 units in, so shift the group back by that. */
      const iconX = boxX + PILL_PAD_X - 2 * PILL_ICON_SCALE;
      const tickFrom = RING_R + RING_WIDTH / 2 + 1;
      const tickTo = r - PILL_H / 2 - 2;
      return {
        ...m,
        lon,
        w,
        r,
        x,
        y,
        ink,
        fill,
        boxX,
        txStart,
        iconX,
        /** Only a pill that stands outside the band needs a connecting tick. */
        tick:
          tickTo - tickFrom > 4
            ? {
                x1: f1(pt(lon, tickFrom, south)[0]),
                y1: f1(pt(lon, tickFrom, south)[1]),
                x2: f1(pt(lon, tickTo, south)[0]),
                y2: f1(pt(lon, tickTo, south)[1]),
              }
            : null,
      };
    });

    const hours: { key: number; x: string; y: string; label: string }[] = [];
    for (const pos of rimHourPositions(instantMs, 1)) {
      const clearOfMarkers = markers.every((m) => {
        const gap = angularHalfDeg(m.w / 2, m.r) + angularHalfDeg(HOUR_HALF_W, RING_R) + 1;
        return angularDistanceDeg(pos.lon, m.lon) >= gap;
      });
      if (!clearOfMarkers) continue;
      const [x, y] = pt(pos.lon, RING_R, south);
      hours.push({
        key: pos.hour,
        x: f1(x),
        y: f1(y + RING_LABEL_FONT_SIZE * 0.36),
        label: hourLabel(pos.hour),
      });
    }

    return { markerItems: markers, hourItems: hours };
  }, [showLabelsAndMarkers, instantMs, utcH, south]);

  return (
    <g pointerEvents="none">
      <g fill="none" strokeWidth={RING_WIDTH}>
        {ringStrokes.map((seg) => (
          <path key={seg.key} d={seg.d} stroke={seg.stroke} />
        ))}
      </g>
      <g>
        {getStaticRingNotches(south).map((n) => (
          <line
            key={n.key}
            x1={n.x1}
            y1={n.y1}
            x2={n.x2}
            y2={n.y2}
            className="tf-map-gutter-stroke"
            strokeWidth={2}
          />
        ))}
      </g>
      {markerItems.map((m) => (
        <g key={m.hour}>
          {m.tick && (
            <line
              x1={m.tick.x1}
              y1={m.tick.y1}
              x2={m.tick.x2}
              y2={m.tick.y2}
              className="tf-map-gutter-stroke"
              strokeWidth={3}
              strokeLinecap="round"
            />
          )}
          <rect
            x={f1(m.boxX)}
            y={f1(m.y - PILL_H / 2)}
            width={f1(m.w)}
            height={f1(PILL_H)}
            rx={f1(PILL_H / 2)}
            fill={m.fill}
            className="tf-map-gutter-stroke"
            strokeWidth={PILL_STROKE}
          />
          {m.kind && (
            <g
              transform={`translate(${f1(m.iconX)} ${f1(m.y - 11 * PILL_ICON_SCALE)}) scale(${f1(PILL_ICON_SCALE)})`}
            >
              <path d="M2 18.5h16" stroke={m.ink} strokeWidth={2.6} strokeLinecap="round" />
              <path d="M4.5 18.5a5.5 5.5 0 0 1 11 0z" fill={m.ink} />
              <path
                d={
                  m.kind === 'rise'
                    ? 'M20.5 3.5v7M17.8 6.2l2.7-2.7 2.7 2.7'
                    : 'M20.5 3.5v7M17.8 7.8l2.7 2.7 2.7-2.7'
                }
                fill="none"
                stroke={m.ink}
                strokeWidth={2.6}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          )}
          <text
            x={f1(m.txStart)}
            y={f1(m.y + RING_LABEL_FONT_SIZE * 0.36)}
            fontSize={RING_LABEL_FONT_SIZE}
            fontWeight={900}
            fill={m.ink}
          >
            {m.text}
          </text>
        </g>
      ))}
      {hourItems.map((h) => (
        <text
          key={h.key}
          x={h.x}
          y={h.y}
          textAnchor="middle"
          fontSize={RING_LABEL_FONT_SIZE}
          fontWeight={700}
          className="tf-map-hour-label"
          strokeWidth={f1(HOUR_STROKE)}
          paintOrder="stroke"
          style={{ stroke: 'var(--tf-map-gutter, #0d1530)' }}
        >
          {h.label}
        </text>
      ))}
    </g>
  );
});
