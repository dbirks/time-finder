import { useEffect } from 'react';

import { viewIcons } from '../../../packages/ui/src/icons/index';
import { ThemeToggle } from './components/ThemeToggle';
import { VIEW_OPTIONS, ViewSwitcher } from './components/ViewSwitcher';
import { useUiStore } from './store';

const EXAMPLE_TEAMS = [
  'Pacific team · America/Los_Angeles',
  'Eastern team · America/New_York',
  'India team · Asia/Kolkata',
] as const;

export function App() {
  const view = useUiStore((state) => state.view);
  const theme = useUiStore((state) => state.theme);
  const setView = useUiStore((state) => state.setView);
  const setTheme = useUiStore((state) => state.setTheme);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'system') {
      root.removeAttribute('data-theme');
    } else {
      root.setAttribute('data-theme', theme);
    }
  }, [theme]);

  const activeOption = VIEW_OPTIONS.find((item) => item.id === view) ?? VIEW_OPTIONS[0];

  return (
    <div className="tf-shell">
      <header className="tf-header" data-testid="app-header">
        <div className="tf-header-top">
          <div className="tf-brand">
            <span className="tf-brand-mark" aria-hidden="true" />
            <span className="tf-wordmark">Time Finder</span>
          </div>
          <div className="tf-header-switcher-desktop">
            <ViewSwitcher activeView={view} onSelectView={setView} />
          </div>
          <div className="tf-header-actions">
            <ThemeToggle theme={theme} onChangeTheme={setTheme} />
          </div>
        </div>
        <div className="tf-header-switcher-mobile">
          <ViewSwitcher activeView={view} onSelectView={setView} />
        </div>
      </header>

      <main className="tf-main">
        <section
          className="tf-panel tf-teams-panel"
          aria-labelledby="teams-heading"
          data-testid="teams-panel"
        >
          <div className="tf-panel-header">
            <h2 id="teams-heading" className="tf-panel-title">
              Teams
            </h2>
            <span className="tf-badge">{EXAMPLE_TEAMS.length}</span>
          </div>
          <ul className="tf-team-list">
            {EXAMPLE_TEAMS.map((team) => (
              <li key={team} className="tf-team-card">
                <div className="tf-team-card-label">{team}</div>
                <div className="tf-team-card-meta">Schedule placeholder</div>
              </li>
            ))}
          </ul>
        </section>

        <section
          id="viz-panel"
          role="tabpanel"
          aria-labelledby={`view-tab-${view}`}
          className="tf-viz-area"
          data-testid="viz-area"
        >
          <div className="tf-viz-card">
            <div
              className="tf-viz-icon"
              aria-hidden="true"
              // Trusted static SVG icon strings from @time-finder/ui
              dangerouslySetInnerHTML={{ __html: viewIcons[view] }}
            />
            <h1 className="tf-viz-title">{activeOption?.label ?? 'Rings'}</h1>
            <p className="tf-viz-subtitle">Coming soon</p>
          </div>
        </section>

        <section
          className="tf-panel tf-results-panel"
          aria-labelledby="results-heading"
          data-testid="results-panel"
        >
          <div className="tf-panel-header">
            <h2 id="results-heading" className="tf-panel-title">
              Suggested times
            </h2>
          </div>
          <div className="tf-empty-card">
            <p className="tf-empty-title">No search results yet</p>
            <p className="tf-empty-body">
              Meeting window recommendations and per-team impact breakdowns will appear here.
            </p>
          </div>
        </section>
      </main>

      <footer className="tf-footer">
        <p className="tf-footer-text">Time Finder · Apache-2.0 · tzdb pending</p>
      </footer>

      <div className="tf-mobile-bar" role="region" aria-label="Quick controls">
        <span className="tf-mobile-bar-text">Date · Duration</span>
      </div>
    </div>
  );
}
