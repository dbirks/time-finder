import { useEffect, useState, type ReactNode } from 'react';

import type { TzProvider } from '@time-finder/timezones';
import type { ZoneChipItem } from '../components/chips/ZoneChips';
import { ZoneTray } from '../components/chips/ZoneTray';
import { TimeDial } from '../components/dial/TimeDial';
import { PolarMap, type MapAdded, type MapSlice } from '../components/map/PolarMap';
import type { ZoneNamesService } from '../model/types';

function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia(query).matches,
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const mql = window.matchMedia(query);
    setMatches(mql.matches);
    const onChange = (event: MediaQueryListEvent) => setMatches(event.matches);
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    }
    return undefined;
  }, [query]);

  return matches;
}

export interface LandingProps {
  searchBox: ReactNode;
  chips: readonly ZoneChipItem[];
  onRemoveZone: (id: string) => void;
  /** Tray "Clear all": App captures the list for the Undo toast. */
  onClearAll: () => void;
  onLineUp: () => void;
  instantMs: number;
  mapSlices: MapSlice[];
  mapAdded: MapAdded[];
  night: 'faint' | 'off';
  onMapPick: (offsetMinutes: number) => void;
  mapLabel: string;
  dialNowMs: number;
  dialOffsetMinutes: number | null;
  onDialChange: (offsetMinutes: number | null) => void;
  dialZone: string;
  provider: TzProvider;
  zoneNames: ZoneNamesService;
}

/** The dock button says what is missing until two zones are in (round 10). */
function lineUpLabel(zoneCount: number): string {
  if (zoneCount >= 2) return 'Find a time →';
  return zoneCount === 1 ? 'Add one more zone' : 'Add two or more zones';
}

/**
 * Round-10 start screen (design/handoff/README.md "Product flow" item 1):
 * one screen that fits the viewport and never scrolls. Title (desktop only),
 * the 56 px search, the map filling the space left between them and the
 * bottom dock (zone tray + Find a time). The status line under the map is
 * drawn by PolarMap itself in a fixed-height row.
 */
export function Landing({
  searchBox,
  chips,
  onRemoveZone,
  onClearAll,
  onLineUp,
  instantMs,
  mapSlices,
  mapAdded,
  night,
  onMapPick,
  mapLabel,
  dialNowMs,
  dialOffsetMinutes,
  onDialChange,
  dialZone,
  provider,
  zoneNames,
}: LandingProps) {
  const isPhone = useMediaQuery('(max-width: 699px)');

  return (
    <main className="tf-landing">
      <section className="tf-hero">
        <h1 className={isPhone ? 'tf-sr' : undefined}>Add everyone&apos;s time zones</h1>
        <div className="tf-hero-inner">{searchBox}</div>
      </section>

      <section className="tf-hero-map" aria-label="Map">
        <PolarMap
          instantMs={instantMs}
          slices={mapSlices}
          added={mapAdded}
          night={night}
          variant="hero"
          onPick={onMapPick}
          onRemove={onRemoveZone}
          label={mapLabel}
        />
      </section>

      <div className="tf-dock" data-testid="start-dock">
        <TimeDial
          nowMs={dialNowMs}
          offsetMinutes={dialOffsetMinutes}
          onChange={onDialChange}
          zone={dialZone}
          provider={provider}
          names={zoneNames}
        />
        <ZoneTray items={chips} onRemove={onRemoveZone} onClearAll={onClearAll} />
        <button
          type="button"
          className="tf-pill-btn tf-primary tf-dock-btn"
          data-testid="line-up-btn"
          disabled={chips.length < 2}
          onClick={onLineUp}
        >
          {lineUpLabel(chips.length)}
        </button>
      </div>
    </main>
  );
}
