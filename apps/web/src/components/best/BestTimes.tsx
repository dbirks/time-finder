import { iconSvg } from '@time-finder/ui';

import type { LeastBadGroup, WorksWindow } from '../../model/windows';
import { firstStartOnGrid } from '../../model/windows';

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
   * Round 10 (ADR-0015): ranges instead of one row per
   * 15 minutes. When non-empty they replace the per-start list. See
   * `model/windows.ts` — App.tsx computes these with `worksWindows(...)`.
   */
  windows?: readonly WorksWindow[] | undefined;
  /**
   * Round 11 (ADR-0016): grouped "Least bad times" rows from
   * `leastBadGroups(...)` — shown instead of the legacy per-start `items`
   * when there is no window at all.
   */
  leastBad?: readonly LeastBadGroup[] | undefined;
  /**
   * Round 11 "Snapping": tapping a range picks its first start on the block
   * grid. 60 in the Hours view and on phone, 30 in the Half-hours view.
   */
  snapMinutes?: number;
  /**
   * Final design (ADR-0022, README "Right column: the side panel" item 5):
   * the same rows render twice — on the phone Compare page (background
   * `card`) and in the desktop side panel (background `card2`, shadow
   * `0 4px 14px rgba(0,0,0,.16)`). `'phone'` (the default) and `'desk'` add
   * the matching `tf-best--phone` / `tf-best--desk` class and a
   * `data-variant` attribute so the stylesheets can pick them up without a
   * media query; the desktop panel also reaches them through `.dside`, where it
   * restores the prototype's roomier metrics (padding 12 px 14 px, an 18 px
   * title, 13 px lines — `layouts/deskpanel.css`), so a panel row stands 84 px
   * against the phone's 75 px. Same markup either way.
   */
  variant?: BestTimesVariant | undefined;
}

/** Where these rows are drawn: the phone Compare page or the desktop panel. */
export type BestTimesVariant = 'phone' | 'desk';

/**
 * Best times panel. With `windows`: title "Good times to meet", one row per run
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
  leastBad,
  snapMinutes = 60,
  variant = 'phone',
}: BestTimesProps) {
  const works = windows ?? [];
  const groups = leastBad ?? [];
  const showWorks = works.length > 0;
  const showGroups = !showWorks && groups.length > 0;
  return (
    <section
      className={variant === 'desk' ? 'tf-best tf-best--desk' : 'tf-best tf-best--phone'}
      data-variant={variant}
      aria-label={
        showWorks
          ? 'Good times to meet'
          : showGroups || !hasEligible
            ? 'Least bad times'
            : 'Best times'
      }
      data-testid="best-times"
    >
      <h2>
        {showWorks
          ? 'Good times to meet'
          : showGroups || !hasEligible
            ? 'Least bad times'
            : 'Best times'}
      </h2>
      {!showWorks && !hasEligible && !showGroups && (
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
                // Round 11 "Snapping": pick the first start on the block grid
                // (the window's own start when none of its starts is on it).
                onClick={() =>
                  onSelect(
                    inside
                      ? selectedStartMinute
                      : firstStartOnGrid(win.startMinute, win.lastStartMinute, snapMinutes),
                  )
                }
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
        : showGroups
          ? groups.map((grp) => (
              <button
                key={grp.startMinute}
                type="button"
                className="tf-best-btn"
                aria-pressed={grp.startMinute === selectedStartMinute}
                onClick={() => onSelect(grp.startMinute)}
              >
                <span style={{ width: 22, flexShrink: 0 }} aria-hidden="true" />
                <span>
                  <span className="tf-best-title">{grp.title}</span>
                  <span className="tf-best-sub">{grp.detail}</span>
                  {grp.others !== '' && <span className="tf-best-sub">{grp.others}</span>}
                </span>
              </button>
            ))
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
