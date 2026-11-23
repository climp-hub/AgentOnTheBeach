/* =============================================================================
   Beach Radio — the beach-club DJ stage plays songs from a YouTube playlist (cafe deck, x 25, z 9.5).

   - Songs: paste a YouTube playlist link, or several song links (one per line) to build a queue; more songs
     can be added while it plays. (YouTube "Mix" radios can't be embedded, so a single song only loops.)
     Playback uses YouTube's
     official IFrame Player API in an embedded player that stays visible in the player panel while playing
     (YouTube's terms require a visible player, >= 200x200 px). Nothing is downloaded or re-hosted.
   - Nonstop: the playlist loops and shuffles; skip / previous / pause / volume map to the YouTube player.
   - Spatial listening: volume follows your distance to the booth (walk up to the stage to hear it loud).
   - Live listeners: agents within earshot of the booth (+ you).
   - DJ shout-outs: original one-liners in a speech bubble over the booth when a song starts.
   - 3D: LED wall behind the DJ (station / song / listeners / bars) and stage lights pulsing in time.
     (Audio inside YouTube's frame cannot be analysed from the page, so bars and pulses follow a tempo.)

   API: window.BeachRadio.{ attach, mountHost, setPlaylist, clearPlaylist, play, pause, toggle, next, prev,
        setVolume, setSpatial, getState, getLevels, subscribe, update }
   State is published to window.uiStore.radio for the React player (client/src/components/BeachRadioPlayer.tsx).
   Loaded before app.js by client/src/legacy/LegacyStage.tsx; app.js attaches it to the DJ stage.
   ============================================================================= */
