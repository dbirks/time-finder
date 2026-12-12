import { memo, useMemo } from 'react';

import { subsolarPoint } from '@time-finder/geo';
import { f1, pt, R, rad } from '../geometry';

export interface RimSunLayerProps {
  instantMs: number;
  /** ADR-0014: mirror position for the south-pole-centred view. */
  south?: boolean;
}

const SUN_COLOR = '#F3D27C';
const SUN_RAY_ANGLES = Array.from({ length: 8 }, (_, i) => rad(i * 45));

/**
 * Small sun on the map rim at the subsolar longitude ("where it is noon",
 * ADR-0018 item 6, round 16). Moves round the rim as `instantMs` changes;
 * the map itself never turns.
 */
export const RimSunLayer = memo(function RimSunLayer({
  instantMs,
  south = false,
}: RimSunLayerProps) {
  const sun = useMemo(() => {
    const { lon } = subsolarPoint(instantMs);
    const [sx, sy] = pt(lon, R + 4, south);
    const rays = SUN_RAY_ANGLES.map((angle, index) => ({
      key: index,
      x1: f1(sx + 23 * Math.cos(angle)),
      y1: f1(sy + 23 * Math.sin(angle)),
      x2: f1(sx + 31 * Math.cos(angle)),
      y2: f1(sy + 31 * Math.sin(angle)),
    }));
    return {
      cx: f1(sx),
      cy: f1(sy),
      lon,
      rays,
    };
  }, [instantMs, south]);

  return (
    <g pointerEvents="none" className="tf-map-rim-sun" data-subsolar-lon={sun.lon.toFixed(2)}>
      <circle
        cx={sun.cx}
        cy={sun.cy}
        r={17}
        fill={SUN_COLOR}
        strokeWidth={5}
        className="tf-map-sun-body"
      />
      {sun.rays.map((ray) => (
        <line
          key={ray.key}
          x1={ray.x1}
          y1={ray.y1}
          x2={ray.x2}
          y2={ray.y2}
          stroke={SUN_COLOR}
          strokeWidth={5}
          strokeLinecap="round"
        />
      ))}
    </g>
  );
});
