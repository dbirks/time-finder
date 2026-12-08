import { useCallback, useEffect, useMemo, useState } from 'react';

import { catalog, provider, zoneNames } from '../services';
import type { SearchResult } from '../../../../packages/geo/src/search';
import { createZoneSearch } from '../../../../packages/geo/src/search';
import { icons } from '../../../../packages/ui/src/icons/index';
import { formatTime } from '../model/format';
import { ZoneSearch } from '../components/search/ZoneSearch';

/**
 * Demo for `#demo-search`: the unified search box over the pinned tier-1
 * data. Mon 7 Dec 2026 at 10:00 AM EST (the handoff's worked example), so IST
 * reads 8:30 PM and TRT 6:00 PM exactly as in prototype screenshots 02/03.
 */

const INSTANT_MS = Date.UTC(2026, 11, 7, 15, 0, 0); // 10:00 AM in the reference zone

interface Chip {
  timeZone: string;
  label: string;
}

const START_CHIPS: Chip[] = [{ timeZone: 'America/Los_Angeles', label: 'PST' }];

function timeForZone(zone: string): string {
  try {
    return formatTime(provider.localFields(zone, INSTANT_MS));
  } catch {
    return '';
  }
}

export function SearchDemo() {
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [chips, setChips] = useState<Chip[]>(START_CHIPS);
  const [notice, setNotice] = useState<string>('');

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const search = useMemo<(q: string) => SearchResult>(
    () =>
      createZoneSearch({ catalog, names: zoneNames, tz: provider, instantMs: INSTANT_MS }).search,
    [],
  );

  const onAdd = useCallback((timeZone: string, label?: string) => {
    setChips((prev) => {
      if (prev.some((c) => c.timeZone === timeZone)) return prev;
      return [...prev, { timeZone, label: label ?? timeZone }];
    });
    setNotice(`Added ${label ?? timeZone}`);
  }, []);

  const onEmptyEnter = useCallback(() => {
    setNotice(
      chips.length >= 2
        ? `Line them up: ${chips.map((c) => c.label).join(', ')}`
        : 'Add at least one more zone',
    );
  }, [chips]);

  const isLight = theme === 'light';
  const card = isLight ? '#FFFFFF' : '#16224A';
  const ink = isLight ? '#1D3557' : '#EAF1FF';
  const muted = isLight ? '#4A6283' : '#A8B8D8';

  return (
    <div
      style={{
        minHeight: '100dvh',
        background: isLight ? '#E8F1FB' : '#0D1530',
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
          maxWidth: '880px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
        }}
      >
        <strong style={{ fontSize: '20px', fontWeight: 900 }}>
          ZoneSearch Demo · Mon 7 Dec 2026, 10:00 AM EST
        </strong>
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

      <div style={{ width: '100%', maxWidth: '760px', textAlign: 'center' }}>
        <h1 style={{ margin: '0 0 6px', fontSize: '34px', fontWeight: 900 }}>
          Add everyone&apos;s time zones
        </h1>
        <p style={{ margin: '0 0 14px', color: muted, fontWeight: 700 }}>
          Type a code, city or country, or an offset.
        </p>
        <ZoneSearch
          search={search}
          onAdd={onAdd}
          big
          placeholder="EST, Tokyo, India, +5:30…"
          timeFor={timeForZone}
          onEmptyEnter={onEmptyEnter}
        />
      </div>

      <div
        style={{
          width: '100%',
          maxWidth: '760px',
          display: 'flex',
          flexWrap: 'wrap',
          gap: '8px',
          alignItems: 'center',
        }}
        aria-label="Added zones"
        data-testid="demo-chips"
      >
        {chips.map((chip) => (
          <span
            key={chip.timeZone}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              minHeight: '44px',
              padding: '0 8px',
              borderRadius: '999px',
              background: isLight ? '#E8F1FB' : '#22315F',
              fontWeight: 900,
              fontSize: '15px',
              whiteSpace: 'nowrap',
            }}
          >
            <span
              aria-hidden="true"
              // Static handoff SVG icon from @time-finder/ui
              dangerouslySetInnerHTML={{ __html: icons.viewMap }}
            />
            {chip.label} · {timeForZone(chip.timeZone)}
            <button
              type="button"
              aria-label={`Remove ${chip.label}`}
              onClick={() => setChips((prev) => prev.filter((c) => c.timeZone !== chip.timeZone))}
              style={{
                border: 0,
                borderRadius: '999px',
                width: '30px',
                height: '30px',
                background: card,
                color: ink,
                fontSize: '16px',
              }}
            >
              ×
            </button>
          </span>
        ))}
      </div>

      <p
        style={{ margin: 0, color: muted, fontWeight: 800, minHeight: '20px' }}
        data-testid="demo-notice"
      >
        {notice ||
          `${chips.length} zone${chips.length === 1 ? '' : 's'} · or press Enter in the search box`}
      </p>
    </div>
  );
}
