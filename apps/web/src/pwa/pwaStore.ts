/**
 * PWA state and the service-worker handshake (ADR-0023 items 2–3;
 * design/handoff/README.md "Service worker", "Installing", "Installed app",
 * "Offline"). This module is the contract the Settings UI codes against:
 * `usePwa()` (in ./usePwa.ts), `promptInstall()`, `reloadToUpdate()` and
 * `startPwa()` (called once from main.tsx, app pages only).
 *
 * Registration happens only on the real host and only in production builds,
 * and the install row only shows on a host where installs may follow the
 * domain move (ADR-0023 item 2: installs from the old workers.dev address
 * must not follow the domain move). The only wall-clock reads go through
 * `now()` from clock.ts (the 30-minute update-check throttle).
 */

import { now } from '../clock';
import { ensureTier2Cities } from '../services';

declare global {
  interface WindowEventMap {
    /** Chromium's install prompt; kept by preventDefault (README "Installing"). */
    beforeinstallprompt: Event;
    /** Fired after the app was installed from the browser UI. */
    appinstalled: Event;
  }
}

/** Minimal shape of Chromium's BeforeInstallPromptEvent. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export interface PwaState {
  /**
   * The install row may show: not installed, and a kept prompt event or
   * iOS — and only on a host where installs may follow the domain move
   * (`installAllowedOn`, ADR-0023 item 2), whatever the build mode.
   */
  canInstall: boolean;
  /** iPhone/iPad (iPadOS reports MacIntel + touch points); iOS gets the steps sheet. */
  ios: boolean;
  /** Running installed: standalone / window-controls-overlay / iOS standalone. */
  installed: boolean;
  /** A waiting worker belongs to a NEWER build than this page. */
  updateReady: boolean;
  /** navigator.onLine; the calendar rows that open websites watch this. */
  online: boolean;
}

let state: PwaState = {
  canInstall: false,
  ios: false,
  installed: false,
  updateReady: false,
  online: true,
};

const listeners = new Set<() => void>();

function setState(patch: Partial<PwaState>): void {
  let changed = false;
  for (const key of Object.keys(patch) as (keyof PwaState)[]) {
    if (state[key] !== patch[key]) changed = true;
  }
  if (!changed) return;
  state = { ...state, ...patch };
  for (const listener of [...listeners]) listener();
}

