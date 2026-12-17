import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, MouseEvent } from 'react';

import type { SearchHit, SearchResult } from '@time-finder/geo';
import { icons } from '@time-finder/ui';
import { GLYPH_SIZE_SEARCH, ZoneGlyph } from '../chips/ZoneGlyph';
import './search.css';

/**
 * The handoff's single search box (design/handoff/README.md "Search").
 *
 * Presentational ARIA 1.2 combobox: all ranking lives in `@time-finder/geo`
 * `createZoneSearch`. ↑/↓ move the active row, Enter adds it (a multi-zone
 * country moves onto its zone sub-options instead of adding), Esc closes (in
 * inline mode it clears the box), Enter on an empty input runs `onEmptyEnter`.
 *
 * Two result modes (`mode`, default `'dropdown'`):
 * - `'dropdown'` — the final design's desktop panel: the list is absolute under
 *   the box (top 100% + 8 px) and overlays whatever sits below the panel.
 * - `'inline'` — the phone picker: the results are part of the page flow under
 *   the box and Esc clears the box instead of closing the results.
 */

export type ZoneSearchMode = 'inline' | 'dropdown';

export interface ZoneSearchProps {
  /** Search, already pinned to the chosen date. */
  search: (q: string) => SearchResult;
  onAdd: (timeZone: string, label?: string) => void;
  /** Pill size: true (default) = the handoff's 56 px box with the accent ring. */
  big?: boolean;
  /** Result presentation; see the class doc. `inline` is the legacy alias. */
  mode?: ZoneSearchMode;
  /** @deprecated Use `mode="inline"`. Kept so existing callers still compile. */
  inline?: boolean;
  placeholder: string;
  /** Local time at the chosen instant, e.g. '8:30 pm'. */
  timeFor: (timeZone: string) => string;
  /** Enter in an empty box. */
  onEmptyEnter?: () => void;
  /** Visually hidden label. */
  label?: string;
}

type SectionKey = 'codes' | 'city' | 'country';

interface Row {
  /** DOM id of this option. */
  id: string;
  hit: SearchHit;
  /** Set when the row is one zone inside an expanded country hit. */
  zone?: CountryZone;
  sub: boolean;
  section: SectionKey;
}

interface CountryZone {
  timeZone: string;
  title: string;
  subtitle: string;
  offsetMinutes?: number;
}

interface Section {
  key: SectionKey;
  label: string;
  rows: Row[];
}

const SECTION_LABELS: Record<SectionKey, string> = {
  codes: 'Time zone codes',
  city: 'Cities',
  country: 'Countries',
};

const EMPTY_RESULT: SearchResult = {
  order: 'places-first',
  groups: { codes: [], places: [] },
};

