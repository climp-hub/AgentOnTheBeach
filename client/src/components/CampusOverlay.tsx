import { useEffect, useRef, useState } from 'react';
import { useUIStore } from '../store/uiStore';
import { callLegacy } from '../legacy/legacyGlobals';

const LOCATIONS: { preset: string; label: string }[] = [
  { preset: 'office', label: '🏖️ Office View' },
  { preset: 'overview', label: '🌴 Full Island View' },
  { preset: 'engineering', label: '💻 Engineering Bay' },
  { preset: 'mission_control', label: '📋 Mission Control' },
  { preset: 'manager', label: '👔 Manager Pavilion' },
  { preset: 'research', label: '🔬 Research Lounge' },
  { preset: 'qa', label: '🛡️ QA Cabana' },
  { preset: 'cafeteria', label: '🍹 Beach Cafeteria' },
  { preset: 'volleyball', label: '🏐 Volleyball Court' },
  { preset: 'boardroom', label: '🏛️ Executive Boardroom' }
];

/** Campus Focus chrome: roster/stream edge tabs and the bottom location picker. Hidden in other modes. */
export function CampusOverlay() {
  const uiMode = useUIStore(s => s.uiMode);
  const locationPreset = useUIStore(s => s.locationPreset);
  const locationLabel = useUIStore(s => s.locationLabel);
  const [open, setOpen] = useState(false);
  const navRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('click', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('click', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  useEffect(() => { if (uiMode !== 'CAMPUS_EXPLORATION') setOpen(false); }, [uiMode]);

  if (uiMode !== 'CAMPUS_EXPLORATION') return null;

  return (
    <>
      <button id="agent-drawer-edge-tab" className="edge-drawer-tab" title="Toggle Beach Personnel Drawer" onClick={() => callLegacy('toggleAgentDrawer')}>
        <span>👥</span> <span className="edge-tab-label">Roster</span>
      </button>
      <button id="telemetry-drawer-edge-tab" className="edge-drawer-tab" title="Toggle Live Telemetry Drawer" onClick={() => callLegacy('toggleTelemetryDrawer')}>
        <span>⚡</span> <span className="edge-tab-label">Stream</span>
      </button>

      <div id="campus-navigator" className="campus-navigator" ref={navRef}>
        <button
          id="campus-nav-toggle"
          className="campus-nav-btn"
          title="Jump to Campus Locations"
          aria-expanded={open}
          aria-controls="campus-nav-dropdown"
          onClick={() => setOpen(o => !o)}
        >
          <span>📍</span> <span id="campus-nav-current-label">{locationLabel}</span>
          <span id="campus-nav-arrow" style={{ fontSize: 10, opacity: 0.8 }}>{open ? '▲' : '▼'}</span>
        </button>
        {open && (
          <div id="campus-nav-dropdown" className="campus-nav-dropdown" role="menu">
            {LOCATIONS.map(loc => (
              <button
                key={loc.preset}
                role="menuitem"
                className={`nav-loc-item${loc.preset === locationPreset ? ' active' : ''}`}
                onClick={() => { setOpen(false); callLegacy('selectLocationPreset', loc.preset, loc.label); }}
              >
                {loc.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
