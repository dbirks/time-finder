import { useEffect, useId, useRef } from 'react';
import type { ReactElement } from 'react';

import { iconSvg } from '@time-finder/ui';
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
 * First-visit intro card (ADR-0018 item 7, round 16). Shown once per device
 * until dismissed via "Get started", and reopened from Settings › About.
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
        <span
          className="tf-intro-logo"
          aria-hidden="true"
          // Static handoff SVG icon from @time-finder/ui (round-11 logo wheel).
          dangerouslySetInnerHTML={{ __html: iconSvg('logoWheel', 92) }}
        />
        <h1 id={titleId}>Time Finder</h1>
        <p className="tf-intro-lead">
          A top-down view of the world, coloured like the sky at each place&apos;s time of day, to
          help you find a good time to meet.
        </p>
        <ol className="tf-intro-steps">
          <li>
            <b>Add everyone&apos;s time zones.</b> Tap the map, or use search.
          </li>
          <li>
            <b>Slide the beads</b> to try a time. The night moves across the map.
          </li>
          <li>
            <b>Pick a good time</b> and add it to your calendar.
          </li>
        </ol>
        <p className="tf-intro-fine">
          Nothing you enter leaves your device. Find this again under Settings › About.
        </p>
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
