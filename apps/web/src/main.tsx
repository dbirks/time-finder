import { StrictMode, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';

import '@time-finder/ui/fonts.css';
import '@time-finder/ui/tokens.css';
import '@time-finder/ui/base.css';
import './styles/app.css';
import { App } from './App';
import { syncClock } from './clock';
import { ErrorBoundary } from './ErrorBoundary';
import { applyShareLinkFromLocation } from './store';
import { startPwa } from './pwa/pwaStore';

// Demo pages are only reachable through their own #demo-* hash, so their modules
// (and whatever only they pull in) load as separate chunks instead of riding
// along with the app. (`#demo-bars` went with the round-11 day bars, ADR-0019.)
const MapDemo = lazy(() => import('./demo/MapDemo').then((m) => ({ default: m.MapDemo })));
const SearchDemo = lazy(() => import('./demo/SearchDemo').then((m) => ({ default: m.SearchDemo })));

const Demo =
  location.hash === '#demo-map' ? MapDemo : location.hash === '#demo-search' ? SearchDemo : null;

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Root element #root not found');
}

// Share links (ADR-0011) hydrate the store before the first render: zones, date,
// length and time come from the URL, the one screen opens at that start, and the
// URL itself is left exactly as opened. Demo pages keep their own hash-driven state.
if (Demo === null) {
  applyShareLinkFromLocation(window.location.href);
}

// ADR-0013 item 2: read our own clock once, so the landing map is right even
// when the device clock is wrong. Failures are silent (device clock stays).
void syncClock();

createRoot(rootEl).render(
  <StrictMode>
    <ErrorBoundary>
      {Demo ? (
        <Suspense fallback={null}>
          <Demo />
        </Suspense>
      ) : (
        <App />
      )}
    </ErrorBoundary>
  </StrictMode>,
);

// PWA wiring (ADR-0023): listeners + service-worker registration after the
// first render — for the app only, never for the #demo-* pages.
if (Demo === null) {
  startPwa();
}
