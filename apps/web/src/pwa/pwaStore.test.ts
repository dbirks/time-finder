// @vitest-environment jsdom
/**
 * PWA rules (task r22-sw item 3 / README "Installing", "Installed app",
 * "Service worker › Updates"): install-row visibility, iOS detection, the
 * kept beforeinstallprompt, registration gating, the 30-minute update
 * check, the waiting-worker handshake and the reload-on-controllerchange
 * rule. All with fakes; time comes from clock.ts's now(), so the throttle
 * is driven with setClockOffset.
 */

import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { setClockOffset } from '../clock';
import {
  __setHostnameForTests,
  __setReloadForTests,
  detectInstalled,
  detectIos,
  getPwaState,
  installAllowedOn,
  promptInstall,
  reloadToUpdate,
  resetPwaForTests,
  shouldRegisterWorker,
  startPwa,
} from './pwaStore';

const { ensureTier2CitiesMock } = vi.hoisted(() => ({ ensureTier2CitiesMock: vi.fn() }));
vi.mock('../services', () => ({ ensureTier2Cities: ensureTier2CitiesMock }));

type Listener = (event?: unknown) => void;

// ------------------------------------------------------------------- fakes

class FakeWorker {
  readonly posts: Array<{ data: unknown; ports?: readonly MessagePort[] | undefined }> = [];
  state = 'activated';
  private listeners = new Map<string, Listener[]>();
  constructor(private readonly entry: string | null = null) {}
  addEventListener(type: string, listener: Listener): void {
    const list = this.listeners.get(type) ?? [];
    list.push(listener);
    this.listeners.set(type, list);
  }
  removeEventListener(type: string, listener: Listener): void {
    const list = this.listeners.get(type);
    if (list !== undefined)
      this.listeners.set(
        type,
        list.filter((l) => l !== listener),
      );
  }
  postMessage(data: unknown, transfer?: unknown[]): void {
    this.posts.push({
      data,
      ports: Array.isArray(transfer) ? (transfer as MessagePort[]) : undefined,
    });
    const record = data as { type?: string } | null;
    if (record?.type === 'GET_ENTRY' && this.entry !== null && transfer !== undefined) {
      const port = transfer[0] as MessagePort | undefined;
      if (port instanceof MessagePort) queueMicrotask(() => port.postMessage(this.entry));
    }
  }
  emit(type: string, event?: unknown): void {
    for (const listener of this.listeners.get(type) ?? []) listener(event);
  }
  postedData(): unknown[] {
    return this.posts.map((p) => p.data);
  }
}

class FakeRegistration {
  waiting: FakeWorker | null = null;
  installing: FakeWorker | null = null;
  update = vi.fn(async () => undefined);
  private listeners = new Map<string, Listener[]>();
  addEventListener(type: string, listener: Listener): void {
    const list = this.listeners.get(type) ?? [];
    list.push(listener);
    this.listeners.set(type, list);
  }
  emit(type: string, event?: unknown): void {
    for (const listener of this.listeners.get(type) ?? []) listener(event);
  }
}

interface FakeServiceWorker {
  controller: FakeWorker | null;
  register: ReturnType<typeof vi.fn>;
  addEventListener: (type: string, listener: Listener) => void;
  removeEventListener: (type: string, listener: Listener) => void;
  emit: (type: string) => void;
}

function stubServiceWorker(
  opts: { controller?: FakeWorker | null; registration?: FakeRegistration } = {},
): {
  sw: FakeServiceWorker;
  reg: FakeRegistration;
} {
  const reg = opts.registration ?? new FakeRegistration();
  const swListeners = new Map<string, Listener[]>();
  const sw: FakeServiceWorker = {
    controller: opts.controller ?? null,
    register: vi.fn(async () => reg),
    addEventListener: (type, listener) => {
      const list = swListeners.get(type) ?? [];
      list.push(listener);
      swListeners.set(type, list);
    },
    removeEventListener: (type, listener) => {
      const list = swListeners.get(type);
      if (list !== undefined)
        swListeners.set(
          type,
          list.filter((l) => l !== listener),
        );
    },
    emit: (type) => {
      for (const listener of swListeners.get(type) ?? []) listener();
    },
  };
  Object.defineProperty(navigator, 'serviceWorker', {
    value: sw,
    configurable: true,
    writable: true,
  });
  return { sw, reg };
}

interface MatchMediaStub {
  set: (query: string, matches: boolean) => void;
}

