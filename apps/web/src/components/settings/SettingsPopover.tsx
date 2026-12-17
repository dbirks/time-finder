import { useEffect, useRef, useState } from 'react';

import { icons } from '@time-finder/ui';
import { promptInstall } from '../../pwa/pwaStore';
import { usePwa } from '../../pwa/usePwa';
import { IosInstallSheet } from './IosInstallSheet';
import './settings.css';

export type ThemeSetting = 'system' | 'light' | 'dark';
/** @deprecated Night shading left the UI with ADR-0022; the type stays so
 *  existing call sites keep compiling until they are cleaned up. */
export type NightSetting = 'faint' | 'off';
/** @deprecated Kept only so App.tsx props compile; the popover ignores both. */
type DeprecatedBeadMarks = 'brackets' | 'band' | 'dots';

export interface SettingsPopoverProps {
  open: boolean;
  onClose: () => void;
  anchorRef: React.RefObject<HTMLButtonElement | null>;
  theme: ThemeSetting;
  onChangeTheme: (theme: ThemeSetting) => void;
  onAbout?: (() => void) | undefined;
  /** @deprecated ADR-0022 item 31: Settings shows Theme and About only. */
  night?: NightSetting | undefined;
  /** @deprecated ADR-0022 item 31: ignored. */
  onChangeNight?: ((night: NightSetting) => void) | undefined;
  /** @deprecated ADR-0022 item 31: ignored. */
  beadMarks?: DeprecatedBeadMarks | undefined;
  /** @deprecated ADR-0022 item 31: ignored. */
  onChangeBeadMarks?: ((marks: DeprecatedBeadMarks) => void) | undefined;
  /** @deprecated ADR-0022 item 31: the tzdb note is not part of the panel. */
  tzdbVersion?: string | undefined;
}

const THEME_OPTIONS: readonly { value: ThemeSetting; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

/** Handoff README "Popovers in general": after an outside tap closes a
 *  popover, the click that follows the same pointer gesture is swallowed. */
const SWALLOW_CLICK_MS = 400;

/**
 * Settings popover (ADR-0022 item 31, round 22 "Settings"): Theme
 * (System · Light · Dark), the Install app row when the app can be installed
 * (README "Installing (Settings)"), and "About timezone pie". The iOS steps
 * sheet renders from here too, so it stays reachable after the tap closes
 * the popover. Dark is not the default; System follows `prefers-color-scheme`.
 */
export function SettingsPopover({
  open,
  onClose,
  anchorRef,
  theme,
  onChangeTheme,
  onAbout,
}: SettingsPopoverProps) {
  const pwa = usePwa();
  const [iosSheetOpen, setIosSheetOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const swallowClickRef = useRef(false);
  const swallowTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  /**
   * The click-swallow listener lives for the component's whole life, NOT just
   * while the popover is open: an outside tap closes the popover, React tears
   * the open-effect down in the same tick, and the click the released pointer
   * produces would then reach the button underneath (README "Popovers in
   * general": that tap must not also press a button).
   */
  useEffect(() => {
    const clearTimer = (): void => {
      if (swallowTimerRef.current !== null) {
        clearTimeout(swallowTimerRef.current);
        swallowTimerRef.current = null;
      }
    };
    const handleClick = (event: MouseEvent) => {
      if (!swallowClickRef.current) return;
      swallowClickRef.current = false;
      clearTimer();
      event.preventDefault();
      event.stopPropagation();
    };
    document.addEventListener('click', handleClick, true);
    return () => {
      document.removeEventListener('click', handleClick, true);
      clearTimer();
      swallowClickRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!open) return undefined;

    // Capture phase on document, so an outside tap is intercepted before it
    // can reach the map or any button underneath (README "Popovers in
    // general"): it closes the popover and does nothing else.
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (panelRef.current?.contains(target)) return;
      if (anchorRef.current?.contains(target)) return;
      onCloseRef.current();
      event.preventDefault();
      event.stopPropagation();
      // Armed here; the mounted click listener above spends it, whenever the
      // click arrives (before or after this popover has unmounted its panel).
      swallowClickRef.current = true;
      if (swallowTimerRef.current !== null) clearTimeout(swallowTimerRef.current);
      swallowTimerRef.current = setTimeout(() => {
        swallowClickRef.current = false;
        swallowTimerRef.current = null;
      }, SWALLOW_CLICK_MS);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseRef.current();
        anchorRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, anchorRef]);

  // README "Installing (Settings)": not iOS → close Settings and run the
  // browser's install prompt; iOS → close Settings and open the steps sheet.
  const handleInstall = (): void => {
    onClose();
    if (pwa.ios) {
      setIosSheetOpen(true);
    } else {
      void promptInstall();
    }
  };

  return (
    <>
      {open && (
        <div
          ref={panelRef}
          className="tf-panel tf-settings"
          role="dialog"
          aria-label="Settings"
          data-testid="settings-popover"
        >
          <fieldset className="tf-settings-group">
            <legend className="tf-settings-legend">Theme</legend>
            <div className="tf-settings-radios" role="radiogroup" aria-label="Theme">
              {THEME_OPTIONS.map((opt) => (
                <label key={opt.value} className="tf-settings-radio">
                  <input
                    type="radio"
                    name="tf-theme"
                    value={opt.value}
                    checked={theme === opt.value}
                    onChange={() => onChangeTheme(opt.value)}
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {pwa.canInstall && (
            <>
              <hr className="tf-settings-rule" />
              <button
                type="button"
                className="tf-settings-install"
                data-testid="settings-install"
                onClick={handleInstall}
              >
                <span
                  className="tf-settings-install-icon"
                  aria-hidden="true"
                  // Static handoff SVG icon from @time-finder/ui.
                  dangerouslySetInnerHTML={{ __html: icons.phoneInstall }}
                />
                <span>
                  <span className="tf-settings-install-title" data-testid="settings-install-title">
                    Install app
                  </span>
                  <span className="tf-settings-install-sub" data-testid="settings-install-sub">
                    {pwa.ios
                      ? 'Add it to your Home Screen'
                      : 'Opens in its own window, works offline'}
                  </span>
                </span>
              </button>
            </>
          )}

          <button
            type="button"
            className="tf-settings-about"
            data-testid="settings-about"
            onClick={() => {
              onClose();
              onAbout?.();
            }}
          >
            About timezone pie
          </button>
        </div>
      )}
      {iosSheetOpen && (
        <IosInstallSheet
          anchorRef={anchorRef}
          onClose={() => {
            setIosSheetOpen(false);
          }}
        />
      )}
    </>
  );
}
