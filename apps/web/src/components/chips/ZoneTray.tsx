import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { sky } from '@time-finder/ui';
import { ZoneGlyph } from './ZoneGlyph';
import type { ZoneChipItem } from './ZoneChips';

/**
 * Round-11 start-screen zone tray (design/handoff/README.md "Product flow"
 * item 1, ADR-0016 item 5): a card with "N zones" + Clear all on top, then
 * compact chips in a FIXED-height area (one row on desktop, two on phone).
 * The area never scrolls: after layout the chips that do not fit are hidden
 * from the end and a solid "+N" chip takes their place. "+N" opens the list of
 * every zone as an overlay above the tray, so it cannot shift the layout.
 */

export interface ZoneTrayProps {
  items: readonly ZoneChipItem[];
  onRemove: (id: string) => void;
  onClearAll: () => void;
}

/** Compact "UTC+5:30" / "UTC−3" label for the chip title tooltip. */
function utcLabel(offsetMinutes: number): string {
  const sign = offsetMinutes < 0 ? '\u2212' : '+';
  const abs = Math.abs(offsetMinutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return `UTC${sign}${String(h)}${m > 0 ? `:${String(m).padStart(2, '0')}` : ''}`;
}

export function ZoneTray({ items, onRemove, onClearAll }: ZoneTrayProps) {
  const n = items.length;
  const chipsRef = useRef<HTMLUListElement | null>(null);
  const trayRef = useRef<HTMLDivElement | null>(null);
  const moreRef = useRef<HTMLLIElement | null>(null);
  const moreBtnRef = useRef<HTMLButtonElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const [overflowCount, setOverflowCount] = useState(0);
  const [listOpen, setListOpen] = useState(false);

  /**
   * Hide chips from the end until a solid "+N" chip fits on the last row
   * (the prototype's `fitTray`). Runs before paint, and again on any resize,
   * so the tray keeps its height whatever the viewport or zone count.
   */
  const fit = useCallback(() => {
    const box = chipsRef.current;
    const more = moreRef.current;
    if (!box || !more) return;
    const chips = Array.from(box.querySelectorAll<HTMLElement>('li[data-chip]'));
    const overflows = (): boolean => {
      const limit = box.getBoundingClientRect().bottom + 0.5;
      return Array.from(box.children).some((child) => {
        const el = child as HTMLElement;
        return !el.hidden && el.getBoundingClientRect().bottom > limit;
      });
    };

    for (const chip of chips) chip.hidden = false;
    more.hidden = true;
    if (!overflows()) {
      setOverflowCount(0);
      return;
    }

    more.hidden = false;
    let hidden = 0;
    for (let i = chips.length - 1; i >= 0; i--) {
      const chip = chips[i];
      if (!chip) break;
      chip.hidden = true;
      hidden += 1;
      if (!overflows()) break;
    }
    setOverflowCount(hidden);
  }, []);

  useLayoutEffect(() => {
    fit();
  }, [fit, items]);

  useEffect(() => {
    const box = chipsRef.current;
    if (!box || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => fit());
    observer.observe(box);
    return () => observer.disconnect();
  }, [fit, n]);

  /**
   * Back to "+N" after the list closes. When every chip fits again the "+N"
   * chip is gone, so focus lands on the tray's other control instead of
   * nowhere.
   */
  const closeList = useCallback(() => {
    setListOpen(false);
    const more = moreBtnRef.current;
    if (more && more.offsetParent !== null) {
      more.focus();
      return;
    }
    trayRef.current?.querySelector<HTMLButtonElement>('.tf-tray-clear')?.focus();
  }, []);

  // The overlay list: focus moves in, Esc / Done / an outside click closes it
  // and focus returns to "+N".
  useEffect(() => {
    if (!listOpen) return;
    if (n === 0) {
      setListOpen(false);
      return;
    }
    listRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      closeList();
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (listRef.current?.contains(target)) return;
      if (moreBtnRef.current?.contains(target)) return;
      closeList();
    };
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [listOpen, n, closeList]);
  return (
    <div className="tf-tray" data-testid="zone-tray" ref={trayRef}>
      <div className="tf-tray-head">
        <span>{n > 0 ? `${String(n)} zone${n === 1 ? '' : 's'}` : 'No zones yet'}</span>
        {n > 0 ? (
          <button
            type="button"
            className="tf-tray-clear"
            data-testid="clear-all-btn"
            onClick={onClearAll}
          >
            Clear all
          </button>
        ) : null}
      </div>
      {n > 0 ? (
        <ul
          ref={chipsRef}
          className="tf-tray-chips"
          role="list"
          aria-label="Zones in this meeting"
          data-testid="zone-chips"
        >
          {items.map((item) => (
            <li
              key={item.id}
              data-chip
              className="tf-tray-chip"
              title={`${item.name} · ${utcLabel(item.offsetMinutes)}`}
            >
              <ZoneGlyph offsetMinutes={item.offsetMinutes} size={24} color={sky(item.localHour)} />
              <span className="tf-tray-code">{item.code}</span>
              <span className="tf-tray-name">
                {item.name}
                {item.via === 'device' ? ' · your device' : ''}
              </span>
              <button
                type="button"
                className="tf-tray-rm"
                aria-label={`Remove ${item.name}`}
                onClick={() => onRemove(item.id)}
              >
                ×
              </button>
            </li>
          ))}
          <li ref={moreRef} className="tf-tray-morewrap" hidden={overflowCount === 0}>
            <button
              type="button"
              ref={moreBtnRef}
              className="tf-tray-more"
              data-testid="zone-more-btn"
              aria-haspopup="dialog"
              aria-expanded={listOpen}
              aria-label={`Show all ${String(n)} zones (${String(overflowCount)} not shown)`}
              onClick={() => setListOpen((open) => !open)}
            >
              +{String(overflowCount)}
            </button>
          </li>
        </ul>
      ) : (
        <p className="tf-tray-empty" data-testid="tray-empty">
          Tap or drag across the map, or search.
        </p>
      )}

      {listOpen && n > 0 ? (
        <div
          ref={listRef}
          className="tf-tray-list"
          role="dialog"
          aria-label={`All ${String(n)} zones`}
          data-testid="all-zones-list"
          tabIndex={-1}
        >
          <div className="tf-tray-list-head">
            <strong>{`All ${String(n)} zones`}</strong>
            <button
              type="button"
              className="tf-tray-clear"
              data-testid="all-zones-done"
              onClick={closeList}
            >
              Done
            </button>
          </div>
          <ul className="tf-tray-list-rows" role="list">
            {items.map((item) => (
              <li key={item.id} className="tf-tray-list-row">
                <ZoneGlyph
                  offsetMinutes={item.offsetMinutes}
                  size={28}
                  color={sky(item.localHour)}
                />
                <b className="tf-tray-code">{item.code}</b>
                <span className="tf-tray-list-name">
                  {item.name} · {utcLabel(item.offsetMinutes)}
                </span>
                <button
                  type="button"
                  className="tf-tray-list-rm"
                  aria-label={`Remove ${item.name}`}
                  onClick={() => onRemove(item.id)}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