function stubMatchMedia(modes: Record<string, boolean> = {}): MatchMediaStub {
  const entries = new Map<string, { matches: boolean; listeners: Set<Listener> }>();
  vi.stubGlobal('matchMedia', (query: string) => {
    let entry = entries.get(query);
    if (entry === undefined) {
      entry = { matches: modes[query] ?? false, listeners: new Set() };
      entries.set(query, entry);
    }
    const current = entry;
    return {
      media: query,
      get matches(): boolean {
        return current.matches;
      },
      onchange: null,
      addEventListener: (_type: string, listener: Listener) => {
        current.listeners.add(listener);
      },
      removeEventListener: (_type: string, listener: Listener) => {
        current.listeners.delete(listener);
      },
      dispatchEvent: () => true,
      addListener: () => undefined,
      removeListener: () => undefined,
    };
  });
  return {
    set(query: string, matches: boolean): void {
      const entry = entries.get(query);
      if (entry === undefined) return;
      entry.matches = matches;
      for (const listener of [...entry.listeners]) listener();
    },
  };
}

// Property stubbing with restoration (jsdom's navigator/location are picky).
const restoreProps: Array<() => void> = [];
function stubProp(obj: object, prop: string, value: unknown): void {
  const descriptor = Object.getOwnPropertyDescriptor(obj, prop);
  Object.defineProperty(obj, prop, { value, configurable: true, writable: true });
  restoreProps.push(() => {
    if (descriptor !== undefined) Object.defineProperty(obj, prop, descriptor);
    else delete (obj as Record<string, unknown>)[prop];
  });
}

function stubUserAgent(userAgent: string, extra: Record<string, unknown> = {}): void {
  stubProp(navigator, 'userAgent', userAgent);
  for (const [key, value] of Object.entries(extra)) stubProp(navigator, key, value);
}

const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const MAC_SAFARI_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15';

function fakeBip(outcome: 'accepted' | 'dismissed' = 'accepted'): {
  event: Event;
  prompt: ReturnType<typeof vi.fn>;
  preventDefault: ReturnType<typeof vi.fn>;
} {
  const prompt = vi.fn(async () => undefined);
  const preventDefault = vi.fn();
  const event = new Event('beforeinstallprompt', { cancelable: true });
  event.preventDefault = preventDefault;
  Object.defineProperty(event, 'prompt', { value: prompt });
  Object.defineProperty(event, 'userChoice', { value: Promise.resolve({ outcome }) });
  return { event, prompt, preventDefault };
}

/** The entry script of "this page", as index.html carries it after a build. */
function setPageEntry(path: string): void {
  document.head.innerHTML = '';
  const script = document.createElement('script');
  script.type = 'module';
  script.src = path;
  document.head.appendChild(script);
}

/** Let the pending microtasks/timers of registerWorker/askEntry settle. */
const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  stubMatchMedia();
  setPageEntry('/assets/index-current123.js');
});

afterEach(() => {
  for (const restore of restoreProps.splice(0).reverse()) restore();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  resetPwaForTests();
  setClockOffset(0);
});

// ------------------------------------------------------------------ tests

