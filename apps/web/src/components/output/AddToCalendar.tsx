/**
 * Single 56 px primary "Add to calendar" menu button (handoff round 10,
 * ADR-0015, screenshots 06 and 13).
 *
 * Opens a menu above the button (sheet-styled on phone) with plain compose
 * links for Google Calendar, Outlook (work or school) and Outlook.com, a local
 * .ics download, and "Copy as text". Implements the WAI-ARIA Menu Button
 * keyboard pattern (ArrowUp/Down, Home/End, Escape returning focus).
 */

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';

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
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const links = useMemo(() => {
    try {
      return buildCalendarLinks({ title, startMs, endMs, details: summaryText });
    } catch {
      return null;
    }
  }, [title, startMs, endMs, summaryText]);

  const close = (returnFocus: boolean): void => {
    setOpen(false);
    if (returnFocus) {
      buttonRef.current?.focus();
    }
  };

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

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent): void => {
      const target = event.target as Node | null;
      if (!target) return;
      if (menuRef.current?.contains(target)) return;
      if (buttonRef.current?.contains(target)) return;
      close(false);
    };
    const handleKeyDown = (event: globalThis.KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close(true);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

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
    <div className="tf-cal" data-testid="add-to-calendar">
      {open ? (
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
