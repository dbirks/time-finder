import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  clockOffsetMs,
  msUntilNextTick,
  now,
  setClockOffset,
  subscribeClock,
  syncClock,
} from './clock';

const T0 = Date.parse('2026-12-09T02:00:00.000Z');

/** A `Response`-shaped stub: `syncClock` only reads `headers.get('Date')`. */
function stubFetch(dateHeader: string | null): typeof fetch {
  const response = {
    headers: { get: (name: string) => (name === 'Date' ? dateHeader : null) },
  } as unknown as Response;
  return (async () => response) as unknown as typeof fetch;
}

/** HTTP date strings need whole seconds; build them from epoch ms. */
function httpDate(ms: number): string {
  return new Date(ms).toUTCString();
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(T0));
  setClockOffset(0);
});

afterEach(() => {
  vi.useRealTimers();
  setClockOffset(0);
});

describe('now()', () => {
  it('is the device clock until syncClock finds a skew', () => {
    expect(now()).toBe(T0);
    expect(clockOffsetMs()).toBe(0);
  });

  it('adds the stored offset', () => {
    setClockOffset(-7_200_000);
    expect(now()).toBe(T0 - 7_200_000);
  });
});

describe('syncClock', () => {
  it('stores the difference when the Date header is off by more than 2 s', async () => {
    expect(await syncClock(stubFetch(httpDate(T0 + 30_000)))).toBe(30_000);
    expect(clockOffsetMs()).toBe(30_000);
    expect(now()).toBe(T0 + 30_000);
  });

  it('stores a negative offset too', async () => {
    expect(await syncClock(stubFetch(httpDate(T0 - 3_600_000)))).toBe(-3_600_000);
    expect(now()).toBe(T0 - 3_600_000);
  });

  it('ignores a gap of 2 s or less (header resolution and latency)', async () => {
    expect(await syncClock(stubFetch(httpDate(T0 + 2_000)))).toBe(0);
    expect(await syncClock(stubFetch(httpDate(T0 + 1_000)))).toBe(0);
    expect(await syncClock(stubFetch(httpDate(T0 - 2_000)))).toBe(0);
    expect(clockOffsetMs()).toBe(0);
  });

  it('corrects half the round trip', async () => {
    // Request sent at T0, answered 4 s later. The header was stamped
    // mid-flight (device time T0 + 2 s) and says the server clock read
    // T0 + 9 s then, so at receivedAt = T0 + 4 s the server reads T0 + 11 s.
    // The offset is 7 s — not the naive 5 s, and not the wrong-sign 3 s.
    const clock = vi.spyOn(Date, 'now');
    clock.mockReturnValueOnce(T0).mockReturnValue(T0 + 4_000);
    const offset = await syncClock(stubFetch(httpDate(T0 + 9_000)));
    expect(offset).toBe(7_000);
    expect(clockOffsetMs()).toBe(7_000);
    clock.mockRestore();
  });

  it('pins the mid-flight correction sign: a send-time header after a 4 s round trip is exactly at the threshold', async () => {
    // Header = the device time at send (T0). Stamped mid-flight, so at
    // receivedAt = T0 + 4 s the server clock reads T0 + 2 s: skew =
    // (T0 + 2 s) − (T0 + 4 s) = −2 s — exactly the 2 s threshold (Date
    // headers have 1 s resolution), so nothing is stored. The wrong-sign
    // version would compute −6 s and store it.
    const clock = vi.spyOn(Date, 'now');
    clock.mockReturnValueOnce(T0).mockReturnValue(T0 + 4_000);
    expect(await syncClock(stubFetch(httpDate(T0)))).toBe(0);
    expect(clockOffsetMs()).toBe(0);
    clock.mockRestore();
  });

  it('stores an integer offset for odd round trips (no fractional epoch ms)', async () => {
    // Regression (hotfix-clock): an odd round trip makes halfRTT fractional,
    // so the raw skew can end in .5 ms. The stored offset must be a whole
    // number and now() must stay a safe integer.
    for (const rtt of [3, 4_001]) {
      setClockOffset(0);
      const clock = vi.spyOn(Date, 'now');
      // sentAt = T0, receivedAt = T0 + rtt.
      clock.mockReturnValueOnce(T0).mockReturnValue(T0 + rtt);
      const offset = await syncClock(stubFetch(httpDate(T0 + 9_000)));
      expect(Number.isSafeInteger(offset)).toBe(true);
      expect(offset).toBe(Math.round(9_000 + rtt / 2 - rtt));
      expect(Number.isSafeInteger(now())).toBe(true);
      clock.mockRestore();
    }
  });

  it('keeps offset 0 when the Date header is absent', async () => {
    expect(await syncClock(stubFetch(null))).toBe(0);
    expect(clockOffsetMs()).toBe(0);
  });

  it('keeps offset 0 when the Date header is unparseable', async () => {
    expect(await syncClock(stubFetch('not a date'))).toBe(0);
    expect(clockOffsetMs()).toBe(0);
  });

  it('keeps offset 0 and keeps an existing offset when the request fails', async () => {
    const failing = (async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch;
    setClockOffset(5_000);
    expect(await syncClock(failing)).toBe(0);
    expect(clockOffsetMs()).toBe(5_000);
  });

  it('issues a no-store HEAD on the app origin', async () => {
    const urls: unknown[] = [];
    const inits: (RequestInit | undefined)[] = [];
    const spy = (async (input: RequestInfo | URL, init?: RequestInit) => {
      urls.push(input);
      inits.push(init);
      return stubFetch(httpDate(T0))(input, init);
    }) as unknown as typeof fetch;
    await syncClock(spy);
    expect(urls).toEqual(['/healthz']);
    expect(inits[0]).toMatchObject({ method: 'HEAD', cache: 'no-store' });
  });
});

describe('subscribers and ticks', () => {
  it('notifies subscribers when the offset changes', async () => {
    const seen: number[] = [];
    const unsubscribe = subscribeClock(() => seen.push(now()));
    await syncClock(stubFetch(httpDate(T0 + 3_600_000)));
    unsubscribe();
    await syncClock(stubFetch(httpDate(T0 + 7_200_000)));
    expect(seen).toEqual([T0 + 3_600_000]);
  });

  it('does not notify when the offset is unchanged', async () => {
    let calls = 0;
    const unsubscribe = subscribeClock(() => {
      calls += 1;
    });
    await syncClock(stubFetch(httpDate(T0)));
    expect(calls).toBe(0);
    unsubscribe();
  });

  it('waits until the next whole minute', () => {
    // Fake time sits exactly on 02:00:00.000, so a full minute remains.
    expect(msUntilNextTick()).toBe(60_000);
    vi.setSystemTime(new Date(T0 + 41_500));
    expect(msUntilNextTick()).toBe(18_500);
    vi.setSystemTime(new Date(T0 + 60_000));
    expect(msUntilNextTick()).toBe(60_000);
  });
});
