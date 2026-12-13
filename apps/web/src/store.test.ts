import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isoToMs } from '@time-finder/contracts';
import { deviceZone } from './clock';

// Pin the viewer's zone: `deviceZone()` reads the host's Intl zone, which makes
// this suite's expectations (e.g. 615 for a 15:29 UTC instant) depend on the
// machine's TZ. Everything else in ./clock stays real.
const TEST_VIEWER_ZONE = vi.hoisted(() => 'America/New_York');
vi.mock('./clock', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./clock')>();
  return {
    ...actual,
    deviceZone: (provider?: { canonicalId(zone: string): string }) =>
      provider === undefined ? TEST_VIEWER_ZONE : provider.canonicalId(TEST_VIEWER_ZONE),
  };
});
import {
  applyShareLinkFromLocation,
  DEFAULT_LENGTH_MINUTES,
  meetingLength,
  mergePersisted,
  PersistedStateSchema,
  startAtNowMinute,
  useAppStore,
} from './store';
import { parseShareLink } from './model/shareLink';
import { provider } from './services';

const getState = () => useAppStore.getState();

/** The engine's top window for the worked example, in the viewer's own day. */
function startAtNowMinuteFallbackForViewer(): number {
  // 2026-12-07T15:00Z is the best 30-minute start; on the viewer's axis that is
  // elapsed minutes since their midnight on the day containing the instant.
  const zone = deviceZone(provider);
  const fields = provider.localFields(zone, isoToMs('2026-12-07T15:00:00Z'));
  return fields.hour * 60 + fields.minute;
}

beforeEach(() => {
  getState().reset();
});

