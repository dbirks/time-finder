import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { msToIso } from '@time-finder/contracts';
import {
  buildIcs,
  buildTextSummary,
  evaluateMeetingTime,
  formatCivilDate,
} from '@time-finder/core';
import { createZoneSearch } from '@time-finder/geo';
import { sky } from '@time-finder/ui';
import type { BestTimeItem } from './components/best/BestTimes';
import type { ZoneChipItem } from './components/chips/ZoneChips';
import type { DayZoneRow } from './components/everyone/EveryoneDay';
import { Header } from './components/header/Header';
import { Intro, hasSeenIntro } from './components/intro/Intro';
import type { PickerZone, QuickZone } from './components/picker/ZonePicker';
import { ZoneSearch } from './components/search/ZoneSearch';
import { ShareLinkBanner } from './components/share/ShareLinkBanner';
import { Toast, type ToastAction } from './components/toast/Toast';
import { Landing } from './layouts/Landing';
import { LinedUp } from './layouts/LinedUp';
import { OneScreen } from './layouts/OneScreen';
import { deviceZone, now } from './clock';
import { useNow } from './useNow';
import {
  answerLine,
  barRows,
  civilDayNumber,
  everyoneTimes,
  formatTime,
  headline,
  hourRatings,
  labelAt,
  mapAdded,
  mapSlices,
  offsetLabel,
  parseCivilDate,
  profilesFor,
  refDay,
  resolveRefDay,
  scoreDay,
  SLOT_MS,
  worksWindows,
  leastBadGroups,
  summaryInput,
  icsInput,
  type EveryoneTimeRow,
  type ModelInput,
  type SlotKind,
  type ZoneNamesService,
} from './model';
import { buildShareUrl, SHARE_APP_PATH } from './model/shareLink';
import type { LeastBadGroup, WorksWindow } from './model/windows';
import { catalog, provider, zoneNames } from './services';
import {
  MAX_ZONES,
  startAtNowMinute,
  useAppStore,
  type DurationMinutes,
  type ZoneVia,
} from './store';

const QUICK_PICKER_ZONES = [
  'America/New_York',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Kolkata',
  'Asia/Tokyo',
  'Australia/Sydney',
  'America/Sao_Paulo',
] as const;

function badgeClock(hour: number, minute: number): string {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const mm = String(Math.floor(minute)).padStart(2, '0');
  return `${h12}:${mm}${h < 12 ? 'a' : 'p'}`;
}

/**
 * Wrap `zoneNames` so `Etc/GMT…` fallback zones display as e.g. "UTC−9"
 * (ADR-0018 item 6) across labels, answers, bars, and picker rows.
 */
const displayZoneNames: ZoneNamesService = {
  ...zoneNames,
  label(zone, isDst) {
    if (zone.startsWith('Etc/GMT')) {
      const utc = offsetLabel(provider.offsetMinutesAt(zone, 0));
      return { code: utc, name: utc, short: utc };
    }
    return zoneNames.label(zone, isDst);
  },
};

const DESKTOP_AXIS_LABELS = [
  { slot: 0, text: 'midnight' },
  { slot: 12, text: '3a' },
  { slot: 24, text: '6a' },
  { slot: 36, text: '9a' },
  { slot: 48, text: 'noon' },
  { slot: 60, text: '3p' },
  { slot: 72, text: '6p' },
  { slot: 84, text: '9p' },
  { slot: 96, text: 'midnight' },
];

const PHONE_AXIS_LABELS = [
  { slot: 0, text: '12a' },
  { slot: 24, text: '6a' },
  { slot: 48, text: 'noon' },
  { slot: 72, text: '6p' },
  { slot: 96, text: '12a' },
];

const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/**
 * 'Mon, Dec 7' for a civil date, with pure integer arithmetic (no host Intl,
 * no clock): 1970-01-01 was a Thursday, so `(dayNumber + 4) % 7` is the JS
 * weekday index. Empty string for a date that cannot be parsed.
 */
