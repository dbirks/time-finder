import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type {
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
  ReactElement,
  RefObject,
} from 'react';

import {
  barGeom,
  bestKindIn,
  clampStart,
  frameRange,
  hourLabel,
  localMarkSlot,
  slotTimeLabel,
  slotToX,
  snapStart,
  xToSlot,
  SLOTS,
} from './geometry';
import type { Granularity } from './granularity';
import { sky } from '@time-finder/ui';
import * as uiIcons from '@time-finder/ui';
import './bars.css';

export type SlotKind = 'best' | 'ok' | 'none';

export interface BarRow {
  id: string;
  code: string;
  name: string;
  /** e.g. 'UTC−5' */
  offsetLabel: string;
  /**
   * Length 97: local clock hour (fractional, may exceed 24 / be negative —
   * wrapped for colour) at each 15-min step of the reference day; index 0 =
   * reference midnight. Comes from the engine, so DST is already handled.
   */
  localHours: number[];
  /** Local time at the selected start, e.g. '8:30 PM'. */
  endLabel: string;
}

export interface BarWindow {
  startSlot: number;
  endSlot: number;
  kind: 'best' | 'ok';
}

export interface DayBarsProps {
  rows: BarRow[];
  /** Length 96. */
  everyone: SlotKind[];
  /**
   * @deprecated Round 10 (ADR-0015, handoff Q3): the Best/OK brackets above
   * the rows are removed; the Everyone row and the "When it works" ranges
   * carry the rating. The prop is ignored and kept only so existing callers
   * keep compiling.
   */
  windows?: BarWindow[] | undefined;
  startSlot: number;
  durationSlots: number;
  onChange: (startSlot: number) => void;
  /** Docked under the big map. */
  compact?: boolean;
  /** Reference-zone labels: midnight … midnight (caller supplies). */
  axisLabels: { slot: number; text: string }[];
  /** Accessible name, e.g. 'Meeting start'. */
  label: string;
  /** aria-valuetext, e.g. '10:00 AM EST, 30 minutes'. */
  valueText: string;
  /**
   * Block granularity from the desktop toggle (round 9, ADR-0012 R9-3);
   * the caller owns the state via `useGranularity`. Phone always renders
   * hours regardless of the value.
   */
  gran?: Granularity;
}

/** Fallback icons: the prototype's `ic.thumb` / `ic.tilde` inner paths. */
const FALLBACK_ICONS = {
  bestThumb:
    'M7 11v9H4v-9h3zM7 11l4-7a2 2 0 0 1 2.6 2.4L12.8 10H18a2 2 0 0 1 2 2.4l-1.3 6A2.5 2.5 0 0 1 16.3 20H7',
  okTilde: 'M3 14.5C5.5 9.5 8.5 9 12 12s6.5 2.5 9-2.5',
};

type IconSource = string | undefined;
type WindowIconName = 'bestThumb' | 'okTilde';

function windowIconSource(name: WindowIconName): IconSource {
  return (uiIcons as { icons?: Record<WindowIconName, IconSource> }).icons?.[name];
}

/**
 * Window pill icon. Uses the `@time-finder/ui` icons export when present (an
 * SVG string), otherwise the prototype's path data; both inherit `currentColor`.
 */
function IconGlyph({ name, size = 22 }: { name: WindowIconName; size?: number }): ReactElement {
  const source = windowIconSource(name);
  if (source?.trimStart().startsWith('<')) {
    const markup = source
      .replace(/\swidth="\d+"/, ` width="${size}"`)
      .replace(/\sheight="\d+"/, ` height="${size}"`);
    return <g dangerouslySetInnerHTML={{ __html: markup }} />;
  }
  const d = source ?? FALLBACK_ICONS[name];
  const parts = d.split('|');
  const paths = parts.filter((p) => !p.startsWith('circle:'));
  const circles = parts
    .map((p) => /^circle:([-\d.]+):([-\d.]+):([-\d.]+)$/.exec(p))
    .filter((m): m is RegExpExecArray => m !== null)
    .map((m) => ({ cx: Number(m[1]), cy: Number(m[2]), r: Number(m[3]) }));
  return (
    <svg
      className="tf-bars__glyph"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {paths.map((p, i) => (
        <path key={`p${i}`} d={p} />
      ))}
      {circles.map((c, i) => (
        <circle key={`c${i}`} cx={c.cx} cy={c.cy} r={c.r} />
      ))}
    </svg>
  );
}

