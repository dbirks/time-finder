/**
 * React binding for the PWA state (contract: `usePwa(): PwaState`, backed by
 * useSyncExternalStore over pwaStore). The install row in Settings and the
 * update notice in the status line read this; `promptInstall()` /
 * `reloadToUpdate()` live in ./pwaStore.ts.
 */

import { useSyncExternalStore } from 'react';

import { getPwaState, subscribePwa, type PwaState } from './pwaStore';

export type { PwaState };

/** The app's PWA state: canInstall, ios, installed, updateReady, online. */
export function usePwa(): PwaState {
  return useSyncExternalStore(subscribePwa, getPwaState, getPwaState);
}
