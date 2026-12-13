// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { SearchResult } from '@time-finder/geo';
import { ZoneSearch, buildRows } from './ZoneSearch';

afterEach(cleanup);

const IST_HIT: SearchResult = {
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
      {
        kind: 'code',
        key: 'code:Asia/Jerusalem:std',
        code: 'IST',
        title: 'IST · Israel Standard Time',
        subtitle: 'UTC+2 · Asia/Jerusalem',
        timeZone: 'Asia/Jerusalem',
        inUse: true,
        offsetMinutes: 120,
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

const AUS_HIT: SearchResult = {
  order: 'places-first',
  groups: {
    codes: [],
    places: [
      {
        kind: 'country',
        key: 'country:AU',
        title: 'Australia',
        subtitle: 'Australia · 5 zones on this date · pick one',
        zones: [
          {
            timeZone: 'Australia/Sydney',
            title: 'AEDT · Sydney',
            subtitle: 'UTC+11 · Australia/Sydney',
            offsetMinutes: 660,
          },
          {
            timeZone: 'Australia/Adelaide',
            title: 'ACDT · Adelaide',
            subtitle: 'UTC+10:30 · Australia/Adelaide',
            offsetMinutes: 630,
          },
        ],
      },
      {
        kind: 'city',
        key: 'city:4224593',
        title: 'Austin',
        subtitle: 'Texas, United States · CST UTC−6',
        timeZone: 'America/Chicago',
        cityId: '4224593',
        offsetMinutes: -360,
      },
    ],
  },
};

const INDIA_HIT: SearchResult = {
  order: 'places-first',
  groups: {
    codes: [],
    places: [
      {
        kind: 'country',
        key: 'country:IN',
        title: 'India',
        subtitle: 'India · 1 zone · IST UTC+5:30',
        zones: [
          {
            timeZone: 'Asia/Kolkata',
            title: 'IST · Kolkata',
            subtitle: 'UTC+5:30 · Asia/Kolkata',
            offsetMinutes: 330,
          },
        ],
      },
    ],
  },
};

const EMPTY: SearchResult = { order: 'places-first', groups: { codes: [], places: [] } };

const TABLE: Record<string, SearchResult> = { ist: IST_HIT, aus: AUS_HIT, india: INDIA_HIT };

function search(q: string): SearchResult {
  return TABLE[q] ?? EMPTY;
}

function setup(q: string) {
  const onAdd = vi.fn();
  const onEmptyEnter = vi.fn();
  const utils = render(
    createElement(ZoneSearch, {
      search,
      onAdd,
      onEmptyEnter,
      big: true,
      placeholder: 'EST, Tokyo, India, +5:30…',
      timeFor: (zone: string) => `t(${zone})`,
    }),
  );
  const input = utils.getByTestId('zone-search-input');
  fireEvent.change(input, { target: { value: q } });
  const option = (index: number): HTMLElement => utils.getByTestId(`zone-option-${String(index)}`);
  return { ...utils, input, onAdd, onEmptyEnter, option };
}

describe('ZoneSearch markup', () => {
  it('is an ARIA 1.2 combobox wired to a labelled listbox of groups', () => {
    const { input, getByRole, getAllByRole } = setup('ist');
    expect(input.getAttribute('role')).toBe('combobox');
    expect(input.getAttribute('aria-expanded')).toBe('true');
    expect(input.getAttribute('aria-autocomplete')).toBe('list');
    const listbox = getByRole('listbox');
    expect(input.getAttribute('aria-controls')).toBe(listbox.getAttribute('id'));
    expect(listbox.getAttribute('aria-label')).toBe('Time zone matches');
    expect(getAllByRole('group').map((g) => g.getAttribute('aria-label'))).toEqual([
      'Time zone codes',
      'Cities',
    ]);
    expect(getAllByRole('option').length).toBe(3);
  });

  it('points aria-activedescendant at the first option', () => {
    const { input, option } = setup('ist');
    expect(input.getAttribute('aria-activedescendant')).toBe(option(0).getAttribute('id'));
    expect(option(0).getAttribute('aria-selected')).toBe('true');
  });

  it('renders title, subtitle, kind icon and the local time on the right', () => {
    const { option } = setup('ist');
    const first = option(0);
    expect(first.textContent).toContain('IST · India Standard Time');
    expect(first.textContent).toContain('UTC+5:30 · Asia/Kolkata');
    // README "Mini globe": 42 px in search results.
    const globe = first.querySelector('svg[viewBox="40 40 720 720"]');
    expect(globe?.getAttribute('width')).toBe('42');
    expect(globe?.getAttribute('height')).toBe('42');
    expect(first.querySelector('.tf-search-time')?.textContent).toBe('t(Asia/Kolkata)');
    const city = option(2);
    expect(city.textContent).toContain('Istanbul');
    // the handoff pin icon, not the chip mini-globe
    expect(city.querySelector('svg[viewBox="40 40 720 720"]')).toBeNull();
    expect(city.querySelector('svg path')?.getAttribute('d')).toContain('21s-6-5.6');
  });

  it('closes without clearing the query on Escape and reopens on ArrowDown', () => {
    const { input, queryByRole, getByRole } = setup('ist');
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(queryByRole('listbox')).toBeNull();
    expect((input as HTMLInputElement).value).toBe('ist');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(getByRole('listbox')).toBeTruthy();
  });

  it('says so when nothing matches', () => {
    const { getByTestId, queryAllByRole } = setup('zzzz');
    expect(getByTestId('zone-search-empty').textContent).toContain('No match for “zzzz”');
    expect(queryAllByRole('option').length).toBe(0);
  });

  it('degrades to the empty state when the search function throws', () => {
    const utils = render(
      createElement(ZoneSearch, {
        search: () => {
          throw new Error('nope');
        },
        onAdd: vi.fn(),
        placeholder: 'p',
        timeFor: () => '',
      }),
    );
    fireEvent.change(utils.getByTestId('zone-search-input'), { target: { value: 'ist' } });
    expect(utils.getByTestId('zone-search-empty').textContent).toContain('No match');
  });
});

describe('ZoneSearch keyboard', () => {
  it('ArrowDown/ArrowUp move the active option and wrap', () => {
    const { input, option } = setup('ist');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(option(1).getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(option(2).getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(option(0).getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(option(2).getAttribute('aria-selected')).toBe('true');
  });

  it('Enter adds the active hit with a chip label and closes', () => {
    const { input, onAdd, queryByRole } = setup('ist');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onAdd).toHaveBeenCalledWith('Asia/Kolkata', 'IST');
    expect(queryByRole('listbox')).toBeNull();
  });

  it('ArrowDown then Enter adds the second meaning of the code', () => {
    const { input, onAdd } = setup('ist');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onAdd).toHaveBeenCalledWith('Asia/Jerusalem', 'IST');
  });

  it('ArrowDown then Enter on a city hit adds the city with its name as the label', () => {
    const { input, onAdd } = setup('ist');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onAdd).toHaveBeenCalledWith('Europe/Istanbul', 'Istanbul');
  });

  it('Enter on the empty input runs onEmptyEnter instead of adding', () => {
    const { input, onAdd, onEmptyEnter } = setup('');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onEmptyEnter).toHaveBeenCalledTimes(1);
    expect(onAdd).not.toHaveBeenCalled();
  });

  it('mouse selection adds the row under the cursor', () => {
    const { option, onAdd } = setup('ist');
    fireEvent.mouseDown(option(1));
    expect(onAdd).toHaveBeenCalledWith('Asia/Jerusalem', 'IST');
  });
});

describe('ZoneSearch country expansion', () => {
  it('lists a multi-zone country as a disabled heading with its zones under it', () => {
    const { option } = setup('aus');
    const head = option(0);
    expect(head.getAttribute('aria-disabled')).toBe('true');
    expect(head.getAttribute('aria-selected')).toBe('true');
    expect(head.textContent).toContain('Australia');
    expect(head.querySelector('.tf-search-t2')?.textContent).toBe(
      '5 zones on this date · pick one',
    );
    expect(option(1).className).toContain('tf-search-opt--sub');
    expect(option(2).className).toContain('tf-search-opt--sub');
    expect(option(1).textContent).toContain('AEDT · Sydney');
    expect(option(1).querySelector('.tf-search-time')?.textContent).toBe('t(Australia/Sydney)');
  });

  it('Enter on the country heading moves to its first zone instead of adding', () => {
    const { input, onAdd, option } = setup('aus');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onAdd).not.toHaveBeenCalled();
    expect(option(1).getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onAdd).toHaveBeenCalledWith('Australia/Sydney', 'AEDT · Sydney');
  });

  it('the arrow keys skip the country heading', () => {
    const { input, option } = setup('aus');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(option(1).getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    // last addable row: Austin
    expect(option(3).getAttribute('aria-selected')).toBe('true');
  });

  it('writes a one-zone country as "One zone · …" (README copy deck)', () => {
    const { option } = setup('india');
    expect(option(0).querySelector('.tf-search-t2')?.textContent).toBe('One zone · IST UTC+5:30');
  });

  it('a single-zone country is directly selectable and shows its time', () => {
    const { input, option, onAdd } = setup('india');
    const row = option(0);
    expect(row.getAttribute('aria-disabled')).toBe('false');
    expect(row.querySelector('.tf-search-time')?.textContent).toBe('t(Asia/Kolkata)');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onAdd).toHaveBeenCalledWith('Asia/Kolkata', undefined);
  });

  it('builds rows in the order the search asked for', () => {
    expect(buildRows(IST_HIT, 'x').map((r) => r.section)).toEqual(['codes', 'codes', 'city']);
    expect(buildRows(AUS_HIT, 'x').map((r) => r.section)).toEqual([
      'country',
      'country',
      'country',
      'city',
    ]);
  });
});

