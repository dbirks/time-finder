// @vitest-environment jsdom
/** useOnline: navigator.onLine via useSyncExternalStore over online/offline. */

import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { useOnline } from './useOnline';

function setOnline(value: boolean): void {
  Object.defineProperty(navigator, 'onLine', { configurable: true, value });
}

afterEach(() => {
  setOnline(true);
});

describe('useOnline', () => {
  it('reads navigator.onLine and flips on the online/offline events', () => {
    setOnline(true);
    const { result } = renderHook(() => useOnline());
    expect(result.current).toBe(true);

    setOnline(false);
    act(() => {
      window.dispatchEvent(new Event('offline'));
    });
    expect(result.current).toBe(false);

    setOnline(true);
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(result.current).toBe(true);
  });

  it('unsubscribes on unmount', () => {
    const { result, unmount } = renderHook(() => useOnline());
    unmount();
    // After unmount no re-render happens and dispatching must not throw.
    setOnline(false);
    act(() => {
      window.dispatchEvent(new Event('offline'));
    });
    expect(result.current).toBe(true);
  });
});
