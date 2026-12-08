import { useEffect, useRef, useState } from 'react';

import { sky } from '../../../../../packages/ui/src/sky';
import { ZoneGlyph } from './ZoneGlyph';

export interface ZoneChipItem {
  id: string;
  code: string;
  name: string;
  via: 'device' | 'search' | 'map';
  offsetMinutes: number;
  localHour: number;
}

export interface ZoneChipsProps {
  items: readonly ZoneChipItem[];
  onRemove: (id: string) => void;
  ariaLabel: string;
  scrollable?: boolean;
}

export function ZoneChips({ items, onRemove, ariaLabel, scrollable = false }: ZoneChipsProps) {
  const listRef = useRef<HTMLUListElement | null>(null);
  const [hasOverflow, setHasOverflow] = useState(false);

  useEffect(() => {
    if (!scrollable) {
      setHasOverflow(false);
      return;
    }
    const el = listRef.current;
    if (!el) return;
    const check = () => {
      setHasOverflow(el.scrollHeight > el.clientHeight + 2 || el.scrollWidth > el.clientWidth + 2);
    };
    check();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [items, scrollable]);

  const showFade = scrollable && (hasOverflow || items.length > 4);

  return (
    <div className={`tf-fadewrap${showFade ? ' tf-fadewrap--more' : ''}`}>
      <ul
        ref={listRef}
        className={`tf-chips${scrollable ? ' tf-chips--scroll' : ''}`}
        aria-label={ariaLabel}
        data-testid="zone-chips"
      >
        {items.map((item) => (
          <li key={item.id} className="tf-chip">
            <ZoneGlyph offsetMinutes={item.offsetMinutes} size={28} color={sky(item.localHour)} />
            <span>{item.code}</span>
            <span className="tf-chip-name">
              {item.name}
              {item.via === 'device' ? ' · your device' : ''}
            </span>
            <button
              type="button"
              className="tf-chip-rm"
              aria-label={`Remove ${item.name}`}
              onClick={() => onRemove(item.id)}
            >
              ×
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
