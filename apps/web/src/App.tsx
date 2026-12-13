import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { msToIso } from '@time-finder/contracts';
import { buildIcs, evaluateMeetingTime, formatCivilDate } from '@time-finder/core';
import { createZoneSearch } from '@time-finder/geo';
import { sky } from '@time-finder/ui';
import type { BestTimeItem } from './components/best/BestTimes';
import type { BeadWindow } from './components/beads/beadsMath';
import type { DayZoneRow } from './components/everyone/dayMath';
import { Header } from './components/header/Header';
import { Intro, hasSeenIntro } from './components/intro/Intro';
import type { PickerZone } from './components/picker/ZonePicker';
import { ShareLinkBanner } from './components/share/ShareLinkBanner';
import { Toast, TOAST_DURATION_MS, type ToastAction } from './components/toast/Toast';
import { OneScreen } from './layouts/OneScreen';
import { deviceZone, now } from './clock';
import { useNow } from './useNow';
import {
  civilDayNumber,
  formatTime,
  hourRatings,
  labelAt,
  mapSlices,
  offsetLabel,
  parseCivilDate,
  profilesFor,
  resolveRefDay,
  scoreDay,
  SLOT_MS,
  worksWindows,
  leastBadGroups,
  meetingDescription,
  icsInput,
  type ModelInput,
  type ZoneNamesService,
} from './model';
import { buildShareUrl, SHARE_APP_PATH } from './model/shareLink';
import { catalog, provider, zoneNames } from './services';
import {
  DEFAULT_LENGTH_MINUTES,
  MAX_ZONES,
  startAtNowMinute,
  useAppStore,
  type DurationMinutes,
  type ZoneVia,
} from './store';

function badgeClock(hour: number, minute: number): string {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const mm = String(Math.floor(minute)).padStart(2, '0');
  return `${h12}:${mm}${h < 12 ? 'a' : 'p'}`;
}

/**
 * Wrap `zoneNames` so `Etc/GMT…` fallback zones display as e.g. "UTC−9"
 * (ADR-0018 item 6) across labels, bars, and picker rows — with the same "UTC"
 * at zero that `model/map.ts` gives its fallback slices (ADR-0019: no slice or
 * row ever reads "UTC+0").
 */
const displayZoneNames: ZoneNamesService = {
  ...zoneNames,
  label(zone, isDst) {
    if (zone.startsWith('Etc/GMT')) {
      const offset = provider.offsetMinutesAt(zone, 0);
      const utc = offset === 0 ? 'UTC' : offsetLabel(offset);
      return { code: utc, name: utc, short: utc };
    }
    return zoneNames.label(zone, isDst);
  },
};

/** Desktop is 980 px and up (ADR-0022 item 1); 700–979 keeps the phone layout. */
const DESK_MIN_WIDTH = 980;
/** The layout is re-chosen on resize, debounced by this much (README "Breakpoints"). */
const RESIZE_DEBOUNCE_MS = 120;

/**
 * True from 980 px up, re-measured on every resize debounced by 120 ms. The
 * 700 px line is CSS only (onescreen.css centres the phone column).
 */
function useDesktopLayout(): boolean {
  const [isDesktop, setIsDesktop] = useState(
    () => typeof window !== 'undefined' && window.innerWidth >= DESK_MIN_WIDTH,
  );

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const read = () => setIsDesktop(window.innerWidth >= DESK_MIN_WIDTH);
    const onResize = () => {
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        read();
      }, RESIZE_DEBOUNCE_MS);
    };
    read();
    window.addEventListener('resize', onResize);
    return () => {
      if (timer !== null) clearTimeout(timer);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  return isDesktop;
}

/**
 * The one screen at every width (ADR-0022 item 1): one view model, two layouts.
 * `length` is fixed at {@link DEFAULT_LENGTH_MINUTES} unless a share link
 * carried a `len` (ADR-0018 item 2 — there is no length picker any more).
 */
