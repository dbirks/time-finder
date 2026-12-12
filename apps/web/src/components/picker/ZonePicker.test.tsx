// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { SearchResult } from '@time-finder/geo';
import { SearchFab } from './SearchFab';
import { ZonePicker, type PickerZone, type QuickZone, type ZonePickerProps } from './ZonePicker';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const SAMPLE_ZONES: PickerZone[] = [
  {
    id: 'z-1',
    timeZone: 'America/Los_Angeles',
    code: 'PST',
    name: 'Los Angeles',
    offsetLabel: 'UTC−8',
    timeLabel: '7:00 AM',
    offsetMinutes: -480,
    skyColor: '#F3D27C',
  },
  {
    id: 'z-2',
    timeZone: 'America/New_York',
    code: 'EST',
    name: 'New York',
    offsetLabel: 'UTC−5',
    timeLabel: '10:00 AM',
    offsetMinutes: -300,
    skyColor: '#DCE6F3',
  },
  {
    id: 'z-3',
    timeZone: 'Asia/Kolkata',
    code: 'IST',
    name: 'Kolkata',
    offsetLabel: 'UTC+5:30',
    timeLabel: '8:30 PM',
    offsetMinutes: 330,
    skyColor: '#6A4598',
  },
];

const SAMPLE_QUICK: QuickZone[] = [
  { timeZone: 'Europe/London', code: 'GMT', name: 'London' },
  { timeZone: 'Europe/Berlin', code: 'CET', name: 'Berlin' },
  { timeZone: 'Asia/Tokyo', code: 'JST', name: 'Tokyo' },
];

const IST_RESULT: SearchResult = {
  order: 'codes-first',
  groups: {
    codes: [
      {
        kind: 'code',
        key: 'code:Asia/Kolkata:std',
        code: 'IST',
        title: 'IST · India Standard Time',
        subtitle: 'UTC+5:30 · Asia/Kolkata',
        timeZone: 'Asia/Kolkata',
        inUse: true,
        offsetMinutes: 330,
      },
    ],
    places: [
      {
        kind: 'city',
        key: 'city:2988507',
        title: 'Istanbul',
        subtitle: 'Turkey · UTC+3',
        timeZone: 'Europe/Istanbul',
        cityId: '2988507',
        offsetMinutes: 180,
      },
    ],
  },
};

const EMPTY_RESULT: SearchResult = { order: 'places-first', groups: { codes: [], places: [] } };

function mockSearch(q: string): SearchResult {
  return q.trim().toLowerCase() === 'ist' ? IST_RESULT : EMPTY_RESULT;
}

function setupPicker(overrides: Partial<ZonePickerProps> = {}) {
  const onAdd = vi.fn();
  const onRemove = vi.fn();
  const onClearAll = vi.fn();
  const onClose = vi.fn();
  const utils = render(
    <ZonePicker
      open
      zones={SAMPLE_ZONES}
      quick={SAMPLE_QUICK}
      search={mockSearch}
      timeFor={(tz) => `t(${tz})`}
      onAdd={onAdd}
      onRemove={onRemove}
      onClearAll={onClearAll}
      onClose={onClose}
      {...overrides}
    />,
  );
  return { ...utils, onAdd, onRemove, onClearAll, onClose };
}