/** Subscribe to state changes (useSyncExternalStore contract). */
export function subscribePwa(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Current snapshot; referentially stable between changes. */
export function getPwaState(): PwaState {
  return state;
}

// ---------------------------------------------------------------- detection

const IOS_DEVICE_UA = /iPhone|iPad|iPod/;
/** iOS builds of non-Safari browsers (they masquerade as Safari). */
const IOS_NON_SAFARI_UA = /CriOS|FxiOS|EdgiOS|OPiOS/;
const SAFARI_UA = /Safari/;
const CHROMIUM_UA = /Chrome|Chromium|Edg\/|OPR\//;

/**
 * iPhone/iPad/iPod in Safari, or iPadOS (MacIntel + touch points) in
 * Safari. iOS builds of other browsers (CriOS, FxiOS, EdgiOS, OPiOS) also
 * carry the device UA, but the steps shown are Safari's — they are not iOS
 * for this app (round-22 review).
 */
export function detectIos(nav: Navigator = navigator): boolean {
  const ua = nav.userAgent;
  const safari = SAFARI_UA.test(ua) && !IOS_NON_SAFARI_UA.test(ua) && !CHROMIUM_UA.test(ua);
  if (IOS_DEVICE_UA.test(ua)) return safari;
  return nav.platform === 'MacIntel' && nav.maxTouchPoints > 1 && safari;
}

/** Installed = standalone or window-controls-overlay display mode, or iOS. */
export function detectInstalled(): boolean {
  if (typeof matchMedia !== 'function') return false;
  const standalone = matchMedia('(display-mode: standalone)').matches;
  const wco = matchMedia('(display-mode: window-controls-overlay)').matches;
  const iOSStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return standalone || wco || iOSStandalone;
}

// ------------------------------------------------------- install (prompt)

let keptPrompt: BeforeInstallPromptEvent | null = null;

function onBeforeInstallPrompt(event: Event): void {
  // Keep the event and suppress Chrome's mini-infobar: no nagging (README).
  // preventDefault runs on every host, even where the row is hidden — the
  // browser must not show its own mini-infobar on the old workers.dev address.
  event.preventDefault();
  keptPrompt = event as BeforeInstallPromptEvent;
  refresh();
}

/**
 * Test-only: the page hostname (jsdom's `location` is not reconfigurable,
 * so tests inject it here). Pass null to fall back to window.location.
 */
let hostnameOverride: string | null = null;
export function __setHostnameForTests(hostname: string | null): void {
  hostnameOverride = hostname;
}

function currentHostname(): string {
  return hostnameOverride ?? window.location.hostname;
}

function onAppInstalled(): void {
  keptPrompt = null;
  refresh();
}

function refresh(): void {
  const installed = detectInstalled();
  const ios = detectIos();
  setState({
    installed,
    ios,
    online: navigator.onLine,
    // ADR-0023 item 2: installs from the old workers.dev address never move
    // to the new domain, so no install row there — iOS steps included.
    canInstall: installAllowedOn(currentHostname()) && !installed && (keptPrompt !== null || ios),
  });
  if (installed) installedSideEffects();
}

/**
 * Run the browser's install prompt. Resolves after the choice is known; the
 * install row hides once the choice is "accepted" (or on `appinstalled`).
 * Does nothing when no prompt event was kept (e.g. the iOS path, whose row
 * opens the steps sheet instead — the caller decides that from `ios`).
 */
export async function promptInstall(): Promise<void> {
  const event = keptPrompt;
  if (event === null) return;
  try {
    await event.prompt();
    const choice = await event.userChoice;
    if (choice.outcome === 'accepted') {
      keptPrompt = null;
      refresh();
    }
  } catch {
    // The browser refused the prompt; keep the event so the row can retry.
  }
}

// ------------------------------------------------------------- updates

const UPDATE_CHECK_INTERVAL_MS = 30 * 60 * 1000;
let lastUpdateCheckMs = Number.NEGATIVE_INFINITY;
let registration: ServiceWorkerRegistration | null = null;
let reloadRequested = false;
/** True when the page already had a controller when startPwa() ran. */
let controlledAtStart = false;

function currentPageEntry(): string | null {
  const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
  if (script === null) return null;
  return new URL(script.src, window.location.href).pathname;
}

const GET_ENTRY_TIMEOUT_MS = 2000;

/** Ask a worker for its entry script path (the worker answers on ports[0]). */
function askEntry(worker: ServiceWorker | null): Promise<string | null> {
  return new Promise((resolve) => {
    if (worker === null || typeof MessageChannel !== 'function') {
      resolve(null);
      return;
    }
    const channel = new MessageChannel();
    const timer = setTimeout(() => resolve(null), GET_ENTRY_TIMEOUT_MS);
    channel.port1.onmessage = (event: MessageEvent) => {
      clearTimeout(timer);
      resolve(typeof event.data === 'string' ? event.data : null);
    };
    worker.postMessage({ type: 'GET_ENTRY' }, [channel.port2]);
  });
}

/**
 * A waiting worker: same entry script as this page's own module script (the
 * normal case — navigations are network-first, so both come from one build)
 * → post SKIP_WAITING and let it take over quietly, no notice, no reload
 * (ADR-0023 item 3). A different entry → the page really is older: show the
 * update notice. The first-ever install (no controller) never shows a notice.
 */
async function inspectWaiting(reg: ServiceWorkerRegistration): Promise<void> {
  const waiting = reg.waiting;
  if (waiting === null || waiting === undefined) return;
  const entry = await askEntry(waiting);
  if (entry === null) return;
  if (entry === currentPageEntry()) {
    waiting.postMessage({ type: 'SKIP_WAITING' });
  } else if (navigator.serviceWorker.controller !== null) {
    setState({ updateReady: true });
  }
}

function onWorkerUpdateFound(): void {
  const installing = registration?.installing;
  if (installing === null || installing === undefined) return;
  installing.addEventListener('statechange', () => {
    const reg = registration;
    if (reg !== null && installing.state === 'installed' && reg.waiting !== null) {
      void inspectWaiting(reg);
    }
  });
}

/** Posts SKIP_WAITING to the waiting worker; the reload happens on
 *  controllerchange, and only because this was requested (README "Updates").
 *  With nothing waiting there is no event to wait for: reload once. */
export function reloadToUpdate(): void {
  if (reloadRequested) return;
  reloadRequested = true;
  const waiting = registration?.waiting ?? null;
  if (waiting !== null) {
    waiting.postMessage({ type: 'SKIP_WAITING' });
  } else {
    // Nothing waiting (e.g. the notice came from another tab's takeover):
    // waiting for an event that never comes would strand the user.
    reloadPage();
  }
}

/**
 * Two tabs (round-22 review): tab B (new build) lets its new worker take
 * over quietly, so tab A (old build) never hears about it through the
 * waiting-worker handshake. When a controllerchange arrives that was not
 * requested here and the page had a controller before, ask the new
 * controller for its entry: a different entry set means this page is old.
 */
async function inspectNewController(): Promise<void> {
  const controller = navigator.serviceWorker.controller;
  if (controller === null) return;
  const entry = await askEntry(controller);
  if (entry === null) return;
  if (entry !== currentPageEntry()) setState({ updateReady: true });
}

function onControllerChange(): void {
  if (reloadRequested) {
    reloadPage();
    return;
  }
  if (controlledAtStart) void inspectNewController();
}

/** The one place the app reloads; swapped by the tests (location is unforgeable in jsdom). */
function defaultReload(): void {
  window.location.reload();
}
let reloadPage: () => void = defaultReload;

/** Test-only: replace the page reload. Pass null to restore. Not app contract. */
export function __setReloadForTests(fn: (() => void) | null): void {
  reloadPage = fn ?? defaultReload;
}

async function checkForUpdate(): Promise<void> {
  const t = now(); // clock.ts: the only time source (task rule)
  if (t - lastUpdateCheckMs < UPDATE_CHECK_INTERVAL_MS) return;
  lastUpdateCheckMs = t;
  if (registration === null) return;
  try {
    await registration.update();
  } catch {
    // Offline or gone: try again at the next visibility change.
  }
}

function onVisibilityChange(): void {
  if (document.visibilityState === 'visible') void checkForUpdate();
}

// ------------------------------------------------------------- registration

export const REGISTRATION_HOSTS: readonly string[] = ['timezonepie.com', 'localhost', '127.0.0.1'];

/**
 * Pure: the hosts where an install may follow the domain move (ADR-0023
 * item 2) — timezonepie.com, localhost and 127.0.0.1. Exact match only, so
 * `www.timezonepie.com` and any `*.workers.dev` address are excluded.
 */
export function installAllowedOn(hostname: string): boolean {
  return REGISTRATION_HOSTS.includes(hostname);
}

/** Production only, and only where installs may follow the domain (ADR-0023 item 2). */
export function shouldRegisterWorker(hostname: string, prod: boolean): boolean {
  return prod && installAllowedOn(hostname);
}

async function registerWorker(): Promise<void> {
  if (navigator.serviceWorker === undefined) return;
  try {
    registration = await navigator.serviceWorker.register('/sw.js');
    registration.addEventListener('updatefound', onWorkerUpdateFound);
    await inspectWaiting(registration);
  } catch {
    registration = null; // unsupported/offline: the app stays fully usable
  }
}

// --------------------------------------------------- installed side effects

let sideEffectsDone = false;

type IdleWindow = Window & {
  requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number;
};

/**
 * Running installed (README "Service worker"): keep the saved zones from
 * being evicted, and warm the tier-2 city catalogue once at idle so offline
 * search is complete — the worker caches the chunk on its first fetch.
 */
function installedSideEffects(): void {
  if (sideEffectsDone || !state.installed) return;
  sideEffectsDone = true;
  void navigator.storage?.persist?.().catch(() => undefined);
  const w = window as unknown as IdleWindow;
  const start = () => {
    void ensureTier2Cities();
  };
  if (typeof w.requestIdleCallback === 'function') w.requestIdleCallback(start, { timeout: 4000 });
  else setTimeout(start, 1500);
}

// ------------------------------------------------------------------ start

const DISPLAY_MODE_QUERIES = [
  '(display-mode: standalone)',
  '(display-mode: window-controls-overlay)',
];
let displayModeLists: MediaQueryList[] = [];
let started = false;

function onOnlineChange(): void {
  setState({ online: navigator.onLine });
}

function onDisplayModeChange(): void {
  refresh();
}

/**
 * Add every listener and register the worker. Called once from main.tsx,
 * right after the first render, for the app pages only (not the #demo-*
 * pages). Idempotent.
 */
export function startPwa(): void {
  if (started) return;
  started = true;
  controlledAtStart =
    navigator.serviceWorker !== undefined && navigator.serviceWorker.controller !== null;
  window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
  window.addEventListener('appinstalled', onAppInstalled);
  window.addEventListener('online', onOnlineChange);
  window.addEventListener('offline', onOnlineChange);
  document.addEventListener('visibilitychange', onVisibilityChange);
  if (navigator.serviceWorker !== undefined) {
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
  }
  if (typeof matchMedia === 'function') {
    displayModeLists = DISPLAY_MODE_QUERIES.map((query) => matchMedia(query));
    for (const mql of displayModeLists) mql.addEventListener('change', onDisplayModeChange);
  }
  refresh();
  if (shouldRegisterWorker(currentHostname(), import.meta.env.PROD)) {
    void registerWorker();
  }
}

/**
 * Test-only: undo everything startPwa() did (listeners, kept event, flags,
 * registration). Not part of the app contract; do not call from the app.
 */
export function resetPwaForTests(): void {
  started = false;
  sideEffectsDone = false;
  hostnameOverride = null;
  reloadRequested = false;
  controlledAtStart = false;
  keptPrompt = null;
  registration = null;
  reloadPage = defaultReload;
  lastUpdateCheckMs = Number.NEGATIVE_INFINITY;
  window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
  window.removeEventListener('appinstalled', onAppInstalled);
  window.removeEventListener('online', onOnlineChange);
  window.removeEventListener('offline', onOnlineChange);
  document.removeEventListener('visibilitychange', onVisibilityChange);
  if (navigator.serviceWorker !== undefined) {
    navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
  }
  for (const mql of displayModeLists) mql.removeEventListener('change', onDisplayModeChange);
  displayModeLists = [];
  setState({ canInstall: false, ios: false, installed: false, updateReady: false, online: true });
}
