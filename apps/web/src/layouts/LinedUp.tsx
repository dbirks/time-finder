import type { ReactNode, RefObject } from 'react';

import { icons } from '@time-finder/ui';
import { AnswerCard, type AnswerRating } from '../components/answer/AnswerCard';
import { DayBars, type BarRow, type SlotKind } from '../components/bars/DayBars';
import { GranularityToggle } from '../components/bars/GranularityToggle';
import { useGranularity } from '../components/bars/granularity';
import { BestTimes, type BestTimeItem } from '../components/best/BestTimes';
import { ZoneChips, type ZoneChipItem } from '../components/chips/ZoneChips';
import { PolarMap, type MapAdded, type MapSlice } from '../components/map/PolarMap';
import { AddToCalendar } from '../components/output/AddToCalendar';
import type { EveryoneTimeRow } from '../model/everyone';
import type { LeastBadGroup, WorksWindow } from '../model/windows';

export interface LinedUpOutput {
  title: string;
  startMs: number;
  endMs: number;
  summaryText: string;
  icsText: string;
  fileName: string;
}

export interface LinedUpProps {
  chips: readonly ZoneChipItem[];
  onRemoveZone: (id: string) => void;
  date: string;
  durationMinutes: number;
  startMinute: number;
  onDateChange: (date: string) => void;
  onDurationChange: (durationMinutes: number) => void;
  onStartChange: (startMinute: number) => void;
  rating: AnswerRating;
  headlineText: string;
  headlineTitle?: string | undefined;
  /** Round 11: the least-bad sub-line under the headline (nothing works). */
  headlineSub?: string | undefined;
  /** Round 13: per-zone times for the "Times for everyone ▾" popover. */
  everyoneRows?: readonly EveryoneTimeRow[] | undefined;
  dayText: string;
  barRows: BarRow[];
  everyone: SlotKind[];
  /** Round 10 "When it works" ranges for <BestTimes> (ADR-0015). */
  works: readonly WorksWindow[];
  /** Round 11 grouped "Least bad times" rows (ADR-0016 item 7). */
  leastBad: readonly LeastBadGroup[];
  axisLabels: { slot: number; text: string }[];
  sliderLabel: string;
  sliderValueText: string;
  bestItems: readonly BestTimeItem[];
  hasEligible: boolean;
  instantMs: number;
  mapSlices: MapSlice[];
  mapAdded: MapAdded[];
  night: 'faint' | 'off';
  mapLabel: string;
  isPhone?: boolean;
  onOpenMapSheet?: () => void;
  mapTriggerRef?: RefObject<HTMLButtonElement | null>;
  output: LinedUpOutput;
  onToast: (message: string) => void;
  onBack: () => void;
}

/**
 * Round-11 results layout (ADR-0016 "Product flow" item 2): answer first.
 * "‹ Zones" back row with a × on every chip, answer card (rating badge, the
 * headline with its least-bad sub-line, Date/Length, phone mini map disc),
 * day bars, "When it works", and one primary dock button: Add to calendar.
 */
export function LinedUp({
  chips,
  onRemoveZone,
  date,
  durationMinutes,
  startMinute,
  onDateChange,
  onDurationChange,
  onStartChange,
  rating,
  headlineText,
  headlineTitle,
  headlineSub,
  everyoneRows,
  dayText,
  barRows,
  everyone,
  works,
  leastBad,
  axisLabels,
  sliderLabel,
  sliderValueText,
  bestItems,
  hasEligible,
  instantMs,
  mapSlices,
  mapAdded,
  night,
  mapLabel,
  isPhone = false,
  onOpenMapSheet,
  mapTriggerRef,
  output,
  onToast,
  onBack,
}: LinedUpProps) {
  // Round-9 desktop toggle state (ADR-0012 R9-3): shared by the bars and
  // the toggle. Phone always shows hours.
  const [gran, setGran] = useGranularity();

  const miniDisc: ReactNode = isPhone ? (
    <span className="tf-mapbtn">
      <PolarMap
        instantMs={instantMs}
        slices={mapSlices}
        added={mapAdded}
        night={night}
        variant="card"
        phone
        label={mapLabel}
      />
      <button
        ref={mapTriggerRef}
        type="button"
        className="tf-mapbtn-hit"
        data-testid="phone-map-trigger"
        aria-label="Show the map"
        onClick={onOpenMapSheet}
      />
    </span>
  ) : undefined;

  return (
    <>
      <section className="tf-crumbs" aria-label="Zones">
        <button
          type="button"
          className="tf-crumbs-back"
          data-testid="zones-back-btn"
          onClick={onBack}
        >
          <span
            className="tf-icon-inline"
            aria-hidden="true"
            // Static handoff SVG icon from @time-finder/ui
            dangerouslySetInnerHTML={{ __html: icons.back }}
          />
          Zones
        </button>
        <ZoneChips
          items={chips}
          onRemove={onRemoveZone}
          ariaLabel="Zones in this meeting"
          scrollable
        />
      </section>

      <main className="tf-row">
        <section className="tf-grow" aria-label="Timeline">
          <AnswerCard
            rating={rating}
            headlineText={headlineText}
            headlineTitle={headlineTitle}
            subText={headlineSub}
            everyoneRows={everyoneRows}
            dayText={dayText}
            date={date}
            durationMinutes={durationMinutes}
            onDateChange={onDateChange}
            onDurationChange={onDurationChange}
            mapTrigger={miniDisc}
          />
          <DayBars
            rows={barRows}
            everyone={everyone}
            startSlot={Math.round(startMinute / 15)}
            durationSlots={Math.round(durationMinutes / 15)}
            onChange={(slot) => onStartChange(slot * 15)}
            axisLabels={axisLabels}
            label={sliderLabel}
            valueText={sliderValueText}
            gran={gran}
          />
          <div className="tf-bars-foot">
            <p className="tf-bars-hint">Drag the handle. Colours follow each place&apos;s sky.</p>
            {!isPhone ? <GranularityToggle gran={gran} onChange={setGran} /> : null}
          </div>
        </section>

        <aside className="tf-side">
          <BestTimes
            items={bestItems}
            hasEligible={hasEligible}
            selectedStartMinute={startMinute}
            onSelect={onStartChange}
            windows={works}
            leastBad={leastBad}
            snapMinutes={gran === 'half' ? 30 : 60}
          />
          {!isPhone ? (
            <section className="tf-card tf-map-card" aria-label="Map">
              <PolarMap
                instantMs={instantMs}
                slices={mapSlices}
                added={mapAdded}
                night={night}
                variant="card"
                phone={false}
                label={mapLabel}
              />
            </section>
          ) : null}
        </aside>
      </main>

      <div className="tf-output-row" data-testid="output-actions">
        <AddToCalendar
          title={output.title}
          startMs={output.startMs}
          endMs={output.endMs}
          summaryText={output.summaryText}
          icsText={output.icsText}
          fileName={output.fileName}
          onToast={onToast}
        />
      </div>
    </>
  );
}
