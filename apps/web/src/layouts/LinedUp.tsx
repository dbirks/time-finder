import type { ReactNode, RefObject } from 'react';

import { icons } from '@time-finder/ui';
import { DayBars, type BarRow, type BarWindow, type SlotKind } from '../components/bars/DayBars';
import { GranularityToggle } from '../components/bars/GranularityToggle';
import { useGranularity } from '../components/bars/granularity';
import { BestTimes, type BestTimeItem } from '../components/best/BestTimes';
import { ZoneChips, type ZoneChipItem } from '../components/chips/ZoneChips';
import { Controls } from '../components/controls/Controls';
import { PolarMap, type MapAdded, type MapSlice } from '../components/map/PolarMap';
import { OutputActions } from '../components/output/OutputActions';

export interface LinedUpProps {
  searchBox: ReactNode;
  chips: readonly ZoneChipItem[];
  onRemoveZone: (id: string) => void;
  date: string;
  durationMinutes: number;
  startMinute: number;
  onDateChange: (date: string) => void;
  onDurationChange: (durationMinutes: number) => void;
  onStartChange: (startMinute: number) => void;
  headlineText: string;
  barRows: BarRow[];
  everyone: SlotKind[];
  windows: BarWindow[];
  axisLabels: { slot: number; text: string }[];
  sliderLabel: string;
  sliderValueText: string;
  bestItems: readonly BestTimeItem[];
  hasEligible: boolean;
  instantMs: number;
  mapSlices: MapSlice[];
  mapAdded: MapAdded[];
  night: 'faint' | 'off';
  onMapPick: (offsetMinutes: number) => void;
  mapLabel: string;
  onBiggerMap: () => void;
  isPhone?: boolean;
  onOpenMapSheet?: () => void;
  mapTriggerRef?: RefObject<HTMLButtonElement | null>;
  onCopySummary: () => void;
  onDownloadIcs: () => void;
  onBack: () => void;
}

export function LinedUp({
  searchBox,
  chips,
  onRemoveZone,
  date,
  durationMinutes,
  startMinute,
  onDateChange,
  onDurationChange,
  onStartChange,
  headlineText,
  barRows,
  everyone,
  windows,
  axisLabels,
  sliderLabel,
  sliderValueText,
  bestItems,
  hasEligible,
  instantMs,
  mapSlices,
  mapAdded,
  night,
  onMapPick,
  mapLabel,
  onBiggerMap,
  isPhone = false,
  onOpenMapSheet,
  mapTriggerRef,
  onCopySummary,
  onDownloadIcs,
  onBack,
}: LinedUpProps) {
  // Round-9 desktop toggle state (ADR-0012 R9-3): shared by the bars, the
  // toggle and the hint line below the card. Phone always shows hours.
  const [gran, setGran] = useGranularity();
  const hintBlocks = gran === 'half' ? 'half hours' : 'hours';
  return (
    <>
      <section className="tf-zones-bar" aria-label="Zones">
        {searchBox}
        <ZoneChips
          items={chips}
          onRemove={onRemoveZone}
          ariaLabel="Zones in this meeting"
          scrollable
        />
      </section>

      <Controls
        date={date}
        durationMinutes={durationMinutes}
        startMinute={startMinute}
        onDateChange={onDateChange}
        onDurationChange={onDurationChange}
        onStartChange={onStartChange}
      />

      <main className="tf-row">
        {isPhone ? (
          <>
            <section
              className="tf-card tf-map-card tf-map-card--phone tf-map-banner"
              aria-label="Map"
            >
              <button
                ref={mapTriggerRef}
                type="button"
                className="tf-icon-btn tf-map-banner-btn"
                data-testid="phone-map-trigger"
                aria-label="Open map"
                onClick={onOpenMapSheet}
              >
                <span
                  className="tf-icon-inline"
                  aria-hidden="true"
                  // Static handoff SVG icon from @time-finder/ui
                  dangerouslySetInnerHTML={{ __html: icons.biggerMap }}
                />
              </button>
              <PolarMap
                instantMs={instantMs}
                slices={mapSlices}
                added={mapAdded}
                night={night}
                variant="banner"
                phone
                onPick={onMapPick}
                onRemove={onRemoveZone}
                label={mapLabel}
              />
            </section>

            <section className="tf-grow" aria-label="Timeline">
              <h1 className="tf-headline" aria-live="polite" data-testid="headline">
                {headlineText}
              </h1>
              <DayBars
                rows={barRows}
                everyone={everyone}
                windows={windows}
                startSlot={Math.round(startMinute / 15)}
                durationSlots={Math.round(durationMinutes / 15)}
                onChange={(slot) => onStartChange(slot * 15)}
                axisLabels={axisLabels}
                label={sliderLabel}
                valueText={sliderValueText}
                gran={gran}
              />
              <p className="tf-bars-hint">
                Drag the handle or use the arrow keys. Blocks are hours; colours follow each
                place&apos;s sky.
              </p>
            </section>

            <aside className="tf-side">
              <BestTimes
                items={bestItems}
                hasEligible={hasEligible}
                selectedStartMinute={startMinute}
                onSelect={onStartChange}
              />
            </aside>
          </>
        ) : (
          <>
            <section className="tf-grow" aria-label="Timeline">
              <h1 className="tf-headline" aria-live="polite" data-testid="headline">
                {headlineText}
              </h1>
              <DayBars
                rows={barRows}
                everyone={everyone}
                windows={windows}
                startSlot={Math.round(startMinute / 15)}
                durationSlots={Math.round(durationMinutes / 15)}
                onChange={(slot) => onStartChange(slot * 15)}
                axisLabels={axisLabels}
                label={sliderLabel}
                valueText={sliderValueText}
                gran={gran}
              />
              <div className="tf-bars-foot">
                <p className="tf-bars-hint">
                  Drag the handle or use the arrow keys. Blocks are {hintBlocks}; colours follow
                  each place&apos;s sky.
                </p>
                <GranularityToggle gran={gran} onChange={setGran} />
              </div>
            </section>

            <aside className="tf-side">
              <BestTimes
                items={bestItems}
                hasEligible={hasEligible}
                selectedStartMinute={startMinute}
                onSelect={onStartChange}
              />
              <section className="tf-card tf-map-card" aria-label="Map">
                <button
                  type="button"
                  className="tf-pill-btn tf-map-card-btn"
                  data-testid="bigger-map-btn"
                  onClick={onBiggerMap}
                >
                  <span
                    className="tf-icon-inline"
                    aria-hidden="true"
                    // Static handoff SVG icon from @time-finder/ui
                    dangerouslySetInnerHTML={{ __html: icons.biggerMap }}
                  />
                  Bigger map
                </button>
                <PolarMap
                  instantMs={instantMs}
                  slices={mapSlices}
                  added={mapAdded}
                  night={night}
                  variant="card"
                  phone={false}
                  onPick={onMapPick}
                  onRemove={onRemoveZone}
                  label={mapLabel}
                />
              </section>
            </aside>
          </>
        )}
      </main>

      <OutputActions
        onCopySummary={onCopySummary}
        onDownloadIcs={onDownloadIcs}
        onBack={onBack}
        compact={isPhone}
      />
    </>
  );
}
