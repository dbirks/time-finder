import { memo, useMemo } from 'react';

import { subsolarPoint } from '@time-finder/geo';
import {
  f1,
  pt,
  RIM_HOUR_FONT_SIZE,
  RIM_HOUR_R,
  rimHourPositions,
  rimHourPositionsAwayFromSun,
} from '../geometry';

export interface RimHoursLayerProps {
  instantMs: number;
  /** ADR-0014: mirror label positions for the south-pole-centred view. */
  south?: boolean;
}

const RIM_STEP_HOURS = 3;

/**
 * ADR-0017 item 2: compact 3-hour labels just outside the disc rim on the phone
 * start screen (no sky ring band). Positions follow mean solar time continuously
 * as `instantMs` changes. Labels that would land on the rim sun (RimSunLayer)
 * are hidden (round 19 fix #1).
 */
export const RimHoursLayer = memo(function RimHoursLayer({
  instantMs,
  south = false,
}: RimHoursLayerProps) {
  const items = useMemo(
    () =>
      rimHourPositionsAwayFromSun(
        rimHourPositions(instantMs, RIM_STEP_HOURS),
        subsolarPoint(instantMs).lon,
      ).map((pos) => {
        const [x, y] = pt(pos.lon, RIM_HOUR_R, south);
        return {
          hour: pos.hour,
          label: pos.label,
          x: f1(x),
          y: f1(y + RIM_HOUR_FONT_SIZE * 0.36),
        };
      }),
    [instantMs, south],
  );

  return (
    <g pointerEvents="none" className="tf-map-rim-hours">
      {items.map((item) => (
        <text
          key={item.hour}
          x={item.x}
          y={item.y}
          textAnchor="middle"
          fontSize={RIM_HOUR_FONT_SIZE}
          fontWeight={900}
          className="tf-map-hour-label tf-map-rim-hour"
        >
          {item.label}
        </text>
      ))}
    </g>
  );
});
