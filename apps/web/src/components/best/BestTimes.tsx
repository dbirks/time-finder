import { iconSvg } from '@time-finder/ui';

import type { WorksWindow } from '../../model/windows';

export interface BestTimeItem {
  startMinute: number;
  title: string;
  detail: string;
  kind: 'best' | 'ok' | 'none';
}

export interface BestTimesProps {
  /** Legacy per-start list; still rendered when no `windows` are given. */
  items: readonly BestTimeItem[];
  hasEligible: boolean;
  selectedStartMinute: number;
  onSelect: (startMinute: number) => void;
  /**
   * Round 10 (ADR-0015, "When it works"): ranges instead of one row per
   * 15 minutes. When non-empty they replace the per-start list; when empty
   * the component falls back to `items` ("Least bad times"). See
   * `model/windows.ts` — App.tsx computes these with `worksWindows(...)`.
   */
  windows?: readonly WorksWindow[] | undefined;
}

/**
 * Best times panel. With `windows`: title "When it works", one row per run
 * of consecutive good starts (handoff round 10). Tapping a row moves the
 * handle to its first start — or keeps the current start when it already
 * lies inside the window. The selected row (the one containing the current
 * start) is solid. Without `windows`: the legacy per-start rows.
 */
export function BestTimes({
  items,
  hasEligible,
  selectedStartMinute,
  onSelect,
  windows,
}: BestTimesProps) {
  const works = windows ?? [];
  const showWorks = works.length > 0;
  return (
    <section
      className="tf-best"
      aria-label={showWorks ? 'When it works' : hasEligible ? 'Best times' : 'Least bad times'}
      data-testid="best-times"
    >
      <h2>{showWorks ? 'When it works' : hasEligible ? 'Best times' : 'Least bad times'}</h2>
      {!showWorks && !hasEligible && (
        <p className="tf-best-note">
          No time keeps everyone between 7 AM and 9 PM. These are the least bad.
        </p>
      )}
      {showWorks
        ? works.map((win) => {
            // Selected when the current start lies inside the window; tapping
            // then keeps it, otherwise the handle moves to the first start.
            const inside =
              selectedStartMinute >= win.startMinute && selectedStartMinute <= win.lastStartMinute;
            return (
              <button
                key={`${win.kind}-${win.startMinute}`}
                type="button"
                className="tf-best-btn"
                aria-pressed={inside}
                onClick={() => onSelect(inside ? selectedStartMinute : win.startMinute)}
              >
                <span
                  className="tf-icon-inline"
                  aria-hidden="true"
                  // Static handoff SVG icon from @time-finder/ui
                  dangerouslySetInnerHTML={{
                    __html: iconSvg(win.kind === 'best' ? 'bestThumb' : 'okTilde', 22),
                  }}
                />
                <span>
                  <span className="tf-best-title">{win.title}</span>
                  <span className="tf-best-sub">{win.rating}</span>
                  {win.others !== '' && <span className="tf-best-sub">{win.others}</span>}
                </span>
              </button>
            );
          })
        : items.map((item) => {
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
                    dangerouslySetInnerHTML={{ __html: iconSvg('okTilde', 22) }}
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
