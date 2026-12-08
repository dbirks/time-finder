import { memo, useMemo } from 'react';

import { computeNightPaths } from '../geometry';

export interface NightLayerProps {
  instantMs: number;
  night: 'faint' | 'off';
}

export const NightLayer = memo(function NightLayer({ instantMs, night }: NightLayerProps) {
  const paths = useMemo(() => {
    if (night === 'off') return null;
    return computeNightPaths(instantMs);
  }, [instantMs, night]);

  if (!paths) return null;

  return (
    <g className="tf-map-night-group" pointerEvents="none">
      {paths.map((d, idx) => (
        <path key={idx} d={d} className={`tf-map-night tf-map-night-${idx}`} />
      ))}
    </g>
  );
});
