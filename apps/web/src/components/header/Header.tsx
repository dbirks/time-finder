import { useRef, useState } from 'react';

import { icons } from '@time-finder/ui';
import { SettingsPopover, type NightSetting, type ThemeSetting } from '../settings/SettingsPopover';
import { ShareButton } from '../share/ShareButton';

export interface HeaderProps {
  theme: ThemeSetting;
  onChangeTheme: (theme: ThemeSetting) => void;
  night: NightSetting;
  onChangeNight: (night: NightSetting) => void;
  tzdbVersion: string;
  /** Share link for the current state (ADR-0011); empty string hides Share. */
  shareUrl: string;
  /** True when a meeting start is picked, so the link carries `at`. */
  shareTimePicked: boolean;
  onShareCopied?: (ok: boolean) => void;
}

export function Header({
  theme,
  onChangeTheme,
  night,
  onChangeNight,
  tzdbVersion,
  shareUrl,
  shareTimePicked,
  onShareCopied,
}: HeaderProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsBtnRef = useRef<HTMLButtonElement | null>(null);

  return (
    <header className="tf-header" data-testid="app-header">
      <div className="tf-brand">
        <span
          className="tf-icon-inline"
          aria-hidden="true"
          // Static handoff SVG icon from @time-finder/ui (round-10 logo A).
          dangerouslySetInnerHTML={{ __html: icons.logoA }}
        />
        <span>Time Finder</span>
      </div>

      <div className="tf-header-actions">
        <ShareButton url={shareUrl} timePicked={shareTimePicked} onCopied={onShareCopied} />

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
          tzdbVersion={tzdbVersion}
        />
      </div>
    </header>
  );
}
