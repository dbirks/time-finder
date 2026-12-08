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

function resolveTheme(theme: ThemeSetting): 'light' | 'dark' {
  if (theme === 'light' || theme === 'dark') return theme;
  if (
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-color-scheme: light)').matches
  ) {
    return 'light';
  }
  return 'dark';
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
  const effectiveTheme = resolveTheme(theme);
  const nextTheme: 'light' | 'dark' = effectiveTheme === 'dark' ? 'light' : 'dark';

  return (
    <header className="tf-header" data-testid="app-header">
      <div className="tf-brand">
        <svg width="38" height="34" viewBox="0 0 44 40" aria-hidden="true" focusable="false">
          <ellipse
            cx="22"
            cy="22"
            rx="20"
            ry="16"
            fill="#2C4A8A"
            stroke="currentColor"
            strokeWidth="2"
          />
          <ellipse cx="16" cy="15" rx="6" ry="3.5" fill="#FFFFFF" opacity="0.85" />
          <circle cx="22" cy="22" r="8" fill="none" stroke="#9CC2FF" strokeWidth="2" />
          <path
            d="M22 22V14M22 22l5 3"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </svg>
        <span>Time Finder</span>
      </div>

      <div className="tf-header-actions">
        <ShareButton url={shareUrl} timePicked={shareTimePicked} onCopied={onShareCopied} />

        <button
          type="button"
          className="tf-icon-btn"
          data-testid="theme-button"
          aria-label={`Switch to ${nextTheme} theme`}
          onClick={() => onChangeTheme(nextTheme)}
        >
          <span
            className="tf-icon-inline"
            aria-hidden="true"
            // Static handoff SVG icon from @time-finder/ui
            dangerouslySetInnerHTML={{
              __html: effectiveTheme === 'dark' ? icons.themeLight : icons.themeDark,
            }}
          />
        </button>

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
