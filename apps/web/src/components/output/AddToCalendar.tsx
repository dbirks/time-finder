/**
 * The "Add to calendar" primary button and its menu (final design, ADR-0022
 * item 6; handoff README items 26–30, "Add to calendar" and round-22 item 10).
 *
 * While the menu is open it renders through createPortal onto document.body:
 * a fixed full-screen frost layer (z-index 66, blur + tint, fading in over
 * 0.18 s) and, at the button's exact rect measured when it opens, a fixed copy
 * of the button (z-index 67) with the menu and its arrow above it. Tapping the
 * frost closes the menu and does nothing else; tapping the copy closes it too;
 * Escape closes and returns focus to the real button; a window resize closes.
 *
 * The copy is styled from measurement, not from classes: it lives on body,
 * so the context rules that draw the real button — the phone dock
 * (onescreen.css), the desktop panel (deskpanel.css), the Compare footer
 * (everyone.css) — never reach it. When the menu opens, the component reads
 * the real button's computed style (font-size, gap, padding, border-radius,
 * letter-spacing, line-height, box-shadow) and its icon svg's computed size,
 * and sets them inline on the copy, so the copy matches the real button
 * pixel for pixel at every width and on every page (round 22).
 *
 * The menu is a `role="menu"` panel with five `role="menuitem"` rows (Google,
 * Outlook work/school, Outlook.com, .ics download, Copy as text) and implements
 * the WAI-ARIA Menu Button keyboard pattern (ArrowUp/Down, Home/End, Escape
 * returning focus). While the browser reports itself offline (`useOnline`),
 * the three rows that open a website are aria-disabled, read "Needs to be
 * online" and do not navigate; .ics and Copy keep working (handoff README
 * "Offline", round-22 item 12).
 *
 * Semantics: the real, in-place button carries the accessible semantics
 * (aria-haspopup, aria-expanded, aria-controls) and stays the element Escape
 * returns focus to. The portal copy is a visual duplicate sitting exactly on
 * top of it, so the copy is aria-hidden with tabIndex -1 — exactly one element
 * carries the button's semantics and a screen reader never reads it twice.
 * aria-hidden is not an option on the real button because it can hold focus
 * (Escape, and the trigger's own keyboard pattern); the copy never can.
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
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import { createPortal } from 'react-dom';

import { icons } from '@time-finder/ui';
import { buildCalendarLinks } from '../../model/calendarLinks';
import { useOnline } from './useOnline';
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

/** The button's viewport rect, measured when the menu opens. */
interface ButtonRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * The real button's computed style, measured when the menu opens (round 22).
 * The portal copy sits on document.body, outside every context rule, so each
 * of these is set inline on the copy; the icon svg's size travels as the
 * `--tf-cal-icon-w` / `--tf-cal-icon-h` custom properties (see
 * AddToCalendar.css), because the svg is injected markup.
 */
interface ButtonStyle {
  fontSize: string;
  gap: string;
  padding: string;
  borderRadius: string;
  letterSpacing: string;
  lineHeight: string;
  boxShadow: string;
  iconWidth: string;
  iconHeight: string;
}

/**
 * The inline style that makes the portal copy draw exactly like the real
 * button. An empty measurement is left out rather than written, so the copy
 * falls back to the class rules.
 */
function copyButtonStyle(s: ButtonStyle): CSSProperties {
  const style: Record<string, string> = {};
  if (s.fontSize) style.fontSize = s.fontSize;
  if (s.gap) style.gap = s.gap;
  if (s.padding) style.padding = s.padding;
  if (s.borderRadius) style.borderRadius = s.borderRadius;
  if (s.letterSpacing) style.letterSpacing = s.letterSpacing;
  if (s.lineHeight) style.lineHeight = s.lineHeight;
  if (s.boxShadow) style.boxShadow = s.boxShadow;
  if (s.iconWidth) style['--tf-cal-icon-w'] = s.iconWidth;
  if (s.iconHeight) style['--tf-cal-icon-h'] = s.iconHeight;
  return style as CSSProperties;
}

