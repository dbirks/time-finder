import { useEffect, useRef } from 'react';

export type ThemeSetting = 'system' | 'light' | 'dark';
export type NightSetting = 'faint' | 'off';

export interface SettingsPopoverProps {
  open: boolean;
  onClose: () => void;
  anchorRef: React.RefObject<HTMLButtonElement | null>;
  theme: ThemeSetting;
  onChangeTheme: (theme: ThemeSetting) => void;
  night: NightSetting;
  onChangeNight: (night: NightSetting) => void;
  tzdbVersion: string;
}

const THEME_OPTIONS: readonly { value: ThemeSetting; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

export function SettingsPopover({
  open,
  onClose,
  anchorRef,
  theme,
  onChangeTheme,
  night,
  onChangeNight,
  tzdbVersion,
}: SettingsPopoverProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (panelRef.current?.contains(target)) return;
      if (anchorRef.current?.contains(target)) return;
      onClose();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
        anchorRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose, anchorRef]);

  if (!open) return null;

  return (
    <div
      ref={panelRef}
      className="tf-panel"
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

      <label className="tf-settings-toggle">
        <input
          type="checkbox"
          checked={night === 'faint'}
          onChange={(e) => onChangeNight(e.target.checked ? 'faint' : 'off')}
        />
        <span>Night shading on map</span>
      </label>

      <p className="tf-settings-note">
        Slices are nominal hours, not legal time-zone borders. Times use tzdb {tzdbVersion}.
      </p>
    </div>
  );
}
