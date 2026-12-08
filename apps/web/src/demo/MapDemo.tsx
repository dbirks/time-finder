import { useEffect, useMemo, useState } from 'react';

import { PolarMap, type MapAdded, type MapSlice } from '../components/map/PolarMap';

const DEMO_INSTANT_MS = Date.UTC(2026, 11, 7, 15, 0, 0);

const DEMO_SLICES: MapSlice[] = [
  { offsetMinutes: -660, code: 'SST', name: 'Samoa', timeLabel: '4:00 AM' },
  { offsetMinutes: -600, code: 'HST', name: 'Hawaii', timeLabel: '5:00 AM' },
  { offsetMinutes: -540, code: 'AKST', name: 'Alaska', timeLabel: '6:00 AM' },
  { offsetMinutes: -480, code: 'PST', name: 'Pacific', timeLabel: '7:00 AM' },
  { offsetMinutes: -420, code: 'MST', name: 'Mountain', timeLabel: '8:00 AM' },
  { offsetMinutes: -360, code: 'CST', name: 'Central', timeLabel: '9:00 AM' },
  { offsetMinutes: -300, code: 'EST', name: 'Eastern', timeLabel: '10:00 AM' },
  { offsetMinutes: -240, code: 'AST', name: 'Atlantic', timeLabel: '11:00 AM' },
  { offsetMinutes: -180, code: 'BRT', name: 'Brasília', timeLabel: '12:00 PM' },
  { offsetMinutes: -120, code: 'FNT', name: 'Noronha', timeLabel: '1:00 PM' },
  { offsetMinutes: -60, code: 'AZOT', name: 'Azores', timeLabel: '2:00 PM' },
  { offsetMinutes: 0, code: 'GMT', name: 'UK', timeLabel: '3:00 PM' },
  { offsetMinutes: 60, code: 'CET', name: 'Central Europe', timeLabel: '4:00 PM' },
  { offsetMinutes: 120, code: 'EET', name: 'Eastern Europe', timeLabel: '5:00 PM' },
  { offsetMinutes: 180, code: 'TRT', name: 'Türkiye', timeLabel: '6:00 PM' },
  { offsetMinutes: 240, code: 'GST', name: 'Gulf', timeLabel: '7:00 PM' },
  { offsetMinutes: 300, code: 'PKT', name: 'Pakistan', timeLabel: '8:00 PM' },
  { offsetMinutes: 330, code: 'IST', name: 'India', timeLabel: '8:30 PM' },
  { offsetMinutes: 360, code: 'BST', name: 'Bangladesh', timeLabel: '9:00 PM' },
  { offsetMinutes: 420, code: 'ICT', name: 'Indochina', timeLabel: '10:00 PM' },
  { offsetMinutes: 480, code: 'CST', name: 'China', timeLabel: '11:00 PM' },
  { offsetMinutes: 540, code: 'JST', name: 'Japan', timeLabel: '12:00 AM' },
  { offsetMinutes: 600, code: 'AEST', name: 'Queensland', timeLabel: '1:00 AM' },
  { offsetMinutes: 660, code: 'AEDT', name: 'Eastern Australia', timeLabel: '2:00 AM' },
  { offsetMinutes: 720, code: 'FJT', name: 'Fiji', timeLabel: '3:00 AM' },
];

const INITIAL_ADDED: MapAdded[] = [
  { id: 'est', offsetMinutes: -300, badge: 'EST 10a' },
  { id: 'pst', offsetMinutes: -480, badge: 'PST 7a' },
  { id: 'ist', offsetMinutes: 330, badge: 'IST 8:30p' },
];

function shortBadgeTime(timeLabel: string): string {
  return timeLabel.replace(':00 ', '').replace(' AM', 'a').replace(' PM', 'p');
}

export function MapDemo() {
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [variant, setVariant] = useState<'hero' | 'card' | 'big'>('hero');
  const [night, setNight] = useState<'faint' | 'off'>('faint');
  const [added, setAdded] = useState<MapAdded[]>(INITIAL_ADDED);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const sliceByOffset = useMemo(() => new Map(DEMO_SLICES.map((s) => [s.offsetMinutes, s])), []);

  const handlePick = (offsetMinutes: number) => {
    setAdded((prev) => {
      if (prev.some((a) => a.offsetMinutes === offsetMinutes)) {
        return prev.filter((a) => a.offsetMinutes !== offsetMinutes);
      }
      const slice = sliceByOffset.get(offsetMinutes);
      if (!slice) return prev;
      return [
        ...prev,
        {
          id: `slice-${offsetMinutes}`,
          offsetMinutes,
          badge: `${slice.code} ${shortBadgeTime(slice.timeLabel)}`,
        },
      ];
    });
  };

  const isLight = theme === 'light';
  const bg = isLight ? '#E8F1FB' : '#0D1530';
  const card = isLight ? '#FFFFFF' : '#16224A';
  const ink = isLight ? '#1D3557' : '#EAF1FF';
  const activeBg = isLight ? '#1D3557' : '#FFFFFF';
  const activeInk = isLight ? '#FFFFFF' : '#0D1530';

  return (
    <div
      style={{
        minHeight: '100dvh',
        background: bg,
        color: ink,
        fontFamily: "'Nunito', system-ui, sans-serif",
        padding: '20px clamp(14px, 3vw, 40px) 40px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '18px',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '1200px',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
        }}
      >
        <strong style={{ fontSize: '20px', fontWeight: 900 }}>
          PolarMap Demo · 2026-12-07 15:00Z
        </strong>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
          {(['hero', 'card', 'big'] as const).map((v) => (
            <button
              key={v}
              type="button"
              data-testid={`variant-${v}`}
              onClick={() => setVariant(v)}
              style={{
                border: 0,
                borderRadius: '999px',
                minHeight: '44px',
                padding: '0 16px',
                fontWeight: 900,
                background: variant === v ? activeBg : card,
                color: variant === v ? activeInk : ink,
              }}
            >
              {v}
            </button>
          ))}
          <button
            type="button"
            data-testid="toggle-night"
            onClick={() => setNight((n) => (n === 'faint' ? 'off' : 'faint'))}
            style={{
              border: 0,
              borderRadius: '999px',
              minHeight: '44px',
              padding: '0 16px',
              fontWeight: 900,
              background: card,
              color: ink,
            }}
          >
            Night: {night}
          </button>
          <button
            type="button"
            data-testid="toggle-theme"
            onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            style={{
              border: 0,
              borderRadius: '999px',
              minHeight: '44px',
              padding: '0 16px',
              fontWeight: 900,
              background: card,
              color: ink,
            }}
          >
            Theme: {theme}
          </button>
        </div>
      </div>

      {variant === 'card' ? (
        <div
          style={{
            background: card,
            borderRadius: '30px',
            padding: '10px',
            width: '340px',
            display: 'flex',
            justifyContent: 'center',
          }}
        >
          <PolarMap
            instantMs={DEMO_INSTANT_MS}
            slices={DEMO_SLICES}
            added={added}
            night={night}
            variant="card"
            onPick={handlePick}
            label="Map seen from above the North Pole at 10:00 AM EST. Added: EST, PST, IST."
          />
        </div>
      ) : (
        <PolarMap
          instantMs={DEMO_INSTANT_MS}
          slices={DEMO_SLICES}
          added={added}
          night={night}
          variant={variant}
          onPick={handlePick}
          label="Map seen from above the North Pole at 10:00 AM EST. Added: EST, PST, IST."
        />
      )}
    </div>
  );
}