describe('iOS and installed detection', () => {
  test('iPhone/iPad/iPod user agents are iOS', () => {
    expect(detectIos({ userAgent: IPHONE_UA } as Navigator)).toBe(true);
    expect(
      detectIos({
        userAgent: 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) Safari/604.1',
      } as Navigator),
    ).toBe(true);
  });

  test('MacIntel with touch points in Safari is iPadOS', () => {
    expect(
      detectIos({ userAgent: MAC_SAFARI_UA, platform: 'MacIntel', maxTouchPoints: 5 } as Navigator),
    ).toBe(true);
  });

  test('MacIntel touch in a non-Safari browser, or without touch, is not iOS', () => {
    expect(
      detectIos({
        userAgent: `${MAC_SAFARI_UA.replace('Safari/605.1.15', 'Chrome/120.0.0.0 Safari/605.1.15')}`,
        platform: 'MacIntel',
        maxTouchPoints: 5,
      } as Navigator),
    ).toBe(false);
    expect(
      detectIos({ userAgent: MAC_SAFARI_UA, platform: 'MacIntel', maxTouchPoints: 0 } as Navigator),
    ).toBe(false);
    expect(
      detectIos({
        userAgent:
          'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
        platform: 'Linux',
        maxTouchPoints: 0,
      } as Navigator),
    ).toBe(false);
  });

  test("iOS builds of other browsers on iPhone/iPad are not iOS (the steps are Safari's)", () => {
    const base =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
    for (const token of ['CriOS/122.0', 'FxiOS/122.0', 'EdgiOS/122.0', 'OPiOS/122.0']) {
      const ua = `${base} Version/17.0 Mobile/15E148 Safari/604.1 ${token}`;
      expect(detectIos({ userAgent: ua } as Navigator), token).toBe(false);
    }
    // Plain Safari on the same device still is.
    expect(
      detectIos({ userAgent: `${base} Version/17.0 Mobile/15E148 Safari/604.1` } as Navigator),
    ).toBe(true);
  });

  test('installed = standalone or window-controls-overlay display mode, or iOS standalone', () => {
    expect(detectInstalled()).toBe(false);
    stubMatchMedia({ '(display-mode: standalone)': true });
    expect(detectInstalled()).toBe(true);
    stubMatchMedia({ '(display-mode: window-controls-overlay)': true });
    expect(detectInstalled()).toBe(true);
    stubMatchMedia();
    stubProp(navigator, 'standalone', true);
    expect(detectInstalled()).toBe(true);
  });
});
describe('install row rules (README "Installing")', () => {
  test('nothing shows without a prompt event or iOS', () => {
    startPwa();
    expect(getPwaState().canInstall).toBe(false);
  });

  test('beforeinstallprompt is preventDefault-ed and kept; appinstalled drops it', () => {
    const { event, preventDefault } = fakeBip();
    startPwa();
    window.dispatchEvent(event);
    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(getPwaState().canInstall).toBe(true);
    window.dispatchEvent(new Event('appinstalled'));
    expect(getPwaState().canInstall).toBe(false);
  });

  test('iOS alone enables the row (the sheet path)', () => {
    stubUserAgent(IPHONE_UA);
    startPwa();
    expect(getPwaState().ios).toBe(true);
    expect(getPwaState().canInstall).toBe(true);
  });

  test('the installed app never shows the row, even with a kept prompt event', () => {
    stubMatchMedia({ '(display-mode: standalone)': true });
    startPwa();
    window.dispatchEvent(fakeBip().event);
    expect(getPwaState().installed).toBe(true);
    expect(getPwaState().canInstall).toBe(false);
  });

  test('promptInstall calls prompt and hides the row only when accepted', async () => {
    const accepted = fakeBip('accepted');
    startPwa();
    window.dispatchEvent(accepted.event);
    await promptInstall();
    expect(accepted.prompt).toHaveBeenCalledTimes(1);
    expect(getPwaState().canInstall).toBe(false);

    resetPwaForTests();
    const dismissed = fakeBip('dismissed');
    startPwa();
    window.dispatchEvent(dismissed.event);
    await promptInstall();
    expect(dismissed.prompt).toHaveBeenCalledTimes(1);
    expect(getPwaState().canInstall).toBe(true); // stays for the next try
  });

  test('promptInstall without a kept event does nothing', async () => {
    startPwa();
    await expect(promptInstall()).resolves.toBeUndefined();
  });

  test('online/offline events update the state', () => {
    startPwa();
    expect(getPwaState().online).toBe(true);
    stubProp(navigator, 'onLine', false);
    window.dispatchEvent(new Event('offline'));
    expect(getPwaState().online).toBe(false);
    stubProp(navigator, 'onLine', true);
    window.dispatchEvent(new Event('online'));
    expect(getPwaState().online).toBe(true);
  });
});

describe('install row is host-gated (r22-gate, ADR-0023 item 2)', () => {
  test('installAllowedOn: exact hosts only, whatever the build mode', () => {
    expect(installAllowedOn('timezonepie.com')).toBe(true);
    expect(installAllowedOn('localhost')).toBe(true);
    expect(installAllowedOn('127.0.0.1')).toBe(true);
    expect(installAllowedOn('time-finder.pig.workers.dev')).toBe(false);
    expect(installAllowedOn('www.timezonepie.com')).toBe(false);
    expect(installAllowedOn('')).toBe(false);
    expect(installAllowedOn('not-timezonepie.com')).toBe(false);
  });

  test('iPhone on time-finder.pig.workers.dev: ios stays true, canInstall is false', () => {
    __setHostnameForTests('time-finder.pig.workers.dev');
    stubUserAgent(IPHONE_UA);
    startPwa();
    expect(getPwaState().ios).toBe(true);
    expect(getPwaState().canInstall).toBe(false);
  });

  test('a kept beforeinstallprompt on the old address: row hidden, preventDefault still runs', () => {
    __setHostnameForTests('time-finder.pig.workers.dev');
    const { event, preventDefault } = fakeBip();
    startPwa();
    window.dispatchEvent(event);
    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(getPwaState().canInstall).toBe(false);
  });

  test('on timezonepie.com both paths show the row', () => {
    __setHostnameForTests('timezonepie.com');
    startPwa();
    window.dispatchEvent(fakeBip().event);
    expect(getPwaState().canInstall).toBe(true);

    resetPwaForTests();
    __setHostnameForTests('timezonepie.com');
    stubUserAgent(IPHONE_UA);
    startPwa();
    expect(getPwaState().ios).toBe(true);
    expect(getPwaState().canInstall).toBe(true);
  });

  test('www.timezonepie.com shows no row (the Worker 301s to the apex)', () => {
    __setHostnameForTests('www.timezonepie.com');
    stubUserAgent(IPHONE_UA);
    startPwa();
    window.dispatchEvent(fakeBip().event);
    expect(getPwaState().canInstall).toBe(false);
  });

  test('the host gate is independent of the build mode (PROD stubbed either way)', () => {
    __setHostnameForTests('time-finder.pig.workers.dev');
    vi.stubEnv('PROD', true);
    startPwa();
    window.dispatchEvent(fakeBip().event);
    expect(getPwaState().canInstall).toBe(false);

    resetPwaForTests();
    __setHostnameForTests('localhost');
    vi.stubEnv('PROD', false);
    stubUserAgent(IPHONE_UA);
    startPwa();
    expect(getPwaState().canInstall).toBe(true);
  });
});

