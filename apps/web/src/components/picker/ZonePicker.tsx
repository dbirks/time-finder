import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';

import { ZoneGlyph } from '../chips/ZoneGlyph';
import { ZoneSearch, type ZoneSearchProps } from '../search/ZoneSearch';
import './picker.css';

/**
 * Full-screen frosted zone picker (ADR-0018 item 4, round 16).
 * Shows the inline ZoneSearch box, added zones list, and Quick add chips when
 * the query is empty, or inline search results while typing.
 */

export interface PickerZone {
  id: string;
  timeZone: string;
  code: string;
  name: string;
  offsetLabel: string;
  timeLabel: string;
  offsetMinutes: number;
  skyColor: string;
}

export interface QuickZone {
  timeZone: string;
  code: string;
  name: string;
}

export interface ZonePickerProps {
  open: boolean;
  zones: readonly PickerZone[];
  quick: readonly QuickZone[];
  search: ZoneSearchProps['search'];
  timeFor: ZoneSearchProps['timeFor'];
  onAdd: (timeZone: string, label?: string) => void;
  onRemove: (id: string) => void;
  onClearAll: () => void;
  onClose: () => void;
}

const LEAVE_DURATION_MS = 170;
const MAX_QUICK_ZONES = 8;
const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function CloseIcon({ size }: { size: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M4 7h16M9.5 7V4.5h5V7M6.2 7l.9 12.2a2 2 0 0 0 2 1.8h5.8a2 2 0 0 0 2-1.8L17.8 7M10 11v6M14 11v6" />
    </svg>
  );
}

