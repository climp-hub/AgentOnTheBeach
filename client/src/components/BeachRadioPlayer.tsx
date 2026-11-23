import { useEffect, useRef, useState, type FormEvent } from 'react';
import { uiStore, useUIStore, type RadioState } from '../store/uiStore';
import { getLegacy } from '../legacy/legacyGlobals';

/** Subset of window.BeachRadio (public/legacy/beach-radio.js) the player uses. */
interface BeachRadioApi {
  mountHost(el: HTMLElement): void;
  setPlaylist(url: string): boolean;
  addSong(url: string): boolean;
  clearPlaylist(): void;
  toggle(): void;
  pause(): void;
  next(): void;
  prev(): void;
  setVolume(v: number): void;
  setSpatial(on: boolean): void;
  getState(): Partial<RadioState>;
  getLevels(): Uint8Array | null;
}

const radio = () => getLegacy<BeachRadioApi>('BeachRadio');
const fmt = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.max(0, Math.floor(sec % 60))).padStart(2, '0')}`;

/** Small bars that move while music is playing (YouTube audio can't be analysed, so they follow a tempo). */
function Equalizer({ playing }: { playing: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    const g = c?.getContext('2d');
    if (!c || !g) return;
    let raf = 0;
    const draw = () => {
      const levels = radio()?.getLevels();
      g.clearRect(0, 0, c.width, c.height);
      const n = 18, bw = c.width / n;
      for (let i = 0; i < n; i++) {
        const v = levels ? levels[Math.min(levels.length - 1, Math.floor(i * levels.length / n))] / 255 : 0.06;
        const h = Math.max(2, v * c.height);
        g.fillStyle = `hsl(${185 + i * 7}, 90%, ${50 + v * 20}%)`;
        g.fillRect(i * bw + 1, c.height - h, bw - 2, h);
      }
      if (playing) raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [playing]);
  return <canvas ref={ref} width={216} height={26} className="radio-eq" aria-hidden="true" />;
}

/**
 * Floating Beach Radio player for the DJ stage: plays a YouTube playlist (or a single video) nonstop.
 * Opened from More -> Beach Radio or by clicking the DJ booth. Stays mounted while closed so the YouTube
 * player keeps its place in the playlist; closing pauses it (the player must be visible while playing).
 */
export function BeachRadioPlayer() {
  const r = useUIStore(s => s.radio);
  const hostRef = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState(false);
  const [songDraft, setSongDraft] = useState('');
  const [mounted, setMounted] = useState(false);

  // Mount lazily on first open, then keep the panel (and its YouTube player) alive.
  useEffect(() => { if (r.open) setMounted(true); }, [r.open]);

  useEffect(() => {
    if (!mounted) return;
    const api = radio();
    if (!api) return;
    if (hostRef.current) api.mountHost(hostRef.current);
    uiStore.setState(s => ({ radio: { ...s.radio, ...api.getState() } }));
  }, [mounted]);

  if (!mounted) return null;
  const api = radio();
  const hasPlaylist = Boolean(r.playlistUrl) && !editing;
  const close = () => {
    api?.pause();
    uiStore.setState(s => ({ radio: { ...s.radio, open: false } }));
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (api?.setPlaylist(draft)) { setEditing(false); setDraft(''); }
  };
  const pct = r.durationSec ? Math.min(100, (r.elapsedSec / r.durationSec) * 100) : 0;

  return (
    <section className="radio-player" role="region" aria-label="Beach Radio player" hidden={!r.open}>
      <header className="radio-head">
        <span className={`radio-onair${r.playing ? ' live' : ''}`}>{r.playing ? '● ON AIR' : '○ OFF AIR'}</span>
        <span className="radio-station">🎧 {r.station}</span>
        <span className="radio-listeners" title="Agents within earshot of the DJ stage (and you, when nearby)">👂 {r.listeners}</span>
        <button className="radio-close" onClick={close} aria-label="Close Beach Radio (pauses the music)" title="Close (pauses)">✕</button>
      </header>

      {/* YouTube player host: must stay visible (>= 200x200) while playing */}
      <div className="radio-video" ref={hostRef} hidden={!hasPlaylist} />

      {!hasPlaylist ? (
        <form className="radio-setup" onSubmit={submit}>
          <label htmlFor="radio-link">Paste a YouTube playlist link, or several song links (one per line)</label>
          <textarea
            id="radio-link"
            rows={3}
            placeholder={'https://www.youtube.com/playlist?list=…\nor\nhttps://youtu.be/song-1\nhttps://youtu.be/song-2'}
            value={draft}
            onChange={e => setDraft(e.target.value)}
            autoFocus
          />
          <div className="radio-setup-actions">
            {editing && <button type="button" className="radio-link-btn" onClick={() => setEditing(false)}>Cancel</button>}
            <button type="submit" className="radio-load" disabled={!draft.trim()}>Play</button>
          </div>
          <p className="radio-hint">Plays nonstop and loops (playlists also shuffle). A single song can only repeat — YouTube doesn’t allow its auto-generated “Mix” radios in other sites, so add a few songs or use a playlist. Songs that block embedding are skipped.</p>
        </form>
      ) : (
        <>
          <div className="radio-now">
            <div className="radio-title" title={r.title}>{r.title || (r.ready ? 'Ready — press play' : 'Loading the playlist…')}</div>
            <div className="radio-meta">
              {r.author && <span>{r.author}</span>}
              {r.count > 1 && <span> · Track {r.index + 1} of {r.count}{r.isPlaylist ? ' · shuffle' : ' · queue'}</span>}
            </div>
          </div>

          <Equalizer playing={r.playing} />

          <div className="radio-progress" aria-label="Song progress">
            <span>{fmt(r.elapsedSec)}</span>
            <div className="radio-bar"><div className="radio-bar-fill" style={{ width: `${pct}%` }} /></div>
            <span>{fmt(r.durationSec)}</span>
          </div>

          <div className="radio-controls">
            <button className="radio-btn" onClick={() => api?.prev()} aria-label="Previous song" title="Previous song">⏮</button>
            <button className="radio-btn radio-play" onClick={() => api?.toggle()} aria-label={r.playing ? 'Pause' : 'Play'} disabled={!r.ready}>{r.playing ? '⏸' : '▶'}</button>
            <button className="radio-btn" onClick={() => api?.next()} aria-label="Next song" title="Next song">⏭</button>
            <input
              className="radio-volume"
              type="range"
              min={0}
              max={100}
              value={Math.round(r.volume * 100)}
              onChange={e => api?.setVolume(Number(e.target.value) / 100)}
              aria-label="Volume"
            />
          </div>

          <label className="radio-spatial">
            <input type="checkbox" checked={r.spatial} onChange={e => api?.setSpatial(e.target.checked)} />
            Louder near the DJ stage {r.spatial && (r.youNear ? '· you are by the stage' : '· walk over to the cafe deck')}
          </label>
          {!r.isPlaylist && (
            <form
              className="radio-add"
              onSubmit={e => { e.preventDefault(); if (api?.addSong(songDraft)) setSongDraft(''); }}
            >
              <input
                type="url"
                inputMode="url"
                placeholder={r.queueLength <= 1 ? 'Only 1 song — add another link to keep it going' : 'Add a song link'}
                value={songDraft}
                onChange={e => setSongDraft(e.target.value)}
                aria-label="Add a song to the queue"
              />
              <button type="submit" className="radio-load" disabled={!songDraft.trim()}>Add</button>
            </form>
          )}
          <div className="radio-footer">
            <button className="radio-link-btn" onClick={() => { api?.pause(); setEditing(true); setDraft(r.playlistUrl); }}>Change songs</button>
            <button className="radio-link-btn" onClick={() => api?.clearPlaylist()}>Remove</button>
          </div>
        </>
      )}
      {r.error && <div className="radio-error" role="status">{r.error}</div>}
    </section>
  );
}
