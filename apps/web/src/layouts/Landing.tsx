import { useEffect, useState, type ReactNode } from 'react';

import { ZoneChips, type ZoneChipItem } from '../components/chips/ZoneChips';
import { PolarMap, type MapAdded, type MapSlice } from '../components/map/PolarMap';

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
  onLineUp: () => void;
  instantMs: number;
  mapSlices: MapSlice[];
  mapAdded: MapAdded[];
  night: 'faint' | 'off';
  onMapPick: (offsetMinutes: number) => void;
  mapLabel: string;
}

export function Landing({
  searchBox,
  chips,
  onRemoveZone,
  onLineUp,
  instantMs,
  mapSlices,
  mapAdded,
  night,
  onMapPick,
  mapLabel,
}: LandingProps) {
  const isCoarse = useMediaQuery('(pointer: coarse)');
  const isPhone = useMediaQuery('(max-width: 699px)');

  return (
    <main className="tf-landing">
      <section className="tf-hero">
        <h1 className={isPhone ? 'tf-sr' : undefined}>Add everyone&apos;s time zones</h1>
        {!isPhone && (
          <p className="tf-hero-sub">
            Type a code, city or country, or {isCoarse ? 'tap' : 'click'} a slice on the map.
          </p>
        )}
        <div className="tf-hero-inner">
          {searchBox}
          <ZoneChips items={chips} onRemove={onRemoveZone} ariaLabel="Zones" />
          <div className="tf-hero-actions">
            <button
              type="button"
              className="tf-pill-btn tf-primary"
              data-testid="line-up-btn"
              disabled={chips.length < 2}
              onClick={onLineUp}
            >
              Find a time →
            </button>
            {!isPhone && (
              <span className="tf-hero-helper">
                {chips.length < 2
                  ? 'Add at least one more zone'
                  : `${chips.length} zones · or press Enter in the search box`}
              </span>
            )}
          </div>
        </div>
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
    </main>
  );
}
