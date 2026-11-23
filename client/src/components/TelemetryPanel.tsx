import { useLayoutEffect, useMemo, useRef } from 'react';
import { uiStore, useUIStore, type TelemetryCategory, type TelemetryEvent } from '../store/uiStore';
import { callLegacy } from '../legacy/legacyGlobals';

const FILTERS: { filter: TelemetryCategory; label: string }[] = [
  { filter: 'all', label: 'All' },
  { filter: 'tasks', label: 'Tasks' },
  { filter: 'approvals', label: 'Approvals' },
  { filter: 'alerts', label: 'Alerts' },
  { filter: 'chatter', label: 'Chatter' }
];

const BORDER: Partial<Record<TelemetryCategory, string>> = {
  alerts: '#ef4444',
  approvals: '#fbbf24',
  chatter: '#a855f7'
};

function borderColor(ev: TelemetryEvent): string | undefined {
  return BORDER[ev.category] ?? (ev.highlight ? '#4ade80' : undefined);
}

/** Right drawer: live telemetry stream with category filters. Renders into #telemetry-drawer. */
export function TelemetryPanel() {
  const events = useUIStore(s => s.telemetry);
  const filter = useUIStore(s => s.telemetryFilter);
  const wsStatus = useUIStore(s => s.wsStatus);
  const feedRef = useRef<HTMLDivElement>(null);
  // Follow new events only while the reader is at the bottom; never yank the list while they read.
  const stickToBottom = useRef(true);

  const visible = useMemo(
    () => (filter === 'all' ? events : events.filter(ev => ev.category === filter)),
    [events, filter]
  );

  useLayoutEffect(() => {
    const el = feedRef.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [visible]);

  const setFilter = (f: TelemetryCategory) => {
    stickToBottom.current = true;
    uiStore.setState({ telemetryFilter: f });
  };

  return (
    <>
      <div className="panel-header">
        <div className="panel-header-title">
          <span>⚡ LIVE TELEMETRY STREAM</span>
          <span id="ws-indicator" className="panel-header-live" style={{ color: wsStatus.color }}>{wsStatus.text}</span>
        </div>
        <button className="btn btn-glass drawer-close-btn" title="Collapse Telemetry Panel" onClick={() => callLegacy('toggleTelemetryDrawer')}>✕</button>
      </div>
      <div className="telemetry-filter-bar" id="telemetry-filter-bar" role="tablist">
        {FILTERS.map(f => (
          <button
            key={f.filter}
            role="tab"
            aria-selected={filter === f.filter}
            className={`tele-pill${filter === f.filter ? ' active' : ''}`}
            data-filter={f.filter}
            onClick={() => setFilter(f.filter)}
          >
            {f.label}
          </button>
        ))}
      </div>
      <div
        className="feed-container"
        id="feed-container"
        ref={feedRef}
        aria-live="polite"
        onScroll={e => {
          const el = e.currentTarget;
          stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        }}
      >
        {visible.length === 0 ? (
          <div className="feed-msg" style={{ opacity: 0.6 }}>
            <div className="feed-time">[Info]</div>
            <div>No {filter} events recorded in buffer.</div>
          </div>
        ) : (
          visible.map(ev => (
            <div key={ev.id} className="feed-msg" style={borderColor(ev) ? { borderLeftColor: borderColor(ev) } : undefined}>
              <div className="feed-time">[{ev.time}]</div>
              <div>{ev.msg}</div>
            </div>
          ))
        )}
      </div>
    </>
  );
}
