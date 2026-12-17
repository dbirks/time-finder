// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { SearchResult } from '@time-finder/geo';
import type { DayZoneRow } from '../components/everyone/dayMath';
import {
  DeskPanel,
  DESK_BEST_EMPTY_NONE,
  DESK_BEST_EMPTY_ONE,
  DESK_CHIPS_EMPTY_TEXT,
  DESK_SEARCH_PLACEHOLDER,
  type DeskPanelProps,
  type DeskPanelZone,
} from './DeskPanel';

// The panel's children are covered by their own tests; here they are stubs that
// prove the panel renders them in the right place with the right props.
vi.mock('../components/everyone/CompareBars', async () => {
  const { createElement } = await import('react');
  return {
    CompareBars: (props: { rows: readonly DayZoneRow[]; refCode: string }) =>
      createElement('div', {
        'data-testid': 'compare-bars',
        'data-rows': String(props.rows.length),
        'data-ref-code': props.refCode,
      }),
  };
});

vi.mock('../components/best/BestTimes', async () => {
  const { createElement } = await import('react');
  return {
    BestTimes: (props: { selectedStartMinute: number }) =>
      createElement('div', {
        'data-testid': 'best-times',
        'data-selected': String(props.selectedStartMinute),
      }),
  };
});

vi.mock('../components/output/AddToCalendar', async () => {
  const { createElement } = await import('react');
  return {
    AddToCalendar: () =>
      createElement('button', { type: 'button', 'data-testid': 'add-to-calendar' }, 'stub'),
  };
});

afterEach(cleanup);

// jsdom rewrites import.meta.url, so resolve against the vitest root (the repo).
const CSS = readFileSync(resolve(process.cwd(), 'apps/web/src/layouts/deskpanel.css'), 'utf8');

const STOPS = Array.from({ length: 49 }, (_, i) => (i % 2 === 0 ? '#A9D3F2' : '#141B3D'));

function zone(id: string, code: string, name: string, offsetMinutes: number): DeskPanelZone {
  return { id, timeZone: `Etc/${id}`, code, name, offsetMinutes, skyColor: '#F1EBD3' };
}

const ZONES: readonly DeskPanelZone[] = [
  zone('z1', 'NYC', 'America/New_York', -300),
  zone('z2', 'IST', 'India Standard Time', 330),
  zone('z3', 'PAC', 'Pacific', -480),
];

const NO_RESULT: SearchResult = { order: 'places-first', groups: { codes: [], places: [] } };

const ROWS: readonly DayZoneRow[] = [
  {
    id: 'z1',
    code: 'NYC',
    name: 'America/New_York',
    offsetLabel: 'UTC−5',
    timeLabel: '10:00 AM',
    hourColors: STOPS,
  },
];

function props(overrides: Partial<DeskPanelProps> = {}): DeskPanelProps {
  return {
    zones: ZONES,
    search: () => NO_RESULT,
    timeFor: () => '10:00 AM',
    onAdd: vi.fn(),
    onRemove: vi.fn(),
    onClearAll: vi.fn(),
    compare: {
      rows: ROWS,
      hourRatings: ['best', 'ok', 'down', null],
      rating: 'best',
      refCode: 'NYC',
      startMinute: 600,
      lengthMinutes: 30,
      onChange: vi.fn(),
    },
    best: {
      items: [],
      hasEligible: true,
      selectedStartMinute: 600,
      onSelect: vi.fn(),
      windows: [],
      leastBad: [],
    },
    calendar: {
      title: 'Meeting',
      startMs: 1764936000000,
      endMs: 1764937800000,
      summaryText: 'Meeting',
      icsText: 'BEGIN:VCALENDAR',
      fileName: 'meeting.ics',
      onToast: vi.fn(),
    },
    ...overrides,
  };
}

describe('DeskPanel head row', () => {
  it('shows the heading and the real zone count', () => {
    render(<DeskPanel {...props()} />);
    expect(screen.getByRole('complementary', { name: 'Time zones' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Time zones/ }).textContent).toContain('Time zones');
    expect(screen.getByTestId('desk-count').textContent).toBe('3');
  });

  it('shows the count and Clear all only with zones', () => {
    const { unmount } = render(<DeskPanel {...props({ zones: [] })} />);
    expect(screen.queryByTestId('desk-count')).toBeNull();
    expect(screen.queryByTestId('desk-clear-all')).toBeNull();
    unmount();

    const onClearAll = vi.fn();
    render(<DeskPanel {...props({ zones: ZONES.slice(0, 1), onClearAll })} />);
    expect(screen.getByTestId('desk-count').textContent).toBe('1');
    const clear = screen.getByTestId('desk-clear-all');
    expect(clear.textContent).toBe('Clear all');
    fireEvent.click(clear);
    expect(onClearAll.mock.calls).toEqual([[]]);
  });
});

describe('DeskPanel search', () => {
  it('renders the dropdown search with the desktop placeholder', () => {
    render(<DeskPanel {...props()} />);
    const input = screen.getByTestId('zone-search-input');
    expect(input.getAttribute('placeholder')).toBe(DESK_SEARCH_PLACEHOLDER);
    expect(input.getAttribute('role')).toBe('combobox');
  });
});

