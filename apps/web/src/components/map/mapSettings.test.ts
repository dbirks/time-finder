// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import {
  DEFAULT_MAP_SETTINGS,
  resetMapSettings,
  setMapPole,
  setMapRimHours,
  useMapSettings,
} from './mapSettings';

const KEY = 'time-finder-map-settings';

afterEach(() => {
  resetMapSettings();
  localStorage.removeItem(KEY);
});

/** Seed localStorage the way a previous version of the app would have. */
function seed(raw: string): void {
  resetMapSettings();
  localStorage.setItem(KEY, raw);
}

describe('map settings store (ADR-0014, ADR-0020)', () => {
  it('defaults to the north pole with no hours around the map', () => {
    const { result } = renderHook(() => useMapSettings());
    expect(result.current).toEqual(DEFAULT_MAP_SETTINGS);
    expect(result.current.rimHours).toBe(false);
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('setMapRimHours persists the whole settings object and re-renders subscribers', () => {
    const { result } = renderHook(() => useMapSettings());
    expect(result.current.rimHours).toBe(false);

    act(() => setMapRimHours(true));
    expect(result.current.rimHours).toBe(true);
    expect(JSON.parse(localStorage.getItem(KEY) ?? '{}')).toEqual({
      pole: 'north',
      rimHours: true,
    });

    act(() => setMapRimHours(false));
    expect(result.current.rimHours).toBe(false);
    expect(JSON.parse(localStorage.getItem(KEY) ?? '{}')).toEqual({
      pole: 'north',
      rimHours: false,
    });
  });

  it('the pole and the rim-hours flag survive each other (one write keeps both keys)', () => {
    const { result } = renderHook(() => useMapSettings());
    act(() => setMapRimHours(true));
    act(() => setMapPole('south'));
    expect(result.current).toEqual({ pole: 'south', rimHours: true });
    expect(JSON.parse(localStorage.getItem(KEY) ?? '{}')).toEqual({
      pole: 'south',
      rimHours: true,
    });
  });

  it('values stored before ADR-0020 have no rimHours and read as off', () => {
    seed('{"pole":"south"}');
    const { result } = renderHook(() => useMapSettings());
    expect(result.current).toEqual({ pole: 'south', rimHours: false });
  });

  it('only literal true turns the hours on; garbage reads defaults', () => {
    for (const raw of ['{"rimHours":"yes"}', '{"rimHours":1}', 'not json', '[]', '"pole"']) {
      seed(raw);
      const { result } = renderHook(() => useMapSettings());
      expect(result.current, raw).toEqual(DEFAULT_MAP_SETTINGS);
    }
  });

  it('keeps one snapshot object while nothing changed', () => {
    const { result, rerender } = renderHook(() => useMapSettings());
    const first = result.current;
    rerender();
    expect(result.current).toBe(first);
    act(() => setMapRimHours(true));
    expect(result.current).not.toBe(first);
  });

  it('picks up a write from another tab through the storage event', () => {
    const { result } = renderHook(() => useMapSettings());
    localStorage.setItem(KEY, JSON.stringify({ pole: 'south', rimHours: true }));
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: KEY }));
    });
    expect(result.current).toEqual({ pole: 'south', rimHours: true });
  });

  it('resetMapSettings forgets the stored object and returns to the defaults', () => {
    const { result } = renderHook(() => useMapSettings());
    act(() => setMapRimHours(true));
    act(() => setMapPole('south'));
    act(() => resetMapSettings());
    expect(result.current).toEqual(DEFAULT_MAP_SETTINGS);
    expect(localStorage.getItem(KEY)).toBeNull();
  });
});
