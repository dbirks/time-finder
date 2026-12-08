import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import '../../../packages/ui/src/fonts.css';
import '../../../packages/ui/src/tokens.css';
import '../../../packages/ui/src/base.css';
import './styles/app.css';
import { App } from './App';
import { BarsDemo } from './demo/BarsDemo';
import { MapDemo } from './demo/MapDemo';
import { SearchDemo } from './demo/SearchDemo';

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Root element #root not found');
}

createRoot(rootEl).render(
  <StrictMode>
    {location.hash === '#demo-map' ? (
      <MapDemo />
    ) : location.hash === '#demo-bars' ? (
      <BarsDemo />
    ) : location.hash === '#demo-search' ? (
      <SearchDemo />
    ) : (
      <App />
    )}
  </StrictMode>,
);
