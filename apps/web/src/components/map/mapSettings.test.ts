// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { DEFAULT_MAP_SETTINGS, resetMapSettings, setMapPole, useMapSettings } from './mapSettings';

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

describe('map settings store (ADR-0014; ADR-0022 leaves only the pole)', () => {
  it('defaults to the north pole and writes nothing', () => {
    const { result } = renderHook(() => useMapSettings());
    expect(result.current).toEqual(DEFAULT_MAP_SETTINGS);
    expect(DEFAULT_MAP_SETTINGS).toEqual({ pole: 'north' });
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('setMapPole persists the pole and re-renders subscribers', () => {
    const { result } = renderHook(() => useMapSettings());
    expect(result.current.pole).toBe('north');

    act(() => setMapPole('south'));
    expect(result.current).toEqual({ pole: 'south' });
    expect(JSON.parse(localStorage.getItem(KEY) ?? '{}')).toEqual({ pole: 'south' });

    act(() => setMapPole('north'));
    expect(result.current).toEqual({ pole: 'north' });
    expect(JSON.parse(localStorage.getItem(KEY) ?? '{}')).toEqual({ pole: 'north' });
  });

  it('the snapshot has no night / marks / rimHours keys any more', () => {
    const { result } = renderHook(() => useMapSettings());
    expect(Object.keys(result.current)).toEqual(['pole']);
  });

  it('a payload from the rim-hours era keeps the pole and ignores the dead keys', () => {
    seed('{"pole":"south","rimHours":true,"night":"off","marks":"dots","skyRing":true}');
    const { result } = renderHook(() => useMapSettings());
    expect(result.current).toEqual({ pole: 'south' });
  });

  it('rimHours on its own reads as the default pole', () => {
    seed('{"rimHours":true}');
    const { result } = renderHook(() => useMapSettings());
    expect(result.current).toEqual(DEFAULT_MAP_SETTINGS);
  });

  it('garbage reads defaults instead of throwing', () => {
    for (const raw of ['not json', '[]', '"pole"', 'null', '{"pole":42}']) {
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
    act(() => setMapPole('south'));
    expect(result.current).not.toBe(first);
  });

  it('picks up a write from another tab through the storage event', () => {
    const { result } = renderHook(() => useMapSettings());
    localStorage.setItem(KEY, JSON.stringify({ pole: 'south' }));
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: KEY }));
    });
    expect(result.current).toEqual({ pole: 'south' });
  });

  it('resetMapSettings forgets the stored object and returns to the defaults', () => {
    const { result } = renderHook(() => useMapSettings());
    act(() => setMapPole('south'));
    act(() => resetMapSettings());
    expect(result.current).toEqual(DEFAULT_MAP_SETTINGS);
    expect(localStorage.getItem(KEY)).toBeNull();
  });
});