describe('initial state', () => {
  it('pre-adds the device zone on first run', () => {
    const s = getState();
    expect(s.zones).toHaveLength(1);
    expect(s.zones[0]!.via).toBe('device');
    // No length picker any more (ADR-0018 item 2): 30 minutes by default.
    expect(meetingLength(s)).toBe(DEFAULT_LENGTH_MINUTES);
    expect(s.startMinute).toBeNull();
    expect(s.theme).toBe('system');
    expect('night' in s).toBe(false);
    expect('beadMarks' in s).toBe(false);
    expect(s.loadWarning).toBeNull();
    expect(s.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('addZone', () => {
  it('canonicalises via the provider', () => {
    const id = getState().addZone('Asia/Calcutta', 'search');
    expect(id).toBeDefined();
    expect(getState().zones.find((z) => z.id === id)!.timeZone).toBe('Asia/Kolkata');
  });

  it('ignores duplicates of the same canonical zone and returns the existing id', () => {
    const id1 = getState().addZone('Pacific/Kiritimati', 'search');
    const id2 = getState().addZone('Pacific/Kiritimati', 'map');
    expect(id2).toBe(id1);
    expect(getState().zones.filter((z) => z.timeZone === 'Pacific/Kiritimati')).toHaveLength(1);
    // Alias duplicates are ignored too.
    const id3 = getState().addZone('Asia/Calcutta', 'search');
    const id4 = getState().addZone('Asia/Kolkata', 'search');
    expect(id4).toBe(id3);
  });

  it('rejects unknown zones', () => {
    expect(getState().addZone('Mars/Olympus_Mons', 'search')).toBeUndefined();
    expect(getState().zones).toHaveLength(1);
  });

  it('caps at 32 zones', () => {
    const device = getState().zones[0]!.timeZone;
    const candidates = provider
      .zoneIds()
      .filter((z) => z !== device)
      .slice(0, 32);
    for (const zone of candidates.slice(0, 31)) {
      expect(getState().addZone(zone, 'search')).toBeDefined();
    }
    expect(getState().zones).toHaveLength(32);
    expect(getState().addZone(candidates[31]!, 'search')).toBeUndefined();
    expect(getState().zones).toHaveLength(32);
  });
});

describe('removeZone', () => {
  it('clears the picked time when fewer than 2 zones remain', () => {
    const deviceZone = getState().zones[0]!.timeZone;
    const other = deviceZone === 'Asia/Kolkata' ? 'America/New_York' : 'Asia/Kolkata';
    getState().addZone(other, 'search');
    expect(getState().zones).toHaveLength(2);
    getState().setStart(600);
    getState().removeZone(getState().zones[0]!.id);
    expect(getState().zones).toHaveLength(1);
    expect(getState().startMinute).toBeNull();
  });
});

describe('meeting length (no picker, ADR-0018 item 2)', () => {
  it('is the default without a share link', () => {
    expect(meetingLength(getState())).toBe(30);
  });

  it("is the link's `len` while one is open", () => {
    useAppStore.setState({ linkDuration: 45 });
    expect(meetingLength(getState())).toBe(45);
  });
});

describe('setters', () => {
  it('setDate ignores malformed dates', () => {
    getState().setDate('2026-12-07');
    expect(getState().date).toBe('2026-12-07');
    getState().setDate('yesterday');
    expect(getState().date).toBe('2026-12-07');
  });

  it('setStart validates the 15-min grid', () => {
    getState().setStart(600);
    expect(getState().startMinute).toBe(600);
    getState().setStart(1440); // out of range: ignored
    expect(getState().startMinute).toBe(600);
    getState().setStart(null);
    expect(getState().startMinute).toBeNull();
  });

  it('moveZone reorders chips', () => {
    getState().addZone('Asia/Kolkata', 'search');
    const before = getState().zones.map((z) => z.id);
    getState().moveZone(0, 1);
    const after = getState().zones.map((z) => z.id);
    expect(after[0]).toBe(before[1]);
    expect(after[1]).toBe(before[0]);
    getState().moveZone(5, 0); // out of range: no-op
    expect(getState().zones.map((z) => z.id)).toEqual(after);
  });

  it('setTheme/reset', () => {
    getState().setTheme('dark');
    expect(getState().theme).toBe('dark');
    getState().reset();
    const s = getState();
    expect(s.theme).toBe('system');
    expect(s.zones).toHaveLength(1);
  });
});

describe('persist rehydration', () => {
  it('garbage persisted state → defaults + loadWarning', () => {
    const current = getState();
    const merged = mergePersisted({ garbage: true }, current);
    expect(merged.loadWarning).toBeTruthy();
    expect(merged.zones).toBe(current.zones);
    expect(merged.date).toBe(current.date);
  });

  it('null persisted state leaves current untouched', () => {
    const current = getState();
    expect(mergePersisted(null, current)).toBe(current);
  });

  it('valid persisted state is merged; removed keys from older saves are dropped', () => {
    const current = getState();
    const merged = mergePersisted(
      {
        zones: [{ id: 'a', timeZone: 'America/New_York', via: 'device' }],
        date: '2026-01-01',
        // Written by the round-17 app: the stage and the length picker are gone
        // (ADR-0019), so these keys must simply be ignored, not break the load.
        durationMinutes: 60,
        stage: 'lined',
        startMinute: 300,
        theme: 'dark',
        // Written before ADR-0022: night shading and the Best/OK marks setting
        // are gone, so these keys must be ignored, not break the load.
        night: 'off',
        beadMarks: 'dots',
      },
      current,
    );
    expect(merged.startMinute).toBe(300);
    expect(merged.theme).toBe('dark');
    expect('night' in merged).toBe(false);
    expect('beadMarks' in merged).toBe(false);
    expect('stage' in merged).toBe(false);
    expect(meetingLength(merged)).toBe(DEFAULT_LENGTH_MINUTES);
    expect(merged.loadWarning).toBeNull();
  });

  it('duplicate canonical zones in persisted state are dropped', () => {
    const current = getState();
    const merged = mergePersisted(
      {
        zones: [
          { id: 'a', timeZone: 'Asia/Calcutta', via: 'device' },
          { id: 'b', timeZone: 'Asia/Kolkata', via: 'search' },
          { id: 'c', timeZone: 'Mars/Olympus_Mons', via: 'map' },
        ],
        date: '2026-01-01',
        startMinute: null,
        theme: 'system',
      },
      current,
    );
    expect(merged.zones).toHaveLength(1);
    expect(merged.zones[0]!.timeZone).toBe('Asia/Kolkata');
    expect(merged.zones[0]!.id).toBe('a');
  });
});

describe('share links (ADR-0011)', () => {
  const WORKED =
    'https://time-finder.pig.workers.dev/app?zones=America/New_York,America/Los_Angeles,' +
    'Asia/Kolkata&date=2026-12-07&len=30&at=10:00';

  it('a URL without share parameters leaves the store alone', () => {
    applyShareLinkFromLocation('https://time-finder.pig.workers.dev/app');
    expect(getState().openedFromLink).toBe(false);
    expect(getState().startMinute).toBeNull();
  });

  it('hydrating from a link sets zones, date, length and the one-screen time', () => {
    applyShareLinkFromLocation(WORKED);
    const s = getState();
    expect(s.zones.map((z) => z.timeZone)).toEqual([
      'America/New_York',
      'America/Los_Angeles',
      'Asia/Kolkata',
    ]);
    expect(meetingLength(s)).toBe(30);
    // The link's `at` is the first zone's wall time, and the store keeps it on
    // the VIEWER's day (ADR-0019 item 3): what the run's device zone sees is
    // what the screen shows, so the expectation is read back from the parser.
    const link = parseShareLink(WORKED, { tz: provider, referenceZone: deviceZone(provider) });
    expect(s.date).toBe(link.date);
    expect(s.startMinute).toBe(link.startMinute);
    // In New York (the repo's dev/CI zone for this suite) that is 10:00 AM EST.
    expect(s.openedFromLink).toBe(true);
  });

  it('a link lands on the same instant in the viewer’s own day (ADR-0019 item 3)', () => {
    // 10:00 EST on 2026-12-07 is 15:00 UTC: midnight of the NEXT day in Tokyo.
    const tokyo = parseShareLink(WORKED, { tz: provider, referenceZone: 'Asia/Tokyo' });
    expect(tokyo.date).toBe('2026-12-08');
    expect(tokyo.startMinute).toBe(0);
    expect(tokyo.startInstantMs).toBe(isoToMs('2026-12-07T15:00:00Z'));
    getState().openShareLink(tokyo);
    expect(getState().date).toBe('2026-12-08');
    expect(getState().startMinute).toBe(0);
  });

  it('dismissShareNotice hides the banner', () => {
    getState().dismissShareNotice();
    expect(getState().openedFromLink).toBe(false);
  });

  it('openShareLink without at opens the best time; below 2 zones no time is picked', () => {
    const parsed = parseShareLink(
      '/app?zones=America/New_York,America/Los_Angeles,Asia/Kolkata&date=2026-12-07&len=30',
      { tz: provider },
    );
    expect(parsed.startMinute).toBeNull();
    getState().openShareLink(parsed);
    // Worked example, 30 min: the engine's top window, in the viewer's own day
    // (10:00 AM / 600 for a New York device, 15:00 / 900 for a UTC one).
    expect(getState().startMinute).toBe(startAtNowMinuteFallbackForViewer());

    const one = parseShareLink('/app?zones=Asia/Kolkata&date=2026-12-07&len=45', { tz: provider });
    getState().openShareLink(one);
    expect(getState().zones.map((z) => z.timeZone)).toEqual(['Asia/Kolkata']);
    expect(getState().startMinute).toBeNull();
    expect(meetingLength(getState())).toBe(45);
    expect(getState().openedFromLink).toBe(true);
  });

  it('drops unknown zones and keeps a usable link', () => {
    const parsed = parseShareLink(
      '/app?zones=Asia/Kolkata,Mars/Olympus_Mons,America/New_York&date=2026-12-07&at=10:00',
      { tz: provider },
    );
    getState().openShareLink(parsed);
    expect(getState().zones.map((z) => z.timeZone)).toEqual(['Asia/Kolkata', 'America/New_York']);
    expect(getState().startMinute).toBe(600); // resolved in Asia/Kolkata → 10:00 IST
  });

  it('never persists the banner flag', () => {
    expect(Object.keys(PersistedStateSchema.shape)).not.toContain('openedFromLink');
  });
});

describe('start-at-now is the exact minute (ADR-0022 item 2)', () => {
  it('keeps the minute in the reference zone and clamps at day end', () => {
    // 2026-12-07T15:14:59Z = 10:14:59 AM EST -> 10:14 AM (614), not 10:00
    expect(
      startAtNowMinute('America/New_York', isoToMs('2026-12-07T15:14:59Z'), 30, provider),
    ).toBe(614);
    // 2026-12-07T15:15:00Z = 10:15:00 AM EST -> 10:15 AM (615)
    expect(
      startAtNowMinute('America/New_York', isoToMs('2026-12-07T15:15:00Z'), 30, provider),
    ).toBe(615);
    // 2026-12-07T15:14:00Z = 8:44 PM IST (Asia/Kolkata, +5:30) -> 1244
    expect(startAtNowMinute('Asia/Kolkata', isoToMs('2026-12-07T15:14:00Z'), 30, provider)).toBe(
      1244,
    );
    // 23:55 EST with 30 min meeting -> clamped to 1440 - 30 = 1410
    expect(
      startAtNowMinute('America/New_York', isoToMs('2026-12-08T04:55:00Z'), 30, provider),
    ).toBe(1410);
  });

  it('snapStartToNow uses the viewer’s zone, not the meeting’s first zone', () => {
    const device = getState().zones[0]!.id;
    getState().removeZone(device);
    getState().addZone('Asia/Kolkata', 'search');
    getState().snapStartToNow(isoToMs('2026-12-07T15:29:00Z'));
    // 15:29 UTC is 10:29 in New York (the run's device zone) → 629, whatever
    // Kolkata's clock says (ADR-0019 item 2).
    expect(getState().startMinute).toBe(
      startAtNowMinute(deviceZone(provider), isoToMs('2026-12-07T15:29:00Z'), 30, provider),
    );
    expect(getState().startMinute).toBe(629);
  });

  it('no longer persists night or beadMarks', () => {
    expect(Object.keys(PersistedStateSchema.shape)).not.toContain('night');
    expect(Object.keys(PersistedStateSchema.shape)).not.toContain('beadMarks');
    expect('night' in getState()).toBe(false);
    expect('beadMarks' in getState()).toBe(false);
  });
});
