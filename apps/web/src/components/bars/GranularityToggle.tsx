import type { ReactElement } from 'react';

import type { Granularity } from './granularity';

export interface GranularityToggleProps {
  gran: Granularity;
  onChange: (next: Granularity) => void;
}

/**
 * Desktop "Hours | Half hours" segmented toggle (handoff round 9, ADR-0012
 * R9-3). Lives outside the day-bars card, on the hint row under it; the state
 * comes from `useGranularity` so the bars hint can follow the selection.
 */
export function GranularityToggle({ gran, onChange }: GranularityToggleProps): ReactElement {
  return (
    <div className="tf-bars__seg" role="group" aria-label="Block size">
      <button type="button" aria-pressed={gran === 'hours'} onClick={() => onChange('hours')}>
        Hours
      </button>
      <button type="button" aria-pressed={gran === 'half'} onClick={() => onChange('half')}>
        Half hours
      </button>
    </div>
  );
}
