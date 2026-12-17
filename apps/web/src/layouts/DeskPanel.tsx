/**
 * The desktop side panel (`aside.dside`) of design/handoff/README.md
 * "Right column: the side panel" (ADR-0022 item 1). Top to bottom: the
 * "Time zones" head row with its count badge and Clear all, the search box with
 * its dropdown, the zone chips, "Compare time zones" with the bars,
 * "Good times to meet" / "Least bad times", and the sticky Add to calendar bar.
 *
 * Self-contained and prop-driven: the layout (OneScreen / App, task fd-layout)
 * owns the state and passes everything down. The panel scrolls on its own; the
 * page never does.
 */

import { useRef } from 'react';
import type { ReactElement, RefObject } from 'react';

import { icons } from '@time-finder/ui';
import { AddToCalendar, type AddToCalendarProps } from '../components/output/AddToCalendar';
import { BestTimes, type BestTimesProps } from '../components/best/BestTimes';
import { CompareBars, type CompareBarsProps } from '../components/everyone/CompareBars';
import { ZoneGlyph, GLYPH_SIZE_CHIP } from '../components/chips/ZoneGlyph';
import { ZoneSearch, type ZoneSearchProps } from '../components/search/ZoneSearch';
import './deskpanel.css';

/** README item 2: the panel's search placeholder. */
export const DESK_SEARCH_PLACEHOLDER = 'Add another zone, city or country';

/** README item 3: shown instead of the chips while the meeting has no zone. */
export const DESK_CHIPS_EMPTY_TEXT =
  'Type a code, a city or a country, or click a slice on the map.';

/** README item 5: shown instead of "Good times to meet" with exactly one zone. */
export const DESK_BEST_EMPTY_ONE = 'Add another zone to see when it works for everyone.';

/** README item 5: shown instead of "Good times to meet" with no zone. */
export const DESK_BEST_EMPTY_NONE = 'Add two or more zones to see when it works for everyone.';

/** One chip in the panel (README item 3). */
export interface DeskPanelZone {
  /** Store id; handed back to {@link DeskPanelProps.onRemove}. */
  id: string;
  /** Canonical IANA id, e.g. `Asia/Kolkata`. */
  timeZone: string;
  /** Common code on the chosen date, e.g. `IST` (15 px 900). */
  code: string;
  /** Display name, e.g. `India Standard Time` or the city that was searched. */
  name: string;
  /** UTC offset in minutes on the chosen date; lights the mini globe's slice. */
  offsetMinutes: number;
  /** `sky()` colour of the zone's local hour at the chosen instant. */
  skyColor: string;
  /** Overrides {@link DeskPanelProps.deviceZone} for this chip. */
  isDevice?: boolean | undefined;
}

export interface DeskPanelProps {
  /** Zones in the meeting, in the order they were added (README item 3). */
  zones: readonly DeskPanelZone[];
  /**
   * IANA id of the viewer's own zone; its chip gets " · your device".
   * A chip's own `isDevice` flag wins when set.
   */
  deviceZone?: string | undefined;
  /** Catalogue search pinned to the chosen date (verbatim `ZoneSearch.search`). */
  search: ZoneSearchProps['search'];
  /** Local time at the chosen instant per zone (verbatim `ZoneSearch.timeFor`). */
  timeFor: ZoneSearchProps['timeFor'];
  /** Add a zone picked from the dropdown; `label` is the city name when searched. */
  onAdd: ZoneSearchProps['onAdd'];
  /** Remove one zone (the chip's × button, aria-label "Remove {name}"). */
  onRemove: (id: string) => void;
  /** Remove every zone (the head row's Clear all). */
  onClearAll: () => void;
  /** Everything the Compare bars need, incl. `onChange` (README item 4). */
  compare: CompareBarsProps;
  /**
   * Everything "Good times to meet" needs (README item 5). Spread verbatim onto
   * `BestTimes`, so a `variant` prop (fd-best is adding the desktop variant)
   * flows through once it exists — the panel styles the rows from deskpanel.css
   * in the meantime.
   */
  best: BestTimesProps;
  /** Everything the Add to calendar menu needs (README item 6). */
  calendar: AddToCalendarProps;
  /**
   * The panel's search input, when the layout holds the ref. Used by the sticky
   * "Add time zone" button with fewer than 2 zones; if absent the panel focuses
   * the combobox inside itself.
   */
  searchInputRef?: RefObject<HTMLInputElement | null> | undefined;
  /** Focus search; wins over {@link DeskPanelProps.searchInputRef} and the fallback. */
  onFocusSearch?: (() => void) | undefined;
  /** Accessible name of the `aside`; defaults to "Time zones". */
  label?: string | undefined;
}

