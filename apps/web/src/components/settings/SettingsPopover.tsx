import { useEffect, useRef } from 'react';

import type { BeadMarks } from '../../store';
import { setMapPole, setMapRimHours, useMapSettings, type MapPole } from '../map/mapSettings';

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
  beadMarks?: BeadMarks | undefined;
  onChangeBeadMarks?: ((marks: BeadMarks) => void) | undefined;
  onAbout?: (() => void) | undefined;
  tzdbVersion: string;
}

const THEME_OPTIONS: readonly { value: ThemeSetting; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

/** ADR-0014: which pole the map is centred on. */
const POLE_OPTIONS: readonly { value: MapPole; label: string }[] = [
  { value: 'north', label: 'North Pole' },
  { value: 'south', label: 'South Pole' },
];

/** ADR-0018 item 9 (round 16): Best/OK marks under the beads. */
const BEAD_MARKS_OPTIONS: readonly { value: BeadMarks; label: string }[] = [
  { value: 'brackets', label: 'Brackets' },
  { value: 'band', label: 'Band' },
  { value: 'dots', label: 'Dots' },
];

export function SettingsPopover({
  open,
  onClose,
  anchorRef,
  theme,
  onChangeTheme,
  night,
  onChangeNight,
  beadMarks = 'brackets',
  onChangeBeadMarks,
  onAbout,
  tzdbVersion,
}: SettingsPopoverProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const { pole, rimHours } = useMapSettings();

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

      {onChangeBeadMarks ? (
        <fieldset className="tf-settings-group">
          <legend className="tf-settings-legend">Best and OK on the beads</legend>
          <div
            className="tf-settings-radios"
            role="radiogroup"
            aria-label="Best and OK on the beads"
          >
            {BEAD_MARKS_OPTIONS.map((opt) => (
              <label key={opt.value} className="tf-settings-radio">
                <input
                  type="radio"
                  name="tf-bead-marks"
                  value={opt.value}
                  checked={beadMarks === opt.value}
                  onChange={() => onChangeBeadMarks(opt.value)}
                />
                <span>{opt.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}

      <fieldset className="tf-settings-group">
        <legend className="tf-settings-legend">Map centre</legend>
        <div className="tf-settings-radios" role="radiogroup" aria-label="Map centre">
          {POLE_OPTIONS.map((opt) => (
            <label key={opt.value} className="tf-settings-radio">
              <input
                type="radio"
                name="tf-map-pole"
                value={opt.value}
                checked={pole === opt.value}
                onChange={() => setMapPole(opt.value)}
              />
              <span>{opt.label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {/* ADR-0020: the round-16 phone screen has no hour labels around the map. */}
      <label className="tf-settings-toggle" data-testid="settings-rim-hours">
        <input
          type="checkbox"
          checked={rimHours}
          onChange={(e) => setMapRimHours(e.target.checked)}
        />
        <span>Hours around the map</span>
      </label>

      {onAbout ? (
        <button
          type="button"
          className="tf-settings-about"
          data-testid="settings-about"
          onClick={() => {
            onClose();
            onAbout();
          }}
        >
          About Time Finder
        </button>
      ) : null}

      <p className="tf-settings-note">
        Slices are nominal hours, not legal time-zone borders. Times use tzdb {tzdbVersion}.
      </p>
    </div>
  );
}
