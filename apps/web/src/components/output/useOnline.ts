/**
 * `navigator.onLine` as React state, via useSyncExternalStore over the window
 * `online`/`offline` events (handoff README "Offline", round-22 item 12). The
 * three Add-to-calendar rows that open a website disable while the browser
 * reports itself offline and come back on the `online` event; there is no other
 * offline UI.
 *
 * The server snapshot is `true`: there is no SSR here, and assuming online
 * keeps the first paint identical to a connected one.
 */

import { useSyncExternalStore } from 'react';

function subscribe(onStoreChange: () => void): () => void {
  window.addEventListener('online', onStoreChange);
  window.addEventListener('offline', onStoreChange);
  return () => {
    window.removeEventListener('online', onStoreChange);
    window.removeEventListener('offline', onStoreChange);
  };
}

function getSnapshot(): boolean {
  return navigator.onLine;
}

function getServerSnapshot(): boolean {
  return true;
}

/** True while the browser reports a network; flips on the online/offline events. */
export function useOnline(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