/** Rows start 44 units from the top (round 10: the brackets are gone).
 *  Axis labels sit at y=20 above them. */
const TOP = 44;
const LOCAL_MARKS = [0, 7, 12, 19];

/** Phone layout below a 700px container (ResizeObserver, not window width). */
function usePhoneBreak(ref: RefObject<HTMLElement | null>): boolean {
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? el.clientWidth;
      setPhone(w > 0 && w < 700);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return phone;
}

export function DayBars(props: DayBarsProps): ReactElement {
  const {
    rows,
    everyone,
    startSlot,
    durationSlots,
    onChange,
    compact = false,
    axisLabels,
    label,
    valueText,
    gran = 'hours',
  } = props;

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const handleRef = useRef<SVGGElement | null>(null);
  const dragRef = useRef<{ pointerId: number; grabOffset: number } | null>(null);
  const phone = usePhoneBreak(wrapRef);
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');

  const isCompact = compact || phone;
  const geom = useMemo(() => barGeom({ compact: isCompact, phone }), [isCompact, phone]);

  // Round-9 desktop toggle state lives with the caller; phone always shows hours.
  const effectiveGran = phone ? 'hours' : gran;
  const blockSlots = effectiveGran === 'half' ? 2 : 4;
  const blocks = SLOTS / blockSlots;

  const blockGap = blockSlots === 4 ? 2.4 : 1.6;
  const blockRx = blockSlots === 4 ? (isCompact ? 9 : 13) : isCompact ? 6 : 8;

  const rh = phone ? 34 : compact ? 30 : 46;
  const gap = isCompact ? 6 : 10;
  const n = rows.length;
  const H = TOP + (n + 1) * (rh + gap) + 40;
  const maxStart = SLOTS - durationSlots;
  const start = clampStart(startSlot, durationSlots);

  // Round 11 "Snapping": switching views rounds the start to the new grid
  // when that keeps it a good time (every covered slot rated best/ok);
  // otherwise the start is kept as-is. Only fires on an actual view change.
  const prevGranRef = useRef(effectiveGran);
  useEffect(() => {
    const prev = prevGranRef.current;
    prevGranRef.current = effectiveGran;
    if (prev === effectiveGran) return;
    const nextBlock = effectiveGran === 'half' ? 2 : 4;
    if (start % nextBlock === 0) return;
    const candidate = clampStart(Math.round(start / nextBlock) * nextBlock, durationSlots);
    if (candidate === start) return;
    const kept = everyone.slice(candidate, candidate + durationSlots).every((k) => k !== 'none');
    if (kept) onChange(candidate);
  }, [durationSlots, effectiveGran, everyone, onChange, start]);

  /** Per-row sky gradient: one continuous horizontal gradient, sliced by the hour pills. */
  const fills = useMemo(
    () =>
      rows.map((row, i) => {
        const id = `tf-bars-g-${uid}-${i}`;
        const hours = row.localHours.slice(0, SLOTS + 1);
        return {
          id,
          stops: hours.map((h, q) => ({ offset: q / SLOTS, color: sky(h) })),
        };
      }),
    [rows, uid],
  );

  const slotAt = useCallback(
    (clientX: number): number | null => {
      const svg = svgRef.current;
      if (!svg) return null;
      const rect = svg.getBoundingClientRect();
      if (rect.width === 0) return null;
      return xToSlot(((clientX - rect.left) * geom.W) / rect.width, geom);
    },
    [geom],
  );

  const moveTo = useCallback(
    (rawSlot: number, grabOffset: number): void => {
      // Drag snap (handoff round 11, "Snapping"): the handle moves by whole
      // blocks — one hour in the Hours view, half hours in the Half-hours
      // view — so the frame never straddles two blocks.
      const next = snapStart(rawSlot - grabOffset, durationSlots, blockSlots);
      if (next !== start) onChange(next);
    },
    [blockSlots, durationSlots, onChange, start],
  );

  const onPointerDown = (e: ReactPointerEvent<SVGSVGElement>): void => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const m = slotAt(e.clientX);
    if (m === null) return;
    const onHandle = m >= start - 1 && m <= start + durationSlots + 1;
    const grabOffset = onHandle ? m - start : durationSlots / 2;
    dragRef.current = { pointerId: e.pointerId, grabOffset };
    e.currentTarget.setPointerCapture(e.pointerId);
    moveTo(m, grabOffset);
  };

  const onPointerMove = (e: ReactPointerEvent<SVGSVGElement>): void => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const m = slotAt(e.clientX);
    if (m !== null) moveTo(m, drag.grabOffset);
  };

  const endDrag = (e: ReactPointerEvent<SVGSVGElement>): void => {
    if (dragRef.current?.pointerId !== e.pointerId) return;
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    handleRef.current?.focus({ preventScroll: true });
  };

  const onKeyDown = (e: ReactKeyboardEvent<SVGGElement>): void => {
    // Round 11 "Snapping": arrows move one block (an hour, or half an hour
    // in the half-hours view), Shift moves 60 minutes; End lands on the last
    // grid start that still fits, so the start stays on the block grid.
    const step = e.shiftKey ? 4 : blockSlots;
    let next: number | null = null;
    switch (e.key) {
      case 'ArrowLeft':
      case 'ArrowDown':
        next = start - step;
        break;
      case 'ArrowRight':
      case 'ArrowUp':
        next = start + step;
        break;
      case 'PageDown':
        next = start - 4;
        break;
      case 'PageUp':
        next = start + 4;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = Math.floor(maxStart / blockSlots) * blockSlots;
        break;
      default:
        return;
    }
    e.preventDefault();
    // Stay on the block grid: 0 … the latest grid start that still fits.
    const gridMax = Math.floor(maxStart / blockSlots) * blockSlots;
    const clamped = Math.min(gridMax, Math.max(0, next));
    if (clamped !== start) onChange(clamped);
  };

  const X = (slot: number): number => slotToX(slot, geom);
  const span = geom.W - geom.LW - geom.EW;
  const cw = (span / SLOTS) * blockSlots;
  const ey = TOP + n * (rh + gap);

  /** Everyone pills: one per block, rated by the best start inside it. */
  const allPills = useMemo(
    () =>
      Array.from({ length: blocks }, (_, b) => {
        const from = b * blockSlots;
        const kind = bestKindIn(everyone, from, from + blockSlots);
        const label = kind === 'best' ? 'Best' : kind === 'ok' ? 'OK' : 'someone is asleep';
        return { from, kind, title: `${slotTimeLabel(from)}: ${label}` };
      }),
    [blocks, blockSlots, everyone],
  );
  // Round-10 handle (fix #3): the frame covers the whole pills the meeting
  // touches (start rounded down, end rounded up to the block size), so it is
  // centred on them; the exact time stays in the headline.
  const frame = frameRange(start, durationSlots, blockSlots);
  const hx0 = X(frame.from);
  const hx1 = X(frame.to);
  const hxc = (hx0 + hx1) / 2;
  const hy = H - 22;

  return (
    <div className={`tf-bars${isCompact ? ' tf-bars--compact' : ''}`} ref={wrapRef}>
      <svg
        ref={svgRef}
        className="tf-bars__svg"
        viewBox={`0 0 ${geom.W} ${H}`}
        role="group"
        aria-label={`Day bars, midnight to midnight, one block per ${
          effectiveGran === 'half' ? 'half hour' : 'hour'
        } shaded like the sky at each zone's local time.`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <defs>
          {fills.map((g) => (
            <linearGradient
              key={g.id}
              id={g.id}
              gradientUnits="userSpaceOnUse"
              x1={X(0)}
              y1={0}
              x2={X(SLOTS)}
              y2={0}
            >
              {g.stops.map((s, i) => (
                <stop key={i} offset={s.offset} stopColor={s.color} />
              ))}
            </linearGradient>
          ))}
        </defs>

        {/* Phone: labels every 6 hours, 'midnight' shortened to '12a' (prototype barsSVG). */}
        {(phone
          ? axisLabels
              .filter((l) => l.slot % 24 === 0)
              .map((l) => ({ ...l, text: /^midnight$/i.test(l.text) ? '12a' : l.text }))
          : axisLabels
        ).map((lb) => (
          <text
            key={`${lb.slot}-${lb.text}`}
            className={`tf-bars__axis${lb.slot % 48 === 0 ? ' tf-bars__axis--strong' : ''}`}
            x={X(lb.slot)}
            y={20}
            textAnchor={phone && lb.slot === 96 ? 'end' : 'middle'}
          >
            {lb.text}
          </text>
        ))}

        {rows.map((row, i) => {
          const y = TOP + i * (rh + gap);
          const grad = fills[i];
          return (
            <g key={row.id}>
              <text className="tf-bars__code" x={12} y={y + rh * (isCompact ? 0.66 : 0.46)}>
                {row.code}
              </text>
              {!isCompact && (
                <text className="tf-bars__meta" x={12} y={y + rh * 0.46 + 17}>
                  {row.name} · {row.offsetLabel}
                </text>
              )}
              {grad &&
                Array.from({ length: blocks }, (_, b) => (
                  <rect
                    key={b}
                    className="tf-bars__pill"
                    x={X(b * blockSlots) + blockGap}
                    y={y}
                    width={cw - 2 * blockGap}
                    height={rh}
                    rx={blockRx}
                    fill={`url(#${grad.id})`}
                  />
                ))}
              {!isCompact &&
                LOCAL_MARKS.map((lh) => {
                  const slot = localMarkSlot(row.localHours, lh);
                  if (slot === null) return null;
                  return (
                    <text key={lh} className="tf-bars__mark" x={X(slot) + 6} y={y + rh - 9}>
                      {hourLabel(lh)}
                    </text>
                  );
                })}
              {!phone && (
                <text className="tf-bars__end" x={geom.W - geom.EW + 12} y={y + rh / 2 + 6}>
                  {row.endLabel}
                </text>
              )}
            </g>
          );
        })}

        {/* Everyone row: one pill per block, rated by the best start inside it
            (round 9): Best = solid + thumbs-up, OK = 3px outline + tilde,
            otherwise empty. Icons only when the pill is wide enough; never on
            phone. Each pill carries a title like "10:00 AM: Best". */}
        <text className="tf-bars__all" x={12} y={ey + rh * 0.62}>
          {phone ? 'All' : 'Everyone'}
        </text>
        {allPills.map((pill) => {
          const x = X(pill.from) + blockGap;
          const w = cw - 2 * blockGap;
          // Inset the OK pill so its 3px stroke stays inside the block.
          const inset = pill.kind === 'ok' ? 1.5 : 0;
          const iconSize = Math.min(w - 6, rh - 10, 24);
          const showIcon = pill.kind !== 'none' && !phone && iconSize >= 12;
          return (
            <g key={pill.from} className={`tf-bars__allpill tf-bars__allpill--${pill.kind}`}>
              <rect
                x={x + inset}
                y={ey + inset}
                width={w - 2 * inset}
                height={rh - 2 * inset}
                rx={blockRx}
              >
                <title>{pill.title}</title>
              </rect>
              {showIcon && (
                <g
                  className="tf-bars__allpillicon"
                  transform={`translate(${x + (w - iconSize) / 2} ${ey + (rh - iconSize) / 2})`}
                  pointerEvents="none"
                >
                  <IconGlyph
                    name={pill.kind === 'best' ? 'bestThumb' : 'okTilde'}
                    size={iconSize}
                  />
                </g>
              )}
            </g>
          );
        })}

        {/* Handle: outline frame over every row + grip with three lines below */}
        <g
          ref={handleRef}
          className="tf-bars__handle"
          tabIndex={0}
          role="slider"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={maxStart}
          aria-valuenow={start}
          aria-valuetext={valueText}
          onKeyDown={onKeyDown}
        >
          <rect
            className="tf-bars__frame"
            x={hx0 - 2}
            y={TOP - 6}
            width={hx1 - hx0 + 4}
            height={H - TOP - 22}
            rx={7}
            fill="none"
          />
          <rect className="tf-bars__grip" x={hxc - 16} y={hy - 19} width={32} height={38} rx={12} />
          <path
            className="tf-bars__lines"
            d={`M${hxc - 6} ${hy - 8}v16M${hxc} ${hy - 8}v16M${hxc + 6} ${hy - 8}v16`}
            fill="none"
          />
        </g>

        <rect
          className="tf-bars__hit"
          x={X(0)}
          y={TOP - 8}
          width={span}
          height={H - TOP + 8}
          fill="transparent"
        />
      </svg>
    </div>
  );
}