describe('ZonePicker', () => {
  it('renders dialog semantics, rows, glyph, and zone count', () => {
    const { getByRole, getByTestId, getByText } = setupPicker();
    const dialog = getByRole('dialog', { name: 'Time zones' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(getByText('3 zones')).toBeTruthy();

    const list = getByTestId('zone-picker-list');
    const items = list.querySelectorAll('li');
    expect(items).toHaveLength(3);

    const first = items[0]!;
    expect(first.textContent).toContain('PST');
    expect(first.textContent).toContain('Los Angeles · UTC−8');
    expect(first.textContent).toContain('7:00 AM');
    const glyph = first.querySelector('svg[viewBox="40 40 720 720"]');
    expect(glyph?.getAttribute('width')).toBe('36');
    expect(glyph?.getAttribute('height')).toBe('36');
  });

  it('shows empty helper text and singular count when appropriate', () => {
    const { getByText, queryByTestId, rerender } = setupPicker({ zones: [] });
    expect(getByText('No zones yet')).toBeTruthy();
    expect(queryByTestId('zone-picker-clear-all')).toBeNull();
    expect(
      getByText('Type a code, a city or a country. You can add as many as you like.'),
    ).toBeTruthy();

    rerender(
      <ZonePicker
        open
        zones={[SAMPLE_ZONES[0]!]}
        quick={SAMPLE_QUICK}
        search={mockSearch}
        timeFor={(tz) => `t(${tz})`}
        onAdd={vi.fn()}
        onRemove={vi.fn()}
        onClearAll={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(getByText('1 zone')).toBeTruthy();
  });

  it('autofocuses the search input when opened', () => {
    const { getByTestId } = setupPicker();
    expect(document.activeElement).toBe(getByTestId('zone-search-input'));
  });

  it('clicking × on a row calls onRemove with its id', () => {
    const { getByRole, onRemove } = setupPicker();
    fireEvent.click(getByRole('button', { name: 'Remove New York' }));
    expect(onRemove).toHaveBeenCalledTimes(1);
    expect(onRemove).toHaveBeenCalledWith('z-2');
  });

  it('Clear all calls onClearAll', () => {
    const { getByTestId, onClearAll } = setupPicker();
    fireEvent.click(getByTestId('zone-picker-clear-all'));
    expect(onClearAll).toHaveBeenCalledTimes(1);
  });

  it('clicking a quick add chip calls onAdd', () => {
    const { getByRole, onAdd } = setupPicker();
    fireEvent.click(getByRole('button', { name: /GMT\s*London/i }));
    expect(onAdd).toHaveBeenCalledTimes(1);
    expect(onAdd).toHaveBeenCalledWith('Europe/London');
  });

  it('Escape on empty box calls onClose', () => {
    const { getByTestId, onClose } = setupPicker();
    const input = getByTestId('zone-search-input');
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('Enter on empty box calls onClose', () => {
    const { getByTestId, onClose } = setupPicker();
    const input = getByTestId('zone-search-input');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('top-right close and bottom Done buttons call onClose', () => {
    const { getByTestId, onClose } = setupPicker();
    fireEvent.click(getByTestId('zone-picker-close'));
    fireEvent.click(getByTestId('zone-picker-done'));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('typing hides the list and quick-add, shows inline results, and adding keeps picker open with focus', () => {
    const { getByTestId, queryByTestId, getByRole, onAdd, onClose } = setupPicker();
    const input = getByTestId('zone-search-input') as HTMLInputElement;

    fireEvent.change(input, { target: { value: 'ist' } });
    expect(queryByTestId('zone-picker-list')).toBeNull();
    expect(queryByTestId('zone-picker-quick')).toBeNull();
    expect(getByRole('listbox')).toBeTruthy();

    // First Escape clears the query and restores the list instead of closing.
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
    expect(input.value).toBe('');
    expect(getByTestId('zone-picker-list')).toBeTruthy();
    expect(getByTestId('zone-picker-quick')).toBeTruthy();

    // Typing again and picking an option adds it, clears input, and keeps picker & focus.
    fireEvent.change(input, { target: { value: 'ist' } });
    fireEvent.mouseDown(getByTestId('zone-option-1'));
    expect(onAdd).toHaveBeenCalledWith('Europe/Istanbul', 'Istanbul');
    expect(input.value).toBe('');
    expect(getByTestId('zone-picker')).toBeTruthy();
    expect(getByTestId('zone-picker-list')).toBeTruthy();
    expect(document.activeElement).toBe(input);
  });

  it('plays the 170 ms leave animation before unmounting and skips it when reduced motion is preferred', () => {
    vi.useFakeTimers();
    const { rerender, queryByTestId } = setupPicker({ open: true });
    expect(queryByTestId('zone-picker')?.className).toContain('tf-picker--enter');

    rerender(
      <ZonePicker
        open={false}
        zones={SAMPLE_ZONES}
        quick={SAMPLE_QUICK}
        search={mockSearch}
        timeFor={(tz) => `t(${tz})`}
        onAdd={vi.fn()}
        onRemove={vi.fn()}
        onClearAll={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(queryByTestId('zone-picker')).toBeTruthy();
    expect(queryByTestId('zone-picker')?.className).toContain('tf-picker--leave');

    act(() => {
      vi.advanceTimersByTime(169);
    });
    expect(queryByTestId('zone-picker')).toBeTruthy();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(queryByTestId('zone-picker')).toBeNull();

    // Reduced motion unmounts immediately without waiting for 170 ms.
    window.matchMedia = vi.fn().mockReturnValue({
      matches: true,
      media: '(prefers-reduced-motion: reduce)',
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });

    rerender(
      <ZonePicker
        open
        zones={SAMPLE_ZONES}
        quick={SAMPLE_QUICK}
        search={mockSearch}
        timeFor={(tz) => `t(${tz})`}
        onAdd={vi.fn()}
        onRemove={vi.fn()}
        onClearAll={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(queryByTestId('zone-picker')).toBeTruthy();

    rerender(
      <ZonePicker
        open={false}
        zones={SAMPLE_ZONES}
        quick={SAMPLE_QUICK}
        search={mockSearch}
        timeFor={(tz) => `t(${tz})`}
        onAdd={vi.fn()}
        onRemove={vi.fn()}
        onClearAll={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(queryByTestId('zone-picker')).toBeNull();
  });
});

describe('SearchFab', () => {
  it('shows badge "3" when count is 3 and none when 0', () => {
    const onClick = vi.fn();
    const { getByTestId, queryByTestId, rerender } = render(
      <SearchFab count={3} expanded={false} onClick={onClick} />,
    );
    const btn = getByTestId('search-fab');
    expect(btn.getAttribute('aria-label')).toBe('Time zones (3 added): search and add');
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    expect(getByTestId('search-fab-badge').textContent).toBe('3');

    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);

    rerender(<SearchFab count={0} expanded onClick={onClick} />);
    expect(btn.getAttribute('aria-label')).toBe('Time zones (0 added): search and add');
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    expect(queryByTestId('search-fab-badge')).toBeNull();
  });
});