/** The head row's trash icon (design/handoff/prototype `ic.trash`). */
function TrashIcon(): ReactElement {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M4 7h16M9.5 7V4.5h5V7M6.2 7l.9 12.2a2 2 0 0 0 2 1.8h5.8a2 2 0 0 0 2-1.8L17.8 7M10 11v6M14 11v6" />
    </svg>
  );
}

/** The chip's × icon (design/handoff/prototype `ic.x`, 13 px on desktop). */
function TimesIcon(): ReactElement {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

/** Static handoff SVG icon (stroke uses `currentColor`). */
function StaticIcon({ svg }: { svg: string }): ReactElement {
  return (
    <span
      className="tf-icon-inline"
      aria-hidden="true"
      // Static handoff SVG icon from @time-finder/ui (packages/ui/src/icons).
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

/**
 * The desktop side panel. See the file header for the section-by-section spec.
 */
export function DeskPanel({
  zones,
  deviceZone,
  search,
  timeFor,
  onAdd,
  onRemove,
  onClearAll,
  compare,
  best,
  calendar,
  searchInputRef,
  onFocusSearch,
  label = 'Time zones',
}: DeskPanelProps): ReactElement {
  const rootRef = useRef<HTMLElement | null>(null);
  const count = zones.length;

  const focusSearch = (): void => {
    if (onFocusSearch) {
      onFocusSearch();
      return;
    }
    if (searchInputRef?.current) {
      searchInputRef.current.focus();
      return;
    }
    rootRef.current
      ?.querySelector<HTMLInputElement>('input[role="combobox"]')
      ?.focus({ preventScroll: true });
  };

  const isDevice = (zone: DeskPanelZone): boolean =>
    zone.isDevice ?? (deviceZone !== undefined && zone.timeZone === deviceZone);

  return (
    <aside
      ref={rootRef}
      className="dside"
      aria-label={label}
      data-testid="desk-panel"
      data-zone-count={count}
    >
      <div className="dside-head">
        <h2>
          Time zones
          {count > 0 ? (
            <span className="dside-count" data-testid="desk-count">
              {count}
            </span>
          ) : null}
        </h2>
        {count > 0 ? (
          <button
            type="button"
            className="dside-clear"
            data-testid="desk-clear-all"
            onClick={() => onClearAll()}
          >
            <TrashIcon />
            <span>Clear all</span>
          </button>
        ) : null}
      </div>

      <div className="dside-search">
        <ZoneSearch
          mode="dropdown"
          search={search}
          timeFor={timeFor}
          onAdd={onAdd}
          placeholder={DESK_SEARCH_PLACEHOLDER}
        />
      </div>

      {count > 0 ? (
        <ul
          className="dside-chips"
          role="list"
          aria-label="Zones in this meeting"
          data-testid="desk-chips"
        >
          {zones.map((zone) => (
            <li key={zone.id} className="dside-chip" role="listitem" title={zone.name}>
              <ZoneGlyph
                offsetMinutes={zone.offsetMinutes}
                size={GLYPH_SIZE_CHIP}
                color={zone.skyColor}
              />
              <b className="dside-chip-code">{zone.code}</b>
              <small className="dside-chip-name">
                {zone.name}
                {isDevice(zone) ? ' · your device' : ''}
              </small>
              <button
                type="button"
                className="dside-chip-remove"
                aria-label={`Remove ${zone.name}`}
                data-testid="desk-chip-remove"
                onClick={() => onRemove(zone.id)}
              >
                <TimesIcon />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="dside-note" data-testid="desk-chips-empty">
          {DESK_CHIPS_EMPTY_TEXT}
        </p>
      )}

      <div className="dside-head">
        <h2>Compare time zones</h2>
      </div>
      {count > 0 ? (
        <div className="dside-compare" data-testid="desk-compare">
          <CompareBars {...compare} />
        </div>
      ) : null}

      {count >= 2 ? (
        <div className="dside-best" data-testid="desk-best">
          <BestTimes {...best} />
        </div>
      ) : (
        <p className="dside-note" data-testid="desk-best-empty">
          {count === 1 ? DESK_BEST_EMPTY_ONE : DESK_BEST_EMPTY_NONE}
        </p>
      )}

      <div className="dside-cal" data-testid="desk-cal">
        {count >= 2 ? (
          <AddToCalendar {...calendar} />
        ) : (
          <button
            type="button"
            className="tf-cal-btn dside-add"
            data-testid="desk-add-zone"
            onClick={focusSearch}
          >
            <StaticIcon svg={icons.search} />
            <span>Add time zone</span>
          </button>
        )}
      </div>
    </aside>
  );
}
