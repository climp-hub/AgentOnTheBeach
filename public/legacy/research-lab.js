/* =============================================================================
   Zone C — Research & Threat Intelligence Lab ("Research Lounge")

   Footprint: x [23.5, 35.5], z [-20, -8], deck top y = 2.80 (unified campus datum).
   Relocated 5.5 m east of the original pavilion, which overlapped the Executive Boardroom terrace
   (x [13, 23], z [-16, -8]). The same bounds are mirrored in:
     client  public/voxel-characters.js (surface + nav obstacles), public/beach-buggy.js,
             public/legacy/app.js (CPS zone label, camera preset)
     server  src/physics/GroundDetection.ts, src/physics/CollisionManager.ts,
             src/spatial/CampusPositioningSystem.ts, src/workplace/CampusExpansionManager.ts,
             src/workplace/EnvironmentReconstructionManager.ts

   Layout (north = -z = ocean):
     West  — Threat-intel wall (3 displays) facing east; screens the lab from the boardroom.
     North — Ocean-view research bench: hot desks ws-res-lab-1..4 (agents face the ocean).
     Centre— Hexagonal synthesis table with an animated knowledge-graph hologram.
     SE    — Lounge: L-sofa, coffee table, bookshelf (instanced books), reading lamp, rug.
     SW    — Entrance from the East Garden Walkway, threat-model whiteboard beside it.

   Loaded by client/src/legacy/LegacyStage.tsx before app.js; app.js calls
   window.buildResearchLab(ctx) during campus construction and ticks the returned animator.
   ============================================================================= */
