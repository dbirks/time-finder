import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, ReactElement } from 'react';

import { icons } from '@time-finder/ui';
import { AnswerLine } from '../components/answer/AnswerLine';
import { SkyBeads } from '../components/beads/SkyBeads';
import { BestTimes, type BestTimeItem } from '../components/best/BestTimes';
import { DateChip } from '../components/everyone/DateChip';
import { EveryoneDay, type DayZoneRow } from '../components/everyone/EveryoneDay';
import { PolarMap, type MapAdded, type MapSlice } from '../components/map/PolarMap';
import { AddToCalendar } from '../components/output/AddToCalendar';
import { SearchFab } from '../components/picker/SearchFab';
import { ZonePicker, type PickerZone, type QuickZone } from '../components/picker/ZonePicker';
import type { ZoneSearchProps } from '../components/search/ZoneSearch';
import type { AnswerLine as AnswerLineModel } from '../model/answer';
import type { HourRating } from '../model/hourRatings';
import type { LeastBadGroup, WorksWindow } from '../model/windows';
import type { BeadMarks, ZoneEntry } from '../store';
import './onescreen.css';

export interface OneScreenProps {
  /**
   * ADR-0019 item 1: the same screen at every width. `desktop` (700 px and up)
   * only changes the map chrome — the sky ring with its marker pills and the
   * anchored hover label replace the phone rim, whose 3-hour labels are an
   * opt-in setting (ADR-0020) — plus the centred
   * columns in onescreen.css. The added-zone pills read "EST 10:00a" at both
   * widths (r19-polish item 2).
   */
  desktop: boolean;
  zones: readonly ZoneEntry[];
  date: string;
  today: string;
  startMinute: number;
  lengthMinutes: number;
  nowMinute: number | null;
  beadMarks: BeadMarks;
  night: 'faint' | 'off';
  instantMs: number;
  slices: MapSlice[];
  added: MapAdded[];
  mapLabel: string;
  refCode: string;
  answer: AnswerLineModel;
  rating: 'best' | 'ok' | 'down' | null;
  windows: readonly WorksWindow[];
  hourRatings: readonly HourRating[];
  leastBad: readonly LeastBadGroup[];
  bestItems: readonly BestTimeItem[];
  hasEligible: boolean;
  dayRows: readonly DayZoneRow[];
  pickerZones: readonly PickerZone[];
  quickZones: readonly QuickZone[];
  search: ZoneSearchProps['search'];
  timeFor: ZoneSearchProps['timeFor'];
  output: {
    title: string;
    startMs: number;
    endMs: number;
    summaryText: string;
    icsText: string;
    fileName: string;
  };
  onStartChange: (startMinute: number) => void;
  onNow: () => void;
  onDateChange: (date: string) => void;
  onMapPick: (offsetMinutes: number) => void;
  onAddZone: (timeZone: string, label?: string) => void;
  onRemoveZone: (id: string) => void;
  onClearAll: () => void;
  onToast: (message: string) => void;
}

const SWIPE_OPEN_THRESHOLD_PX = 24;

function RowsIcon(): ReactElement {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M4 6h10M4 12h16M4 18h7" />
    </svg>
  );
}

/**
 * The one screen (ADR-0018, and ADR-0019 item 1 at every width): map with
 * SearchFab + status line, dock with AnswerLine + DateChip, SkyBeads, and
 * Everyone's day / Add to calendar buttons. Opens ZonePicker and EveryoneDay as
 * full-screen layers. On desktop (700 px and up) the map keeps the sky ring with
 * its marker pills and the anchored hover label, and the dock / Everyone's day
 * content sit in centred columns at most 560 px wide.
 */
