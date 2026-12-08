import type { ReactNode } from 'react';

import { icons } from '@time-finder/ui';
import { DayBars, type BarRow, type BarWindow, type SlotKind } from '../components/bars/DayBars';
import { GranularityToggle } from '../components/bars/GranularityToggle';
import { useGranularity } from '../components/bars/granularity';
import { BestTimes, type BestTimeItem } from '../components/best/BestTimes';
import { ZoneChips, type ZoneChipItem } from '../components/chips/ZoneChips';
import { Controls } from '../components/controls/Controls';
import { PolarMap, type MapAdded, type MapSlice } from '../components/map/PolarMap';
import { OutputActions } from '../components/output/OutputActions';

export interface BigMapProps {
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
  onBiggerTimeline: () => void;
  onCopySummary: () => void;
  onDownloadIcs: () => void;
  onBack: () => void;
}

export function BigMap({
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
  onBiggerTimeline,
  onCopySummary,
  onDownloadIcs,
  onBack,
}: BigMapProps) {
  // Round-9 desktop toggle state (ADR-0012 R9-3), shared with the compact bars.
  const [gran, setGran] = useGranularity();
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
        <section className="tf-grow tf-bigmap-stage" aria-label="Map">
          <PolarMap
            instantMs={instantMs}
            slices={mapSlices}
            added={mapAdded}
            night={night}
            variant="big"
            phone={false}
            onPick={onMapPick}
            onRemove={onRemoveZone}
            label={mapLabel}
          />
        </section>

        <aside className="tf-side">
          <h1 className="tf-headline tf-headline--side" aria-live="polite" data-testid="headline">
            {headlineText}
          </h1>
          <BestTimes
            items={bestItems}
            hasEligible={hasEligible}
            selectedStartMinute={startMinute}
            onSelect={onStartChange}
          />
          <button
            type="button"
            className="tf-pill-btn"
            data-testid="bigger-timeline-btn"
            onClick={onBiggerTimeline}
          >
            <span
              className="tf-icon-inline"
              aria-hidden="true"
              // Static handoff SVG icon from @time-finder/ui
              dangerouslySetInnerHTML={{ __html: icons.biggerTimeline }}
            />
            Bigger timeline
          </button>
        </aside>
      </main>

      <DayBars
        rows={barRows}
        everyone={everyone}
        windows={windows}
        startSlot={Math.round(startMinute / 15)}
        durationSlots={Math.round(durationMinutes / 15)}
        onChange={(slot) => onStartChange(slot * 15)}
        compact
        axisLabels={axisLabels}
        label={sliderLabel}
        valueText={sliderValueText}
        gran={gran}
      />

      <div className="tf-bars-foot tf-bars-foot--end">
        <GranularityToggle gran={gran} onChange={setGran} />
      </div>

      <OutputActions onCopySummary={onCopySummary} onDownloadIcs={onDownloadIcs} onBack={onBack} />
    </>
  );
}
