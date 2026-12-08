import { iconSvg } from '../../../../../packages/ui/src/icons/index';

export interface BestTimeItem {
  startMinute: number;
  title: string;
  detail: string;
  kind: 'best' | 'ok' | 'none';
}

export interface BestTimesProps {
  items: readonly BestTimeItem[];
  hasEligible: boolean;
  selectedStartMinute: number;
  onSelect: (startMinute: number) => void;
}

export function BestTimes({ items, hasEligible, selectedStartMinute, onSelect }: BestTimesProps) {
  return (
    <section
      className="tf-best"
      aria-label={hasEligible ? 'Best times' : 'Least bad times'}
      data-testid="best-times"
    >
      <h2>{hasEligible ? 'Best times' : 'Least bad times'}</h2>
      {!hasEligible && (
        <p className="tf-best-note">
          No time keeps everyone between 7 AM and 9 PM. These are the least bad.
        </p>
      )}
      {items.map((item) => {
        const pressed = item.startMinute === selectedStartMinute;
        return (
          <button
            key={item.startMinute}
            type="button"
            className="tf-best-btn"
            aria-pressed={pressed}
            onClick={() => onSelect(item.startMinute)}
          >
            {item.kind === 'best' ? (
              <span
                className="tf-icon-inline"
                aria-hidden="true"
                // Static handoff SVG icon from @time-finder/ui
                dangerouslySetInnerHTML={{ __html: iconSvg('bestThumb', 22) }}
              />
            ) : item.kind === 'ok' ? (
              <span
                className="tf-icon-inline"
                aria-hidden="true"
                // Static handoff SVG icon from @time-finder/ui
                dangerouslySetInnerHTML={{ __html: iconSvg('okShrug', 22) }}
              />
            ) : (
              <span style={{ width: 22, flexShrink: 0 }} aria-hidden="true" />
            )}
            <span>
              <span className="tf-best-title">{item.title}</span>
              <span className="tf-best-sub">{item.detail}</span>
            </span>
          </button>
        );
      })}
    </section>
  );
}