describe('ZoneSearch inline mode', () => {
  it('adds the inline modifier class, keeps results on blur, and clears query on Escape', () => {
    const onAdd = vi.fn();
    const utils = render(
      createElement(ZoneSearch, {
        search,
        onAdd,
        big: true,
        mode: 'inline',
        placeholder: 'Search: EST, Tokyo, India, +5:30',
        timeFor: (zone: string) => `t(${zone})`,
      }),
    );
    const root = utils.container.firstElementChild!;
    expect(root.className).toContain('tf-search--inline');

    const input = utils.getByTestId('zone-search-input') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'ist' } });
    expect(utils.getByRole('listbox')).toBeTruthy();

    fireEvent.blur(input);
    expect(utils.getByRole('listbox')).toBeTruthy();

    fireEvent.keyDown(input, { key: 'Escape' });
    expect(input.value).toBe('');
    expect(utils.queryByRole('listbox')).toBeNull();
  });

  it('defaults to the dropdown variant and honours the legacy inline flag', () => {
    const utils = render(
      createElement(ZoneSearch, {
        search,
        onAdd: vi.fn(),
        placeholder: 'Add another zone, city or country',
        timeFor: () => 't',
      }),
    );
    expect(utils.container.firstElementChild!.className).toContain('tf-search--dropdown');

    const legacy = render(
      createElement(ZoneSearch, {
        search,
        onAdd: vi.fn(),
        inline: true,
        placeholder: 'p',
        timeFor: () => 't',
      }),
    );
    expect(legacy.container.firstElementChild!.className).toContain('tf-search--inline');
  });
});
