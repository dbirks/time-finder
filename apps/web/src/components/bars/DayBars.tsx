import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type {
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
  ReactElement,
  RefObject,
} from 'react';

import {
  barGeom,
  clampStart,
  hourLabel,
  localMarkSlot,
  runsOf,
  slotToX,
  snapStart,
  xToSlot,
  SLOTS,
} from './geometry';
import { sky } from '../../../../../packages/ui/src/sky';
import * as uiIcons from '../../../../../packages/ui/src/icons/index';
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
  /** Brackets above the rows. */
  windows: BarWindow[];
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
}

/** Fallback icons: the prototype's `ic.thumb` / `ic.shrug` inner paths. */
const FALLBACK_ICONS = {
  bestThumb:
    'M7 11v9H4v-9h3zM7 11l4-7a2 2 0 0 1 2.6 2.4L12.8 10H18a2 2 0 0 1 2 2.4l-1.3 6A2.5 2.5 0 0 1 16.3 20H7',
  okShrug: 'M12 10.5v9M8.5 20l3.5-3 3.5 3M2.5 7.5l2.5 4h14l2.5-4|circle:12:6.5:2.6',
};

type IconSource = string | undefined;
type WindowIconName = 'bestThumb' | 'okShrug';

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

const TOP = 92;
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
    windows,
    startSlot,
    durationSlots,
    onChange,
    compact = false,
    axisLabels,
    label,
    valueText,
  } = props;

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const handleRef = useRef<SVGGElement | null>(null);
  const dragRef = useRef<{ pointerId: number; grabOffset: number } | null>(null);
  const phone = usePhoneBreak(wrapRef);
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');

  const isCompact = compact || phone;
  const geom = useMemo(() => barGeom({ compact: isCompact, phone }), [isCompact, phone]);

  const rh = phone ? 34 : compact ? 30 : 46;
  const gap = isCompact ? 6 : 10;
  const n = rows.length;
  const H = TOP + (n + 1) * (rh + gap) + 40;
  const maxStart = SLOTS - durationSlots;
  const start = clampStart(startSlot, durationSlots);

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
      const next = snapStart(rawSlot - grabOffset, durationSlots);
      if (next !== start) onChange(next);
    },
    [durationSlots, onChange, start],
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
    const step = e.shiftKey ? 4 : 1;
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
        next = maxStart;
        break;
      default:
        return;
    }
    e.preventDefault();
    const clamped = clampStart(next, durationSlots);
    if (clamped !== start) onChange(clamped);
  };

  const X = (slot: number): number => slotToX(slot, geom);
  const span = geom.W - geom.LW - geom.EW;
  const cw = span / 24;
  const ey = TOP + n * (rh + gap);
  const hx0 = X(start);
  const hx1 = X(start + durationSlots);
  const hxc = (hx0 + hx1) / 2;
  const hy = H - 22;

  return (
    <div className={`tf-bars${isCompact ? ' tf-bars--compact' : ''}`} ref={wrapRef}>
      <svg
        ref={svgRef}
        className="tf-bars__svg"
        viewBox={`0 0 ${geom.W} ${H}`}
        role="group"
        aria-label="Day bars, midnight to midnight, one block per hour shaded like the sky at each zone's local time."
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
            textAnchor="middle"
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
                Array.from({ length: 24 }, (_, h) => (
                  <rect
                    key={h}
                    className="tf-bars__pill"
                    x={X(h * 4) + 2.4}
                    y={y}
                    width={cw - 4.8}
                    height={rh}
                    rx={isCompact ? 9 : 13}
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

        {/* Everyone track at 15-minute precision */}
        <text className="tf-bars__all" x={12} y={ey + rh * 0.62}>
          {phone ? 'All' : 'Everyone'}
        </text>
        <rect
          className="tf-bars__track"
          x={X(0) + 2}
          y={ey + 8}
          width={span - 4}
          height={rh - 16}
          rx={(rh - 16) / 2}
        />
        {runsOf(everyone).map((run) =>
          run.kind === 'none' ? null : (
            <rect
              key={`seg-${run.start}-${run.kind}`}
              className={`tf-bars__seg${run.kind === 'ok' ? ' tf-bars__seg--ok' : ''}`}
              x={X(run.start) + 2}
              y={ey + 8}
              width={Math.max(0, X(run.end) - X(run.start) - 4)}
              height={rh - 16}
              rx={(rh - 16) / 2}
            />
          ),
        )}

        {/* Window brackets + pills */}
        {windows.map((w) => {
          const best = w.kind === 'best';
          const x0 = X(w.startSlot);
          const x1 = X(w.endSlot);
          const yb = TOP - 28;
          const cx = (x0 + x1) / 2;
          const text = best ? 'Best' : 'OK';
          const pw = 46 + text.length * 9;
          return (
            <g
              key={`win-${w.startSlot}-${w.kind}`}
              className={`tf-bars__win${best ? ' tf-bars__win--best' : ' tf-bars__win--ok'}`}
            >
              <path
                className="tf-bars__bracket"
                d={`M${x0} ${TOP - 6}V${yb}H${x1}V${TOP - 6}`}
                fill="none"
              />
              <rect
                className="tf-bars__pillwin"
                x={cx - pw / 2}
                y={yb - 34}
                width={pw}
                height={28}
                rx={14}
              />
              <g
                className="tf-bars__winicon"
                transform={`translate(${cx - pw / 2 + 8} ${yb - 32}) scale(0.92)`}
              >
                <IconGlyph name={best ? 'bestThumb' : 'okShrug'} />
              </g>
              <text className="tf-bars__pilltext" x={cx - pw / 2 + 36} y={yb - 14}>
                {text}
              </text>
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
          height={H - TOP}
          fill="transparent"
        />
      </svg>
    </div>
  );
}
