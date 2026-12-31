import '@fontsource-variable/sofia-sans';
import '@fontsource-variable/sofia-sans-extra-condensed';
import { Component, StrictMode, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { MobileDeckView } from './components/MobileDeckView';
import { OverlayView } from './components/OverlayView';
import { TabHudView } from './components/TabHudView';
import './index.css';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error?.message || 'Error inesperado de renderizado.' };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[Prio ErrorBoundary]', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: '100vh',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '14px',
            padding: '24px',
            backgroundColor: '#04070e',
            color: '#f0f6fc',
            textAlign: 'center',
            fontFamily: 'system-ui, sans-serif',
          }}
        >
          <h1 style={{ fontSize: '26px', fontWeight: 700, color: '#22d3ee', margin: 0 }}>
            Prio encontró un problema visual
          </h1>
          <p style={{ maxWidth: '460px', fontSize: '14px', color: '#94adc7', margin: 0 }}>
            {this.state.message}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{
              padding: '10px 22px',
              borderRadius: '4px',
              border: 'none',
              background: 'linear-gradient(135deg, #22d3ee, #0ea5e9)',
              color: '#050910',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Recargar Prio
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const view = new URLSearchParams(window.location.search).get('view');
if (view === 'overlay' || view === 'tab-hud') {
  document.documentElement.classList.add('prio-overlay-root');
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      {view === 'overlay' ? (
        <OverlayView />
      ) : view === 'tab-hud' ? (
        <TabHudView />
      ) : view === 'mobile' ? (
        <MobileDeckView />
      ) : (
        <App />
      )}
    </AppErrorBoundary>
  </StrictMode>
);
