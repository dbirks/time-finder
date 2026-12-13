/**
 * Header Share button + popover (ADR-0011; design/handoff/README.md "Share").
 *
 * The button is **icon only** (24 px link icon inside the header's 44 px square,
 * same chrome as the Settings button) and is rendered from the first zone on,
 * whether or not a time is picked. Tapping it copies the link at once and toasts
 * "Link copied"; when the clipboard is blocked the popover opens instead, with
 * the address in a monospace selectable box and a Copy link button. Escape and
 * outside clicks close it and return focus to the button.
 */

import { Fragment, useEffect, useRef, useState } from 'react';

import { icons } from '@time-finder/ui';
import { shareExplanation, splitAddress } from './share';
import './share.css';

export interface ShareButtonProps {
  /** The full link; an empty string hides the button (no zones yet). */
  url: string;
  /** True when a meeting start has been picked, so the link carries `at`. */
  timePicked: boolean;
  /** Round 16 (phone): tap copies at once and opens the fallback panel only if clipboard throws. */
  copyOnTap?: boolean | undefined;
  /** Announced toast for the copy result (`| undefined` keeps the prop
   *  optional under exactOptionalPropertyTypes). */
  onCopied?: ((ok: boolean) => void) | undefined;
}

type CopyState = 'idle' | 'copied' | 'blocked';

export function ShareButton({ url, timePicked, copyOnTap = false, onCopied }: ShareButtonProps) {
  const [open, setOpen] = useState(false);
  const [copyState, setCopyState] = useState<CopyState>('idle');
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const addressRef = useRef<HTMLElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const close = (focusButton: boolean): void => {
    setOpen(false);
    if (focusButton) buttonRef.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent): void => {
      const target = event.target as Node | null;
      if (!target) return;
      if (panelRef.current?.contains(target)) return;
      if (buttonRef.current?.contains(target)) return;
      close(false);
    };
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') close(true);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  // Focus the address on open so keyboard and screen-reader users land on the
  // thing they can select or copy.
  useEffect(() => {
    if (!open) return;
    addressRef.current?.focus();
    return () => {
      setCopyState('idle');
    };
  }, [open]);

  useEffect(
    () => () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current);
    },
    [],
  );

  const copy = async (fromPanel = true): Promise<void> => {
    try {
      await navigator.clipboard.writeText(url);
      setCopyState('copied');
      onCopied?.(true);
      if (copyOnTap) setOpen(false);
    } catch {
      setCopyState('blocked');
      if (copyOnTap && !fromPanel) {
        setOpen(true);
      } else {
        onCopied?.(false);
      }
    }
    if (timerRef.current !== null) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setCopyState('idle'), 2500);
  };

  const handleButtonClick = (): void => {
    if (copyOnTap) {
      if (open) {
        close(false);
      } else {
        void copy(false);
      }
      return;
    }
    setOpen((value) => !value);
  };

  if (url === '') return null;

  const chunks = splitAddress(url);
  const copyLabel =
    copyState === 'copied' ? 'Copied' : copyState === 'blocked' ? 'Copy blocked' : 'Copy link';

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="tf-icon-btn tf-share-btn"
        aria-label="Share link"
        title="Share link"
        aria-expanded={open}
        aria-haspopup="dialog"
        data-testid="share-button"
        onClick={handleButtonClick}
      >
        <span
          className="tf-icon-inline"
          aria-hidden="true"
          // Static handoff SVG icon from @time-finder/ui
          dangerouslySetInnerHTML={{ __html: icons.shareLink }}
        />
      </button>

      {open ? (
        <div
          ref={panelRef}
          className="tf-panel tf-share-panel"
          role="dialog"
          aria-label="Share link"
          data-testid="share-popover"
        >
          <strong className="tf-share-title">
            {copyOnTap ? 'Copy this link' : 'Share these zones'}
          </strong>
          <code
            ref={addressRef}
            className="tf-share-url"
            tabIndex={-1}
            data-testid="share-url"
            aria-label="Share address"
          >
            {chunks.map((chunk, index) => (
              <Fragment key={index}>
                {chunk}
                {index < chunks.length - 1 ? <wbr /> : null}
              </Fragment>
            ))}
          </code>
          {copyOnTap ? null : <p className="tf-share-note">{shareExplanation(timePicked)}</p>}
          <button
            type="button"
            className="tf-pill-btn tf-primary"
            data-testid="share-copy"
            data-copy-state={copyState}
            onClick={() => void copy(true)}
          >
            {copyLabel}
          </button>
        </div>
      ) : null}
    </>
  );
}
