/**
 * iPhone "Add to Home Screen" sheet (handoff README "Installing (Settings)";
 * the prototype's `iosSheet()`, src.html lines 1141–1150, CSS lines
 * 262–272). Rendered from SettingsPopover when the install row is tapped on
 * iPhone/iPad: a portal over frosted glass, `role="dialog"` + `aria-modal`,
 * labelled by its h2. Focus goes to "Got it" on open; Escape, a tap on the
 * frost or "Got it" close it and return focus to the Settings button
 * (`anchorRef`). The card rises 40 px and fades in over 0.28 s; reduced
 * motion turns the animation off.
 */

import { useEffect, useId, useRef } from 'react';
import type { ReactElement } from 'react';
import { createPortal } from 'react-dom';

import { icons, iconSvg } from '@time-finder/ui';

import './ios-install.css';

export interface IosInstallSheetProps {
  /** The Settings button: focus returns to it whenever the sheet closes. */
  anchorRef: React.RefObject<HTMLButtonElement | null>;
  onClose: () => void;
}

/** Key icon inline in a step (prototype `.key`: 28 px square, chip). */
function Key({ svg }: { svg: string }): ReactElement {
  return (
    <span
      className="tf-ios-key"
      aria-hidden="true"
      // Static handoff SVG icon from @time-finder/ui.
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

export function IosInstallSheet({ anchorRef, onClose }: IosInstallSheetProps): ReactElement {
  const titleId = useId();
  const gotItRef = useRef<HTMLButtonElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const close = (): void => {
    onCloseRef.current();
    anchorRef.current?.focus();
  };

  useEffect(() => {
    gotItRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      onCloseRef.current();
      anchorRef.current?.focus();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [anchorRef]);

  return createPortal(
    <div
      className="tf-ios-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      data-testid="ios-install-overlay"
      onClick={(event) => {
        // A tap on the frost closes; taps on the card are let through.
        if (event.target === event.currentTarget) close();
      }}
    >
      <div className="tf-ios-card">
        <div className="tf-ios-hd">
          <span
            className="tf-ios-logo"
            aria-hidden="true"
            // Static handoff SVG icon from @time-finder/ui (round-22 pie logo, 44 px).
            dangerouslySetInnerHTML={{ __html: iconSvg('logoPie', 44) }}
          />
          <h2 id={titleId}>Add timezone pie to your Home Screen</h2>
        </div>
        <ol className="tf-ios-steps">
          <li>
            <span>
              Tap <Key svg={icons.dots} /> next to the address bar, then <b>Share</b>{' '}
              <Key svg={icons.iosShare} />
            </span>
          </li>
          <li>
            <span>
              Scroll down and tap <b>Add to Home Screen</b> <Key svg={icons.plusSquare} />
            </span>
          </li>
          <li>
            <span>
              Leave <b>Open as Web App</b> on <Key svg={icons.toggle} /> and tap <b>Add</b>
            </span>
          </li>
        </ol>
        <button
          ref={gotItRef}
          type="button"
          className="tf-ios-go"
          data-testid="ios-install-got-it"
          onClick={close}
        >
          Got it
        </button>
      </div>
    </div>,
    document.body,
  );
}