describe('registration gating (ADR-0023 item 2)', () => {
  test('only timezonepie.com, localhost and 127.0.0.1, production only', () => {
    expect(shouldRegisterWorker('timezonepie.com', true)).toBe(true);
    expect(shouldRegisterWorker('localhost', true)).toBe(true);
    expect(shouldRegisterWorker('127.0.0.1', true)).toBe(true);
    expect(shouldRegisterWorker('time-finder.pig.workers.dev', true)).toBe(false);
    expect(shouldRegisterWorker('www.timezonepie.com', true)).toBe(false);
    expect(shouldRegisterWorker('timezonepie.com', false)).toBe(false);
  });

  test('no registration in dev, even on the real host', async () => {
    const { sw } = stubServiceWorker();
    startPwa(); // import.meta.env.PROD is false under vitest
    await flush();
    expect(sw.register).not.toHaveBeenCalled();
  });

  test('registers /sw.js after start in production (jsdom host is localhost)', async () => {
    vi.stubEnv('PROD', true);
    const { sw } = stubServiceWorker();
    startPwa();
    await flush();
    expect(sw.register).toHaveBeenCalledWith('/sw.js');
  });

  test('startPwa is idempotent', async () => {
    vi.stubEnv('PROD', true);
    const { sw } = stubServiceWorker();
    startPwa();
    startPwa();
    await flush();
    expect(sw.register).toHaveBeenCalledTimes(1);
  });
});

