import { useUIStore, type PerfProfile, type UIMode } from '../store/uiStore';
import { callLegacy } from '../legacy/legacyGlobals';

const MODES: { mode: UIMode; id: string; label: string; title?: string }[] = [
  { mode: 'CAMPUS_EXPLORATION', id: 'mode-pill-campus_exploration', label: '🏝️ Campus Focus' },
  { mode: 'OFFICE', id: 'mode-pill-office', label: '🏢 Office Suite' },
  { mode: 'DRIVING', id: 'mode-pill-driving', label: '🏎️ Drive Buggy', title: 'Drive Personal Beach Buggy (E near buggy)' }
];

const PROFILES: { profile: PerfProfile; id: string; label: string; title: string }[] = [
  { profile: 'ECO', id: 'perf-pill-eco', label: '🍃 Eco', title: 'Eco Profile: DPR 1.0, Shadows Off, Idle Throttling (Best for battery & smooth thermals)' },
  { profile: 'BALANCED', id: 'perf-pill-balanced', label: '⚖️ Balanced', title: 'Balanced Profile: DPR 1.25, Soft Shadows, Smooth 60 FPS' },
  { profile: 'HIGH', id: 'perf-pill-high', label: '✨ High', title: 'High Quality: full Retina resolution (DPR 2), 4096 shadow map, shadows every frame (needs a capable GPU)' }
];

/** Interface-mode and rendering-profile pills in the top navbar. */
export function ModeSwitchers() {
  const uiMode = useUIStore(s => s.uiMode);
  const perfProfile = useUIStore(s => s.perfProfile);

  const selectMode = (mode: UIMode) => {
    if (mode === 'DRIVING') callLegacy('enterDrivingMode');
    else callLegacy('setUIMode', mode);
  };

  return (
    <>
      <div className="mode-switcher-group" id="ui-mode-switcher" role="tablist" title="Switch Interface Mode">
        {MODES.map(m => (
          <button
            key={m.mode}
            id={m.id}
            role="tab"
            aria-selected={uiMode === m.mode}
            className={`mode-pill${uiMode === m.mode ? ' active' : ''}`}
            title={m.title}
            onClick={() => selectMode(m.mode)}
          >
            {m.label}
          </button>
        ))}
      </div>

      <div className="mode-switcher-group" id="perf-profile-switcher" role="tablist" title="Client Rendering Profile (Performance Optimization)">
        {PROFILES.map(p => (
          <button
            key={p.profile}
            id={p.id}
            role="tab"
            aria-selected={perfProfile === p.profile}
            className={`mode-pill${perfProfile === p.profile ? ' active' : ''}`}
            title={p.title}
            onClick={() => callLegacy('setPerformanceProfile', p.profile)}
          >
            {p.label}
          </button>
        ))}
      </div>
    </>
  );
}
