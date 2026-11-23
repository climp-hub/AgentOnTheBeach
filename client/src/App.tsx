import { useCallback, useState } from 'react';
import { LegacyStage, type Slot } from './legacy/LegacyStage';
import { TopNav } from './components/TopNav';
import { CampusOverlay } from './components/CampusOverlay';
import { RosterPanel } from './components/RosterPanel';
import { TelemetryPanel } from './components/TelemetryPanel';
import { DispatchModal } from './components/modals/DispatchModal';
import { ProposalsModal } from './components/modals/ProposalsModal';
import { TaskInspectorModal } from './components/modals/TaskInspectorModal';
import { BeachRadioPlayer } from './components/BeachRadioPlayer';

/** React-owned regions and the mount elements (inside the legacy markup) they render into. */
const SLOTS: Slot[] = [
  { target: '#top-nav', node: <TopNav /> },
  { target: '#react-campus-overlay', node: <CampusOverlay /> },
  { target: '#agent-drawer', node: <RosterPanel /> },
  { target: '#telemetry-drawer', node: <TelemetryPanel /> },
  { target: '#dispatch-modal', node: <DispatchModal /> },
  { target: '#proposals-modal', node: <ProposalsModal /> },
  { target: '#task-inspector-modal', node: <TaskInspectorModal /> }
];

export function App() {
  const [bootError, setBootError] = useState<string | null>(null);
  const onError = useCallback((err: Error) => setBootError(err.message), []);
  return (
    <>
      <LegacyStage slots={SLOTS} onError={onError} />
      <BeachRadioPlayer />
      {bootError && (
        <div role="alert" className="boot-error">
          ⚠️ The 3D office runtime failed to load ({bootError}). Check that the server is running and reload.
        </div>
      )}
    </>
  );
}