(function () {
  'use strict';

  const STATION = 'BEACH SOUNDS FM';
  const STORAGE_KEY = 'beach_radio_playlist';
  const PULSE_BPM = 110;              // tempo for lights/bars (real audio can't be read through the iframe)

  const SHOUTOUTS = [
    'Big love to everyone shipping from the beach today!',
    'Hydrate, commit often, and keep those PRs small.',
    'This one goes out to the QA cabana — zero regressions, all vibes.',
    'Engineering bay, I see you nodding along over there.',
    'Next one is for whoever just turned a red build green.',
    'Remember: the ocean never merges to main on a Friday.',
    'Mission Control, can I get a beat check? Perfect.',
    'Shout-out to the Research Lounge — keep those hypotheses spicy.',
    'If your standup ran long, this track is your apology.',
    'Coffee at the tiki bar, music on the deck. Balance.'
  ];

  const state = {
    playing: false, ready: false, volume: 0.7, spatial: true, spatialFactor: 1,
    playlistUrl: '', playlistId: '', videoId: '', queue: [],
    title: '', author: '', index: 0, count: 0, elapsedSec: 0, durationSec: 0,
    listeners: 0, youNear: false, error: ''
  };
  try { state.playlistUrl = localStorage.getItem(STORAGE_KEY) || ''; } catch (e) { /* storage optional */ }

  let player = null, hostEl = null, apiPromise = null, pollTimer = null, lastVolumeSent = -1, lastTitle = '';
  let stage = null;                   // { worldPos, wall:{canvas,ctx,tex}, trimMesh, spot, showBubble }
  const subscribers = new Set();

  /* ---------- link parsing ---------- */
  /** Accepts youtube.com/playlist?list=..., watch?v=...&list=..., youtu.be/<id>, or a bare list/video id. */
  function parseLink(input) {
    const s = String(input || '').trim();
    if (!s) return null;
    try {
      const u = new URL(s.includes('://') ? s : 'https://' + s);
      if (/(^|\.)youtube\.com$|(^|\.)youtube-nocookie\.com$|(^|\.)youtu\.be$/.test(u.hostname)) {
        const list = u.searchParams.get('list');
        let video = u.searchParams.get('v') || '';
        if (!video && /youtu\.be$/.test(u.hostname)) video = u.pathname.slice(1);
        if (!video) { const m = u.pathname.match(/\/(?:embed|shorts|live)\/([\w-]{11})/); if (m) video = m[1]; }
        if (list || video) return { list: list || '', video: video || '' };
      }
    } catch (e) { /* fall through to bare ids */ }
    if (/^(PL|UU|OL|RD|FL|LL)[\w-]{10,}$/.test(s)) return { list: s, video: '' };
    if (/^[\w-]{11}$/.test(s)) return { list: '', video: s };
    return null;
  }

  /**
   * Parse what the user pasted: a playlist link wins (playlist mode); otherwise every song link/id found
   * becomes the queue (duplicates removed, order kept).
   */
  function parseSource(text) {
    const parts = String(text || '').split(/[\s,]+/).filter(Boolean);
    const links = parts.map(parseLink).filter(Boolean);
    const withList = links.find(l => l.list && !/^RD/.test(l.list));
    if (withList) return { list: withList.list, queue: [] };
    const queue = [];
    links.forEach(l => { if (l.video && !queue.includes(l.video)) queue.push(l.video); });
    return queue.length ? { list: '', queue } : null;
  }

  /* ---------- YouTube IFrame API ---------- */
  function loadApi() {
    if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
    if (apiPromise) return apiPromise;
    apiPromise = new Promise((resolve, reject) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => { if (typeof prev === 'function') prev(); resolve(window.YT); };
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      tag.onerror = () => { apiPromise = null; reject(new Error('Could not load the YouTube player (are you offline?)')); };
      document.head.appendChild(tag);
    });
    return apiPromise;
  }

  function destroyPlayer() {
    clearInterval(pollTimer); pollTimer = null;
    if (player && player.destroy) { try { player.destroy(); } catch (e) { /* already gone */ } }
    player = null; state.ready = false; state.playing = false;
  }

  async function createPlayer(autoplay) {
    const src = parseSource(state.playlistUrl);
    if (!src) { state.error = 'That doesn’t look like a YouTube playlist or song link.'; publish(); return; }
    if (!hostEl) { state.error = 'Open the Beach Radio player first.'; publish(); return; }
    state.error = ''; state.playlistId = src.list; state.queue = src.queue; state.videoId = src.queue[0] || '';
    publish();
    let YT;
    try { YT = await loadApi(); } catch (err) { state.error = err.message; publish(); return; }
    destroyPlayer();
    const mount = document.createElement('div');
    hostEl.replaceChildren(mount);
    const playerVars = { playsinline: 1, rel: 0, modestbranding: 1, controls: 1, iv_load_policy: 3, origin: location.origin };
    if (src.list) { playerVars.listType = 'playlist'; playerVars.list = src.list; }
    // A song queue is loaded with loadPlaylist([ids]) once the player is ready (the documented way;
    // the 'playlist' player param did not register as a real list).
    const isList = Boolean(src.list) || src.queue.length > 1;
    let shuffled = false;
    player = new YT.Player(mount, {
      width: '100%', height: '100%',
      videoId: src.list ? undefined : src.queue[0],
      playerVars,
      events: {
        onReady: () => {
          state.ready = true;
          applyVolume(true);
          if (!src.list && src.queue.length > 1) {
            if (autoplay) player.loadPlaylist(src.queue, 0); else player.cuePlaylist(src.queue, 0);
          } else if (autoplay) {
            player.playVideo();
          }
          try { player.setLoop(true); } catch (e) { /* list not loaded yet; re-applied on play */ }
          poll(); publish();
        },
        onStateChange: ev => {
          const S = window.YT.PlayerState;
          state.playing = ev.data === S.PLAYING || ev.data === S.BUFFERING;
          // Once YouTube has the list loaded: loop it (and shuffle real playlists)
          if (!shuffled && isList && ev.data === S.PLAYING) {
            const list = player.getPlaylist && player.getPlaylist();
            if (list && list.length > 1) { shuffled = true; try { player.setLoop(true); if (src.list) player.setShuffle(true); } catch (e) { /* ignore */ } }
          }
          // A single song can only loop (YouTube Mix radios cannot be embedded)
          if (ev.data === S.ENDED && !isList) player.playVideo();
          poll(); publish(); redrawWall(true);
        },
        onError: ev => {
          // 100 = removed/private, 101/150 = owner disabled embedding: skip to the next song
          state.error = ev.data === 101 || ev.data === 150 ? 'A song blocks embedding — skipping it.' : 'YouTube could not play this item — skipping.';
          publish();
          if (isList) setTimeout(() => { try { player.nextVideo(); } catch (e) { /* ignore */ } }, 800);
        }
      }
    });
    clearInterval(pollTimer);
    pollTimer = setInterval(poll, 1000);
  }

  function poll() {
    if (!player || !state.ready || !player.getVideoData) return;
    try {
      const d = player.getVideoData() || {};
      state.title = d.title || state.title;
      state.author = d.author || '';
      state.elapsedSec = Math.floor(player.getCurrentTime() || 0);
      state.durationSec = Math.floor(player.getDuration() || 0);
      const list = player.getPlaylist ? player.getPlaylist() : null;
      state.count = list ? list.length : state.queue.length;
      state.index = player.getPlaylistIndex ? Math.max(0, player.getPlaylistIndex()) : 0;
      if (state.title && state.title !== lastTitle && state.playing) {
        lastTitle = state.title;
        if (state.error && /skipping/.test(state.error)) state.error = '';
        shoutOut();
      }
      publish();
    } catch (e) { /* player mid-transition */ }
  }

  function applyVolume(force) {
    if (!player || !state.ready || !player.setVolume) return;
    const v = Math.round(state.volume * state.spatialFactor * 100);
    if (force || Math.abs(v - lastVolumeSent) >= 2) { lastVolumeSent = v; player.setVolume(v); }
  }

  function shoutOut() {
    if (!stage || !stage.showBubble) return;
    const line = SHOUTOUTS[Math.floor(Math.random() * SHOUTOUTS.length)];
    const now = state.title ? ` Now playing: ${state.title}.` : '';
    try { stage.showBubble('🎧 DJ Nova', line + now); } catch (e) { /* bubble is optional */ }
  }

  /* ---------- tempo-driven visuals ---------- */
  let beatPulse = 0, beatClock = 0;
  const fakeLevels = new Uint8Array(24);
  function tickLevels(dt) {
    const t = performance.now() / 1000;
    for (let i = 0; i < fakeLevels.length; i++) {
      const base = state.playing ? 0.35 + 0.3 * Math.sin(t * (1.3 + i * 0.17) + i) + 0.35 * beatPulse * (1 - i / fakeLevels.length) : 0.04;
      fakeLevels[i] = Math.max(0, Math.min(255, Math.round(base * 255)));
    }
    if (!state.playing) return;
    beatClock += dt;
    const beat = 60 / PULSE_BPM;
    if (beatClock >= beat) { beatClock -= beat; beatPulse = 1; }
  }

  /* ---------- 3D LED wall ---------- */
  let lastWall = 0;
  function redrawWall(force) {
    if (!stage || !stage.wall) return;
    const now = performance.now();
    if (!force && now - lastWall < 100) return;
    lastWall = now;
    const { ctx: g, canvas: c } = stage.wall;
    const W = c.width, H = c.height;
    g.fillStyle = '#05030d'; g.fillRect(0, 0, W, H);
    const grad = g.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, 'rgba(6, 182, 212, 0.18)'); grad.addColorStop(1, 'rgba(217, 70, 239, 0.18)');
    g.fillStyle = grad; g.fillRect(0, 0, W, H);
    g.textBaseline = 'middle';
    g.fillStyle = '#67e8f9'; g.font = 'bold 26px sans-serif'; g.fillText(STATION, 20, 30);
    g.textAlign = 'right'; g.fillStyle = state.playing ? '#f0abfc' : '#64748b'; g.font = 'bold 18px sans-serif';
    g.fillText(state.playing ? '● ON AIR' : '○ OFF AIR', W - 20, 30); g.textAlign = 'left';
    const full = state.title || (state.playlistUrl ? 'Ready to play' : 'Add a YouTube playlist');
    g.fillStyle = '#f8fafc'; g.font = 'bold 28px sans-serif';
    let title = full;
    while (title.length > 4 && g.measureText(title + '…').width > W - 40) title = title.slice(0, -1);
    g.fillText(title === full ? full : title + '…', 20, 76);
    g.fillStyle = '#a5b4fc'; g.font = '18px sans-serif';
    const pos = state.count > 1 ? `Track ${state.index + 1} of ${state.count} · ` : '';
    g.fillText(`${pos}👂 ${state.listeners} listening`, 20, 108);
    const n = fakeLevels.length, bw = (W - 40) / n;
    for (let i = 0; i < n; i++) {
      const v = fakeLevels[i] / 255;
      const h = Math.max(4, v * (H - 150));
      g.fillStyle = `hsl(${185 + i * 5}, 90%, ${45 + v * 25}%)`;
      g.fillRect(20 + i * bw + 2, H - 14 - h, bw - 4, h);
    }
    stage.wall.tex.needsUpdate = true;
  }

  /* ---------- public API ---------- */
  function getState() {
    return {
      station: STATION, playing: state.playing, ready: state.ready, title: state.title, author: state.author,
      playlistUrl: state.playlistUrl, isPlaylist: Boolean(state.playlistId), queueLength: state.queue.length,
      index: state.index, count: state.count,
      elapsedSec: state.elapsedSec, durationSec: state.durationSec, volume: state.volume, spatial: state.spatial,
      listeners: state.listeners, youNear: state.youNear, error: state.error
    };
  }

  function publish() {
    const snapshot = getState();
    subscribers.forEach(fn => { try { fn(snapshot); } catch (e) { /* ignore */ } });
    if (window.uiStore) window.uiStore.setState({ radio: { ...window.uiStore.getState().radio, ...snapshot } });
  }

  const BeachRadio = {
    attach(s) { stage = s; redrawWall(true); },

    /** The player panel hands over the element that hosts the (visible) YouTube player. */
    mountHost(el) {
      if (hostEl === el) return;
      hostEl = el;
      if (state.playlistUrl && !player) createPlayer(false);
    },

    /** Load a YouTube playlist link, or song links (one per line); remembered across reloads. */
    setPlaylist(url) {
      const src = parseSource(url);
      if (!src) { state.error = 'Paste a YouTube playlist link (youtube.com/playlist?list=…) or song links, one per line.'; publish(); return false; }
      state.playlistUrl = String(url).trim();
      state.title = ''; lastTitle = '';
      try { localStorage.setItem(STORAGE_KEY, state.playlistUrl); } catch (e) { /* storage optional */ }
      createPlayer(true);
      return true;
    },

    /** Append a song to the queue without restarting the current one. */
    addSong(url) {
      const link = parseLink(url);
      if (!link || !link.video) { state.error = 'Paste a YouTube song link to add it.'; publish(); return false; }
      if (state.playlistId) { state.error = 'Adding songs works for song queues; edit the playlist on YouTube instead.'; publish(); return false; }
      if (state.queue.includes(link.video)) { state.error = 'That song is already in the queue.'; publish(); return false; }
      state.queue = state.queue.concat(link.video);
      state.playlistUrl = state.queue.map(id => `https://www.youtube.com/watch?v=${id}`).join('\n');
      try { localStorage.setItem(STORAGE_KEY, state.playlistUrl); } catch (e) { /* storage optional */ }
      state.error = '';
      if (player && state.ready && player.loadPlaylist) {
        // Keep the current song and position; YouTube reloads the list around it
        const idx = Math.max(0, player.getPlaylistIndex ? player.getPlaylistIndex() : 0);
        const t = player.getCurrentTime ? player.getCurrentTime() : 0;
        const wasPlaying = state.playing;
        player.loadPlaylist(state.queue, idx, t);
        try { player.setLoop(true); } catch (e) { /* ignore */ }
        if (!wasPlaying) setTimeout(() => { try { player.pauseVideo(); } catch (e) { /* ignore */ } }, 300);
      } else {
        createPlayer(false);
      }
      publish();
      return true;
    },

    clearPlaylist() {
      destroyPlayer();
      if (hostEl) hostEl.replaceChildren();
      Object.assign(state, { playlistUrl: '', playlistId: '', videoId: '', queue: [], title: '', author: '', count: 0, index: 0, elapsedSec: 0, durationSec: 0, error: '' });
      try { localStorage.removeItem(STORAGE_KEY); } catch (e) { /* storage optional */ }
      publish(); redrawWall(true);
    },

    play() { if (player && state.ready) player.playVideo(); else if (state.playlistUrl) createPlayer(true); },
    pause() { if (player && state.ready && player.pauseVideo) player.pauseVideo(); },
    toggle() { return state.playing ? this.pause() : this.play(); },
    next() { if (player && state.ready) { if (state.playlistId || state.queue.length > 1) player.nextVideo(); else player.seekTo(0, true); } },
    prev() { if (player && state.ready) { if (state.playlistId || state.queue.length > 1) player.previousVideo(); else player.seekTo(0, true); } },
    setVolume(v) { state.volume = Math.max(0, Math.min(1, v)); applyVolume(true); publish(); },
    setSpatial(on) { state.spatial = Boolean(on); if (!state.spatial) state.spatialFactor = 1; applyVolume(true); publish(); },
    getState,
    getLevels() { return state.playing ? fakeLevels : null; },
    subscribe(fn) { subscribers.add(fn); return () => subscribers.delete(fn); },

    /** Per-frame hook from app.js: spatial volume, listener count, tempo lights, LED wall. */
    update(camera, agentPositions, dt) {
      tickLevels(dt || 0.016);
      if (!stage) return;
      const p = stage.worldPos;
      let n = 0;
      for (const ap of agentPositions) if (Math.hypot(ap.x - p.x, ap.z - p.z) < 14) n++;
      const camDist = camera ? Math.hypot(camera.position.x - p.x, camera.position.z - p.z) : Infinity;
      const youNear = camDist < 18;
      const total = n + (youNear && state.playing ? 1 : 0);
      if (total !== state.listeners || youNear !== state.youNear) { state.listeners = total; state.youNear = youNear; publish(); }
      // Spatial volume: full within 10 m of the booth, fading to 15 % at 60 m
      if (state.spatial) {
        const f = Math.max(0.15, Math.min(1, 1 - (camDist - 10) / 50));
        if (Math.abs(f - state.spatialFactor) > 0.01) { state.spatialFactor = f; applyVolume(false); }
      }
      // Lights: emissive/intensity only (never visibility, which recompiles every shader)
      beatPulse = Math.max(0, beatPulse - (dt || 0.016) * 4);
      const trimMat = stage.trimMesh && stage.trimMesh.material;
      if (trimMat && 'emissiveIntensity' in trimMat) trimMat.emissiveIntensity = state.playing ? 1.0 + beatPulse * 2.2 : 1.6;
      if (state.playing && stage.spot) stage.spot.intensity = Math.max(stage.spot.intensity, 1.2 + beatPulse * 1.8);
      if (state.playing && camDist < 45) redrawWall(false);
    }
  };

  window.BeachRadio = BeachRadio;
})();