export function ZonePicker({
  open,
  zones,
  quick,
  search,
  timeFor,
  onAdd,
  onRemove,
  onClearAll,
  onClose,
}: ZonePickerProps) {
  const [mounted, setMounted] = useState(open);
  const [leaving, setLeaving] = useState(false);
  const [hasQuery, setHasQuery] = useState(false);
  const [openSession, setOpenSession] = useState(0);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const wasOpenRef = useRef(open);
  const leaveTimerRef = useRef<number | null>(null);

  const getSearchInput = (): HTMLInputElement | null =>
    dialogRef.current?.querySelector<HTMLInputElement>('[data-testid="zone-search-input"]') ?? null;

  const focusSearchInput = (): void => {
    getSearchInput()?.focus();
  };

  useEffect(() => {
    if (leaveTimerRef.current !== null) {
      window.clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }

    if (open) {
      setLeaving(false);
      setMounted(true);
      if (!wasOpenRef.current) {
        wasOpenRef.current = true;
        setHasQuery(false);
        setOpenSession((prev) => prev + 1);
      }
      return undefined;
    }

    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      if (prefersReducedMotion()) {
        setLeaving(false);
        setMounted(false);
        return undefined;
      }
      setLeaving(true);
      leaveTimerRef.current = window.setTimeout(() => {
        leaveTimerRef.current = null;
        setLeaving(false);
        setMounted(false);
      }, LEAVE_DURATION_MS);
    }

    return () => {
      if (leaveTimerRef.current !== null) {
        window.clearTimeout(leaveTimerRef.current);
        leaveTimerRef.current = null;
      }
    };
  }, [open]);

  useEffect(() => {
    if (open && mounted) {
      focusSearchInput();
    }
  }, [open, mounted, openSession]);

  if (!mounted) return null;

  const handleAdd = (timeZone: string, label?: string): void => {
    setHasQuery(false);
    onAdd(timeZone, label);
    focusSearchInput();
  };

  const handleDialogKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Escape') {
      const input = getSearchInput();
      const isBoxEmpty = (input?.value ?? '').trim() === '';
      if (isBoxEmpty && !event.defaultPrevented) {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      } else if (!isBoxEmpty) {
        setHasQuery(false);
      }
      return;
    }

    if (event.key !== 'Tab' || !dialogRef.current) return;
    const focusables = [
      ...dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
    ].filter((el) => !el.hasAttribute('hidden') && el.getAttribute('aria-hidden') !== 'true');
    if (focusables.length === 0) return;

    const first = focusables[0]!;
    const last = focusables[focusables.length - 1]!;
    const active = document.activeElement as HTMLElement | null;

    if (event.shiftKey) {
      if (!active || active === first || !dialogRef.current.contains(active)) {
        event.preventDefault();
        last.focus();
      }
    } else if (!active || active === last || !dialogRef.current.contains(active)) {
      event.preventDefault();
      first.focus();
    }
  };

  const zoneCount = zones.length;
  const quickItems = quick.slice(0, MAX_QUICK_ZONES);

  return (
    <div
      ref={dialogRef}
      className={`tf-picker ${leaving ? 'tf-picker--leave' : 'tf-picker--enter'}`}
      role="dialog"
      aria-modal="true"
      aria-label="Time zones"
      data-testid="zone-picker"
      onKeyDown={handleDialogKeyDown}
    >
      <div className="tf-picker-in">
        <div className="tf-picker-bar">
          <div
            className="tf-picker-search"
            onChange={(event) => {
              const target = event.target as HTMLInputElement | null;
              if (target?.dataset.testid === 'zone-search-input') {
                setHasQuery(target.value.trim() !== '');
              }
            }}
            onMouseDown={(event) => {
              const target = event.target as HTMLElement | null;
              if (target?.closest('[data-testid="zone-search-clear"]')) {
                setHasQuery(false);
              }
            }}
          >
            <ZoneSearch
              key={openSession}
              big
              inline
              search={search}
              onAdd={handleAdd}
              placeholder="Search: EST, Tokyo, India, +5:30"
              timeFor={timeFor}
              onEmptyEnter={onClose}
            />
          </div>
          <button
            type="button"
            className="tf-picker-close"
            aria-label="Done"
            data-testid="zone-picker-close"
            onClick={onClose}
          >
            <CloseIcon size={20} />
          </button>
        </div>

        {hasQuery ? null : (
          <>
            <div className="tf-picker-zhead">
              <b>
                {zoneCount > 0
                  ? `${String(zoneCount)} zone${zoneCount === 1 ? '' : 's'}`
                  : 'No zones yet'}
              </b>
              {zoneCount > 0 ? (
                <button
                  type="button"
                  className="tf-picker-trash"
                  data-testid="zone-picker-clear-all"
                  onClick={onClearAll}
                >
                  <TrashIcon />
                  Clear all
                </button>
              ) : null}
            </div>

            {zoneCount > 0 ? (
              <ul className="tf-picker-zlist" data-testid="zone-picker-list">
                {zones.map((zone) => (
                  <li key={zone.id} className="tf-picker-zrow">
                    <ZoneGlyph offsetMinutes={zone.offsetMinutes} size={36} color={zone.skyColor} />
                    <span className="tf-picker-zt">
                      <b>{zone.code}</b>
                      <span>
                        {zone.name} · {zone.offsetLabel}
                      </span>
                    </span>
                    <span className="tf-picker-zr">{zone.timeLabel}</span>
                    <button
                      type="button"
                      className="tf-picker-xbtn"
                      aria-label={`Remove ${zone.name}`}
                      onClick={() => onRemove(zone.id)}
                    >
                      <CloseIcon size={16} />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="tf-picker-empty" data-testid="zone-picker-empty-hint">
                Type a code, a city or a country. You can add as many as you like.
              </p>
            )}

            {quickItems.length > 0 ? (
              <div className="tf-picker-quick" data-testid="zone-picker-quick">
                <span>Quick add</span>
                {quickItems.map((item) => (
                  <button
                    key={item.timeZone}
                    type="button"
                    className="tf-picker-qchip"
                    onClick={() => onAdd(item.timeZone)}
                  >
                    <b>{item.code}</b>
                    <small>{item.name}</small>
                  </button>
                ))}
              </div>
            ) : null}
          </>
        )}

        <button
          type="button"
          className="tf-picker-done"
          data-testid="zone-picker-done"
          onClick={onClose}
        >
          Done
        </button>
      </div>
    </div>
  );
}