function dayLabel(date: string): string {
  try {
    const civil = parseCivilDate(date);
    const weekday =
      WEEKDAY_NAMES[(((civilDayNumber(civil.year, civil.month, civil.day) + 4) % 7) + 7) % 7];
    return `${weekday}, ${MONTH_NAMES[civil.month - 1]} ${civil.day}`;
  } catch {
    return '';
  }
}

export function App() {
  const zones = useAppStore((s) => s.zones);
  const date = useAppStore((s) => s.date);
  const durationMinutes = useAppStore((s) => s.durationMinutes);
  const startMinute = useAppStore((s) => s.startMinute);
  const stage = useAppStore((s) => s.stage);
  const theme = useAppStore((s) => s.theme);
  const night = useAppStore((s) => s.night);
  const beadMarks = useAppStore((s) => s.beadMarks);
  const linkDuration = useAppStore((s) => s.linkDuration);
  const loadWarning = useAppStore((s) => s.loadWarning);
  const openedFromLink = useAppStore((s) => s.openedFromLink);

  const addZone = useAppStore((s) => s.addZone);
  const removeZone = useAppStore((s) => s.removeZone);
  const clearZones = useAppStore((s) => s.clearZones);
  const restoreZones = useAppStore((s) => s.restoreZones);
  const setDate = useAppStore((s) => s.setDate);
  const setDuration = useAppStore((s) => s.setDuration);
  const setStart = useAppStore((s) => s.setStart);
  const snapStartToNow = useAppStore((s) => s.snapStartToNow);
  const lineUp = useAppStore((s) => s.lineUp);
  const setStage = useAppStore((s) => s.setStage);
  const setTheme = useAppStore((s) => s.setTheme);
  const setNight = useAppStore((s) => s.setNight);
  const setBeadMarks = useAppStore((s) => s.setBeadMarks);
  const dismissShareNotice = useAppStore((s) => s.dismissShareNotice);

  const [toastMessage, setToastMessage] = useState('');
  const [toastAction, setToastAction] = useState<ToastAction | undefined>(undefined);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const mapTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [dialOffset, setDialOffset] = useState<number | null>(null);
  const [introOpen, setIntroOpen] = useState(() => !hasSeenIntro());
  const [isPhone, setIsPhone] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 699px)').matches : false,
  );

  const hideToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToastMessage('');
    setToastAction(undefined);
  }, []);

  const showToast = useCallback(
    (message: string, opts?: { action?: ToastAction; durationMs?: number }) => {
      setToastMessage(message);
      setToastAction(opts?.action);
      if (toastTimerRef.current !== null) clearTimeout(toastTimerRef.current);
      toastTimerRef.current = setTimeout(() => {
        setToastMessage('');
        setToastAction(undefined);
        toastTimerRef.current = null;
      }, opts?.durationMs ?? 2000);
    },
    [],
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) clearTimeout(toastTimerRef.current);
    };
  }, []);

  /** Tray "Clear all" (round 10): empty the zones and offer Undo for 4 s. */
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

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 699px)');
    const update = () => setIsPhone(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  const effectiveStage = zones.length < 2 ? 'add' : stage;
  /** Round 10 (ADR-0015): the big-map stage is gone; old state falls back. */
  const renderStage = effectiveStage === 'bigmap' ? 'lined' : effectiveStage;

  /**
   * The landing map draws the current instant (ADR-0013 item 1) plus any
   * time-dial offset (ADR-0017 item 1): ticking once a minute, server-corrected
   * by `clock.ts`. After "Find a time" the map keeps drawing the selected
   * meeting time instead.
   */
  const tickedNow = useNow();
  const landingInstantMs = tickedNow + (dialOffset ?? 0) * 60_000;
  const dialZone = deviceZone(provider);
  const onLanding = renderStage === 'add';

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    if (!isPhone) {
      wrap.style.removeProperty('--tf-phone-header-h');
      wrap.style.removeProperty('--tf-phone-bottom-h');
      return;
    }
    const update = () => {
      const header = wrap.querySelector<HTMLElement>('.tf-header');
      const bottom = wrap.querySelector<HTMLElement>('.tf-output-row');
      if (header) {
        wrap.style.setProperty('--tf-phone-header-h', `${header.getBoundingClientRect().height}px`);
      }
      if (bottom) {
        wrap.style.setProperty('--tf-phone-bottom-h', `${bottom.getBoundingClientRect().height}px`);
      } else {
        wrap.style.removeProperty('--tf-phone-bottom-h');
      }
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(update);
    const header = wrap.querySelector<HTMLElement>('.tf-header');
    const bottom = wrap.querySelector<HTMLElement>('.tf-output-row');
    if (header) ro.observe(header);
    if (bottom) ro.observe(bottom);
    return () => ro.disconnect();
  }, [isPhone, renderStage]);

  const phoneDuration: DurationMinutes = linkDuration ?? 30;
  const phoneRefZone = zones[0]?.timeZone ?? dialZone;
  const phoneStartMinute = useMemo(() => {
    const raw =
      startMinute !== null
        ? startMinute
        : startAtNowMinute(phoneRefZone, tickedNow, phoneDuration, provider);
    return Math.max(0, Math.min(1440 - phoneDuration, raw));
  }, [startMinute, phoneRefZone, tickedNow, phoneDuration]);

  const phoneModelInput: ModelInput = useMemo(
    () => ({ zones, date, durationMinutes: phoneDuration }),
    [zones, date, phoneDuration],
  );

  const phoneViewModel = useMemo(() => {
    const resolved = resolveRefDay(
      zones.length > 0
        ? phoneModelInput
        : {
            zones: [{ id: 'ref', timeZone: phoneRefZone, via: 'device' }],
            date,
            durationMinutes: phoneDuration,
          },
      provider,
    );
    const selectedSlot = Math.round(phoneStartMinute / 15);
    const instantMs = resolved.ok ? resolved.day.startMs + selectedSlot * SLOT_MS : tickedNow;
    const nowFields = provider.localFields(phoneRefZone, tickedNow);
    const today = formatCivilDate(nowFields);
    const nowMinute = date === today ? nowFields.hour * 60 + nowFields.minute : null;
    const refLabel = labelAt(displayZoneNames, provider, phoneRefZone, instantMs);

    const answer = answerLine(phoneModelInput, selectedSlot, provider, displayZoneNames);
    const score = zones.length >= 2 ? scoreDay(phoneModelInput, provider, displayZoneNames) : null;
    const slotKind =
      score !== null && score.issue === undefined ? (score.everyone[selectedSlot] ?? 'none') : null;
    const rating: 'best' | 'ok' | 'down' | null =
      slotKind === null ? null : slotKind === 'best' ? 'best' : slotKind === 'ok' ? 'ok' : 'down';
    const windows =
      zones.length >= 2 ? worksWindows(phoneModelInput, provider, displayZoneNames) : [];
    const hourRatingsList =
      zones.length >= 2
        ? hourRatings(phoneModelInput, provider, displayZoneNames)
        : Array<null>(24).fill(null);
    const leastBad =
      zones.length >= 2 && score !== null && score.best.length === 0
        ? leastBadGroups(phoneModelInput, provider, displayZoneNames)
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

    const quickZones: QuickZone[] = QUICK_PICKER_ZONES.filter(
      (tzId) => !zones.some((z) => z.timeZone === tzId),
    ).map((tzId) => {
      const lbl = labelAt(displayZoneNames, provider, tzId, instantMs);
      return { timeZone: tzId, code: lbl.code, name: lbl.short };
    });

    const refTimeText = `${formatTime(provider.localFields(phoneRefZone, instantMs))} ${refLabel.code}`;
    const mapLabel = `Map seen from above the North Pole at ${refTimeText}. Pie slices are hourly time zones, shaded like the sky there. Added: ${added.map((a) => a.code).join(', ') || 'none'}.`;

    return {
      instantMs,
      today,
      nowMinute,
      refCode: refLabel.code,
      answer,
      rating,
      windows,
      hourRatings: hourRatingsList,
      leastBad,
      bestItems,
      hasEligible: score !== null && score.best.length > 0,
      slices,
      added,
      dayRows,
      pickerZones,
      quickZones,
      mapLabel,
    };
  }, [zones, phoneModelInput, phoneRefZone, date, phoneDuration, phoneStartMinute, tickedNow]);

  const modelInput: ModelInput = useMemo(
    () => ({ zones, date, durationMinutes }),
    [zones, date, durationMinutes],
  );

  const viewModel = useMemo(() => {
    if (zones.length === 0) {
      const instantMs = onLanding ? landingInstantMs : now();
      const refZone = deviceZone(provider);
      const refText = (() => {
        try {
          return `${formatTime(provider.localFields(refZone, instantMs))} ${
            labelAt(zoneNames, provider, refZone, instantMs).code
          }`;
        } catch {
          return undefined;
        }
      })();
      return {
        instantMs,
        selectedStartMinute: 600,
        chips: [] as ZoneChipItem[],
        slices: mapSlices(instantMs, provider, zoneNames, []),
        added: [],
        mapLabel: `Map seen from above the North Pole${refText ? ` at ${refText}` : ''}. Pie slices are hourly time zones, shaded like the sky there. Added: none.`,
        rows: [],
        everyone: [],
        works: [] as WorksWindow[],
        headlineText: 'Add everyone’s time zones',
        headlineTitle: undefined as string | undefined,
        bestItems: [] as BestTimeItem[],
        hasEligible: false,
        rating: 'none' as SlotKind,
        headlineSub: undefined as string | undefined,
        everyoneRows: [] as EveryoneTimeRow[],
        leastBad: [] as LeastBadGroup[],
        dayText: '',
        sheetTitle: '',
        sliderLabel: 'Meeting start',
        sliderValueText: '',
        dstNote: undefined as string | undefined,
      };
    }

    const day = refDay(modelInput, provider);
    const score = scoreDay(modelInput, provider, zoneNames);
    const maxStart = 1440 - durationMinutes;
    const fallbackStart = (score.best[0]?.startSlot ?? 40) * 15;
    const rawStart = startMinute !== null ? startMinute : fallbackStart;
    const selectedStartMinute = Math.max(0, Math.min(maxStart, rawStart));
    const selectedSlot = Math.round(selectedStartMinute / 15);
    // Round 11 (ADR-0016): the headline names the start the user picked; with
    // nothing picked yet it names the engine's top candidate.
    // Round 13 (ADR-0017 item 3): format headline in viewerZone.
    const viewer = deviceZone(provider);
    const hl = headline(
      modelInput,
      provider,
      zoneNames,
      score,
      startMinute !== null ? { startSlot: selectedSlot } : undefined,
      viewer,
    );
    const instantMs = onLanding ? landingInstantMs : day.startMs + selectedSlot * SLOT_MS;
    const everyoneRows =
      score.issue === undefined
        ? everyoneTimes(modelInput, provider, zoneNames, instantMs, durationMinutes, viewer)
        : [];
    const headlineTitle =
      score.issue === undefined
        ? `${formatTime(provider.localFields('UTC', instantMs))} UTC`
        : undefined;

    const rows = barRows(modelInput, provider, zoneNames, selectedSlot);
    const slices = mapSlices(
      instantMs,
      provider,
      zoneNames,
      zones.map((z) => z.timeZone),
    );
    const added = mapAdded(modelInput, instantMs, provider, zoneNames);
    const chips: ZoneChipItem[] = zones.map((z) => {
      const lbl = labelAt(zoneNames, provider, z.timeZone, instantMs);
      const offsetMinutes = provider.offsetMinutesAt(z.timeZone, instantMs);
      const fields = provider.localFields(z.timeZone, instantMs);
      return {
        id: z.id,
        code: lbl.code,
        name: z.label ?? lbl.short,
        via: z.via,
        offsetMinutes,
        localHour: fields.hour + fields.minute / 60,
      };
    });

    const refZone = zones[0]!.timeZone;
    const refLabel = labelAt(zoneNames, provider, refZone, instantMs);
    const refFields = provider.localFields(refZone, instantMs);
    const refTimeText = `${formatTime(refFields)} ${refLabel.code}`;
    const bestItems: BestTimeItem[] = hl.best.map((b) => ({
      startMinute: b.startSlot * 15,
      kind: b.kind,
      title: b.title,
      detail: b.detail,
    }));

    // Round 11 (ADR-0016): the per-zone time list is gone from the answer
    // card; only the badge rating of the selected slot and the chosen date's
    // weekday label remain.
    const rating: SlotKind =
      score.issue !== undefined ? 'none' : (score.everyone[selectedSlot] ?? 'none');
    const dayText = dayLabel(date);
    // Round 11 grouped "Least bad times" rows (shown when nothing is eligible).
    const leastBad = score.best.length === 0 ? leastBadGroups(modelInput, provider, zoneNames) : [];

    return {
      instantMs,
      selectedStartMinute,
      chips,
      slices,
      added,
      mapLabel: `Map seen from above the North Pole at ${refTimeText}. Pie slices are hourly time zones, shaded like the sky there. Added: ${chips.map((c) => c.code).join(', ') || 'none'}.`,
      rows,
      everyone: score.everyone,
      // Round 10 "When it works" (ADR-0015): ranges for <BestTimes>,
      // computed from the whole reference day (independent of startMinute).
      works: worksWindows(modelInput, provider, zoneNames),
      headlineText: hl.text,
      headlineTitle,
      headlineSub: hl.sub,
      everyoneRows,
      bestItems,
      hasEligible: score.best.length > 0,
      rating,
      leastBad,
      dayText,
      sheetTitle: `Map at ${refTimeText}`,
      sliderLabel: 'Meeting start',
      sliderValueText: `${refTimeText}, ${durationMinutes} minutes`,
      dstNote: day.dstNote,
    };
  }, [modelInput, zones, date, durationMinutes, startMinute, onLanding, landingInstantMs]);

  const activeInstantMs = isPhone ? phoneViewModel.instantMs : viewModel.instantMs;
  const activeDuration = isPhone ? phoneDuration : durationMinutes;
  const activeModelInput = isPhone ? phoneModelInput : modelInput;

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
        const lbl = labelAt(displayZoneNames, provider, canonical, activeInstantMs);
        showToast(`${lbl.code} is already in`);
        return;
      }
      if (zones.length >= MAX_ZONES) {
        showToast(`Maximum ${MAX_ZONES} zones reached`);
        return;
      }
      addZone(canonical, via, label);
    },
    [zones, activeInstantMs, addZone, showToast],
  );

  const handleMapPick = useCallback(
    (offsetMinutes: number) => {
      const offsetOf = (z: string) => provider.offsetMinutesAt(z, activeInstantMs);
      const isDstActiveFor = (z: string) => {
        const info = zoneNames.info(z);
        return info !== undefined && offsetOf(z) !== info.std.offset;
      };
      const activeSlices = isPhone ? phoneViewModel.slices : viewModel.slices;
      const rep =
        zoneNames.representative(offsetMinutes, isDstActiveFor, offsetOf) ??
        activeSlices.find((s) => s.offsetMinutes === offsetMinutes)?.zone;
      if (!rep) {
        showToast('No common time zone in that slice');
        return;
      }
      const existing = zones.find((z) => offsetOf(z.timeZone) === offsetMinutes);
      if (existing) {
        const lbl = labelAt(displayZoneNames, provider, existing.timeZone, activeInstantMs);
        showToast(`${lbl.code} is already in`);
        return;
      }
      handleAddZone(rep, 'map');
    },
    [
      zones,
      activeInstantMs,
      isPhone,
      phoneViewModel.slices,
      viewModel.slices,
      handleAddZone,
      showToast,
    ],
  );

  const handleDurationChange = useCallback(
    (nextDuration: number) => {
      const d = nextDuration as DurationMinutes;
      setDuration(d);
      if (startMinute !== null && startMinute > 1440 - d) {
        setStart(1440 - d);
      }
    },
    [setDuration, setStart, startMinute],
  );

  /**
   * Round 10 (ADR-0015): the dock has one primary button, Add to calendar.
   * Its menu carries the plain compose links, the .ics text and the text
   * summary — assembled here from the engine exactly as the old Copy
   * summary / Download .ics buttons did, then handed to AddToCalendar.
   */
  const output = useMemo(() => {
    const base = {
      title: 'Meeting',
      startMs: activeInstantMs,
      endMs: activeInstantMs + activeDuration * 60_000,
      fileName: `time-finder-${date}.ics`,
      summaryText: '',
      icsText: '',
    };
    if (zones.length === 0) return base;
    try {
      const evalResult = evaluateMeetingTime(
        {
          profiles: profilesFor(zones),
          start: msToIso(activeInstantMs),
          durationMinutes: activeDuration,
          includeRest: true,
        },
        provider,
      );
      const summaryText = buildTextSummary(
        summaryInput(evalResult.candidate, activeModelInput, provider, displayZoneNames),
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
  }, [zones, activeInstantMs, activeDuration, activeModelInput, date]);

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
        return formatTime(provider.localFields(zone, activeInstantMs));
      } catch {
        return '';
      }
    },
    [activeInstantMs],
  );

  const axisLabels = isPhone ? PHONE_AXIS_LABELS : DESKTOP_AXIS_LABELS;

  const searchPlaceholder =
    renderStage === 'add'
      ? 'Search: EST, Tokyo, India, +5:30'
      : 'Add another zone, city or country';

  const searchBox = (
    <ZoneSearch
      big={renderStage === 'add'}
      search={search}
      onAdd={handleSearchAdd}
      placeholder={searchPlaceholder}
      timeFor={timeFor}
      {...(renderStage === 'add' && zones.length >= 2 ? { onEmptyEnter: lineUp } : {})}
    />
  );

  /**
   * Share link for the current state (ADR-0011). Absolute on the deployed
   * origin so it can be pasted anywhere; `at` only once a time is picked.
   */
  const shareUrl = useMemo(() => {
    if (zones.length === 0) return '';
    const origin = typeof window === 'undefined' ? '' : window.location.origin;
    return buildShareUrl(
      {
        zones: zones.map((zone) => zone.timeZone),
        date,
        durationMinutes: isPhone ? phoneDuration : durationMinutes,
        startMinute: isPhone
          ? zones.length >= 2
            ? phoneStartMinute
            : null
          : renderStage === 'add'
            ? null
            : startMinute,
      },
      { tz: provider, origin, path: SHARE_APP_PATH },
    );
  }, [
    zones,
    date,
    isPhone,
    phoneDuration,
    phoneStartMinute,
    durationMinutes,
    startMinute,
    renderStage,
  ]);

  const handleShareCopied = useCallback(
    (ok: boolean) => {
      showToast(ok ? 'Link copied' : 'Copy was blocked: select the address instead');
    },
    [showToast],
  );

  return (
    <div
      ref={wrapRef}
      className={`tf-wrap${!isPhone && renderStage !== 'add' ? ' tf-wrap--lined' : ''}`}
    >
      <Header
        theme={theme}
        onChangeTheme={setTheme}
        night={night}
        onChangeNight={setNight}
        beadMarks={beadMarks}
        onChangeBeadMarks={setBeadMarks}
        onAbout={() => setIntroOpen(true)}
        tzdbVersion={provider.tzdbVersion}
        shareUrl={shareUrl}
        shareTimePicked={
          isPhone ? zones.length >= 2 : startMinute !== null && renderStage !== 'add'
        }
        shareCopyOnTap={isPhone}
        onShareCopied={handleShareCopied}
      />

      {openedFromLink ? <ShareLinkBanner onDismiss={dismissShareNotice} /> : null}

      {isPhone ? (
        <OneScreen
          zones={zones}
          date={date}
          today={phoneViewModel.today}
          startMinute={phoneStartMinute}
          lengthMinutes={phoneDuration}
          nowMinute={phoneViewModel.nowMinute}
          beadMarks={beadMarks}
          night={night}
          instantMs={phoneViewModel.instantMs}
          slices={phoneViewModel.slices}
          added={phoneViewModel.added}
          mapLabel={phoneViewModel.mapLabel}
          refCode={phoneViewModel.refCode}
          answer={phoneViewModel.answer}
          rating={phoneViewModel.rating}
          windows={phoneViewModel.windows}
          hourRatings={phoneViewModel.hourRatings}
          leastBad={phoneViewModel.leastBad}
          bestItems={phoneViewModel.bestItems}
          hasEligible={phoneViewModel.hasEligible}
          dayRows={phoneViewModel.dayRows}
          pickerZones={phoneViewModel.pickerZones}
          quickZones={phoneViewModel.quickZones}
          search={search}
          timeFor={timeFor}
          output={output}
          onStartChange={setStart}
          onNow={() => snapStartToNow(tickedNow)}
          onDateChange={setDate}
          onMapPick={handleMapPick}
          onAddZone={handleSearchAdd}
          onRemoveZone={removeZone}
          onClearAll={handleClearAll}
          onToast={showToast}
        />
      ) : renderStage === 'add' ? (
        <Landing
          searchBox={searchBox}
          chips={viewModel.chips}
          onRemoveZone={removeZone}
          onClearAll={handleClearAll}
          onLineUp={lineUp}
          instantMs={viewModel.instantMs}
          mapSlices={viewModel.slices}
          mapAdded={viewModel.added}
          night={night}
          onMapPick={handleMapPick}
          mapLabel={viewModel.mapLabel}
          dialNowMs={tickedNow}
          dialOffsetMinutes={dialOffset}
          onDialChange={setDialOffset}
          dialZone={dialZone}
          provider={provider}
          zoneNames={zoneNames}
        />
      ) : (
        <LinedUp
          chips={viewModel.chips}
          onRemoveZone={removeZone}
          date={date}
          durationMinutes={durationMinutes}
          startMinute={viewModel.selectedStartMinute}
          onDateChange={setDate}
          onDurationChange={handleDurationChange}
          onStartChange={setStart}
          rating={viewModel.rating}
          headlineText={viewModel.headlineText}
          headlineTitle={viewModel.headlineTitle}
          headlineSub={viewModel.headlineSub}
          everyoneRows={viewModel.everyoneRows}
          dayText={viewModel.dayText}
          barRows={viewModel.rows}
          everyone={viewModel.everyone}
          works={viewModel.works}
          leastBad={viewModel.leastBad}
          axisLabels={axisLabels}
          sliderLabel={viewModel.sliderLabel}
          sliderValueText={viewModel.sliderValueText}
          bestItems={viewModel.bestItems}
          hasEligible={viewModel.hasEligible}
          instantMs={viewModel.instantMs}
          mapSlices={viewModel.slices}
          mapAdded={viewModel.added}
          night={night}
          mapLabel={viewModel.mapLabel}
          isPhone={isPhone}
          onOpenMapSheet={() => {}}
          mapTriggerRef={mapTriggerRef}
          output={output}
          onToast={showToast}
          onBack={() => setStage('add')}
        />
      )}

      <Intro open={introOpen} onClose={() => setIntroOpen(false)} />

      <Toast message={toastMessage} action={toastAction} />
    </div>
  );
}
