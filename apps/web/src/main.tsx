import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import '../../../packages/ui/src/tokens.css';
import '../../../packages/ui/src/base.css';
import './styles/shell.css';
import { App } from './App';
import { MapDemo } from './demo/MapDemo';

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Root element #root not found');
}

createRoot(rootEl).render(
  <StrictMode>{location.hash === '#demo-map' ? <MapDemo /> : <App />}</StrictMode>,
);
