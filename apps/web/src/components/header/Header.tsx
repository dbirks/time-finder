import { useRef, useState } from 'react';

import { icons } from '@time-finder/ui';
import type { BeadMarks } from '../../store';
import { SettingsPopover, type NightSetting, type ThemeSetting } from '../settings/SettingsPopover';
import { ShareButton } from '../share/ShareButton';

export interface HeaderProps {
  theme: ThemeSetting;
  onChangeTheme: (theme: ThemeSetting) => void;
  night: NightSetting;
  onChangeNight: (night: NightSetting) => void;
  beadMarks?: BeadMarks | undefined;
  onChangeBeadMarks?: ((marks: BeadMarks) => void) | undefined;
  onAbout?: (() => void) | undefined;
  tzdbVersion: string;
  /** Share link for the current state (ADR-0011); empty string hides Share. */
  shareUrl: string;
  /** True when a meeting start is picked, so the link carries `at`. */
  shareTimePicked: boolean;
  /** Round 16 (phone): tap copies at once and only opens popover if clipboard fails. */
  shareCopyOnTap?: boolean | undefined;
  onShareCopied?: (ok: boolean) => void;
}

export function Header({
  theme,
  onChangeTheme,
  night,
  onChangeNight,
  beadMarks,
  onChangeBeadMarks,
  onAbout,
  tzdbVersion,
  shareUrl,
  shareTimePicked,
  shareCopyOnTap,
  onShareCopied,
}: HeaderProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsBtnRef = useRef<HTMLButtonElement | null>(null);

  // Round 11 (ADR-0016 item 1): the logo is the wheel of the day's sky
  // colours. It ships from @time-finder/ui as `logoWheel`; fall back to the
  // round-10 mark A while that icon is not in the package yet.
  const wheel: string | undefined = (icons as { logoWheel?: string }).logoWheel;
  const logo = wheel ?? icons.logoA;

  return (
    <header className="tf-header" data-testid="app-header">
      <div className="tf-brand">
        <span
          className="tf-icon-inline"
          aria-hidden="true"
          // Static handoff SVG icon from @time-finder/ui (round-11 logo wheel).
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
          night={night}
          onChangeNight={onChangeNight}
          beadMarks={beadMarks}
          onChangeBeadMarks={onChangeBeadMarks}
          onAbout={onAbout}
          tzdbVersion={tzdbVersion}
        />
      </div>
    </header>
  );
}
