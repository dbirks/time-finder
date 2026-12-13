import { useRef, useState } from 'react';

import { icons } from '@time-finder/ui';
import type { BeadMarks } from '../../store';
import { SettingsPopover, type NightSetting, type ThemeSetting } from '../settings/SettingsPopover';
import { ShareButton } from '../share/ShareButton';
import './header.css';

export interface HeaderProps {
  theme: ThemeSetting;
  onChangeTheme: (theme: ThemeSetting) => void;
  /** @deprecated ADR-0022 item 31: Settings keeps only Theme and About.
   *  Kept so existing call sites compile; the header ignores these four. */
  night?: NightSetting | undefined;
  /** @deprecated ADR-0022 item 31: ignored. */
  onChangeNight?: ((night: NightSetting) => void) | undefined;
  /** @deprecated ADR-0022 item 31: ignored. */
  beadMarks?: BeadMarks | undefined;
  /** @deprecated ADR-0022 item 31: ignored. */
  onChangeBeadMarks?: ((marks: BeadMarks) => void) | undefined;
  onAbout?: (() => void) | undefined;
  /** @deprecated ADR-0022 item 31: the panel no longer shows the tzdb note. */
  tzdbVersion?: string | undefined;
  /** Share link for the current state (ADR-0011). Empty string hides Share —
   *  handoff README "Header": the Share button shows only once at least one
   *  zone exists. */
  shareUrl: string;
  /** True when a meeting start is picked, so the link carries `at`. */
  shareTimePicked: boolean;
  /** Phone: tap copies at once and only opens popover if clipboard fails. */
  shareCopyOnTap?: boolean | undefined;
  onShareCopied?: ((ok: boolean) => void) | undefined;
}

/**
 * App header (handoff README "Phone layout › Header" / "Desktop layout ›
 * Header"): 56 px on phone, 64 px on desktop; brand left; Share (only with at
 * least one zone) and the 44 × 44 px, 14 px-radius Settings button right.
 */
export function Header(props: HeaderProps) {
  const {
    theme,
    onChangeTheme,
    onAbout,
    shareUrl,
    shareTimePicked,
    shareCopyOnTap,
    onShareCopied,
  } = props;
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsBtnRef = useRef<HTMLButtonElement | null>(null);

  // The logo is the wheel of the day's sky colours (`logoWheel`), with the
  // round-10 mark A as a fallback.
  const wheel: string | undefined = (icons as { logoWheel?: string }).logoWheel;
  const logo = wheel ?? icons.logoA;

  return (
    <header className="tf-header" data-testid="app-header">
      <div className="tf-brand">
        <span
          className="tf-icon-inline"
          aria-hidden="true"
          // Static handoff SVG icon from @time-finder/ui (logo wheel, 30 px).
          dangerouslySetInnerHTML={{ __html: logo }}
        />
        <span>Time Finder</span>
      </div>

      <div className="tf-header-actions">
        <ShareButton
          url={shareUrl}
          timePicked={shareTimePicked}
          copyOnTap={shareCopyOnTap}
          onCopied={onShareCopied}
        />

        <button
          ref={settingsBtnRef}
          type="button"
          className="tf-icon-btn"
          data-testid="settings-button"
          aria-label="Settings"
          aria-expanded={settingsOpen}
          aria-haspopup="dialog"
          onClick={() => setSettingsOpen((open) => !open)}
        >
          <span
            className="tf-icon-inline"
            aria-hidden="true"
            // Static handoff SVG icon from @time-finder/ui
            dangerouslySetInnerHTML={{ __html: icons.settings }}
          />
        </button>

        <SettingsPopover
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          anchorRef={settingsBtnRef}
          theme={theme}
          onChangeTheme={onChangeTheme}
          onAbout={onAbout}
        />
      </div>
    </header>
  );
}
