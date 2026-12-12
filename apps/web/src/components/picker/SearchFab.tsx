import type { Ref } from 'react';

import { icons } from '@time-finder/ui';
import './picker.css';

/**
 * Round 56 px search button over the map (ADR-0018 item 1 & 4, round 16).
 * Shows the added-zone count badge when at least one zone is present and opens
 * the full-screen ZonePicker.
 */
export interface SearchFabProps {
  count: number;
  expanded: boolean;
  onClick: () => void;
  buttonRef?: Ref<HTMLButtonElement>;
}

export function SearchFab({ count, expanded, onClick, buttonRef }: SearchFabProps) {
  return (
    <button
      ref={buttonRef}
      type="button"
      className="tf-fab"
      aria-label={`Time zones (${String(count)} added): search and add`}
      aria-expanded={expanded}
      data-testid="search-fab"
      onClick={onClick}
    >
      <span
        className="tf-fab-icon"
        aria-hidden="true"
        // Static handoff SVG icon from @time-finder/ui (packages/ui/src/icons).
        dangerouslySetInnerHTML={{ __html: icons.search }}
      />
      {count > 0 ? (
        <span className="tf-fab-badge" aria-hidden="true" data-testid="search-fab-badge">
          {count}
        </span>
      ) : null}
    </button>
  );
}
