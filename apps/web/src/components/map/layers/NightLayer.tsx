import { memo, useMemo } from 'react';

import { computeNightPaths } from '../geometry';

export interface NightLayerProps {
  instantMs: number;
  night: 'faint' | 'off';
  /** ADR-0014: bands for the south-pole-centred view. */
  south?: boolean;
}

export const NightLayer = memo(function NightLayer({
  instantMs,
  night,
  south = false,
}: NightLayerProps) {
  const paths = useMemo(() => {
    if (night === 'off') return null;
    return computeNightPaths(instantMs, south);
  }, [instantMs, night, south]);

  if (!paths) return null;

  return (
    <g className="tf-map-night-group" pointerEvents="none">
      {paths.map((d, idx) => (
        <path key={idx} d={d} className={`tf-map-night tf-map-night-${idx}`} />
      ))}
    </g>
  );
});