export function OneScreen({
  desktop,
  zones,
  date,
  today,
  startMinute,
  lengthMinutes,
  nowMinute,
  beadMarks,
  night,
  instantMs,
  slices,
  added,
  mapLabel,
  refCode,
  answer,
  rating,
  windows,
  hourRatings,
  leastBad,
  bestItems,
  hasEligible,
  dayRows,
  pickerZones,
  quickZones,
  search,
  timeFor,
  output,
  onStartChange,
  onNow,
  onDateChange,
  onMapPick,
  onAddZone,
  onRemoveZone,
  onClearAll,
  onToast,
}: OneScreenProps): ReactElement {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [everyoneOpen, setEveryoneOpen] = useState(false);
  const [everyoneView, setEveryoneView] = useState<'bars' | 'beads'>('bars');
  const fabRef = useRef<HTMLButtonElement | null>(null);
  const swipeRef = useRef<{ pointerId: number; startY: number } | null>(null);

  useEffect(() => {
    if (zones.length === 0) {
      setEveryoneOpen(false);
    }
  }, [zones.length]);

  useEffect(() => {
    if (everyoneOpen) {
      swipeRef.current = null;
      return undefined;
    }

    const handlePointerUp = (event: globalThis.PointerEvent): void => {
      const swipe = swipeRef.current;
      if (!swipe) return;
      const pointerId = event.pointerId ?? 0;
      if (swipe.pointerId !== pointerId) return;
      swipeRef.current = null;
      if (swipe.startY - event.clientY > SWIPE_OPEN_THRESHOLD_PX && zones.length > 0) {
        setEveryoneOpen(true);
      }
    };

    const handlePointerCancel = (event: globalThis.PointerEvent): void => {
      const swipe = swipeRef.current;
      if (!swipe) return;
      if (swipe.pointerId === (event.pointerId ?? 0)) {
        swipeRef.current = null;
      }
    };

    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerCancel);
    return () => {
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);
    };
  }, [everyoneOpen, zones.length]);

  const handleAnswerPointerDown = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const target = event.target as HTMLElement | null;
    if (target?.closest('button, input, label, a')) return;
    swipeRef.current = {
      pointerId: event.pointerId ?? 0,
      startY: event.clientY,
    };
  };

  const beadWindows = windows.map((w) => ({
    startMinute: w.startMinute,
    lastStartMinute: w.lastStartMinute,
    rating: w.kind,
  }));

  const dateChip = <DateChip date={date} today={today} onChange={onDateChange} />;
  const answerEl = <AnswerLine line={answer} onJump={(slot) => onStartChange(slot * 15)} />;

  const renderPrimaryAction = (): ReactElement => {
    if (zones.length >= 2) {
      return (
        <AddToCalendar
          title={output.title}
          startMs={output.startMs}
          endMs={output.endMs}
          summaryText={output.summaryText}
          icsText={output.icsText}
          fileName={output.fileName}
          onToast={onToast}
        />
      );
    }
    return (
      <button
        type="button"
        className="tf-go tf-go--primary"
        data-testid="add-zones-btn"
        onClick={() => setPickerOpen(true)}
      >
        <span
          className="tf-icon-inline"
          aria-hidden="true"
          // Static handoff SVG icon from @time-finder/ui
          dangerouslySetInnerHTML={{ __html: icons.search }}
        />
        <span>{zones.length === 0 ? 'Add time zones' : 'Add another zone'}</span>
      </button>
    );
  };

  return (
    <main
      className={`tf-onescreen${desktop ? ' tf-onescreen--wide' : ''}`}
      data-testid="one-screen"
    >
      <h1 className="tf-sr">Time Finder</h1>

      <section className="tf-os-pick" aria-label="Time zone map">
        <SearchFab
          count={zones.length}
          expanded={pickerOpen}
          buttonRef={fabRef}
          onClick={() => setPickerOpen(true)}
        />
        <section className="tf-hero-map" aria-label="Map">
          <PolarMap
            instantMs={instantMs}
            slices={slices}
            added={added}
            night={night}
            variant="hero"
            timedBadges
            {...(desktop
              ? {}
              : {
                  phone: true,
                  idleStatus: 'Tap or drag on the map to add or remove zones.',
                })}
            onPick={onMapPick}
            onRemove={onRemoveZone}
            label={mapLabel}
          />
        </section>
      </section>

      <section className="tf-dock2" aria-label="Pick a time">
        <div
          className="tf-dock2-top"
          data-testid="dock-answer-row"
          onPointerDown={handleAnswerPointerDown}
        >
          {answerEl}
          {dateChip}
        </div>

        <div className="tf-dock2-beads">
          <SkyBeads
            startMinute={startMinute}
            lengthMinutes={lengthMinutes}
            nowMinute={nowMinute}
            zoneCode={refCode}
            rating={rating}
            windows={beadWindows}
            hourRatings={hourRatings}
            marks={beadMarks}
            onChange={onStartChange}
            onNow={onNow}
          />
        </div>

        <div className="tf-dock2-btns">
          {zones.length >= 1 ? (
            <button
              type="button"
              className="tf-go tf-go--ghost"
              aria-expanded={everyoneOpen}
              data-testid="everyone-day-btn"
              onClick={() => setEveryoneOpen(true)}
            >
              <RowsIcon />
              <span>Everyone&apos;s day</span>
            </button>
          ) : null}
          {renderPrimaryAction()}
        </div>
      </section>

      <ZonePicker
        open={pickerOpen}
        zones={pickerZones}
        quick={quickZones}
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

      <EveryoneDay
        open={everyoneOpen}
        rows={dayRows}
        hourRatings={hourRatings}
        rating={rating}
        refLabel={`${refCode} day`}
        startMinute={startMinute}
        lengthMinutes={lengthMinutes}
        view={everyoneView}
        onView={setEveryoneView}
        onChange={onStartChange}
        answer={answerEl}
        dateChip={dateChip}
        onClose={() => setEveryoneOpen(false)}
      >
        {zones.length >= 2 ? (
          <BestTimes
            items={bestItems}
            hasEligible={hasEligible}
            selectedStartMinute={startMinute}
            onSelect={onStartChange}
            windows={windows}
            leastBad={leastBad}
            snapMinutes={everyoneView === 'bars' ? 60 : 15}
          />
        ) : (
          <p className="tf-fullday-empty">Add another zone to see when it works for everyone.</p>
        )}
        {renderPrimaryAction()}
      </EveryoneDay>
    </main>
  );
}
