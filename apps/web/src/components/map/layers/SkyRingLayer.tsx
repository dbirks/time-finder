import { memo, useMemo } from 'react';

import { sky } from '@time-finder/ui';
import {
  angularDistanceDeg,
  f1,
  getStaticRingArcs,
  getStaticRingNotches,
  hourLabel,
  localHourAtLon,
  normaliseLon,
  pt,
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
    const markerLons: number[] = [];
    const markers = MARKERS.map((m) => {
      const lon = normaliseLon((m.hour - utcH) * 15);
      markerLons.push(lon);
      const [x, y] = pt(lon, RING_R + RING_WIDTH / 2 + 30, south);
      const w = 22 + m.text.length * 7.7 + (m.kind ? 28 : 0);
      const ink = m.hour === 0 || m.hour === 19 ? '#FFFFFF' : '#14223F';
      const tickA = pt(lon, RING_R - RING_WIDTH / 2 - 2, south);
      const tickB = pt(lon, RING_R + RING_WIDTH / 2 + 12, south);
      const txStart = x - w / 2 + 11;
      return {
        ...m,
        x,
        y,
        w,
        ink,
        tickX1: f1(tickA[0]),
        tickY1: f1(tickA[1]),
        tickX2: f1(tickB[0]),
        tickY2: f1(tickB[1]),
        txStart,
        fill: sky(m.hour),
      };
    });

    const hours: { key: number; x: string; y: string; label: string }[] = [];
    for (const pos of rimHourPositions(instantMs, 1)) {
      if (markerLons.some((mLon) => angularDistanceDeg(pos.lon, mLon) < 10)) continue;
      const [x, y] = pt(pos.lon, RING_R + RING_WIDTH / 2 + 22, south);
      hours.push({
        key: pos.hour,
        x: f1(x),
        y: f1(y + 5),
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
          <line
            x1={m.tickX1}
            y1={m.tickY1}
            x2={m.tickX2}
            y2={m.tickY2}
            className="tf-map-gutter-stroke"
            strokeWidth={3}
            strokeLinecap="round"
          />
          <rect
            x={f1(m.x - m.w / 2)}
            y={f1(m.y - 16)}
            width={f1(m.w)}
            height={32}
            rx={16}
            fill={m.fill}
            className="tf-map-gutter-stroke"
            strokeWidth={2}
          />
          {m.kind && (
            <g transform={`translate(${f1(m.txStart)} ${f1(m.y - 12)})`}>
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
            x={f1(m.txStart + (m.kind ? 28 : 0))}
            y={f1(m.y + 5)}
            fontSize={14}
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
          fontSize={13}
          fontWeight={700}
          className="tf-map-hour-label"
        >
          {h.label}
        </text>
      ))}
    </g>
  );
});
