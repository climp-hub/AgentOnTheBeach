/* =============================================================================
   Zone E — Grand Collaboration Pavilion retouch (deck x [-14, 14], z [-32, -14], y 2.80)

   Replaces the pieces of the original build that read as unfinished:
   - Keynote video wall: was a board floating in mid-air with static placeholder copy. Now mounted on two
     pylons with a header beam, and shows a live campus brief from the UI store (agents, task pipeline,
     proposals, latest events), redrawn every 15 s while the camera is nearby.
   - Audience seating: two benches set sideways beside the podium -> three curved rows facing the screen.
   - Podium: moved beside the screen so it no longer blocks the audience's view.
   - Ideation wing whiteboard: a blank blue glass slab -> double-sided architecture/sticky-note board.

   Loaded before app.js by client/src/legacy/LegacyStage.tsx; app.js calls window.buildCollabPavilion(ctx).
   ============================================================================= */
(function () {
  'use strict';

  const Y = 2.8;
  const SCREEN = { x: 0, y: 5.25, z: -30.2, w: 7.6, h: 3.2 };
  const ARC_CENTER = { x: 0, z: -31.0 };
  const ROWS = [4.8, 6.0, 7.2];          // seating arc radii (m)
  const ARC_HALF_ANGLE = 0.72;           // ~41 degrees each side

  /* ---------- live brief canvas ---------- */

  const BRIEF_W = 1536, BRIEF_H = 648, BRIEF_SCALE = 2 / 3;

  function countBy(list, fn) {
    const out = {};
    for (const item of list) { const k = fn(item); out[k] = (out[k] || 0) + 1; }
    return out;
  }

  function drawBrief(ctx) {
    const st = (window.uiStore && window.uiStore.getState) ? window.uiStore.getState() : null;
    const agents = st ? st.agents : [];
    const tasks = st ? st.tasks : [];
    const events = st ? st.telemetry.slice(-4).reverse() : [];
    // A stale blockReason on a finished (completed/rejected) task does not make it blocked.
    const TERMINAL = { completed: 1, rejected: 1, cancelled: 1 };
    const byStatus = countBy(tasks, t => (t.status === 'blocked' || (t.blockReason && !TERMINAL[t.status])) ? 'blocked' : t.status);
    const active = ['in_progress', 'assigned', 'assigned_to_worker', 'assigned_to_lead', 'delegated_to_worker', 'delegated_to_lead']
      .reduce((n, k) => n + (byStatus[k] || 0), 0);
    const review = (byStatus.review || 0) + (byStatus.review_by_lead || 0) + (byStatus.review_by_manager || 0) + (byStatus.testing || 0);

    ctx.fillStyle = '#050b16';
    ctx.fillRect(0, 0, BRIEF_W, BRIEF_H);
    const grad = ctx.createLinearGradient(0, 0, BRIEF_W, 0);
    grad.addColorStop(0, 'rgba(56, 189, 248, 0.16)');
    grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, BRIEF_W, 96);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.7)';
    ctx.lineWidth = 4;
    ctx.strokeRect(10, 10, BRIEF_W - 20, BRIEF_H - 20);

    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#e0f2fe';
    ctx.font = 'bold 44px sans-serif';
    ctx.fillText('CAMPUS LIVE BRIEF', 44, 56);
    ctx.fillStyle = '#7dd3fc';
    ctx.font = '26px monospace';
    const now = new Date();
    ctx.textAlign = 'right';
    ctx.fillText(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ' · Grand Collaboration Pavilion', BRIEF_W - 44, 56);
    ctx.textAlign = 'left';

    // KPI tiles
    const kpis = [
      ['AGENTS ONLINE', agents.length || '—', '#38bdf8'],
      ['IN FLIGHT', tasks.length ? active : '—', '#a78bfa'],
      ['IN REVIEW', tasks.length ? review : '—', '#facc15'],
      ['BLOCKED', tasks.length ? (byStatus.blocked || 0) : '—', '#f87171'],
      ['COMPLETED', tasks.length ? (byStatus.completed || 0) : '—', '#4ade80'],
      ['PROPOSALS', st ? st.proposalsCount : '—', '#fb923c']
    ];
    const tileW = (BRIEF_W - 88 - 5 * 16) / 6;
    kpis.forEach(([label, value, color], i) => {
      const x = 44 + i * (tileW + 16), y = 120;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.fillRect(x, y, tileW, 150);
      ctx.fillStyle = color;
      ctx.fillRect(x, y, tileW, 6);
      ctx.font = 'bold 64px sans-serif';
      ctx.fillText(String(value), x + 22, y + 82);
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText(label, x + 22, y + 128);
    });

    // Latest events
    ctx.fillStyle = '#7dd3fc';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('LATEST ACTIVITY', 44, 318);
    ctx.font = '24px sans-serif';
    if (!events.length) {
      ctx.fillStyle = '#64748b';
      ctx.fillText('Waiting for live events…', 44, 366);
    }
    events.forEach((ev, i) => {
      const y = 366 + i * 62;
      ctx.fillStyle = i % 2 ? 'rgba(30, 41, 59, 0.55)' : 'rgba(30, 41, 59, 0.85)';
      ctx.fillRect(36, y - 26, BRIEF_W - 72, 52);
      ctx.fillStyle = '#64748b';
      ctx.font = '22px monospace';
      ctx.fillText(String(ev.time).slice(0, 11), 52, y);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '24px sans-serif';
      let msg = String(ev.msg);
      while (msg.length > 4 && ctx.measureText(msg).width > BRIEF_W - 300) msg = msg.slice(0, -6) + '…';
      ctx.fillText(msg, 210, y);
    });
  }

  /* ---------- whiteboard canvas ---------- */

  function drawArchitectureBoard() {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 336;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 512, 336);
    ctx.fillStyle = '#0c4a6e';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('IDEATION · campus services v2', 16, 32);
    const boxes = [[30, 70, 'UI'], [190, 70, 'API'], [350, 70, 'Agents'], [190, 190, 'Event store'], [350, 190, 'Providers']];
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#0369a1';
    ctx.font = 'bold 17px sans-serif';
    boxes.forEach(([x, y, label]) => {
      ctx.strokeRect(x, y, 130, 56);
      ctx.fillStyle = '#0c4a6e';
      ctx.fillText(label, x + 14, y + 34);
    });
    const arrow = (x1, y1, x2, y2) => {
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      const a = Math.atan2(y2 - y1, x2 - x1);
      ctx.beginPath(); ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - 12 * Math.cos(a - 0.4), y2 - 12 * Math.sin(a - 0.4));
      ctx.lineTo(x2 - 12 * Math.cos(a + 0.4), y2 - 12 * Math.sin(a + 0.4));
      ctx.closePath(); ctx.fillStyle = '#0369a1'; ctx.fill();
    };
    arrow(160, 98, 188, 98); arrow(320, 98, 348, 98); arrow(255, 126, 255, 188); arrow(415, 126, 415, 188);
    const notes = [['#fde68a', 30, 200], ['#fbcfe8', 92, 214], ['#bbf7d0', 40, 268], ['#bfdbfe', 104, 274]];
    notes.forEach(([color, x, y]) => {
      ctx.fillStyle = color; ctx.fillRect(x, y, 54, 46);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.5)';
      ctx.fillRect(x + 6, y + 12, 40, 3); ctx.fillRect(x + 6, y + 22, 30, 3); ctx.fillRect(x + 6, y + 32, 36, 3);
    });
    return c;
  }

  /* ---------- builder ---------- */

  window.buildCollabPavilion = function buildCollabPavilion(ctx) {
    const { THREE, parent, mats } = ctx;
    const group = new THREE.Group();
    group.name = 'zone-e-collab-pavilion';
    const box = (w, h, d, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.6 });
    const glowMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.9 });
    const seatMat = new THREE.MeshStandardMaterial({ color: 0x3e230f, roughness: 0.7 });

    /* 1. Mounted keynote video wall */
    const pylonH = 4.4;
    [-1, 1].forEach(side => {
      const pylon = box(0.36, pylonH, 0.36, frameMat);
      pylon.position.set(SCREEN.x + side * (SCREEN.w / 2 + 0.3), Y + pylonH / 2, SCREEN.z);
      pylon.castShadow = true;
      group.add(pylon);
      const strip = box(0.05, pylonH - 0.4, 0.05, glowMat);
      strip.position.set(SCREEN.x + side * (SCREEN.w / 2 + 0.3), Y + pylonH / 2, SCREEN.z + 0.2);
      group.add(strip);
    });
    const header = box(SCREEN.w + 1.0, 0.3, 0.4, frameMat);
    header.position.set(SCREEN.x, Y + pylonH, SCREEN.z);
    group.add(header);
    const bezel = box(SCREEN.w + 0.16, SCREEN.h + 0.16, 0.12, frameMat);
    bezel.position.set(SCREEN.x, SCREEN.y, SCREEN.z - 0.02);
    group.add(bezel);
    const plinth = box(SCREEN.w + 1.0, 0.35, 0.9, frameMat);
    plinth.position.set(SCREEN.x, Y + 0.175, SCREEN.z + 0.1);
    group.add(plinth);
    const plinthGlow = box(SCREEN.w + 0.9, 0.03, 0.04, glowMat);
    plinthGlow.position.set(SCREEN.x, Y + 0.36, SCREEN.z + 0.56);
    group.add(plinthGlow);

    const briefCanvas = document.createElement('canvas');
    briefCanvas.width = Math.round(BRIEF_W * BRIEF_SCALE);
    briefCanvas.height = Math.round(BRIEF_H * BRIEF_SCALE);
    const briefCtx = briefCanvas.getContext('2d');
    briefCtx.setTransform(BRIEF_SCALE, 0, 0, BRIEF_SCALE, 0, 0);
    drawBrief(briefCtx);
    const briefTex = new THREE.CanvasTexture(briefCanvas);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN.w, SCREEN.h), new THREE.MeshBasicMaterial({ map: briefTex }));
    screen.position.set(SCREEN.x, SCREEN.y, SCREEN.z + 0.045);
    group.add(screen);

    /* 2. Podium beside the screen (speaker no longer stands in the audience's sightline) */
    const podium = new THREE.Group();
    podium.position.set(-5.2, Y, -28.6);
    podium.rotation.y = 0.5;
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 1.1, 16), frameMat);
    stand.position.y = 0.55;
    podium.add(stand);
    const top = box(0.85, 0.08, 0.55, frameMat);
    top.position.y = 1.12;
    top.rotation.x = -0.25;
    podium.add(top);
    const tablet = box(0.42, 0.02, 0.28, glowMat);
    tablet.position.y = 1.165;
    tablet.rotation.x = -0.25;
    podium.add(tablet);
    group.add(podium);

    /* 3. Three curved audience rows facing the screen (segments instanced per part) */
    const segLen = 1.15;
    const placements = [];
    ROWS.forEach(r => {
      const n = Math.max(3, Math.round((2 * ARC_HALF_ANGLE * r) / (segLen + 0.08)));
      for (let k = 0; k < n; k++) {
        const a = -ARC_HALF_ANGLE + (k + 0.5) * (2 * ARC_HALF_ANGLE / n);
        // leave a centre aisle on the middle row
        if (r === ROWS[1] && Math.abs(a) < 0.06) continue;
        placements.push({ x: ARC_CENTER.x + Math.sin(a) * r, z: ARC_CENTER.z + Math.cos(a) * r, rotY: a });
      }
    });
    const seat = new THREE.InstancedMesh(new THREE.BoxGeometry(segLen, 0.1, 0.55), seatMat, placements.length);
    const back = new THREE.InstancedMesh(new THREE.BoxGeometry(segLen, 0.42, 0.08), seatMat, placements.length);
    const legs = new THREE.InstancedMesh(new THREE.BoxGeometry(segLen - 0.2, 0.4, 0.4), frameMat, placements.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s1 = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
    placements.forEach((p, i) => {
      q.setFromAxisAngle(up, p.rotY);
      const out = new THREE.Vector3(Math.sin(p.rotY), 0, Math.cos(p.rotY)); // away from the screen
      seat.setMatrixAt(i, m.compose(new THREE.Vector3(p.x, Y + 0.45, p.z), q, s1));
      back.setMatrixAt(i, m.compose(new THREE.Vector3(p.x + out.x * 0.26, Y + 0.71, p.z + out.z * 0.26), q, s1));
      legs.setMatrixAt(i, m.compose(new THREE.Vector3(p.x, Y + 0.2, p.z), q, s1));
    });
    [seat, back, legs].forEach(im => { im.instanceMatrix.needsUpdate = true; im.castShadow = true; group.add(im); });

    /* 4. Ideation wing whiteboard (west), double-sided */
    const wbTex = new THREE.CanvasTexture(drawArchitectureBoard());
    const wbMat = new THREE.MeshBasicMaterial({ map: wbTex });
    const wbFrame = box(0.08, 2.1, 3.3, frameMat);
    wbFrame.position.set(-12.7, Y + 1.75, -23.0);
    group.add(wbFrame);
    [[-12.65, Math.PI / 2], [-12.75, -Math.PI / 2]].forEach(([x, rotY]) => {
      const face = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 1.95), wbMat);
      face.position.set(x, Y + 1.75, -23.0);
      face.rotation.y = rotY;
      group.add(face);
    });
    [-24.5, -21.5].forEach(z => {
      const leg = box(0.08, 0.7, 0.08, frameMat);
      leg.position.set(-12.7, Y + 0.35, z);
      group.add(leg);
    });

    parent.add(group);

    let nextRedraw = 15;
    const center = new THREE.Vector3(0, Y, -26);
    return {
      group,
      /** Audience rows + wall as AABBs for the first-person controller (nav grid derives its own from meshes). */
      seatingPlacements: placements,
      animate(time, camera) {
        if (time < nextRedraw) return;
        nextRedraw = time + 15;
        if (camera && camera.position.distanceTo(center) > 50) return;
        drawBrief(briefCtx);
        briefTex.needsUpdate = true;
      }
    };
  };
})();
