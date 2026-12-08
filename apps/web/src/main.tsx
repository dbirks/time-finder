import { StrictMode, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';

import '@time-finder/ui/fonts.css';
import '@time-finder/ui/tokens.css';
import '@time-finder/ui/base.css';
import './styles/app.css';
import { App } from './App';

// Demo pages are only reachable through their own #demo-* hash, so their modules
// (and whatever only they pull in) load as separate chunks instead of riding
// along with the landing.
const MapDemo = lazy(() => import('./demo/MapDemo').then((m) => ({ default: m.MapDemo })));
const BarsDemo = lazy(() => import('./demo/BarsDemo').then((m) => ({ default: m.BarsDemo })));
const SearchDemo = lazy(() => import('./demo/SearchDemo').then((m) => ({ default: m.SearchDemo })));

const Demo =
  location.hash === '#demo-map'
    ? MapDemo
    : location.hash === '#demo-bars'
      ? BarsDemo
      : location.hash === '#demo-search'
        ? SearchDemo
        : null;

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Root element #root not found');
}

createRoot(rootEl).render(
  <StrictMode>
    {Demo ? (
      <Suspense fallback={null}>
        <Demo />
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
);
