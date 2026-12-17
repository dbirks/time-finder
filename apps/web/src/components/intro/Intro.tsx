import { useEffect, useId, useRef } from 'react';
import type { ReactElement } from 'react';

import { iconSvg } from '@time-finder/ui';
import { Wordmark } from '../header/Wordmark';
import './intro.css';

export const INTRO_SEEN_KEY = 'tf-intro-seen';

export type IntroStorage = Pick<Storage, 'getItem' | 'setItem'>;

function defaultStorage(): IntroStorage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

/** True when `tf-intro-seen` is already stored (safe when storage is blocked). */
export function hasSeenIntro(storage: IntroStorage | null = defaultStorage()): boolean {
  if (!storage) return false;
  try {
    return Boolean(storage.getItem(INTRO_SEEN_KEY));
  } catch {
    return false;
  }
}

/** Remember that the visitor has seen the intro card. */
export function markIntroSeen(storage: IntroStorage | null = defaultStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(INTRO_SEEN_KEY, '1');
  } catch {
    // Ignore storage errors (private browsing / full quota).
  }
}

export interface IntroProps {
  open: boolean;
  onClose: () => void;
  storage?: IntroStorage | null | undefined;
}

/**
 * First-visit intro card (ADR-0025, handoff README "First-visit intro"):
 * promise headline, logo, wordmark, sub line, four steps and Get started,
 * top to bottom. Shown once per device until dismissed via "Get started"
 * (sets `tf-intro-seen`), and reopened from Settings › About. The dialog's
 * accessible name stays "timezone pie" via the wordmark element; the h1 is
 * the headline.
 */
export function Intro({ open, onClose, storage }: IntroProps): ReactElement | null {
  const titleId = useId();
  const startBtnRef = useRef<HTMLButtonElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
    startBtnRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        event.preventDefault();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  if (!open) return null;

  const handleGetStarted = (): void => {
    markIntroSeen(storage === undefined ? defaultStorage() : storage);
    onClose();
  };

  return (
    <div
      className="tf-intro"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      data-testid="intro-dialog"
    >
      <div className="tf-intro-card">
        {/* ADR-0025 order: the promise first, then the logo, the name, the
            sub line, the steps and Get started. */}
        <h1 className="tf-intro-lead">Find a good time to meet with your team.</h1>
        <span
          className="tf-intro-logo"
          aria-hidden="true"
          // Static handoff SVG icon from @time-finder/ui (round-22 served-slice
          // logo, 92 px, pie circle centred; gutters take --tf-bg).
          dangerouslySetInnerHTML={{ __html: iconSvg('logoPie', 92) }}
        />
        <p id={titleId} className="tf-intro-name">
          <Wordmark />
        </p>
        <p className="tf-intro-sub">
          A top-down view of the world, with the time zones spread out like slices of a pie.
        </p>
        <ol className="tf-intro-steps">
          <li>
            <b>Add everyone&apos;s time zones.</b> Tap the map, or use search.
          </li>
          <li>
            <b>Slide the time bar</b> at the bottom to try different times.
          </li>
          <li>
            <b>Compare time zones</b> for a closer look.
          </li>
          <li>
            <b>Pick a time</b> and add it to your calendar.
          </li>
        </ol>
        <button
          ref={startBtnRef}
          type="button"
          className="tf-intro-go"
          data-testid="intro-get-started"
          onClick={handleGetStarted}
        >
          Get started
        </button>
      </div>
    </div>
  );
}
