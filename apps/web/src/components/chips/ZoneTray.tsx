import { sky } from '@time-finder/ui';
import { ZoneGlyph } from './ZoneGlyph';
import type { ZoneChipItem } from './ZoneChips';

/**
 * Round-10 start-screen zone tray (design/handoff/README.md "Product flow"
 * item 1): a card with "N zones" + Clear all on top, then compact chips in a
 * FIXED-height area that scrolls inside itself, so adding or removing a zone
 * never shifts the layout. Empty state is a dashed box.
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
  return (
    <div className="tf-tray" data-testid="zone-tray">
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
          className="tf-tray-chips"
          role="list"
          aria-label="Zones in this meeting"
          data-testid="zone-chips"
        >
          {items.map((item) => (
            <li
              key={item.id}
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
        </ul>
      ) : (
        <p className="tf-tray-empty" data-testid="tray-empty">
          Tap or drag across the map, or search.
        </p>
      )}
    </div>
  );
}
