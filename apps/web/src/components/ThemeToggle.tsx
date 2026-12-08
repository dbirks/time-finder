import type { ThemeMode } from '../store';

const THEME_CYCLE: readonly ThemeMode[] = ['system', 'light', 'dark'];

const THEME_LABELS: Record<ThemeMode, string> = {
  system: 'System',
  light: 'Light',
  dark: 'Dark',
};

export interface ThemeToggleProps {
  theme: ThemeMode;
  onChangeTheme: (theme: ThemeMode) => void;
}

function ThemeIcon({ theme }: { theme: ThemeMode }) {
  if (theme === 'light') {
    return (
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
      </svg>
    );
  }
  if (theme === 'dark') {
    return (
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
      </svg>
    );
  }
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M8 20h8M12 16v4" />
    </svg>
  );
}

export function ThemeToggle({ theme, onChangeTheme }: ThemeToggleProps) {
  const label = THEME_LABELS[theme];
  const nextIndex = (THEME_CYCLE.indexOf(theme) + 1) % THEME_CYCLE.length;
  const nextTheme = THEME_CYCLE[nextIndex] ?? 'system';

  return (
    <button
      type="button"
      className="tf-theme-toggle"
      data-testid="theme-toggle"
      aria-label={`Theme: ${label}`}
      title={`Theme: ${label} (click to switch)`}
      onClick={() => onChangeTheme(nextTheme)}
    >
      <ThemeIcon theme={theme} />
      <span className="tf-theme-toggle-text">{label}</span>
    </button>
  );
}
