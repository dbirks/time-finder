import { useEffect, useState } from 'react';
import type { ReactElement } from 'react';

import { DayBars, type BarRow, type BarWindow, type SlotKind } from '../components/bars/DayBars';

/**
 * Demo for `#demo-bars`: PST / EST / IST on Mon 7 Dec 2026, EST as the
 * reference zone. Offsets are hand-fixed (EST −5, PST −8, IST +5:30), so the
 * demo needs no engine; local hours are reference hour + delta.
 */

const DUR_SLOTS = 2; // 30 minutes
const D = { EST: 0, PST: -3, IST: 10.5 } as const;

function localHours(delta: number): number[] {
  return Array.from({ length: 97 }, (_, i) => i * 0.25 + delta);
}

function fmtTime(hours: number): string {
  const h24 = ((Math.floor(hours) % 24) + 24) % 24;
  const m = Math.round((hours - Math.floor(hours)) * 60);
  const ap = h24 < 12 ? 'AM' : 'PM';
  const h12 = ((h24 + 11) % 12) + 1;
  return `${h12}:${String(m).padStart(2, '0')} ${ap}`;
}

const wrapped = (h: number): number => ((h % 24) + 24) % 24;

/** Awake 07–21 for everyone (whole meeting), work 09–17 for at least one zone. */
function slotKind(startSlot: number): SlotKind {
  const ref = startSlot * 0.25;
  let preferred = false;
  for (const delta of Object.values(D)) {
    const s = wrapped(ref + delta);
    const e = s + DUR_SLOTS * 0.25;
    if (!(s >= 7 && e <= 21)) return 'none';
    if (Math.min(e, 17) - Math.max(s, 9) > 0) preferred = true;
  }
  return preferred ? 'best' : 'ok';
}

function evaluate(): { everyone: SlotKind[]; windows: BarWindow[] } {
  const everyone = Array.from({ length: 96 }, (_, i) => slotKind(i));
  const windows: BarWindow[] = [];
  let i = 0;
  while (i < everyone.length) {
    const kind = everyone[i] as SlotKind;
    if (kind !== 'best' && kind !== 'ok') {
      i += 1;
      continue;
    }
    let j = i;
    while (j + 1 < everyone.length && everyone[j + 1] === kind) j += 1;
    windows.push({ startSlot: i, endSlot: j + DUR_SLOTS, kind });
    i = j + 1;
  }
  return { everyone, windows };
}

const AXIS: { slot: number; text: string }[] = [
  { slot: 0, text: 'midnight' },
  { slot: 12, text: '3a' },
  { slot: 24, text: '6a' },
  { slot: 36, text: '9a' },
  { slot: 48, text: 'noon' },
  { slot: 60, text: '3p' },
  { slot: 72, text: '6p' },
  { slot: 84, text: '9p' },
  { slot: 96, text: 'midnight' },
];

function rows(startSlot: number): BarRow[] {
  const ref = startSlot * 0.25;
  const spec = [
    { id: 'est', code: 'EST', name: 'Eastern', offsetLabel: 'UTC−5' },
    { id: 'pst', code: 'PST', name: 'Pacific', offsetLabel: 'UTC−8' },
    { id: 'ist', code: 'IST', name: 'India', offsetLabel: 'UTC+5:30' },
  ] as const;
  return spec.map((z) => ({
    id: z.id,
    code: z.code,
    name: z.name,
    offsetLabel: z.offsetLabel,
    localHours: localHours(D[z.code]),
    endLabel: fmtTime(ref + D[z.code]),
  }));
}

export function BarsDemo(): ReactElement {
  const [startSlot, setStartSlot] = useState(40); // 10:00 AM EST
  const { everyone, windows } = evaluate();

  // Screenshot helper: /#demo-bars?theme=dark|light
  useEffect(() => {
    const theme = new URLSearchParams(window.location.search).get('theme');
    if (theme === 'dark' || theme === 'light') {
      document.documentElement.setAttribute('data-theme', theme);
    }
  }, []);

  const rows_ = rows(startSlot);
  const est = rows_.find((r) => r.id === 'est');

  return (
    <div style={{ maxWidth: 1100, margin: '0 auto', padding: 20 }}>
      <h1 style={{ fontSize: 28, fontWeight: 900, margin: '8px 0 16px' }}>
        {est ? `${est.endLabel} EST works for everyone` : 'Day bars demo'}
      </h1>
      <DayBars
        rows={rows_}
        everyone={everyone}
        windows={windows}
        startSlot={startSlot}
        durationSlots={DUR_SLOTS}
        onChange={setStartSlot}
        axisLabels={AXIS}
        label="Meeting start"
        valueText={`${est?.endLabel ?? ''} EST, 30 minutes`}
      />
      <p style={{ color: 'var(--tf-muted)', fontWeight: 700 }}>
        Drag the handle or use the arrow keys. Blocks are hours; colours follow each place&apos;s
        sky.
      </p>
    </div>
  );
}
