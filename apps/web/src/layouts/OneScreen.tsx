import { useEffect, useRef, useState } from 'react';
import type { ReactElement, ReactNode } from 'react';

import { icons } from '@time-finder/ui';
import { SkyBeads } from '../components/beads/SkyBeads';
import type { BeadWindow } from '../components/beads/beadsMath';
import { BestTimes, type BestTimesProps } from '../components/best/BestTimes';
import { DateChip } from '../components/everyone/DateChip';
import type { BarsHourRating, DayZoneRow } from '../components/everyone/dayMath';
import { CompareZones } from '../components/everyone/CompareZones';
import { PolarMap, type MapAdded, type MapSlice } from '../components/map/PolarMap';
import { AddToCalendar, type AddToCalendarProps } from '../components/output/AddToCalendar';
import { SearchFab } from '../components/picker/SearchFab';
import { ZonePicker, type PickerZone } from '../components/picker/ZonePicker';
import type { ZoneSearchProps } from '../components/search/ZoneSearch';
import type { LeastBadGroup, WorksWindow } from '../model/windows';
import type { ZoneEntry } from '../store';
import { DeskPanel, type DeskPanelZone } from './DeskPanel';
import './onescreen.css';

export interface OneScreenProps {
  /**
   * ADR-0022 item 1: at 980 px and up the same state renders as the two-column
   * desktop grid (map + status + time bar on the left, the side panel on the
   * right); below it, the phone layout — at 700–979 px inside a centred
   * 430 px column (the column itself is CSS, see onescreen.css).
   */
  desktop: boolean;
  zones: readonly ZoneEntry[];
  /** IANA id of the viewer's own zone; marks the desktop chip "· your device". */
  deviceZone: string;
  date: string;
  today: string;
  startMinute: number;
  lengthMinutes: number;
  nowMinute: number | null;
  instantMs: number;
  slices: MapSlice[];
  added: MapAdded[];
  mapLabel: string;
  refCode: string;
  rating: 'best' | 'ok' | 'down' | null;
  /** Every good-start window (not just the three the list shows). */
  beadWindows: readonly BeadWindow[];
  /** Windows for the "Good times to meet" rows (at most three). */
  windows: readonly WorksWindow[];
  leastBadMinutes: readonly number[];
  hourRatings: readonly BarsHourRating[];
  leastBad: readonly LeastBadGroup[];
  bestItems: BestTimesProps['items'];
  hasEligible: boolean;
  dayRows: readonly DayZoneRow[];
  pickerZones: readonly PickerZone[];
  search: ZoneSearchProps['search'];
  timeFor: ZoneSearchProps['timeFor'];
  output: AddToCalendarProps;
  onStartChange: (startMinute: number) => void;
  /** The now marker: jump to the exact current minute. */
  onNow: () => void;
  /** Dragging the sun: the new meeting instant in epoch milliseconds. */
  onSunDrag: (instantMs: number) => void;
  onDateChange: (date: string) => void;
  onMapPick: (offsetMinutes: number) => void;
  onAddZone: (timeZone: string, label?: string) => void;
  onRemoveZone: (id: string) => void;
  onClearAll: () => void;
  /** Round 22 README "Update notice": a newer build waits in the worker. */
  updateReady?: boolean;
  /** The status line's Reload button action (`reloadToUpdate`). */
  onReload?: () => void;
}

/**
 * The one screen (ADR-0022 items 1–4 and 26). Phone layout: the map area with
 * the date chip and the search FAB, the status line under the disc, and a dock
 * with nothing but the time bar and the two buttons. Desktop: the same screen
 * in two columns, with `DeskPanel` on the right. The answer line is gone.
 */
