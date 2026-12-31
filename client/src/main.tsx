import '@fontsource-variable/sofia-sans';
import '@fontsource-variable/sofia-sans-extra-condensed';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { MobileDeckView } from './components/MobileDeckView';
import { OverlayView } from './components/OverlayView';
import { TabHudView } from './components/TabHudView';
import './index.css';

const view = new URLSearchParams(window.location.search).get('view');
if (view === 'overlay' || view === 'tab-hud') {
  document.documentElement.classList.add('prio-overlay-root');
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {view === 'overlay' ? (
      <OverlayView />
    ) : view === 'tab-hud' ? (
      <TabHudView />
    ) : view === 'mobile' ? (
      <MobileDeckView />
    ) : (
      <App />
    )}
  </StrictMode>
);
