import '@fontsource-variable/sofia-sans';
import '@fontsource-variable/sofia-sans-extra-condensed';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { OverlayView } from './components/OverlayView';
import './index.css';

const isOverlay = new URLSearchParams(window.location.search).get('view') === 'overlay';
if (isOverlay) {
  document.documentElement.classList.add('prio-overlay-root');
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isOverlay ? <OverlayView /> : <App />}
  </StrictMode>
);