function StaticIcon({ svg }: { svg: string }) {
  return (
    <span
      aria-hidden="true"
      // Static handoff SVG icon from @time-finder/ui (packages/ui/src/icons).
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

function countrySubtitle(hit: SearchHit): string {
  const prefix = `${hit.title} · `;
  const rest = hit.subtitle.startsWith(prefix) ? hit.subtitle.slice(prefix.length) : hit.subtitle;
  // README "Search": a one-zone country reads "One zone · IST UTC+5:30".
  return rest.replace(/^1 zone\b/, 'One zone');
}

/** The zone a row stands for, or undefined when the row is only a heading. */
function rowZone(row: Row): string | undefined {
  if (row.zone !== undefined) return row.zone.timeZone;
  const hit = row.hit;
  if (hit.kind === 'country') {
    return hit.zones.length === 1 ? hit.zones[0]?.timeZone : undefined;
  }
  return hit.timeZone;
}

function rowOffset(row: Row): number | undefined {
  if (row.zone !== undefined) return row.zone.offsetMinutes;
  const hit = row.hit;
  if (hit.kind === 'country') {
    return hit.zones.length === 1 ? hit.zones[0]?.offsetMinutes : undefined;
  }
  return hit.offsetMinutes;
}

/**
 * Flatten the search result into labelled sections. Countries are listed with
 * their zones right below the heading (the prototype expands on render), so a
 * row is either a head (not addable) or a concrete zone (addable).
 */
export function buildRows(result: SearchResult, prefix: string): Row[] {
  const rows: Row[] = [];
  let n = 0;

  const add = (hit: SearchHit, section: SectionKey, zone?: CountryZone, sub = false): void => {
    rows.push({
      id: `${prefix}-opt-${String(n)}`,
      hit,
      sub,
      section,
      ...(zone === undefined ? {} : { zone }),
    });
    n += 1;
  };

  const take = (hits: SearchHit[]): void => {
    for (const hit of hits) {
      if (hit.kind === 'city') {
        add(hit, 'city');
      } else if (hit.kind === 'country') {
        add(hit, 'country');
        if (hit.zones.length > 1) {
          for (const zone of hit.zones) add(hit, 'country', zone, true);
        }
      } else {
        add(hit, 'codes');
      }
    }
  };

  if (result.order === 'codes-first') {
    take(result.groups.codes);
    take(result.groups.places);
  } else {
    take(result.groups.places);
    take(result.groups.codes);
  }
  return rows;
}

function groupRows(rows: Row[]): Section[] {
  const order: SectionKey[] = [];
  const buckets = new Map<SectionKey, Row[]>();
  for (const row of rows) {
    const list = buckets.get(row.section);
    if (list === undefined) {
      buckets.set(row.section, [row]);
      order.push(row.section);
    } else {
      list.push(row);
    }
  }
  return order
    .filter((key) => buckets.has(key))
    .map((key) => ({ key, label: SECTION_LABELS[key], rows: buckets.get(key) ?? [] }));
}

export function ZoneSearch({
  search,
  onAdd,
  big = true,
  mode,
  inline,
  placeholder,
  timeFor,
  onEmptyEnter,
  label = 'Add a time zone, city or country',
}: ZoneSearchProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const isInline = mode === 'inline' || inline === true;
  const listId = `tf-search-${uid}-listbox`;
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  const result = useMemo<SearchResult>(() => {
    if (query.trim() === '') return EMPTY_RESULT;
    try {
      return search(query);
    } catch {
      return EMPTY_RESULT;
    }
  }, [search, query]);

  const rows = useMemo(() => (open ? buildRows(result, `tf-${uid}`) : []), [open, result, uid]);
  const sections = useMemo(() => groupRows(rows), [rows]);
  const hasRows = rows.length > 0;

  useEffect(() => {
    setActive((current) => (rows.length === 0 ? 0 : Math.min(current, rows.length - 1)));
  }, [rows.length]);

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-active="true"]`);
    if (typeof el?.scrollIntoView === 'function') el.scrollIntoView({ block: 'nearest' });
  }, [active, rows.length]);

  const reset = (): void => {
    setQuery('');
    setOpen(false);
    setActive(0);
  };

  const pick = (row: Row | undefined): void => {
    if (row === undefined) return;
    const zone = rowZone(row);
    if (zone === undefined) return; // country heading: expand, never add
    const hit = row.hit;
    const chipLabel =
      row.zone?.title ??
      (hit.kind === 'city' ? hit.title : hit.kind === 'code' ? hit.code : undefined);
    onAdd(zone, chipLabel);
    reset();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Escape') {
      if (isInline) {
        if (query !== '') {
          event.preventDefault();
          reset();
        }
        return;
      }
      if (open) {
        event.preventDefault();
        setOpen(false);
      }
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      if (query.trim() === '') {
        onEmptyEnter?.();
        return;
      }
      const row = rows[active] ?? rows[0];
      if (row === undefined) return;
      if (rowZone(row) === undefined) {
        // Country heading: its zones are already listed; move onto the first.
        const next = rows.findIndex((r) => r.sub && r.hit.key === row.hit.key);
        if (next >= 0) setActive(next);
        return;
      }
      pick(row);
    }
  };

  const move = (delta: number): void => {
    if (rows.length === 0) {
      setOpen(true);
      return;
    }
    let index = active;
    for (let step = 0; step < rows.length; step += 1) {
      index = (index + delta + rows.length) % rows.length;
      const row = rows[index];
      if (row !== undefined && rowZone(row) !== undefined) break;
    }
    setActive(index);
  };

  const onInputKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      move(event.key === 'ArrowDown' ? 1 : -1);
      return;
    }
    onKeyDown(event);
  };

  const onMouseDownRow = (event: MouseEvent<HTMLDivElement>, row: Row): void => {
    // mousedown rather than click: blur would close the list first.
    event.preventDefault();
    pick(row);
  };

  const activeRow = rows[active];

  return (
    <div
      className={`tf-search${big ? ' tf-search--big' : ' tf-search--compact'}${
        isInline ? ' tf-search--inline' : ' tf-search--dropdown'
      }`}
    >
      <label className="tf-search-label" htmlFor={`tf-search-input-${uid}`}>
        {label}
      </label>
      <div className="tf-search-box">
        <span className="tf-search-icon">
          <StaticIcon svg={icons.search} />
        </span>
        <input
          id={`tf-search-input-${uid}`}
          className="tf-search-input"
          type="text"
          autoComplete="off"
          spellCheck={false}
          placeholder={placeholder}
          value={query}
          role="combobox"
          aria-expanded={open && hasRows}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={hasRows && activeRow !== undefined ? activeRow.id : undefined}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            setActive(0);
          }}
          onKeyDown={onInputKeyDown}
          onFocus={() => setOpen(true)}
          onBlur={() => {
            if (!isInline) setOpen(false);
          }}
          data-testid="zone-search-input"
        />
        {query !== '' ? (
          <button
            type="button"
            className="tf-search-clear"
            aria-label="Clear search"
            data-testid="zone-search-clear"
            onMouseDown={(event) => {
              // mousedown: the input's blur would close the list first.
              event.preventDefault();
              setQuery('');
              setOpen(false);
              setActive(0);
            }}
          >
            ×
          </button>
        ) : null}
      </div>

      {open && hasRows ? (
        <div
          ref={listRef}
          id={listId}
          className="tf-search-drop"
          role="listbox"
          aria-label="Time zone matches"
          data-testid="zone-search-listbox"
        >
          {sections.map((section) => (
            <div
              className="tf-search-group"
              role="group"
              aria-label={section.label}
              key={section.key}
            >
              <div className="tf-search-grp" role="presentation">
                {section.label}
              </div>
              {section.rows.map((row) => {
                const index = rows.indexOf(row);
                const isActive = index === active;
                const zone = rowZone(row);
                const title = row.zone?.title ?? row.hit.title;
                const subtitle =
                  row.zone?.subtitle ??
                  (row.hit.kind === 'country' ? countrySubtitle(row.hit) : row.hit.subtitle);
                // Codes, IANA zone hits and a country's zone sub-rows all get the mini globe.
                const kind =
                  row.zone !== undefined || row.hit.kind === 'code' || row.hit.kind === 'zone'
                    ? 'code'
                    : row.hit.kind;
                return (
                  <div
                    id={row.id}
                    key={row.id}
                    role="option"
                    aria-selected={isActive}
                    aria-disabled={zone === undefined}
                    className={`tf-search-opt${row.sub ? ' tf-search-opt--sub' : ''}`}
                    data-active={isActive ? 'true' : 'false'}
                    data-testid={`zone-option-${String(index)}`}
                    onMouseEnter={() => setActive(index)}
                    onMouseDown={(event) => onMouseDownRow(event, row)}
                  >
                    {kind === 'code' ? (
                      // The chip's mini-globe with this zone's slice lit (prototype zoneGlyph).
                      <ZoneGlyph
                        offsetMinutes={rowOffset(row) ?? 0}
                        size={GLYPH_SIZE_SEARCH}
                        color="var(--tf-accent)"
                      />
                    ) : (
                      <span className="tf-search-kind">
                        {kind === 'city' ? (
                          <StaticIcon svg={icons.city} />
                        ) : (
                          <StaticIcon svg={icons.country} />
                        )}
                      </span>
                    )}
                    <span className="tf-search-text">
                      <span className="tf-search-t1">{title}</span>
                      <span className="tf-search-t2">{subtitle}</span>
                    </span>
                    {zone === undefined ? null : (
                      <span className="tf-search-time">{timeFor(zone)}</span>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      ) : null}

      {open && !hasRows && query.trim() !== '' ? (
        <div className="tf-search-drop" data-testid="zone-search-empty">
          <p className="tf-search-empty">
            No match for “{query.trim()}”. Try a city, a country, a code like CET, or an offset like
            +5:30.
          </p>
        </div>
      ) : null}
    </div>
  );
}
