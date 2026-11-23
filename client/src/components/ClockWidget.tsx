import { useUIStore } from '../store/uiStore';

/** Real-world workday clock, shown in the viewer's timezone / time-format settings. Renders into #schedule-widget. */
export function ClockWidget() {
  const clock = useUIStore(s => s.clock);
  return (
    <div className="clock-display-group">
      <span className="live-clock-badge" id="live-clock-badge" title={`Real-world clock shown in ${clock.zoneId || 'Asia/Kolkata'} (change it in Settings › General)`}>● LIVE {clock.zone || 'IST'}</span>
      <span className="clock-date-text" id="clock-date-display">{clock.date}</span>
      <span className="clock-text" id="clock-display">{clock.time}</span>
      <span className="day-phase-pill" id="day-phase-pill">{clock.dayPhase}</span>
      <span className="work-status-pill" id="work-status-pill">{clock.workStatus}</span>
    </div>
  );
}