describe('update check and waiting worker (README "Service worker › Updates")', () => {
  test('registration.update() when the page becomes visible, at most every 30 minutes', async () => {
    vi.stubEnv('PROD', true);
    const { reg } = stubServiceWorker();
    startPwa();
    await flush();
    document.dispatchEvent(new Event('visibilitychange'));
    await flush();
    expect(reg.update).toHaveBeenCalledTimes(1);
    setClockOffset(29 * 60 * 1000); // 29 min later: still throttled
    document.dispatchEvent(new Event('visibilitychange'));
    await flush();
    expect(reg.update).toHaveBeenCalledTimes(1);
    setClockOffset(31 * 60 * 1000); // 31 min after the first check: allowed
    document.dispatchEvent(new Event('visibilitychange'));
    await flush();
    expect(reg.update).toHaveBeenCalledTimes(2);
  });

  test('a waiting worker from the SAME build takes over quietly', async () => {
    vi.stubEnv('PROD', true);
    const waiting = new FakeWorker('/assets/index-current123.js');
    const { reg } = stubServiceWorker({
      controller: new FakeWorker('/assets/index-current123.js'),
    });
    reg.waiting = waiting;
    startPwa();
    await flush();
    await flush();
    expect(waiting.postedData()).toContainEqual({ type: 'SKIP_WAITING' });
    expect(getPwaState().updateReady).toBe(false);
  });

  test('a waiting worker from a DIFFERENT build sets updateReady', async () => {
    vi.stubEnv('PROD', true);
    const waiting = new FakeWorker('/assets/index-OLD456.js');
    const { reg } = stubServiceWorker({
      controller: new FakeWorker('/assets/index-current123.js'),
    });
    reg.waiting = waiting;
    startPwa();
    await flush();
    await flush();
    expect(getPwaState().updateReady).toBe(true);
    // Only the GET_ENTRY probe went out — no silent SKIP_WAITING takeover.
    expect(waiting.postedData()).toEqual([{ type: 'GET_ENTRY' }]);
  });

  test('the first-ever install (no controller) never shows a notice', async () => {
    vi.stubEnv('PROD', true);
    const waiting = new FakeWorker('/assets/index-OLD456.js');
    const { reg } = stubServiceWorker({ controller: null });
    reg.waiting = waiting;
    startPwa();
    await flush();
    await flush();
    expect(getPwaState().updateReady).toBe(false);
  });

  test('reloadToUpdate posts SKIP_WAITING; controllerchange reloads once, and only then', async () => {
    vi.stubEnv('PROD', true);
    const reload = vi.fn();
    __setReloadForTests(reload);
    const waiting = new FakeWorker('/assets/index-OLD456.js');
    const { sw, reg } = stubServiceWorker({
      controller: new FakeWorker('/assets/index-current123.js'),
    });
    reg.waiting = waiting;
    startPwa();
    await flush();

    // A controllerchange on its own must not reload.
    sw.emit('controllerchange');
    expect(reload).not.toHaveBeenCalled();

    reloadToUpdate();
    await flush();
    expect(waiting.postedData()).toContainEqual({ type: 'SKIP_WAITING' });
    sw.emit('controllerchange');
    expect(reload).toHaveBeenCalledTimes(1);
  });

  test('reloadToUpdate without a waiting worker reloads the page once, not never', async () => {
    vi.stubEnv('PROD', true);
    const reload = vi.fn();
    __setReloadForTests(reload);
    stubServiceWorker(); // no waiting worker
    startPwa();
    await flush();
    reloadToUpdate();
    await flush();
    expect(reload).toHaveBeenCalledTimes(1);
    reloadToUpdate(); // guarded: the page reloads only once
    await flush();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  test('a controllerchange from another tab sets updateReady when the entry differs', async () => {
    vi.stubEnv('PROD', true);
    const { sw } = stubServiceWorker({
      controller: new FakeWorker('/assets/index-current123.js'),
    });
    startPwa();
    await flush();
    // Tab B (new build) took over quietly: the page never asked for this.
    const newController = new FakeWorker('/assets/index-NEW789.js');
    sw.controller = newController;
    sw.emit('controllerchange');
    await flush();
    expect(getPwaState().updateReady).toBe(true);
    expect(newController.postedData()).toContainEqual({ type: 'GET_ENTRY' });
  });

  test('a controllerchange to the SAME entry changes nothing', async () => {
    vi.stubEnv('PROD', true);
    const { sw } = stubServiceWorker({
      controller: new FakeWorker('/assets/index-current123.js'),
    });
    startPwa();
    await flush();
    const newController = new FakeWorker('/assets/index-current123.js');
    sw.controller = newController;
    sw.emit('controllerchange');
    await flush();
    expect(getPwaState().updateReady).toBe(false);
    expect(newController.postedData()).toContainEqual({ type: 'GET_ENTRY' });
  });

  test('the first controllerchange (page had no controller) never asks', async () => {
    vi.stubEnv('PROD', true);
    const { sw } = stubServiceWorker({ controller: null });
    startPwa();
    await flush();
    const worker = new FakeWorker('/assets/index-NEW789.js');
    sw.controller = worker;
    sw.emit('controllerchange');
    await flush();
    expect(getPwaState().updateReady).toBe(false);
    expect(worker.posts).toHaveLength(0);
  });
});

describe('installed side effects (README "Service worker › Storage", "Offline completeness")', () => {
  test('persist() quietly and the tier-2 catalogue at idle', async () => {
    stubMatchMedia({ '(display-mode: standalone)': true });
    const persist = vi.fn(async () => true);
    stubProp(navigator, 'storage', { persist });
    const idle = vi.fn((cb: () => void) => {
      cb();
      return 0;
    });
    stubProp(window, 'requestIdleCallback', idle);
    startPwa();
    await flush();
    expect(persist).toHaveBeenCalledTimes(1);
    expect(idle).toHaveBeenCalledTimes(1);
    expect(ensureTier2CitiesMock).toHaveBeenCalledTimes(1);
  });

  test('the side effects run only once, and not when not installed', async () => {
    const persist = vi.fn(async () => true);
    stubProp(navigator, 'storage', { persist });
    stubProp(
      window,
      'requestIdleCallback',
      vi.fn((cb: () => void) => (cb(), 0)),
    );
    startPwa(); // not installed
    await flush();
    expect(persist).not.toHaveBeenCalled();
    expect(ensureTier2CitiesMock).not.toHaveBeenCalled();
  });
});