/** Handoff README "Offline": the web rows read exactly this. */
const OFFLINE_DESC = 'Needs to be online';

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
  /** The real button's rect and computed style, measured when the menu opens. */
  const [rect, setRect] = useState<ButtonRect | null>(null);
  const [buttonStyle, setButtonStyle] = useState<ButtonStyle | null>(null);
  const online = useOnline();
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  /** The portal wrapper: frost sibling, button copy + menu + tail inside. */
  const overlayRef = useRef<HTMLDivElement | null>(null);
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

  // Round 22: the overlay copy sits at the rect measured when the menu opened,
  // so a resize makes it stale — close instead of re-measuring.
  useEffect(() => {
    if (!open) return;
    const handleResize = (): void => close(false);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [open, close]);

  // Item 32 / README "Popovers in general": tapping anywhere outside the open
  // menu closes it and does nothing else. The listener runs on the capture
  // phase, before any element-level handler sees the gesture, and it prevents
  // and stops the event so the control underneath (the date chip, the back
  // chevron, a zone slice) never receives it. The click that follows the
  // pointerdown is eaten the same way — `preventDefault` on pointerdown does not
  // cancel a click — which is why this stays mounted for the whole lifetime of
  // the component rather than only while the menu is open: the click arrives
  // after the state update that unmounts the menu. The portal overlay (button
  // copy, menu, tail) counts as inside; the frost layer does not, so a tap on
  // the frost takes this path and only closes.
  useEffect(() => {
    const inside = (target: EventTarget | null): boolean =>
      target instanceof Node &&
      (rootRef.current?.contains(target) || overlayRef.current?.contains(target) || false);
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

  /** Measure the real button and open the menu over it. */
  const openMenu = (focus: 'menu' | 'first' | 'last'): void => {
    const el = buttonRef.current;
    if (el) {
      const r = el.getBoundingClientRect();
      setRect({ left: r.left, top: r.top, width: r.width, height: r.height });
      // Round 22: measure what the button actually computes to, in whatever
      // context it sits (dock, desktop panel, Compare footer), and hand it to
      // the portal copy inline — the context rules never reach the copy.
      const cs = window.getComputedStyle(el);
      const icon = el.querySelector<SVGElement>('.tf-icon-inline svg');
      const iconCs = icon ? window.getComputedStyle(icon) : null;
      setButtonStyle({
        fontSize: cs.fontSize,
        gap: cs.gap,
        padding: cs.padding,
        borderRadius: cs.borderRadius,
        letterSpacing: cs.letterSpacing,
        lineHeight: cs.lineHeight,
        boxShadow: cs.boxShadow,
        iconWidth: iconCs?.width ?? '',
        iconHeight: iconCs?.height ?? '',
      });
    }
    setInitialFocus(focus);
    setOpen(true);
  };

  const handleTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>): void => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (open) {
        menuItems()[0]?.focus();
      } else {
        openMenu('first');
      }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (open) {
        const items = menuItems();
        items[items.length - 1]?.focus();
      } else {
        openMenu('last');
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

  /** A web row: while offline it swallows the gesture and stays put. */
  const handleWebLinkClick = (event: ReactMouseEvent<HTMLAnchorElement>): void => {
    if (!online) {
      event.preventDefault();
      return;
    }
    close(false);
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

  const webLinks = links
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

  // README "Add to calendar": the menu lines up with the button's right edge
  // when the button is the right-hand half of a row (phone dock), its left edge
  // for a left-hand half, and is centred otherwise — where "otherwise" includes
  // any button at least 60% of the window wide. The arrow always points at the
  // middle of the button, which the wrapper's own centre gives it.
  const side =
    rect && rect.width < window.innerWidth * 0.6
      ? rect.left + rect.width / 2 > window.innerWidth / 2
        ? 'right'
        : 'left'
      : '';

  const menu = (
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
      {webLinks.map((item) => (
        <a
          key={item.id}
          href={item.href}
          target="_blank"
          rel="noopener noreferrer"
          role="menuitem"
          tabIndex={-1}
          aria-disabled={online ? undefined : 'true'}
          className={online ? 'tf-calmenu-item' : 'tf-calmenu-item tf-calmenu-item-disabled'}
          data-testid={item.testId}
          onClick={handleWebLinkClick}
          onKeyDown={handleLinkKeyDown}
        >
          <span
            className="tf-calmenu-icon"
            aria-hidden="true"
            dangerouslySetInnerHTML={{ __html: icons.calendar }}
          />
          <span className="tf-calmenu-text">
            <span className="tf-calmenu-title">{item.title}</span>
            <span className="tf-calmenu-desc">{online ? item.desc : OFFLINE_DESC}</span>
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
  );

  return (
    <div
      ref={rootRef}
      className="tf-cal"
      data-testid="add-to-calendar"
      data-open={open ? 'true' : 'false'}
    >
      <button
        ref={buttonRef}
        type="button"
        className="tf-cal-btn"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        data-testid="add-to-calendar-btn"
        onClick={() => {
          if (open) {
            close(false);
          } else {
            openMenu('menu');
          }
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

      {open && rect
        ? createPortal(
            <>
              <div className="tf-cal-frost" data-testid="calendar-frost" />
              <div
                ref={overlayRef}
                className={side ? `tf-cal-fixed ${side}` : 'tf-cal-fixed'}
                style={{
                  left: `${rect.left}px`,
                  top: `${rect.top}px`,
                  width: `${rect.width}px`,
                  height: `${rect.height}px`,
                }}
                data-testid="add-to-calendar-overlay"
              >
                {menu}
                <span
                  className="tf-cal-tail"
                  data-testid="add-to-calendar-tail"
                  aria-hidden="true"
                />
                {/* The sharp visual copy of the button, at the button's exact
                    spot. It carries no semantics (the real button above does):
                    aria-hidden + tabIndex -1 keep it out of the accessibility
                    tree and out of the tab order, so the button is read and
                    reached exactly once, while a tap on it still closes. */}
                <button
                  type="button"
                  className="tf-cal-btn tf-cal-btn-copy"
                  tabIndex={-1}
                  aria-hidden="true"
                  data-testid="add-to-calendar-btn-copy"
                  style={buttonStyle ? copyButtonStyle(buttonStyle) : undefined}
                  onClick={() => close(false)}
                >
                  <span
                    className="tf-icon-inline"
                    aria-hidden="true"
                    dangerouslySetInnerHTML={{ __html: icons.calendar }}
                  />
                  <span>Add to calendar</span>
                </button>
              </div>
            </>,
            document.body,
          )
        : null}
    </div>
  );
}
