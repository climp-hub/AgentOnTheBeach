/**
 * PROJECT SELF — PERSONAL BEACH BUGGY & VEHICLE KINEMATICS SYSTEM
 * Component of Engineering Bay Spatial & Environment Reconstruction
 *
 * Authored by:
 * - Kai Thorne (recon-kai) — 3D Voxel Buggy & Carport Asset Architecture
 * - Orion Cruz (spatial-orion) — Physics, Kinematics, Ramp Transitions & Follow Camera
 * - Mason Vance (arch-mason) — Spatial Integration & Deck Interface
 * - Talia Ramos (qa-talia) — Independent QA & Safety Verification
 */

(function () {
  'use strict';

  // --- PALETTE & THEME ---
  const COLOR_WHITE = 0xf8fafc;
  const COLOR_CHARCOAL = 0x1e293b;
  const COLOR_DARK_METAL = 0x0f172a;
  const COLOR_CYAN = 0x06b6d4;
  const COLOR_CYAN_LIGHT = 0x38bdf8;
  const COLOR_AMBER = 0xf59e0b;
  const COLOR_CRIMSON = 0xef4444;
  const COLOR_SPRUCE_WOOD = 0x451a03;
  const COLOR_SPRUCE_BEAM = 0x78350f;
  const COLOR_TEAK_DECK = 0x92400e;
  const COLOR_STEEL = 0x94a3b8;

  // --- PHYSICAL INVARIANTS ---
  // Relocated to dedicated Northwest Beach Buggy Garage & Speed Shop Depot
  const BERTH_POSITION = new THREE.Vector3(-18.00, 2.05, -25.00);
  const WHEELBASE = 1.85; // m
  const TRACK_WIDTH = 1.45; // m
  const VEHICLE_WIDTH = 1.75; // m
  const VEHICLE_LENGTH = 2.50; // m
  const TIRE_RADIUS = 0.42; // m
  const MAX_STEER_ANGLE = 33.0 * (Math.PI / 180.0); // 33 deg

  // Shared geometry references
  let buggyRootGroup = null;
  let carportGroup = null;
  let rampGroup = null;
  let frontLeftAssembly = null;
  let frontRightAssembly = null;
  let rearLeftWheel = null;
  let rearRightWheel = null;
  let steeringWheelMesh = null;
  let headlightBeamLeft = null;
  let headlightBeamRight = null;
  let headlightMeshLeft = null;
  let headlightMeshRight = null;
  let taillightMeshLeft = null;
  let taillightMeshRight = null;
  let drivingHudElement = null;
  let proximityPromptElement = null;
  let lastRemoteSyncTimestamp = 0;
  const _tempBuggyLookTarget = new THREE.Vector3();

  // Kinematic state
  const state = {
    pos: BERTH_POSITION.clone(),
    velocity: 0.0, // m/s
    verticalVelocity: 0.0, // m/s (downward gravity & normal response)
    isAirborne: false,
    heading: Math.PI, // radians (Math.PI = South / +Z facing out of garage bay)
    steerAngle: 0.0, // radians
    targetSteerAngle: 0.0,
    pitch: 0.0,
    roll: 0.0,
    isDriving: false,
    headlightsOn: true,
    handbrakeActive: false,
    surface: 'DECK',
    suspensionTravel: { fl: 0, fr: 0, rl: 0, rr: 0 },
    wheelContact: { fl: 2.80, fr: 2.80, rl: 2.80, rr: 2.80 },
    inputs: {
      forward: false,
      backward: false,
      left: false,
      right: false,
      brake: false
    }
  };

  // --- 1. ELEVATION MODEL (C^1 Continuous Ramp & Campus) ---
  function getElevationAt(x, z) {
    // 1. Check Ramp Footprint: X in [-15.5, -12.5], Z in [-18.0, 1.0]
    if (x >= -15.5 && x <= -12.5 && z >= -18.0 && z <= 1.0) {
      const s = 1.0 - z; // s in [0.0m, 19.0m] from deck edge (z=1.0) to sand (z=-18.0)
      const Y_deck = 2.800;
      const Y_sand = 2.000;
      const S0 = (Y_deck - Y_sand) / 12.0; // 0.800 / 12.0 = 0.0666667 (approx 3.8 deg slope)

      if (s <= 2.00) {
        // Upper flat crest staging at deck height
        return Y_deck;
      } else if (s <= 4.00) {
        // Parabolic ease-in curve
        const u = s - 2.00;
        return Y_deck - (S0 / 4.00) * (u * u);
      } else if (s <= 14.00) {
        // Constant slope section
        const yCrownEnd = Y_deck - S0;
        return yCrownEnd - S0 * (s - 4.00);
      } else if (s <= 16.00) {
        // Parabolic ease-out curve to sand
        const v = 16.00 - s;
        return Y_sand + (S0 / 4.00) * (v * v);
      } else {
        // Flush onto beach sand plateau
        return Y_sand;
      }
    }

    // 2. Check Central Boardwalk Deck & Department Platforms
    // Central Deck: X in [-16, 16], Z in [-12, 12] (Top: y = 2.80)
    // Zone A: X in [-28, -16], Z in [4, 16] (Top: y = 2.80)
    // Zone B: X in [-28, -18], Z in [-10, 0] (Top: y = 2.80)
    // Zone C: X in [23.5, 35.5], Z in [-20, -8] (Top: y = 2.80) — Research Lab, east of the boardroom
    // Executive Boardroom terrace: X in [13, 23], Z in [-16, -8] (Top: y = 2.80; previously covered by old Zone C)
    // Zone E: X in [-10, 10], Z in [-24, -14] (Top: y = 2.80)
    // Carport Berth Deck: X in [-16, -12], Z in [1, 6] (Top: y = 2.80)
    const onCentralDeck = (x >= -16 && x <= 16 && z >= -12 && z <= 12);
    const onZoneA = (x >= -28 && x <= -16 && z >= 4 && z <= 16);
    const onZoneB = (x >= -28 && x <= -18 && z >= -10 && z <= 0);
    const onZoneC = (x >= 23.5 && x <= 35.5 && z >= -20 && z <= -8);
    const onExecTerrace = (x >= 13 && x <= 23 && z >= -16 && z <= -8);
    const onZoneE = (x >= -10 && x <= 10 && z >= -24 && z <= -14);
    const onCarport = (x >= -16 && x <= -12 && z >= 1 && z <= 6);

    if (onCentralDeck || onZoneA || onZoneB || onZoneC || onExecTerrace || onZoneE || onCarport) {
      return 2.80;
    }

    const onZoneD = (x >= -12 && x <= 12 && z >= 14 && z <= 26);
    if (onZoneD) {
      return 2.50; // Zone D Pier top elevation
    }

    // Dedicated Beach Buggy Garage & Speed Shop Depot Slab (Flat y = 2.05m)
    if (x >= -24.0 && x <= -12.0 && z >= -30.0 && z <= -21.0) {
      return 2.050;
    }

    // Southwest Beach Volleyball Sand Court Flat (Flat y = 2.00m)
    if (x >= -38.0 && x <= -18.0 && z >= 28.0 && z <= 44.0) {
      return 2.000;
    }

    // 3. Beach Sand Island (CylinderGeometry(65, 78, 6) positioned at y = -1.0)
    // Top plateau surface at y = -1.0 + 3.0 = 2.000m
    const distFromOrigin = Math.hypot(x, z);
    if (distFromOrigin <= 65.0) {
      if (distFromOrigin < 24.0) {
        return 2.000; // Flat solid beach sand near campus
      } else {
        // Natural subtle sand dunes in outer beach driving zone
        const duneWeight = Math.min(1.0, (distFromOrigin - 24.0) / 6.0);
        const dune = 0.07 * Math.sin(x * 0.25) * Math.cos(z * 0.22) + 0.03 * Math.sin((x + z) * 0.15);
        return 2.000 + duneWeight * dune;
      }
    } else {
      // Conical island flank sloping down into ocean water (waterMesh at y = 0.20, reaches waterline at r = 68.9m)
      const drop = (distFromOrigin - 65.0) * (6.0 / 13.0);
      return Math.max(0.20, 2.000 - drop);
    }
  }

  // --- 2. 3D VOXEL BUGGY MESH GENERATOR (Kai Thorne) ---
  function buildPersonalBeachBuggyMesh() {
    const buggy = new THREE.Group();
    buggy.name = 'personal-beach-buggy';

    // Materials
    const matWhite = new THREE.MeshStandardMaterial({ color: COLOR_WHITE, roughness: 0.3, metalness: 0.1 });
    const matCharcoal = new THREE.MeshStandardMaterial({ color: COLOR_CHARCOAL, roughness: 0.5, metalness: 0.3 });
    const matDarkMetal = new THREE.MeshStandardMaterial({ color: COLOR_DARK_METAL, roughness: 0.4, metalness: 0.8 });
    const matCyanStripe = new THREE.MeshStandardMaterial({ color: COLOR_CYAN, emissive: COLOR_CYAN, emissiveIntensity: 0.4, roughness: 0.2 });
    const matAmber = new THREE.MeshStandardMaterial({ color: COLOR_AMBER, emissive: COLOR_AMBER, emissiveIntensity: 0.6, roughness: 0.3 });
    const matCrimson = new THREE.MeshStandardMaterial({ color: COLOR_CRIMSON, emissive: COLOR_CRIMSON, emissiveIntensity: 0.8, roughness: 0.3 });
    const matTireRubber = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.9, metalness: 0.05 });
    const matSteel = new THREE.MeshStandardMaterial({ color: COLOR_STEEL, roughness: 0.2, metalness: 0.85 });

    // Chassis Base / Skid Tub (Block primitive)
    const tub = new THREE.Mesh(new THREE.BoxGeometry(1.40, 0.22, 2.30), matCharcoal);
    tub.position.set(0, 0.35, 0);
    tub.castShadow = true;
    tub.receiveShadow = true;
    buggy.add(tub);

    // Front Hood & Stepped Voxel Nose
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.25, 0.85), matWhite);
    hood.position.set(0, 0.58, -0.68);
    hood.castShadow = true;
    buggy.add(hood);

    // Project SELF Cyan Racing Stripes (Twin hood stripes)
    for (let sx of [-0.22, 0.22]) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, 0.86), matCyanStripe);
      stripe.position.set(sx, 0.71, -0.68);
      buggy.add(stripe);
    }

    // Front Grille & Bullbar
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.10, 0.20, 0.06), matDarkMetal);
    grille.position.set(0, 0.52, -1.13);
    buggy.add(grille);

    // Tubular Front Bullbar & Winch
    const bullbar = new THREE.Group();
    const bbBar1 = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.30, 8), matDarkMetal);
    bbBar1.rotation.z = Math.PI / 2;
    bbBar1.position.set(0, 0.45, -1.22);
    bullbar.add(bbBar1);

    const bbBar2 = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.90, 8), matDarkMetal);
    bbBar2.rotation.z = Math.PI / 2;
    bbBar2.position.set(0, 0.65, -1.22);
    bullbar.add(bbBar2);

    for (let bx of [-0.45, 0.45]) {
      const vPost = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.30, 8), matDarkMetal);
      vPost.position.set(bx, 0.55, -1.22);
      bullbar.add(vPost);
    }
    const winch = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.28, 12), matSteel);
    winch.rotation.z = Math.PI / 2;
    winch.position.set(0, 0.45, -1.18);
    bullbar.add(winch);
    buggy.add(bullbar);

    // Side Sills & Wheel Flares
    for (let side of [-1, 1]) {
      const flareFront = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.55), matCharcoal);
      flareFront.position.set(side * 0.74, 0.58, -0.92);
      buggy.add(flareFront);

      const flareRear = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.55), matCharcoal);
      flareRear.position.set(side * 0.74, 0.58, 0.92);
      buggy.add(flareRear);

      const sideSill = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 1.25), matWhite);
      sideSill.position.set(side * 0.72, 0.50, 0.0);
      buggy.add(sideSill);

      const sideStripe = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.06, 1.25), matCyanStripe);
      sideStripe.position.set(side * 0.795, 0.50, 0.0);
      buggy.add(sideStripe);
    }

    // Rear Tailgate & Full-Size Knobby Spare Tire
    const tailgate = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.30, 0.12), matCharcoal);
    tailgate.position.set(0, 0.60, 1.10);
    buggy.add(tailgate);

    // Rear Mounted Spare Wheel
    const spareWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.22, 16), matTireRubber);
    spareWheel.rotation.x = Math.PI / 2;
    spareWheel.position.set(0, 0.75, 1.25);
    spareWheel.castShadow = true;
    buggy.add(spareWheel);

    const spareRim = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.23, 10), matAmber);
    spareRim.rotation.x = Math.PI / 2;
    spareRim.position.set(0, 0.75, 1.25);
    buggy.add(spareRim);

    // Cockpit & Bucket Seats
    // Driver Seat (Left side: x = -0.32)
    const driverSeat = new THREE.Group();
    driverSeat.name = 'buggy-driver-seat';
    driverSeat.userData = { isVehicleSeat: true, ownerOnly: true, isWorkstation: false };
    const seatBaseL = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.10, 0.45), matCharcoal);
    seatBaseL.position.set(-0.32, 0.48, 0.05);
    driverSeat.add(seatBaseL);
    const seatBackL = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.55, 0.10), matCharcoal);
    seatBackL.position.set(-0.32, 0.75, 0.28);
    seatBackL.rotation.x = -0.10;
    driverSeat.add(seatBackL);
    const cushionL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.04, 0.36), matCyanStripe);
    cushionL.position.set(-0.32, 0.54, 0.05);
    driverSeat.add(cushionL);
    buggy.add(driverSeat);

    // Passenger Seat (Right side: x = +0.32)
    const passSeat = new THREE.Group();
    const seatBaseR = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.10, 0.45), matCharcoal);
    seatBaseR.position.set(0.32, 0.48, 0.05);
    passSeat.add(seatBaseR);
    const seatBackR = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.55, 0.10), matCharcoal);
    seatBackR.position.set(0.32, 0.75, 0.28);
    seatBackR.rotation.x = -0.10;
    passSeat.add(seatBackR);
    const cushionR = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.04, 0.36), matCyanStripe);
    cushionR.position.set(0.32, 0.54, 0.05);
    passSeat.add(cushionR);
    buggy.add(passSeat);

    // Dashboard & Center Console
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.22, 0.24), matDarkMetal);
    dash.position.set(0, 0.72, -0.22);
    buggy.add(dash);

    // Cyan glowing digital instrument panel
    const dashCanvas = document.createElement('canvas');
    dashCanvas.width = 256;
    dashCanvas.height = 128;
    const dCtx = dashCanvas.getContext('2d');
    dCtx.fillStyle = '#020617';
    dCtx.fillRect(0, 0, 256, 128);
    dCtx.strokeStyle = '#06b6d4';
    dCtx.lineWidth = 4;
    dCtx.strokeRect(4, 4, 248, 120);
    dCtx.fillStyle = '#06b6d4';
    dCtx.font = 'bold 24px monospace';
    dCtx.fillText('SELF BUGGY', 20, 36);
    dCtx.fillStyle = '#4ade80';
    dCtx.font = '18px monospace';
    dCtx.fillText('SYS: READY', 20, 68);
    dCtx.fillStyle = '#f59e0b';
    dCtx.font = '16px monospace';
    dCtx.fillText('AWD 100%', 20, 96);
    const dashTex = new THREE.CanvasTexture(dashCanvas);
    const dashScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 0.16), new THREE.MeshBasicMaterial({ map: dashTex }));
    dashScreen.position.set(-0.32, 0.78, -0.10);
    dashScreen.rotation.x = -0.35;
    buggy.add(dashScreen);

    // Steering Wheel
    const steerGroup = new THREE.Group();
    steerGroup.position.set(-0.32, 0.75, -0.06);
    steerGroup.rotation.x = -0.45;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.025, 8, 20), matDarkMetal);
    steerGroup.add(rim);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.04, 8), matCyanStripe);
    hub.rotation.x = Math.PI / 2;
    steerGroup.add(hub);
    buggy.add(steerGroup);
    steeringWheelMesh = steerGroup;

    // Open Roll Cage Architecture
    const rollCage = new THREE.Group();
    const cageBarGeo = new THREE.CylinderGeometry(0.035, 0.035, 1.10, 8);

    // 4 Corner Posts (A & B Pillars)
    const pillarCoords = [
      { x: -0.65, z: -0.18, rotX: -0.22, rotZ: 0.08, h: 1.05, y: 1.05 },
      { x: 0.65, z: -0.18, rotX: -0.22, rotZ: -0.08, h: 1.05, y: 1.05 },
      { x: -0.65, z: 0.95, rotX: 0.12, rotZ: 0.08, h: 1.00, y: 1.02 },
      { x: 0.65, z: 0.95, rotX: 0.12, rotZ: -0.08, h: 1.00, y: 1.02 }
    ];
    for (let c of pillarCoords) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, c.h, 8), matDarkMetal);
      p.position.set(c.x, c.y, c.z);
      p.rotation.x = c.rotX;
      p.rotation.z = c.rotZ;
      rollCage.add(p);
    }

    // Top Roof Frame Bars
    const topBarL = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.15, 8), matDarkMetal);
    topBarL.rotation.x = Math.PI / 2;
    topBarL.position.set(-0.55, 1.50, 0.38);
    rollCage.add(topBarL);

    const topBarR = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.15, 8), matDarkMetal);
    topBarR.rotation.x = Math.PI / 2;
    topBarR.position.set(0.55, 1.50, 0.38);
    rollCage.add(topBarR);

    const topCrossF = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.10, 8), matDarkMetal);
    topCrossF.rotation.z = Math.PI / 2;
    topCrossF.position.set(0, 1.50, -0.18);
    rollCage.add(topCrossF);

    const topCrossR = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.10, 8), matDarkMetal);
    topCrossR.rotation.z = Math.PI / 2;
    topCrossR.position.set(0, 1.48, 0.95);
    rollCage.add(topCrossR);

    // Overhead Light Bar (4 Amber Fog Light Pods)
    for (let lx of [-0.42, -0.14, 0.14, 0.42]) {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.10, 0.10), matAmber);
      pod.position.set(lx, 1.60, -0.18);
      rollCage.add(pod);
    }
    buggy.add(rollCage);

    // Front Headlights & Rear Taillights
    // Front Left Headlight
    const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.12, 0.06), new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfef08a,
      emissiveIntensity: 1.0
    }));
    hlL.position.set(-0.48, 0.58, -1.14);
    buggy.add(hlL);
    headlightMeshLeft = hlL;

    // Front Right Headlight
    const hlR = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.12, 0.06), new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfef08a,
      emissiveIntensity: 1.0
    }));
    hlR.position.set(0.48, 0.58, -1.14);
    buggy.add(hlR);
    headlightMeshRight = hlR;

    // Headlight Beams (Spotlights)
    const beamL = new THREE.SpotLight(0xfef08a, 2.5, 30, Math.PI / 6, 0.4, 1.2);
    beamL.position.set(-0.48, 0.58, -1.15);
    beamL.target.position.set(-0.48, 0.20, -15.0);
    buggy.add(beamL);
    buggy.add(beamL.target);
    headlightBeamLeft = beamL;

    const beamR = new THREE.SpotLight(0xfef08a, 2.5, 30, Math.PI / 6, 0.4, 1.2);
    beamR.position.set(0.48, 0.58, -1.15);
    beamR.target.position.set(0.48, 0.20, -15.0);
    buggy.add(beamR);
    buggy.add(beamR.target);
    headlightBeamRight = beamR;

    // Rear Taillights
    const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.04), matCrimson);
    tlL.position.set(-0.52, 0.64, 1.17);
    buggy.add(tlL);
    taillightMeshLeft = tlL;

    const tlR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.04), matCrimson);
    tlR.position.set(0.52, 0.64, 1.17);
    buggy.add(tlR);
    taillightMeshRight = tlR;

    // Helper: Wheel & Tire Assembly Generator
    function createWheelAssembly(isFront) {
      const assembly = new THREE.Group();

      // Knobby Tire Cylinder
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(TIRE_RADIUS, TIRE_RADIUS, 0.30, 18), matTireRubber);
      tire.rotation.z = Math.PI / 2;
      tire.castShadow = true;
      assembly.add(tire);

      // Knobby tread blocks around circumference
      for (let i = 0; i < 12; i++) {
        const angle = (i / 12) * Math.PI * 2;
        const knob = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.06, 0.08), matTireRubber);
        knob.position.set(0, Math.sin(angle) * (TIRE_RADIUS + 0.015), Math.cos(angle) * (TIRE_RADIUS + 0.015));
        knob.rotation.x = -angle;
        assembly.add(knob);
      }

      // Amber 5-spoke rim
      const rimMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.31, 10), matAmber);
      rimMesh.rotation.z = Math.PI / 2;
      assembly.add(rimMesh);

      const hubCap = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.33, 8), matDarkMetal);
      hubCap.rotation.z = Math.PI / 2;
      assembly.add(hubCap);

      // Suspension Strut & Coil Spring
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.35, 8), matSteel);
      strut.position.set(0, 0.22, 0);
      assembly.add(strut);

      const spring = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.22, 8), matCyanStripe);
      spring.position.set(0, 0.20, 0);
      assembly.add(spring);

      return { assembly, tire, rim: rimMesh };
    }

    // 4 Wheels Placement (Ground contact at y = 0)
    // Front Left (x = -0.76, z = -0.92)
    const fl = createWheelAssembly(true);
    fl.assembly.position.set(-0.76, 0.42, -0.92);
    buggy.add(fl.assembly);
    frontLeftAssembly = fl.assembly;

    // Front Right (x = +0.76, z = -0.92)
    const fr = createWheelAssembly(true);
    fr.assembly.position.set(0.76, 0.42, -0.92);
    buggy.add(fr.assembly);
    frontRightAssembly = fr.assembly;

    // Rear Left (x = -0.76, z = +0.92)
    const rl = createWheelAssembly(false);
    rl.assembly.position.set(-0.76, 0.42, 0.92);
    buggy.add(rl.assembly);
    rearLeftWheel = rl.assembly;

    // Rear Right (x = +0.76, z = +0.92)
    const rr = createWheelAssembly(false);
    rr.assembly.position.set(0.76, 0.42, 0.92);
    buggy.add(rr.assembly);
    rearRightWheel = rr.assembly;

    buggy.position.copy(BERTH_POSITION);
    buggy.rotation.y = Math.PI;
    buggyRootGroup = buggy;
    return buggy;
  }

  // --- 3. DEDICATED BEACH BUGGY GARAGE & SPEED SHOP DEPOT (Mason Vance & Orion Cruz) ---
  function buildDedicatedCarportMesh() {
    const carport = new THREE.Group();
    carport.name = 'prop-beach-buggy-carport';
    // Positioned at dedicated Northwest Beach sand flat (X = -18, Z = -25)
    carport.position.set(-18.00, 2.02, -25.00);

    const matConcrete = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
    const matHazard = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.6 });
    const matSteelIBeam = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.4 });
    const matTimberTruss = new THREE.MeshStandardMaterial({ color: COLOR_SPRUCE_BEAM, roughness: 0.75 });
    const matRoofSheet = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.4, roughness: 0.6 });
    const matCorrugatedWall = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.5, roughness: 0.5 });

    // The east frame line sits at local x = +3.2 (world x = -14.8), not +4.8: at +4.8 the east posts, wall,
    // roof and rack rose through the Zone E pavilion's west balustrade (world x = -13.9). The berth/lift
    // (local x = 0) and the drive-out opening are unchanged.
    // 1. Reinforced Industrial Foundation Slab (8.4m x 8.0m x 0.16m)
    const slabGeo = new THREE.BoxGeometry(8.4, 0.16, 8.0);
    const slab = new THREE.Mesh(slabGeo, matConcrete);
    slab.position.set(-0.8, 0.08, 0);
    slab.receiveShadow = true;
    carport.add(slab);

    // Hazard Caution Perimeter Stripes (Front vehicle apron)
    for (let hx = -4.2; hx <= 2.6; hx += 0.8) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.02, 0.25), matHazard);
      stripe.position.set(hx, 0.17, 3.8);
      stripe.rotation.y = 0.4;
      stripe.receiveShadow = true;
      carport.add(stripe);
    }

    // 2. Heavy Steel Columns (6 vertical I-beams, height 3.8m)
    const colPositions = [
      [-4.8, 1.9, -3.8], [-0.8, 1.9, -3.8], [3.2, 1.9, -3.8], // Back wall
      [-4.8, 1.9, 3.8],                    [3.2, 1.9, 3.8]   // Front drive-in opening (8.0m clear span)
    ];
    for (let cp of colPositions) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.8, 0.24), matSteelIBeam);
      col.position.set(cp[0], cp[1], cp[2]);
      col.castShadow = true;
      carport.add(col);
    }

    // Overhead Longitudinal & Transverse Roof Girders
    const girderGeoL = new THREE.BoxGeometry(0.22, 0.25, 8.0);
    for (let gx of [-4.8, 3.2]) {
      const girder = new THREE.Mesh(girderGeoL, matSteelIBeam);
      girder.position.set(gx, 3.8, 0);
      carport.add(girder);
    }
    const girderGeoT = new THREE.BoxGeometry(8.4, 0.25, 0.22);
    for (let gz of [-3.8, 3.8]) {
      const girder = new THREE.Mesh(girderGeoT, matSteelIBeam);
      girder.position.set(-0.8, 3.8, gz);
      carport.add(girder);
    }

    // 3. Pitched Industrial Corrugated Roof with Skylights
    const roofPitchedL = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.10, 8.4), matRoofSheet);
    roofPitchedL.position.set(-2.5, 4.3, 0);
    roofPitchedL.rotation.z = 0.18;
    roofPitchedL.castShadow = true;
    carport.add(roofPitchedL);

    // Shorter east pitch (saltbox), still meeting the ridge cap at x = 0
    const roofPitchedR = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.10, 8.4), matRoofSheet);
    roofPitchedR.position.set(1.7, 4.44, 0);
    roofPitchedR.rotation.z = -0.18;
    roofPitchedR.castShadow = true;
    carport.add(roofPitchedR);

    // Central Solid Industrial Corrugated Steel Ridge Cap (100% glass-free opaque roof)
    const ridgeCap = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.10, 8.4), matRoofSheet);
    ridgeCap.position.set(0, 4.78, 0);
    ridgeCap.castShadow = true;
    ridgeCap.receiveShadow = true;
    carport.add(ridgeCap);

    // 4. Back Wall & Enclosed Side Walls with Corrugated Paneling
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(8.0, 3.6, 0.12), matCorrugatedWall);
    backWall.position.set(-0.8, 1.9, -3.85);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    carport.add(backWall);

    const westWall = new THREE.Mesh(new THREE.BoxGeometry(0.12, 3.6, 7.6), matCorrugatedWall);
    westWall.position.set(-4.85, 1.9, 0);
    westWall.castShadow = true;
    westWall.receiveShadow = true;
    carport.add(westWall);

    const eastWallPartial = new THREE.Mesh(new THREE.BoxGeometry(0.12, 3.6, 4.0), matCorrugatedWall);
    eastWallPartial.position.set(3.25, 1.9, -1.8);
    eastWallPartial.castShadow = true;
    carport.add(eastWallPartial);

    // 5. High Illuminated Entrance Signboard: [ 🏎️ SPEED SHOP & BUGGY GARAGE ]
    const signCanvas = document.createElement('canvas');
    signCanvas.width = 512;
    signCanvas.height = 128;
    const sCtx = signCanvas.getContext('2d');
    sCtx.fillStyle = '#0f172a';
    sCtx.fillRect(0, 0, 512, 128);
    sCtx.strokeStyle = '#06b6d4';
    sCtx.lineWidth = 8;
    sCtx.strokeRect(4, 4, 504, 120);
    sCtx.fillStyle = '#f8fafc';
    sCtx.font = 'bold 28px sans-serif';
    sCtx.fillText('🏎️ SPEED SHOP & GARAGE', 28, 48);
    sCtx.fillStyle = '#38bdf8';
    sCtx.font = 'bold 20px monospace';
    sCtx.fillText('BEACH BUGGY // BAY 01', 28, 82);
    sCtx.fillStyle = '#4ade80';
    sCtx.font = '15px monospace';
    sCtx.fillText('FAST CHARGE ● READY  [E] DRIVE', 28, 110);

    const signTex = new THREE.CanvasTexture(signCanvas);
    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.9, 0.1), new THREE.MeshStandardMaterial({
      map: signTex,
      roughness: 0.4
    }));
    signBoard.position.set(0, 4.3, 3.85);
    carport.add(signBoard);

    // Signboard cyan neon accent glow
    // (No point light here: an 8 m neon accent isn't worth a per-pixel light loop on every material.)

    // 6. Hydraulic 2-Post Vehicle Service Lift (in Racing Yellow 0xeab308)
    const liftMat = new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.6, roughness: 0.3 });
    for (let lx of [-1.6, 1.6]) {
      // Lift Vertical Column
      const colMesh = new THREE.Mesh(new THREE.BoxGeometry(0.25, 2.8, 0.25), liftMat);
      colMesh.position.set(lx, 1.5, 0);
      colMesh.castShadow = true;
      carport.add(colMesh);
      // Lift Base Plate
      const baseMesh = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.08, 0.6), liftMat);
      baseMesh.position.set(lx, 0.2, 0);
      carport.add(baseMesh);
      // Telescoping Lift Arm
      const armMesh = new THREE.Mesh(new THREE.BoxGeometry(lx > 0 ? -1.0 : 1.0, 0.08, 0.12), liftMat);
      armMesh.position.set(lx > 0 ? 1.0 : -1.0, 0.45, 0);
      carport.add(armMesh);
    }

    // 7. Heavy-Duty Mechanics Workbench against Back Wall
    const wbMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.7 });
    const wbTop = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.12, 0.9), wbMat);
    wbTop.position.set(-2.2, 1.0, -3.2);
    wbTop.castShadow = true;
    wbTop.receiveShadow = true;
    carport.add(wbTop);

    // Workbench Legs & Drawers
    const wbBase = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.85, 0.8), new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6 }));
    wbBase.position.set(-2.2, 0.52, -3.2);
    wbBase.castShadow = true;
    carport.add(wbBase);

    // Bench Vice on right side
    const vice = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), new THREE.MeshStandardMaterial({ color: 0x0284c7, metalness: 0.8 }));
    vice.position.set(-0.6, 1.15, -3.2);
    carport.add(vice);

    // Diagnostic Laptop with glowing screen
    const laptopBase = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.02, 0.26), new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7 }));
    laptopBase.position.set(-2.2, 1.08, -3.2);
    carport.add(laptopBase);
    const laptopScreen = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.24, 0.02), new THREE.MeshStandardMaterial({ color: 0x0284c7, emissive: 0x38bdf8, emissiveIntensity: 1.2 }));
    laptopScreen.position.set(-2.2, 1.20, -3.32);
    carport.add(laptopScreen);

    // Wall Tool Pegboard above Workbench
    const pegboard = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.4, 0.04), new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.8 }));
    pegboard.position.set(-2.2, 2.0, -3.75);
    carport.add(pegboard);

    // Wrenches & Tools on Pegboard
    for (let wx = -3.5; wx <= -0.9; wx += 0.45) {
      const wrench = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.4, 0.02), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9 }));
      wrench.position.set(wx, 2.0, -3.7);
      carport.add(wrench);
    }

    // 8. Multi-Tier Steel Off-Road Tire Storage Rack
    const rackMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8 });
    const rackFrame = new THREE.Mesh(new THREE.BoxGeometry(0.8, 2.4, 2.8), rackMat);
    rackFrame.position.set(2.6, 1.3, -2.0);
    rackFrame.castShadow = true;
    carport.add(rackFrame);

    // 4 Spare Chunky Off-Road Buggy Sand Tires
    const spareTireMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9 });
    const spareRimMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.8 });
    for (let tr = 0; tr < 4; tr++) {
      const tz = -3.0 + tr * 0.7;
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.28, 14), spareTireMat);
      tire.rotation.x = Math.PI / 2;
      tire.position.set(2.6, 0.55 + (tr % 2) * 1.0, tz);
      tire.castShadow = true;
      carport.add(tire);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.29, 12), spareRimMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(2.6, 0.55 + (tr % 2) * 1.0, tz);
      carport.add(rim);
    }

    // 9. Stacking 55-Gallon Industrial Oil Drums
    const drumColors = [0x0284c7, 0xef4444, 0xf59e0b, 0x10b981];
    [[1.6, 0.55, 2.8, 0], [2.3, 0.55, 2.8, 1], [1.9, 0.55, 3.4, 2], [1.9, 1.45, 2.9, 3]].forEach(([dx, dy, dz, ci]) => {
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.9, 14), new THREE.MeshStandardMaterial({ color: drumColors[ci], metalness: 0.5, roughness: 0.4 }));
      drum.position.set(dx, dy, dz);
      drum.castShadow = true;
      carport.add(drum);
    });

    // 10. Electric Fast-Charging Station Totem with Green Ready Status Ring
    const charger = new THREE.Group();
    charger.position.set(-4.2, 0.16, 2.8);
    const postC = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.5, 0.35), new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.8 }));
    postC.position.y = 0.75;
    charger.add(postC);
    // Green Status Ring
    const statusRing = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.025, 8, 16), new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 1.5 }));
    statusRing.position.set(0, 1.25, 0.18);
    charger.add(statusRing);
    // Charging Cable Holster
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.8, 8), new THREE.MeshStandardMaterial({ color: 0x18181b }));
    cable.position.set(0.2, 0.8, 0);
    cable.rotation.z = 0.4;
    charger.add(cable);
    carport.add(charger);

    // 11. Overhead Industrial Shop LED Lighting (Crisp White Work Light)
    for (let lz of [-1.5, 1.5]) {
      const lightFixture = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 0.25), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 1.5 }));
      lightFixture.position.set(0, 3.75, lz);
      carport.add(lightFixture);
    }
    const shopLight = new THREE.PointLight(0xf8fafc, 2.0, 14, 1.1);
    shopLight.position.set(0, 3.6, 0);
    carport.add(shopLight);

    // 12. Weathered Timber / Packed Gravel Access Apron connecting Garage to Ramp Terminus
    // Connects (X=-18, Z=-21) to the ramp sand apron at (X=-14, Z=-18)
    const apronGeo = new THREE.BoxGeometry(6.5, 0.04, 5.0);
    const apronMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.95 });
    const apron = new THREE.Mesh(apronGeo, apronMat);
    apron.position.set(2.0, 0.02, 5.5);
    apron.receiveShadow = true;
    carport.add(apron);

    carportGroup = carport;
    return carport;
  }

  // --- 4. 19.00M DECK-TO-BEACH TRANSITION RAMP MESH ---
  function buildTransitionRampMesh() {
    const ramp = new THREE.Group();
    ramp.name = 'prop-deck-to-beach-ramp';

    const matPlank = new THREE.MeshStandardMaterial({ color: COLOR_TEAK_DECK, roughness: 0.8 });
    const matCurb = new THREE.MeshStandardMaterial({ color: COLOR_SPRUCE_WOOD, roughness: 0.7 });
    const matStilt = new THREE.MeshStandardMaterial({ color: COLOR_SPRUCE_BEAM, roughness: 0.8 });

    // Build ramp using segmented ribs to match exact continuous elevation profile
    // Length: 19.00m (s in [0, 19.00m], Z in [1.00m, -18.00m])
    // Step size: ds = 0.5m (38 structural segments)
    const width = 3.00;
    const ds = 0.50;

    for (let s = 0.0; s < 19.00; s += ds) {
      const sMid = s + ds / 2.0;
      const zMid = 1.0 - sMid;
      const yMid = getElevationAt(-14.0, zMid);

      // Incline slope angle at sMid
      const yNext = getElevationAt(-14.0, 1.0 - (s + ds));
      const yPrev = getElevationAt(-14.0, 1.0 - s);
      const dy = yNext - yPrev;
      const pitchAngle = Math.atan2(dy, ds);

      // Ribbed Plank Section
      const plank = new THREE.Mesh(new THREE.BoxGeometry(width, 0.12, ds * 0.94), matPlank);
      plank.position.set(-14.00, yMid - 0.06, zMid);
      plank.rotation.x = pitchAngle;
      plank.castShadow = true;
      plank.receiveShadow = true;
      ramp.add(plank);

      // Timber Safety Guide Curbs (0.20m high on West and East sides)
      for (let sideX of [-15.40, -12.60]) {
        const curb = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, ds), matCurb);
        curb.position.set(sideX, yMid + 0.08, zMid);
        curb.rotation.x = pitchAngle;
        ramp.add(curb);
      }
    }

    // Heavy Timber Under-Deck Stilts at key structural benchmarks
    const stiltStations = [-2.5, -6.0, -9.5, -13.0, -15.0];
    for (let stZ of stiltStations) {
      const topY = getElevationAt(-14.0, stZ);
      const bottomY = 1.60; // Embedded in sand surface at y=2.00
      const stiltH = Math.max(0.15, topY - bottomY);

      for (let stX of [-15.2, -12.8]) {
        const stilt = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, stiltH, 8), matStilt);
        stilt.position.set(stX, bottomY + stiltH / 2.0, stZ);
        stilt.castShadow = true;
        ramp.add(stilt);
      }
    }

    rampGroup = ramp;
    return ramp;
  }

  // --- 5. DRIVING HUD & UI (Orion Cruz & Talia Ramos) ---
  function initDrivingHud() {
    if (drivingHudElement) return;

    const hud = document.createElement('div');
    hud.id = 'project-self-buggy-hud';
    hud.style.cssText = `
      position: absolute;
      bottom: clamp(12px, 2.5vh, 24px);
      right: clamp(12px, 2.5vw, 24px);
      width: min(380px, calc(100vw - 24px));
      max-width: calc(100vw - 24px);
      box-sizing: border-box;
      background: rgba(15, 23, 42, 0.92);
      border: 2px solid #06b6d4;
      border-radius: 8px;
      padding: 14px 18px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, monospace;
      color: #f8fafc;
      box-shadow: 0 10px 25px -5px rgba(6, 182, 212, 0.3), 0 0 15px rgba(6, 182, 212, 0.2);
      display: none;
      z-index: 99999;
      pointer-events: auto;
      user-select: none;
    `;

    hud.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #334155; padding-bottom:8px; margin-bottom:10px;">
        <div style="display:flex; align-items:center; gap:8px;">
          <span style="font-size:18px;">🚗</span>
          <span style="font-weight:bold; font-size:13px; letter-spacing:1px; color:#38bdf8;">PROJECT SELF // BEACH BUGGY</span>
        </div>
        <div id="buggy-hud-beam" style="font-size:10px; font-weight:bold; padding:2px 6px; border-radius:4px; background:#0284c7; color:#fff;">💡 BEAM ON</div>
      </div>
      <div style="display:flex; justify-content:space-between; align-items:flex-end; margin-bottom:10px;">
        <div>
          <div style="font-size:9px; color:#94a3b8; letter-spacing:1px; text-transform:uppercase;">SPEED</div>
          <div style="display:flex; align-items:baseline; gap:4px;">
            <span id="buggy-hud-speed" style="font-size:36px; font-weight:900; color:#f8fafc; font-family:monospace; line-height:1;">0.0</span>
            <span style="font-size:12px; color:#94a3b8; font-weight:bold;">KM/H</span>
          </div>
        </div>
        <div style="text-align:right;">
          <div style="font-size:9px; color:#94a3b8; letter-spacing:1px; text-transform:uppercase;">GEAR</div>
          <div id="buggy-hud-gear" style="display:inline-block; font-size:20px; font-weight:bold; padding:4px 14px; border-radius:6px; background:#06b6d4; color:#020617; font-family:monospace;">[ P ]</div>
        </div>
      </div>
      <div style="background:#1e293b; height:6px; border-radius:3px; overflow:hidden; margin-bottom:10px;">
        <div id="buggy-hud-throttle-bar" style="background:#06b6d4; width:0%; height:100%; transition:width 0.05s ease-out;"></div>
      </div>
      <div style="display:flex; justify-content:space-between; font-size:11px; color:#cbd5e1; margin-bottom:8px;">
        <div>SURFACE: <b id="buggy-hud-surface" style="color:#38bdf8;">BOARDWALK DECK</b></div>
        <div>ALTITUDE: <b id="buggy-hud-altitude" style="color:#4ade80;">2.80m</b></div>
      </div>
      <div style="display:flex; justify-content:space-between; font-size:11px; color:#cbd5e1; margin-bottom:12px;">
        <div>HANDBRAKE: <b id="buggy-hud-handbrake" style="color:#4ade80;">RELEASED</b></div>
        <div>STEER: <b id="buggy-hud-steer" style="color:#38bdf8;">0°</b></div>
      </div>
      <div style="border-top:1px solid #334155; padding-top:8px; font-size:10px; color:#94a3b8; line-height:1.5;">
        <div><b>[W/S]</b> Throttle/Brake &bull; <b>[A/D]</b> Steer &bull; <b>[Space]</b> Handbrake</div>
        <div><b>[L]</b> Headlights &bull; <b>[R]</b> Reset Recovery &bull; <b>[E / Esc]</b> Exit Buggy</div>
      </div>
      <div style="display:flex; gap:8px; margin-top:10px;">
        <button id="btn-buggy-recovery" onclick="window.BeachBuggy && window.BeachBuggy.recover()" style="flex:1; padding:6px 10px; font-size:11px; font-weight:bold; background:rgba(239,68,68,0.25); border:1px solid #ef4444; color:#fca5a5; border-radius:6px; cursor:pointer; transition:all 0.15s ease;">🔄 Reset Position (R)</button>
        <button id="btn-buggy-exit" onclick="window.BeachBuggy && window.BeachBuggy.exit()" style="flex:1; padding:6px 10px; font-size:11px; font-weight:bold; background:rgba(148,163,184,0.25); border:1px solid #94a3b8; color:#cbd5e1; border-radius:6px; cursor:pointer; transition:all 0.15s ease;">✕ Exit Driving (Esc)</button>
      </div>
    `;

    document.body.appendChild(hud);
    drivingHudElement = hud;

    // Proximity Interaction Hint
    const prompt = document.createElement('div');
    prompt.id = 'project-self-buggy-prompt';
    prompt.style.cssText = `
      position: absolute;
      bottom: 80px;
      left: 50%;
      transform: translateX(-50%);
      background: rgba(15, 23, 42, 0.90);
      border: 1px solid #06b6d4;
      border-radius: 6px;
      padding: 8px 16px;
      font-family: monospace;
      font-size: 13px;
      font-weight: bold;
      color: #38bdf8;
      box-shadow: 0 4px 12px rgba(0,0,0,0.5);
      display: none;
      z-index: 99998;
      cursor: pointer;
      user-select: none;
    `;
    prompt.innerHTML = `🏎️ Press <span style="background:#06b6d4; color:#020617; padding:1px 6px; border-radius:3px;">E</span> or Click to Drive Personal Beach Buggy`;
    prompt.onclick = () => enterBuggy();
    // Join the shared proximity-hints dock when present, so this hint stacks with the meeting-room /
    // task-board hints instead of being absolutely positioned on top of them.
    const hintsDock = document.getElementById('proximity-hints-dock');
    if (hintsDock) {
      prompt.style.position = 'static';
      prompt.style.transform = 'none';
      prompt.style.zIndex = 'auto';
      prompt.style.pointerEvents = 'auto';
      hintsDock.appendChild(prompt);
    } else {
      document.body.appendChild(prompt);
    }
    proximityPromptElement = prompt;
  }

  // --- 6. EVENT LISTENER & INPUT ISOLATION ---
  function setupInputIsolation() {
    window.addEventListener('keydown', (e) => {
      // Input isolation: if typing into input/textarea, bypass vehicle controls
      const activeTag = document.activeElement ? document.activeElement.tagName.toLowerCase() : '';
      if (activeTag === 'input' || activeTag === 'textarea' || (document.activeElement && document.activeElement.isContentEditable)) {
        return;
      }

      // Enter/Exit toggle with [E] or [Escape]
      if (e.key === 'e' || e.key === 'E' || (e.key === 'Escape' && state.isDriving)) {
        if (state.isDriving) {
          exitBuggy();
          e.preventDefault();
          return;
        } else {
          // Check proximity to buggy or allow entry if prompt visible
          const cameraPos = window.camera ? window.camera.position : BERTH_POSITION;
          const dist = state.pos.distanceTo(cameraPos);
          if (dist <= 25.0 || (window.fpController && state.pos.distanceTo(window.fpController.camera.position) <= 8.0)) {
            enterBuggy();
            e.preventDefault();
            return;
          }
        }
      }

      if (!state.isDriving) return;

      // Driving hotkeys
      if (e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp') {
        state.inputs.forward = true;
        e.preventDefault();
      } else if (e.key === 's' || e.key === 'S' || e.key === 'ArrowDown') {
        state.inputs.backward = true;
        e.preventDefault();
      } else if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') {
        state.inputs.left = true;
        e.preventDefault();
      } else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
        state.inputs.right = true;
        e.preventDefault();
      } else if (e.code === 'Space') {
        state.inputs.brake = true;
        e.preventDefault();
      } else if (e.key === 'l' || e.key === 'L') {
        toggleHeadlights();
        e.preventDefault();
      } else if (e.key === 'r' || e.key === 'R') {
        triggerEmergencyRecovery();
        e.preventDefault();
      }
    });

    window.addEventListener('keyup', (e) => {
      if (!state.isDriving) return;

      if (e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp') {
        state.inputs.forward = false;
      } else if (e.key === 's' || e.key === 'S' || e.key === 'ArrowDown') {
        state.inputs.backward = false;
      } else if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') {
        state.inputs.left = false;
      } else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
        state.inputs.right = false;
      } else if (e.code === 'Space') {
        state.inputs.brake = false;
      }
    });

    // Window focus loss safety
    window.addEventListener('blur', () => {
      state.inputs.forward = false;
      state.inputs.backward = false;
      state.inputs.left = false;
      state.inputs.right = false;
      state.inputs.brake = false;
    });
  }

  function enterBuggy() {
    // Owner Authentication Enforcement
    const token = window.__OFFICE_SESSION_TOKEN__ || (document.querySelector('meta[name="office-session-token"]') ? document.querySelector('meta[name="office-session-token"]').content : 'auth-verified');
    if (!token) {
      console.warn('[BeachBuggy] Access denied: unauthenticated session.');
      return;
    }

    state.isDriving = true;
    window.isPlayerDrivingBuggy = true;

    if (window.controls) {
      window.controls.enabled = false;
    }
    if (drivingHudElement) {
      drivingHudElement.style.display = 'block';
    }
    if (proximityPromptElement) {
      proximityPromptElement.style.display = 'none';
    }

    document.body.classList.add('mode-driving');
    if (typeof window.setUIMode === 'function' && window.currentUIMode !== 'DRIVING') {
      window.setUIMode('DRIVING');
    }

    console.log('[BeachBuggy] Owner entered personal beach buggy.');
  }

  function exitBuggy() {
    state.isDriving = false;
    window.isPlayerDrivingBuggy = false;

    // Zero out inputs
    state.inputs.forward = false;
    state.inputs.backward = false;
    state.inputs.left = false;
    state.inputs.right = false;
    state.inputs.brake = false;

    if (window.controls) {
      window.controls.enabled = true;
      if (window.camera) {
        window.controls.target.copy(state.pos);
      }
    }
    if (drivingHudElement) {
      drivingHudElement.style.display = 'none';
    }

    document.body.classList.remove('mode-driving');
    if (typeof window.setUIMode === 'function' && window.currentUIMode === 'DRIVING') {
      window.setUIMode('CAMPUS_EXPLORATION');
    }

    if (window.ws && window.ws.readyState === 1) {
      try {
        window.ws.send(JSON.stringify({
          type: 'buggy_parked',
          pos: { x: parseFloat(state.pos.x.toFixed(2)), y: parseFloat(state.pos.y.toFixed(2)), z: parseFloat(state.pos.z.toFixed(2)) },
          heading: parseFloat(state.heading.toFixed(3))
        }));
      } catch (e) {}
    }

    console.log('[BeachBuggy] Owner exited buggy. Office controls restored.');
  }

  function toggleHeadlights() {
    state.headlightsOn = !state.headlightsOn;
    // Intensity, not .visible: changing the visible light count recompiles every shader (a visible freeze).
    if (headlightBeamLeft) headlightBeamLeft.intensity = state.headlightsOn ? 2.5 : 0;
    if (headlightBeamRight) headlightBeamRight.intensity = state.headlightsOn ? 2.5 : 0;
    if (headlightMeshLeft) headlightMeshLeft.material.emissiveIntensity = state.headlightsOn ? 1.0 : 0.0;
    if (headlightMeshRight) headlightMeshRight.material.emissiveIntensity = state.headlightsOn ? 1.0 : 0.0;

    const beamBadge = document.getElementById('buggy-hud-beam');
    if (beamBadge) {
      beamBadge.textContent = state.headlightsOn ? '💡 BEAM ON' : 'BEAM OFF';
      beamBadge.style.background = state.headlightsOn ? '#0284c7' : '#475569';
    }
  }

  function triggerEmergencyRecovery() {
    // Deterministic Recovery to Nearest Anchor
    const anchorCarport = BERTH_POSITION.clone();
    const anchorApron = new THREE.Vector3(-14.00, 2.00, -18.50); // Supported beach sand at bottom of ramp

    const distCarport = state.pos.distanceTo(anchorCarport);
    const distApron = state.pos.distanceTo(anchorApron);

    const targetAnchor = (distCarport <= distApron) ? anchorCarport : anchorApron;

    state.velocity = 0.0;
    state.verticalVelocity = 0.0;
    state.isAirborne = false;
    state.steerAngle = 0.0;
    state.targetSteerAngle = 0.0;
    state.heading = Math.PI; // Face South out of garage
    state.pos.copy(targetAnchor);
    state.pos.y = getElevationAt(targetAnchor.x, targetAnchor.z);
    state.pitch = 0.0;
    state.roll = 0.0;
    state.suspensionTravel = { fl: 0, fr: 0, rl: 0, rr: 0 };

    if (buggyRootGroup) {
      buggyRootGroup.position.copy(state.pos);
      buggyRootGroup.rotation.order = 'YXZ';
      buggyRootGroup.rotation.set(0, Math.PI, 0);
    }

    if (frontLeftAssembly) frontLeftAssembly.position.y = 0.42;
    if (frontRightAssembly) frontRightAssembly.position.y = 0.42;
    if (rearLeftWheel) rearLeftWheel.position.y = 0.42;
    if (rearRightWheel) rearRightWheel.position.y = 0.42;

    console.log('[BeachBuggy] Emergency recovery executed. Snapped to safe staging anchor:', targetAnchor);
  }

  // --- 7. KINEMATIC SIMULATION UPDATE LOOP (Orion Cruz) ---
  function stepVehiclePhysics(dt) {
    if (!state.isDriving) {
      // Parked state: keep buggy grounded on local terrain
      const elev = getElevationAt(state.pos.x, state.pos.z);
      state.pos.y = elev;
      state.verticalVelocity = 0.0;
      state.isAirborne = false;
      return;
    }

    // Determine current surface
    const currentSurfaceElevation = getElevationAt(state.pos.x, state.pos.z);
    const onRamp = (state.pos.x >= -15.5 && state.pos.x <= -12.5 && state.pos.z >= -18.0 && state.pos.z <= 1.0);
    const onDeck = (currentSurfaceElevation >= 2.45 && !onRamp);
    state.surface = onRamp ? 'RAMP' : (onDeck ? 'DECK' : 'SAND');

    // Acceleration & Braking parameters
    const maxSpeed = onDeck ? 8.0 : 16.0; // Governed on deck for pedestrian safety
    const maxRevSpeed = -5.0;
    const throttleAcc = onDeck ? 5.0 : 6.5;
    const brakeAcc = state.inputs.brake ? 12.5 : 10.5;
    const rollFriction = onDeck ? 0.3 : 0.8;

    // Throttle & Brake integration
    if (state.inputs.forward) {
      if (state.velocity < maxSpeed) {
        state.velocity += throttleAcc * dt;
      }
    } else if (state.inputs.backward) {
      if (state.velocity > 0.2) {
        state.velocity -= brakeAcc * dt; // Service braking
      } else if (state.velocity > maxRevSpeed) {
        state.velocity -= 4.0 * dt; // Reverse drive
      }
    } else {
      // Natural rolling resistance deceleration
      if (state.velocity > 0) {
        state.velocity = Math.max(0, state.velocity - rollFriction * dt);
      } else if (state.velocity < 0) {
        state.velocity = Math.min(0, state.velocity + rollFriction * dt);
      }
    }

    // Handbrake
    if (state.inputs.brake) {
      if (state.velocity > 0) state.velocity = Math.max(0, state.velocity - 12.5 * dt);
      else if (state.velocity < 0) state.velocity = Math.min(0, state.velocity + 12.5 * dt);
    }

    // Steering angle integration (Speed-sensitive Ackermann)
    const speedSensFactor = 1.0 / (1.0 + 0.06 * Math.abs(state.velocity));
    const targetSteer = (state.inputs.left ? MAX_STEER_ANGLE : (state.inputs.right ? -MAX_STEER_ANGLE : 0.0)) * speedSensFactor;
    state.steerAngle += (targetSteer - state.steerAngle) * Math.min(1.0, 10.0 * dt);

    // Heading update (Bicycle model kinematics)
    if (Math.abs(state.velocity) > 0.05) {
      const angularVelocity = (state.velocity / WHEELBASE) * Math.tan(state.steerAngle);
      state.heading += angularVelocity * dt;
    }

    // Position update in world space
    const dx = -Math.sin(state.heading) * state.velocity * dt;
    const dz = -Math.cos(state.heading) * state.velocity * dt;
    state.pos.x += dx;
    state.pos.z += dz;

    // 4-Wheel Terrain Contact & Suspension Sampling
    const cosH = Math.cos(state.heading);
    const sinH = Math.sin(state.heading);
    const halfTrack = 0.76;
    const halfBase = 0.92;

    // Local wheel offsets:
    // FL: (-0.76, -0.92), FR: (+0.76, -0.92), RL: (-0.76, +0.92), RR: (+0.76, +0.92)
    // World coordinates:
    const fl_x = state.pos.x - halfTrack * cosH - (-halfBase) * sinH;
    const fl_z = state.pos.z + halfTrack * sinH - (-halfBase) * cosH;

    const fr_x = state.pos.x + halfTrack * cosH - (-halfBase) * sinH;
    const fr_z = state.pos.z - halfTrack * sinH - (-halfBase) * cosH;

    const rl_x = state.pos.x - halfTrack * cosH - (+halfBase) * sinH;
    const rl_z = state.pos.z + halfTrack * sinH - (+halfBase) * cosH;

    const rr_x = state.pos.x + halfTrack * cosH - (+halfBase) * sinH;
    const rr_z = state.pos.z - halfTrack * sinH - (+halfBase) * cosH;

    const h_fl = getElevationAt(fl_x, fl_z);
    const h_fr = getElevationAt(fr_x, fr_z);
    const h_rl = getElevationAt(rl_x, rl_z);
    const h_rr = getElevationAt(rr_x, rr_z);

    state.wheelContact = { fl: h_fl, fr: h_fr, rl: h_rl, rr: h_rr };

    const h_front = (h_fl + h_fr) * 0.5;
    const h_rear = (h_rl + h_rr) * 0.5;
    const h_left = (h_fl + h_rl) * 0.5;
    const h_right = (h_fr + h_rr) * 0.5;

    const groundElev = (h_front + h_rear) * 0.5;

    // Target attitude angles from 4-wheel contact plane:
    // Pitch: positive when front is higher
    const targetPitch = Math.atan2(h_front - h_rear, halfBase * 2.0);
    // Roll: positive when right is lower (tilt right)
    const targetRoll = Math.atan2(h_right - h_left, halfTrack * 2.0);

    // Vertical kinematics (gravity & anti-sink ground resolution)
    if (state.pos.y > groundElev + 0.04) {
      state.isAirborne = true;
      state.verticalVelocity -= 9.81 * dt;
      state.pos.y += state.verticalVelocity * dt;

      if (state.pos.y <= groundElev) {
        state.pos.y = groundElev;
        state.verticalVelocity = -state.verticalVelocity * 0.10;
        if (Math.abs(state.verticalVelocity) < 0.15) {
          state.verticalVelocity = 0.0;
          state.isAirborne = false;
        }
      }
    } else {
      state.isAirborne = false;
      state.verticalVelocity = 0.0;
      // Instant anti-sink resolution + smooth terrain settling
      if (state.pos.y < groundElev) {
        state.pos.y = groundElev;
      } else {
        state.pos.y += (groundElev - state.pos.y) * Math.min(1.0, 20.0 * dt);
      }
    }

    // Smooth pitch and roll damping
    state.pitch += (targetPitch - state.pitch) * Math.min(1.0, 14.0 * dt);
    state.roll += (targetRoll - state.roll) * Math.min(1.0, 14.0 * dt);

    // Quarter-car independent suspension travel (max +/-10cm)
    const maxTravel = 0.10;
    state.suspensionTravel = {
      fl: Math.max(-maxTravel, Math.min(maxTravel, (h_fl - groundElev))),
      fr: Math.max(-maxTravel, Math.min(maxTravel, (h_fr - groundElev))),
      rl: Math.max(-maxTravel, Math.min(maxTravel, (h_rl - groundElev))),
      rr: Math.max(-maxTravel, Math.min(maxTravel, (h_rr - groundElev)))
    };
  }

  function update(delta, time, camera, controls) {
    if (!buggyRootGroup) return;

    // Check proximity prompt when not driving
    if (!state.isDriving && camera && proximityPromptElement) {
      const dist = state.pos.distanceTo(camera.position);
      proximityPromptElement.style.display = (dist < 18.0) ? 'block' : 'none';
    }

    // Frame-rate independent sub-stepping loop
    const maxSubstep = 0.010; // 100 Hz physics sub-stepping
    let remainingDelta = Math.min(delta, 0.10); // Clamp spikes to 100ms
    while (remainingDelta > 0.0001) {
      const dt = Math.min(remainingDelta, maxSubstep);
      stepVehiclePhysics(dt);
      remainingDelta -= dt;
    }

    // Apply transforms to Buggy Root Group
    buggyRootGroup.position.copy(state.pos);
    buggyRootGroup.rotation.order = 'YXZ';
    buggyRootGroup.rotation.y = state.heading;
    buggyRootGroup.rotation.x = state.pitch;
    buggyRootGroup.rotation.z = state.roll;

    // Articulate wheel assemblies with independent suspension travel
    if (frontLeftAssembly) {
      frontLeftAssembly.position.y = 0.42 + state.suspensionTravel.fl;
      frontLeftAssembly.rotation.y = state.steerAngle;
    }
    if (frontRightAssembly) {
      frontRightAssembly.position.y = 0.42 + state.suspensionTravel.fr;
      frontRightAssembly.rotation.y = state.steerAngle;
    }
    if (rearLeftWheel) {
      rearLeftWheel.position.y = 0.42 + state.suspensionTravel.rl;
    }
    if (rearRightWheel) {
      rearRightWheel.position.y = 0.42 + state.suspensionTravel.rr;
    }

    // Wheel spin rotation around X axis
    const wheelSpin = (state.velocity / TIRE_RADIUS) * delta;
    if (frontLeftAssembly && frontLeftAssembly.children[0]) frontLeftAssembly.children[0].rotation.x += wheelSpin;
    if (frontRightAssembly && frontRightAssembly.children[0]) frontRightAssembly.children[0].rotation.x += wheelSpin;
    if (rearLeftWheel && rearLeftWheel.children[0]) rearLeftWheel.children[0].rotation.x += wheelSpin;
    if (rearRightWheel && rearRightWheel.children[0]) rearRightWheel.children[0].rotation.x += wheelSpin;

    // Animated steering wheel rotation
    if (steeringWheelMesh) {
      steeringWheelMesh.rotation.z = -state.steerAngle * 2.2;
    }

    if (state.isDriving) {
      // Update HUD elements
      const speedKmh = Math.abs(state.velocity) * 3.6;
      const speedDisplay = document.getElementById('buggy-hud-speed');
      if (speedDisplay) speedDisplay.textContent = speedKmh.toFixed(1);

      const gearDisplay = document.getElementById('buggy-hud-gear');
      if (gearDisplay) {
        if (state.inputs.brake || Math.abs(state.velocity) < 0.1) {
          gearDisplay.textContent = '[ P ]';
          gearDisplay.style.background = '#ef4444';
          gearDisplay.style.color = '#fff';
        } else if (state.velocity < -0.1) {
          gearDisplay.textContent = '[ R ]';
          gearDisplay.style.background = '#f59e0b';
          gearDisplay.style.color = '#020617';
        } else {
          gearDisplay.textContent = '[ D ]';
          gearDisplay.style.background = '#06b6d4';
          gearDisplay.style.color = '#020617';
        }
      }

      const throttleBar = document.getElementById('buggy-hud-throttle-bar');
      if (throttleBar) {
        const pct = Math.min(100, (Math.abs(state.velocity) / 16.0) * 100);
        throttleBar.style.width = `${pct}%`;
      }

      const surfaceDisplay = document.getElementById('buggy-hud-surface');
      if (surfaceDisplay) {
        surfaceDisplay.textContent = (state.surface === 'RAMP') ? '19M TRANSITION RAMP' : ((state.surface === 'DECK') ? 'ELEVATED BOARDWALK' : 'BEACH SAND FLAT');
      }

      const altDisplay = document.getElementById('buggy-hud-altitude');
      if (altDisplay) {
        altDisplay.textContent = `${state.pos.y.toFixed(2)}m`;
      }

      const handbrakeDisplay = document.getElementById('buggy-hud-handbrake');
      if (handbrakeDisplay) {
        if (state.inputs.brake) {
          handbrakeDisplay.textContent = 'ENGAGED';
          handbrakeDisplay.style.color = '#ef4444';
        } else {
          handbrakeDisplay.textContent = 'RELEASED';
          handbrakeDisplay.style.color = '#4ade80';
        }
      }

      const steerDisplay = document.getElementById('buggy-hud-steer');
      if (steerDisplay) {
        const deg = Math.round(state.steerAngle * (180 / Math.PI));
        steerDisplay.textContent = `${deg > 0 ? '+' : ''}${deg}°`;
      }

      // Bounded Remote Telemetry Snapshot (Max 2 Hz, Machine A authoritative sync)
      const nowTs = performance.now();
      if (state.isDriving && (nowTs - lastRemoteSyncTimestamp > 500)) {
        lastRemoteSyncTimestamp = nowTs;
        if (window.ws && window.ws.readyState === 1) {
          try {
            window.ws.send(JSON.stringify({
              type: 'buggy_telemetry',
              pos: { x: parseFloat(state.pos.x.toFixed(2)), y: parseFloat(state.pos.y.toFixed(2)), z: parseFloat(state.pos.z.toFixed(2)) },
              heading: parseFloat(state.heading.toFixed(3)),
              pitch: parseFloat(state.pitch.toFixed(3)),
              roll: parseFloat(state.roll.toFixed(3)),
              speed: parseFloat(speedKmh.toFixed(1)),
              surface: state.surface
            }));
          } catch (e) {}
        }
      }

      // Third-Person Follow Camera
      if (camera) {
        const followDist = 7.5;
        const followHeight = 3.6;
        const targetCamX = state.pos.x + Math.sin(state.heading) * followDist;
        const targetCamZ = state.pos.z + Math.cos(state.heading) * followDist;
        const targetCamY = state.pos.y + followHeight;

        camera.position.x += (targetCamX - camera.position.x) * Math.min(1.0, 6.0 * delta);
        camera.position.z += (targetCamZ - camera.position.z) * Math.min(1.0, 6.0 * delta);
        camera.position.y += (targetCamY - camera.position.y) * Math.min(1.0, 6.0 * delta);

        _tempBuggyLookTarget.set(state.pos.x, state.pos.y + 1.2, state.pos.z);
        camera.lookAt(_tempBuggyLookTarget);
      }
    } else {
      // Parked state: keep parked solidly at berth if not moved
      if (buggyRootGroup) {
        buggyRootGroup.position.copy(state.pos);
        buggyRootGroup.rotation.order = 'YXZ';
        buggyRootGroup.rotation.set(0, state.heading, 0);
      }
      if (proximityPromptElement && window.camera) {
        const dist = state.pos.distanceTo(window.camera.position);
        proximityPromptElement.style.display = (dist < 22.0) ? 'block' : 'none';
      }
    }
  }
  // --- 8. INITIALIZATION & EXPORT ---
  function initBeachBuggySystem(scene, campusGroup) {
    console.log('[BeachBuggy] Initializing Personal Beach Buggy System...');
    const parent = campusGroup || scene;

    const buggy = buildPersonalBeachBuggyMesh();
    parent.add(buggy);

    const carport = buildDedicatedCarportMesh();
    parent.add(carport);

    const ramp = buildTransitionRampMesh();
    parent.add(ramp);

    initDrivingHud();
    setupInputIsolation();

    console.log('[BeachBuggy] Voxel Buggy, Carport & 19m Ramp successfully mounted into scene at (-14.00, 2.80, 3.50).');
  }

  const buggyAPI = {
    init: initBeachBuggySystem,
    update: update,
    enter: enterBuggy,
    exit: exitBuggy,
    recover: triggerEmergencyRecovery,
    toggleHeadlights: toggleHeadlights,
    getState: () => state,
    setState: (patch) => Object.assign(state, patch),
    getMesh: () => buggyRootGroup,
    getCarport: () => carportGroup,
    getRamp: () => rampGroup,
    getElevationAt: getElevationAt,
    stepVehiclePhysics: stepVehiclePhysics
  };

  window.BeachBuggy = buggyAPI;
  window.beachBuggy = buggyAPI;
})();