(function () {
  'use strict';

  const LAB = Object.freeze({ minX: 23.5, maxX: 35.5, minZ: -20, maxZ: -8, cx: 29.5, cz: -14, y: 2.8 });
  const PURPLE = 0xa855f7;
  const VIOLET = 0x7c3aed;
  const LILAC = 0xc4b5fd;
  const CYAN = 0x22d3ee;

  /* ---------- canvas helpers ---------- */

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  // Deterministic PRNG so the scene looks the same on every load (and in screenshots/tests).
  function rng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  const CVE_ROWS = [
    ['CVE-2026-41871', 'CRIT', 'Auth bypass · edge gateway', 9.8],
    ['CVE-2026-39025', 'HIGH', 'Deserialization · job runner', 8.8],
    ['CVE-2026-40112', 'HIGH', 'SSRF · metadata proxy', 8.6],
    ['CVE-2026-37760', 'MED', 'Path traversal · report export', 6.5],
    ['CVE-2026-42003', 'CRIT', 'RCE · template engine', 9.6],
    ['CVE-2026-38841', 'MED', 'Open redirect · SSO callback', 6.1],
    ['CVE-2026-41290', 'HIGH', 'Privilege escalation · agent', 7.9],
    ['CVE-2026-36617', 'LOW', 'Info leak · debug header', 3.7],
    ['CVE-2026-43158', 'HIGH', 'Supply chain · npm typosquat', 8.1],
    ['CVE-2026-40477', 'MED', 'XSS · dashboard widget', 5.4]
  ];
  const SEV_COLOR = { CRIT: '#f43f5e', HIGH: '#fb923c', MED: '#facc15', LOW: '#38bdf8' };

  /** Wide threat-intel wall: three panels drawn on one canvas (one texture, one draw call). */
  function drawIntelWall(ctx, w, h, tick) {
    const panelW = w / 3;
    ctx.fillStyle = '#05060f';
    ctx.fillRect(0, 0, w, h);

    // Panel frames
    for (let i = 0; i < 3; i++) {
      const x = i * panelW;
      const grad = ctx.createLinearGradient(x, 0, x, h);
      grad.addColorStop(0, '#120a2a');
      grad.addColorStop(1, '#070512');
      ctx.fillStyle = grad;
      ctx.fillRect(x + 6, 6, panelW - 12, h - 12);
      ctx.strokeStyle = 'rgba(168, 85, 247, 0.55)';
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 6, 6, panelW - 12, h - 12);
    }

    const header = (x, title, accent) => {
      ctx.fillStyle = accent;
      ctx.fillRect(x + 18, 20, 6, 30);
      ctx.fillStyle = '#ede9fe';
      ctx.font = 'bold 26px monospace';
      ctx.textBaseline = 'middle';
      ctx.fillText(title, x + 34, 36);
    };

    // 1) Live CVE feed (scrolls one row per tick)
    {
      const x = 0;
      header(x, 'LIVE CVE FEED', '#f43f5e');
      ctx.font = '19px monospace';
      for (let r = 0; r < 8; r++) {
        const row = CVE_ROWS[(r + tick) % CVE_ROWS.length];
        const y = 82 + r * 50;
        ctx.fillStyle = r % 2 ? 'rgba(124, 58, 237, 0.10)' : 'rgba(124, 58, 237, 0.20)';
        ctx.fillRect(x + 18, y - 20, panelW - 36, 44);
        ctx.fillStyle = SEV_COLOR[row[1]];
        ctx.fillRect(x + 24, y - 12, 62, 28);
        ctx.fillStyle = '#0b0618';
        ctx.font = 'bold 16px monospace';
        ctx.fillText(row[1], x + 32, y + 2);
        ctx.fillStyle = '#e9d5ff';
        ctx.font = 'bold 18px monospace';
        ctx.fillText(row[0], x + 96, y - 6);
        ctx.fillStyle = '#a5b4fc';
        ctx.font = '15px monospace';
        ctx.fillText(row[2], x + 96, y + 13);
        ctx.fillStyle = SEV_COLOR[row[1]];
        ctx.font = 'bold 20px monospace';
        ctx.fillText(row[3].toFixed(1), x + panelW - 70, y + 2);
      }
    }

    // 2) Attack-path graph (node highlight walks along the kill chain)
    {
      const x = panelW;
      header(x, 'ATTACK PATH GRAPH', '#a855f7');
      const nodes = [
        [0.12, 0.30, 'PHISH'], [0.30, 0.62, 'VPN'], [0.30, 0.25, 'WEB'], [0.52, 0.45, 'IDP'],
        [0.52, 0.80, 'CI/CD'], [0.72, 0.30, 'K8S'], [0.72, 0.68, 'VAULT'], [0.90, 0.50, 'DATA']
      ];
      const edges = [[0, 2], [0, 1], [2, 3], [1, 3], [1, 4], [3, 5], [4, 6], [3, 6], [5, 7], [6, 7]];
      const chain = [0, 2, 3, 6, 7];
      const hot = chain[tick % chain.length];
      const px = n => x + 30 + n[0] * (panelW - 60);
      const py = n => 70 + n[1] * (h - 110);
      for (const [a, b] of edges) {
        const onChain = chain.indexOf(a) >= 0 && chain.indexOf(b) === chain.indexOf(a) + 1;
        ctx.strokeStyle = onChain ? 'rgba(244, 63, 94, 0.85)' : 'rgba(167, 139, 250, 0.35)';
        ctx.lineWidth = onChain ? 4 : 2;
        ctx.beginPath();
        ctx.moveTo(px(nodes[a]), py(nodes[a]));
        ctx.lineTo(px(nodes[b]), py(nodes[b]));
        ctx.stroke();
      }
      nodes.forEach((n, i) => {
        const isHot = i === hot;
        ctx.fillStyle = isHot ? '#f43f5e' : chain.indexOf(i) >= 0 ? '#c084fc' : '#4c1d95';
        ctx.beginPath();
        ctx.arc(px(n), py(n), isHot ? 20 : 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ede9fe';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#ede9fe';
        ctx.font = 'bold 15px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(n[2], px(n), py(n) + 34);
        ctx.textAlign = 'left';
      });
    }

    // 3) Exposure heat map + IOC counters
    {
      const x = panelW * 2;
      header(x, 'EXPOSURE HEATMAP', '#22d3ee');
      const rand = rng(97 + tick);
      const cols = 10, rows = 5, cell = (panelW - 60) / cols;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const v = rand();
          ctx.fillStyle = v > 0.86 ? '#f43f5e' : v > 0.66 ? '#fb923c' : v > 0.4 ? '#7c3aed' : '#1e1b4b';
          ctx.fillRect(x + 30 + c * cell, 66 + r * cell, cell - 4, cell - 4);
        }
      }
      const stats = [['IOCs today', 1284 + tick * 7], ['Open hypotheses', 23 + (tick % 4)], ['Patched (24h)', 41 + (tick % 6)]];
      stats.forEach(([label, val], i) => {
        const y = 66 + rows * cell + 34 + i * 40;
        ctx.fillStyle = '#a5b4fc';
        ctx.font = '18px monospace';
        ctx.fillText(label, x + 30, y);
        ctx.fillStyle = '#ede9fe';
        ctx.font = 'bold 24px monospace';
        ctx.textAlign = 'right';
        ctx.fillText(String(val), x + panelW - 30, y);
        ctx.textAlign = 'left';
      });
    }
  }

  /** Small monitor screens for the research bench (three shared variants). */
  function drawMonitor(variant) {
    const c = makeCanvas(512, 200);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#07050f';
    ctx.fillRect(0, 0, 512, 200);
    ctx.font = '14px monospace';
    ctx.textBaseline = 'top';
    const rand = rng(11 + variant * 31);
    if (variant === 0) {
      // Disassembly / hex view
      ctx.fillStyle = '#c084fc';
      ctx.fillText('ghidra :: sample_7f3a.bin  —  fn_00401a20', 12, 8);
      for (let r = 0; r < 9; r++) {
        ctx.fillStyle = '#64748b';
        ctx.fillText((0x401a20 + r * 16).toString(16), 12, 32 + r * 18);
        ctx.fillStyle = r === 4 ? '#f43f5e' : '#a5b4fc';
        const bytes = Array.from({ length: 8 }, () => Math.floor(rand() * 256).toString(16).padStart(2, '0')).join(' ');
        ctx.fillText(bytes, 96, 32 + r * 18);
        ctx.fillStyle = '#e9d5ff';
        ctx.fillText(['mov', 'push', 'call', 'xor', 'jmp', 'lea', 'cmp', 'jne', 'ret'][r], 340, 32 + r * 18);
      }
    } else if (variant === 1) {
      // OSINT relationship graph
      ctx.fillStyle = '#22d3ee';
      ctx.fillText('osint :: actor cluster APT-SEAGRASS', 12, 8);
      const pts = Array.from({ length: 14 }, () => [30 + rand() * 450, 40 + rand() * 145]);
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.4)';
      pts.forEach((p, i) => {
        const q = pts[(i * 5 + 3) % pts.length];
        ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke();
      });
      pts.forEach((p, i) => {
        ctx.fillStyle = i === 0 ? '#f43f5e' : i % 3 ? '#a855f7' : '#22d3ee';
        ctx.beginPath(); ctx.arc(p[0], p[1], i === 0 ? 8 : 5, 0, Math.PI * 2); ctx.fill();
      });
    } else {
      // Patch diff
      ctx.fillStyle = '#facc15';
      ctx.fillText('diff :: CVE-2026-42003 template sandbox', 12, 8);
      const lines = ['- render(tpl, ctx)', '+ render(tpl, freeze(ctx))', '  if (expr.isCall()) {', '-   eval(expr.src)', '+   throw new SandboxError()', '  }', '+ audit.log(tpl.id)'];
      lines.forEach((l, i) => {
        ctx.fillStyle = l[0] === '-' ? '#f87171' : l[0] === '+' ? '#4ade80' : '#cbd5e1';
        ctx.fillText(l, 16, 34 + i * 22);
      });
    }
    return c;
  }

  /** Threat-model whiteboard (STRIDE columns with sticky notes). */
  function drawWhiteboard() {
    const c = makeCanvas(512, 288);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 512, 288);
    ctx.fillStyle = '#4c1d95';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('THREAT MODEL · payments-api v4', 16, 32);
    const cols = ['S', 'T', 'R', 'I', 'D', 'E'];
    const colW = 80;
    ctx.strokeStyle = '#c4b5fd';
    ctx.lineWidth = 2;
    cols.forEach((label, i) => {
      const x = 16 + i * colW;
      ctx.strokeRect(x, 48, colW - 6, 224);
      ctx.fillStyle = '#6d28d9';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText(label, x + colW / 2 - 10, 74);
    });
    const rand = rng(5);
    const notes = ['#fde68a', '#fbcfe8', '#bbf7d0', '#bfdbfe', '#fecaca'];
    for (let i = 0; i < 14; i++) {
      const col = i % 6;
      const row = Math.floor(i / 6);
      ctx.fillStyle = notes[Math.floor(rand() * notes.length)];
      const x = 22 + col * colW + rand() * 6;
      const y = 92 + row * 62 + rand() * 8;
      ctx.fillRect(x, y, 60, 48);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
      ctx.fillRect(x + 6, y + 12, 44, 3);
      ctx.fillRect(x + 6, y + 22, 36, 3);
      ctx.fillRect(x + 6, y + 32, 40, 3);
    }
    return c;
  }

  /* ---------- builder ---------- */

  window.buildResearchLab = function buildResearchLab(ctx) {
    const { THREE, parent, mats, helpers } = ctx;
    const { createStilt, createPavilionCanopy, createDepartmentSign, createErgonomicTaskChair, createDesktopMonitor } = helpers;
    const Y = LAB.y;

    const lab = new THREE.Group();
    lab.name = 'zone-c-research-lab';

    // Shared materials (one instance each; many meshes reuse them)
    const m = {
      deckInlay: new THREE.MeshStandardMaterial({ color: 0x2e1065, roughness: 0.6 }),
      wallBody: new THREE.MeshStandardMaterial({ color: 0x0b1020, roughness: 0.55, metalness: 0.3 }),
      ledPurple: new THREE.MeshStandardMaterial({ color: PURPLE, emissive: PURPLE, emissiveIntensity: 1.1 }),
      ledCyan: new THREE.MeshStandardMaterial({ color: CYAN, emissive: CYAN, emissiveIntensity: 0.9 }),
      benchTop: new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.35 }),
      benchEdge: new THREE.MeshStandardMaterial({ color: 0x3b0764, roughness: 0.4 }),
      fin: new THREE.MeshStandardMaterial({ color: LILAC, transparent: true, opacity: 0.28, roughness: 0.1 }),
      keyboard: new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.6 }),
      tableTop: new THREE.MeshStandardMaterial({ color: 0x1e1b4b, roughness: 0.25, metalness: 0.4 }),
      beam: new THREE.MeshBasicMaterial({ color: PURPLE, transparent: true, opacity: 0.09, depthWrite: false, side: THREE.DoubleSide }),
      sofaBase: new THREE.MeshStandardMaterial({ color: 0x312e81, roughness: 0.9 }),
      sofaCushion: new THREE.MeshStandardMaterial({ color: 0x6d28d9, roughness: 0.95 }),
      pillow: new THREE.MeshStandardMaterial({ color: LILAC, roughness: 0.95 }),
      rug: new THREE.MeshStandardMaterial({ color: 0x3b0764, roughness: 1.0 }),
      shelf: new THREE.MeshStandardMaterial({ color: 0x4a2c16, roughness: 0.75 }),
      lampShade: new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfde68a, emissiveIntensity: 0.9 }),
      leaf: new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.8 }),
      pot: new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.5, metalness: 0.2 })
    };

    const add = (mesh, x, y, z, opts = {}) => {
      mesh.position.set(x, y, z);
      if (opts.rotY) mesh.rotation.y = opts.rotY;
      if (opts.shadow) { mesh.castShadow = true; mesh.receiveShadow = true; }
      lab.add(mesh);
      return mesh;
    };
    const box = (w, h, d, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);

    /* 1. Deck, stilts, canopy */
    add(box(12, 0.8, 12, mats.teak), LAB.cx, 2.4, LAB.cz, { shadow: true });
    // Violet composite runner guiding visitors from the entrance to the synthesis table
    add(box(1.4, 0.02, 5.2, m.deckInlay), 25.4, Y + 0.011, -10.9);
    // Starts where the north-south piece ends (x 26.1) - overlapping coplanar pieces z-fight (flicker).
    add(box(3.2, 0.02, 1.4, m.deckInlay), 27.7, Y + 0.011, -13.6);
    [[24.0, -19.5], [29.5, -19.5], [35.0, -19.5], [24.0, -8.5], [29.5, -8.5], [35.0, -8.5]].forEach(([sx, sz]) => {
      lab.add(createStilt(sx, sz, 0, 2.0));
    });
    lab.add(createPavilionCanopy(LAB.cx, LAB.cz, 12, 12, Y, 7.2, PURPLE));

    /* 2. Glass balustrades (north + east fully, south leaves the 2.1 m entrance at x 23.5–26.0) */
    const railGlass = mats.glassRail;
    const rail = (x1, z1, x2, z2) => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      const rotY = Math.atan2(-(z2 - z1), x2 - x1);
      const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
      add(box(len, 0.95, 0.05, railGlass), mx, Y + 0.5, mz, { rotY });
      add(box(len, 0.06, 0.09, mats.steel), mx, Y + 1.0, mz, { rotY });
      add(box(len, 0.02, 0.06, m.ledPurple), mx, Y + 0.04, mz, { rotY });
    };
    rail(23.7, -19.8, 35.3, -19.8);   // north (ocean)
    rail(35.3, -19.8, 35.3, -8.2);    // east
    rail(26.0, -8.2, 35.3, -8.2);     // south, entrance gap to the west
    rail(23.7, -19.8, 23.7, -18.6);   // west, north of the intel wall
    rail(23.7, -9.4, 23.7, -8.6);     // west, south of the intel wall

    /* 3. Threat-intel wall (west edge, facing east) */
    const wallLen = 8.8, wallH = 3.15;
    add(box(0.28, wallH, wallLen, m.wallBody), 24.05, Y + wallH / 2, -14.0, { shadow: true });
    // Laid out in 2304x512 units, rendered at 2/3 resolution (1536x341): ~2.7 MB less GPU + canvas memory.
    const INTEL_W = 2304, INTEL_H = 512, INTEL_SCALE = 2 / 3;
    const intelCanvas = makeCanvas(Math.round(INTEL_W * INTEL_SCALE), Math.round(INTEL_H * INTEL_SCALE));
    const intelCtx = intelCanvas.getContext('2d');
    intelCtx.setTransform(INTEL_SCALE, 0, 0, INTEL_SCALE, 0, 0);
    let intelTick = 0;
    drawIntelWall(intelCtx, INTEL_W, INTEL_H, intelTick);
    const intelTex = new THREE.CanvasTexture(intelCanvas);
    intelTex.anisotropy = 4;
    const intelScreen = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 1.87), new THREE.MeshBasicMaterial({ map: intelTex }));
    add(intelScreen, 24.205, Y + 1.98, -14.0, { rotY: Math.PI / 2 });
    // Ledge + LED strip under the displays, top cap
    add(box(0.5, 0.06, wallLen, mats.steel), 24.4, Y + 0.95, -14.0);
    add(box(0.03, 0.04, wallLen - 0.2, m.ledPurple), 24.66, Y + 0.93, -14.0);
    add(box(0.34, 0.08, wallLen + 0.1, m.ledPurple), 24.05, Y + wallH + 0.04, -14.0);
    // Outer (boardroom-facing) side: vertical teak slats, matching the boardroom's screen walls
    for (let z = -18.2; z <= -9.8; z += 0.42) add(box(0.06, wallH - 0.2, 0.2, mats.teak), 23.88, Y + wallH / 2, z);

    /* 4. Ocean-view research bench: hot desks ws-res-lab-1..4 */
    const benchZ = -18.75, benchTopY = Y + 0.75;
    // Campus desk standard: 2.4 m footprint per station (tests/campus_environment_quality_clearance)
    add(box(9.4, 0.06, 0.9, m.benchTop), 29.6, benchTopY, benchZ, { shadow: true });
    add(box(9.4, 0.05, 0.04, m.benchEdge), 29.6, benchTopY - 0.02, benchZ + 0.47);
    [25.0, 29.6, 34.2].forEach(lx => add(box(0.08, 0.72, 0.8, mats.steel), lx, Y + 0.36, benchZ));
    const monitorTextures = [0, 1, 2].map(v => new THREE.CanvasTexture(drawMonitor(v)));
    const deskXs = [26.0, 28.4, 30.8, 33.2];
    deskXs.forEach((dx, i) => {
      const wide = i === 0;
      const mon = createDesktopMonitor(wide ? 1.0 : 0.62, wide ? 0.38 : 0.36, monitorTextures[i % 3], PURPLE);
      mon.position.set(dx, benchTopY + 0.03, -19.0);
      lab.add(mon);
      if (!wide) {
        const mon2 = createDesktopMonitor(0.62, 0.36, monitorTextures[(i + 1) % 3], PURPLE);
        mon2.position.set(dx + 0.36, benchTopY + 0.03, -18.95);
        mon2.rotation.y = -0.35;
        mon.position.x = dx - 0.3;
        mon.rotation.y = 0.2;
        lab.add(mon2);
      }
      add(box(0.46, 0.02, 0.16, m.keyboard), dx, benchTopY + 0.04, -18.5);
      // Chair faces north (the sitter looks at the monitors and the ocean beyond)
      lab.add(createErgonomicTaskChair(dx, Y, -17.8, Math.PI, PURPLE));
      if (i < deskXs.length - 1) add(box(0.04, 0.42, 0.7, m.fin), dx + 1.2, benchTopY + 0.24, benchZ);
    });

    /* 5. Hexagonal synthesis table + knowledge-graph hologram */
    const tableTopY = Y + 0.94;
    add(new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.12, 6), m.tableTop), LAB.cx, tableTopY, LAB.cz, { shadow: true });
    add(new THREE.Mesh(new THREE.CylinderGeometry(1.53, 1.53, 0.03, 6), m.ledPurple), LAB.cx, tableTopY - 0.075, LAB.cz);
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.45, 0.88, 8), mats.steel), LAB.cx, Y + 0.44, LAB.cz);
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.08, 16), m.ledCyan), LAB.cx, tableTopY + 0.1, LAB.cz);
    // Projection beam (open cone, additive-looking, no depth writes)
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.2, 0.85, 24, 1, true), m.beam), LAB.cx, tableTopY + 0.56, LAB.cz);

    const holo = new THREE.Group();
    holo.position.set(LAB.cx, tableTopY + 1.25, LAB.cz);
    const nodeGeo = new THREE.IcosahedronGeometry(1, 0);
    const nodeMats = [
      new THREE.MeshBasicMaterial({ color: 0xe9d5ff }),
      new THREE.MeshBasicMaterial({ color: CYAN }),
      new THREE.MeshBasicMaterial({ color: 0xf472b6 })
    ];
    const nodeCount = 22;
    const nodePos = [];
    const nodes = [];
    for (let i = 0; i < nodeCount; i++) {
      // Fibonacci sphere: even spread, deterministic
      const yN = 1 - (i / (nodeCount - 1)) * 2;
      const r = Math.sqrt(1 - yN * yN);
      const th = i * 2.39996;
      const p = new THREE.Vector3(Math.cos(th) * r * 0.78, yN * 0.62, Math.sin(th) * r * 0.78);
      nodePos.push(p);
      const node = new THREE.Mesh(nodeGeo, nodeMats[i % 7 === 0 ? 2 : i % 3 === 0 ? 1 : 0]);
      const s = i % 7 === 0 ? 0.085 : 0.05;
      node.scale.setScalar(s);
      node.userData.baseScale = s;
      node.position.copy(p);
      holo.add(node);
      nodes.push(node);
    }
    const linkPts = [];
    nodePos.forEach((p, i) => {
      // connect each node to its two nearest neighbours
      const nearest = nodePos
        .map((q, j) => [j, p.distanceToSquared(q)])
        .filter(([j]) => j !== i)
        .sort((a, b) => a[1] - b[1])
        .slice(0, 2);
      nearest.forEach(([j]) => linkPts.push(p, nodePos[j]));
    });
    const links = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(linkPts),
      new THREE.LineBasicMaterial({ color: LILAC, transparent: true, opacity: 0.55 })
    );
    holo.add(links);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.012, 6, 64), m.ledCyan);
    ring.rotation.x = Math.PI / 2;
    holo.add(ring);
    lab.add(holo);

    /* 6. Lounge corner (south-east) */
    add(box(4.2, 0.012, 3.9, m.rug), 33.2, Y + 0.008, -10.55);
    // L-sofa: east run (faces west) + south run (faces north)
    const sofa = (cx, cz, len, alongZ, backSide) => {
      const w = alongZ ? 0.9 : len, d = alongZ ? len : 0.9;
      add(box(w, 0.42, d, m.sofaBase), cx, Y + 0.21, cz, { shadow: true });
      add(box(alongZ ? 0.82 : len - 0.1, 0.12, alongZ ? len - 0.1 : 0.82, m.sofaCushion), cx, Y + 0.48, cz);
      const bx = alongZ ? cx + backSide * 0.36 : cx;
      const bz = alongZ ? cz : cz + backSide * 0.36;
      add(box(alongZ ? 0.18 : len, 0.55, alongZ ? len : 0.18, m.sofaBase), bx, Y + 0.7, bz, { shadow: true });
    };
    sofa(34.7, -10.75, 3.9, true, 1);    // east run, back against the east rail
    sofa(32.55, -8.85, 3.3, false, 1);   // south run, back against the south rail
    [[34.45, -12.0], [34.45, -10.0], [32.0, -9.1]].forEach(([px, pz]) => add(box(0.36, 0.3, 0.12, m.pillow), px, Y + 0.68, pz, { rotY: px > 34 ? Math.PI / 2 : 0 }));
    // Coffee table with a glowing tablet
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.05, 6), m.tableTop), 33.0, Y + 0.42, -10.8, { shadow: true });
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.4, 8), mats.steel), 33.0, Y + 0.2, -10.8);
    add(box(0.3, 0.012, 0.22, m.ledCyan), 32.85, Y + 0.452, -10.75, { rotY: 0.4 });
    // Bookshelf on the east edge (north of the sofa), books as ONE instanced mesh
    const shelfX = 35.0, shelfZ = -15.1, shelfLen = 3.6, shelfH = 2.1;
    add(box(0.42, shelfH, shelfLen, m.shelf), shelfX, Y + shelfH / 2, shelfZ, { shadow: true });
    const bookRand = rng(42);
    const bookColors = [0x7c3aed, 0xa855f7, 0x1d4ed8, 0x0f766e, 0xb91c1c, 0xe2e8f0, 0xf59e0b];
    const books = [];
    for (let row = 0; row < 5; row++) {
      let z = shelfZ - shelfLen / 2 + 0.12;
      while (z < shelfZ + shelfLen / 2 - 0.15) {
        const t = 0.05 + bookRand() * 0.05;
        const h = 0.24 + bookRand() * 0.12;
        books.push({ z: z + t / 2, y: Y + 0.12 + row * 0.4 + h / 2, t, h, c: bookColors[Math.floor(bookRand() * bookColors.length)] });
        z += t + 0.01 + (bookRand() > 0.9 ? 0.12 : 0);
      }
    }
    const bookMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.8 }), books.length);
    const mtx = new THREE.Matrix4();
    const col = new THREE.Color();
    books.forEach((b, i) => {
      mtx.compose(new THREE.Vector3(shelfX - 0.22, b.y, b.z), new THREE.Quaternion(), new THREE.Vector3(0.3, b.h, b.t));
      bookMesh.setMatrixAt(i, mtx);
      bookMesh.setColorAt(i, col.setHex(b.c));
    });
    bookMesh.instanceMatrix.needsUpdate = true;
    if (bookMesh.instanceColor) bookMesh.instanceColor.needsUpdate = true;
    lab.add(bookMesh);
    // Reading lamp
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.55, 8), mats.steel), 34.75, Y + 0.78, -12.95);
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.26, 16, 1, true), m.lampShade), 34.75, Y + 1.62, -12.95);

    /* 7. Threat-model whiteboard beside the entrance (faces north, into the lab) */
    const wbTex = new THREE.CanvasTexture(drawWhiteboard());
    // Double-sided: readable from inside the lab and from the garden-walkway approach
    const wbMat = new THREE.MeshBasicMaterial({ map: wbTex });
    add(new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.24), wbMat), 29.7, Y + 1.55, -8.58, { rotY: Math.PI });
    add(new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.24), wbMat), 29.7, Y + 1.55, -8.50);
    add(box(2.3, 1.34, 0.04, mats.steel), 29.7, Y + 1.55, -8.54);
    [28.6, 30.8].forEach(lx => add(box(0.05, 1.0, 0.05, mats.steel), lx, Y + 0.5, -8.54));

    /* 8. Planters */
    const planter = (px, pz) => {
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.26, 0.6, 12), m.pot), px, Y + 0.3, pz, { shadow: true });
      const leaves = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.25, 7), m.leaf);
      add(leaves, px, Y + 1.2, pz, { shadow: true });
    };
    planter(34.85, -19.25);
    planter(24.55, -9.85);
    planter(34.85, -17.35);

    /* 9. Signage + light */
    // Hung from the south canopy beam above the entrance, clear of the SW post (x 23.9)
    const sign = createDepartmentSign('ZONE C // THREAT INTEL LAB', 26.2, 6.55, -8.25, '#a855f7', '#e9d5ff');
    lab.add(sign);
    const light = new THREE.PointLight(PURPLE, 1.4, 16);
    light.position.set(LAB.cx, 6.2, LAB.cz);
    lab.add(light);

    parent.add(lab);

    /* Animator: hologram spin + node pulse every frame (cheap), wall redraw every 4 s when nearby. */
    let nextWallRedraw = 4;
    const tmp = new THREE.Vector3();
    return {
      group: lab,
      bounds: LAB,
      animate(time, camera) {
        holo.rotation.y = time * 0.25;
        ring.rotation.z = -time * 0.4;
        for (let i = 0; i < nodes.length; i += 3) {
          const n = nodes[i];
          n.scale.setScalar(n.userData.baseScale * (1 + 0.35 * Math.sin(time * 2.2 + i)));
        }
        if (time >= nextWallRedraw) {
          nextWallRedraw = time + 4;
          if (!camera || camera.position.distanceTo(tmp.set(LAB.cx, Y, LAB.cz)) < 45) {
            intelTick++;
            drawIntelWall(intelCtx, INTEL_W, INTEL_H, intelTick);
            intelTex.needsUpdate = true;
          }
        }
      }
    };
  };
})();
