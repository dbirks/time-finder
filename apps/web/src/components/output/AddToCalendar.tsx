/**
 * The "Add to calendar" primary button and its menu (final design, ADR-0022
 * item 6; handoff README items 26–30 and "Add to calendar").
 *
 * The menu is a `role="menu"` panel with five `role="menuitem"` rows (Google,
 * Outlook work/school, Outlook.com, .ics download, Copy as text) and an arrow
 * (tail) pointing down at the middle of the button, in the raised `--tf-pop`
 * colour with a 1 px outline. Phone: the panel is right-aligned with the button
 * row; desktop (≥ 980 px): it sits on the sticky bar's top edge. Implements the
 * WAI-ARIA Menu Button keyboard pattern (ArrowUp/Down, Home/End, Escape
 * returning focus).
 *
 * `summaryText` is the plain-line event description
 * (`meetingDescription()` in ../../model/export.ts), also used for the .ics.
 */

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';

import { icons } from '@time-finder/ui';
import { buildCalendarLinks } from '../../model/calendarLinks';
import './AddToCalendar.css';

export interface AddToCalendarProps {
  title: string;
  startMs: number;
  endMs: number;
  summaryText: string;
  icsText: string;
  fileName: string;
  onToast: (message: string) => void;
}

export function AddToCalendar({
  title,
  startMs,
  endMs,
  summaryText,
  icsText,
  fileName,
  onToast,
}: AddToCalendarProps) {
  const [open, setOpen] = useState(false);
  const [initialFocus, setInitialFocus] = useState<'menu' | 'first' | 'last'>('menu');
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  /** Mirror of `open` for the document-level capture listeners (mounted once). */
  const openRef = useRef(false);
  /** Set by the outside pointerdown that closes the menu; eaten by the next click. */
  const swallowNextClickRef = useRef(false);
  openRef.current = open;

  const links = useMemo(() => {
    try {
      return buildCalendarLinks({ title, startMs, endMs, details: summaryText });
    } catch {
      return null;
    }
  }, [title, startMs, endMs, summaryText]);

  const close = useCallback((returnFocus: boolean): void => {
    setOpen(false);
    if (returnFocus) {
      buttonRef.current?.focus();
    }
  }, []);

  const menuItems = (): HTMLElement[] =>
    Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);

  useEffect(() => {
    if (!open) return;
    if (initialFocus === 'menu') {
      menuRef.current?.focus();
      return;
    }
    const items = menuItems();
    const target = initialFocus === 'last' ? items[items.length - 1] : items[0];
    target?.focus();
  }, [open, initialFocus]);

  // Item 32 / README "Popovers in general": tapping anywhere outside the open
  // menu closes it and does nothing else. The listener runs on the capture
  // phase, before any element-level handler sees the gesture, and it prevents
  // and stops the event so the control underneath (the date chip, the back
  // chevron, a zone slice) never receives it. The click that follows the
  // pointerdown is eaten the same way — `preventDefault` on pointerdown does not
  // cancel a click — which is why this stays mounted for the whole lifetime of
  // the component rather than only while the menu is open: the click arrives
  // after the state update that unmounts the menu.
  useEffect(() => {
    const inside = (target: EventTarget | null): boolean =>
      target instanceof Node && (rootRef.current?.contains(target) ?? false);
    const handlePointerDown = (event: PointerEvent): void => {
      if (inside(event.target)) {
        swallowNextClickRef.current = false;
        return;
      }
      if (!openRef.current) return;
      event.preventDefault();
      event.stopPropagation();
      swallowNextClickRef.current = true;
      close(false);
    };
    const handleClick = (event: MouseEvent): void => {
      if (!swallowNextClickRef.current) return;
      swallowNextClickRef.current = false;
      if (inside(event.target)) return;
      event.preventDefault();
      event.stopPropagation();
    };
    const handleKeyDown = (event: globalThis.KeyboardEvent): void => {
      if (event.key === 'Escape' && openRef.current) {
        event.preventDefault();
        close(true);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('click', handleClick, true);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('click', handleClick, true);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [close]);

  const handleTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>): void => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (open) {
        menuItems()[0]?.focus();
      } else {
        setInitialFocus('first');
        setOpen(true);
      }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (open) {
        const items = menuItems();
        items[items.length - 1]?.focus();
      } else {
        setInitialFocus('last');
        setOpen(true);
      }
    }
  };

  const handleMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const items = menuItems();
    if (items.length === 0) return;
    const active = document.activeElement as HTMLElement | null;
    const currentIndex = active ? items.indexOf(active) : -1;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      const next = currentIndex >= 0 ? (currentIndex + 1) % items.length : 0;
      items[next]?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      const prev =
        currentIndex >= 0 ? (currentIndex - 1 + items.length) % items.length : items.length - 1;
      items[prev]?.focus();
    } else if (event.key === 'Home') {
      event.preventDefault();
      items[0]?.focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      items[items.length - 1]?.focus();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      close(true);
    } else if (event.key === 'Tab') {
      setOpen(false);
    }
  };

  const handleLinkKeyDown = (event: KeyboardEvent<HTMLAnchorElement>): void => {
    if (event.key === ' ') {
      event.preventDefault();
      event.currentTarget.click();
    }
  };

  const handleDownloadIcs = (): void => {
    close(true);
    try {
      const blob = new Blob([icsText], { type: 'text/calendar;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onToast('Calendar invite downloaded');
    } catch {
      onToast('Could not create calendar invite');
    }
  };

  const handleCopySummary = async (): Promise<void> => {
    close(true);
    try {
      await navigator.clipboard.writeText(summaryText);
      onToast('Summary copied');
    } catch {
      onToast('Could not copy summary');
    }
  };

  const linkItems = links
    ? [
        {
          id: 'google',
          href: links.google,
          title: 'Google Calendar',
          desc: 'Opens a new event in your browser',
          testId: 'calendar-opt-google',
        },
        {
          id: 'outlook-work',
          href: links.outlookWork,
          title: 'Outlook · work or school',
          desc: 'Microsoft 365, opens in the browser',
          testId: 'calendar-opt-outlook-work',
        },
        {
          id: 'outlook-personal',
          href: links.outlookPersonal,
          title: 'Outlook.com',
          desc: 'Personal Microsoft account',
          testId: 'calendar-opt-outlook-personal',
        },
      ]
    : [];

  return (
    <div
      ref={rootRef}
      className="tf-cal"
      data-testid="add-to-calendar"
      data-open={open ? 'true' : 'false'}
    >
      {open ? (
        <>
          <div
            ref={menuRef}
            id={menuId}
            className="tf-calmenu"
            role="menu"
            tabIndex={-1}
            aria-label="Add to calendar"
            data-testid="add-to-calendar-menu"
            onKeyDown={handleMenuKeyDown}
          >
            {linkItems.map((item) => (
              <a
                key={item.id}
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                role="menuitem"
                tabIndex={-1}
                className="tf-calmenu-item"
                data-testid={item.testId}
                onClick={() => close(false)}
                onKeyDown={handleLinkKeyDown}
              >
                <span
                  className="tf-calmenu-icon"
                  aria-hidden="true"
                  dangerouslySetInnerHTML={{ __html: icons.calendar }}
                />
                <span className="tf-calmenu-text">
                  <span className="tf-calmenu-title">{item.title}</span>
                  <span className="tf-calmenu-desc">{item.desc}</span>
                </span>
              </a>
            ))}

            <button
              type="button"
              role="menuitem"
              tabIndex={-1}
              className="tf-calmenu-item"
              data-testid="calendar-opt-ics"
              onClick={handleDownloadIcs}
            >
              <span
                className="tf-calmenu-icon"
                aria-hidden="true"
                dangerouslySetInnerHTML={{ __html: icons.download }}
              />
              <span className="tf-calmenu-text">
                <span className="tf-calmenu-title">Apple Calendar &amp; others</span>
                <span className="tf-calmenu-desc">Downloads an .ics file</span>
              </span>
            </button>

            <button
              type="button"
              role="menuitem"
              tabIndex={-1}
              className="tf-calmenu-item"
              data-testid="calendar-opt-copy"
              onClick={() => void handleCopySummary()}
            >
              <span
                className="tf-calmenu-icon"
                aria-hidden="true"
                dangerouslySetInnerHTML={{ __html: icons.copy }}
              />
              <span className="tf-calmenu-text">
                <span className="tf-calmenu-title">Copy as text</span>
                <span className="tf-calmenu-desc">Times for every zone</span>
              </span>
            </button>
          </div>

          <span className="tf-cal-tail" data-testid="add-to-calendar-tail" aria-hidden="true" />
        </>
      ) : null}

      <button
        ref={buttonRef}
        type="button"
        className="tf-cal-btn"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        data-testid="add-to-calendar-btn"
        onClick={() => {
          setInitialFocus('menu');
          setOpen((value) => !value);
        }}
        onKeyDown={handleTriggerKeyDown}
      >
        <span
          className="tf-icon-inline"
          aria-hidden="true"
          dangerouslySetInnerHTML={{ __html: icons.calendar }}
        />
        <span>Add to calendar</span>
      </button>
    </div>
  );
}