export function App() {
  const zones = useAppStore((s) => s.zones);
  const date = useAppStore((s) => s.date);
  const startMinute = useAppStore((s) => s.startMinute);
  const theme = useAppStore((s) => s.theme);
  const linkDuration = useAppStore((s) => s.linkDuration);
  const loadWarning = useAppStore((s) => s.loadWarning);
  const openedFromLink = useAppStore((s) => s.openedFromLink);

  const addZone = useAppStore((s) => s.addZone);
  const removeZone = useAppStore((s) => s.removeZone);
  const clearZones = useAppStore((s) => s.clearZones);
  const restoreZones = useAppStore((s) => s.restoreZones);
  const setDate = useAppStore((s) => s.setDate);
  const setStart = useAppStore((s) => s.setStart);
  const snapStartToNow = useAppStore((s) => s.snapStartToNow);
  const setTheme = useAppStore((s) => s.setTheme);
  const dismissShareNotice = useAppStore((s) => s.dismissShareNotice);

  const [toastMessage, setToastMessage] = useState('');
  const [toastAction, setToastAction] = useState<ToastAction | undefined>(undefined);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [introOpen, setIntroOpen] = useState(() => !hasSeenIntro());
  const isDesktop = useDesktopLayout();

  const hideToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToastMessage('');
    setToastAction(undefined);
  }, []);

  /** Handoff "Toasts": every toast shows for 1.8 s (the Clear-all Undo passes 4 s). */
  const showToast = useCallback(
    (message: string, opts?: { action?: ToastAction; durationMs?: number }) => {
      setToastMessage(message);
      setToastAction(opts?.action);
      if (toastTimerRef.current !== null) clearTimeout(toastTimerRef.current);
      toastTimerRef.current = setTimeout(() => {
        setToastMessage('');
        setToastAction(undefined);
        toastTimerRef.current = null;
      }, opts?.durationMs ?? TOAST_DURATION_MS);
    },
    [],
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) clearTimeout(toastTimerRef.current);
    };
  }, []);

  /** Picker "Clear all": empty the zones and offer Undo for 4 s. */
  const handleClearAll = useCallback(() => {
    const removed = clearZones();
    if (removed.length === 0) return;
    showToast(`Cleared ${removed.length} zone${removed.length === 1 ? '' : 's'}`, {
      durationMs: 4000,
      action: {
        label: 'Undo',
        onAction: () => {
          restoreZones(removed);
          hideToast();
        },
      },
    });
  }, [clearZones, restoreZones, showToast, hideToast]);

  useEffect(() => {
    if (loadWarning) showToast(loadWarning);
  }, [loadWarning, showToast]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'system') {
      root.removeAttribute('data-theme');
    } else {
      root.dataset.theme = theme;
    }
  }, [theme]);

  /** No length picker any more (ADR-0018 item 2): 30 minutes, or a link's `len`. */
  const lengthMinutes: DurationMinutes = linkDuration ?? DEFAULT_LENGTH_MINUTES;
  /**
   * ADR-0019 item 2: the day belongs to the viewer. The reference zone is the
   * device zone (not the first meeting zone), so the time bar, the Compare
   * axis, the When-it-works titles and the export all speak the viewer's clock
   * even when the device zone is not one of the zones.
   */
  const refZone = useMemo(() => deviceZone(provider), []);
  const tickedNow = useNow();

  const pickedStart = useMemo(() => {
    const raw =
      startMinute !== null
        ? startMinute
        : startAtNowMinute(refZone, tickedNow, lengthMinutes, provider);
    return Math.max(0, Math.min(1440 - lengthMinutes, raw));
  }, [startMinute, refZone, tickedNow, lengthMinutes]);

  const modelInput: ModelInput = useMemo(
    () => ({ zones, date, durationMinutes: lengthMinutes, referenceZone: refZone }),
    [zones, date, lengthMinutes, refZone],
  );

  /**
   * Everything the one screen draws, from the store state, the provider and the
   * ticking clock. The map draws the chosen meeting instant (ADR-0013), which
   * keeps the sky, the added badges and the time bar on the same time.
   */
  const viewModel = useMemo(() => {
    // With `referenceZone` in the input the day resolves even before a zone
    // is in (ADR-0019), so the map and the time bar sit on the viewer's day.
    const resolved = resolveRefDay(modelInput, provider);
    const selectedSlot = Math.round(pickedStart / 15);
    const instantMs = resolved.ok ? resolved.day.startMs + selectedSlot * SLOT_MS : tickedNow;
    const nowFields = provider.localFields(refZone, tickedNow);
    const today = formatCivilDate(nowFields);
    const nowMinute = date === today ? nowFields.hour * 60 + nowFields.minute : null;
    const refLabel = labelAt(displayZoneNames, provider, refZone, instantMs);

    const score = zones.length >= 2 ? scoreDay(modelInput, provider, displayZoneNames) : null;
    const slotKind =
      score !== null && score.issue === undefined ? (score.everyone[selectedSlot] ?? 'none') : null;
    const rating: 'best' | 'ok' | 'down' | null =
      slotKind === null ? null : slotKind === 'best' ? 'best' : slotKind === 'ok' ? 'ok' : 'down';
    const windows = zones.length >= 2 ? worksWindows(modelInput, provider, displayZoneNames) : [];
    // README "Brackets": every good-start window brackets the bar, not only the
    // three the When-it-works list is allowed to show. `scoreDay` reports the
    // maximal runs as [startSlot, endSlot) where endSlot already carries the
    // meeting length, so the last *start* is endSlot − durationSlots.
    const durationSlots = Math.max(1, Math.round(lengthMinutes / 15));
    const beadWindows: BeadWindow[] = (
      score !== null && score.issue === undefined ? score.windows : []
    ).map((w) => ({
      startMinute: w.startSlot * 15,
      lastStartMinute: Math.max(w.startSlot * 15, Math.min(1425, (w.endSlot - durationSlots) * 15)),
      rating: w.kind,
    }));
    const hourRatingsList =
      zones.length >= 2
        ? hourRatings(modelInput, provider, displayZoneNames)
        : Array<null>(24).fill(null);
    const leastBad =
      zones.length >= 2 && score !== null && score.best.length === 0
        ? leastBadGroups(modelInput, provider, displayZoneNames)
        : [];
    const bestItems: BestTimeItem[] =
      score !== null
        ? score.best.map((b) => ({
            startMinute: b.startSlot * 15,
            kind: b.kind,
            title: b.title,
            detail: b.detail,
          }))
        : [];

    const slices = mapSlices(
      instantMs,
      provider,
      displayZoneNames,
      zones.map((z) => z.timeZone),
    );
    const added = zones.map((z) => {
      const lbl = labelAt(displayZoneNames, provider, z.timeZone, instantMs);
      const fields = provider.localFields(z.timeZone, instantMs);
      return {
        id: z.id,
        offsetMinutes: provider.offsetMinutesAt(z.timeZone, instantMs),
        badge: `${lbl.code} ${badgeClock(fields.hour, fields.minute)}`,
        code: lbl.code,
      };
    });

    const refCivil = parseCivilDate(date);
    const refDayNum = civilDayNumber(refCivil.year, refCivil.month, refCivil.day);
    const dayStartMs = resolved.ok ? resolved.day.startMs : instantMs - selectedSlot * SLOT_MS;

    const dayRows: DayZoneRow[] = zones.map((z) => {
      const lbl = labelAt(displayZoneNames, provider, z.timeZone, instantMs);
      const off = provider.offsetMinutesAt(z.timeZone, instantMs);
      const fields = provider.localFields(z.timeZone, instantMs);
      const zoneDayNum = civilDayNumber(fields.year, fields.month, fields.day);
      const diff = zoneDayNum - refDayNum;
      const daySuffix: DayZoneRow['daySuffix'] = diff > 0 ? ' +1' : diff < 0 ? ' \u22121' : '';
      const hourColors: string[] = [];
      for (let q = 0; q <= 48; q++) {
        const qFields = provider.localFields(z.timeZone, dayStartMs + q * 30 * 60_000);
        hourColors.push(sky(qFields.hour + qFields.minute / 60));
      }
      return {
        id: z.id,
        code: lbl.code,
        name: z.label ?? lbl.short,
        offsetLabel: offsetLabel(off),
        timeLabel: formatTime(fields),
        daySuffix,
        hourColors,
      };
    });

    const pickerZones: PickerZone[] = zones.map((z) => {
      const lbl = labelAt(displayZoneNames, provider, z.timeZone, instantMs);
      const off = provider.offsetMinutesAt(z.timeZone, instantMs);
      const fields = provider.localFields(z.timeZone, instantMs);
      return {
        id: z.id,
        timeZone: z.timeZone,
        code: lbl.code,
        name: z.label ?? lbl.short,
        offsetLabel: offsetLabel(off),
        timeLabel: formatTime(fields),
        offsetMinutes: off,
        skyColor: sky(fields.hour + fields.minute / 60),
      };
    });

    const refTimeText = `${formatTime(provider.localFields(refZone, instantMs))} ${refLabel.code}`;
    const mapLabel = `Map seen from above the North Pole at ${refTimeText}. Pie slices are hourly time zones, shaded like the sky there. Added: ${added.map((a) => a.code).join(', ') || 'none'}.`;

    return {
      instantMs,
      today,
      nowMinute,
      refCode: refLabel.code,
      rating,
      windows,
      beadWindows,
      hourRatings: hourRatingsList,
      leastBad,
      leastBadMinutes: leastBad.map((g) => g.startMinute),
      bestItems,
      hasEligible: score !== null && score.best.length > 0,
      slices,
      added,
      dayRows,
      pickerZones,
      mapLabel,
    };
  }, [zones, modelInput, refZone, date, lengthMinutes, pickedStart, tickedNow, startMinute]);
  /**
   * Share link for the current state (ADR-0011). Absolute on the deployed
   * origin so it can be pasted anywhere; `at` only once a time is picked, which
   * on the one screen means two or more zones (ADR-0018 item 8).
   */
  const shareUrl = useMemo(() => {
    if (zones.length === 0) return '';
    const origin = typeof window === 'undefined' ? '' : window.location.origin;
    return buildShareUrl(
      {
        zones: zones.map((zone) => zone.timeZone),
        date,
        durationMinutes: lengthMinutes,
        startMinute: zones.length >= 2 ? pickedStart : null,
        // ADR-0019 item 3: the store's start sits in the viewer's day, so the
        // writer converts through that day and `at` stays the first zone's wall
        // time — a link opened elsewhere lands on the same instant.
        referenceZone: refZone,
      },
      { tz: provider, origin, path: SHARE_APP_PATH },
    );
  }, [zones, date, lengthMinutes, pickedStart, refZone]);

  /** Calendar / export payload, assembled from the engine on the chosen instant. */
  const output = useMemo(() => {
    const base = {
      title: 'Meeting',
      startMs: viewModel.instantMs,
      endMs: viewModel.instantMs + lengthMinutes * 60_000,
      fileName: `time-finder-${date}.ics`,
      summaryText: '',
      icsText: '',
      onToast: showToast,
    };
    if (zones.length === 0) return base;
    try {
      const evalResult = evaluateMeetingTime(
        {
          profiles: profilesFor(zones),
          start: msToIso(viewModel.instantMs),
          durationMinutes: lengthMinutes,
          includeRest: true,
        },
        provider,
      );
      // The event text is the web plain-line description (handoff README item
      // 28), built from the same ModelInput and the chosen instant, so its
      // lines and the reference day agree with the screen (ADR-0019 item 2).
      // The same text goes to the compose links, the .ics and Copy as text.
      const summaryText = meetingDescription(
        modelInput,
        viewModel.instantMs,
        provider,
        displayZoneNames,
      );
      const icsText = buildIcs({
        ...icsInput(
          evalResult.candidate,
          zones.map((z) => z.timeZone),
          now(),
        ),
        description: summaryText,
      });
      return { ...base, summaryText, icsText };
    } catch {
      return base;
    }
  }, [zones, viewModel.instantMs, lengthMinutes, modelInput, date, showToast]);

  const handleAddZone = useCallback(
    (timeZone: string, via: ZoneVia, label?: string) => {
      let canonical: string;
      try {
        canonical = provider.canonicalId(timeZone);
      } catch {
        showToast('Unknown time zone');
        return;
      }
      if (zones.some((z) => z.timeZone === canonical)) {
        const lbl = labelAt(displayZoneNames, provider, canonical, viewModel.instantMs);
        showToast(`${lbl.code} is already in`);
        return;
      }
      if (zones.length >= MAX_ZONES) {
        showToast(`Maximum ${MAX_ZONES} zones reached`);
        return;
      }
      addZone(canonical, via, label);
    },
    [zones, viewModel.instantMs, addZone, showToast],
  );

  const handleMapPick = useCallback(
    (offsetMinutes: number) => {
      const offsetOf = (z: string) => provider.offsetMinutesAt(z, viewModel.instantMs);
      const isDstActiveFor = (z: string) => {
        const info = zoneNames.info(z);
        return info !== undefined && offsetOf(z) !== info.std.offset;
      };
      const rep =
        zoneNames.representative(offsetMinutes, isDstActiveFor, offsetOf) ??
        viewModel.slices.find((s) => s.offsetMinutes === offsetMinutes)?.zone;
      if (!rep) {
        showToast('No common time zone in that slice');
        return;
      }
      const existing = zones.find((z) => offsetOf(z.timeZone) === offsetMinutes);
      if (existing) {
        const lbl = labelAt(displayZoneNames, provider, existing.timeZone, viewModel.instantMs);
        showToast(`${lbl.code} is already in`);
        return;
      }
      handleAddZone(rep, 'map');
    },
    [zones, viewModel.instantMs, viewModel.slices, handleAddZone, showToast],
  );

  const handleSearchAdd = useCallback(
    (timeZone: string, label?: string) => {
      let chipLabel = label;
      if (chipLabel !== undefined) {
        try {
          const canonical = provider.canonicalId(timeZone);
          const info = zoneNames.info(canonical);
          const isZoneCode =
            chipLabel === info?.std.code ||
            chipLabel === info?.dst?.code ||
            chipLabel.startsWith('UTC+') ||
            chipLabel.startsWith('UTC\u2212') ||
            chipLabel.includes(' · ') ||
            chipLabel === canonical;
          if (isZoneCode) chipLabel = undefined;
        } catch {
          // handleAddZone handles invalid zone
        }
      }
      handleAddZone(timeZone, 'search', chipLabel);
    },
    [handleAddZone],
  );

  /** Search ranking is anchored on local noon of the meeting day. */
  const searchInstantMs = useMemo(() => {
    const anchorZone = zones[0]?.timeZone ?? deviceZone(provider);
    try {
      const d = parseCivilDate(date);
      return provider.startOfLocalDay(anchorZone, d.year, d.month, d.day) + 12 * 3_600_000;
    } catch {
      return viewModel.instantMs;
    }
  }, [zones, date, viewModel.instantMs]);

  const search = useMemo(
    () =>
      createZoneSearch({ catalog, names: zoneNames, tz: provider, instantMs: searchInstantMs })
        .search,
    [searchInstantMs],
  );

  const timeFor = useCallback(
    (zone: string) => {
      try {
        return formatTime(provider.localFields(zone, viewModel.instantMs));
      } catch {
        return '';
      }
    },
    [viewModel.instantMs],
  );

  const handleShareCopied = useCallback(
    (ok: boolean) => {
      showToast(ok ? 'Link copied' : 'Copy was blocked: select the address instead');
    },
    [showToast],
  );

  /**
   * Dragging the sun (README "The sun"): the map reports the new meeting
   * instant; the caller maps it onto the viewer's day and applies the time
   * bar's snaps — onto now exactly within 10 minutes on today's date, and
   * otherwise the 15-minute grid the layer already used.
   */
  const handleSunDrag = useCallback(
    (instantMs: number) => {
      const fields = provider.localFields(refZone, instantMs);
      const raw = fields.hour * 60 + fields.minute;
      const nowFields = provider.localFields(refZone, now());
      const clamped = Math.max(0, Math.min(1440 - lengthMinutes, raw));
      if (date === formatCivilDate(nowFields)) {
        const exact = nowFields.hour * 60 + nowFields.minute;
        if (Math.abs(clamped - exact) < 10) {
          setStart(Math.min(exact, 1440 - lengthMinutes));
          return;
        }
      }
      setStart(clamped);
    },
    [refZone, date, lengthMinutes, setStart],
  );

  return (
    <div className={`tf-wrap tf-wrap--one${isDesktop ? ' tf-wrap--desk' : ''}`}>
      <Header
        theme={theme}
        onChangeTheme={setTheme}
        onAbout={() => setIntroOpen(true)}
        shareUrl={shareUrl}
        shareTimePicked={zones.length >= 2}
        shareCopyOnTap
        onShareCopied={handleShareCopied}
      />

      {openedFromLink ? <ShareLinkBanner onDismiss={dismissShareNotice} /> : null}

      <OneScreen
        desktop={isDesktop}
        zones={zones}
        deviceZone={refZone}
        date={date}
        today={viewModel.today}
        startMinute={pickedStart}
        lengthMinutes={lengthMinutes}
        nowMinute={viewModel.nowMinute}
        instantMs={viewModel.instantMs}
        slices={viewModel.slices}
        added={viewModel.added}
        mapLabel={viewModel.mapLabel}
        refCode={viewModel.refCode}
        rating={viewModel.rating}
        beadWindows={viewModel.beadWindows}
        windows={viewModel.windows}
        leastBadMinutes={viewModel.leastBadMinutes}
        hourRatings={viewModel.hourRatings}
        leastBad={viewModel.leastBad}
        bestItems={viewModel.bestItems}
        hasEligible={viewModel.hasEligible}
        dayRows={viewModel.dayRows}
        pickerZones={viewModel.pickerZones}
        search={search}
        timeFor={timeFor}
        output={output}
        onStartChange={setStart}
        onNow={() => snapStartToNow(tickedNow)}
        onSunDrag={handleSunDrag}
        onDateChange={setDate}
        onMapPick={handleMapPick}
        onAddZone={handleSearchAdd}
        onRemoveZone={removeZone}
        onClearAll={handleClearAll}
      />

      <Intro open={introOpen} onClose={() => setIntroOpen(false)} />

      <Toast message={toastMessage} action={toastAction} />
    </div>
  );
}