export function OneScreen(props: OneScreenProps): ReactElement {
  const {
    desktop,
    zones,
    deviceZone,
    date,
    today,
    startMinute,
    lengthMinutes,
    nowMinute,
    instantMs,
    slices,
    added,
    mapLabel,
    refCode,
    rating,
    beadWindows,
    windows,
    leastBadMinutes,
    hourRatings,
    leastBad,
    bestItems,
    hasEligible,
    dayRows,
    pickerZones,
    search,
    timeFor,
    output,
    onStartChange,
    onNow,
    onSunDrag,
    onDateChange,
    onMapPick,
    onAddZone,
    onRemoveZone,
    onClearAll,
    updateReady,
    onReload,
  } = props;

  const [pickerOpen, setPickerOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const fabRef = useRef<HTMLButtonElement | null>(null);
  const deskSearchRef = useRef<HTMLInputElement | null>(null);

  const zoneCount = zones.length;
  const canCompare = zoneCount >= 2;

  /** Desktop has no phone overlays (README "What desktop does not have"). */
  useEffect(() => {
    if (!desktop) return;
    setPickerOpen(false);
    setCompareOpen(false);
  }, [desktop]);

  const dateChip = (variant: 'map' | 'bar'): ReactNode => (
    <DateChip date={date} today={today} onChange={onDateChange} variant={variant} />
  );

  const focusDeskSearch = (): void => {
    deskSearchRef.current?.focus();
  };

  const beads = (
    <SkyBeads
      startMinute={startMinute}
      lengthMinutes={lengthMinutes}
      nowMinute={nowMinute}
      zoneCode={refCode}
      rating={rating}
      windows={beadWindows}
      leastBadMinutes={leastBadMinutes}
      onChange={onStartChange}
      onNow={onNow}
    />
  );

  const map = (phone: boolean): ReactElement => (
    <PolarMap
      instantMs={instantMs}
      slices={slices}
      added={added}
      variant="hero"
      timedBadges
      {...(phone ? { phone: true } : {})}
      onPick={onMapPick}
      onRemove={onRemoveZone}
      onSunDrag={onSunDrag}
      label={mapLabel}
      updateReady={updateReady}
      onReload={onReload}
    />
  );

  const calendarButton: ReactNode = canCompare ? (
    <AddToCalendar {...output} />
  ) : (
    <button
      type="button"
      className="tf-go tf-go--primary"
      data-testid="add-zones-btn"
      onClick={() => (desktop ? focusDeskSearch() : setPickerOpen(true))}
    >
      <span
        className="tf-icon-inline"
        aria-hidden="true"
        // Static handoff SVG icon from @time-finder/ui
        dangerouslySetInnerHTML={{ __html: icons.search }}
      />
      <span>Add time zone</span>
    </button>
  );

  const compareButton: ReactNode = (
    <button
      type="button"
      className="tf-go tf-go--ghost"
      data-testid="compare-zones-btn"
      aria-expanded={compareOpen}
      disabled={!canCompare}
      title={canCompare ? undefined : 'Add two or more zones to compare'}
      onClick={() => setCompareOpen(true)}
    >
      <span
        className="tf-icon-inline"
        aria-hidden="true"
        // Static handoff SVG icon from @time-finder/ui (`ic.rows`)
        dangerouslySetInnerHTML={{ __html: icons.rows }}
      />
      <span>Compare time zones</span>
    </button>
  );

  const bestBag: BestTimesProps = {
    items: bestItems,
    hasEligible,
    selectedStartMinute: startMinute,
    onSelect: onStartChange,
    windows,
    leastBad,
    snapMinutes: 60,
  };

  const compareBag = {
    rows: dayRows,
    hourRatings,
    rating,
    refCode,
    startMinute,
    lengthMinutes,
    leastBad,
    onChange: onStartChange,
  };

  const deskZones: DeskPanelZone[] = pickerZones.map((zone) => ({
    id: zone.id,
    timeZone: zone.timeZone,
    code: zone.code,
    name: zone.name,
    offsetMinutes: zone.offsetMinutes,
    skyColor: zone.skyColor,
    isDevice: zone.timeZone === deviceZone,
  }));

  if (desktop) {
    return (
      <main className="tf-onescreen tf-onescreen--desk" data-testid="one-screen">
        <h1 className="tf-sr">timezone pie</h1>
        <div className="tf-dgrid">
          <section className="tf-dmain" aria-label="Map and time">
            <div className="tf-dmapwrap">
              {dateChip('map')}
              <div className="tf-hero-map">{map(false)}</div>
            </div>
            <div className="tf-dbar">{beads}</div>
          </section>
          <DeskPanel
            zones={deskZones}
            deviceZone={deviceZone}
            search={search}
            timeFor={timeFor}
            onAdd={onAddZone}
            onRemove={onRemoveZone}
            onClearAll={onClearAll}
            compare={compareBag}
            best={bestBag}
            calendar={output}
            searchInputRef={deskSearchRef}
            onFocusSearch={focusDeskSearch}
          />
        </div>
      </main>
    );
  }

  return (
    <main className="tf-onescreen" data-testid="one-screen">
      <h1 className="tf-sr">timezone pie</h1>

      <section className="tf-os-pick" aria-label="Time zone map">
        {dateChip('map')}
        <SearchFab
          count={zoneCount}
          expanded={pickerOpen}
          buttonRef={fabRef}
          onClick={() => setPickerOpen(true)}
        />
        <section className="tf-hero-map" aria-label="Map">
          {map(true)}
        </section>
      </section>

      <section className="tf-dock2" aria-label="Pick a time">
        <div className="tf-dock2-beads">{beads}</div>
        <div className="tf-dock2-btns">
          {compareButton}
          {calendarButton}
        </div>
      </section>

      <ZonePicker
        open={pickerOpen}
        zones={pickerZones}
        search={search}
        timeFor={timeFor}
        onAdd={onAddZone}
        onRemove={onRemoveZone}
        onClearAll={onClearAll}
        onClose={() => {
          setPickerOpen(false);
          fabRef.current?.focus({ preventScroll: true });
        }}
      />

      <CompareZones
        open={compareOpen}
        rows={dayRows}
        hourRatings={hourRatings}
        rating={rating}
        refCode={refCode}
        startMinute={startMinute}
        lengthMinutes={lengthMinutes}
        leastBad={leastBad}
        onChange={onStartChange}
        dateChip={dateChip('bar')}
        onClose={() => setCompareOpen(false)}
      >
        {canCompare ? (
          <BestTimes {...bestBag} variant="phone" />
        ) : (
          <p className="tf-fullday-empty">Add another zone to see when it works for everyone.</p>
        )}
        {calendarButton}
      </CompareZones>
    </main>
  );
}