describe('DeskPanel zone chips', () => {
  it('renders one list item per zone with code, name and device marker', () => {
    render(
      <DeskPanel
        {...props({
          zones: [
            { ...ZONES[0]!, isDevice: true },
            { ...ZONES[1]!, timeZone: 'Asia/Kolkata' },
          ],
          deviceZone: 'Asia/Kolkata',
        })}
      />,
    );
    const list = screen.getByRole('list', { name: 'Zones in this meeting' });
    expect(list.children.length).toBe(2);
    expect(screen.getAllByTestId('desk-chip-remove').length).toBe(2);
    expect(screen.getByText('NYC')).toBeTruthy();
    const deviceName = screen.getByText('America/New_York · your device');
    const otherName = screen.getByText('India Standard Time · your device');
    expect(deviceName.textContent).toBe('America/New_York · your device');
    expect(otherName.textContent).toBe('India Standard Time · your device');
  });

  it('calls onRemove with the chip id', () => {
    const onRemove = vi.fn();
    render(<DeskPanel {...props({ onRemove })} />);
    const buttons = screen.getAllByTestId('desk-chip-remove');
    expect(buttons.length).toBe(3);
    expect(buttons[1]?.getAttribute('aria-label')).toBe('Remove India Standard Time');
    fireEvent.click(buttons[1]!);
    expect(onRemove.mock.calls).toEqual([['z2']]);
  });

  it('shows the map-or-search note instead of chips with no zones', () => {
    render(<DeskPanel {...props({ zones: [] })} />);
    expect(screen.queryByRole('list', { name: 'Zones in this meeting' })).toBeNull();
    expect(screen.getByTestId('desk-chips-empty').textContent).toBe(DESK_CHIPS_EMPTY_TEXT);
    expect(DESK_CHIPS_EMPTY_TEXT).toBe(
      'Type a code, a city or a country, or click a slice on the map.',
    );
  });
});

describe('DeskPanel compare and best sections', () => {
  it('renders the Compare bars from one zone up and forwards its props', () => {
    const { unmount } = render(<DeskPanel {...props({ zones: [] })} />);
    expect(screen.queryByTestId('compare-bars')).toBeNull();
    expect(screen.getByText('Compare time zones')).toBeTruthy();
    unmount();

    render(<DeskPanel {...props({ zones: ZONES.slice(0, 1) })} />);
    const bars = screen.getByTestId('compare-bars');
    expect(bars.getAttribute('data-rows')).toBe('1');
    expect(bars.getAttribute('data-ref-code')).toBe('NYC');
  });

  it('renders Good times to meet only with 2 or more zones', () => {
    const single = render(<DeskPanel {...props({ zones: ZONES.slice(0, 1) })} />);
    expect(screen.queryByTestId('best-times')).toBeNull();
    expect(screen.getByTestId('desk-best-empty').textContent).toBe(DESK_BEST_EMPTY_ONE);
    expect(DESK_BEST_EMPTY_ONE).toBe('Add another zone to see when it works for everyone.');
    single.unmount();

    const none = render(<DeskPanel {...props({ zones: [] })} />);
    expect(screen.getByTestId('desk-best-empty').textContent).toBe(DESK_BEST_EMPTY_NONE);
    expect(DESK_BEST_EMPTY_NONE).toBe('Add two or more zones to see when it works for everyone.');
    none.unmount();

    render(<DeskPanel {...props()} />);
    expect(screen.queryByTestId('desk-best-empty')).toBeNull();
    expect(screen.getByTestId('best-times').getAttribute('data-selected')).toBe('600');
  });
});

describe('DeskPanel sticky calendar call', () => {
  it('uses Add to calendar with 2 or more zones', () => {
    render(<DeskPanel {...props()} />);
    expect(screen.getByTestId('add-to-calendar')).toBeTruthy();
    expect(screen.queryByTestId('desk-add-zone')).toBeNull();
  });

  it('reads "Add time zone" with fewer than 2 zones and focuses the search box', () => {
    const { unmount } = render(<DeskPanel {...props({ zones: ZONES.slice(0, 1) })} />);
    const button = screen.getByTestId('desk-add-zone');
    expect(button.textContent).toBe('Add time zone');
    const input = screen.getByTestId('zone-search-input');
    expect(document.activeElement).not.toBe(input);
    fireEvent.click(button);
    expect(document.activeElement).toBe(input);
    unmount();

    // With no zones at all the same button focuses the same box.
    render(<DeskPanel {...props({ zones: [] })} />);
    fireEvent.click(screen.getByTestId('desk-add-zone'));
    expect(document.activeElement).toBe(screen.getByTestId('zone-search-input'));
  });

  it('prefers an onFocusSearch handler from the layout', () => {
    const onFocusSearch = vi.fn();
    render(<DeskPanel {...props({ zones: [], onFocusSearch })} />);
    fireEvent.click(screen.getByTestId('desk-add-zone'));
    expect(onFocusSearch.mock.calls.length).toBe(1);
  });
});

describe('DeskPanel styles (design/handoff/README.md side panel)', () => {
  it('uses the README panel, head and chip sizes', () => {
    for (const rule of [
      'gap: 14px',
      'padding: 20px 20px 0',
      'border-radius: 28px',
      'background: var(--tf-card)',
      'overflow: auto',
      'flex-shrink: 0',
      'font-size: 18px',
      'min-width: 24px',
      'height: 24px',
      'padding: 0 7px',
      'var(--tf-badge, #3d7bd9)',
      'var(--tf-badge-ink, #ffffff)',
      'height: 34px',
      'font-size: 13px',
      'gap: 6px',
      'height: 40px',
      'padding: 0 5px 0 7px',
      'gap: 7px',
      'font-size: 15px',
      'font-size: 12px',
      'width: 26px',
      'font-size: 14px',
    ]) {
      expect(CSS).toContain(rule);
    }
  });

  it('sticks the calendar bar to the panel foot with the README padding and shadow', () => {
    for (const rule of [
      'position: sticky',
      'bottom: 0',
      'margin-top: auto',
      'padding: 14px 0 20px',
      'box-shadow: 0 6px 18px rgba(0, 0, 0, 0.22)',
      'box-shadow: 0 4px 14px rgba(0, 0, 0, 0.16)',
    ]) {
      expect(CSS).toContain(rule);
    }
  });
});
