import { createRoot } from 'react-dom/client';
import { App } from './App';
import { legacyBridge } from './store/uiStore';
import './legacy/legacy.css';
import './styles/react-shell.css';
import './styles/modals.css';

// Must exist before the legacy runtime loads: it publishes clock, roster, telemetry and mode state here.
window.uiStore = legacyBridge;

// No <StrictMode>: the legacy runtime owns global singletons (WebGL renderer, WebSocket) that must not be
// double-initialised. LegacyStage additionally guards its boot so it can only ever run once.
createRoot(document.getElementById('root')!).render(<App />);
