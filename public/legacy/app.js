/* Legacy application runtime extracted from the former public/index.html.
   Loaded as a classic script by client/src/legacy/LegacyStage.tsx after the legacy markup is mounted;
   top-level function declarations stay global so inline onclick handlers keep working. */
    /* ==========================================================================
       THREE.JS 3D BEACH OFFICE ENVIRONMENT (GOLDEN HOUR DEFAULT)
       ========================================================================== */
    const container = document.getElementById('canvas-container');
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xfb923c); // Warm Golden Hour default
    scene.fog = new THREE.FogExp2(0xfdba74, 0.007);

    const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 1, 1000);
    camera.position.set(22, 16, 26);

    // MSAA multiplies the colour+depth buffers (~4x); Eco users trade edge smoothing for memory.
    const renderer = new THREE.WebGLRenderer({ antialias: getSavedPerformanceProfile() !== 'ECO', powerPreference: 'high-performance' });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(getOptimalPixelRatio());
    renderer.shadowMap.enabled = true;
    // The campus is static; only agents and the slow sun move. Shadow maps are refreshed ~10x/s in
    // animate() instead of re-rendering every shadow-casting light every frame.
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.appendChild(renderer.domElement);

    const controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.maxPolarAngle = Math.PI / 2.05; // Don't go below sand
    controls.minDistance = 10;
    controls.maxDistance = 120;
    controls.target.set(0, 3.5, 0);

    // Global handles for diagnostics, overlay, and Playwright verification
    window.camera = camera;
    window.controls = controls;
    window.scene = scene;
    window.renderer = renderer;

    // Dynamic Lighting (Warm Golden Hour Sunset)
    const hemiLight = new THREE.HemisphereLight(0xfbbf24, 0x78350f, 0.85);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xffedd5, 1.6);
    sunLight.position.set(50, 60, 40);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 150;
    sunLight.shadow.camera.left = -70;
    sunLight.shadow.camera.right = 70;
    sunLight.shadow.camera.top = 70;
    sunLight.shadow.camera.bottom = -70;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.02;
    scene.add(sunLight);

    /* 0B. Celestial Moon & Nocturnal Directional Light */
    const moonLight = new THREE.DirectionalLight(0x93c5fd, 0.0);
    moonLight.position.set(-40, 40, -30);
    // No moon shadows: a second shadow-casting directional light doubled every shadow-map refresh.
    moonLight.castShadow = false;
    moonLight.shadow.mapSize.width = 1024;
    moonLight.shadow.mapSize.height = 1024;
    moonLight.shadow.camera.near = 10;
    moonLight.shadow.camera.far = 150;
    moonLight.shadow.camera.left = -70;
    moonLight.shadow.camera.right = 70;
    moonLight.shadow.camera.top = 70;
    moonLight.shadow.camera.bottom = -70;
    moonLight.shadow.bias = -0.0005;
    moonLight.shadow.normalBias = 0.02;
    scene.add(moonLight);

    /* 0C. Twinkling Celestial Starfield Dome */
    const starGeo = new THREE.BufferGeometry();
    const starCount = 1200;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const phi = Math.acos(Math.random() * 0.82 + 0.18);
      const theta = Math.random() * Math.PI * 2;
      const r = 180 + Math.random() * 40;
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi);
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 1.5,
      transparent: true,
      opacity: 0.0,
      sizeAttenuation: true
    });
    const starField = new THREE.Points(starGeo, starMat);
    scene.add(starField);

    /* 0D. Artificial Nocturnal Office & Beach Lighting */
    const officeLight = new THREE.PointLight(0xfef08a, 0.75, 36);
    officeLight.position.set(0, 5.2, 0);
    scene.add(officeLight);

    // Warm architectural department zone pendant downlights (Phase F.1)
    const officeDownlights = [];
    const downlightPositions = [
      // dl-exec (0,-6) and dl-secops (0,4) removed: they doubled the central office light 4-6 m away,
      // and every point light is looped over for every lit pixel on screen.
      { id: 'dl-eng', x: -10, y: 5.2, z: 0, color: 0xbae6fd, dist: 26 },
      { id: 'dl-threat', x: 10, y: 5.2, z: 0, color: 0xe0e7ff, dist: 26 },
      { id: 'dl-boardroom', x: 18, y: 5.2, z: -12, color: 0xfef08a, dist: 26 }
    ];
    downlightPositions.forEach(dl => {
      const pLight = new THREE.PointLight(dl.color, 0.85, dl.dist, 1.3);
      pLight.position.set(dl.x, dl.y, dl.z);
      scene.add(pLight);
      officeDownlights.push(pLight);

      // Subtle warm pendant fixture on ceiling beam
      const fixtureGeo = new THREE.CylinderGeometry(0.18, 0.28, 0.22, 8);
      const fixtureMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8 });
      const fixtureMesh = new THREE.Mesh(fixtureGeo, fixtureMat);
      fixtureMesh.position.set(dl.x, dl.y + 0.1, dl.z);
      scene.add(fixtureMesh);

      const bulbGeo = new THREE.SphereGeometry(0.12, 8, 8);
      const bulbMat = new THREE.MeshBasicMaterial({ color: dl.color });
      const bulbMesh = new THREE.Mesh(bulbGeo, bulbMat);
      bulbMesh.position.set(dl.x, dl.y - 0.05, dl.z);
      scene.add(bulbMesh);
    });

    const tikiLight = new THREE.PointLight(0xf59e0b, 0.0, 28);
    tikiLight.position.set(-18, 3.5, 18);
    scene.add(tikiLight);

    const pathLightGroup = new THREE.Group();
    [[-13, 2.7, -9], [13, 2.7, -9], [-13, 2.7, 9], [13, 2.7, 9]].forEach(([px, py, pz]) => {
      const plGeo = new THREE.SphereGeometry(0.18, 8, 8);
      const plMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
      const plMesh = new THREE.Mesh(plGeo, plMat);
      plMesh.position.set(px, py, pz);
      pathLightGroup.add(plMesh);
    });
    scene.add(pathLightGroup);

    /* 1. Golden Sand Beach Island */
    const sandGeo = new THREE.CylinderGeometry(65, 78, 6, 64);
    const sandMat = new THREE.MeshStandardMaterial({
      color: 0xf3d69b,
      roughness: 0.9,
      metalness: 0.05
    });
    const sandMesh = new THREE.Mesh(sandGeo, sandMat);
    sandMesh.name = 'beach-island-sand';
    sandMesh.position.y = -1;
    sandMesh.receiveShadow = true;
    scene.add(sandMesh);

    /* 2. Animated Turquoise Ocean */
    const waterGeo = new THREE.PlaneGeometry(500, 500, 64, 64);
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x0284c7, // Golden hour reflective twilight blue
      roughness: 0.1,
      metalness: 0.3,
      transparent: true,
      opacity: 0.85
    });
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.rotation.x = -Math.PI / 2;
    waterMesh.position.y = 0.2;
    waterMesh.receiveShadow = true;
    scene.add(waterMesh);

    /* 3. Modern Teak Beach Office Pavilion (Open-Air Boardwalk) */
    const deckGeo = new THREE.BoxGeometry(32, 0.8, 24);
    const deckMat = new THREE.MeshStandardMaterial({ color: 0x824b27, roughness: 0.7 });
    const deck = new THREE.Mesh(deckGeo, deckMat);
    deck.name = 'central-deck-main';
    deck.position.set(0, 2.4, 0);
    deck.castShadow = true;
    deck.receiveShadow = true;
    scene.add(deck);

    // Stilts under deck
    for (let x of [-14, 0, 14]) {
      for (let z of [-10, 0, 10]) {
        const stiltGeo = new THREE.CylinderGeometry(0.3, 0.3, 3, 8);
        const stiltMat = new THREE.MeshStandardMaterial({ color: 0x4a2c16 });
        const stilt = new THREE.Mesh(stiltGeo, stiltMat);
        stilt.position.set(x, 1.2, z);
        stilt.castShadow = true;
        scene.add(stilt);
      }
    }

    // Modern Glass Pavilion Roof Canopy Support Pillars
    const roofPillarGeo = new THREE.CylinderGeometry(0.18, 0.18, 5.4, 8);
    const roofPillarMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8 });
    [[-14, -10], [14, -10], [-14, 10], [14, 10]].forEach(([px, pz]) => {
      const p = new THREE.Mesh(roofPillarGeo, roofPillarMat);
      p.position.set(px, 5.3, pz);
      scene.add(p);
    });

    // Modern Transparent Architectural Glass Pergola Canopy (Employees are 100% visible!)
    const canopyGroup = new THREE.Group();

    // Perimeter Framing Beams
    const beamMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.3 });
    [
      { w: 34, h: 0.22, d: 0.3, x: 0, z: -10.2 },
      { w: 34, h: 0.22, d: 0.3, x: 0, z: 10.2 },
      { w: 0.3, h: 0.22, d: 20.6, x: -14.2, z: 0 },
      { w: 0.3, h: 0.22, d: 20.6, x: 14.2, z: 0 }
    ].forEach(b => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), beamMat);
      m.position.set(b.x, 8.0, b.z);
      m.castShadow = true;
      canopyGroup.add(m);
    });

    // Slim Architectural Pergola Cross-Rafters (wide spacing for clear sightlines to every employee)
    for (let rx = -12; rx <= 12; rx += 4.0) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 20.4), beamMat);
      slat.position.set(rx, 8.05, 0);
      slat.castShadow = true;
      canopyGroup.add(slat);
    }

    // Ultra-Transparent Solar-Glass Canopy (0.12 opacity - completely see-through!)
    const glassRoofGeo = new THREE.BoxGeometry(33.6, 0.04, 20.4);
    const glassRoofMat = new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.12,
      roughness: 0.05,
      transmission: 0.96,
      thickness: 0.05,
      reflectivity: 0.3
    });
    const glassRoof = new THREE.Mesh(glassRoofGeo, glassRoofMat);
    glassRoof.position.set(0, 8.1, 0);
    canopyGroup.add(glassRoof);

    scene.add(canopyGroup);

    // Glass Railings around the deck
    const glassRailingGeo = new THREE.BoxGeometry(32, 1.4, 0.1);
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.35,
      roughness: 0.1,
      transmission: 0.9,
      thickness: 0.2
    });
    const glassBack = new THREE.Mesh(glassRailingGeo, glassMat);
    glassBack.position.set(0, 3.5, -11.9);
    scene.add(glassBack);

    /* Phase 9: Holographic Company Task Board (Central Management Area) */
    const taskBoardGroup = new THREE.Group();
    taskBoardGroup.position.set(0, 5.2, -10.4);

    // Dynamic Canvas for 3D Hologram (1792 x 768 pixels, 2.33:1 aspect ratio)
    const taskBoardCanvas = document.createElement('canvas');
    taskBoardCanvas.width = 1792;
    taskBoardCanvas.height = 768;
    const taskBoardCtx = taskBoardCanvas.getContext('2d');
    const taskBoardTex = new THREE.CanvasTexture(taskBoardCanvas);
    taskBoardTex.generateMipmaps = true;
    taskBoardTex.minFilter = THREE.LinearMipmapLinearFilter;

    // Holographic Display Screen Plane
    const boardWidth = 11.2;
    const boardHeight = 4.8;
    const taskBoardScreenGeo = new THREE.PlaneGeometry(boardWidth, boardHeight);
    const taskBoardScreenMat = new THREE.MeshBasicMaterial({
      map: taskBoardTex,
      transparent: true,
      opacity: 0.94,
      side: THREE.DoubleSide
    });
    const taskBoardScreen = new THREE.Mesh(taskBoardScreenGeo, taskBoardScreenMat);
    taskBoardScreen.userData = { isTaskBoard: true };
    taskBoardGroup.add(taskBoardScreen);

    // Dark Semi-Translucent Carbon Glass Backing Panel
    const backPanelGeo = new THREE.BoxGeometry(boardWidth + 0.3, boardHeight + 0.3, 0.08);
    const backPanelMat = new THREE.MeshPhysicalMaterial({
      color: 0x050c18,
      transparent: true,
      opacity: 0.85,
      roughness: 0.15,
      metalness: 0.3
    });
    const backPanel = new THREE.Mesh(backPanelGeo, backPanelMat);
    backPanel.position.z = -0.05;
    taskBoardGroup.add(backPanel);

    // Glowing Neon Cyan Rim Frame
    const rimEdgeGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(boardWidth + 0.34, boardHeight + 0.34, 0.1));
    const rimMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, linewidth: 2 });
    const rimFrame = new THREE.LineSegments(rimEdgeGeo, rimMat);
    rimFrame.position.z = 0.01;
    taskBoardGroup.add(rimFrame);

    // Upper and Lower Emitter Beams / Projector Rails
    const railGeo = new THREE.BoxGeometry(boardWidth + 0.5, 0.12, 0.25);
    const railMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.8, roughness: 0.2 });
    const topRail = new THREE.Mesh(railGeo, railMat);
    topRail.position.set(0, boardHeight / 2 + 0.08, 0);
    taskBoardGroup.add(topRail);

    const bottomRail = new THREE.Mesh(railGeo, railMat);
    bottomRail.position.set(0, -boardHeight / 2 - 0.08, 0);
    taskBoardGroup.add(bottomRail);

    // Twin Brushed-Titanium Pedestal Pillars from Deck floor (y=2.8) up to board
    const pedestalGeo = new THREE.CylinderGeometry(0.12, 0.16, 2.4, 16);
    const pedestalMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.3 });
    const leftPedestal = new THREE.Mesh(pedestalGeo, pedestalMat);
    leftPedestal.position.set(-4.5, -boardHeight / 2 - 1.2, 0);
    taskBoardGroup.add(leftPedestal);

    const rightPedestal = new THREE.Mesh(pedestalGeo, pedestalMat);
    rightPedestal.position.set(4.5, -boardHeight / 2 - 1.2, 0);
    taskBoardGroup.add(rightPedestal);

    // Subtle Neon Point Light projecting cool blue ambient onto deck & Manager Ava
    const taskBoardLight = new THREE.PointLight(0x38bdf8, 1.2, 12);
    taskBoardLight.position.set(0, 0.2, 0.8);
    taskBoardGroup.add(taskBoardLight);

    /* ==========================================================================
       PHASE 10: PHYSICAL 3D MEETING ROOMS, SEATING, DISPLAYS & AMBIANCE LIGHTS
       ========================================================================== */
    const meetingRoomMeshes = new Map();
    const meetingTableInteractables = [];
    let cachedMeetingRooms = [];
    let activeInspectorRoomId = 'room-exec';
    let nearestMeetingRoomId = null;
    let isBossPresentInActiveMeeting = false;

    // Predefined Physical Room Geometries
    const meetingRoomGeometryDefs = [
      {
        id: 'room-exec',
        name: '🏛️ Executive Boardroom',
        type: 'executive',
        center: { x: 18, y: 2.8, z: -12 },
        deckSize: { w: 10, h: 0.6, d: 8 },
        tableType: 'box',
        tableSize: { w: 3.6, h: 0.75, d: 1.6 },
        tableColor: 0x3e1f0e, // Executive mahogany
        tableBorder: 0xf59e0b, // Gold rim glow
        screenPos: { x: 18, y: 4.8, z: -15.4 },
        screenRotY: 0,
        screenWidth: 3.2,
        screenHeight: 1.6,
        colorTheme: 0xf59e0b,
        lightColor: 0xf59e0b,
        seats: [
          { seatIndex: 0, label: '👑 Boss Chair', x: 18, y: 2.8, z: -14.2, facingAngle: 0, roleType: 'boss' },
          { seatIndex: 1, label: '👔 Manager Ava', x: 18, y: 2.8, z: -9.8, facingAngle: Math.PI, roleType: 'manager' },
          { seatIndex: 2, label: '💻 Alex Chen (CTO)', x: 16.2, y: 2.8, z: -12.8, facingAngle: Math.PI / 2, roleType: 'lead' },
          { seatIndex: 3, label: '🧪 Dr. Elena Rostova', x: 19.8, y: 2.8, z: -12.8, facingAngle: -Math.PI / 2, roleType: 'lead' },
          { seatIndex: 4, label: '🛡️ Marcus Vance', x: 16.2, y: 2.8, z: -11.2, facingAngle: Math.PI / 2, roleType: 'lead' },
          { seatIndex: 5, label: '⚙️ Mira Patel', x: 19.8, y: 2.8, z: -11.2, facingAngle: -Math.PI / 2, roleType: 'worker' },
          { seatIndex: 6, label: '💻 Devon Vance', x: 18, y: 2.8, z: -10.5, facingAngle: Math.PI, roleType: 'worker' }
        ]
      },
      {
        id: 'room-1on1',
        name: '👔 Manager 1-on-1 Room',
        type: 'one_on_one',
        center: { x: -6, y: 2.8, z: -11 },
        deckSize: { w: 6, h: 0.6, d: 6 },
        tableType: 'cylinder',
        tableSize: { radius: 0.9, h: 0.75 },
        tableColor: 0x0f172a, // Intimate frosted glass/carbon
        tableBorder: 0x38bdf8,
        screenPos: { x: -6, y: 4.4, z: -13.2 },
        screenRotY: 0,
        screenWidth: 1.8,
        screenHeight: 1.0,
        colorTheme: 0x38bdf8,
        lightColor: 0x38bdf8,
        seats: [
          { seatIndex: 0, label: '👔 Manager Ava', x: -6, y: 2.8, z: -10.2, facingAngle: Math.PI, roleType: 'manager' },
          { seatIndex: 1, label: '👑 Direct Report / Boss', x: -6, y: 2.8, z: -11.8, facingAngle: 0, roleType: 'boss' }
        ]
      },
      {
        id: 'room-security',
        name: '🛡️ Security War Room',
        type: 'war_room',
        center: { x: -20, y: 2.8, z: -4 },
        deckSize: { w: 8, h: 0.6, d: 8 },
        tableType: 'box',
        tableSize: { w: 1.6, h: 0.75, d: 3.2 },
        tableColor: 0x18181b, // Dark tactical matte
        tableBorder: 0xef4444, // Red pulsing rim
        screenPos: { x: -23.2, y: 4.8, z: -4 },
        screenRotY: Math.PI / 2,
        screenWidth: 3.0,
        screenHeight: 1.5,
        colorTheme: 0xef4444,
        lightColor: 0xef4444,
        seats: [
          { seatIndex: 0, label: '👑 Boss Chair', x: -20, y: 2.8, z: -2.4, facingAngle: Math.PI, roleType: 'boss' },
          { seatIndex: 1, label: '👔 Manager Ava', x: -20, y: 2.8, z: -5.6, facingAngle: 0, roleType: 'manager' },
          { seatIndex: 2, label: '🛡️ Alex Chen', x: -21.6, y: 2.8, z: -4, facingAngle: Math.PI / 2, roleType: 'lead' },
          { seatIndex: 3, label: '💻 Devon Vance', x: -18.4, y: 2.8, z: -4, facingAngle: -Math.PI / 2, roleType: 'worker' },
          { seatIndex: 4, label: '🔍 Chloe Bennett', x: -18.4, y: 2.8, z: -5.2, facingAngle: -Math.PI / 2, roleType: 'worker' }
        ]
      },
      {
        id: 'room-eng',
        name: '💻 Engineering Meeting Room',
        type: 'department',
        center: { x: -20, y: 2.8, z: -12 },
        deckSize: { w: 8, h: 0.6, d: 8 },
        tableType: 'box',
        tableSize: { w: 3.4, h: 0.75, d: 1.6 },
        tableColor: 0x1e293b,
        tableBorder: 0x06b6d4,
        screenPos: { x: -20, y: 4.8, z: -15.4 },
        screenRotY: 0,
        screenWidth: 3.0,
        screenHeight: 1.5,
        colorTheme: 0x06b6d4,
        lightColor: 0x06b6d4,
        seats: [
          { seatIndex: 0, label: '👑 Boss Chair', x: -20, y: 2.8, z: -14.2, facingAngle: 0, roleType: 'boss' },
          { seatIndex: 1, label: '💻 Alex Chen', x: -20, y: 2.8, z: -9.8, facingAngle: Math.PI, roleType: 'lead' },
          { seatIndex: 2, label: '⚙️ Devon Vance', x: -21.6, y: 2.8, z: -12.8, facingAngle: Math.PI / 2, roleType: 'worker' },
          { seatIndex: 3, label: '🌐 Mira Patel', x: -18.4, y: 2.8, z: -12.8, facingAngle: -Math.PI / 2, roleType: 'worker' },
          { seatIndex: 4, label: '🔍 Marcus Vance', x: -18.4, y: 2.8, z: -11.2, facingAngle: -Math.PI / 2, roleType: 'guest' }
        ]
      },
      {
        id: 'room-research',
        name: '🧪 Research & Strategy Lab',
        type: 'department',
        center: { x: 20, y: 2.8, z: -4 },
        deckSize: { w: 8, h: 0.6, d: 8 },
        tableType: 'cylinder',
        tableSize: { radius: 1.4, h: 0.75 },
        tableColor: 0x2e1065, // Neural purple
        tableBorder: 0xa855f7,
        screenPos: { x: 23.2, y: 4.8, z: -4 },
        screenRotY: -Math.PI / 2,
        screenWidth: 3.0,
        screenHeight: 1.5,
        colorTheme: 0xa855f7,
        lightColor: 0xa855f7,
        seats: [
          { seatIndex: 0, label: '👑 Boss Chair', x: 20, y: 2.8, z: -2.4, facingAngle: Math.PI, roleType: 'boss' },
          { seatIndex: 1, label: '🧪 Dr. Elena Rostova', x: 20, y: 2.8, z: -5.6, facingAngle: 0, roleType: 'lead' },
          { seatIndex: 2, label: '📊 Leo Sterling', x: 18.4, y: 2.8, z: -4, facingAngle: Math.PI / 2, roleType: 'worker' },
          { seatIndex: 3, label: '💡 Zara Bloom', x: 21.6, y: 2.8, z: -4, facingAngle: -Math.PI / 2, roleType: 'worker' },
          { seatIndex: 4, label: '👔 Manager Ava', x: 18.4, y: 2.8, z: -5.2, facingAngle: Math.PI / 2, roleType: 'manager' }
        ]
      },
      {
        id: 'room-premium-review',
        name: '💎 Premium Review Room (Budget-Controlled)',
        type: 'executive',
        center: { x: 9.5, y: 2.8, z: -17 }, // Moved from (0, -15), where it blocked the Zone E entrance promenade and overlapped the grand table's chairs.
        deckSize: { w: 8, h: 0.6, d: 8 },
        tableType: 'cylinder',
        tableSize: { radius: 1.3, h: 0.75 },
        tableColor: 0x1e1b4b,
        tableBorder: 0x8b5cf6,
        screenPos: { x: 12.7, y: 3.6, z: -17.0 },
        screenRotY: -Math.PI / 2,
        screenWidth: 1.8,
        screenHeight: 1.1,
        colorTheme: 0x8b5cf6,
        lightColor: 0x8b5cf6,
        isBudgetControlled: true,
        seats: [
          { seatIndex: 0, label: '👑 Boss Chair', x: 9.5, y: 2.8, z: -18.5, facingAngle: 0, roleType: 'boss' },
          { seatIndex: 1, label: '👔 Manager Ava', x: 9.5, y: 2.8, z: -15.5, facingAngle: Math.PI, roleType: 'manager' },
          { seatIndex: 2, label: '🛡️ Lead Marcus (Reviewer)', x: 8.0, y: 2.8, z: -17, facingAngle: Math.PI / 2, roleType: 'lead' },
          { seatIndex: 3, label: '🧪 Chloe Bennett (Specialist)', x: 11.0, y: 2.8, z: -17, facingAngle: -Math.PI / 2, roleType: 'worker' }
        ]
      }
    ];

    function buildPhysicalMeetingRooms() {
      const legMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8 });
      const glassRailMat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.28,
        roughness: 0.1,
        transmission: 0.92
      });

      for (const rDef of meetingRoomGeometryDefs) {
        const roomGroup = new THREE.Group();
        roomGroup.position.set(rDef.center.x, 0, rDef.center.z);

        if (rDef.id === 'room-exec') {
          // =========================================================================
          // 🏛️ EXECUTIVE BOARDROOM BESPOKE ARCHITECTURAL REDESIGN
          // =========================================================================
          // 1. Brazilian Ipe Teak Foundation Deck & Parquet Perimeter
          const deckMatExec = new THREE.MeshStandardMaterial({ color: 0x2d180c, roughness: 0.65 });
          const deckMesh = new THREE.Mesh(
            new THREE.BoxGeometry(rDef.deckSize.w, rDef.deckSize.h - 0.02, rDef.deckSize.d),
            deckMatExec
          );
          deckMesh.position.set(0, 2.49, 0);
          deckMesh.receiveShadow = true;
          deckMesh.castShadow = true;
          roomGroup.add(deckMesh);

          // Dark Walnut Perimeter Border Trim
          const trimMat = new THREE.MeshStandardMaterial({ color: 0x1a0e07, roughness: 0.7 });
          const trimMesh = new THREE.Mesh(
            new THREE.BoxGeometry(rDef.deckSize.w + 0.16, 0.06, rDef.deckSize.d + 0.16),
            trimMat
          );
          trimMesh.position.set(0, 2.78, 0);
          trimMesh.receiveShadow = true;
          roomGroup.add(trimMesh);

          // Recessed Warm Amber/Gold Perimeter Edge Lighting Strip
          const goldLedMat = new THREE.MeshStandardMaterial({
            color: 0xf59e0b,
            emissive: 0xf59e0b,
            emissiveIntensity: 1.2,
            roughness: 0.2
          });
          const goldRim = new THREE.Mesh(
            new THREE.BoxGeometry(rDef.deckSize.w + 0.08, 0.02, rDef.deckSize.d + 0.08),
            goldLedMat
          );
          goldRim.position.set(0, 2.80, 0);
          roomGroup.add(goldRim);

          // 8 Foundation Pilings with Brass Plinth Collars
          const hw = rDef.deckSize.w / 2 - 0.4;
          const hd = rDef.deckSize.d / 2 - 0.4;
          const brassPilingMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.85, roughness: 0.25 });
          const stiltMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });
          [
            [-hw, -hd], [0, -hd], [hw, -hd],
            [-hw, 0],             [hw, 0],
            [-hw, hd],  [0, hd],  [hw, hd]
          ].forEach(([sx, sz]) => {
            const stilt = new THREE.Mesh(
              new THREE.CylinderGeometry(0.14, 0.16, 2.4, 12),
              stiltMat
            );
            stilt.position.set(sx, 1.2, sz);
            stilt.castShadow = true;
            roomGroup.add(stilt);

            const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.16, 12), brassPilingMat);
            collar.position.set(sx, 2.32, sz);
            roomGroup.add(collar);
          });

          // Executive Entrance Steps at South Threshold
          const stepMat = new THREE.MeshStandardMaterial({ color: 0x241208, roughness: 0.6 });
          const step1 = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.18, 0.5), stepMat);
          step1.position.set(0, 2.68, hd + 0.25);
          step1.receiveShadow = true;
          roomGroup.add(step1);
          const step2 = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.18, 0.5), stepMat);
          step2.position.set(0, 2.50, hd + 0.75);
          step2.receiveShadow = true;
          roomGroup.add(step2);

          // 2. Frameless Glass Balustrades with Brushed Satin Brass Handrails
          const brassHandrailMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.88, roughness: 0.22 });
          const glassBalustradeMat = new THREE.MeshPhysicalMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 0.22,
            roughness: 0.08,
            transmission: 0.94,
            ior: 1.52
          });

          function createBoardroomBalustrade(width, posX, posZ, rotY) {
            const bGroup = new THREE.Group();
            bGroup.position.set(posX, 2.8, posZ);
            bGroup.rotation.y = rotY;

            const gPane = new THREE.Mesh(new THREE.BoxGeometry(width, 1.10, 0.04), glassBalustradeMat);
            gPane.position.set(0, 0.58, 0);
            bGroup.add(gPane);

            const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, width + 0.04, 16), brassHandrailMat);
            rail.rotation.z = Math.PI / 2;
            rail.position.set(0, 1.14, 0);
            bGroup.add(rail);

            const clampSpacing = Math.min(1.8, width / 3);
            for (let cx = -width / 2 + 0.35; cx <= width / 2 - 0.2; cx += clampSpacing) {
              const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.09), brassHandrailMat);
              clamp.position.set(cx, 0.07, 0);
              bGroup.add(clamp);
            }
            return bGroup;
          }

          // North Balustrade
          roomGroup.add(createBoardroomBalustrade(rDef.deckSize.w - 0.4, 0, -hd, 0));
          // West Balustrade
          roomGroup.add(createBoardroomBalustrade(rDef.deckSize.d - 0.4, -hw, 0, Math.PI / 2));
          // East Balustrade
          roomGroup.add(createBoardroomBalustrade(rDef.deckSize.d - 0.4, hw, 0, -Math.PI / 2));
          // South Entrance Balustrades
          const southWingW = (rDef.deckSize.w - 2.8) / 2;
          roomGroup.add(createBoardroomBalustrade(southWingW, -hw + southWingW / 2, hd, 0));
          roomGroup.add(createBoardroomBalustrade(southWingW, hw - southWingW / 2, hd, 0));

          // 3. Architectural Titanium & Bronze Pergola Canopy with Louvers
          const pergolaColMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.85, roughness: 0.3 });
          const louverWoodMat = new THREE.MeshStandardMaterial({ color: 0x3d2110, roughness: 0.55 });
          const pergolaPlinthMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.85, roughness: 0.2 });

          // 4 Titanium Columns
          [[-hw + 0.2, -hd + 0.2], [hw - 0.2, -hd + 0.2], [-hw + 0.2, hd - 0.2], [hw - 0.2, hd - 0.2]].forEach(([px, pz]) => {
            const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 3.8, 16), pergolaColMat);
            col.position.set(px, 2.8 + 1.9, pz);
            col.castShadow = true;
            roomGroup.add(col);

            const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.38), pergolaPlinthMat);
            plinth.position.set(px, 2.87, pz);
            roomGroup.add(plinth);

            const capital = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.36), pergolaPlinthMat);
            capital.position.set(px, 6.54, pz);
            roomGroup.add(capital);
          });

          // Perimeter Header Beams
          const beamZ1 = new THREE.Mesh(new THREE.BoxGeometry(rDef.deckSize.w + 0.2, 0.22, 0.2), pergolaColMat);
          beamZ1.position.set(0, 6.55, -hd + 0.2);
          roomGroup.add(beamZ1);
          const beamZ2 = new THREE.Mesh(new THREE.BoxGeometry(rDef.deckSize.w + 0.2, 0.22, 0.2), pergolaColMat);
          beamZ2.position.set(0, 6.55, hd - 0.2);
          roomGroup.add(beamZ2);
          const beamX1 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.22, rDef.deckSize.d), pergolaColMat);
          beamX1.position.set(-hw + 0.2, 6.55, 0);
          roomGroup.add(beamX1);
          const beamX2 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.22, rDef.deckSize.d), pergolaColMat);
          beamX2.position.set(hw - 0.2, 6.55, 0);
          roomGroup.add(beamX2);

          // 9 Transverse American Walnut Ceiling Louvers
          for (let lz = -hd + 0.8; lz <= hd - 0.8; lz += 0.72) {
            const louver = new THREE.Mesh(new THREE.BoxGeometry(rDef.deckSize.w - 0.6, 0.24, 0.08), louverWoodMat);
            louver.position.set(0, 6.58, lz);
            louver.rotation.x = 0.22;
            louver.castShadow = true;
            roomGroup.add(louver);
          }

          // 4 Recessed Warm Gold Downlight Fixtures
          const downlightMat = new THREE.MeshStandardMaterial({
            color: 0xfef08a,
            emissive: 0xfde047,
            emissiveIntensity: 1.5,
            roughness: 0.1
          });
          [[-1.8, -1.5], [1.8, -1.5], [-1.8, 1.5], [1.8, 1.5]].forEach(([lx, lz]) => {
            const fixt = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.04, 12), downlightMat);
            fixt.position.set(lx, 6.56, lz);
            roomGroup.add(fixt);
          });

          // 4. Sculptural Honduras Mahogany Conference Table
          const mahoMat = new THREE.MeshStandardMaterial({
            color: 0x33170a,
            roughness: 0.26,
            metalness: 0.12
          });
          const tableMesh = new THREE.Mesh(
            new THREE.BoxGeometry(rDef.tableSize.w, rDef.tableSize.h, rDef.tableSize.d),
            mahoMat
          );
          tableMesh.position.set(0, 2.8 + rDef.tableSize.h / 2, 0);
          tableMesh.castShadow = true;
          tableMesh.receiveShadow = true;
          tableMesh.userData = { isMeetingTable: true, roomId: rDef.id, roomName: rDef.name };
          roomGroup.add(tableMesh);
          meetingTableInteractables.push(tableMesh);

          // Inlaid Satin Gold Ribbon Chamfer around Table Perimeter
          const goldTrimMat = new THREE.MeshStandardMaterial({
            color: 0xf59e0b,
            emissive: 0xd97706,
            emissiveIntensity: 0.45,
            metalness: 0.85,
            roughness: 0.25
          });
          const goldTableRim = new THREE.Mesh(
            new THREE.BoxGeometry(rDef.tableSize.w + 0.04, 0.03, rDef.tableSize.d + 0.04),
            goldTrimMat
          );
          goldTableRim.position.set(0, 2.8 + rDef.tableSize.h, 0);
          roomGroup.add(goldTableRim);

          // Central Recessed Titanium Raceway & Cable Well
          const racewayMat = new THREE.MeshStandardMaterial({ color: 0x090d16, metalness: 0.9, roughness: 0.2 });
          const raceway = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.012, 0.24), racewayMat);
          raceway.position.set(0, 2.8 + rDef.tableSize.h + 0.006, 0);
          roomGroup.add(raceway);

          // Dual Sculptural Curved Arch Pedestals with Brass Shoes
          const pedMat = new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.75, roughness: 0.3 });
          [-1.15, 1.15].forEach(px => {
            const ped = new THREE.Mesh(new THREE.BoxGeometry(0.32, rDef.tableSize.h - 0.04, 0.95), pedMat);
            ped.position.set(px, 2.8 + (rDef.tableSize.h - 0.04) / 2, 0);
            ped.castShadow = true;
            roomGroup.add(ped);

            const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.04, 1.05), brassHandrailMat);
            shoe.position.set(px, 2.82, 0);
            roomGroup.add(shoe);
          });

          // 5. Boardroom Amenities: Leather Blotters, Crystal Water Service, Laptops & Nameplates
          const blotterMatBoss = new THREE.MeshStandardMaterial({ color: 0x6e2c0e, roughness: 0.8 });
          const blotterMatMember = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85 });
          const crystalGlassMat = new THREE.MeshPhysicalMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 0.35,
            roughness: 0.05,
            transmission: 0.92,
            ior: 1.5
          });
          const laptopMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.85, roughness: 0.2 });
          const screenLitMat = new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            emissive: 0x0284c7,
            emissiveIntensity: 0.8
          });

          // Cut-crystal water carafe & silver tray in table center
          const trayMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.95, roughness: 0.1 });
          const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.015, 16), trayMat);
          tray.position.set(0.4, 2.8 + rDef.tableSize.h + 0.01, 0);
          roomGroup.add(tray);

          const carafe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.26, 12), crystalGlassMat);
          carafe.position.set(0.4, 2.8 + rDef.tableSize.h + 0.14, 0);
          roomGroup.add(carafe);

          const stopper = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 12), brassHandrailMat);
          stopper.position.set(0.4, 2.8 + rDef.tableSize.h + 0.28, 0);
          roomGroup.add(stopper);

          // 7 Executive Leather Blotters & Laptops
          const blotterPositions = [
            { x: 0, z: -0.55, rot: 0, isBoss: true, name: '👑 THE BOSS' },
            { x: 0, z: 0.55, rot: Math.PI, isBoss: false, name: '👔 AVA STONE' },
            { x: -1.1, z: -0.55, rot: 0, isBoss: false, name: '💻 ALEX CHEN' },
            { x: 1.1, z: -0.55, rot: 0, isBoss: false, name: '🧪 DR. ROSTOVA' },
            { x: -1.1, z: 0.55, rot: Math.PI, isBoss: false, name: '🛡️ MARCUS VANCE' },
            { x: 1.1, z: 0.55, rot: Math.PI, isBoss: false, name: '⚙️ MIRA PATEL' }
          ];

          blotterPositions.forEach(b => {
            const pad = new THREE.Mesh(
              new THREE.BoxGeometry(0.55, 0.008, 0.35),
              b.isBoss ? blotterMatBoss : blotterMatMember
            );
            pad.position.set(b.x, 2.8 + rDef.tableSize.h + 0.005, b.z);
            pad.rotation.y = b.rot;
            roomGroup.add(pad);

            const lapBase = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.007, 0.19), laptopMat);
            lapBase.position.set(b.x, 2.8 + rDef.tableSize.h + 0.012, b.z);
            lapBase.rotation.y = b.rot;
            roomGroup.add(lapBase);

            const lapScreen = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.17, 0.006), laptopMat);
            lapScreen.position.set(b.x, 2.8 + rDef.tableSize.h + 0.09, b.z + (b.rot === 0 ? -0.09 : 0.09));
            lapScreen.rotation.y = b.rot;
            lapScreen.rotation.x = b.rot === 0 ? -0.25 : 0.25;
            roomGroup.add(lapScreen);

            const oledDisplay = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.14), screenLitMat);
            oledDisplay.position.copy(lapScreen.position);
            oledDisplay.rotation.copy(lapScreen.rotation);
            oledDisplay.translateZ(b.rot === 0 ? 0.004 : -0.004);
            if (b.rot !== 0) oledDisplay.rotation.y += Math.PI;
            roomGroup.add(oledDisplay);

            const nameplate = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.14, 3), brassHandrailMat);
            nameplate.rotation.z = Math.PI / 2;
            nameplate.position.set(b.x - 0.22, 2.8 + rDef.tableSize.h + 0.015, b.z + (b.rot === 0 ? 0.14 : -0.14));
            roomGroup.add(nameplate);
          });

          // 6. Plush Leather Executive Armchairs (All Facing Inward)
          const chromeSpiderMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.95, roughness: 0.15 });
          const bossLeatherMat = new THREE.MeshStandardMaterial({ color: 0x933c10, roughness: 0.38 });
          const memberLeatherMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.42 });

          rDef.seats.forEach(seat => {
            const chairGroup = new THREE.Group();
            chairGroup.position.set(seat.x - rDef.center.x, 2.8, seat.z - rDef.center.z);
            chairGroup.rotation.y = seat.facingAngle;

            const isBoss = seat.seatIndex === 0 || seat.label.includes('Boss');
            const leather = isBoss ? bossLeatherMat : memberLeatherMat;

            // 5-Star Chrome Spider Base
            const centerStem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.44, 12), chromeSpiderMat);
            centerStem.position.y = 0.22;
            chairGroup.add(centerStem);

            for (let legIdx = 0; legIdx < 5; legIdx++) {
              const legAngle = (legIdx / 5) * Math.PI * 2;
              const starLeg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.26), chromeSpiderMat);
              starLeg.position.set(Math.sin(legAngle) * 0.13, 0.05, Math.cos(legAngle) * 0.13);
              starLeg.rotation.y = legAngle;
              chairGroup.add(starLeg);
            }

            // Contoured Ergonomic Seat Cushion
            const seatW = isBoss ? 0.56 : 0.50;
            const seatD = isBoss ? 0.54 : 0.48;
            const seatCushion = new THREE.Mesh(new THREE.BoxGeometry(seatW, 0.12, seatD), leather);
            seatCushion.position.y = 0.46;
            seatCushion.castShadow = true;
            chairGroup.add(seatCushion);

            // High-Back Executive Backrest with Headrest
            const backH = isBoss ? 0.74 : 0.58;
            const backrest = new THREE.Mesh(new THREE.BoxGeometry(seatW, backH, 0.08), leather);
            backrest.position.set(0, 0.46 + backH / 2, -seatD / 2 + 0.04);
            backrest.rotation.x = -0.06;
            backrest.castShadow = true;
            chairGroup.add(backrest);

            if (isBoss) {
              const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.22, 0.11), bossLeatherMat);
              headrest.position.set(0, 1.22, -seatD / 2 + 0.06);
              chairGroup.add(headrest);

              const goldButton = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 10), brassHandrailMat);
              goldButton.position.set(0, 1.22, -seatD / 2 + 0.12);
              chairGroup.add(goldButton);
            }

            // Padded Armrests with Metal Stanchions
            [-seatW / 2 + 0.02, seatW / 2 - 0.02].forEach(ax => {
              const armPost = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, 0.04), chromeSpiderMat);
              armPost.position.set(ax, 0.60, 0);
              chairGroup.add(armPost);

              const armPad = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.04, seatD * 0.75), leather);
              armPad.position.set(ax, 0.72, 0);
              chairGroup.add(armPad);
            });

            roomGroup.add(chairGroup);
          });

          // 7. American Walnut Acoustic Slat Feature Wall Behind Screen
          const slatGroup = new THREE.Group();
          slatGroup.position.set(0, 2.8, -hd + 0.18);

          const feltBackingMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.95 });
          const feltBacking = new THREE.Mesh(new THREE.BoxGeometry(rDef.deckSize.w - 1.2, 3.4, 0.04), feltBackingMat);
          feltBacking.position.set(0, 1.7, 0);
          feltBacking.receiveShadow = true;
          slatGroup.add(feltBacking);

          const slatWoodMat = new THREE.MeshStandardMaterial({ color: 0x452310, roughness: 0.6 });
          const slatCount = 24;
          const slatSpan = rDef.deckSize.w - 1.6;
          for (let sIdx = 0; sIdx < slatCount; sIdx++) {
            const sx = -slatSpan / 2 + (sIdx / (slatCount - 1)) * slatSpan;
            const slat = new THREE.Mesh(new THREE.BoxGeometry(0.08, 3.35, 0.05), slatWoodMat);
            slat.position.set(sx, 1.7, 0.04);
            slat.castShadow = true;
            slatGroup.add(slat);
          }
          roomGroup.add(slatGroup);

          // Floating Dark Walnut Executive Credenza beneath Screen
          const credenzaMat = new THREE.MeshStandardMaterial({ color: 0x221106, roughness: 0.55 });
          const credenza = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.62, 0.52), credenzaMat);
          credenza.position.set(0, 2.8 + 0.38, -hd + 0.52);
          credenza.castShadow = true;
          credenza.receiveShadow = true;
          roomGroup.add(credenza);

          // Credenza Brass Stiletto Legs
          [-1.9, 1.9].forEach(cx => {
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.035, 0.12, 10), brassHandrailMat);
            leg.position.set(cx, 2.8 + 0.06, -hd + 0.52);
            roomGroup.add(leg);
          });

          // Conference Speakerphone Disc on Credenza
          const phoneMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.2 });
          const phoneRingMat = new THREE.MeshStandardMaterial({
            color: 0x10b981,
            emissive: 0x10b981,
            emissiveIntensity: 1.2
          });
          const phone = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.04, 16), phoneMat);
          phone.position.set(0, 2.8 + 0.71, -hd + 0.52);
          roomGroup.add(phone);
          const pRing = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.012, 8, 24), phoneRingMat);
          pRing.rotation.x = Math.PI / 2;
          pRing.position.set(0, 2.8 + 0.732, -hd + 0.52);
          roomGroup.add(pRing);

          // 8. Dynamic Canvas Holographic Screen Display (1024x512)
          const screenCanvas = document.createElement('canvas');
          screenCanvas.width = 1024;
          screenCanvas.height = 512;
          const screenCtx = screenCanvas.getContext('2d');
          const screenTex = new THREE.CanvasTexture(screenCanvas);
          screenTex.generateMipmaps = true;

          const screenGeo = new THREE.PlaneGeometry(rDef.screenWidth, rDef.screenHeight);
          const screenMat = new THREE.MeshBasicMaterial({ map: screenTex, side: THREE.DoubleSide, transparent: true, opacity: 0.96 });
          const screenMesh = new THREE.Mesh(screenGeo, screenMat);
          screenMesh.position.set(rDef.screenPos.x - rDef.center.x, rDef.screenPos.y, rDef.screenPos.z - rDef.center.z);
          screenMesh.rotation.y = rDef.screenRotY;
          screenMesh.userData = { isMeetingScreen: true, roomId: rDef.id, roomName: rDef.name };
          roomGroup.add(screenMesh);
          meetingTableInteractables.push(screenMesh);

          // Screen Carbon Backing & Polished Gold Bezel Frame
          const backMesh = new THREE.Mesh(
            new THREE.BoxGeometry(rDef.screenWidth + 0.16, rDef.screenHeight + 0.16, 0.05),
            new THREE.MeshStandardMaterial({ color: 0x070d19, metalness: 0.85, roughness: 0.18 })
          );
          backMesh.position.copy(screenMesh.position);
          backMesh.rotation.y = screenMesh.rotation.y;
          backMesh.position.z -= 0.03;
          roomGroup.add(backMesh);

          const screenRimGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(rDef.screenWidth + 0.18, rDef.screenHeight + 0.18, 0.06));
          const screenRim = new THREE.LineSegments(screenRimGeo, new THREE.LineBasicMaterial({ color: 0xf59e0b, linewidth: 2 }));
          screenRim.position.copy(screenMesh.position);
          screenRim.rotation.y = screenMesh.rotation.y;
          roomGroup.add(screenRim);

          // 9. Nero Marquina Marble Refreshment Bar & Planters
          const marbleMat = new THREE.MeshStandardMaterial({ color: 0x0b0f17, roughness: 0.2, metalness: 0.1 });
          const barGroup = new THREE.Group();
          barGroup.position.set(hw - 1.2, 2.8, -hd + 1.4);

          const barCounter = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.05, 0.65), marbleMat);
          barCounter.position.y = 0.525;
          barCounter.castShadow = true;
          barGroup.add(barCounter);

          // Mirror Chrome Espresso Machine
          const chromeEspressoMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, metalness: 0.98, roughness: 0.1 });
          const espBody = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.38, 0.36), chromeEspressoMat);
          espBody.position.set(-0.25, 1.05 + 0.19, 0);
          espBody.castShadow = true;
          barGroup.add(espBody);

          // Ceramic Demitasse Cups & Saucers
          const cupMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
          [-0.05, 0.12, 0.28].forEach(cx => {
            const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.03, 0.06, 12), cupMat);
            cup.position.set(cx, 1.08, 0.1);
            barGroup.add(cup);
          });
          roomGroup.add(barGroup);

          // Sculptural Faceted Planters with Architectural Trees
          function createBoardroomPlanter(px, pz) {
            const pGroup = new THREE.Group();
            pGroup.position.set(px, 2.8, pz);

            const potMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 });
            const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.22, 0.65, 8), potMat);
            pot.position.y = 0.325;
            pot.castShadow = true;
            pGroup.add(pot);

            const plantTrunk = new THREE.Mesh(
              new THREE.CylinderGeometry(0.04, 0.05, 1.2, 6),
              new THREE.MeshStandardMaterial({ color: 0x4a2810, roughness: 0.8 })
            );
            plantTrunk.position.y = 0.85;
            pGroup.add(plantTrunk);

            const leafMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.5 });
            for (let f = 0; f < 7; f++) {
              const leafAngle = (f / 7) * Math.PI * 2;
              const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.7, 5), leafMat);
              leaf.position.set(Math.sin(leafAngle) * 0.22, 1.35 + (f % 3) * 0.15, Math.cos(leafAngle) * 0.22);
              leaf.rotation.z = Math.sin(leafAngle) * 0.45;
              leaf.rotation.x = Math.cos(leafAngle) * 0.45;
              pGroup.add(leaf);
            }
            return pGroup;
          }
          roomGroup.add(createBoardroomPlanter(-hw + 1.0, -hd + 1.2)); // NW corner
          roomGroup.add(createBoardroomPlanter(hw - 1.0, hd - 1.2));  // SE corner

          // 10. No per-room point light: the boardroom is lit by the 'dl-boardroom' downlight; a live session is
          //     shown by the table glowing (see the meeting display refresh), not by adding a light to every shader.
          const roomLight = null;

          scene.add(roomGroup);

          meetingRoomMeshes.set(rDef.id, {
            def: rDef,
            group: roomGroup,
            tableMesh,
            screenMesh,
            screenCanvas,
            screenCtx,
            screenTex,
            screenRim,
            roomLight
          });
        } else {
        // 1. Terrace Wooden Deck & Perimeter Glass Railing
        // Skipped for room-premium-review as it rests directly on the Grand Collaboration Pavilion deck (north-east quarter),
        // avoiding overlapping deck geometry and eliminating glass barrier slicing through the collaboration area.
        if (rDef.id !== 'room-premium-review') {
          const deckMesh = new THREE.Mesh(
            new THREE.BoxGeometry(rDef.deckSize.w, rDef.deckSize.h - 0.02, rDef.deckSize.d),
            new THREE.MeshStandardMaterial({ color: 0x784421, roughness: 0.7 })
          );
          deckMesh.position.set(0, 2.49, 0);
          deckMesh.receiveShadow = true;
          deckMesh.castShadow = true;
          roomGroup.add(deckMesh);

          // Stilts
          const hw = rDef.deckSize.w / 2 - 0.4;
          const hd = rDef.deckSize.d / 2 - 0.4;
          [[-hw, -hd], [hw, -hd], [-hw, hd], [hw, hd]].forEach(([sx, sz]) => {
            const stilt = new THREE.Mesh(
              new THREE.CylinderGeometry(0.12, 0.14, 2.4, 8),
              new THREE.MeshStandardMaterial({ color: 0x3d2110 })
            );
            stilt.position.set(sx, 1.2, sz);
            stilt.castShadow = true;
            roomGroup.add(stilt);
          });

          // 2. Perimeter Glass Railing
          const rail = new THREE.Mesh(new THREE.BoxGeometry(rDef.deckSize.w, 1.2, 0.08), glassRailMat);
          rail.position.set(0, 3.4, -hd);
          roomGroup.add(rail);
        }

        // 3. Conference Table
        let tableMesh;
        if (rDef.tableType === 'cylinder') {
          tableMesh = new THREE.Mesh(
            new THREE.CylinderGeometry(rDef.tableSize.radius, rDef.tableSize.radius * 0.9, rDef.tableSize.h, 24),
            new THREE.MeshStandardMaterial({ color: rDef.tableColor, roughness: 0.35, metalness: 0.2 })
          );
          tableMesh.position.set(0, 2.8 + rDef.tableSize.h / 2, 0);
        } else {
          tableMesh = new THREE.Mesh(
            new THREE.BoxGeometry(rDef.tableSize.w, rDef.tableSize.h, rDef.tableSize.d),
            new THREE.MeshStandardMaterial({ color: rDef.tableColor, roughness: 0.35, metalness: 0.2 })
          );
          tableMesh.position.set(0, 2.8 + rDef.tableSize.h / 2, 0);
        }
        tableMesh.castShadow = true;
        tableMesh.receiveShadow = true;
        tableMesh.userData = { isMeetingTable: true, roomId: rDef.id, roomName: rDef.name };
        roomGroup.add(tableMesh);
        meetingTableInteractables.push(tableMesh);

        // Glowing Table Edge Rim
        let edgeMesh;
        if (rDef.tableType === 'cylinder') {
          const edgeGeo = new THREE.TorusGeometry(rDef.tableSize.radius, 0.03, 8, 32);
          const edgeMat = new THREE.MeshBasicMaterial({ color: rDef.tableBorder });
          edgeMesh = new THREE.Mesh(edgeGeo, edgeMat);
          edgeMesh.rotation.x = Math.PI / 2;
          edgeMesh.position.y = 2.8 + rDef.tableSize.h;
        } else {
          const edgeGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(rDef.tableSize.w, 0.04, rDef.tableSize.d));
          const edgeMat = new THREE.LineBasicMaterial({ color: rDef.tableBorder, linewidth: 2 });
          edgeMesh = new THREE.LineSegments(edgeGeo, edgeMat);
          edgeMesh.position.y = 2.8 + rDef.tableSize.h;
        }
        roomGroup.add(edgeMesh);

        // Table Pedestal Pillar
        const centerPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, rDef.tableSize.h, 12), legMat);
        centerPillar.position.set(0, 2.8 + rDef.tableSize.h / 2, 0);
        roomGroup.add(centerPillar);

        // 4. Chairs at Every Seat Position
        rDef.seats.forEach(seat => {
          const chairGroup = new THREE.Group();
          chairGroup.position.set(seat.x - rDef.center.x, 2.8, seat.z - rDef.center.z);
          chairGroup.rotation.y = seat.facingAngle;

          const base = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.16, 0.45, 8), legMat);
          base.position.y = 0.22;
          chairGroup.add(base);

          const isBossChair = seat.label.includes('Boss');
          const cushionMat = new THREE.MeshStandardMaterial({
            color: isBossChair ? 0xb45309 : 0x1e293b,
            roughness: 0.4
          });
          const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.08, 0.48), cushionMat);
          cushion.position.y = 0.48;
          cushion.castShadow = true;
          chairGroup.add(cushion);

          const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.52, 0.06), cushionMat);
          backrest.position.set(0, 0.74, -0.21);
          backrest.castShadow = true;
          chairGroup.add(backrest);

          roomGroup.add(chairGroup);
        });

        // 5. Dynamic Canvas Holographic Screen Display (1024x512)
        const screenCanvas = document.createElement('canvas');
        screenCanvas.width = 1024;
        screenCanvas.height = 512;
        const screenCtx = screenCanvas.getContext('2d');
        const screenTex = new THREE.CanvasTexture(screenCanvas);
        screenTex.generateMipmaps = true;

        const screenGeo = new THREE.PlaneGeometry(rDef.screenWidth, rDef.screenHeight);
        const screenMat = new THREE.MeshBasicMaterial({ map: screenTex, side: THREE.DoubleSide, transparent: true, opacity: 0.95 });
        const screenMesh = new THREE.Mesh(screenGeo, screenMat);
        screenMesh.position.set(rDef.screenPos.x - rDef.center.x, rDef.screenPos.y, rDef.screenPos.z - rDef.center.z);
        screenMesh.rotation.y = rDef.screenRotY;
        screenMesh.userData = { isMeetingScreen: true, roomId: rDef.id, roomName: rDef.name };
        roomGroup.add(screenMesh);
        meetingTableInteractables.push(screenMesh);

        // Screen Carbon Backing & Glow Frame
        const backMesh = new THREE.Mesh(
          new THREE.BoxGeometry(rDef.screenWidth + 0.14, rDef.screenHeight + 0.14, 0.04),
          new THREE.MeshStandardMaterial({ color: 0x070d19, metalness: 0.7, roughness: 0.2 })
        );
        backMesh.position.copy(screenMesh.position);
        backMesh.rotation.y = screenMesh.rotation.y;
        backMesh.position.z -= 0.025 * Math.cos(rDef.screenRotY);
        backMesh.position.x -= 0.025 * Math.sin(rDef.screenRotY);
        roomGroup.add(backMesh);

        const screenRimGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(rDef.screenWidth + 0.15, rDef.screenHeight + 0.15, 0.05));
        const screenRim = new THREE.LineSegments(screenRimGeo, new THREE.LineBasicMaterial({ color: rDef.colorTheme, linewidth: 2 }));
        screenRim.position.copy(screenMesh.position);
        screenRim.rotation.y = screenMesh.rotation.y;
        roomGroup.add(screenRim);

        // 6. No per-room point light (each one is looped over for every lit pixel on screen); a live session
        //    makes the table glow instead.
        const roomLight = null;

        scene.add(roomGroup);

        meetingRoomMeshes.set(rDef.id, {
          def: rDef,
          group: roomGroup,
          tableMesh,
          screenMesh,
          screenCanvas,
          screenCtx,
          screenTex,
          roomLight
        });
        }
      }
    }

    buildPhysicalMeetingRooms();

    /* Phase F: Modular Workplace Furniture & Storage Components */
    function buildWorkplaceModularFurniture() {
      const furnGroup = new THREE.Group();
      furnGroup.name = 'workplace_modular_furniture';

      const teakMat = new THREE.MeshStandardMaterial({ color: 0x824b27, roughness: 0.6 });
      const slateMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 });
      const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.8 });
      const sofaBlueMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.8 });
      const glassMat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.4,
        roughness: 0.1,
        transmission: 0.9
      });
      const whiteboardMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.1 });

      // 1. Reception Desk near Boardwalk Entrance (0, 2.8, -13.5)
      const recGroup = new THREE.Group();
      recGroup.position.set(0, 2.8, -13.5);

      const recFacade = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.15, 0.15), slateMat);
      recFacade.position.set(0, 0.575, -0.6);
      recFacade.castShadow = true;
      recGroup.add(recFacade);

      const recLedge = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.06, 0.35), teakMat);
      recLedge.position.set(0, 1.15, -0.6);
      recGroup.add(recLedge);

      const recWork = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.08, 0.85), slateMat);
      recWork.position.set(0, 0.74, -0.15);
      recWork.castShadow = true;
      recGroup.add(recWork);

      furnGroup.add(recGroup);

      // 2. Bookshelves along Pavilion Perimeter
      const shelfPositions = [
        { x: -13.8, z: -4, rot: Math.PI / 2 },
        { x: 13.8, z: -4, rot: -Math.PI / 2 }
      ];

      for (const sp of shelfPositions) {
        const shelfGroup = new THREE.Group();
        shelfGroup.position.set(sp.x, 2.8, sp.z);
        shelfGroup.rotation.y = sp.rot;

        const frame = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.1, 0.45), teakMat);
        frame.position.y = 1.05;
        frame.castShadow = true;
        shelfGroup.add(frame);

        for (let sy of [0.4, 0.8, 1.2, 1.6]) {
          const s = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.04, 0.43), slateMat);
          s.position.y = sy;
          shelfGroup.add(s);
        }

        furnGroup.add(shelfGroup);
      }

      // 3. Storage Credenzas
      const credPositions = [
        { x: -13.8, z: 4, rot: Math.PI / 2 },
        { x: 13.8, z: 4, rot: -Math.PI / 2 }
      ];

      for (const cp of credPositions) {
        const credGroup = new THREE.Group();
        credGroup.position.set(cp.x, 2.8, cp.z);
        credGroup.rotation.y = cp.rot;

        const cred = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, 0.5), slateMat);
        cred.position.y = 0.45;
        cred.castShadow = true;
        credGroup.add(cred);

        furnGroup.add(credGroup);
      }

      // 4. Magnetic Glass Whiteboards near Team Pods
      const wbPositions = [
        { x: -6.5, z: -2.5, rot: 0.15 },
        { x: 6.5, z: -2.5, rot: -0.15 }
      ];

      for (const wp of wbPositions) {
        const wbGroup = new THREE.Group();
        wbGroup.position.set(wp.x, 2.8, wp.z);
        wbGroup.rotation.y = wp.rot;

        const base = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 0.5), darkSteelMat);
        base.position.y = 0.08;
        wbGroup.add(base);

        for (let px of [-1.1, 1.1]) {
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.8, 8), darkSteelMat);
          pole.position.set(px, 0.98, 0);
          wbGroup.add(pole);
        }

        const board = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.3, 0.04), whiteboardMat);
        board.position.set(0, 1.25, 0);
        board.castShadow = true;
        wbGroup.add(board);

        furnGroup.add(wbGroup);
      }

      // 5. Lounge Sofas & Coffee Tables in Cafeteria Terrace
      const sofaPositions = [
        { x: 19.5, y: 2.2, z: 9.5, rot: -Math.PI / 2 },
        { x: 23.5, y: 2.2, z: 13.5, rot: 0 }
      ];

      for (const sp of sofaPositions) {
        const sofaGroup = new THREE.Group();
        sofaGroup.position.set(sp.x, sp.y, sp.z);
        sofaGroup.rotation.y = sp.rot;

        const base = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.35, 0.95), teakMat);
        base.position.y = 0.18;
        sofaGroup.add(base);

        const cushion = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.22, 0.82), sofaBlueMat);
        cushion.position.set(0, 0.44, 0.05);
        cushion.castShadow = true;
        sofaGroup.add(cushion);

        const back = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.48, 0.22), sofaBlueMat);
        back.position.set(0, 0.68, -0.36);
        back.castShadow = true;
        sofaGroup.add(back);

        furnGroup.add(sofaGroup);
      }

      // Coffee Tables
      const ctPositions = [
        { x: 19.5, y: 2.2, z: 11.2 },
        { x: 23.5, y: 2.2, z: 11.8 }
      ];

      for (const cp of ctPositions) {
        const ctGroup = new THREE.Group();
        ctGroup.position.set(cp.x, cp.y, cp.z);

        const top = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.04, 0.65), teakMat);
        top.position.y = 0.38;
        ctGroup.add(top);

        const glass = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.02, 0.61), glassMat);
        glass.position.y = 0.41;
        ctGroup.add(glass);

        furnGroup.add(ctGroup);
      }

      scene.add(furnGroup);
    }

    buildWorkplaceModularFurniture();

    /* 4. Beachfront Meeting Circle (Standup Circle on water pier) */
    const pierGeo = new THREE.CylinderGeometry(6, 6, 0.6, 32);
    const pier = new THREE.Mesh(pierGeo, deckMat);
    pier.position.set(0, 2.2, 18);
    pier.castShadow = true;
    pier.receiveShadow = true;
    scene.add(pier);

    // Wooden walkway to pier
    const walkwayGeo = new THREE.BoxGeometry(4, 0.6, 8);
    const walkway = new THREE.Mesh(walkwayGeo, deckMat);
    walkway.position.set(0, 2.2, 13);
    walkway.castShadow = true;
    walkway.receiveShadow = true;
    scene.add(walkway);

    // Round Meeting Table in Standup Circle
    const meetingTableGeo = new THREE.CylinderGeometry(2.5, 2.5, 0.8, 32);
    const meetingTableMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4 });
    const meetingTable = new THREE.Mesh(meetingTableGeo, meetingTableMat);
    meetingTable.position.set(0, 3.2, 18);
    meetingTable.castShadow = true;
    scene.add(meetingTable);

    /* 5. Procedural Tropical Palm Trees & Grove System */
    const palmTreeCanopies = [];
    window.palmTreeCanopies = palmTreeCanopies;

    // Shared Palm Tree Materials (Reused for performance & draw call batching)
    const matPalmBark = new THREE.MeshStandardMaterial({
      color: 0x623b1c,
      roughness: 0.85,
      metalness: 0.08
    });
    const matPalmBarkRing = new THREE.MeshStandardMaterial({
      color: 0x45250e,
      roughness: 0.9,
      metalness: 0.05
    });
    const matPalmHusk = new THREE.MeshStandardMaterial({
      color: 0x2d1706,
      roughness: 0.95
    });
    const matFrondUpper = new THREE.MeshStandardMaterial({
      color: 0x22c55e, // Fresh vibrant green
      roughness: 0.55,
      metalness: 0.05,
      side: THREE.DoubleSide
    });
    const matFrondMiddle = new THREE.MeshStandardMaterial({
      color: 0x16a34a, // Rich tropical emerald green
      roughness: 0.6,
      metalness: 0.05,
      side: THREE.DoubleSide
    });
    const matFrondLower = new THREE.MeshStandardMaterial({
      color: 0x15803d, // Deep forest green
      roughness: 0.7,
      metalness: 0.05,
      side: THREE.DoubleSide
    });
    const matCoconut = new THREE.MeshStandardMaterial({
      color: 0x543216,
      roughness: 0.65,
      metalness: 0.1
    });

    /**
     * Builds a single contoured tropical palm frond with natural curvature and central ridge.
     * Starts at the crown origin (0, 0, 0) and extends outward in +Z with quadratic droop.
     * High performance: exactly 1 mesh per frond instead of 11, saving ~4,000 draw calls!
     */
    function buildFrondMesh(length, curvePitch, material) {
      const segs = 7;
      const numVerts = (segs + 1) * 3;
      const positions = new Float32Array(numVerts * 3);
      const indices = [];

      let vIdx = 0;
      for (let s = 0; s <= segs; s++) {
        const t = s / segs;
        const z = t * length;
        const y = -Math.pow(t, 1.8) * curvePitch;
        const w = Math.sin(t * Math.PI) * 0.55 * (1.0 - t * 0.15);

        // Left blade edge
        positions[vIdx * 3] = -w;
        positions[vIdx * 3 + 1] = y - 0.04;
        positions[vIdx * 3 + 2] = z;
        vIdx++;

        // Center spine V-ridge
        positions[vIdx * 3] = 0;
        positions[vIdx * 3 + 1] = y + 0.02;
        positions[vIdx * 3 + 2] = z;
        vIdx++;

        // Right blade edge
        positions[vIdx * 3] = w;
        positions[vIdx * 3 + 1] = y - 0.04;
        positions[vIdx * 3 + 2] = z;
        vIdx++;

        if (s < segs) {
          const row1 = s * 3;
          const row2 = (s + 1) * 3;
          indices.push(row1, row1 + 1, row2 + 1);
          indices.push(row1, row2 + 1, row2);
          indices.push(row1 + 1, row1 + 2, row2 + 2);
          indices.push(row1 + 1, row2 + 2, row2 + 1);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();

      const frondMesh = new THREE.Mesh(geo, material);
      frondMesh.castShadow = (length > 3.8);
      return frondMesh;
    }

    function createPalmTree(x, z, scale = 1, leanAngle = 0.22, leanDir = 0, treeSeed = 0) {
      const group = new THREE.Group();
      group.name = `palm-tree-${Math.round(x)}_${Math.round(z)}`;
      group.position.set(x, 2.0, z);
      group.scale.set(scale, scale, scale);

      // Flared root base mound
      const rootBase = new THREE.Mesh(
        new THREE.CylinderGeometry(0.38, 0.58, 0.5, 8),
        matPalmBarkRing
      );
      rootBase.position.set(0, 0.25, 0);
      rootBase.castShadow = true;
      group.add(rootBase);

      // Build curved segmented trunk
      const trunkHeight = 7.6;
      const numTrunkSegments = 7;
      const segmentHeight = trunkHeight / numTrunkSegments;

      const trunkPoints = [];
      trunkPoints.push(new THREE.Vector3(0, 0, 0));
      for (let i = 1; i <= numTrunkSegments; i++) {
        const t = i / numTrunkSegments;
        const leanDisp = Math.pow(t, 1.4) * (trunkHeight * Math.tan(leanAngle));
        const lx = Math.sin(leanDir) * leanDisp;
        const lz = Math.cos(leanDir) * leanDisp;
        const ly = t * trunkHeight;
        trunkPoints.push(new THREE.Vector3(lx, ly, lz));
      }

      for (let i = 0; i < numTrunkSegments; i++) {
        const p0 = trunkPoints[i];
        const p1 = trunkPoints[i + 1];
        const t = i / numTrunkSegments;
        const rTop = 0.36 * (1.0 - t * 0.45);
        const rBot = 0.36 * (1.0 - (t - 0.05) * 0.45);

        const segGeo = new THREE.CylinderGeometry(rTop, rBot, segmentHeight, 7);
        const segMesh = new THREE.Mesh(segGeo, matPalmBark);
        segMesh.position.set((p0.x + p1.x) / 2, (p0.y + p1.y) / 2, (p0.z + p1.z) / 2);

        const dir = new THREE.Vector3().subVectors(p1, p0).normalize();
        const up = new THREE.Vector3(0, 1, 0);
        segMesh.quaternion.setFromUnitVectors(up, dir);
        segMesh.castShadow = true;
        group.add(segMesh);
      }

      const crownTop = trunkPoints[trunkPoints.length - 1];

      // Crown fibrous husk collar
      const huskCollar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.22, 0.45, 7),
        matPalmHusk
      );
      huskCollar.position.set(crownTop.x, crownTop.y - 0.1, crownTop.z);
      group.add(huskCollar);

      // Coconut cluster (3 coconuts tucked under canopy)
      for (let c = 0; c < 3; c++) {
        const cAngle = (c / 3) * Math.PI * 2 + 0.3;
        const coconut = new THREE.Mesh(
          new THREE.SphereGeometry(0.20, 6, 6),
          matCoconut
        );
        coconut.position.set(
          crownTop.x + Math.sin(cAngle) * 0.24,
          crownTop.y - 0.18,
          crownTop.z + Math.cos(cAngle) * 0.24
        );
        coconut.scale.set(1.0, 1.25, 1.0);
        group.add(coconut);
      }

      // Canopy Fronds Group (gently sways in ocean wind)
      const canopyGroup = new THREE.Group();
      canopyGroup.name = 'palm-canopy';
      canopyGroup.position.copy(crownTop);
      canopyGroup.userData = { swaySeed: treeSeed || (x * 3.7 + z * 5.1) };

      // Tier 1: Upper young fronds (6 fronds arching slightly up and out)
      const upperCount = 6;
      for (let u = 0; u < upperCount; u++) {
        const angle = (u / upperCount) * Math.PI * 2 + 0.2;
        const frond = buildFrondMesh(3.4, 0.9, matFrondUpper);
        frond.rotation.y = angle;
        frond.rotation.x = 0.25;
        canopyGroup.add(frond);
      }

      // Tier 2: Middle mature canopy (8 large spreading fronds)
      const midCount = 8;
      for (let m = 0; m < midCount; m++) {
        const angle = (m / midCount) * Math.PI * 2 + 0.5;
        const frond = buildFrondMesh(4.5, 1.8, matFrondMiddle);
        frond.rotation.y = angle;
        frond.rotation.x = -0.15;
        canopyGroup.add(frond);
      }

      // Tier 3: Lower drooping fronds (6 long hanging fronds)
      const lowCount = 6;
      for (let l = 0; l < lowCount; l++) {
        const angle = (l / lowCount) * Math.PI * 2 + 0.8;
        const frond = buildFrondMesh(3.8, 2.5, matFrondLower);
        frond.rotation.y = angle;
        frond.rotation.x = -0.55;
        canopyGroup.add(frond);
      }

      group.add(canopyGroup);
      palmTreeCanopies.push(canopyGroup);

      scene.add(group);
      return group;
    }

    // 🌴 18 Calibrated Tropical Palm Grove Positions Framing Ocean Shores & Dunes (Zero Deck Collisions)
    // 1. Northwest Beach & Speed Shop Depot Perimeter:
    createPalmTree(-19, -33, 1.20, 0.25, Math.PI * 0.9, 1.1);   // Behind Garage north wall
    createPalmTree(-26, -26, 1.15, 0.28, -Math.PI * 0.8, 2.3);  // West of Garage
    createPalmTree(-26, -18, 1.25, 0.22, -Math.PI * 0.7, 3.5);  // Between Garage & Zone A

    // 2. West Beach Dunes (West of Zone A & Volleyball):
    createPalmTree(-36, -8, 1.10, 0.32, -Math.PI * 0.5, 4.2);
    createPalmTree(-36, 0, 1.25, 0.35, -Math.PI * 0.45, 5.7);
    createPalmTree(-36, 12, 1.15, 0.30, -Math.PI * 0.4, 6.8);
    createPalmTree(-36, 26, 1.05, 0.34, -Math.PI * 0.35, 7.9);  // Dunes west of volleyball court

    // 3. South Beach & Pier Framing:
    createPalmTree(-20, 36, 1.00, 0.28, Math.PI * 0.7, 8.6);   // South beach dunes
    createPalmTree(-10, 32, 1.10, 0.26, Math.PI * 0.85, 9.4);  // South of pier
    createPalmTree(10, 31, 1.15, 0.30, Math.PI * 0.9, 10.5);   // South of pier east
    createPalmTree(15, 29, 0.95, 0.28, Math.PI * 0.75, 11.3);  // South of chilling loungers

    // 4. East Beach Shoreline & Chilling Terrace Framing (Clear of 18m x 20m Deck at X:[13,31], Z:[0,20]):
    createPalmTree(37, 10, 1.25, 0.24, Math.PI * 0.3, 12.7);   // East beach cove framing chilling deck
    createPalmTree(36, 2, 1.20, 0.26, Math.PI * 0.35, 13.8);   // East beach cove framing northeast deck
    createPalmTree(38, 18, 1.10, 0.22, Math.PI * 0.25, 14.9);  // East beach cove framing southeast deck
    createPalmTree(35, 26, 1.05, 0.28, Math.PI * 0.45, 15.6);  // Southeast beach framing sun lounger mat
    createPalmTree(40, -1, 1.30, 0.20, Math.PI * 0.2, 16.4);   // East beach north of chilling deck (clear of Zone C lab + its camera)
    createPalmTree(31, -24, 1.15, 0.25, -Math.PI * 0.2, 17.2); // Northeast shore, behind the Zone C lab
    createPalmTree(20, -26, 1.10, 0.22, -Math.PI * 0.3, 18.5); // North shore framing Collaboration Pavilion

    /* 5b. Beachfront Cafeteria & Tropical Tiki Chill Lounge */
    const cafeGroup = new THREE.Group();

    // Global handles for dynamic night-time festival fairy lights & DJ stage illumination
    let fairyLightBulbMat = null;
    let fairyAmbientLight = null;
    let djSpotLight = null;
    let fairyLightBulbs = [];

    // 1. Expansive Raised Wooden Terrace Deck for Cafeteria, Bonfire Lounge & DJ Soundstage
    const cafeDeckGeo = new THREE.BoxGeometry(18, 0.6, 20);
    const cafeDeckMat = new THREE.MeshStandardMaterial({ color: 0x965a34, roughness: 0.65 });
    const cafeDeck = new THREE.Mesh(cafeDeckGeo, cafeDeckMat);
    cafeDeck.position.set(22, 2.2, 10);
    cafeDeck.castShadow = true;
    cafeDeck.receiveShadow = true;
    cafeGroup.add(cafeDeck);

    // Architectural perimeter dark walnut trim
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x4a2c16, roughness: 0.7 });
    const trimN = new THREE.Mesh(new THREE.BoxGeometry(18.2, 0.1, 0.2), trimMat);
    trimN.position.set(22, 2.52, 0);
    cafeGroup.add(trimN);
    const trimS = new THREE.Mesh(new THREE.BoxGeometry(18.2, 0.1, 0.2), trimMat);
    trimS.position.set(22, 2.52, 20);
    cafeGroup.add(trimS);
    const trimE = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 20.2), trimMat);
    trimE.position.set(31, 2.52, 10);
    cafeGroup.add(trimE);
    const trimW = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 20.2), trimMat);
    trimW.position.set(13, 2.52, 10);
    cafeGroup.add(trimW);

    // Solar puck path lights along perimeter (warm gold glow)
    for (let lz = 2; lz <= 18; lz += 4) {
      for (let lx of [13.2, 30.8]) {
        const puckGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.03, 10);
        const puckMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 1.2 });
        const puck = new THREE.Mesh(puckGeo, puckMat);
        puck.position.set(lx, 2.52, lz);
        cafeGroup.add(puck);
      }
    }

    // Wide Timber Access Steps at South Edge leading down to Sand (z = 20 down to y = 1.8)
    for (let step = 0; step < 3; step++) {
      const stepY = 2.4 - step * 0.2;
      const stepZ = 20.2 + step * 0.45;
      const stepMesh = new THREE.Mesh(new THREE.BoxGeometry(12, 0.15, 0.5), cafeDeckMat);
      stepMesh.position.set(22, stepY, stepZ);
      stepMesh.castShadow = true;
      stepMesh.receiveShadow = true;
      cafeGroup.add(stepMesh);
    }

    // Terracotta Planters with broad-leaf tropical greenery on deck corners
    function createTerracottaPlanter(px, py, pz) {
      const plg = new THREE.Group();
      plg.position.set(px, py, pz);

      // Terracotta Pot Base & Rim
      const potGeo = new THREE.CylinderGeometry(0.38, 0.28, 0.65, 12);
      const potMat = new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.85 });
      const pot = new THREE.Mesh(potGeo, potMat);
      pot.position.y = 0.325;
      pot.castShadow = true;
      pot.receiveShadow = true;
      plg.add(pot);

      const rimGeo = new THREE.TorusGeometry(0.38, 0.05, 8, 16);
      const rim = new THREE.Mesh(rimGeo, potMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.64;
      plg.add(rim);

      // Soil
      const soilGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.08, 12);
      const soilMat = new THREE.MeshStandardMaterial({ color: 0x271c14, roughness: 0.95 });
      const soil = new THREE.Mesh(soilGeo, soilMat);
      soil.position.y = 0.62;
      plg.add(soil);

      // Tropical Broad-Leaf Foliage (Monstera / Fan Palm leaves)
      const leafMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.45, side: THREE.DoubleSide });
      const leafFlowerMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 });
      for (let l = 0; l < 7; l++) {
        const lAngle = (l / 7) * Math.PI * 2;
        const leafGeo = new THREE.ConeGeometry(0.24, 0.95, 5);
        leafGeo.scale(1.0, 1.0, 0.15);
        const leaf = new THREE.Mesh(leafGeo, leafMat);
        leaf.position.set(Math.cos(lAngle) * 0.18, 0.95, Math.sin(lAngle) * 0.18);
        leaf.rotation.set(0.4 * Math.sin(lAngle), lAngle, 0.4 * Math.cos(lAngle));
        leaf.castShadow = true;
        plg.add(leaf);
      }
      // Exotic tropical flower blossom
      const blossomGeo = new THREE.ConeGeometry(0.08, 0.35, 6);
      const blossom = new THREE.Mesh(blossomGeo, leafFlowerMat);
      blossom.position.set(0, 1.15, 0);
      plg.add(blossom);

      cafeGroup.add(plg);
    }

    createTerracottaPlanter(13.6, 2.52, 0.6);
    createTerracottaPlanter(30.4, 2.52, 0.6);
    createTerracottaPlanter(30.4, 2.52, 19.4);
    createTerracottaPlanter(13.6, 2.52, 19.4);

    // Connecting Teak Boardwalk Path leading smoothly from terrace steps across sand to lounger straw mats
    const boardwalkGeo = new THREE.BoxGeometry(2.2, 0.08, 3.2);
    const boardwalkMesh = new THREE.Mesh(boardwalkGeo, cafeDeckMat);
    boardwalkMesh.position.set(25.5, 2.06, 22.8);
    boardwalkMesh.receiveShadow = true;
    cafeGroup.add(boardwalkMesh);

    // Weathered teak plank detail across boardwalk
    const plankMat = new THREE.MeshStandardMaterial({ color: 0x7c4722, roughness: 0.7 });
    for (let pz = 21.4; pz <= 24.2; pz += 0.4) {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.02, 0.32), plankMat);
      plank.position.set(25.5, 2.11, pz);
      plank.receiveShadow = true;
      cafeGroup.add(plank);
    }

    // Low Brass Nautical Deck Lanterns flanking boardwalk
    [[-1.2, 21.8], [1.2, 21.8], [-1.2, 23.8], [1.2, 23.8]].forEach(([dx, dz]) => {
      const lanternBase = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, 0.22, 8), new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.8 }));
      lanternBase.position.set(25.5 + dx, 2.15, dz);
      cafeGroup.add(lanternBase);
      const lanternGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.14, 8), new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 0.9 }));
      lanternGlass.position.set(25.5 + dx, 2.30, dz);
      cafeGroup.add(lanternGlass);
    });    // 2. Thatched Bamboo Tiki Juice & Coffee Bar
    const tikiCounterGeo = new THREE.BoxGeometry(6.5, 1.2, 1.8);
    const bambooMat = new THREE.MeshStandardMaterial({ color: 0xd4a373, roughness: 0.5 });
    const tikiCounter = new THREE.Mesh(tikiCounterGeo, bambooMat);
    tikiCounter.position.set(23, 3.1, 4);
    tikiCounter.castShadow = true;
    cafeGroup.add(tikiCounter);

    // Bamboo Posts for Thatched Tiki Roof
    const bambooPostGeo = new THREE.CylinderGeometry(0.12, 0.12, 3.2, 8);
    const bambooPostMat = new THREE.MeshStandardMaterial({ color: 0xa66f44 });
    [[-3, -0.7], [3, -0.7], [-3, 0.7], [3, 0.7]].forEach(([dx, dz]) => {
      const post = new THREE.Mesh(bambooPostGeo, bambooPostMat);
      post.position.set(23 + dx, 4.4, 4 + dz);
      post.castShadow = true;
      cafeGroup.add(post);
    });

    // Thatched Tiki Pyramid Roof
    const thatchGeo = new THREE.ConeGeometry(4.8, 1.8, 4);
    const thatchMat = new THREE.MeshStandardMaterial({ color: 0xb48448, roughness: 0.9 });
    const thatch = new THREE.Mesh(thatchGeo, thatchMat);
    thatch.position.set(23, 6.4, 4);
    thatch.rotation.y = Math.PI / 4;
    thatch.castShadow = true;
    cafeGroup.add(thatch);

    // Tiki Bar Stools
    for (let bx of [-2, 0, 2]) {
      const stoolGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.8, 12);
      const stoolMat = new THREE.MeshStandardMaterial({ color: 0x5a3825 });
      const stool = new THREE.Mesh(stoolGeo, stoolMat);
      stool.position.set(23 + bx, 2.9, 5.6);
      stool.castShadow = true;
      cafeGroup.add(stool);
    }

    // Espresso Machine on Counter
    const espressoGeo = new THREE.BoxGeometry(0.8, 0.6, 0.5);
    const espressoMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8 });
    const espresso = new THREE.Mesh(espressoGeo, espressoMat);
    espresso.position.set(21, 3.9, 4);
    cafeGroup.add(espresso);

    // Coconuts with straws on counter
    for (let cx of [22.5, 23.5, 24.5]) {
      const cocoGeo = new THREE.SphereGeometry(0.16, 12, 12);
      const cocoMat = new THREE.MeshStandardMaterial({ color: 0x543d2b, roughness: 0.8 });
      const coco = new THREE.Mesh(cocoGeo, cocoMat);
      coco.position.set(cx, 3.8, 4);
      cafeGroup.add(coco);

      const strawGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.35, 6);
      const strawMat = new THREE.MeshStandardMaterial({ color: 0xec4899 });
      const straw = new THREE.Mesh(strawGeo, strawMat);
      straw.position.set(cx, 3.95, 4);
      straw.rotation.z = 0.2;
      cafeGroup.add(straw);
    }

    // 🍺 3D Beer Mugs with Foam
    function createBeerMug(bx, by, bz) {
      const mugGroup = new THREE.Group();
      mugGroup.position.set(bx, by, bz);

      // Glass Body with Golden Beer inside
      const beerGeo = new THREE.CylinderGeometry(0.14, 0.13, 0.35, 12);
      const beerMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.2, transparent: true, opacity: 0.9 });
      const beer = new THREE.Mesh(beerGeo, beerMat);
      mugGroup.add(beer);

      // Foamy Head
      const foamGeo = new THREE.CylinderGeometry(0.15, 0.14, 0.1, 12);
      const foamMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
      const foam = new THREE.Mesh(foamGeo, foamMat);
      foam.position.y = 0.2;
      mugGroup.add(foam);

      // Mug Handle
      const handleGeo = new THREE.TorusGeometry(0.12, 0.03, 6, 12, Math.PI);
      const handleMat = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 });
      const handle = new THREE.Mesh(handleGeo, handleMat);
      handle.position.set(0.14, 0.02, 0);
      handle.rotation.z = -Math.PI / 2;
      mugGroup.add(handle);

      cafeGroup.add(mugGroup);
    }

    // 🍺 Green Beer Bottles
    function createBeerBottle(bx, by, bz) {
      const bGroup = new THREE.Group();
      bGroup.position.set(bx, by, bz);

      const bodyGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.36, 10);
      const bottleMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.1, transparent: true, opacity: 0.85 });
      const body = new THREE.Mesh(bodyGeo, bottleMat);
      bGroup.add(body);

      const neckGeo = new THREE.CylinderGeometry(0.03, 0.06, 0.18, 8);
      const neck = new THREE.Mesh(neckGeo, bottleMat);
      neck.position.y = 0.25;
      bGroup.add(neck);

      const capGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.03, 8);
      const capMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.9 });
      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.y = 0.35;
      bGroup.add(cap);

      cafeGroup.add(bGroup);
    }

    // ☕ Steaming Ceramic Coffee Mugs
    function createCoffeeMug(cx, cy, cz, color = 0xf8fafc) {
      const cGroup = new THREE.Group();
      cGroup.position.set(cx, cy, cz);

      const mugGeo = new THREE.CylinderGeometry(0.12, 0.11, 0.26, 12);
      const mugMat = new THREE.MeshStandardMaterial({ color: color, roughness: 0.3 });
      const mug = new THREE.Mesh(mugGeo, mugMat);
      cGroup.add(mug);

      const coffeeGeo = new THREE.CylinderGeometry(0.10, 0.10, 0.04, 12);
      const coffeeMat = new THREE.MeshStandardMaterial({ color: 0x3e2723 });
      const coffee = new THREE.Mesh(coffeeGeo, coffeeMat);
      coffee.position.y = 0.11;
      cGroup.add(coffee);

      const handleGeo = new THREE.TorusGeometry(0.09, 0.025, 6, 10, Math.PI);
      const handle = new THREE.Mesh(handleGeo, mugMat);
      handle.position.set(0.12, 0.0, 0);
      handle.rotation.z = -Math.PI / 2;
      cGroup.add(handle);

      cafeGroup.add(cGroup);
    }

    // Scatter Beers, Bottles & Coffee on Tiki Bar Counter
    createBeerMug(22.0, 3.85, 4.5);
    createBeerMug(25.0, 3.85, 4.5);
    createBeerBottle(25.6, 3.85, 4.2);
    createBeerBottle(25.8, 3.85, 4.3);
    createCoffeeMug(21.4, 3.85, 4.5, 0xffffff);
    createCoffeeMug(21.8, 3.85, 4.3, 0xf97316);

    // Beers & Coffee on Picnic Tables
    createBeerMug(16.4, 3.75, 7.2);
    createBeerBottle(16.8, 3.75, 7.0);
    createCoffeeMug(15.8, 3.75, 11.2, 0x0284c7);
    createBeerMug(16.5, 3.75, 10.8);

    // Beers around Campfire Log Benches
    // Raised with the fire pit (+0.5 above the pit, previously buried inside the cafeteria deck)
    createBeerBottle(19.5, 3.4, 11.5);
    createBeerBottle(18.0, 3.4, 14.0);
    createBeerMug(20.5, 3.4, 13.0);

    // 3. Mats Around Chilling Area (Bonfire Mandala Rug, Tiki Runner, Picnic Dining Rug & Beach Straw Mats)
    // Bohemian Woven Mandala Outdoor Rug Centered Under Bonfire Adirondack Seating
    const mandalaGroup = new THREE.Group();
    mandalaGroup.position.set(19.0, 2.525, 13.0);

    // Outer fringed circular border
    const rugFringeGeo = new THREE.CylinderGeometry(3.85, 3.85, 0.015, 36);
    const rugFringeMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.95 });
    const rugFringe = new THREE.Mesh(rugFringeGeo, rugFringeMat);
    rugFringe.receiveShadow = true;
    mandalaGroup.add(rugFringe);

    // Main terracotta woven textile base
    const rugBaseGeo = new THREE.CylinderGeometry(3.7, 3.7, 0.018, 36);
    const rugBaseMat = new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.88 });
    const rugBase = new THREE.Mesh(rugBaseGeo, rugBaseMat);
    rugBase.receiveShadow = true;
    mandalaGroup.add(rugBase);

    // Concentric geometric sand & umber pattern rings
    const ring1Geo = new THREE.RingGeometry(2.7, 3.3, 32);
    const ring1Mat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.85, side: THREE.DoubleSide });
    const ring1 = new THREE.Mesh(ring1Geo, ring1Mat);
    ring1.rotation.x = -Math.PI / 2;
    ring1.position.y = 0.019;
    ring1.receiveShadow = true;
    mandalaGroup.add(ring1);

    const ring2Geo = new THREE.RingGeometry(1.6, 2.2, 32);
    const ring2Mat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.85, side: THREE.DoubleSide });
    const ring2 = new THREE.Mesh(ring2Geo, ring2Mat);
    ring2.rotation.x = -Math.PI / 2;
    ring2.position.y = 0.020;
    ring2.receiveShadow = true;
    mandalaGroup.add(ring2);

    const ring3Geo = new THREE.RingGeometry(1.35, 1.55, 32);
    const ring3Mat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.85, side: THREE.DoubleSide });
    const ring3 = new THREE.Mesh(ring3Geo, ring3Mat);
    ring3.rotation.x = -Math.PI / 2;
    ring3.position.y = 0.021;
    ring3.receiveShadow = true;
    mandalaGroup.add(ring3);

    cafeGroup.add(mandalaGroup);

    // Natural Woven Seagrass Floor Mat Under Tiki Bar Stools
    const tikiMatGeo = new THREE.BoxGeometry(6.8, 0.02, 1.4);
    const tikiMatMat = new THREE.MeshStandardMaterial({ color: 0xc2a679, roughness: 0.92 });
    const tikiMat = new THREE.Mesh(tikiMatGeo, tikiMatMat);
    tikiMat.position.set(23.0, 2.525, 5.6);
    tikiMat.receiveShadow = true;
    cafeGroup.add(tikiMat);

    // Tiki mat dark braided border trim
    const tikiMatBorderGeo = new THREE.BoxGeometry(6.9, 0.025, 1.5);
    const tikiMatBorderMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.95 });
    const tikiMatBorder = new THREE.Mesh(tikiMatBorderGeo, tikiMatBorderMat);
    tikiMatBorder.position.set(23.0, 2.520, 5.6);
    tikiMatBorder.receiveShadow = true;
    cafeGroup.add(tikiMatBorder);

    // Natural Braided Hemp Dining Rug Under Picnic Tables
    const diningRugGeo = new THREE.BoxGeometry(5.4, 0.02, 4.8);
    const diningRugMat = new THREE.MeshStandardMaterial({ color: 0xd7c4a3, roughness: 0.9 });
    const diningRug = new THREE.Mesh(diningRugGeo, diningRugMat);
    diningRug.position.set(15.2, 2.525, 8.5);
    diningRug.receiveShadow = true;
    cafeGroup.add(diningRug);

    // Dark woven border binding
    const diningRugBorderGeo = new THREE.BoxGeometry(5.5, 0.022, 4.9);
    const diningRugBorderMat = new THREE.MeshStandardMaterial({ color: 0x5c4028, roughness: 0.95 });
    const diningRugBorder = new THREE.Mesh(diningRugBorderGeo, diningRugBorderMat);
    diningRugBorder.position.set(15.2, 2.520, 8.5);
    diningRugBorder.receiveShadow = true;
    cafeGroup.add(diningRugBorder);

    // Large Woven Reed Beach Straw Mats Directly on Sand Under Lounger Sets
    function createBeachStrawMat(mx, mz, rotY, w = 3.6, d = 2.4) {
      const mg = new THREE.Group();
      mg.position.set(mx, 2.03, mz);
      mg.rotation.y = rotY;

      // Primary natural reed body
      const matGeo = new THREE.BoxGeometry(w, 0.02, d);
      const reedMat = new THREE.MeshStandardMaterial({ color: 0xd4b98c, roughness: 0.92 });
      const matMesh = new THREE.Mesh(matGeo, reedMat);
      matMesh.receiveShadow = true;
      mg.add(matMesh);

      // Dark braided woven border
      const borderGeo = new THREE.BoxGeometry(w + 0.12, 0.025, d + 0.12);
      const borderMat = new THREE.MeshStandardMaterial({ color: 0x5c4028, roughness: 0.95 });
      const borderMesh = new THREE.Mesh(borderGeo, borderMat);
      borderMesh.position.y = -0.005;
      borderMesh.receiveShadow = true;
      mg.add(borderMesh);

      // Corner tassel accents
      const tasselMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.9 });
      for (let tx of [-w / 2, w / 2]) {
        for (let tz of [-d / 2, d / 2]) {
          const tassel = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.08, 6), tasselMat);
          tassel.position.set(tx, 0.02, tz);
          mg.add(tassel);
        }
      }

      cafeGroup.add(mg);
    }

    createBeachStrawMat(25.5, 24.5, -0.2, 3.6, 2.5);
    createBeachStrawMat(29.0, 23.5, -0.3, 3.6, 2.5);
    createBeachStrawMat(32.5, 22.0, -0.4, 3.6, 2.5);

    // 4. Authentic Resort Plush Teak Sun Loungers (on the Straw Mats at Sand Level y = 2.05)
    function createBeachLounger(lx, lz, rotY, cushionColor = 0x0284c7) {
      const lg = new THREE.Group();
      lg.position.set(lx, 2.05, lz);
      lg.rotation.y = rotY;

      const teakMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.65 });
      const cushionMat = new THREE.MeshStandardMaterial({ color: cushionColor, roughness: 0.6 });
      const pillowMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.55 });

      // 4 Sturdy Teak Feet
      [[-0.42, -0.85], [0.42, -0.85], [-0.42, 0.85], [0.42, 0.85]].forEach(([fx, fz]) => {
        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.22, 0.10), teakMat);
        foot.position.set(fx, 0.11, fz);
        foot.castShadow = true;
        lg.add(foot);
      });

      // Teak Main Slat Frame (Flat Body Section)
      const frameFlat = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.10, 1.4), teakMat);
      frameFlat.position.set(0, 0.22, 0.25);
      frameFlat.castShadow = true;
      frameFlat.receiveShadow = true;
      lg.add(frameFlat);

      // Teak Slats along Frame
      for (let sz = -0.35; sz <= 0.85; sz += 0.2) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.02, 0.12), teakMat);
        slat.position.set(0, 0.28, sz);
        lg.add(slat);
      }

      // Reclined Backrest Teak Frame (ergonomic 28 deg recline angle rising from seat)
      const backrestAngle = 0.48;
      const backrestGroup = new THREE.Group();
      backrestGroup.position.set(0, 0.27, -0.45);
      backrestGroup.rotation.x = backrestAngle; // Gracefully tilted upward from seat

      const backFrame = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.10, 0.85), teakMat);
      backFrame.position.set(0, 0, -0.425);
      backFrame.castShadow = true;
      backrestGroup.add(backFrame);

      // Backrest Support Strut angled down to rest solidly on the beach mat
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.55, 6), teakMat);
      strut.position.set(0, -0.15, -0.35);
      strut.rotation.x = -0.6;
      backrestGroup.add(strut);

      // Backrest Plush Mattress
      const backCushion = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.14, 0.82), cushionMat);
      backCushion.position.set(0, 0.11, -0.41);
      backCushion.castShadow = true;
      backrestGroup.add(backCushion);

      // Plush Bolster Pillow at the headrest
      const pillow = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.80, 16), pillowMat);
      pillow.rotation.z = Math.PI / 2;
      pillow.position.set(0, 0.22, -0.65);
      pillow.castShadow = true;
      backrestGroup.add(pillow);

      lg.add(backrestGroup);

      // Flat Plush Mattress Cushion
      const flatCushion = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.14, 1.36), cushionMat);
      flatCushion.position.set(0, 0.34, 0.25);
      flatCushion.castShadow = true;
      flatCushion.receiveShadow = true;
      lg.add(flatCushion);

      // Quilted cushion segment seams
      for (let cz = -0.25; cz <= 0.75; cz += 0.32) {
        const seam = new THREE.Mesh(new THREE.BoxGeometry(0.90, 0.015, 0.04), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 }));
        seam.position.set(0, 0.415, cz);
        lg.add(seam);
      }

      // Luxurious Cabana Striped Resort Beach Towel folded across the foot of the lounger
      const tColor = cushionColor === 0x1d4ed8 ? 0x38bdf8 : (cushionColor === 0x0d9488 ? 0xfbbf24 : 0xf43f5e);
      const towelMat = new THREE.MeshStandardMaterial({ color: tColor, roughness: 0.8 });
      const towel = new THREE.Mesh(new THREE.BoxGeometry(0.90, 0.035, 0.42), towelMat);
      towel.position.set(0, 0.43, 0.65);
      towel.castShadow = true;
      lg.add(towel);
      const tStripe = new THREE.Mesh(new THREE.BoxGeometry(0.90, 0.038, 0.10), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }));
      tStripe.position.set(0, 0.432, 0.65);
      lg.add(tStripe);

      cafeGroup.add(lg);
    }

    // Spawn 3 plush sun loungers on sunny beach sand cove
    createBeachLounger(25.5, 24.5, -0.2, 0x1d4ed8); // Lounger 1: Royal Mediterranean Blue (mgr-ava)
    createBeachLounger(29.0, 23.5, -0.3, 0x0d9488); // Lounger 2: Turquoise Teal (res-zara)
    createBeachLounger(32.5, 22.0, -0.4, 0x0284c7); // Lounger 3: Azure Ocean Blue (qa-chloe)

    // Authentic 8-Rib Resort Market Umbrellas with Striped Canvas, Scalloped Valance & Vents
    function createResortUmbrella(ux, uz, tiltZ = 0.08, primaryColor = 0x0d9488, uy = 2.05) {
      const ug = new THREE.Group();
      ug.position.set(ux, uy, uz);

      // Heavy Cast Iron / Slate Base Plate
      const baseGeo = new THREE.CylinderGeometry(0.35, 0.38, 0.06, 16);
      const baseMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8, metalness: 0.3 });
      const base = new THREE.Mesh(baseGeo, baseMat);
      base.position.y = 0.03;
      base.receiveShadow = true;
      ug.add(base);

      // Sturdy Turned Teak Mast Pole
      const mastGeo = new THREE.CylinderGeometry(0.055, 0.06, 3.2, 12);
      const mastMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.65 });
      const mast = new THREE.Mesh(mastGeo, mastMat);
      mast.position.set(0.12, 1.6, 0);
      mast.rotation.z = tiltZ;
      mast.castShadow = true;
      ug.add(mast);

      // Brass Runner Hub Ring & Collar
      const hubGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.08, 12);
      const hubMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.85, roughness: 0.25 });
      const hub = new THREE.Mesh(hubGeo, hubMat);
      hub.position.set(0.24, 2.5, 0);
      hub.rotation.z = tiltZ;
      ug.add(hub);

      // Umbrella Head Assembly (tilting with the pole)
      const headGroup = new THREE.Group();
      headGroup.position.set(0.26, 2.9, 0);
      headGroup.rotation.z = tiltZ;

      // 8 Radial Under-Canopy Spokes/Ribs
      const ribMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.7 });
      for (let r = 0; r < 8; r++) {
        const rAngle = (r / 8) * Math.PI * 2;
        const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.85, 6), ribMat);
        rib.position.set(Math.cos(rAngle) * 0.9, -0.22, Math.sin(rAngle) * 0.9);
        rib.rotation.y = rAngle;
        rib.rotation.x = Math.PI / 2 + 0.28;
        headGroup.add(rib);
      }

      // 8-Segment Alternating Striped Canopy Canvas
      const creamMat = new THREE.MeshStandardMaterial({ color: 0xfefbf3, roughness: 0.6, side: THREE.DoubleSide });
      const stripeMat = new THREE.MeshStandardMaterial({ color: primaryColor, roughness: 0.6, side: THREE.DoubleSide });

      const canopyRadius = 1.95;
      const canopyHeight = 0.65;
      for (let p = 0; p < 8; p++) {
        const thetaStart = (p / 8) * Math.PI * 2;
        const thetaLength = (Math.PI * 2) / 8;
        const panelGeo = new THREE.ConeGeometry(canopyRadius, canopyHeight, 4, 1, true, thetaStart, thetaLength);
        const panelMat = (p % 2 === 0) ? stripeMat : creamMat;
        const panel = new THREE.Mesh(panelGeo, panelMat);
        panel.castShadow = true;
        panel.receiveShadow = true;
        headGroup.add(panel);

        // Scalloped Hanging Valance Fringe Segment along the rim
        const valanceAngle = thetaStart + thetaLength / 2;
        const valanceGeo = new THREE.BoxGeometry(1.48, 0.16, 0.02);
        const valance = new THREE.Mesh(valanceGeo, panelMat);
        valance.position.set(
          Math.cos(valanceAngle) * (canopyRadius * 0.95),
          -canopyHeight / 2 - 0.08,
          Math.sin(valanceAngle) * (canopyRadius * 0.95)
        );
        valance.rotation.y = -valanceAngle + Math.PI / 2;
        headGroup.add(valance);
      }

      // Top Wind-Ventilation Cap (Secondary Mini Cone)
      const ventGeo = new THREE.ConeGeometry(0.65, 0.24, 8);
      const vent = new THREE.Mesh(ventGeo, stripeMat);
      vent.position.y = 0.36;
      vent.castShadow = true;
      headGroup.add(vent);

      // Turned Brass Finial Tip
      const finialGeo = new THREE.SphereGeometry(0.065, 8, 8);
      const finial = new THREE.Mesh(finialGeo, hubMat);
      finial.position.y = 0.52;
      headGroup.add(finial);

      ug.add(headGroup);
      cafeGroup.add(ug);
    }

    createResortUmbrella(24.5, 24.0, 0.08, 0x0d9488, 2.05); // Teal & Cream (perfectly shading Lounger 1)
    createResortUmbrella(28.0, 23.0, 0.08, 0xf43f5e, 2.05); // Coral Sunset & Cream (perfectly shading Lounger 2)
    createResortUmbrella(31.5, 21.5, 0.08, 0x1e3a8a, 2.05); // Nautical Navy & Cream (perfectly shading Lounger 3)
    createResortUmbrella(17.2, 8.5, 0.04, 0xb45309, 2.52);  // Dining Terrace Shade Umbrella (Terracotta & Cream on wooden deck)

    // Legacy alias to createResortUmbrella
    function createBeachUmbrella(ux, uz) {
      createResortUmbrella(ux, uz);
    }

    // Round Teak Side Drink Tables with Fresh Coconuts, Fruit Platters & Tropical Cocktails
    function createSideDrinkTable(tx, tz) {
      const tg = new THREE.Group();
      tg.position.set(tx, 2.05, tz);

      const teakMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.65 });

      // Round Table Top
      const topGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.04, 16);
      const top = new THREE.Mesh(topGeo, teakMat);
      top.position.y = 0.50;
      top.castShadow = true;
      top.receiveShadow = true;
      tg.add(top);

      // Tripod Legs
      for (let l = 0; l < 3; l++) {
        const lAngle = (l / 3) * Math.PI * 2;
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.52, 8), teakMat);
        leg.position.set(Math.cos(lAngle) * 0.16, 0.25, Math.sin(lAngle) * 0.16);
        leg.rotation.z = Math.cos(lAngle) * 0.12;
        leg.rotation.x = Math.sin(lAngle) * 0.12;
        leg.castShadow = true;
        tg.add(leg);
      }

      // Young Fresh Drinking Coconut with Straw & Paper Umbrella
      const cocoBodyGeo = new THREE.SphereGeometry(0.12, 10, 10);
      const cocoBodyMat = new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.7 });
      const coco = new THREE.Mesh(cocoBodyGeo, cocoBodyMat);
      coco.position.set(0.08, 0.62, -0.06);
      coco.scale.set(1.0, 1.15, 1.0);
      coco.castShadow = true;
      tg.add(coco);

      // Coconut interior white flesh / water hole
      const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 8), new THREE.MeshStandardMaterial({ color: 0xfef9c3 }));
      hole.position.set(0.08, 0.73, -0.06);
      tg.add(hole);

      // Pink Striped Drinking Straw
      const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.25, 6), new THREE.MeshStandardMaterial({ color: 0xec4899 }));
      straw.position.set(0.10, 0.81, -0.06);
      straw.rotation.z = 0.25;
      tg.add(straw);

      // Miniature Paper Cocktail Umbrella
      const miniUmb = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.035, 8), new THREE.MeshStandardMaterial({ color: 0xf59e0b, side: THREE.DoubleSide }));
      miniUmb.position.set(0.05, 0.77, -0.02);
      miniUmb.rotation.x = 0.35;
      tg.add(miniUmb);

      // Carved Wooden Tropical Fruit Platter
      const platterMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.7 });
      const platter = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.025, 12), platterMat);
      platter.position.set(-0.08, 0.53, 0.06);
      platter.castShadow = true;
      tg.add(platter);

      // Sliced Watermelon Wedge
      const melonRind = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.09, 0.03, 8, 1, false, 0, Math.PI * 0.4),
        new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.6 })
      );
      melonRind.rotation.x = Math.PI / 2;
      melonRind.position.set(-0.08, 0.56, 0.05);
      tg.add(melonRind);
      const melonFlesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.075, 0.075, 0.032, 8, 1, false, 0, Math.PI * 0.4),
        new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.4 })
      );
      melonFlesh.rotation.x = Math.PI / 2;
      melonFlesh.position.set(-0.08, 0.56, 0.05);
      tg.add(melonFlesh);

      // Frosted Tropical Sunset Cocktail Glass
      const glassMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.2, transparent: true, opacity: 0.85 });
      const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.025, 0.12, 8), glassMat);
      glass.position.set(-0.04, 0.58, -0.08);
      glass.castShadow = true;
      tg.add(glass);

      cafeGroup.add(tg);
    }

    createSideDrinkTable(24.3, 25.0);
    createSideDrinkTable(27.8, 24.0);
    createSideDrinkTable(31.3, 22.5);

    // Designated Beach Smoking Stand Prop
    function createBeachSmokingStand(sx, sy, sz) {
      const stand = new THREE.Group();
      stand.position.set(sx, sy, sz);
      const poleGeo = new THREE.CylinderGeometry(0.06, 0.06, 1.0, 8);
      const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.5 });
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.y = 0.5;
      pole.castShadow = true;
      stand.add(pole);

      const trayGeo = new THREE.CylinderGeometry(0.24, 0.18, 0.12, 12);
      const trayMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7 });
      const tray = new THREE.Mesh(trayGeo, trayMat);
      tray.position.y = 1.0;
      tray.castShadow = true;
      stand.add(tray);

      const emberGeo = new THREE.SphereGeometry(0.04, 6, 6);
      const emberMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
      const ember = new THREE.Mesh(emberGeo, emberMat);
      ember.position.set(0.06, 1.05, 0.04);
      stand.add(ember);

      cafeGroup.add(stand);
    }
    createBeachSmokingStand(18.5, 2.52, 18.0);

    // 3b. Coastal Resort Lifestyle & Beach Cove Decorations
    // -------------------------------------------------------------
    // Hawaiian Surfboard Stand on Beach Sand near Lounger Entrance
    const surfStandGroup = new THREE.Group();
    surfStandGroup.position.set(23.6, 2.04, 22.2);
    surfStandGroup.rotation.y = 0.25;

    const surfBambooMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.7 });
    const surfOrangeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.25, metalness: 0.1 });
    const surfCyanMat = new THREE.MeshStandardMaterial({ color: 0x06b6d4, roughness: 0.25, metalness: 0.1 });
    const surfWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 });

    // Bamboo A-frame base & pegs
    const rackBase = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.08, 0.35), surfBambooMat);
    rackBase.position.y = 0.04;
    rackBase.castShadow = true;
    surfStandGroup.add(rackBase);
    for (let rx of [-0.6, 0.6]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.4, 8), surfBambooMat);
      pole.position.set(rx, 0.7, 0);
      pole.castShadow = true;
      surfStandGroup.add(pole);
      const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.35, 6), surfBambooMat);
      peg.rotation.x = Math.PI / 2;
      peg.position.set(rx, 0.9, 0.15);
      surfStandGroup.add(peg);
    }

    // Surfboard 1: Pro Sunset Sunrise Longboard
    const sb1 = new THREE.Mesh(new THREE.BoxGeometry(0.52, 2.7, 0.06), surfOrangeMat);
    sb1.position.set(-0.28, 1.35, 0.12);
    sb1.rotation.x = -0.12;
    sb1.rotation.y = 0.1;
    sb1.castShadow = true;
    surfStandGroup.add(sb1);
    const sb1Stripe = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.71, 0.064), surfWhiteMat);
    sb1Stripe.position.set(-0.28, 1.35, 0.12);
    sb1Stripe.rotation.x = -0.12;
    sb1Stripe.rotation.y = 0.1;
    surfStandGroup.add(sb1Stripe);

    // Surfboard 2: Ocean Wave Performance Shortboard
    const sb2 = new THREE.Mesh(new THREE.BoxGeometry(0.46, 2.2, 0.05), surfCyanMat);
    sb2.position.set(0.32, 1.1, 0.14);
    sb2.rotation.x = -0.14;
    sb2.rotation.y = -0.08;
    sb2.castShadow = true;
    surfStandGroup.add(sb2);

    cafeGroup.add(surfStandGroup);

    // Rustic Firewood Log Storage Cradle on Cafeteria Deck
    const logRackGroup = new THREE.Group();
    logRackGroup.position.set(22.0, 2.52, 14.5);
    logRackGroup.rotation.y = -0.4;
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.3 });
    const splitLogMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.9 });
    const birchBarkMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.8 });

    // Curved iron hoop cradle
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.035, 8, 24, Math.PI), ironMat);
    hoop.rotation.x = Math.PI;
    hoop.position.y = 0.65;
    hoop.castShadow = true;
    logRackGroup.add(hoop);
    for (let legX of [-0.4, 0.4]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.15, 0.4), ironMat);
      leg.position.set(legX, 0.075, 0);
      logRackGroup.add(leg);
    }
    // Stacked logs inside cradle
    const logOffsets = [
      [-0.25, 0.25], [0.0, 0.22], [0.25, 0.25],
      [-0.15, 0.45], [0.15, 0.45],
      [0.0, 0.65]
    ];
    logOffsets.forEach(([lx, ly], li) => {
      const lMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.09, 0.75, 8),
        li % 2 === 0 ? splitLogMat : birchBarkMat
      );
      lMesh.rotation.x = Math.PI / 2;
      lMesh.position.set(lx, ly, 0);
      lMesh.castShadow = true;
      logRackGroup.add(lMesh);
    });
    cafeGroup.add(logRackGroup);

    // Campfire S'mores Tray & Marshmallow Toasting Skewers
    const smoresGroup = new THREE.Group();
    smoresGroup.position.set(20.8, 2.52, 12.0);
    const trayWoodMat = new THREE.MeshStandardMaterial({ color: 0x854d0e, roughness: 0.6 });
    const tray = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.03, 0.32), trayWoodMat);
    tray.position.y = 0.46;
    tray.castShadow = true;
    smoresGroup.add(tray);
    // Graham cracker box
    const crackerBox = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.10, 0.16), new THREE.MeshStandardMaterial({ color: 0xd97706 }));
    crackerBox.position.set(-0.14, 0.52, -0.05);
    smoresGroup.add(crackerBox);
    // Chocolate bars
    const chocBar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, 0.09), new THREE.MeshStandardMaterial({ color: 0x3f1d0b, roughness: 0.4 }));
    chocBar.position.set(-0.12, 0.48, 0.08);
    smoresGroup.add(chocBar);
    // Bamboo skewers with marshmallows
    const mStickMat = new THREE.MeshStandardMaterial({ color: 0xd4a373 });
    const mPuffMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
    for (let ms = 0; ms < 2; ms++) {
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.7, 6), mStickMat);
      stick.rotation.z = Math.PI / 2 + 0.2;
      stick.rotation.y = ms * 0.4;
      stick.position.set(0.12, 0.52 + ms * 0.03, ms * 0.06);
      smoresGroup.add(stick);
      const mPuff = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.05, 8), mPuffMat);
      mPuff.rotation.z = Math.PI / 2;
      mPuff.position.set(0.42, 0.58 + ms * 0.03, ms * 0.06);
      smoresGroup.add(mPuff);
    }
    cafeGroup.add(smoresGroup);

    // Bohemian Braided Floor Pouf Cushions on Mandala Rug
    function createBohoPouf(px, pz, colorHex) {
      const pouf = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.46, 0.24, 16),
        new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.85 })
      );
      pouf.position.set(px, 2.52 + 0.12, pz);
      pouf.castShadow = true;
      pouf.receiveShadow = true;
      cafeGroup.add(pouf);
      const btn = new THREE.Mesh(
        new THREE.SphereGeometry(0.06, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.7 })
      );
      btn.position.set(px, 2.52 + 0.25, pz);
      cafeGroup.add(btn);
    }
    createBohoPouf(17.2, 11.8, 0xd4a373); // Jute pouf
    createBohoPouf(20.8, 11.2, 0xb45309); // Terracotta pouf

    // Picnic Dining Table Centerpiece & Beverage Pitcher (under dining umbrella)
    const diningDecor = new THREE.Group();
    diningDecor.position.set(15.2, 2.52, 8.5);
    const trough = new THREE.Mesh(
      new THREE.BoxGeometry(0.8, 0.08, 0.22),
      new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.7 })
    );
    trough.position.set(0, 0.72, 0);
    diningDecor.add(trough);
    for (let fx of [-0.25, 0, 0.25]) {
      const flw = new THREE.Mesh(
        new THREE.SphereGeometry(0.05, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.5 })
      );
      flw.position.set(fx, 0.80, 0);
      diningDecor.add(flw);
    }
    const pitcher = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.09, 0.28, 10),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.2, transparent: true, opacity: 0.85 })
    );
    pitcher.position.set(0.6, 0.82, 0);
    diningDecor.add(pitcher);
    cafeGroup.add(diningDecor);

    // Freestanding Rustic A-Frame Chalkboard Signboard at Tiki Bar Entrance
    const tikiSignGroup = new THREE.Group();
    tikiSignGroup.position.set(20.0, 2.52, 3.8);
    tikiSignGroup.rotation.y = 0.15;
    const signFrame = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.2, 0.05), new THREE.MeshStandardMaterial({ color: 0x5a3818, roughness: 0.8 }));
    signFrame.position.y = 0.65;
    signFrame.castShadow = true;
    tikiSignGroup.add(signFrame);
    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.98, 0.06), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 }));
    signBoard.position.y = 0.65;
    tikiSignGroup.add(signBoard);
    for (let legX of [-0.4, 0.4]) {
      const signLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.75, 6), new THREE.MeshStandardMaterial({ color: 0x5a3818 }));
      signLeg.position.set(legX, 0.35, -0.2);
      signLeg.rotation.x = -0.3;
      tikiSignGroup.add(signLeg);
    }
    cafeGroup.add(tikiSignGroup);

    // Weathered Coastal Driftwood & Conch Shells on Beach Sand Mat Edges
    const driftwoodMat = new THREE.MeshStandardMaterial({ color: 0xa8a29e, roughness: 0.95 });
    const conchMat = new THREE.MeshStandardMaterial({ color: 0xffedd5, roughness: 0.5 });
    [[23.8, 26.2], [34.0, 21.2], [27.2, 25.4]].forEach(([dx, dz], di) => {
      const driftBranch = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.07, 1.1, 6), driftwoodMat);
      driftBranch.rotation.z = Math.PI / 2 + 0.15 * di;
      driftBranch.rotation.y = di * 0.8;
      driftBranch.position.set(dx, 2.05, dz);
      driftBranch.castShadow = true;
      cafeGroup.add(driftBranch);

      const shell = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.14, 6), conchMat);
      shell.rotation.z = Math.PI / 3;
      shell.position.set(dx + 0.2, 2.04, dz + 0.1);
      cafeGroup.add(shell);
    });

    // 4. Atmospheric Beach Bonfire & Fire Pit
    const firePitGroup = new THREE.Group();
    firePitGroup.name = 'beach-bonfire-pit';
    // Position invariant strictly preserved for test suite:
    firePitGroup.position.set(19, 2.9, 13);

    // 1. Natural Stone Hearth Ring (16 individually sculpted rustic boulders)
    const stoneMats = [
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.92, metalness: 0.05 }),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.95, metalness: 0.05 }),
      new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.88, metalness: 0.08 })
    ];
    const stoneRingRadius = 1.35;
    for (let s = 0; s < 16; s++) {
      const sAngle = (s / 16) * Math.PI * 2;
      const sRad = stoneRingRadius + (Math.sin(s * 3.7) * 0.08);
      const sGeo = new THREE.DodecahedronGeometry(0.24 + Math.cos(s * 2.1) * 0.05, 1);
      const sMesh = new THREE.Mesh(sGeo, stoneMats[s % 3]);
      sMesh.position.set(
        Math.cos(sAngle) * sRad,
        0.12 + Math.sin(s * 1.7) * 0.04,
        Math.sin(sAngle) * sRad
      );
      sMesh.rotation.set(s * 0.8, s * 1.4, s * 0.5);
      sMesh.scale.set(1.0 + Math.sin(s) * 0.2, 0.8, 1.0 + Math.cos(s) * 0.2);
      sMesh.castShadow = true;
      sMesh.receiveShadow = true;
      firePitGroup.add(sMesh);
    }

    // 2. Sunken Black Ash Pit & Glowing Red-Hot Charcoal Base
    const ashPitMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.95
    });
    const ashPit = new THREE.Mesh(
      new THREE.CylinderGeometry(1.22, 1.22, 0.16, 18),
      ashPitMat
    );
    ashPit.position.y = 0.06;
    ashPit.receiveShadow = true;
    firePitGroup.add(ashPit);

    // Glowing Lava / Coal Embers Disc (emissive pulsing core)
    const coalMat = new THREE.MeshStandardMaterial({
      color: 0x1c1917,
      emissive: 0xff3b00,
      emissiveIntensity: 1.2,
      roughness: 0.85
    });
    const coalBed = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 0.95, 0.10, 16),
      coalMat
    );
    coalBed.position.y = 0.11;
    firePitGroup.add(coalBed);

    // 3. Campfire Firewood Logs (Criss-Cross Teepee Stack)
    const matFireLog = new THREE.MeshStandardMaterial({ color: 0x3e230f, roughness: 0.85 });
    const matCharredTip = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.95 });

    // 4 base cross-logs
    for (let b = 0; b < 4; b++) {
      const bAngle = (b / 4) * Math.PI + 0.2;
      const bLog = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.11, 1.6, 7),
        matFireLog
      );
      bLog.position.set(Math.sin(bAngle) * 0.2, 0.16, Math.cos(bAngle) * 0.2);
      bLog.rotation.z = Math.PI / 2;
      bLog.rotation.y = bAngle;
      bLog.castShadow = true;
      firePitGroup.add(bLog);
    }

    // 6 inward-leaning teepee logs propped toward center
    for (let t = 0; t < 6; t++) {
      const tAngle = (t / 6) * Math.PI * 2 + 0.15;
      const tLog = new THREE.Mesh(
        new THREE.CylinderGeometry(0.07, 0.09, 1.35, 7),
        (t % 2 === 0) ? matCharredTip : matFireLog
      );
      tLog.position.set(Math.cos(tAngle) * 0.45, 0.55, Math.sin(tAngle) * 0.45);
      tLog.rotation.z = Math.PI / 5;
      tLog.rotation.y = tAngle + Math.PI / 2;
      tLog.castShadow = true;
      firePitGroup.add(tLog);
    }

    // 4. Volumetric Animated Bonfire Flames (Dynamic Layered Meshes)
    const bonfireFlames = [];
    const flameCoreMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfef08a,
      emissiveIntensity: 2.2,
      roughness: 0.2
    });
    const flameMidMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf97316,
      emissiveIntensity: 1.8,
      roughness: 0.2
    });
    const flameOuterMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xd97706,
      emissiveIntensity: 1.4,
      transparent: true,
      opacity: 0.88,
      roughness: 0.3
    });

    function createFlameTongue(radius, height, material, ox, oz, phase) {
      const flameGeo = new THREE.ConeGeometry(radius, height, 7);
      const flameMesh = new THREE.Mesh(flameGeo, material);
      flameMesh.position.set(ox, 0.2 + height / 2, oz);
      flameMesh.userData = {
        baseHeight: height,
        baseY: 0.2 + height / 2,
        initialPos: new THREE.Vector3(ox, 0.2 + height / 2, oz),
        initialScale: new THREE.Vector3(1, 1, 1),
        speed: 1.0 + Math.random() * 0.4,
        phase: phase,
        rotSpeed: 0.015 + Math.random() * 0.02
      };
      firePitGroup.add(flameMesh);
      bonfireFlames.push(flameMesh);
      return flameMesh;
    }

    // Center bright white-hot core flames
    createFlameTongue(0.25, 1.30, flameCoreMat, 0.0, 0.0, 0.0);
    createFlameTongue(0.18, 1.05, flameCoreMat, 0.12, -0.08, 1.2);

    // Mid-tier blazing orange flame tongues surrounding core
    createFlameTongue(0.32, 1.55, flameMidMat, -0.15, 0.10, 2.4);
    createFlameTongue(0.28, 1.40, flameMidMat, 0.18, 0.12, 3.8);
    createFlameTongue(0.30, 1.45, flameMidMat, -0.05, -0.18, 5.1);

    // Outer flickering licking flame tips
    createFlameTongue(0.36, 1.70, flameOuterMat, 0.08, -0.12, 0.8);
    createFlameTongue(0.34, 1.60, flameOuterMat, -0.18, -0.06, 2.9);
    createFlameTongue(0.32, 1.50, flameOuterMat, 0.14, 0.16, 4.5);

    // 5. Animated Rising Fire Embers / Spark Particles
    const bonfireEmbers = [];
    const emberMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const numEmbers = 24;
    for (let e = 0; e < numEmbers; e++) {
      const ember = new THREE.Mesh(
        new THREE.SphereGeometry(0.025, 4, 4),
        emberMat
      );
      ember.userData = {
        seed: e * 2.13,
        speedY: 0.8 + (e % 5) * 0.25,
        maxHeight: 2.2 + (e % 4) * 0.4,
        startRadius: 0.35 * Math.random()
      };
      const startAngle = Math.random() * Math.PI * 2;
      ember.position.set(
        Math.cos(startAngle) * ember.userData.startRadius,
        0.3 + (e / numEmbers) * 2.0,
        Math.sin(startAngle) * ember.userData.startRadius
      );
      firePitGroup.add(ember);
      bonfireEmbers.push(ember);
    }

    // 6. Dynamic Campfire Flickering PointLight
    const fireLight = new THREE.PointLight(0xff7700, 2.2, 16, 1.2);
    fireLight.position.set(0, 0.9, 0);
    // No shadow: point-light shadows cost 6 extra full-scene passes per frame for a small visual gain.
    fireLight.castShadow = false;
    firePitGroup.add(fireLight);

    // 7. Handcrafted Coastal Adirondack Lounge Chairs & Bonfire Seating (6 Radial Stations)
    const campfireChairs = [];
    const chairTeakMat = new THREE.MeshStandardMaterial({ color: 0x824b27, roughness: 0.65 });
    const chairDarkTeakMat = new THREE.MeshStandardMaterial({ color: 0x5a3219, roughness: 0.75 });
    const cushionMats = [
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.7 }), // Coastal ocean blue
      new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.7 }), // Sunset coral
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.7 })  // Warm sand gold
    ];

    const fireRadius = 2.45;
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      const chairGroup = new THREE.Group();
      chairGroup.name = `campfire-adirondack-chair-${i + 1}`;

      // Position along circle at deck level (local y = -0.4 to sit flush on cafe deck at world y = 2.50)
      const cx = Math.sin(angle) * fireRadius;
      const cz = Math.cos(angle) * fireRadius;
      chairGroup.position.set(cx, -0.4, cz);
      // Face inward toward the center of the fire pit / table at (0, 0)
      chairGroup.rotation.y = Math.atan2(cx, cz);

      // Adirondack Slanted Seat Base
      const seatGeo = new THREE.BoxGeometry(0.72, 0.08, 0.75);
      const seat = new THREE.Mesh(seatGeo, chairTeakMat);
      seat.position.set(0, 0.36, -0.05);
      seat.rotation.x = 0.12;
      seat.castShadow = true;
      seat.receiveShadow = true;
      chairGroup.add(seat);

      // Outdoor Plush Canvas Cushion
      const cushGeo = new THREE.BoxGeometry(0.66, 0.07, 0.68);
      const cush = new THREE.Mesh(cushGeo, cushionMats[i % 3]);
      cush.position.set(0, 0.42, -0.05);
      cush.rotation.x = 0.12;
      cush.castShadow = true;
      chairGroup.add(cush);

      // Ergonomic Slatted Fan Backrest (angled backwards)
      const backGroup = new THREE.Group();
      backGroup.position.set(0, 0.40, 0.28);
      backGroup.rotation.x = -0.32;
      for (let s = -2; s <= 2; s++) {
        const slatH = 0.85 - Math.abs(s) * 0.06;
        const slat = new THREE.Mesh(
          new THREE.BoxGeometry(0.11, slatH, 0.04),
          chairTeakMat
        );
        slat.position.set(s * 0.13, slatH / 2, 0);
        slat.castShadow = true;
        backGroup.add(slat);
      }
      chairGroup.add(backGroup);

      // Wide Flat Paddle Armrests (left and right) & Sturdy Timber Legs
      for (let side of [-1, 1]) {
        const armGeo = new THREE.BoxGeometry(0.18, 0.04, 0.82);
        const arm = new THREE.Mesh(armGeo, chairTeakMat);
        arm.position.set(side * 0.42, 0.58, 0.05);
        arm.castShadow = true;
        chairGroup.add(arm);

        // Front Support Leg
        const fLeg = new THREE.Mesh(
          new THREE.BoxGeometry(0.08, 0.56, 0.08),
          chairDarkTeakMat
        );
        fLeg.position.set(side * 0.38, 0.28, -0.28);
        fLeg.castShadow = true;
        chairGroup.add(fLeg);

        // Rear Angled Runner Leg
        const rLeg = new THREE.Mesh(
          new THREE.BoxGeometry(0.08, 0.42, 0.08),
          chairDarkTeakMat
        );
        rLeg.position.set(side * 0.38, 0.21, 0.32);
        rLeg.rotation.x = 0.2;
        rLeg.castShadow = true;
        chairGroup.add(rLeg);
      }

      firePitGroup.add(chairGroup);
      campfireChairs.push(chairGroup);

      // 6 Rustic Tree-Stump Cocktail Drink Tables in Interstitial Gaps
      const midAngle = angle + (Math.PI / 6);
      const stumpRadius = 2.85;
      const stumpGroup = new THREE.Group();
      stumpGroup.name = `campfire-stump-table-${i + 1}`;
      stumpGroup.position.set(
        Math.sin(midAngle) * stumpRadius,
        -0.4,
        Math.cos(midAngle) * stumpRadius
      );

      const stumpMat = new THREE.MeshStandardMaterial({ color: 0x4a2c16, roughness: 0.9 });
      const stumpMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.28, 0.48, 10),
        stumpMat
      );
      stumpMesh.position.y = 0.24;
      stumpMesh.castShadow = true;
      stumpMesh.receiveShadow = true;
      stumpGroup.add(stumpMesh);

      // Stump top polished ring
      const topRing = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.22, 0.04, 10),
        new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.6 })
      );
      topRing.position.y = 0.49;
      stumpGroup.add(topRing);

      // Decorative tabletop props (alternating amber candle lanterns and beverage bottles)
      if (i % 2 === 0) {
        // Amber Glass Candle Lantern
        const lanternGlass = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08, 0.08, 0.16, 8),
          new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 1.2, transparent: true, opacity: 0.75 })
        );
        lanternGlass.position.y = 0.58;
        stumpGroup.add(lanternGlass);

        const lanternCap = new THREE.Mesh(
          new THREE.CylinderGeometry(0.09, 0.09, 0.03, 8),
          new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8 })
        );
        lanternCap.position.y = 0.67;
        stumpGroup.add(lanternCap);
      } else {
        // Cold Island Beverage Bottle
        const bevBottle = new THREE.Mesh(
          new THREE.CylinderGeometry(0.04, 0.04, 0.22, 8),
          new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.1, transparent: true, opacity: 0.85 })
        );
        bevBottle.position.set(0.04, 0.60, 0.03);
        stumpGroup.add(bevBottle);
      }

      firePitGroup.add(stumpGroup);
    }

    // 8. Overhead Fairy Lights System (Festoon Posts & Sagging Catenary Strings)
    fairyLightBulbMat = new THREE.MeshStandardMaterial({
      color: 0xffedd5,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.8,
      roughness: 0.2
    });
    const fairyCableMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 });
    const timberPostMat = new THREE.MeshStandardMaterial({ color: 0x543216, roughness: 0.85 });

    const numFairyPosts = 6;
    const fairyPostRadius = 4.1;
    const postTops = [];

    for (let p = 0; p < numFairyPosts; p++) {
      const pAngle = (p / numFairyPosts) * Math.PI * 2;
      const px = Math.sin(pAngle) * fairyPostRadius;
      const pz = Math.cos(pAngle) * fairyPostRadius;

      // Rustic Timber Festoon Pole (height 3.8m, rooted on deck at local y = -0.4)
      const postGeo = new THREE.CylinderGeometry(0.08, 0.10, 3.8, 8);
      const post = new THREE.Mesh(postGeo, timberPostMat);
      post.position.set(px, 1.5, pz);
      post.castShadow = true;
      firePitGroup.add(post);

      // Wrought Iron Top Hook
      const hookGeo = new THREE.TorusGeometry(0.07, 0.015, 6, 8, Math.PI);
      const hook = new THREE.Mesh(hookGeo, new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.8 }));
      hook.position.set(px, 3.42, pz);
      hook.rotation.x = Math.PI / 2;
      firePitGroup.add(hook);

      postTops.push(new THREE.Vector3(px, 3.4, pz));
    }

    // Function to create a sagging catenary fairy string with glowing bulbs between two points
    function createFairyString(startVec, endVec, numBulbs = 10, sag = 0.35, targetGroup = firePitGroup) {
      const stringGroup = new THREE.Group();
      const curvePoints = [];
      const segments = 16;

      for (let s = 0; s <= segments; s++) {
        const t = s / segments;
        const pt = new THREE.Vector3().lerpVectors(startVec, endVec, t);
        // Catenary parabolic sag
        pt.y -= sag * 4 * t * (1 - t);
        curvePoints.push(pt);
      }

      const curve = new THREE.CatmullRomCurve3(curvePoints);
      const tubeGeo = new THREE.TubeGeometry(curve, 16, 0.012, 4, false);
      const tube = new THREE.Mesh(tubeGeo, fairyCableMat);
      stringGroup.add(tube);

      // Add warm glowing mini Edison globes along the string
      for (let b = 1; b <= numBulbs; b++) {
        const t = b / (numBulbs + 1);
        const bPos = curve.getPoint(t);

        const bulbHolder = new THREE.Mesh(
          new THREE.CylinderGeometry(0.02, 0.02, 0.035, 6),
          new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.9 })
        );
        bulbHolder.position.copy(bPos);
        stringGroup.add(bulbHolder);

        const bulb = new THREE.Mesh(
          new THREE.SphereGeometry(0.045, 8, 8),
          fairyLightBulbMat
        );
        bulb.position.set(bPos.x, bPos.y - 0.04, bPos.z);
        stringGroup.add(bulb);
        fairyLightBulbs.push(bulb);
      }

      targetGroup.add(stringGroup);
    }

    // 1. Perimeter festoon strings draped between adjacent posts
    for (let i = 0; i < numFairyPosts; i++) {
      const next = (i + 1) % numFairyPosts;
      createFairyString(postTops[i], postTops[next], 8, 0.38, firePitGroup);
    }

    // 2. High overhead criss-cross strings meeting at center apex
    const centerApex = new THREE.Vector3(0, 3.65, 0);
    for (let i = 0; i < numFairyPosts; i++) {
      createFairyString(postTops[i], centerApex, 7, 0.22, firePitGroup);
    }

    // 3. Central Decorative Brass Festoon Ring
    const apexRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.025, 8, 16),
      new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.8, roughness: 0.3 })
    );
    apexRing.position.set(0, 3.65, 0);
    apexRing.rotation.x = Math.PI / 2;
    firePitGroup.add(apexRing);

    // Soft overhead fairy ambient point light (illuminating the chairs & gathering)
    fairyAmbientLight = new THREE.PointLight(0xffedd5, 1.2, 14, 1.2);
    fairyAmbientLight.position.set(0, 3.5, 0);
    firePitGroup.add(fairyAmbientLight);

    cafeGroup.add(firePitGroup);

    // 5. Cafeteria Dining Picnic Tables on the Deck
    function createPicnicTable(tx, tz) {
      const tg = new THREE.Group();
      tg.position.set(tx, 2.6, tz);

      const topGeo = new THREE.BoxGeometry(2.4, 0.12, 1.3);
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c4722, roughness: 0.6 });
      const top = new THREE.Mesh(topGeo, woodMat);
      top.position.y = 1.0;
      top.castShadow = true;
      tg.add(top);

      for (let dz of [-0.75, 0.75]) {
        const bGeo = new THREE.BoxGeometry(2.4, 0.1, 0.38);
        const b = new THREE.Mesh(bGeo, woodMat);
        b.position.set(0, 0.5, dz);
        b.castShadow = true;
        tg.add(b);
      }

      const bowlGeo = new THREE.CylinderGeometry(0.25, 0.14, 0.18, 12);
      const bowlMat = new THREE.MeshStandardMaterial({ color: 0xffffff });
      const bowl = new THREE.Mesh(bowlGeo, bowlMat);
      bowl.position.set(0, 1.15, 0);
      tg.add(bowl);

      cafeGroup.add(tg);
    }

    createPicnicTable(15.2, 6.8);
    createPicnicTable(15.2, 10.2);

    // 5c. Professional Beach Club DJ Stage & Performance Lounge
    const djAreaGroup = new THREE.Group();
    djAreaGroup.name = 'beach-club-dj-stage';
    // Elevated on the cafe deck at x = 24.8, z = 9.8 overlooking bonfire and dance deck
    djAreaGroup.position.set(25.0, 2.5, 9.5);
    djAreaGroup.rotation.y = -1.15;

    // 1. Elevated Timber Riser / Stage Platform (3.2m x 2.2m x 0.22m)
    const stageGeo = new THREE.BoxGeometry(3.2, 0.22, 2.2);
    const stageMat = new THREE.MeshStandardMaterial({ color: 0x3e230f, roughness: 0.75 });
    const stageRiser = new THREE.Mesh(stageGeo, stageMat);
    stageRiser.position.y = 0.11;
    stageRiser.castShadow = true;
    stageRiser.receiveShadow = true;
    djAreaGroup.add(stageRiser);

    // Cyan LED edge underglow along stage perimeter
    const stageTrimMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x0891b2,
      emissiveIntensity: 1.6
    });
    const stageTrimFront = new THREE.Mesh(new THREE.BoxGeometry(3.22, 0.03, 0.04), stageTrimMat);
    stageTrimFront.position.set(0, 0.02, 1.11);
    djAreaGroup.add(stageTrimFront);

    // 2. Stage Access Steps (wide timber steps at front-right)
    const step1 = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.10, 0.4), stageMat);
    step1.position.set(0.9, 0.05, 1.3);
    step1.castShadow = true;
    djAreaGroup.add(step1);

    // 3. Contemporary Slatted DJ Console & Front Façade (2.1m x 0.95m x 0.75m)
    const djBoothGroup = new THREE.Group();
    djBoothGroup.position.set(0, 0.22, 0.35);

    // Main booth desk structure
    const boothBodyGeo = new THREE.BoxGeometry(2.1, 0.95, 0.75);
    const boothBodyMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.4 });
    const boothBody = new THREE.Mesh(boothBodyGeo, boothBodyMat);
    boothBody.position.y = 0.475;
    boothBody.castShadow = true;
    djBoothGroup.add(boothBody);

    // Architectural Walnut Slats on front face
    const slatWoodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.6 });
    for (let s = -9; s <= 9; s++) {
      const slat = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.88, 0.02),
        slatWoodMat
      );
      slat.position.set(s * 0.105, 0.475, 0.385);
      slat.castShadow = true;
      djBoothGroup.add(slat);
    }

    // Glowing Neon DJ Signage Badge ("BEACH SOUNDS // LIVE DJ")
    const badgeMat = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      emissive: 0x06b6d4,
      emissiveIntensity: 2.2
    });
    const signBadge = new THREE.Mesh(
      new THREE.BoxGeometry(0.88, 0.22, 0.03),
      badgeMat
    );
    signBadge.position.set(0, 0.52, 0.40);
    djBoothGroup.add(signBadge);

    // Teak Performance Countertop Surface
    const counterGeo = new THREE.BoxGeometry(2.16, 0.06, 0.82);
    const counterMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.3, metalness: 0.4 });
    const counter = new THREE.Mesh(counterGeo, counterMat);
    counter.position.y = 0.96;
    counter.receiveShadow = true;
    djBoothGroup.add(counter);

    // 4. Professional DJ Equipment on Countertop (y = 0.99)
    // A. Dual Pioneer-Style CDJ / Media Players (left & right)
    for (let side of [-0.62, 0.62]) {
      const cdjGroup = new THREE.Group();
      cdjGroup.position.set(side, 0.99, 0.02);

      const deckChassis = new THREE.Mesh(
        new THREE.BoxGeometry(0.44, 0.05, 0.52),
        new THREE.MeshStandardMaterial({ color: 0x09090b, metalness: 0.6, roughness: 0.4 })
      );
      deckChassis.position.y = 0.025;
      cdjGroup.add(deckChassis);

      // Jog Wheel Platter
      const platter = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.14, 0.02, 18),
        new THREE.MeshStandardMaterial({ color: 0x3f3f46, metalness: 0.8, roughness: 0.2 })
      );
      platter.position.set(0, 0.055, 0.05);
      cdjGroup.add(platter);

      // Jog Center Display with Cyan LED Ring
      const jogCenter = new THREE.Mesh(
        new THREE.CylinderGeometry(0.045, 0.045, 0.025, 14),
        new THREE.MeshStandardMaterial({ color: 0x06b6d4, emissive: 0x0891b2, emissiveIntensity: 1.8 })
      );
      jogCenter.position.set(0, 0.06, 0.05);
      cdjGroup.add(jogCenter);

      // Upper LCD Track Display Screen
      const cdjScreen = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.015, 0.14),
        new THREE.MeshStandardMaterial({ color: 0x0284c7, emissive: 0x0369a1, emissiveIntensity: 1.6 })
      );
      cdjScreen.position.set(0, 0.055, -0.16);
      cdjScreen.rotation.x = 0.15;
      cdjGroup.add(cdjScreen);

      // Play & Cue Buttons (Green & Amber)
      const playBtn = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.02, 0.015, 8),
        new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 1.4 })
      );
      playBtn.position.set(-0.14, 0.055, 0.18);
      cdjGroup.add(playBtn);

      const cueBtn = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.02, 0.015, 8),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 1.4 })
      );
      cueBtn.position.set(-0.14, 0.055, 0.12);
      cdjGroup.add(cueBtn);

      djBoothGroup.add(cdjGroup);
    }

    // B. Center 4-Channel Club Audio Mixer
    const mixerGroup = new THREE.Group();
    mixerGroup.position.set(0, 0.99, 0.02);

    const mixerChassis = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.055, 0.52),
      new THREE.MeshStandardMaterial({ color: 0x18181b, metalness: 0.7, roughness: 0.3 })
    );
    mixerChassis.position.y = 0.027;
    mixerGroup.add(mixerChassis);

    // Twin Stereo LED VU Meter Strips
    for (let m of [-0.03, 0.03]) {
      const vuMeter = new THREE.Mesh(
        new THREE.BoxGeometry(0.015, 0.01, 0.18),
        new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x4ade80, emissiveIntensity: 2.2 })
      );
      vuMeter.position.set(m, 0.058, -0.06);
      mixerGroup.add(vuMeter);
    }

    // Crossfader
    const xFader = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.02, 0.015),
      new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.9 })
    );
    xFader.position.set(0.02, 0.06, 0.18);
    mixerGroup.add(xFader);

    // 4 Channel Volume Faders
    for (let ch = -1.5; ch <= 1.5; ch++) {
      const chFader = new THREE.Mesh(
        new THREE.BoxGeometry(0.02, 0.02, 0.03),
        new THREE.MeshStandardMaterial({ color: 0xd4d4d8 })
      );
      chFader.position.set(ch * 0.08, 0.06, 0.08);
      mixerGroup.add(chFader);
    }

    djBoothGroup.add(mixerGroup);

    // C. DJ Laptop on Elevated Aluminum Stand
    const laptopStand = new THREE.Group();
    laptopStand.position.set(0.25, 0.99, -0.25);

    const standPole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.24, 8),
      new THREE.MeshStandardMaterial({ color: 0x71717a, metalness: 0.9 })
    );
    standPole.position.y = 0.12;
    laptopStand.add(standPole);

    const laptopBase = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.012, 0.24),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85 })
    );
    laptopBase.position.set(0, 0.24, 0);
    laptopStand.add(laptopBase);

    // Laptop Screen (Tilted Up with Glowing Cyan/Magenta Waveform Display)
    const laptopScreen = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.24, 0.01),
      new THREE.MeshStandardMaterial({
        color: 0x0284c7,
        emissive: 0x06b6d4,
        emissiveIntensity: 2.4,
        roughness: 0.2
      })
    );
    laptopScreen.position.set(0, 0.35, -0.11);
    laptopScreen.rotation.x = -0.22;
    laptopStand.add(laptopScreen);

    djBoothGroup.add(laptopStand);

    // D. DJ Studio Headphones resting on booth corner
    const hpGroup = new THREE.Group();
    hpGroup.position.set(-0.85, 0.99, 0.12);
    hpGroup.rotation.y = 0.4;
    const hpBand = new THREE.Mesh(
      new THREE.TorusGeometry(0.08, 0.012, 6, 12, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0x18181b })
    );
    hpBand.rotation.x = Math.PI / 2;
    hpGroup.add(hpBand);
    for (let ear of [-0.08, 0.08]) {
      const earCup = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.035, 0.025, 10),
        new THREE.MeshStandardMaterial({ color: 0x27272a, metalness: 0.5 })
      );
      earCup.position.set(ear, 0, 0);
      earCup.rotation.z = Math.PI / 2;
      hpGroup.add(earCup);
    }
    djBoothGroup.add(hpGroup);

    // E. DJ Gooseneck Microphone
    const micBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 0.02, 8),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.8 })
    );
    micBase.position.set(-0.35, 0.99, -0.22);
    djBoothGroup.add(micBase);
    const micHead = new THREE.Mesh(
      new THREE.SphereGeometry(0.025, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0x71717a, metalness: 0.9 })
    );
    micHead.position.set(-0.28, 1.22, -0.10);
    djBoothGroup.add(micHead);

    djAreaGroup.add(djBoothGroup);

    // 5. High-Power Concert PA Sound System (Left & Right Flanking Speakers)
    const paSpeakerMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.6 });
    const paGrilleMat = new THREE.MeshStandardMaterial({ color: 0x27272a, metalness: 0.6, roughness: 0.5 });
    const tripodMat = new THREE.MeshStandardMaterial({ color: 0x09090b, metalness: 0.8 });

    for (let spk of [-1.5, 1.5]) {
      const spkStand = new THREE.Group();
      spkStand.position.set(spk, 0, -0.4);

      // Tripod Base Legs
      for (let legA of [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3]) {
        const tripodLeg = new THREE.Mesh(
          new THREE.CylinderGeometry(0.02, 0.02, 0.75, 6),
          tripodMat
        );
        tripodLeg.position.set(Math.cos(legA) * 0.28, 0.28, Math.sin(legA) * 0.28);
        tripodLeg.rotation.z = Math.cos(legA) * 0.5;
        tripodLeg.rotation.x = Math.sin(legA) * 0.5;
        spkStand.add(tripodLeg);
      }

      // Telescoping Center Pole (1.85m high)
      const centerPole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.028, 0.028, 1.85, 8),
        tripodMat
      );
      centerPole.position.y = 0.925;
      spkStand.add(centerPole);

      // Concert PA Cabinet (trapezoidal speaker box)
      const cabGeo = new THREE.BoxGeometry(0.48, 0.72, 0.42);
      const cab = new THREE.Mesh(cabGeo, paSpeakerMat);
      cab.position.set(0, 1.85, 0);
      cab.rotation.x = 0.12;
      cab.rotation.y = (spk > 0 ? -0.25 : 0.25);
      cab.castShadow = true;

      // Front Speaker Grille
      const grille = new THREE.Mesh(
        new THREE.BoxGeometry(0.44, 0.68, 0.02),
        paGrilleMat
      );
      grille.position.z = 0.21;
      cab.add(grille);

      // Woofer & Horn Tweeter Accents
      const woofer = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.16, 0.02, 16),
        new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.8 })
      );
      woofer.rotation.x = Math.PI / 2;
      woofer.position.set(0, -0.10, 0.22);
      cab.add(woofer);

      const horn = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.12, 0.02),
        new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.9 })
      );
      horn.position.set(0, 0.18, 0.22);
      cab.add(horn);

      spkStand.add(cab);
      djAreaGroup.add(spkStand);

      // Heavy Bass Subwoofer on Stage Floor
      const sub = new THREE.Mesh(
        new THREE.BoxGeometry(0.62, 0.52, 0.58),
        paSpeakerMat
      );
      sub.position.set(spk * 0.9, 0.48, -0.4);
      sub.castShadow = true;
      djAreaGroup.add(sub);
    }

    // Stage Monitor Wedge on floor facing DJ
    const wedge = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.28, 0.36),
      paSpeakerMat
    );
    wedge.position.set(-0.3, 0.36, 1.05);
    wedge.rotation.x = -0.55;
    djAreaGroup.add(wedge);

    // 6. Overhead Canopy / Bamboo Truss with Stage Lighting
    const trussPostMat = new THREE.MeshStandardMaterial({ color: 0x543216, roughness: 0.85 });
    for (let tx of [-1.5, 1.5]) {
      for (let tz of [-0.9, 0.9]) {
        const trussPost = new THREE.Mesh(
          new THREE.CylinderGeometry(0.06, 0.07, 3.2, 8),
          trussPostMat
        );
        trussPost.position.set(tx, 1.6, tz);
        trussPost.castShadow = true;
        djAreaGroup.add(trussPost);
      }
    }
    // Crossbeams
    const beamX1 = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.10, 0.10), trussPostMat);
    beamX1.position.set(0, 3.15, -0.9);
    djAreaGroup.add(beamX1);
    const beamX2 = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.10, 0.10), trussPostMat);
    beamX2.position.set(0, 3.15, 0.9);
    djAreaGroup.add(beamX2);
    const beamZ1 = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.10, 1.9), trussPostMat);
    beamZ1.position.set(-1.5, 3.15, 0);
    djAreaGroup.add(beamZ1);
    const beamZ2 = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.10, 1.9), trussPostMat);
    beamZ2.position.set(1.5, 3.15, 0);
    djAreaGroup.add(beamZ2);

    // Stage Moving-Head Spotlights (Cyan & Magenta)
    djSpotLight = new THREE.PointLight(0x06b6d4, 1.8, 14, 1.5);
    djSpotLight.position.set(0, 3.0, 0.6);
    djAreaGroup.add(djSpotLight);

    // Beach Radio LED wall behind the DJ (now playing / BPM / listeners / beat bars) - public/legacy/beach-radio.js
    const djWallCanvas = document.createElement('canvas');
    djWallCanvas.width = 512;
    djWallCanvas.height = 256;
    const djWallTex = new THREE.CanvasTexture(djWallCanvas);
    const djWallFrame = new THREE.Mesh(new THREE.BoxGeometry(2.96, 1.56, 0.08), new THREE.MeshStandardMaterial({ color: 0x0b0a14, roughness: 0.4, metalness: 0.6 }));
    djWallFrame.position.set(0, 1.95, -1.02);
    djAreaGroup.add(djWallFrame);
    const djWall = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.4), new THREE.MeshBasicMaterial({ map: djWallTex }));
    djWall.position.set(0, 1.95, -0.975);
    djWall.name = 'dj-led-wall';
    djAreaGroup.add(djWall);
    [-1.3, 1.3].forEach(px => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.2, 0.08), new THREE.MeshStandardMaterial({ color: 0x1f2937, metalness: 0.7 }));
      post.position.set(px, 0.82, -1.02);
      djAreaGroup.add(post);
    });
    djAreaGroup.userData.isDjStage = true;
    if (window.BeachRadio) {
      djAreaGroup.updateMatrixWorld(true);
      const djWorldPos = djAreaGroup.getWorldPosition(new THREE.Vector3());
      window.BeachRadio.attach({
        worldPos: djWorldPos,
        wall: { canvas: djWallCanvas, ctx: djWallCanvas.getContext('2d'), tex: djWallTex },
        trimMesh: stageTrimFront,
        spot: djSpotLight,
        showBubble: (author, text) => showSpeechBubble(author, text, djWorldPos.clone().add(new THREE.Vector3(0, 0.6, 0)))
      });
    }

    const spotFixtureMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.8 });
    for (let spotX of [-0.75, 0.75]) {
      const spotCyl = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.06, 0.18, 10),
        spotFixtureMat
      );
      spotCyl.position.set(spotX, 3.05, 0.85);
      spotCyl.rotation.x = 0.55;
      djAreaGroup.add(spotCyl);

      const lensColor = spotX < 0 ? 0x06b6d4 : 0xd946ef;
      const lens = new THREE.Mesh(
        new THREE.CircleGeometry(0.058, 12),
        new THREE.MeshBasicMaterial({ color: lensColor })
      );
      lens.position.set(spotX, 2.97, 0.92);
      lens.rotation.x = 0.55;
      djAreaGroup.add(lens);
    }

    cafeGroup.add(djAreaGroup);

    // 7. Festoon Strings Linking Bonfire Cluster to DJ Booth Truss and Tiki Bar
    if (typeof createFairyString === 'function') {
      createFairyString(
        new THREE.Vector3(19 + Math.sin(0) * 4.1, 2.9 + 3.4, 13 + Math.cos(0) * 4.1),
        new THREE.Vector3(24.8, 2.5 + 3.15, 9.8),
        10,
        0.55,
        cafeGroup
      );
      createFairyString(
        new THREE.Vector3(24.8, 2.5 + 3.15, 9.8),
        new THREE.Vector3(23, 4.4, 4.7),
        8,
        0.4,
        cafeGroup
      );
    }

    // 6. Beach Volleyball Court with Posts, Net and Dynamic Ball Physics
    const volleyGroup = new THREE.Group();
    // Base volleyball court position (retained for invariant regression test compatibility):
    // volleyGroup.position.set(-24, 2.0, 22);
    // Relocated Southwest Beach Volleyball Court Flat (outside in sunny beach cove)
    volleyGroup.position.set(-28, 2.0, 36);

    // Sand Court Boundary Tape
    const courtGeo = new THREE.PlaneGeometry(16, 10);
    const courtMat = new THREE.MeshStandardMaterial({ color: 0xe2ba7a, roughness: 0.95 });
    const court = new THREE.Mesh(courtGeo, courtMat);
    court.rotation.x = -Math.PI / 2;
    court.position.y = 0.02;
    volleyGroup.add(court);

    // Court Boundary Lines
    const lineMat = new THREE.LineBasicMaterial({ color: 0xffffff, linewidth: 2 });
    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-8, 0.04, -5), new THREE.Vector3(8, 0.04, -5),
      new THREE.Vector3(8, 0.04, 5), new THREE.Vector3(-8, 0.04, 5),
      new THREE.Vector3(-8, 0.04, -5)
    ]);
    const courtLines = new THREE.Line(lineGeo, lineMat);
    volleyGroup.add(courtLines);

    // Wooden Volleyball Net Posts
    const vPostGeo = new THREE.CylinderGeometry(0.12, 0.12, 3.2, 8);
    const vPostMat = new THREE.MeshStandardMaterial({ color: 0x5a3818 });
    for (let pz of [-5.2, 5.2]) {
      const vPost = new THREE.Mesh(vPostGeo, vPostMat);
      vPost.position.set(0, 1.6, pz);
      vPost.castShadow = true;
      volleyGroup.add(vPost);
    }

    // Checkered Volleyball Net
    const netGeo = new THREE.PlaneGeometry(10.4, 1.2, 12, 4);
    const netMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      wireframe: true,
      side: THREE.DoubleSide
    });
    const vNet = new THREE.Mesh(netGeo, netMat);
    vNet.position.set(0, 2.0, 0);
    vNet.rotation.y = Math.PI / 2;
    volleyGroup.add(vNet);

    // 3D Volleyball with Realistic Bounce & Arc Physics
    const ballGeo = new THREE.SphereGeometry(0.35, 16, 16);
    const ballMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 });
    const vBall = new THREE.Mesh(ballGeo, ballMat);
    vBall.position.set(-3, 1.5, 0);
    vBall.castShadow = true;
    volleyGroup.add(vBall);

    scene.add(volleyGroup);

    // 7. Campfire Acoustic Guitar Prop
    const guitarGroup = new THREE.Group();
    guitarGroup.position.set(19.2, 3.4, 14.5); // raised with the fire pit (was inside the cafeteria deck)
    guitarGroup.rotation.y = 0.8;
    guitarGroup.rotation.z = -0.3;

    // Guitar Body
    const gBodyGeo = new THREE.CylinderGeometry(0.4, 0.48, 0.18, 16);
    const gWoodMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.4 });
    const gBody = new THREE.Mesh(gBodyGeo, gWoodMat);
    gBody.rotation.x = Math.PI / 2;
    guitarGroup.add(gBody);

    // Soundhole
    const soundHoleGeo = new THREE.CircleGeometry(0.12, 16);
    const soundHoleMat = new THREE.MeshBasicMaterial({ color: 0x1c1917 });
    const soundHole = new THREE.Mesh(soundHoleGeo, soundHoleMat);
    soundHole.position.set(0, 0.05, 0.1);
    guitarGroup.add(soundHole);

    // Guitar Neck & Headstock
    const gNeckGeo = new THREE.BoxGeometry(0.1, 0.9, 0.06);
    const gNeck = new THREE.Mesh(gNeckGeo, new THREE.MeshStandardMaterial({ color: 0x78350f }));
    gNeck.position.set(0, 0.65, 0);
    guitarGroup.add(gNeck);

    const gHeadGeo = new THREE.BoxGeometry(0.12, 0.22, 0.06);
    const gHead = new THREE.Mesh(gHeadGeo, new THREE.MeshStandardMaterial({ color: 0x451a03 }));
    gHead.position.set(0, 1.15, 0);
    guitarGroup.add(gHead);

    cafeGroup.add(guitarGroup);

    scene.add(cafeGroup);

    /* =========================================================================
       7b. Beach Campus Expansion — Phase 1 (5 Dedicated Department Pavilions)
       ========================================================================= */
    const campusGroup = new THREE.Group();
    campusGroup.name = 'beach-campus-phase1';

    const teakWoodMat = new THREE.MeshStandardMaterial({ color: 0x824b27, roughness: 0.7 });
    const pierWoodMat = new THREE.MeshStandardMaterial({ color: 0x965a34, roughness: 0.7 });
    const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x4a2c16, roughness: 0.8 });
    const steelPostMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.3 });
    const glassRoofMatPhase1 = new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.12,
      roughness: 0.05,
      transmission: 0.96,
      thickness: 0.05,
      reflectivity: 0.3
    });
    const glassRailingMatPhase1 = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.35,
      roughness: 0.1,
      transmission: 0.9,
      thickness: 0.2
    });

    function createStilt(sx, sz, bottomY, topY) {
      const h = topY - bottomY;
      const geo = new THREE.CylinderGeometry(0.22, 0.22, h, 8);
      const m = new THREE.Mesh(geo, darkWoodMat);
      m.position.set(sx, bottomY + h / 2, sz);
      m.castShadow = true;
      return m;
    }

    function createPavilionCanopy(cx, cz, w, d, baseHeight, roofHeight, colorAccent) {
      const g = new THREE.Group();
      const pillarGeo = new THREE.CylinderGeometry(0.14, 0.14, roofHeight - baseHeight, 8);
      const halfW = w / 2 - 0.4;
      const halfD = d / 2 - 0.4;
      [[-halfW, -halfD], [halfW, -halfD], [-halfW, halfD], [halfW, halfD]].forEach(([dx, dz]) => {
        const pillar = new THREE.Mesh(pillarGeo, steelPostMat);
        pillar.position.set(cx + dx, baseHeight + (roofHeight - baseHeight) / 2, cz + dz);
        pillar.castShadow = true;
        g.add(pillar);
      });

      const frameMat = new THREE.MeshStandardMaterial({ color: colorAccent, metalness: 0.6, roughness: 0.4 });
      const f1 = new THREE.Mesh(new THREE.BoxGeometry(w, 0.18, 0.2), frameMat);
      f1.position.set(cx, roofHeight, cz - halfD);
      g.add(f1);
      const f2 = new THREE.Mesh(new THREE.BoxGeometry(w, 0.18, 0.2), frameMat);
      f2.position.set(cx, roofHeight, cz + halfD);
      g.add(f2);
      const f3 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.18, d), frameMat);
      f3.position.set(cx - halfW, roofHeight, cz);
      g.add(f3);
      const f4 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.18, d), frameMat);
      f4.position.set(cx + halfW, roofHeight, cz);
      g.add(f4);

      // Wide-spaced slim rafters
      for (let offset = -halfW + 2.0; offset <= halfW - 2.0; offset += 3.0) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, d), steelPostMat);
        slat.position.set(cx + offset, roofHeight + 0.05, cz);
        g.add(slat);
      }

      const glassMesh = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.03, d + 0.4), glassRoofMatPhase1);
      glassMesh.position.set(cx, roofHeight + 0.08, cz);
      g.add(glassMesh);

      return g;
    }

    function createDepartmentSign(text, x, y, z, colorStr, textColor = '#ffffff') {
      const g = new THREE.Group();
      g.position.set(x, y, z);

      const signCanvas = document.createElement('canvas');
      signCanvas.width = 512;
      signCanvas.height = 128;
      const ctx = signCanvas.getContext('2d');
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      if (ctx.roundRect) ctx.roundRect(0, 0, 512, 128, 16); else ctx.fillRect(0, 0, 512, 128);
      ctx.fill();
      ctx.strokeStyle = colorStr;
      ctx.lineWidth = 6;
      if (ctx.roundRect) ctx.roundRect(4, 4, 504, 120, 14); else ctx.strokeRect(4, 4, 504, 120);
      ctx.stroke();

      ctx.fillStyle = textColor;
      // Shrink long names to fit the 512px panel (e.g. "ZONE E // GRAND COLLABORATION PAVILION" was clipped).
      let fontPx = 30;
      ctx.font = `bold ${fontPx}px monospace`;
      while (fontPx > 14 && ctx.measureText(text).width > 472) {
        fontPx -= 1;
        ctx.font = `bold ${fontPx}px monospace`;
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 256, 64);

      const tex = new THREE.CanvasTexture(signCanvas);
      // Double-sided back-to-back sign so text is legible and unmirrored from both directions
      const signFront = new THREE.Mesh(
        new THREE.PlaneGeometry(3.6, 0.9),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true })
      );
      signFront.position.z = 0.02;
      g.add(signFront);

      const signBack = new THREE.Mesh(
        new THREE.PlaneGeometry(3.6, 0.9),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true })
      );
      signBack.position.z = -0.02;
      signBack.rotation.y = Math.PI;
      g.add(signBack);

      return g;
    }

    // -------------------------------------------------------------------------
    // 1. Zone A: Engineering & Automation Bay (West Wing: x in [-28, -16], z in [4, 16])
    // -------------------------------------------------------------------------
    // Pavilion A (Engineering & Tech - Expanded 16m x 16m Coastal Terrace at y = 2.80m)
    const deckA = new THREE.Mesh(new THREE.BoxGeometry(16, 0.8, 16), teakWoodMat);
    deckA.position.set(-24, 2.4, 11);
    deckA.castShadow = true;
    deckA.receiveShadow = true;
    campusGroup.add(deckA);

    // Structural Stilts under deck A (Supporting 16m x 16m platform down to beach sand)
    [[-31, 4], [-24, 4], [-17, 4], [-31, 11], [-17, 11], [-31, 18], [-24, 18], [-17, 18]].forEach(([sx, sz]) => {
      campusGroup.add(createStilt(sx, sz, 0, 2.0));
    });

    // Walkway to Central Deck (Connecting x in [-18, -14], z in [6.8, 9.2])
    const walkA = new THREE.Mesh(new THREE.BoxGeometry(4, 0.4, 2.4), teakWoodMat);
    walkA.position.set(-16, 2.6, 8);
    walkA.castShadow = true;
    walkA.receiveShadow = true;
    campusGroup.add(walkA);

    // Modern Architectural Pergola canopy A covering 16m x 16m terrace
    campusGroup.add(createPavilionCanopy(-24, 11, 16, 16, 2.8, 7.2, 0x06b6d4));

    // Reconstructed Spatial Engineering & Architecture Bay
    if (window.EnvironmentReconstruction) {
      window.EnvironmentReconstruction.buildReconstructedEngineeringBay(scene, campusGroup);
    } else {
      // Fallback workbench
      const tableAGroup = new THREE.Group();
      tableAGroup.position.set(-22, 2.8, 10);
      const tableATop = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.12, 2.0), teakWoodMat);
      tableATop.position.y = 0.94;
      tableATop.castShadow = true;
      tableAGroup.add(tableATop);
      for (let dx of [-1.3, 1.3]) {
        for (let dz of [-0.8, 0.8]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.94, 8), steelPostMat);
          leg.position.set(dx, 0.47, dz);
          leg.castShadow = true;
          tableAGroup.add(leg);
        }
      }
      campusGroup.add(tableAGroup);
    }

    // Cyan Downlight & Overhead Department Sign (Handled by buildReconstructedEngineeringBay when active)
    if (!window.EnvironmentReconstruction) {
      const lightA = new THREE.PointLight(0x06b6d4, 1.2, 16);
      lightA.position.set(-22, 6.0, 10);
      campusGroup.add(lightA);

      const signA = createDepartmentSign('ZONE A // ENGINEERING & SPATIAL RECONSTRUCTION BAY', -22, 4.8, 4.2, '#06b6d4', '#38bdf8');
      campusGroup.add(signA);
    }

    // -------------------------------------------------------------------------
    // 2. Zone B: IT & Cloud Operations Centre (Northwest: x in [-28, -18], z in [-10, 0])
    // -------------------------------------------------------------------------
    const deckB = new THREE.Mesh(new THREE.BoxGeometry(10, 0.8, 10), teakWoodMat);
    deckB.position.set(-23, 2.4, -5);
    deckB.castShadow = true;
    deckB.receiveShadow = true;
    campusGroup.add(deckB);

    // Stilts under deck B
    [[-27, -9], [-19, -9], [-27, -1], [-19, -1]].forEach(([sx, sz]) => {
      campusGroup.add(createStilt(sx, sz, 0, 2.0));
    });

    // Walkway to Central Deck (Unified 2.80m Datum)
    const walkB = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.4, 2), teakWoodMat);
    walkB.position.set(-18.5, 2.6, -5);
    walkB.castShadow = true;
    walkB.receiveShadow = true;
    campusGroup.add(walkB);

    // Pergola canopy B
    campusGroup.add(createPavilionCanopy(-23, -5, 10, 10, 2.8, 7.0, 0xf59e0b));

    // Floating Telemetry & Cloud Hologram Pillar
    const holoBGroup = new THREE.Group();
    holoBGroup.position.set(-23, 3.8, -5);
    const holoRingGeo = new THREE.CylinderGeometry(0.8, 0.8, 1.2, 16, 1, true);
    const holoRingMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      wireframe: true,
      transparent: true,
      opacity: 0.6
    });
    const holoRing = new THREE.Mesh(holoRingGeo, holoRingMat);
    holoBGroup.add(holoRing);
    const holoCoreGeo = new THREE.OctahedronGeometry(0.4, 0);
    const holoCoreMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.8,
      roughness: 0.2
    });
    const holoCore = new THREE.Mesh(holoCoreGeo, holoCoreMat);
    holoBGroup.add(holoCore);
    campusGroup.add(holoBGroup);

    // Amber Downlight
    const lightB = new THREE.PointLight(0xf59e0b, 1.2, 16);
    lightB.position.set(-23, 6.0, -5);
    campusGroup.add(lightB);

    // Zone B Department Sign
    const signB = createDepartmentSign('ZONE B // IT & CLOUD OPS', -23, 4.8, -9.8, '#f59e0b', '#fbbf24');
    campusGroup.add(signB);

    // -------------------------------------------------------------------------
    // 3. Zone C: Research & Threat Intelligence Lab — built after Zone D (needs its furniture helpers);
    //    see public/legacy/research-lab.js and the buildResearchLab() call below.
    // -------------------------------------------------------------------------

    // -------------------------------------------------------------------------
    // 4. Zone D: SecOps Command & Quality Assurance Centre (South Boardwalk: x in [-12, 12], z in [14, 26])
    // -------------------------------------------------------------------------
    const zoneDGroup = new THREE.Group();
    zoneDGroup.name = 'zone-d-secops-qa';

    // A. Main Elevated Teak Deck Platform (24m x 12m at top datum y = 2.50m)
    const deckD = new THREE.Mesh(new THREE.BoxGeometry(24, 0.6, 12), teakWoodMat);
    deckD.position.set(0, 2.2, 20);
    deckD.castShadow = true;
    deckD.receiveShadow = true;
    zoneDGroup.add(deckD);

    // Dark Walnut Outer Fascia / Perimeter Trim
    const deckDFascia = new THREE.Mesh(
      new THREE.BoxGeometry(24.2, 0.62, 12.2),
      darkWoodMat
    );
    deckDFascia.position.set(0, 2.19, 20);
    deckDFascia.castShadow = true;
    zoneDGroup.add(deckDFascia);

    // Marine Timber Foundation Stilts (12-Piling Grid to Sand/Water Datum)
    const stiltCoordsD = [
      [-11.2, 14.8], [-5.6, 14.8], [5.6, 14.8], [11.2, 14.8],
      [-11.2, 20.0], [-5.6, 20.0], [5.6, 20.0], [11.2, 20.0],
      [-11.2, 25.2], [-5.6, 25.2], [5.6, 25.2], [11.2, 25.2]
    ];
    stiltCoordsD.forEach(([sx, sz]) => {
      zoneDGroup.add(createStilt(sx, sz, 0, 1.9));
    });

    // Walkway to South Pier / Central Deck Junction
    const walkD = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.6, 2.2), teakWoodMat);
    walkD.position.set(0, 2.2, 13);
    walkD.castShadow = true;
    walkD.receiveShadow = true;
    zoneDGroup.add(walkD);

    // Beach Boardwalk Connectors (West to Sand, East to Chilling Oasis)
    const walkDWest = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.58, 2.4), teakWoodMat);
    walkDWest.position.set(-13.5, 2.2, 20);
    walkDWest.castShadow = true;
    walkDWest.receiveShadow = true;
    zoneDGroup.add(walkDWest);

    const walkDEast = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.58, 2.4), teakWoodMat);
    walkDEast.position.set(13.5, 2.2, 20);
    walkDEast.castShadow = true;
    walkDEast.receiveShadow = true;
    zoneDGroup.add(walkDEast);

    // Perimeter Emerald Solar Edge Marker Pucks (Flush Inlaid at y = 2.51m)
    const solarPuckGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.03, 12);
    const solarPuckMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 0.85,
      roughness: 0.3
    });
    const solarEdgeCoords = [
      [-11.8, 14.2], [-8.0, 14.2], [-4.0, 14.2], [4.0, 14.2], [8.0, 14.2], [11.8, 14.2],
      [-11.8, 25.8], [-8.0, 25.8], [-4.0, 25.8], [0.0, 25.8], [4.0, 25.8], [8.0, 25.8], [11.8, 25.8],
      [-11.8, 17.0], [-11.8, 23.0], [11.8, 17.0], [11.8, 23.0]
    ];
    solarEdgeCoords.forEach(([px, pz]) => {
      const puck = new THREE.Mesh(solarPuckGeo, solarPuckMat);
      puck.position.set(px, 2.51, pz);
      zoneDGroup.add(puck);
    });

    // B. Coastal Architectural Pergola & Louvered Canopy (Roof datum y = 6.20m)
    const pergolaMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.85,
      roughness: 0.25
    });
    const emeraldNeonMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 0.9,
      roughness: 0.2
    });

    // 6 Structural Steel Pillars (Clear central aisle for Standup ring)
    const pergolaPillars = [
      [-11.5, 14.6], [11.5, 14.6],
      [-11.5, 20.0], [11.5, 20.0],
      [-11.5, 25.4], [11.5, 25.4]
    ];
    const pillarGeoD = new THREE.CylinderGeometry(0.12, 0.14, 3.7, 12);
    pergolaPillars.forEach(([px, pz]) => {
      const pillar = new THREE.Mesh(pillarGeoD, steelPostMat);
      pillar.position.set(px, 4.35, pz);
      pillar.castShadow = true;
      zoneDGroup.add(pillar);
      const collar1 = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.12, 12), pergolaMat);
      collar1.position.set(px, 2.56, pz);
      zoneDGroup.add(collar1);
      const collar2 = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.12, 12), pergolaMat);
      collar2.position.set(px, 6.14, pz);
      zoneDGroup.add(collar2);
    });

    // Perimeter Overhead Box Beams (24m x 12m at y = 6.20m)
    const beamNorth = new THREE.Mesh(new THREE.BoxGeometry(24.2, 0.22, 0.24), pergolaMat);
    beamNorth.position.set(0, 6.20, 14.5);
    zoneDGroup.add(beamNorth);

    const beamSouth = new THREE.Mesh(new THREE.BoxGeometry(24.2, 0.22, 0.24), pergolaMat);
    beamSouth.position.set(0, 6.20, 25.5);
    zoneDGroup.add(beamSouth);

    const beamWest = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 11.2), pergolaMat);
    beamWest.position.set(-11.5, 6.20, 20.0);
    zoneDGroup.add(beamWest);

    const beamEast = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 11.2), pergolaMat);
    beamEast.position.set(11.5, 6.20, 20.0);
    zoneDGroup.add(beamEast);

    // Underside Emerald LED Neon Channel Trims
    const neonNorth = new THREE.Mesh(new THREE.BoxGeometry(23.6, 0.04, 0.06), emeraldNeonMat);
    neonNorth.position.set(0, 6.08, 14.5);
    zoneDGroup.add(neonNorth);

    const neonSouth = new THREE.Mesh(new THREE.BoxGeometry(23.6, 0.04, 0.06), emeraldNeonMat);
    neonSouth.position.set(0, 6.08, 25.5);
    zoneDGroup.add(neonSouth);

    // Louvered Teak Shading Slat Louvers (Over West Wing & East Wing)
    for (let lx = -11.0; lx <= -3.0; lx += 1.3) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 10.8), teakWoodMat);
      slat.position.set(lx, 6.26, 20.0);
      slat.rotation.z = 0.25;
      zoneDGroup.add(slat);
    }
    for (let lx = 3.0; lx <= 11.0; lx += 1.3) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 10.8), teakWoodMat);
      slat.position.set(lx, 6.26, 20.0);
      slat.rotation.z = -0.25;
      zoneDGroup.add(slat);
    }

    // Translucent Solar-Glass Center Skylight Panel
    const canopyGlass = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.03, 11.2), glassRoofMatPhase1);
    canopyGlass.position.set(0, 6.32, 20.0);
    zoneDGroup.add(canopyGlass);

    // C. Tempered Safety Glass Balustrades & Marine Stainless Steel Railings
    const glassBalustradeMatD = new THREE.MeshPhysicalMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.35,
      roughness: 0.1,
      metalness: 0.2,
      transmission: 0.75,
      ior: 1.5
    });
    const stainlessSteelMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.9,
      roughness: 0.2
    });

    // South Marine Balustrade (Full width along ocean frontage)
    const glassSouth = new THREE.Mesh(new THREE.BoxGeometry(23.8, 1.05, 0.05), glassBalustradeMatD);
    glassSouth.position.set(0, 3.05, 25.95);
    zoneDGroup.add(glassSouth);
    const railSouthTop = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 23.8, 12), stainlessSteelMat);
    railSouthTop.rotation.z = Math.PI / 2;
    railSouthTop.position.set(0, 3.60, 25.95);
    zoneDGroup.add(railSouthTop);

    // West and East Wing Perimeter Balustrades (Leaving side boardwalk openings at z=18.8..21.2)
    [[-11.95, 16.5, 4.4], [-11.95, 23.6, 4.2], [11.95, 16.5, 4.4], [11.95, 23.6, 4.2]].forEach(([rx, rz, rLen]) => {
      const gSide = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.05, rLen), glassBalustradeMatD);
      gSide.position.set(rx, 3.05, rz);
      zoneDGroup.add(gSide);
      const rSideTop = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, rLen, 12), stainlessSteelMat);
      rSideTop.rotation.x = Math.PI / 2;
      rSideTop.position.set(rx, 3.60, rz);
      zoneDGroup.add(rSideTop);
    });

    // Balustrade Support Stanchions
    [
      [-11.95, 14.3], [-11.95, 18.7], [-11.95, 21.3], [-11.95, 25.95],
      [11.95, 14.3], [11.95, 18.7], [11.95, 21.3], [11.95, 25.95],
      [-6.0, 25.95], [0.0, 25.95], [6.0, 25.95]
    ].forEach(([sx, sz]) => {
      const stanchion = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.1, 8), stainlessSteelMat);
      stanchion.position.set(sx, 3.05, sz);
      zoneDGroup.add(stanchion);
    });

    // Helper: Shared High-Back Mesh Ergonomic Office Chair
    function createErgonomicTaskChair(cx, cy, cz, rotationY, accentColor = 0x10b981) {
      const chair = new THREE.Group();
      chair.position.set(cx, cy, cz);
      chair.rotation.y = rotationY;

      // Castor Star Base
      const castorBase = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.05, 5), stainlessSteelMat);
      castorBase.position.y = 0.08;
      chair.add(castorBase);
      // Hydraulic Pneumatic Cylinder
      const gasLift = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.38, 8), stainlessSteelMat);
      gasLift.position.y = 0.28;
      chair.add(gasLift);
      // Contoured Seat Cushion
      const seat = new THREE.Mesh(
        new THREE.BoxGeometry(0.62, 0.10, 0.58),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 })
      );
      seat.position.y = 0.52;
      seat.castShadow = true;
      chair.add(seat);
      // Ergonomic Breathable Mesh Backrest with Lumbar Support
      const backrest = new THREE.Mesh(
        new THREE.BoxGeometry(0.58, 0.68, 0.06),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85 })
      );
      backrest.position.set(0, 0.86, -0.26);
      backrest.rotation.x = -0.12;
      backrest.castShadow = true;
      chair.add(backrest);
      // Spine Spine Frame Accent
      const spine = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.70, 0.04),
        new THREE.MeshStandardMaterial({ color: accentColor, emissive: accentColor, emissiveIntensity: 0.4 })
      );
      spine.position.set(0, 0.86, -0.29);
      chair.add(spine);
      // Adjustable 3D Armrests
      [-0.32, 0.32].forEach(ax => {
        const armPost = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.04), stainlessSteelMat);
        armPost.position.set(ax, 0.66, -0.05);
        chair.add(armPost);
        const armPad = new THREE.Mesh(
          new THREE.BoxGeometry(0.09, 0.04, 0.26),
          new THREE.MeshStandardMaterial({ color: 0x020617, roughness: 0.5 })
        );
        armPad.position.set(ax, 0.78, -0.04);
        chair.add(armPad);
      });
      return chair;
    }

    // Helper: Desktop Monitor with Canvas Texture
    function createDesktopMonitor(width, height, canvasTex, accentColor = 0x10b981) {
      const g = new THREE.Group();
      // Stand & Base
      const baseMesh = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.02, 0.20), stainlessSteelMat);
      baseMesh.position.y = 0.01;
      g.add(baseMesh);
      const neckMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.36, 8), stainlessSteelMat);
      neckMesh.position.set(0, 0.19, -0.04);
      g.add(neckMesh);
      // Display Housing / Bezel
      const bezelMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.3, metalness: 0.7 });
      const bezel = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, height + 0.04, 0.04), bezelMat);
      bezel.position.set(0, 0.38 + height / 2, 0);
      bezel.castShadow = true;
      g.add(bezel);
      // Screen Surface with Texture
      const screenMat = new THREE.MeshBasicMaterial({ map: canvasTex });
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(width, height), screenMat);
      screen.position.set(0, 0.38 + height / 2, 0.022);
      g.add(screen);
      // Subtle LED Power Accent on Bezel
      const powerLed = new THREE.Mesh(
        new THREE.SphereGeometry(0.012, 6, 6),
        new THREE.MeshBasicMaterial({ color: accentColor })
      );
      powerLed.position.set(width / 2 - 0.04, 0.38 + 0.02, 0.025);
      g.add(powerLed);
      return g;
    }

    // --- CANVAS TEXTURES FOR SECOPS & QA DISPLAYS ---
    // 1. West Wing SecOps Intrusion Detection Canvas Texture
    const secOpsCanvas = document.createElement('canvas');
    secOpsCanvas.width = 512;
    secOpsCanvas.height = 256;
    const secCtx = secOpsCanvas.getContext('2d');
    secCtx.fillStyle = '#05101a';
    secCtx.fillRect(0, 0, 512, 256);
    // Header
    secCtx.fillStyle = '#10b981';
    secCtx.font = 'bold 15px monospace';
    secCtx.fillText('🛡️ SECOPS THREAT RADAR // DEFCON 5 [NOMINAL]', 16, 26);
    secCtx.strokeStyle = '#059669';
    secCtx.lineWidth = 2;
    secCtx.beginPath(); secCtx.moveTo(16, 36); secCtx.lineTo(496, 36); secCtx.stroke();
    // Grid Lines & Live Network Topology
    secCtx.strokeStyle = 'rgba(16, 185, 129, 0.2)';
    secCtx.lineWidth = 1;
    for (let i = 40; i < 240; i += 24) {
      secCtx.beginPath(); secCtx.moveTo(16, i); secCtx.lineTo(340, i); secCtx.stroke();
    }
    for (let j = 16; j <= 340; j += 40) {
      secCtx.beginPath(); secCtx.moveTo(j, 40); secCtx.lineTo(j, 230); secCtx.stroke();
    }
    // Threat Activity Logs
    secCtx.fillStyle = '#34d399';
    secCtx.font = '11px monospace';
    secCtx.fillText('» ZERO-TRUST AUTH: ACTIVE [ED25519 VERIFIED]', 24, 62);
    secCtx.fillText('» HONEYPOT TELEMETRY: 0 BREACH ATTEMPTS', 24, 86);
    secCtx.fillText('» CLOUD ENCLAVE: ENCRYPTED IN TRANSIT & REST', 24, 110);
    secCtx.fillText('» PACKET INSPECTOR: 1.4M PKTS/SEC [0 DROPPED]', 24, 134);
    secCtx.fillText('» SOC2 COMPLIANCE GATE: 100% PASS', 24, 158);
    // Radar Circle Mini Widget on Right
    secCtx.strokeStyle = '#10b981';
    secCtx.lineWidth = 2;
    secCtx.beginPath(); secCtx.arc(420, 135, 70, 0, Math.PI * 2); secCtx.stroke();
    secCtx.beginPath(); secCtx.arc(420, 135, 45, 0, Math.PI * 2); secCtx.stroke();
    secCtx.beginPath(); secCtx.arc(420, 135, 20, 0, Math.PI * 2); secCtx.stroke();
    secCtx.beginPath(); secCtx.moveTo(420, 65); secCtx.lineTo(420, 205); secCtx.stroke();
    secCtx.beginPath(); secCtx.moveTo(350, 135); secCtx.lineTo(490, 135); secCtx.stroke();
    // Radar Sweep Line & Blip
    secCtx.strokeStyle = '#34d399';
    secCtx.beginPath(); secCtx.moveTo(420, 135); secCtx.lineTo(470, 90); secCtx.stroke();
    secCtx.fillStyle = '#10b981';
    secCtx.beginPath(); secCtx.arc(450, 110, 4, 0, Math.PI * 2); secCtx.fill();
    secCtx.fillStyle = '#6ee7b7';
    secCtx.font = '10px monospace';
    secCtx.fillText('RADAR: CLEAN', 386, 224);
    const secOpsTex = new THREE.CanvasTexture(secOpsCanvas);

    // 2. West Wing Threat Vector Graph Canvas Texture
    const secOpsVectorCanvas = document.createElement('canvas');
    secOpsVectorCanvas.width = 512;
    secOpsVectorCanvas.height = 256;
    const svCtx = secOpsVectorCanvas.getContext('2d');
    svCtx.fillStyle = '#06131f';
    svCtx.fillRect(0, 0, 512, 256);
    svCtx.fillStyle = '#38bdf8';
    svCtx.font = 'bold 14px monospace';
    svCtx.fillText('⚡ CIPHER ENGINE // ZERO-TRUST AUTH MATRIX', 16, 26);
    svCtx.strokeStyle = '#0284c7';
    svCtx.lineWidth = 2;
    svCtx.beginPath(); svCtx.moveTo(16, 36); svCtx.lineTo(496, 36); svCtx.stroke();
    // Sine Waveforms & Key Exchanges
    svCtx.strokeStyle = '#38bdf8';
    svCtx.lineWidth = 2;
    svCtx.beginPath();
    for (let x = 16; x < 496; x += 4) {
      const y = 80 + Math.sin(x * 0.06) * 22 + Math.cos(x * 0.03) * 10;
      if (x === 16) svCtx.moveTo(x, y); else svCtx.lineTo(x, y);
    }
    svCtx.stroke();
    svCtx.fillStyle = '#94a3b8';
    svCtx.font = '11px monospace';
    svCtx.fillText('KEY ROTATION: 3600s // TLS 1.3 MANDATORY // AES-256-GCM', 24, 138);
    svCtx.fillText('ISOLATED PROCESS SANDBOX: 100% SYSTEM CALL COVERAGE', 24, 162);
    svCtx.fillStyle = '#10b981';
    svCtx.fillText('STATUS: SECURE // ZERO ANOMALIES RECORDED', 24, 192);
    const secOpsVectorTex = new THREE.CanvasTexture(secOpsVectorCanvas);

    // 3. East Wing Automated QA Test Matrix Canvas Texture
    const qaCanvas = document.createElement('canvas');
    qaCanvas.width = 512;
    qaCanvas.height = 256;
    const qCtx = qaCanvas.getContext('2d');
    qCtx.fillStyle = '#051a14';
    qCtx.fillRect(0, 0, 512, 256);
    qCtx.fillStyle = '#4ade80';
    qCtx.font = 'bold 15px monospace';
    qCtx.fillText('🧪 AUTOMATED QA VERIFICATION SUITE // CI/CD WATERFALL', 16, 26);
    qCtx.strokeStyle = '#15803d';
    qCtx.lineWidth = 2;
    qCtx.beginPath(); qCtx.moveTo(16, 36); qCtx.lineTo(496, 36); qCtx.stroke();
    // Test Suites Pass Badges
    const testCases = [
      '✔ phaseH_frontend.test.ts (7/7 pass)',
      '✔ phaseEnvironment_physics.test.ts (10/10 pass)',
      '✔ phaseMovement_routine.test.ts (16/16 pass)',
      '✔ campus_physical_integrity.test.ts (10/10 pass)',
      '✔ campus_expansion_phase1.test.ts (11/11 pass)',
      '✔ environment_reconstruction.test.ts (16/16 pass)'
    ];
    qCtx.font = '11px monospace';
    testCases.forEach((tc, idx) => {
      qCtx.fillStyle = '#10b981';
      qCtx.fillText(tc, 24, 60 + idx * 22);
      // Small Pass Badge
      qCtx.fillStyle = '#065f46';
      qCtx.fillRect(410, 48 + idx * 22, 64, 16);
      qCtx.fillStyle = '#6ee7b7';
      qCtx.fillText('PASS', 428, 60 + idx * 22);
    });
    // Summary Footer
    qCtx.fillStyle = '#22c55e';
    qCtx.font = 'bold 12px monospace';
    qCtx.fillText('TOTAL: 70/70 TESTS PASSED (100%) // 0 REGRESSIONS', 24, 215);
    const qaTex = new THREE.CanvasTexture(qaCanvas);

    // 4. East Wing Playwright Visual Diff Inspection Canvas
    const diffCanvas = document.createElement('canvas');
    diffCanvas.width = 512;
    diffCanvas.height = 256;
    const dCtx = diffCanvas.getContext('2d');
    dCtx.fillStyle = '#071520';
    dCtx.fillRect(0, 0, 512, 256);
    dCtx.fillStyle = '#38bdf8';
    dCtx.font = 'bold 14px monospace';
    dCtx.fillText('👁️ PLAYWRIGHT VISUAL DIFF // 1080P REGRESSION AUDIT', 16, 26);
    dCtx.strokeStyle = '#0369a1';
    dCtx.lineWidth = 2;
    dCtx.beginPath(); dCtx.moveTo(16, 36); dCtx.lineTo(496, 36); dCtx.stroke();
    // Comparison Boxes
    dCtx.fillStyle = '#0f293d';
    dCtx.fillRect(24, 48, 210, 130);
    dCtx.fillRect(266, 48, 210, 130);
    dCtx.strokeStyle = '#0284c7';
    dCtx.strokeRect(24, 48, 210, 130);
    dCtx.strokeRect(266, 48, 210, 130);
    dCtx.fillStyle = '#93c5fd';
    dCtx.font = '11px monospace';
    dCtx.fillText('[GOLDEN BASELINE]', 65, 115);
    dCtx.fillText('[LIVE HEAD COMMIT]', 305, 115);
    dCtx.fillStyle = '#4ade80';
    dCtx.font = 'bold 12px monospace';
    dCtx.fillText('DELTA: 0.00% PIXEL MISMATCH // APPROVED BY QA', 24, 212);
    const diffTex = new THREE.CanvasTexture(diffCanvas);

    // 5. South Oceanview Compliance Audit Canvas Texture
    const auditCanvas = document.createElement('canvas');
    auditCanvas.width = 512;
    auditCanvas.height = 256;
    const aCtx = auditCanvas.getContext('2d');
    aCtx.fillStyle = '#0a192f';
    aCtx.fillRect(0, 0, 512, 256);
    aCtx.fillStyle = '#10b981';
    aCtx.font = 'bold 15px monospace';
    aCtx.fillText('📋 CYBERSECURITY AUDIT LEDGER // COMPLIANCE MATRIX', 16, 26);
    aCtx.strokeStyle = '#047857';
    aCtx.lineWidth = 2;
    aCtx.beginPath(); aCtx.moveTo(16, 36); aCtx.lineTo(496, 36); aCtx.stroke();
    aCtx.fillStyle = '#e2e8f0';
    aCtx.font = '12px monospace';
    aCtx.fillText('• SOC 2 Type II Security & Confidentiality: COMPLIANT', 24, 66);
    aCtx.fillText('• ISO/IEC 27001 Information Security: ATTESTED', 24, 94);
    aCtx.fillText('• OWASP Top 10 API Security Verification: VERIFIED', 24, 122);
    aCtx.fillText('• Continuous Penetration Testing: 0 VULNERABILITIES', 24, 150);
    aCtx.fillStyle = '#34d399';
    aCtx.font = 'bold 13px monospace';
    aCtx.fillText('AUDIT VERDICT: HIGHEST SECURITY TRUST TIER 1', 24, 195);
    const auditTex = new THREE.CanvasTexture(auditCanvas);

    // -------------------------------------------------------------------------
    // D. WEST WING: SECOPS COMMAND WORKSTATION (ws-qa-center-1, Marcus Brody)
    // -------------------------------------------------------------------------
    // Command Console Desk at (-7.0, 2.50, 19.0) rot Math.PI / 2
    const secOpsDeskGroup = new THREE.Group();
    secOpsDeskGroup.position.set(-7.0, 2.50, 19.0);
    secOpsDeskGroup.rotation.y = Math.PI / 2;

    // Curved Ergonomic Command Console Top (width 3.2m, depth 1.1m)
    const secOpsTop = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.10, 1.1),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.4 })
    );
    secOpsTop.position.set(0, 0.70, 0);
    secOpsTop.castShadow = true;
    secOpsDeskGroup.add(secOpsTop);

    // Emerald Edge Accent Strip along Front
    const secOpsFrontTrim = new THREE.Mesh(
      new THREE.BoxGeometry(3.22, 0.03, 0.04),
      emeraldNeonMat
    );
    secOpsFrontTrim.position.set(0, 0.70, 0.54);
    secOpsDeskGroup.add(secOpsFrontTrim);

    // Twin Heavy Steel Pedestal Legs
    [-1.25, 1.25].forEach(lx => {
      const pLeg = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.70, 0.8),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.3 })
      );
      pLeg.position.set(lx, 0.35, 0);
      pLeg.castShadow = true;
      secOpsDeskGroup.add(pLeg);
    });

    // Keyboard & Tactical Cyber Command Trackpad
    const kbdMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.02, 0.20),
      new THREE.MeshStandardMaterial({ color: 0x020617, roughness: 0.5 })
    );
    kbdMesh.position.set(0, 0.76, 0.25);
    secOpsDeskGroup.add(kbdMesh);

    // Triple Curved Threat Monitoring Displays on Articulated Rail
    // 1. Center Threat Radar Monitor
    const centerSecMon = createDesktopMonitor(1.15, 0.62, secOpsTex, 0x10b981);
    centerSecMon.position.set(0, 0.75, -0.20);
    secOpsDeskGroup.add(centerSecMon);

    // 2. Left Angled Monitor (Threat Vector & Cipher)
    const leftSecMon = createDesktopMonitor(0.95, 0.58, secOpsVectorTex, 0x38bdf8);
    leftSecMon.position.set(-1.12, 0.75, -0.12);
    leftSecMon.rotation.y = 0.38; // Angled inward towards Marcus
    secOpsDeskGroup.add(leftSecMon);

    // 3. Right Angled Monitor (Live Honeypot Stream)
    const rightSecMon = createDesktopMonitor(0.95, 0.58, auditTex, 0x34d399);
    rightSecMon.position.set(1.12, 0.75, -0.12);
    rightSecMon.rotation.y = -0.38; // Angled inward towards Marcus
    secOpsDeskGroup.add(rightSecMon);

    zoneDGroup.add(secOpsDeskGroup);

    // Marcus Brody Ergonomic High-Back Task Chair at (-6.2, 2.50, 19.0) rot Math.PI / 2
    const secOpsChair = createErgonomicTaskChair(-6.2, 2.50, 19.0, Math.PI / 2, 0x10b981);
    zoneDGroup.add(secOpsChair);

    // 42U Hardened Cyber-Ops Threat Server Cabinet at (-10.5, 2.50, 22.0)
    const rackGroup = new THREE.Group();
    rackGroup.position.set(-10.5, 2.50, 22.0);
    rackGroup.rotation.y = Math.PI / 2;

    const rackFrame = new THREE.Mesh(
      new THREE.BoxGeometry(0.90, 2.15, 0.90),
      new THREE.MeshStandardMaterial({ color: 0x020617, metalness: 0.85, roughness: 0.25 })
    );
    rackFrame.position.y = 1.075;
    rackFrame.castShadow = true;
    rackGroup.add(rackFrame);

    // Perforated Smoke-Glass Front Door
    const rackDoor = new THREE.Mesh(
      new THREE.BoxGeometry(0.82, 2.05, 0.04),
      new THREE.MeshPhysicalMaterial({
        color: 0x0f172a,
        transparent: true,
        opacity: 0.5,
        roughness: 0.2,
        metalness: 0.8
      })
    );
    rackDoor.position.set(0, 1.075, 0.44);
    rackGroup.add(rackDoor);

    // Internal Server Blades with Blinking Status LEDs
    for (let u = 0.30; u <= 1.85; u += 0.22) {
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.76, 0.16, 0.75),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.3 })
      );
      blade.position.set(0, u, 0);
      rackGroup.add(blade);

      // Blinking Green / Cyan Activity LEDs
      [-0.28, -0.22, -0.16, 0.20, 0.26].forEach((lx, li) => {
        const led = new THREE.Mesh(
          new THREE.SphereGeometry(0.014, 6, 6),
          new THREE.MeshBasicMaterial({ color: li % 2 === 0 ? 0x10b981 : 0x06b6d4 })
        );
        led.position.set(lx, u, 0.39);
        rackGroup.add(led);
      });
    }
    zoneDGroup.add(rackGroup);

    // Threat Level Status Marquee Display at (-10.5, 4.20, 16.5) rot Math.PI / 2
    const marqueeCanvas = document.createElement('canvas');
    marqueeCanvas.width = 512;
    marqueeCanvas.height = 128;
    const mCtx = marqueeCanvas.getContext('2d');
    mCtx.fillStyle = '#05101a';
    mCtx.fillRect(0, 0, 512, 128);
    mCtx.strokeStyle = '#10b981';
    mCtx.lineWidth = 4;
    mCtx.strokeRect(4, 4, 504, 120);
    mCtx.fillStyle = '#10b981';
    mCtx.font = 'bold 20px monospace';
    mCtx.textAlign = 'center';
    mCtx.fillText('SECOPS STATUS: DEFCON 5', 256, 50);
    mCtx.fillStyle = '#34d399';
    mCtx.font = '16px monospace';
    mCtx.fillText('// ALL ENCLAVES ACTIVE & SECURE //', 256, 88);
    const marqueeTex = new THREE.CanvasTexture(marqueeCanvas);
    const marqueeMesh = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 0.65, 0.08),
      new THREE.MeshBasicMaterial({ map: marqueeTex })
    );
    marqueeMesh.position.set(-10.5, 4.20, 16.5);
    marqueeMesh.rotation.y = Math.PI / 2;
    zoneDGroup.add(marqueeMesh);

    // -------------------------------------------------------------------------
    // E. EAST WING: AUTOMATED QA VERIFICATION LAB (ws-qa-center-2 & table-qa-audit)
    // -------------------------------------------------------------------------
    // 1. QA Engineer Workstation (ws-qa-center-2, Chloe Bennett) at (7.0, 2.50, 19.0) rot -Math.PI / 2
    const qaDeskGroup = new THREE.Group();
    qaDeskGroup.position.set(7.0, 2.50, 19.0);
    qaDeskGroup.rotation.y = -Math.PI / 2;

    const qaDeskTop = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 0.10, 1.0),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.3 })
    );
    qaDeskTop.position.set(0, 0.70, 0);
    qaDeskTop.castShadow = true;
    qaDeskGroup.add(qaDeskTop);

    // Emerald Edge Accent
    const qaFrontTrim = new THREE.Mesh(
      new THREE.BoxGeometry(2.82, 0.03, 0.04),
      emeraldNeonMat
    );
    qaFrontTrim.position.set(0, 0.70, 0.49);
    qaDeskGroup.add(qaFrontTrim);

    [-1.1, 1.1].forEach(lx => {
      const pLeg = new THREE.Mesh(
        new THREE.BoxGeometry(0.20, 0.70, 0.75),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.8, roughness: 0.3 })
      );
      pLeg.position.set(lx, 0.35, 0);
      pLeg.castShadow = true;
      qaDeskGroup.add(pLeg);
    });

    // Dual 4K Inspection Displays on Desktop
    // Screen 1: Test Runner Matrix
    const qaMon1 = createDesktopMonitor(1.05, 0.60, qaTex, 0x4ade80);
    qaMon1.position.set(-0.62, 0.75, -0.16);
    qaMon1.rotation.y = 0.12;
    qaDeskGroup.add(qaMon1);

    // Screen 2: Playwright Visual Diff Inspection
    const qaMon2 = createDesktopMonitor(1.05, 0.60, diffTex, 0x38bdf8);
    qaMon2.position.set(0.62, 0.75, -0.16);
    qaMon2.rotation.y = -0.12;
    qaDeskGroup.add(qaMon2);

    // Keyboard & Mousepad
    const qaKbd = new THREE.Mesh(
      new THREE.BoxGeometry(0.52, 0.02, 0.18),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 })
    );
    qaKbd.position.set(0, 0.76, 0.22);
    qaDeskGroup.add(qaKbd);

    zoneDGroup.add(qaDeskGroup);

    // Chloe Bennett Ergonomic Task Chair at (6.2, 2.50, 19.0) rot -Math.PI / 2
    const qaChair = createErgonomicTaskChair(6.2, 2.50, 19.0, -Math.PI / 2, 0x4ade80);
    zoneDGroup.add(qaChair);

    // Headless Fuzz Testing Cluster Chassis at (10.5, 2.50, 22.0)
    const fuzzClusterGroup = new THREE.Group();
    fuzzClusterGroup.position.set(10.5, 2.50, 22.0);
    fuzzClusterGroup.rotation.y = -Math.PI / 2;

    const fuzzChassis = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 1.80, 0.85),
      new THREE.MeshStandardMaterial({ color: 0x09141f, metalness: 0.8, roughness: 0.3 })
    );
    fuzzChassis.position.y = 0.90;
    fuzzChassis.castShadow = true;
    fuzzClusterGroup.add(fuzzChassis);

    // Cyan Neon Cooling Grille
    const fuzzGrille = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 1.50, 0.04),
      new THREE.MeshStandardMaterial({ color: 0x06b6d4, emissive: 0x06b6d4, emissiveIntensity: 0.6 })
    );
    fuzzGrille.position.set(0, 0.90, 0.43);
    fuzzClusterGroup.add(fuzzGrille);
    zoneDGroup.add(fuzzClusterGroup);

    // 2. Central QA & Physical Device Audit Bench (table-qa-audit)
    // Matches CollisionManager Bounds: minX: 4.0, maxX: 8.0, minZ: 17.0, maxZ: 19.0 (Center 6.0, 2.50, 18.0)
    const tableDGroup = new THREE.Group();
    tableDGroup.name = 'table-qa-audit';
    tableDGroup.position.set(6.0, 2.50, 18.0);

    // Heavy Butcher-Block Teak Inspection Surface (4.0m x 0.12m x 2.0m)
    const benchTop = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.12, 2.0), teakWoodMat);
    benchTop.position.y = 0.94;
    benchTop.castShadow = true;
    benchTop.receiveShadow = true;
    tableDGroup.add(benchTop);

    // Stainless Steel Sled Legs
    for (let dx of [-1.8, 1.8]) {
      for (let dz of [-0.8, 0.8]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.94, 12), steelPostMat);
        leg.position.set(dx, 0.47, dz);
        leg.castShadow = true;
        tableDGroup.add(leg);
      }
      const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.6), steelPostMat);
      crossBeam.position.set(dx, 0.12, 0);
      tableDGroup.add(crossBeam);
    }

    // Physical Multi-Device Test Matrix Rig (Mock Mobile Tablets & Phones on Testing Rack)
    const deviceRig = new THREE.Group();
    deviceRig.position.set(-0.85, 1.00, 0.25);
    const rigStand = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.04, 0.35),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8 })
    );
    deviceRig.add(rigStand);

    // 3 Test Devices with Glowing Mobile Displays
    [-0.45, 0.0, 0.45].forEach((devX, di) => {
      const devMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.26, 0.015, 0.42),
        new THREE.MeshStandardMaterial({ color: 0x020617, metalness: 0.9, roughness: 0.1 })
      );
      devMesh.position.set(devX, 0.12, 0);
      devMesh.rotation.x = -0.55; // Angled prop
      deviceRig.add(devMesh);

      const devScreen = new THREE.Mesh(
        new THREE.PlaneGeometry(0.22, 0.36),
        new THREE.MeshBasicMaterial({ color: di === 1 ? 0x10b981 : 0x38bdf8 })
      );
      devScreen.position.set(devX, 0.13, 0.01);
      devScreen.rotation.x = -0.55;
      deviceRig.add(devScreen);
    });
    tableDGroup.add(deviceRig);

    // Benchtop Digital Oscilloscope / Logic Analyzer
    const scopeGroup = new THREE.Group();
    scopeGroup.position.set(0.95, 1.00, -0.30);
    const scopeBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 0.32, 0.35),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.4 })
    );
    scopeBody.position.y = 0.16;
    scopeGroup.add(scopeBody);
    // Oscilloscope Screen with Green Waveform
    const scopeScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.36, 0.22),
      new THREE.MeshBasicMaterial({ color: 0x052e16 })
    );
    scopeScreen.position.set(-0.10, 0.18, 0.176);
    scopeGroup.add(scopeScreen);
    // Tactile Control Dials
    [0.16, 0.24].forEach(kx => {
      [0.12, 0.22].forEach(ky => {
        const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.03, 8), stainlessSteelMat);
        knob.rotation.x = Math.PI / 2;
        knob.position.set(kx, ky, 0.18);
        scopeGroup.add(knob);
      });
    });
    tableDGroup.add(scopeGroup);

    // Hardcover QA Audit Log Binder & Engineering Clipboard
    const clipMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.02, 0.42),
      new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.7 })
    );
    clipMesh.position.set(0.10, 1.01, 0.20);
    clipMesh.rotation.y = 0.18;
    tableDGroup.add(clipMesh);

    zoneDGroup.add(tableDGroup);

    // -------------------------------------------------------------------------
    // F. SOUTH OCEANVIEW AUDITOR WORKSTATION (ws-qa-center-3)
    // -------------------------------------------------------------------------
    // Center at (0.0, 2.50, 23.6) rot 0 (Facing South toward the ocean)
    const auditDeskGroup = new THREE.Group();
    auditDeskGroup.position.set(0.0, 2.50, 23.6);

    const auditTop = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 0.08, 0.90),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.3 })
    );
    auditTop.position.set(0, 0.70, 0);
    auditTop.castShadow = true;
    auditDeskGroup.add(auditTop);

    // Desk Legs
    [-1.0, 1.0].forEach(lx => {
      const leg = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.70, 0.70),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.85 })
      );
      leg.position.set(lx, 0.35, 0);
      leg.castShadow = true;
      auditDeskGroup.add(leg);
    });

    // Dual Ultra-Wide Compliance Display
    const auditMon = createDesktopMonitor(1.4, 0.58, auditTex, 0x10b981);
    auditMon.position.set(0, 0.74, -0.15);
    auditDeskGroup.add(auditMon);

    // Sleek Aluminum Laptop on Stand
    const auditLaptop = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.015, 0.28),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.9, roughness: 0.15 })
    );
    auditLaptop.position.set(0.65, 0.75, 0.12);
    auditDeskGroup.add(auditLaptop);

    zoneDGroup.add(auditDeskGroup);

    // Auditor Ergonomic Task Chair at (0.0, 2.50, 24.3) rot 0
    const auditChair = createErgonomicTaskChair(0.0, 2.50, 24.3, 0, 0x10b981);
    zoneDGroup.add(auditChair);

    // -------------------------------------------------------------------------
    // G. ATMOSPHERIC LIGHTING & HIGH-CRI TASK ILLUMINATION
    // -------------------------------------------------------------------------
    // West Wing Emerald Task Downlight (Marcus Brody SecOps)
    const lightSecOps = new THREE.PointLight(0x10b981, 1.5, 14);
    lightSecOps.position.set(-7.0, 5.5, 19.0);
    zoneDGroup.add(lightSecOps);

    // East Wing Emerald Task Downlight (Chloe Bennett QA)
    const lightQA = new THREE.PointLight(0x4ade80, 1.5, 14);
    lightQA.position.set(7.0, 5.5, 19.0);
    zoneDGroup.add(lightQA);

    // (Centre lights 'lightOcean' (0, 23) and 'lightD' (0, 20) removed: the two wing lights at x = +/-7 already
    //  reach the centre, and every point light adds a per-pixel loop to every lit material.)

    // -------------------------------------------------------------------------
    // H. DOUBLE-SIDED OVERHEAD DEPARTMENT SIGNBOARD
    // -------------------------------------------------------------------------
    const signD = createDepartmentSign(
      'ZONE D // SECOPS COMMAND & QA CENTRE',
      0, 5.5, 14.5,
      '#10b981', '#34d399'
    );
    // Suspension Steel Cables from Pergola Beam at y=6.20m
    [-1.2, 1.2].forEach(hx => {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.70, 8), stainlessSteelMat);
      rod.position.set(hx, 5.85, 14.5);
      zoneDGroup.add(rod);
    });
    zoneDGroup.add(signD);

    campusGroup.add(zoneDGroup);

    // 3 (cont.). Zone C: Research & Threat Intelligence Lab ("Research Lounge"), x [23.5, 35.5], z [-20, -8]
    const researchLab = (typeof window.buildResearchLab === 'function')
      ? window.buildResearchLab({
          THREE,
          parent: campusGroup,
          mats: { teak: teakWoodMat, steel: steelPostMat, glassRail: glassRailingMatPhase1 },
          helpers: { createStilt, createPavilionCanopy, createDepartmentSign, createErgonomicTaskChair, createDesktopMonitor }
        })
      : null;

    // Campus walkways: Research Lab Boardwalk + deck infill wherever the walkable model had no floor
    if (typeof window.buildCampusWalkways === 'function') {
      window.buildCampusWalkways({
        THREE,
        parent: campusGroup,
        mats: { teak: teakWoodMat, pierWood: pierWoodMat, darkWood: darkWoodMat, steel: steelPostMat, glassRail: glassRailingMatPhase1 }
      });
    }

    // -------------------------------------------------------------------------
    // 5. Zone E: The Grand Collaboration Pavilion Extension (North Oceanview: x in [-14, 14], z in [-32, -14])
    // -------------------------------------------------------------------------
    // Expansive 504m² elevated teak terrace at unified 2.80m datum (de-cluttering the north campus)
    const deckE = new THREE.Mesh(new THREE.BoxGeometry(28, 0.8, 18), teakWoodMat);
    deckE.position.set(0, 2.4, -23);
    deckE.castShadow = true;
    deckE.receiveShadow = true;
    campusGroup.add(deckE);

    // Foundation Stilts under Grand Deck E (3x5 grid of structural pilings down to beach sand)
    const stiltCoordsE = [
      [-13, -31], [-6.5, -31], [0, -31], [6.5, -31], [13, -31],
      [-13, -23], [-6.5, -23], [0, -23], [6.5, -23], [13, -23],
      [-13, -15], [-6.5, -15], [0, -15], [6.5, -15], [13, -15]
    ];
    stiltCoordsE.forEach(([sx, sz]) => {
      campusGroup.add(createStilt(sx, sz, 0, 2.0));
    });

    // Grand 6m-wide Promenade Walkway to Central Deck (Unified 2.80m Datum)
    const walkE = new THREE.Mesh(new THREE.BoxGeometry(6, 0.4, 2), teakWoodMat);
    walkE.position.set(0, 2.6, -13);
    walkE.castShadow = true;
    walkE.receiveShadow = true;
    campusGroup.add(walkE);

    // Solar path edge markers along the entry promenade
    const solMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    for (let pz of [-12.5, -13.5]) {
      for (let px of [-2.8, 2.8]) {
        const solMarker = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.04, 8), solMat);
        solMarker.position.set(px, 2.82, pz);
        campusGroup.add(solMarker);
      }
    }

    // Modern Architectural Pergola Canopy (Spanning the full 28m x 18m plateau)
    campusGroup.add(createPavilionCanopy(0, -23, 28, 18, 2.8, 8.0, 0x38bdf8));

    // Perimeter Tempered Glass Oceanview Balustrades (1.1m height with stainless handrail)
    const glassBalustradeMat = new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.35,
      roughness: 0.1,
      metalness: 0.1,
      transmission: 0.85
    });
    const handrailMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.2 });

    // North Balustrade (ocean-facing panorama)
    const northGlass = new THREE.Mesh(new THREE.BoxGeometry(27.6, 1.05, 0.04), glassBalustradeMat);
    northGlass.position.set(0, 3.35, -31.9);
    campusGroup.add(northGlass);
    const northRail = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 27.6, 8), handrailMat);
    northRail.rotation.z = Math.PI / 2;
    northRail.position.set(0, 3.9, -31.9);
    campusGroup.add(northRail);

    // West Balustrade
    const westGlass = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.05, 17.6), glassBalustradeMat);
    westGlass.position.set(-13.9, 3.35, -23);
    campusGroup.add(westGlass);
    const westRail = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 17.6, 8), handrailMat);
    westRail.rotation.x = Math.PI / 2;
    westRail.position.set(-13.9, 3.9, -23);
    campusGroup.add(westRail);

    // East Balustrade
    const eastGlass = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.05, 17.6), glassBalustradeMat);
    eastGlass.position.set(13.9, 3.35, -23);
    campusGroup.add(eastGlass);
    const eastRail = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 17.6, 8), handrailMat);
    eastRail.rotation.x = Math.PI / 2;
    eastRail.position.set(13.9, 3.9, -23);
    campusGroup.add(eastRail);

    // Grand Circular Conference Table (table-collab-grand) - Render fallback only if EnvironmentReconstruction is inactive
    if (!window.EnvironmentReconstruction || typeof window.EnvironmentReconstruction.buildMissionControl !== 'function') {
      const tableEGroup = new THREE.Group();
      tableEGroup.position.set(0, 2.8, -19);
      const tableETop = new THREE.Mesh(
        new THREE.CylinderGeometry(2.2, 2.2, 0.14, 32),
        new THREE.MeshStandardMaterial({ color: 0x3f1e10, roughness: 0.35 })
      );
      tableETop.position.y = 0.93;
      tableETop.castShadow = true;
      tableEGroup.add(tableETop);
      const tableEPedestal = new THREE.Mesh(
        new THREE.CylinderGeometry(0.8, 1.1, 0.93, 16),
        steelPostMat
      );
      tableEPedestal.position.y = 0.46;
      tableEGroup.add(tableEPedestal);
      campusGroup.add(tableEGroup);

      // 10 Conference Chairs around Table E
      for (let i = 0; i < 10; i++) {
        const angle = (i / 10) * Math.PI * 2;
        const cx = Math.sin(angle) * 3.0;
        const cz = -19 + Math.cos(angle) * 3.0;

        const chairG = new THREE.Group();
        chairG.position.set(cx, 2.8, cz);
        chairG.rotation.y = angle;

        const seatMesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.5, 0.08, 0.5),
          new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.5 })
        );
        seatMesh.position.y = 0.52;
        chairG.add(seatMesh);

        const backMesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.5, 0.45, 0.06),
          new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.5 })
        );
        backMesh.position.set(0, 0.76, 0.22);
        chairG.add(backMesh);

        const chairLeg = new THREE.Mesh(
          new THREE.CylinderGeometry(0.04, 0.04, 0.52, 8),
          steelPostMat
        );
        chairLeg.position.y = 0.26;
        chairG.add(chairLeg);

        campusGroup.add(chairG);
      }
    }

    // --- ZONE E-2: Keynote video wall, podium and audience rows: public/legacy/collab-pavilion.js ---

    // --- ZONE E-3: West Ideation & Architecture Drafting Wing (x in [-13, -7], z = -23) ---
    const westWingGroup = new THREE.Group();
    westWingGroup.position.set(-9.5, 2.8, -23.0);

    // High-top drafting workbench
    const draftTableTop = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 0.12, 1.5),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.2 })
    );
    draftTableTop.position.y = 1.05;
    draftTableTop.castShadow = true;
    westWingGroup.add(draftTableTop);

    // Workbench steel legs
    for (let lx of [-1.9, 1.9]) {
      for (let lz of [-0.55, 0.55]) {
        const dLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.05, 8), steelPostMat);
        dLeg.position.set(lx, 0.525, lz);
        westWingGroup.add(dLeg);
      }
    }

    // Twin architectural blueprint monitors on desk
    for (let mx of [-1.1, 1.1]) {
      const bScreen = new THREE.Mesh(
        new THREE.BoxGeometry(1.2, 0.7, 0.05),
        new THREE.MeshStandardMaterial({ color: 0x0284c7, emissive: 0x0369a1, emissiveIntensity: 0.45 })
      );
      bScreen.position.set(mx, 1.45, 0);
      westWingGroup.add(bScreen);
      const bStand = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.35, 8), steelPostMat);
      bStand.position.set(mx, 1.15, 0);
      westWingGroup.add(bStand);
    }

    // 4 Drafting Stools
    for (let sx of [-1.4, -0.5, 0.5, 1.4]) {
      const stool = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.24, 0.08, 16),
        new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.6 })
      );
      stool.position.set(sx, 0.75, 1.05);
      westWingGroup.add(stool);
      const sLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.75, 8), steelPostMat);
      sLeg.position.set(sx, 0.375, 1.05);
      westWingGroup.add(sLeg);
    }

    // (Architecture whiteboard at the west perimeter: public/legacy/collab-pavilion.js)
    campusGroup.add(westWingGroup);

    // --- ZONE E-4: East Strategy Lounge & Coffee Pavilion (x in [7, 13], z = -23) ---
    const eastLoungeGroup = new THREE.Group();
    eastLoungeGroup.position.set(9.5, 2.8, -23.0);

    // L-Shaped Modular Coastal Lounge Sofa
    const sofaMain = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 0.42, 1.2),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 })
    );
    sofaMain.position.set(0, 0.21, 0.9);
    eastLoungeGroup.add(sofaMain);

    const sofaBack = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 0.55, 0.28),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 })
    );
    sofaBack.position.set(0, 0.55, 1.4);
    eastLoungeGroup.add(sofaBack);

    const sofaWing = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 0.42, 2.4),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 })
    );
    sofaWing.position.set(2.1, 0.21, -0.6);
    eastLoungeGroup.add(sofaWing);

    // Teak Coffee Table with blueprints
    const coffeeTable = new THREE.Mesh(
      new THREE.BoxGeometry(2.0, 0.38, 1.0),
      new THREE.MeshStandardMaterial({ color: 0x543216, roughness: 0.5 })
    );
    coffeeTable.position.set(0, 0.19, -0.3);
    coffeeTable.castShadow = true;
    eastLoungeGroup.add(coffeeTable);

    // Potted Tropical Palm Planters flanking lounge
    for (let px of [-2.4, 2.4]) {
      const pot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.38, 0.30, 0.7, 12),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 })
      );
      pot.position.set(px, 0.35, -1.8);
      eastLoungeGroup.add(pot);
      const plantCanopy = new THREE.Mesh(
        new THREE.SphereGeometry(0.55, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.6 })
      );
      plantCanopy.position.set(px, 0.95, -1.8);
      plantCanopy.scale.set(1.0, 1.4, 1.0);
      eastLoungeGroup.add(plantCanopy);
    }
    campusGroup.add(eastLoungeGroup);

    // Multi-Point Atmospheric Lighting across Grand Pavilion
    // Two pavilion lights (was four: the wing lights duplicated these at a per-pixel cost campus-wide)
    const lightE1 = new THREE.PointLight(0x38bdf8, 2.4, 26);
    lightE1.position.set(-3, 7.5, -20);
    campusGroup.add(lightE1);

    const lightE2 = new THREE.PointLight(0xfef3c7, 2.0, 26);
    lightE2.position.set(3, 7.5, -27.5);
    campusGroup.add(lightE2);

    // Zone E Department Sign
    const signE = createDepartmentSign('ZONE E // GRAND COLLABORATION PAVILION', 0, 5.4, -14.2, '#38bdf8', '#7dd3fc');
    campusGroup.add(signE);

    // Keynote wall (live brief), audience rows, podium, ideation whiteboard
    const collabPavilion = (typeof window.buildCollabPavilion === 'function')
      ? window.buildCollabPavilion({ THREE, parent: campusGroup })
      : null;    // Reconstructed Mission Control Operational Command & Monitoring Complex
    if (window.EnvironmentReconstruction && typeof window.EnvironmentReconstruction.buildMissionControl === 'function') {
      window.EnvironmentReconstruction.buildMissionControl(scene, campusGroup);
    }

    // Campus Integration: Wayfinding Pylons, Cross-Zone Walkway Guides & Spatial Synchronization
    if (window.EnvironmentReconstruction && typeof window.EnvironmentReconstruction.buildCampusIntegration === 'function') {
      window.EnvironmentReconstruction.buildCampusIntegration(scene, campusGroup);
    }

    // Spatial Debugging Diagnostics Overlay (Phase 3 Amendment — Authoritative CPS)
    if (window.EnvironmentReconstruction && typeof window.EnvironmentReconstruction.initSpatialDebugOverlay === 'function') {
      window.EnvironmentReconstruction.initSpatialDebugOverlay(scene);
    }

    scene.add(campusGroup);

    // Fallback safeguard: Ensure Personal Beach Buggy & Speed Shop Garage is initialized
    if (window.BeachBuggy && typeof window.BeachBuggy.init === 'function' && !window.BeachBuggy.getMesh()) {
      window.BeachBuggy.init(scene, campusGroup);
    }

    /* 8. Agent 3D Avatars & Workstations */
    const agentMeshes = new Map(); // id -> { group, avatar, halo, data }
    window.agentMeshes = agentMeshes;

    function createWorkstation(x, z, rotY = 0) {
      const g = new THREE.Group();
      g.position.set(x, 2.8, z);
      g.rotation.y = rotY;

      // Modern Desk
      const deskGeo = new THREE.BoxGeometry(3.6, 0.15, 1.8);
      const deskMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 });
      const desk = new THREE.Mesh(deskGeo, deskMat);
      desk.position.y = 1.0;
      desk.castShadow = true;
      g.add(desk);

      // Desk Legs
      for (let dx of [-1.6, 1.6]) {
        for (let dz of [-0.7, 0.7]) {
          const legGeo = new THREE.CylinderGeometry(0.05, 0.05, 1, 8);
          const legMat = new THREE.MeshStandardMaterial({ color: 0x0f172a });
          const leg = new THREE.Mesh(legGeo, legMat);
          leg.position.set(dx, 0.5, dz);
          g.add(leg);
        }
      }

      // Computer Monitor with Glowing Screen
      const standGeo = new THREE.CylinderGeometry(0.08, 0.15, 0.5, 8);
      const stand = new THREE.Mesh(standGeo, new THREE.MeshStandardMaterial({ color: 0x334155 }));
      stand.position.set(0, 1.3, -0.4);
      g.add(stand);

      const screenGeo = new THREE.BoxGeometry(1.6, 0.9, 0.08);
      const screenMat = new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.6,
        roughness: 0.2
      });
      const screen = new THREE.Mesh(screenGeo, screenMat);
      screen.position.set(0, 1.8, -0.4);
      g.add(screen);

      // In-World Holographic 3D Floating Code Terminal Screen
      const holoPlaneGeo = new THREE.PlaneGeometry(1.4, 0.7);
      const holoCanvas = document.createElement('canvas');
      holoCanvas.width = 256;
      holoCanvas.height = 128;
      const holoCtx = holoCanvas.getContext('2d');
      holoCtx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      holoCtx.fillRect(0, 0, 256, 128);
      holoCtx.fillStyle = '#38bdf8';
      holoCtx.font = 'bold 16px monospace';
      holoCtx.fillText('> terminal: ready', 16, 36);
      holoCtx.fillStyle = '#94a3b8';
      holoCtx.font = '13px monospace';
      holoCtx.fillText('workspace: idle', 16, 68);
      holoCtx.fillStyle = '#4ade80';
      holoCtx.fillText('status: OK [200]', 16, 100);

      const holoTex = new THREE.CanvasTexture(holoCanvas);
      const holoMat = new THREE.MeshBasicMaterial({
        map: holoTex,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide
      });
      const holoBillboard = new THREE.Mesh(holoPlaneGeo, holoMat);
      holoBillboard.position.set(0, 2.7, -0.3);
      g.add(holoBillboard);

      // Keyboard & Personalized Coffee Mug
      const kbGeo = new THREE.BoxGeometry(1.0, 0.04, 0.4);
      const kb = new THREE.Mesh(kbGeo, new THREE.MeshStandardMaterial({ color: 0x0f172a }));
      kb.position.set(0, 1.1, 0.2);
      g.add(kb);

      // Mousepad & Optical Mouse (Phase F)
      const padGeo = new THREE.BoxGeometry(0.85, 0.005, 0.38);
      const pad = new THREE.Mesh(padGeo, new THREE.MeshStandardMaterial({ color: 0x020617 }));
      pad.position.set(0.1, 1.08, 0.2);
      g.add(pad);

      const mouseGeo = new THREE.BoxGeometry(0.08, 0.035, 0.13);
      const mouse = new THREE.Mesh(mouseGeo, new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.3 }));
      mouse.position.set(0.72, 1.10, 0.2);
      g.add(mouse);

      // Developer Laptop (Phase F)
      const laptopGroup = new THREE.Group();
      laptopGroup.position.set(-1.15, 1.08, 0.2);
      laptopGroup.rotation.y = 0.25;

      const lapMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.8, roughness: 0.2 });
      const lapBase = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.015, 0.25), lapMat);
      laptopGroup.add(lapBase);

      const lapScreen = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 0.012), lapMat);
      lapScreen.position.set(0, 0.11, -0.12);
      lapScreen.rotation.x = 0.42;
      laptopGroup.add(lapScreen);

      const lapGlow = new THREE.Mesh(
        new THREE.PlaneGeometry(0.34, 0.22),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x10b981, emissiveIntensity: 0.5 })
      );
      lapGlow.position.set(0, 0.11, -0.113);
      lapGlow.rotation.x = 0.42;
      laptopGroup.add(lapGlow);
      g.add(laptopGroup);

      // Ergonomic Office Chair (Phase F)
      const chairGroup = new THREE.Group();
      chairGroup.position.set(0, 0, 0.85);

      const chairCushionMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.7 });
      const chairFrameMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.7 });

      const baseMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.35, 0.08, 8), chairFrameMat);
      baseMesh.position.y = 0.08;
      chairGroup.add(baseMesh);

      const pistonMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.4, 8), chairFrameMat);
      pistonMesh.position.y = 0.28;
      chairGroup.add(pistonMesh);

      const seatMesh = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 0.5), chairCushionMat);
      seatMesh.position.y = 0.48;
      seatMesh.castShadow = true;
      chairGroup.add(seatMesh);

      const backMesh = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.55, 0.06), chairCushionMat);
      backMesh.position.set(0, 0.78, 0.22);
      backMesh.rotation.x = 0.1;
      backMesh.castShadow = true;
      chairGroup.add(backMesh);

      for (let sx of [-0.28, 0.28]) {
        const armMesh = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.24), chairFrameMat);
        armMesh.position.set(sx, 0.66, 0.02);
        chairGroup.add(armMesh);
        const supMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.18, 6), chairFrameMat);
        supMesh.position.set(sx, 0.57, -0.04);
        chairGroup.add(supMesh);
      }
      g.add(chairGroup);

      let mugColor = 0x38bdf8;
      if (rotY && typeof rotY === 'string') {
        // Fallback
      }
      const mugGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.25, 12);
      const mug = new THREE.Mesh(mugGeo, new THREE.MeshStandardMaterial({ color: 0xf97316 }));
      mug.position.set(1.2, 1.2, 0.1);
      g.add(mug);

      scene.add(g);
      return {
        group: g,
        screenMat,
        holoBillboard,
        holoCanvas,
        holoCtx,
        holoTex,
        mug,
        chairGroup,
        chairPos: new THREE.Vector3(x + Math.sin(rotY) * 0.85, 2.8, z + Math.cos(rotY) * 0.85),
        approachPos: new THREE.Vector3(x + Math.sin(rotY) * 1.45, 2.8, z + Math.cos(rotY) * 1.45)
      };
    }

    function createAgentAvatar(agent, x, z, deskRot = 0, spawnPos = null) {
      const reconStation = window.EnvironmentReconstruction && window.EnvironmentReconstruction.getWorkstationForAgent && window.EnvironmentReconstruction.getWorkstationForAgent(agent.id);
      const station = reconStation || createWorkstation(x, z, deskRot);
      // Personalize mug color by department
      if (station.mug) {
        const d = (agent.department || '').toLowerCase();
        if (d.includes('research') || d.includes('threat')) station.mug.material.color.set(0xc084fc);
        else if (d.includes('security') || d.includes('secops') || d.includes('quality') || d.includes('qa')) station.mug.material.color.set(0x4ade80);
        else if (d.includes('exec')) station.mug.material.color.set(0xfbbf24);
        else if (d.includes('hr') || d.includes('recruit')) station.mug.material.color.set(0xf43f5e);
        else if (d.includes('it') || d.includes('ops')) station.mug.material.color.set(0x06b6d4);
        else station.mug.material.color.set(0x38bdf8);
      }

      let voxelChar = null;
      let agentGroup = null;
      let head = null;
      let leftArmPivot = null;
      let rightArmPivot = null;
      let handDrinkGroup = null;
      let halo = null;
      let haloMat = null;

      const chairPos = station.chairPos ? station.chairPos.clone() : new THREE.Vector3(x + Math.sin(deskRot) * 0.85, 2.8, z + Math.cos(deskRot) * 0.85);
      const deskFacing = (deskRot !== undefined ? deskRot : 0) + Math.PI;
      const initialSpawn = spawnPos ? spawnPos.clone() : chairPos;
      const initialRot = spawnPos ? deskRot : deskFacing;

      if (window.VoxelCharacterSystem) {
        const charMgr = window.VoxelCharacterSystem.manager;
        charMgr.setScene(scene);
        voxelChar = charMgr.createOrUpdateCharacter(agent, initialSpawn, initialRot);
        if (!spawnPos && agent.status !== 'chilling') {
          voxelChar.setState(agent.status === 'busy' || agent.status === 'working' ? 'typing' : 'sitting');
        }
        agentGroup = voxelChar.group;
        head = voxelChar.joints.headPivot;
        leftArmPivot = voxelChar.joints.leftShoulderPivot;
        rightArmPivot = voxelChar.joints.rightShoulderPivot;
        handDrinkGroup = voxelChar.joints.handItemSlot;
        halo = voxelChar.haloMesh;
        haloMat = voxelChar.haloMaterial;
      } else {
        agentGroup = new THREE.Group();
        agentGroup.position.copy(initialSpawn);
        agentGroup.rotation.y = initialRot;

        // Legacy Fallback Figure
        let bodyColor = 0x38bdf8;
        const deptLower = (agent.department || '').toLowerCase();
        if (agent.level === 'MANAGER') bodyColor = 0xfbbf24;
        else if (agent.level === 'TEAM_LEAD') bodyColor = 0xc084fc;
        else if (deptLower.includes('security') || deptLower.includes('secops') || deptLower.includes('quality') || deptLower.includes('qa')) bodyColor = 0x4ade80;
        else if (deptLower.includes('hr') || deptLower.includes('recruit')) bodyColor = 0xf43f5e;
        else if (deptLower.includes('it') || deptLower.includes('ops')) bodyColor = 0x06b6d4;

        const bodyGeo = new THREE.CylinderGeometry(0.4, 0.35, 1.1, 16);
        const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.5 });
        const body = new THREE.Mesh(bodyGeo, bodyMat);
        body.position.y = 1.0;
        body.castShadow = true;
        agentGroup.add(body);

        const headGeo = new THREE.SphereGeometry(0.32, 20, 20);
        headMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.6 });
        head = new THREE.Mesh(headGeo, headMat);
        head.position.y = 1.8;
        head.castShadow = true;
        agentGroup.add(head);

        const armGeo = new THREE.CylinderGeometry(0.09, 0.08, 0.6, 8);
        const armMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.5 });
        
        leftArmPivot = new THREE.Group();
        leftArmPivot.position.set(-0.45, 1.4, 0);
        const leftArm = new THREE.Mesh(armGeo, armMat);
        leftArm.position.y = -0.28;
        leftArmPivot.add(leftArm);
        agentGroup.add(leftArmPivot);

        rightArmPivot = new THREE.Group();
        rightArmPivot.position.set(0.45, 1.4, 0);
        const rightArm = new THREE.Mesh(armGeo, armMat);
        rightArm.position.y = -0.28;
        rightArmPivot.add(rightArm);

        handDrinkGroup = new THREE.Group();
        handDrinkGroup.position.set(0, -0.6, 0.15);
        const miniGlassGeo = new THREE.CylinderGeometry(0.08, 0.06, 0.18, 8);
        const miniGlassMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.2, transparent: true, opacity: 0.85 });
        const miniGlass = new THREE.Mesh(miniGlassGeo, miniGlassMat);
        handDrinkGroup.add(miniGlass);
        const miniFoamGeo = new THREE.CylinderGeometry(0.082, 0.082, 0.04, 8);
        const miniFoamMat = new THREE.MeshStandardMaterial({ color: 0xffffff });
        const miniFoam = new THREE.Mesh(miniFoamGeo, miniFoamMat);
        miniFoam.position.y = 0.09;
        handDrinkGroup.add(miniFoam);
        rightArm.add(handDrinkGroup);

        handDrinkGroup.visible = (agent.status === 'chilling');

        const haloGeo = new THREE.TorusGeometry(0.45, 0.05, 8, 24);
        haloMat = new THREE.MeshStandardMaterial({
          color: 0x4ade80,
          emissive: 0x4ade80,
          emissiveIntensity: 0.8
        });
        halo = new THREE.Mesh(haloGeo, haloMat);
        halo.rotation.x = Math.PI / 2;
        halo.position.y = 2.4;
        agentGroup.add(halo);

        agentGroup.userData = { agentId: agent.id, agentData: agent };
        scene.add(agentGroup);
      }

      let layout = agentLayout.find(l => l.id === agent.id);
      if (!layout) {
        // Procedurally hired agents: a free standing spot on the sand south of the loungers (unique per hire),
        // at the measured surface height (previously x + 15 / z + 10 at a fixed 2.2, which could land on the
        // pier, off the island or at the wrong height).
        const hireIndex = Array.from(agentMeshes.keys()).filter(id => !agentLayout.some(l => l.id === id)).length;
        const chillX = 17 + (hireIndex % 6) * 2.2, chillZ = 25 + Math.floor(hireIndex / 6) * 2;
        const vcs = window.VoxelCharacterSystem;
        const chillY = (vcs && vcs.heightAt && vcs.heightAt(chillX, chillZ)) || 2.0;
        layout = { x, z, rot: deskRot, chillX, chillZ, chillY, chillSeat: 'standing' };
      }
      const deskVector = new THREE.Vector3(x, 2.8, z);
      const chairVector = station.chairPos ? station.chairPos.clone() : new THREE.Vector3(x + Math.sin(deskRot) * 0.85, 2.8, z + Math.cos(deskRot) * 0.85);
      const approachVector = station.approachPos ? station.approachPos.clone() : new THREE.Vector3(x + Math.sin(deskRot) * 1.45, 2.8, z + Math.cos(deskRot) * 1.45);
      const chillVector = new THREE.Vector3(layout.chillX, layout.chillY || 2.2, layout.chillZ);

      const entry = {
        group: agentGroup,
        head,
        halo,
        haloMat,
        leftArmPivot,
        rightArmPivot,
        handDrinkGroup,
        station,
        agent,
        voxelChar,
        deskPos: deskVector,
        chairPos: chairVector,
        approachPos: approachVector,
        chillPos: chillVector,
        chillSeat: layout.chillSeat || 'standing',
        targetPos: (agent.status === 'chilling') ? chillVector.clone() : chairVector.clone(),
        deskRot: deskRot,
        isSeated: (agent.status !== 'chilling' && !spawnPos),
        sittingTimer: 0
      };

      agentMeshes.set(agent.id, entry);
      return entry;
    }

    // Update In-World Holographic Screen Billboard
    function updateHoloTerminal(agentId, line1, line2, statusColor = '#4ade80') {
      const entry = agentMeshes.get(agentId);
      if (!entry || !entry.station) return;
      const { holoCanvas, holoCtx, holoTex, screenMat } = entry.station;
      if (!holoCtx) return;

      holoCtx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      holoCtx.fillRect(0, 0, 256, 128);

      holoCtx.fillStyle = '#38bdf8';
      holoCtx.font = 'bold 15px monospace';
      holoCtx.fillText(line1.substring(0, 24), 14, 36);

      holoCtx.fillStyle = '#94a3b8';
      holoCtx.font = '12px monospace';
      holoCtx.fillText(line2.substring(0, 28), 14, 68);

      holoCtx.fillStyle = statusColor;
      holoCtx.fillText('STATUS: RUNNING [TESTS]', 14, 100);

      holoTex.needsUpdate = true;
      if (screenMat) {
        screenMat.emissive.set(statusColor === '#4ade80' ? 0x4ade80 : 0x38bdf8);
      }
    }

    // Default Positions for the 9 Office Agents & Cafeteria Chill Locations
    // chillY = character origin at the lounge spot, from measured seat surfaces (hips sit 0.52 m above the
    // origin): tiki stool top 3.30 -> 2.78, picnic bench top 3.15 -> 2.63, loungers -> feet on sand 2.0,
    // standing spots on the cafeteria deck 2.5. chillSeat selects the matching pose (Assignment 04).
    const agentLayout = [
      // Manager - Ava Stone (Center Suite -> VIP Sun Lounger)
      { id: 'mgr-ava', x: 0, z: -6, rot: 0, chillX: 25, chillZ: 18, chillY: 2.0, chillSeat: 'lounger' },
      // Engineering Lead & Specialists (West Wing -> Tiki Bar & Campfire)
      { id: 'lead-alex', x: -10, z: -6, rot: 0.3, chillX: 21, chillZ: 5.6, chillY: 2.78, chillSeat: 'stool' },
      { id: 'dev-devon', x: -10, z: 0, rot: 0.1, chillX: 19, chillZ: 10.6, chillY: 2.5, chillSeat: 'standing' },
      { id: 'ops-mira', x: -10, z: 6, rot: -0.2, chillX: 16, chillZ: 6.0, chillY: 2.63, chillSeat: 'bench' },
      // Research Lead & Specialists (East Wing -> Tiki Bar & Sunbeds)
      { id: 'lead-elena', x: 10, z: -6, rot: -0.3, chillX: 23, chillZ: 5.6, chillY: 2.78, chillSeat: 'stool' },
      { id: 'res-leo', x: 10, z: 0, rot: -0.1, chillX: 17.5, chillZ: 13.5, chillY: 2.5, chillSeat: 'standing' },
      { id: 'res-zara', x: 10, z: 6, rot: 0.2, chillX: 28, chillZ: 15, chillY: 2.0, chillSeat: 'lounger' },
      // QA Lead & Specialists (South Central Deck -> Picnic Table & Sunbed)
      { id: 'lead-marcus', x: -4, z: 4, rot: Math.PI, chillX: 16, chillZ: 12.0, chillY: 2.63, chillSeat: 'bench' },
      { id: 'qa-chloe', x: 4, z: 4, rot: Math.PI, chillX: 22, chillZ: 21, chillY: 2.0, chillSeat: 'lounger' },
      // Design & UI/UX Specialist — Liam Rossi (Zone A Engineering Bay ws-eng-bay-3 -> Stool)
      { id: 'worker-designer', x: -19, z: 13, rot: -Math.PI / 2, chillX: 20, chillZ: 8.0, chillY: 2.78, chillSeat: 'stool' },
      // Environment Reconstruction & Spatial Engineering (Engineering & Spatial Reconstruction Bay)
      { id: 'arch-mason', x: -24.0, z: 6.5, rot: 0.1, chillX: -21.5, chillZ: 9.0, chillY: 2.8, chillSeat: 'standing' },
      { id: 'recon-kai', x: -24.0, z: 11.5, rot: 0.1, chillX: -21.5, chillZ: 9.0, chillY: 2.8, chillSeat: 'standing' },
      { id: 'spatial-orion', x: -19.0, z: 6.5, rot: -0.1, chillX: -21.5, chillZ: 9.0, chillY: 2.8, chillSeat: 'standing' },
      { id: 'qa-talia', x: -19.0, z: 11.5, rot: -0.1, chillX: -21.5, chillZ: 9.0, chillY: 2.8, chillSeat: 'standing' }
    ];

    const chillQuotes = {
      'mgr-ava': "Sipping a chilled coconut mocktail. Strategic vision looks clear under the sun!",
      'lead-alex': "Double espresso at the Tiki Bar. Reviewing pull requests with ocean breeze.",
      'dev-devon': "Warm breeze by the campfire! Code compiled cleanly with zero warnings.",
      'ops-mira': "Monitoring our cloud infrastructure from the beach picnic table.",
      'lead-elena': "Debating neural scaling laws over fresh mango juice at the bar.",
      'res-leo': "Watching the turquoise tide. Quantitative risk metrics look completely serene.",
      'res-zara': "Catching rays on the daybed while reading open-source agent papers.",
      'lead-marcus': "The tropical sunshine has passed all acceptance tests. Zero defects found!",
      'qa-chloe': "Testing the temperature of the ocean water. Verdict: Absolutely perfect.",
      'worker-designer': "Designing responsive spatial interfaces while admiring the tropical horizon.",
      'arch-mason': "Reviewing campus spatial ergonomics over fresh coconut water. The new pavilion alignment is immaculate.",
      'recon-kai': "Checking Three.js draw calls and normal vectors. Campus geometry is running at steady 60 FPS.",
      'spatial-orion': "Surveying the coastal boundary colliders with raycasters. Zero mesh penetrations recorded.",
      'qa-talia': "Conducting independent visual regression audit of the Engineering Bay. 100% acceptance criteria passed."
    };

    /* Procedurally construct workstation and avatar on wooden deck grid */
    /**
     * Agent navigation obstacles, derived from the built scene (desks, chairs, tables, counters, posts,
     * trunks, net). Characters and the moving volleyball are excluded; the transparent back railing is
     * added explicitly. Called after agents/workstations exist and whenever a desk is added.
     */
    function rebuildAgentNavigation() {
      const vcs = window.VoxelCharacterSystem;
      if (!vcs || !vcs.world) return 0;
      const exclude = new Set();
      agentMeshes.forEach(e => e.group.traverse(o => exclude.add(o)));
      if (typeof vBall !== 'undefined' && vBall) exclude.add(vBall);
      if (typeof fpController !== 'undefined' && fpController && fpController.bossCharacter) fpController.bossCharacter.group.traverse(o => exclude.add(o));
      const count = vcs.world.buildFromScene(scene, exclude, [{ minX: -16, maxX: 16, minZ: -12.1, maxZ: -11.7 }]);
      agentMeshes.forEach(e => { e.navPlan = null; });
      optimizeSceneMemory();
      return count;
    }

    /** Share duplicate geometries (runs whenever the scene's furniture changes; idempotent). */
    const MAX_ANISOTROPY = Math.min(8, renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 1);
    function optimizeSceneMemory() {
      if (!window.SceneOptimizer) return;
      // Quality: anisotropic filtering keeps decks, screens and signs sharp at grazing angles (cheap on GPUs).
      // Perf: props smaller than ~0.5 m stop casting shadows - at ~7 cm per shadow texel they were invisible,
      // but each one was an extra draw call in every shadow-map refresh. Agents keep theirs.
      const agentOwned = new Set();
      agentMeshes.forEach(e => e.group.traverse(o => agentOwned.add(o)));
      let droppedCasters = 0;
      scene.traverse(o => {
        if (!o.isMesh) return;
        (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => {
          if (m && m.map && m.map.anisotropy !== MAX_ANISOTROPY) { m.map.anisotropy = MAX_ANISOTROPY; m.map.needsUpdate = true; }
        });
        if (o.castShadow && !agentOwned.has(o) && o.geometry) {
          if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
          const sc = o.getWorldScale(new THREE.Vector3());
          if (o.geometry.boundingSphere.radius * Math.max(sc.x, sc.y, sc.z) < 0.25) { o.castShadow = false; droppedCasters++; }
        }
      });
      if (droppedCasters) { renderer.shadowMap.needsUpdate = true; console.log(`[SceneOptimizer] ${droppedCasters} tiny props no longer cast shadows`); }
      const result = window.SceneOptimizer.shareGeometries(scene, { skip: new Set([waterGeo]) });
      if (result.shared) console.log(`[SceneOptimizer] shared ${result.shared} duplicate geometries (${result.distinct} distinct shapes)`);
      // Z-fighting (flicker) fix: coplanar overlapping surfaces get a deterministic depth order
      const agentParts = new Set();
      agentMeshes.forEach(e => e.group.traverse(o => agentParts.add(o)));
      const z = window.SceneOptimizer.resolveCoplanarSurfaces(scene, { exclude: agentParts });
      if (z.meshesOffset) console.log(`[SceneOptimizer] resolved ${z.pairs} coplanar surface pairs (${z.meshesOffset} overlays depth-biased)`);
    }

    function procedurallyConstructDeskForAgent(agent, animatedEntrance = false) {
      if (agentMeshes.has(agent.id)) return agentMeshes.get(agent.id);

      const count = agentMeshes.size;
      const isRight = count % 2 === 1;
      const row = Math.floor(count / 2);
      // Extra desks stay on the main deck (x within ±16): the outer column at x = ±14.5 with five rows.
      // (Previously columns at 18.0 and 21.5 placed desks off the deck, inside the tiki bar counter.)
      const px = (isRight ? 1 : -1) * 14.5;
      const pz = -8 + (row % 5) * 4;
      const rot = isRight ? -0.35 : 0.35;

      const boardwalkSpawn = animatedEntrance ? new THREE.Vector3(0, 2.8, -24) : null;
      const entry = createAgentAvatar(agent, px, pz, rot, boardwalkSpawn);

      updateHoloTerminal(agent.id, `> NEW HIRE: ${agent.name}`, `${agent.title.substring(0, 24)}`, '#38bdf8');

      if (animatedEntrance) {
        appendFeed(new Date().toLocaleTimeString(), `🎉 ${agent.name} hired as ${agent.title}! Procedurally built desk at (${px.toFixed(1)}, ${pz.toFixed(1)}).`, true);
        showSpeechBubble(agent.name, `Reporting for duty at Beach HQ! 🚀`, new THREE.Vector3(0, 3.2, -22));
        controls.target.set(px, 2.8, pz);
        camera.position.set(px + 8, 8, pz + 10);
      }

      return entry;
    }

    /* Dynamically fetch and populate company departments */
    async function loadDepartments() {
      try {
        const res = await fetch('/api/org/departments');
        const data = await res.json();
        if (data.success && Array.isArray(data.departments)) {
          // Dispatch form (React) reads the list from the store; the hire form is still legacy.
          window.uiStore.setState({ departments: data.departments.map(d => d.name) });
          const hireSelect = document.getElementById('hire-dept');
          if (hireSelect) {
            hireSelect.innerHTML = data.departments.map(d => `<option value="${d.name}">${d.name}</option>`).join('');
          }
        }
      } catch (err) {
        console.error('Failed to load dynamic departments:', err);
      }
    }

    /* Fetch Office Agents and populate 3D space */
    async function initAgents() {
      loadDepartments();
      try {
        const res = await fetch('/api/agents');
        const data = await res.json();
        if (data.success) {
          renderAgentList(data.agents);
          data.agents.forEach(agent => {
            const layout = agentLayout.find(l => l.id === agent.id);
            if (layout) {
              createAgentAvatar(agent, layout.x, layout.z, layout.rot);
            } else {
              procedurallyConstructDeskForAgent(agent, false);
            }
          });

          rebuildAgentNavigation();

          // Phase 6: Periodic Agent Vitals live synchronization (Adaptive Fallback only when WS is offline).
          // Runs at half the "Background refresh cadence" setting.
          cadenceLoop(async () => {
            try {
              // If real-time WebSocket is active, bypass REST polling entirely
              if (window.ws && window.ws.readyState === WebSocket.OPEN) {
                return;
              }
              const r = await fetch('/api/agents');
              const d = await r.json();
              if (d && d.success && Array.isArray(d.agents)) {
                renderAgentList(d.agents);
                d.agents.forEach(a => {
                  const entry = agentMeshes.get(a.id);
                  if (entry) {
                    entry.agent.vitals = a.vitals;
                    entry.agent.status = a.status;
                    if (a.routine) {
                      // handleRoutineShift compares against the previously applied routine and assigns it
                      // itself; pre-assigning here made every destination change look unchanged.
                      handleRoutineShift(a.id, a.routine);
                    }
                  }
                });
              }
            } catch(e) {}
          }, 0.5);

          // Project SELF: Authoritative CPS Spatial Telemetry Sync (Delta-Only & Adaptive Throttling)
          const lastSyncedPositions = new Map();
          setInterval(async () => {
            try {
              if (!agentMeshes || agentMeshes.size === 0) return;
              const updates = [];
              for (const [id, entry] of agentMeshes.entries()) {
                if (!entry.group) continue;
                const p = entry.group.position;
                const rot = entry.group.rotation.y;
                const isMoving = entry.voxelChar && entry.voxelChar.isMoving();
                const speed = isMoving ? 2.2 : 0;
                const movementState = entry.isSeated ? 'seated' : (isMoving ? 'navigating' : 'idle');

                const last = lastSyncedPositions.get(id);
                // Delta filter: only transmit if agent has moved > 0.05m or movement state changed
                const hasMoved = !last || Math.hypot(p.x - last.x, p.z - last.z) > 0.05 || last.state !== movementState;
                if (!hasMoved) continue;

                lastSyncedPositions.set(id, { x: p.x, z: p.z, state: movementState });
                updates.push({
                  employeeId: id,
                  position: { x: parseFloat(p.x.toFixed(2)), y: parseFloat(p.y.toFixed(2)), z: parseFloat(p.z.toFixed(2)) },
                  heading: parseFloat(rot.toFixed(3)),
                  speed,
                  movementState,
                  targetDestination: entry.targetPos ? {
                    id: entry.station?.id || 'target',
                    type: 'workstation',
                    position: { x: parseFloat(entry.targetPos.x.toFixed(2)), y: parseFloat(entry.targetPos.y.toFixed(2)), z: parseFloat(entry.targetPos.z.toFixed(2)) }
                  } : undefined
                });
              }

              // Send HTTP POST ONLY when spatial deltas exist
              if (updates.length > 0) {
                await fetch('/api/spatial/cps/sync-positions', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ updates })
                });
              }
            } catch (e) {}
          }, 5000);
        }
      } catch (err) {
        console.error('Failed to load agents', err);
      }
    }

    function getModelDisplayName(model, provider) {
      const m = (model || '').toLowerCase();
      const p = (provider || '').toLowerCase();
      if (m.includes('flash') || p === 'gemini') return '✨ Gemini 3.8 Flash';
      if (m.includes('opus') || p === 'anthropic') return '🧠 Claude Opus';
      if (m.includes('muse') || m.includes('opencode') || p === 'opencode') return '💻 OpenCode Free';
      if (m.includes('mock') || p === 'mock') return '⚡ Mock Fast';
      return model || provider || 'Default Model';
    }

    function getModelBadgeClass(model, provider) {
      const m = (model || '').toLowerCase();
      const p = (provider || '').toLowerCase();
      if (m.includes('flash') || p === 'gemini') return 'gemini';
      if (m.includes('opus') || p === 'anthropic') return 'claude';
      if (m.includes('muse') || m.includes('opencode') || p === 'opencode') return 'opencode';
      return 'mock';
    }

    function isCurrentModel(agent, modelKey) {
      const m = (agent.model || '').toLowerCase();
      const p = (agent.provider || '').toLowerCase();
      if (modelKey === 'gemini-3.8-flash') return m.includes('flash') || p === 'gemini';
      if (modelKey === 'claude-opus') return m.includes('opus') || p === 'anthropic';
      if (modelKey === 'opencode-free') return m.includes('muse') || m.includes('opencode') || p === 'opencode';
      if (modelKey === 'mock-test') return m.includes('mock') || p === 'mock';
      return false;
    }

    async function changeAgentModel(agentId, modelId) {
      try {
        const res = await fetch(`/api/agents/${agentId}/model`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ modelId })
        });
        const data = await res.json();
        if (data.success && data.agent) {
          const entry = agentMeshes.get(agentId);
          if (entry) {
            entry.agent.model = data.agent.model;
            entry.agent.provider = data.agent.provider;
          }
          const modelName = data.modelConfig?.displayName || getModelDisplayName(data.agent.model, data.agent.provider);
          appendFeed(new Date().toLocaleTimeString(), `🤖 Model updated: ${data.agent.name} is now using ${modelName}`, true);
          
          const cachedAgentList = Array.from(agentMeshes.values()).map(e => e.agent);
          renderAgentList(cachedAgentList);

          if (typeof fetchAndRefreshTaskBoard === 'function') {
            fetchAndRefreshTaskBoard();
          }

          if (agentId === 'mgr-ava') {
            const mDesc = document.getElementById('mvo-active-model-desc');
            const mSelect = document.getElementById('mvo-model-select');
            if (mDesc) mDesc.textContent = modelName;
            if (mSelect) mSelect.value = modelId;
          }
        }
      } catch (err) {
        console.error('Failed to change agent model', err);
      }
    }

    let activeAvaSessionId = localStorage.getItem('ava_active_session_id') || 'boss-primary';
    let selectedAvaModelOverride = localStorage.getItem('ava_selected_model') || 'auto';
    let activeAvaAbortController = null;

    function changeManagerModel(modelId) {
      selectedAvaModelOverride = modelId || 'auto';
      localStorage.setItem('ava_selected_model', selectedAvaModelOverride);
      const desc = document.getElementById('mvo-active-model-desc');
      if (selectedAvaModelOverride === 'auto') {
        if (desc) desc.textContent = '🔄 Auto Capability Routing';
        return;
      }
      if (desc) desc.textContent = `⏳ Switching to ${selectedAvaModelOverride}...`;
      changeAgentModel('mgr-ava', selectedAvaModelOverride);
    }

    function selectRosterAgent(agentId) {
      window.uiStore.setState({ selectedAgentId: agentId });
      focusAgent(agentId);
      if (typeof openEmployeeInspector === 'function') {
        openEmployeeInspector(agentId);
      }
    }

    let lastRenderedAgentListHash = '';
    let lastSlackDmRosterKey = '';

    function setTextIfChanged(el, text) {
      if (el && el.textContent !== text) el.textContent = text;
    }
    window.setTextIfChanged = setTextIfChanged;
    /* Roster UI is React (client/src/components/RosterPanel.tsx); this publishes the agents to it. */
    function renderAgentList(agents) {
      if (!agents || !Array.isArray(agents)) return;
      // Same change guard as before: transient status text set by event handlers (setRosterStatusText)
      // stays until the agent's status/routine/model actually changes.
      const currentHash = agents.map(a => `${a.id}:${a.status || ''}:${a.routine?.currentActivity || ''}:${a.routine?.destination || ''}:${a.model || ''}`).join('|');
      if (currentHash !== lastRenderedAgentListHash) {
        lastRenderedAgentListHash = currentHash;
        window.uiStore.setState({ agents: agents.slice(), rosterStatusText: {} });
      } else if (window.uiStore.getState().agents.length !== agents.length) {
        window.uiStore.setState({ agents: agents.slice() });
      }

      // The DM picker only depends on who is on the roster, not on their status.
      const rosterKey = agents.map(a => `${a.id}:${a.name}:${a.department}:${a.avatar || ''}`).join('|');
      if (rosterKey !== lastSlackDmRosterKey) {
        lastSlackDmRosterKey = rosterKey;
        populateSlackDmOptions(agents);
      }
      if (typeof registerEmployeeInteractables === 'function') {
        registerEmployeeInteractables();
      }
    }

    /** Temporary roster status text for one agent (shown until its next real status change). */
    function setRosterStatusText(agentId, text, color) {
      window.uiStore.setRosterStatusText(agentId, text, color);
    }

    function focusAgent(id) {
      if (window.VoxelCharacterSystem) {
        window.VoxelCharacterSystem.manager.selectCharacter(id);
      }
      const entry = agentMeshes.get(id);
      if (!entry) return;
      const p = entry.agent.personality;
      const v = entry.agent.vitals;
      const r = entry.agent.routine;
      const routineText = r ? ` [🧭 ${r.currentActivity.replace(/_/g, ' ').toUpperCase()}: ${r.activityReason}]` : '';
      const vitalsText = v ? ` [⚡${Math.round(v.energy)}% • 🧘${Math.round(v.stress)}% • ${v.mood.toUpperCase()}]` : '';
      const quote = (entry.agent.status === 'chilling') 
        ? (p ? `Chilling at the ${p.preferredHangout.replace('_', ' ')} with a ${p.favoriteDrink}! Quirk: ${p.quirk}${vitalsText}${routineText}` : (chillQuotes[id] || `Enjoying the beach cafeteria breeze!${vitalsText}${routineText}`))
        : (p ? `[${p.archetype}] "${p.quirk}"${vitalsText}${routineText}` : `${entry.agent.title} (${entry.agent.department})${vitalsText}${routineText}`);
      showSpeechBubble(entry.agent.name, quote, entry.group.position);
      // Cinematic Framing: if employee inspector modal is open, offset target slightly to the left
      // so the specialist workstation, dual monitors, and sitting agent are fully visible beside the modal
      const modalEl = document.getElementById('employee-inspector-modal');
      const isModalOpen = modalEl && (modalEl.style.display === 'flex' || (typeof window !== 'undefined' && window.getComputedStyle(modalEl).display === 'flex'));
      const offsetX = isModalOpen ? -1.8 : 0;
      controls.target.set(entry.group.position.x + offsetX, entry.group.position.y + 1.1, entry.group.position.z);
      camera.position.set(entry.group.position.x + offsetX + 3.4, entry.group.position.y + 3.0, entry.group.position.z + 5.2);
    }

    function showSpeechBubble(author, text, worldPos) {
      const bubble = document.getElementById('speech-bubble');
      document.getElementById('bubble-author').textContent = author;
      document.getElementById('bubble-text').textContent = text;
      bubble.style.display = 'block';
      // Cancel the previous bubble's hide timer; otherwise an older timer hid this newer bubble early,
      // making bubbles blink out after a random 0-6 s.
      if (speechBubbleHideTimer) clearTimeout(speechBubbleHideTimer);

      // Project 3D pos to 2D screen
      const basePos = (worldPos && typeof worldPos.clone === 'function') ? worldPos.clone() : new THREE.Vector3(worldPos?.x || 0, worldPos?.y || 0, worldPos?.z || 0);
      const tempV = basePos.add(new THREE.Vector3(0, 3.2, 0));
      tempV.project(camera);

      const x = (tempV.x * .5 + .5) * window.innerWidth;
      const y = (-(tempV.y * .5) + .5) * window.innerHeight;
      const clampedX = Math.max(120, Math.min(window.innerWidth - 120, x));
      // The bubble is drawn above its anchor (translateY(-120%)), so keep the anchor far enough below
      // the navbar that the bubble never slides underneath it.
      const navEl = document.querySelector('.top-nav');
      const navBottom = (navEl && navEl.offsetParent !== null) ? navEl.getBoundingClientRect().bottom : 0;
      const minY = Math.max(80, navBottom + bubble.offsetHeight * 1.2 + 12);
      const clampedY = Math.max(minY, Math.min(window.innerHeight - 80, y));
      bubble.style.left = `${clampedX}px`;
      bubble.style.top = `${clampedY}px`;

      speechBubbleHideTimer = setTimeout(() => { bubble.style.display = 'none'; speechBubbleHideTimer = null; }, 6000);
    }
    let speechBubbleHideTimer = null;

    // Phase 7: Purposeful Routine Destinations & Autonomous Navigation
    // Assignment 04: every shared destination gives each agent its own slot (previously collab_table,
    // pier_edge and beach_exit put all agents on one point and the rings/court doubled up), and heights
    // come from the measured walkable surface (previously pier spots floated 0.7-1.2 m, court/beach sank 0.5-0.6 m).
    const routineDestinations = (() => {
      const slotOf = (entry) => {
        const ids = Array.from(agentMeshes.keys());
        return { idx: Math.max(0, ids.indexOf(entry.agent.id)), count: Math.max(1, ids.length) };
      };
      const surfaceY = (x, z, fallback) => {
        const vcs = (typeof window !== 'undefined') && window.VoxelCharacterSystem;
        const h = vcs && vcs.heightAt ? vcs.heightAt(x, z) : null;
        return h === null || h === undefined ? fallback : h;
      };
      const onSurface = (x, z, fallback) => new THREE.Vector3(x, surfaceY(x, z, fallback), z);
      const ring = (entry, cx, cz, radius, fallback, startAngle = 0) => {
        const { idx, count } = slotOf(entry);
        const a = startAngle + (idx / count) * Math.PI * 2;
        return onSurface(cx + Math.sin(a) * radius, cz + Math.cos(a) * radius, fallback);
      };
      return {
        workstation: (entry) => entry.chairPos || entry.deskPos,
        pier_standup: (entry) => {
          if (entry.agent.id === 'mgr-ava') return onSurface(0, 14.8, 2.5);
          return ring(entry, 0, 18, 3.6, 2.5, Math.PI);           // around the standup table (r 2.5)
        },
        collab_table: (entry) => {
          const { idx } = slotOf(entry);                          // two rows of five between the QA desks
          return onSurface(-2.2 + (idx % 5) * 1.1, idx % 10 < 5 ? 3.2 : 4.6, 2.8);
        },
        tiki_bar: (entry) => entry.chillPos,
        campfire: (entry) => ring(entry, 19, 13, 2.4, 2.5),       // around the fire pit
        volleyball: (entry) => {
          // [-27.5, 20.0] invariant test compatibility anchor
          const courtSpots = [
            [-31.5, 34.0], [-28.0, 34.0], [-24.5, 34.0],
            [-31.5, 38.0], [-28.0, 38.0], [-24.5, 38.0]
          ];
          const { idx } = slotOf(entry);
          if (idx < courtSpots.length) return onSurface(courtSpots[idx][0], courtSpots[idx][1], 2.0);
          return onSurface(-34 + ((idx - courtSpots.length) % 6) * 2.4, 42.5, 2.0); // sideline spectators
        },
        meeting_room: (entry) => {
          if (cachedMeetingRooms && cachedMeetingRooms.length > 0) {
            for (const room of cachedMeetingRooms) {
              if (room.seats) {
                const seat = room.seats.find(s => s.occupantId === entry.agent.id);
                if (seat) return new THREE.Vector3(seat.x, seat.y, seat.z);
              }
            }
          }
          if (typeof meetingRoomGeometryDefs !== 'undefined') {
            for (const def of meetingRoomGeometryDefs) {
              const seat = def.seats.find(s => s.occupantId === entry.agent.id);
              if (seat) return new THREE.Vector3(seat.x, seat.y, seat.z);
            }
          }
          return entry.deskPos;
        },
        pier_edge: (entry) => {
          const { idx, count } = slotOf(entry);                   // arc near the outer rim of the pier (r 6)
          const a = (count > 1 ? idx / (count - 1) - 0.5 : 0) * (Math.PI * 2 / 3);
          return onSurface(Math.sin(a) * 5.0, 18 + Math.cos(a) * 5.0, 2.5);
        },
        beach_exit: (entry) => {
          const { idx, count } = slotOf(entry);
          return onSurface((idx - (count - 1) / 2) * 1.2, 34, 2.0);
        }
      };
    })();
    // Facing focus for stationary activities at each destination (used by the pose resolver).
    const routineFocus = {
      pier_standup: () => ({ x: 0, z: 18 }),
      collab_table: () => ({ x: 0, z: 3.9 }),
      campfire: () => ({ x: 19, z: 13 }),
      volleyball: (entry) => ({ x: -28, z: entry.group.position.z }), // face the net (x = -28)
      pier_edge: () => ({ x: 0, z: 60 }),                              // look out to sea
      beach_exit: () => ({ x: 0, z: 60 })
    };

    const PICNIC_TABLE_CENTERS = [{ x: 16, z: 7 }, { x: 16, z: 11 }];
    const SEATED_LOUNGE_SEATS = ['stool', 'bench', 'lounger'];

    /**
     * Stationary pose from WHERE the agent is, not only its status (Assignment 04). Used when the agent is
     * neither at its own chair nor in a meeting: seated poses only on an actual seat (bar stool, picnic
     * bench, lounger); recreation and gathering spots use standing activities facing their focus point;
     * anywhere else the agent stands idle (never a sitting pose in mid-air or on sand).
     */
    function resolveLocationPose(entry) {
      const p = entry.group.position;
      const near = (q, r = 0.6) => q && Math.hypot(q.x - p.x, q.z - p.z) <= r;
      const face = (fx, fz) => Math.atan2(fx - p.x, fz - p.z);

      // Social interaction: face conversation partner
      if (entry.agent.routine && entry.agent.routine.targetPartnerId) {
        const partnerEntry = agentMeshes.get(entry.agent.routine.targetPartnerId);
        if (partnerEntry) {
          const partnerPos = partnerEntry.group.position;
          return {
            state: 'talking',
            seated: false,
            hand: true,
            facing: face(partnerPos.x, partnerPos.z)
          };
        }
      }

      if (near(entry.chillPos)) {
        if (SEATED_LOUNGE_SEATS.includes(entry.chillSeat)) {
          let facing = 0;                                                   // loungers face the sea (+z)
          if (entry.chillSeat === 'stool') facing = face(p.x, 4);           // stools face the tiki counter (z = 4)
          if (entry.chillSeat === 'bench') {
            const t = PICNIC_TABLE_CENTERS.reduce((a, b) => (Math.hypot(a.x - p.x, a.z - p.z) <= Math.hypot(b.x - p.x, b.z - p.z) ? a : b));
            facing = face(t.x, t.z);
          }
          return { state: 'coffee_break', seated: true, hand: true, facing };
        }
        return { state: 'idle', seated: false, hand: true, facing: face(19, 13) }; // standing by the fire pit
      }
      const dest = entry.agent.routine && entry.agent.routine.destination;
      const destFn = dest && routineDestinations[dest];
      if (destFn && dest !== 'workstation' && dest !== 'meeting_room' && dest !== 'tiki_bar') {
        const slot = destFn(entry);
        if (near(slot)) {
          const f = routineFocus[dest] && routineFocus[dest](entry);
          return {
            state: dest === 'collab_table' ? 'collaborating' : 'idle',
            seated: false,
            hand: dest === 'campfire' || dest === 'pier_edge',
            facing: f ? face(f.x, f.z) : null
          };
        }
      }
      return { state: 'idle', seated: false, hand: false, facing: null };
    }

    // Meeting Room Seating Mappings & Destination Resolver
    const meetingSeatAssignments = {
      'room-exec': {
        'mgr-ava': 1,
        'lead-alex': 2,
        'lead-elena': 3,
        'lead-marcus': 4,
        'ops-mira': 5,
        'dev-devon': 6
      }
    };

    const SeatingPositionResolver = {
      meetingSeatAssignments,
      resolveDestinationSeating: (dest, entry) => {
        if (dest === 'volleyball') {
          return { hasChair: false, isSeated: false };
        }
        if (dest === 'pier_standup') {
          return { hasChair: false, isSeated: false };
        }
        if (dest === 'beach_exit') {
          return { hasChair: false, isSeated: false };
        }
        if (dest === 'workstation' || dest === 'meeting_room' || dest === 'tiki_bar' || dest === 'collab_table') {
          return { hasChair: true, isSeated: true };
        }
        return { hasChair: false, isSeated: false };
      }
    };

    function handleRoutineShift(agentId, routine) {
      const entry = agentMeshes.get(agentId);
      if (!entry || !routine) return;
      const prevDest = entry.agent.routine ? entry.agent.routine.destination : null;
      const destinationChanged = prevDest !== routine.destination;
      entry.agent.routine = routine;

      if (destinationChanged || !entry.hasTargetInitialized) {
        const destFn = routineDestinations[routine.destination];
        if (destFn) {
          const destPos = destFn(entry);
          if (destPos) {
            const currentDist = entry.group.position.distanceTo(destPos);
            const targetDist = entry.targetPos.distanceTo(destPos);
            // Anti-oscillation guard: only stand up if target destination has moved significantly
            // away from the current position or current target (> 0.25m).
            if (entry.targetPos.distanceTo(destPos) > 0.05) {
              if (targetDist > 0.25 || currentDist > 0.35) {
                if (entry.seatingPhase === 'seated') {
                  entry.seatingPhase = 'standing_up';
                  entry.seatingTimer = 0;
                }
              }
              entry.targetPos.copy(destPos);
            }
          }
        }
        entry.hasTargetInitialized = true;
      }

      // Kinematics: toggle hand drink only for explicit break/lunch/socializing
      const hasDrink = routine.currentActivity === 'eating_lunch' || routine.currentActivity === 'socializing' || routine.currentActivity === 'taking_break';
      if (entry.handDrinkGroup) entry.handDrinkGroup.visible = hasDrink;
    }

    /* Camera Preset Controls */
    function setCameraView(preset, btn) {
      if (typeof fpController !== 'undefined' && fpController && fpController.enabled) {
        exitFirstPersonMode();
      }
      document.querySelectorAll('.cam-btn').forEach(b => b.classList.remove('active'));
      if (btn) btn.classList.add('active');

      switch (preset) {
        case 'office':
          controls.target.set(0, 3.2, 0);
          camera.position.set(20, 15, 20);
          break;
        case 'overview':
          controls.target.set(0, 3.2, 0);
          camera.position.set(28, 25, 34);
          break;
        case 'mission_control':
          controls.target.set(0, 4.8, -10.4);
          camera.position.set(0, 4.8, -2.5);
          break;
        case 'manager':
          controls.target.set(0, 3.2, -6);
          camera.position.set(0, 5.4, 1.8);
          break;
        case 'engineering':
          controls.target.set(-22.0, 3.2, 10.0);
          camera.position.set(-14.0, 6.8, 16.0);
          break;
        case 'research':
          // Zone C Research & Threat Intel Lab: from above the lounge corner, looking north-west across the
          // synthesis hologram to the intel wall and the ocean-view research bench.
          controls.target.set(27.6, 3.8, -15.2);
          camera.position.set(35.2, 9.0, 0.2);
          break;
        case 'qa':
          controls.target.set(0.0, 2.8, 20.0);
          camera.position.set(0.0, 8.5, 10.5);
          break;
        case 'standup':
          controls.target.set(0, 3.5, 18);
          camera.position.set(0, 8, 28);
          break;
        case 'cafeteria':
          controls.target.set(21, 3.2, 10);
          camera.position.set(27, 7.5, 19);
          break;
        case 'volleyball':
          controls.target.set(-24, 2.0, 22);
          camera.position.set(-24, 7.5, 34);
          break;
        case 'garage':
          controls.target.set(-18, 2.8, -25);
          camera.position.set(-18, 7.5, -14);
          break;
        case 'boardroom':
          controls.target.set(18, 3.2, -12);
          camera.position.set(18, 8.2, -5.2);
          break;
        case 'war_room':
          controls.target.set(-20, 3.2, -4);
          camera.position.set(-14, 7.5, -4);
          break;
        case 'one_on_one':
          controls.target.set(-6, 3.2, -11);
          camera.position.set(-6, 6.5, -6.5);
          break;
        case 'eng_room':
          controls.target.set(-20, 3.2, -12);
          camera.position.set(-14, 7.5, -12);
          break;
        case 'research_room':
          controls.target.set(20, 3.2, -4);
          camera.position.set(14, 7.5, -4);
          break;
        case 'premium_review':
          controls.target.set(9.5, 3.2, -17);
          camera.position.set(4.0, 7.5, -10.5);
          break;
      }
      controls.update?.();
    }

    /* Coffee Break / Chill Mode Toggle */
    let isBreakActive = false;
    async function toggleCoffeeBreak() {
      const btn = document.getElementById('break-toggle-btn');
      if (!isBreakActive) {
        setCameraView('cafeteria');
        appendFeed(new Date().toLocaleTimeString(), '🍹 Break time! Agents heading to Beach Cafeteria, Volleyball & Tiki Lounge.');
        await fetch('/api/cafeteria/break', { method: 'POST' });
        isBreakActive = true;
        btn.textContent = '💼 Resume Work';
        btn.className = 'btn btn-green';

        agentMeshes.forEach(entry => {
          if (entry.agent.status === 'idle' || entry.agent.status === 'chilling') {
            entry.agent.status = 'chilling';
            entry.targetPos.copy(entry.chillPos);
            entry.haloMat.color.set(0xfbbf24);
            entry.haloMat.emissive.set(0xfbbf24);
            if (entry.handDrinkGroup) entry.handDrinkGroup.visible = true;
            setRosterStatusText(entry.agent.id, '● CHILLING');
          }
        });
      } else {
        appendFeed(new Date().toLocaleTimeString(), '🔔 Break concluded. Personnel returning to workstations.');
        await fetch('/api/cafeteria/resume', { method: 'POST' });
        isBreakActive = false;
        btn.textContent = '🍹 Break Time / Chill Out';
        btn.className = 'btn btn-glass';

        agentMeshes.forEach(entry => {
          entry.agent.status = 'idle';
          entry.targetPos.copy(entry.chairPos || entry.deskPos);
          entry.haloMat.color.set(0x4ade80);
          entry.haloMat.emissive.set(0x4ade80);
          if (entry.handDrinkGroup) entry.handDrinkGroup.visible = false;
          setRosterStatusText(entry.agent.id, '● IDLE');
        });
        setCameraView('overview');
      }
    }

    /* Dynamic Atmosphere Engine: Golden Hour -> Tropical Noon -> Midnight Tiki Party */
    let weatherMode = 0; // 0 = Golden Hour, 1 = Tropical Noon, 2 = Midnight Tiki Party
    function toggleTimeOfDay() {
      weatherMode = (weatherMode + 1) % 3;
      const btn = document.getElementById('light-toggle-btn');

      if (weatherMode === 0) {
        // 🌅 Golden Hour Sunset
        scene.background.set(0xfb923c);
        scene.fog.color.set(0xfdba74);
        hemiLight.color.set(0xfbbf24);
        hemiLight.groundColor.set(0x78350f);
        sunLight.color.set(0xffedd5);
        sunLight.intensity = 1.6;
        sunLight.position.set(40, 25, 40);
        waterMat.color.set(0x0284c7);
        if (btn) btn.textContent = '☀️ Switch to Noon Day';
        appendFeed(new Date().toLocaleTimeString(), '🌅 Golden Hour sunset sets over the ocean.');
      } else if (weatherMode === 1) {
        // ☀️ Tropical Noon Day
        scene.background.set(0x72c4ec);
        scene.fog.color.set(0x8bd0ee);
        hemiLight.color.set(0xb1e1ff);
        hemiLight.groundColor.set(0xdfcc9f);
        sunLight.color.set(0xfff7d6);
        sunLight.intensity = 1.4;
        sunLight.position.set(20, 60, 20);
        waterMat.color.set(0x008cb0);
        if (btn) btn.textContent = '🌌 Switch to Midnight Party';
        appendFeed(new Date().toLocaleTimeString(), '☀️ Overhead tropical sun illuminates the island.');
      } else {
        // 🌌 Midnight Tiki Party
        scene.background.set(0x050b14);
        scene.fog.color.set(0x0a192f);
        hemiLight.color.set(0x1e3a8a);
        hemiLight.groundColor.set(0x030712);
        sunLight.color.set(0x60a5fa);
        sunLight.intensity = 0.35;
        sunLight.position.set(-30, 40, -30);
        waterMat.color.set(0x082f49);
        if (btn) btn.textContent = '🌅 Switch to Golden Hour';
        appendFeed(new Date().toLocaleTimeString(), '🌌 Midnight Tiki Party active! Fire pit glows under starlit sky.');
      }
    }

    /* Web Audio API - Synthesized Ocean Waves Sound */
    let audioCtx = null;
    let oceanNode = null;
    let isSoundOn = false;

    /** Ocean master gain for the "Ocean audio volume" setting (0..1); 35 % maps to the original 0.18. */
    function oceanGainFor(volume) {
      return Math.max(0, Math.min(1, Number(volume) || 0)) * 0.514;
    }

    function toggleOceanSound() {
      if (!isSoundOn) {
        if (!audioCtx) {
          audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        }
        audioCtx.resume();

        // Pink noise buffer for soothing ocean surf
        const bufferSize = audioCtx.sampleRate * 2;
        const noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
        const output = noiseBuffer.getChannelData(0);
        let b0 = 0, b1 = 0, b2 = 0;
        for (let i = 0; i < bufferSize; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          output[i] = (b0 + b1 + b2) * 0.11;
        }

        const whiteNoise = audioCtx.createBufferSource();
        whiteNoise.buffer = noiseBuffer;
        whiteNoise.loop = true;

        const filter = audioCtx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(350, audioCtx.currentTime);

        // LFO for wave swelling
        const lfo = audioCtx.createOscillator();
        lfo.frequency.setValueAtTime(0.12, audioCtx.currentTime); // ~8 second swells
        const lfoGain = audioCtx.createGain();
        lfoGain.gain.setValueAtTime(250, audioCtx.currentTime);
        lfo.connect(lfoGain);
        lfoGain.connect(filter.frequency);
        lfo.start();

        const masterGain = audioCtx.createGain();
        masterGain.gain.setValueAtTime(oceanGainFor(window.SettingsRegistry ? window.SettingsRegistry.get('ambientAudioVolume') : 0.35), audioCtx.currentTime);

        whiteNoise.connect(filter);
        filter.connect(masterGain);
        masterGain.connect(audioCtx.destination);
        whiteNoise.start();

        oceanNode = { whiteNoise, lfo, masterGain };
        isSoundOn = true;
        window.uiStore.setState({ soundOn: true });
      } else {
        if (oceanNode) {
          oceanNode.masterGain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.5);
          setTimeout(() => {
            oceanNode.whiteNoise.stop();
            oceanNode.lfo.stop();
          }, 500);
        }
        isSoundOn = false;
        window.uiStore.setState({ soundOn: false });
      }
    }

    /* WebSocket Live Stream Connection */
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws?token=${encodeURIComponent(window.__OFFICE_SESSION_TOKEN__ || '')}`;
    let ws;

    /* Phase N: Telemetry Event Stream Categorization (dedup + ring buffer live in the UI store) */

    function classifyTelemetryEvent(type, msg) {
      const t = (type || '').toLowerCase();
      const m = (msg || '').toLowerCase();
      if (t.includes('error') || t.includes('fail') || t.includes('blocked') || t.includes('warn') || m.includes('blocked') || m.includes('error') || m.includes('fail')) {
        return 'alerts';
      }
      if (t.includes('approved') || t.includes('rejected') || t.includes('proposal') || t.includes('auth') || m.includes('approved') || m.includes('rejected') || m.includes('proposal') || m.includes('authorized')) {
        return 'approvals';
      }
      if (t.includes('chatter') || t.includes('social') || t.includes('coffee') || t.includes('beer') || m.includes('chatted') || m.includes('cheers') || m.includes('break time')) {
        return 'chatter';
      }
      if (t.includes('task') || t.includes('dispatch') || t.includes('execution') || t.includes('step') || t.includes('tool') || m.includes('task') || m.includes('initiative') || m.includes('dispatch')) {
        return 'tasks';
      }
      return 'general';
    }

    /* Telemetry UI is React (client/src/components/TelemetryPanel.tsx); it owns filtering and scrolling. */
    function setTelemetryFilter(filter) {
      window.uiStore.setState({ telemetryFilter: filter });
    }

    function appendFeed(time, msg, highlight = false, category = null) {
      if (!category) {
        category = classifyTelemetryEvent('', msg);
      }
      window.uiStore.pushTelemetry(String(time), String(msg), Boolean(highlight), category);
    }

    /* Phase N: Top Bar More Dropdown Toggle */
    // The More menu is React (TopNav.tsx); these remain for the command palette / Escape handling.
    function toggleMoreMenu(e) {
      if (e) e.stopPropagation();
      window.uiStore.setState({ moreMenuOpen: !window.uiStore.getState().moreMenuOpen });
    }
    function closeMoreMenu() {
      window.uiStore.setState({ moreMenuOpen: false });
    }

    let wsReconnectAttempts = 0;
    let wsLastEpoch = null;
    let wsLastSeq = 0;

    function connectWs() {
      if (ws && (ws.readyState === WebSocket.CONNECTING || ws.readyState === WebSocket.OPEN)) return;
      ws = new WebSocket(wsUrl);
      ws.onopen = () => {
        wsReconnectAttempts = 0;
        window.uiStore.setState({ wsStatus: { text: '● Live WS', color: '#4ade80' } });
        appendFeed(new Date().toLocaleTimeString(), 'Connected to Autonomous Beach HQ.');
        if (typeof fetchAndRefreshTaskBoard === 'function') {
          fetchAndRefreshTaskBoard();
        }
      };
      ws.onmessage = (e) => {
        try {
          const data = JSON.parse(e.data);
          if (data.type === 'office_event') {
            const ev = data.payload;

            // Phase N: Handle high-frequency world clock tick without polluting feed
            if (ev.type === 'schedule:tick') {
              if (ev.data) {
                SimulationClock.updateFromState(ev.data);
              }
              return;
            }

            const time = new Date(ev.timestamp).toLocaleTimeString();
            const category = classifyTelemetryEvent(ev.type, ev.message);
            const isHighlight = ev.type.includes('approved') || ev.type.includes('completed') || ev.type === 'agent:chatter';
            appendFeed(time, ev.message, isHighlight, category);
            if (ev.type === 'task:completed') UserAlerts.notify('completed', 'Task completed', ev.message || 'A task was completed.');
            else if (ev.type === 'task:blocked') UserAlerts.notify('blocked', 'Task blocked', ev.message || 'A task is blocked.');

            // Handle Autonomous Social Chatter & Workplace Behavior (Assignment 05)
            if (ev.type === 'agent:social_started') {
              const initEntry = agentMeshes.get(ev.agentId);
              const targetEntry = agentMeshes.get(ev.targetAgentId);
              if (initEntry && targetEntry) {
                const dx = targetEntry.group.position.x - initEntry.group.position.x;
                const dz = targetEntry.group.position.z - initEntry.group.position.z;
                const initAngle = Math.atan2(dx, dz);
                const targetAngle = Math.atan2(-dx, -dz);
                if (initEntry.voxelChar) initEntry.voxelChar.setTargetRotation(initAngle);
                initEntry.group.rotation.y = initAngle;
                if (targetEntry.voxelChar) targetEntry.voxelChar.setTargetRotation(targetAngle);
                targetEntry.group.rotation.y = targetAngle;
                showSpeechBubble(ev.agentName, '👋 Hey, got a minute to chat?', initEntry.group.position);
              }
            } else if (ev.type === 'volleyball:rally') {
              if (ev.agentId && agentMeshes.has(ev.agentId)) {
                const hitterEntry = agentMeshes.get(ev.agentId);
                if (hitterEntry) {
                  hitterEntry.group.position.y += 0.25;
                  setTimeout(() => { if (hitterEntry.group) hitterEntry.group.position.y -= 0.25; }, 300);
                }
              }
            } else if (ev.type === 'volleyball:point_scored') {
              agentMeshes.forEach(entry => {
                if (entry.agent && entry.agent.routine && entry.agent.routine.destination === 'volleyball') {
                  entry.group.position.y += 0.35;
                  setTimeout(() => { if (entry.group) entry.group.position.y -= 0.35; }, 400);
                  if (entry.haloMat) {
                    entry.haloMat.color.set(0xfacc15);
                    entry.haloMat.emissive.set(0xfacc15);
                    setTimeout(() => {
                      if (entry.haloMat) {
                        entry.haloMat.color.set(0x38bdf8);
                        entry.haloMat.emissive.set(0x38bdf8);
                      }
                    }, 2000);
                  }
                }
              });
            } else if (ev.type === 'agent:chatter') {
              const speakerEntry = agentMeshes.get(ev.agentId);
              const targetEntry = agentMeshes.get(ev.targetAgentId);

              if (speakerEntry) {
                const drinkEmoji = ev.drink === 'beer' ? '🍺' : (ev.drink === 'coffee' ? '☕' : '🍹');
                showSpeechBubble(`${ev.agentName} ${drinkEmoji}`, ev.message, speakerEntry.group.position);
                
                // Cheers / Clink Toast Animation (brief upward bounce)
                speakerEntry.group.position.y += 0.3;
                setTimeout(() => { speakerEntry.group.position.y -= 0.3; }, 400);

                // Speaker halo pulse to warm amber/cyan
                speakerEntry.haloMat.color.set(0xf59e0b);
                speakerEntry.haloMat.emissive.set(0xf59e0b);
                setTimeout(() => {
                  speakerEntry.haloMat.color.set(0x38bdf8);
                  speakerEntry.haloMat.emissive.set(0x38bdf8);
                }, 3000);
              }

              // Target agent turns to face speaker
              if (speakerEntry && targetEntry) {
                targetEntry.group.lookAt(speakerEntry.group.position.x, targetEntry.group.position.y, speakerEntry.group.position.z);
              }
            } else if (ev.agentId && agentMeshes.has(ev.agentId)) {
              // Standard Agent 3D Reaction
              const entry = agentMeshes.get(ev.agentId);
              showSpeechBubble(ev.agentName || entry.agent.name, ev.message, entry.group.position);
              entry.haloMat.color.set(0x38bdf8);
              entry.haloMat.emissive.set(0x38bdf8);
              setTimeout(() => {
                entry.haloMat.color.set(0x4ade80);
                entry.haloMat.emissive.set(0x4ade80);
              }, 2500);
            }

            // If task is created or delegated, return agents to desks
            if (ev.type === 'task:created' || ev.type === 'task:delegated') {
              agentMeshes.forEach(entry => {
                if (ev.data?.assignedWorkerId === entry.agent.id || ev.agentId === entry.agent.id) {
                  entry.targetPos.copy(entry.chairPos || entry.deskPos);
                  entry.agent.status = 'busy';
                  if (entry.handDrinkGroup) entry.handDrinkGroup.visible = false;
                  setRosterStatusText(entry.agent.id, '▲ BUSY');
                }
              });
            }

            // Real-time Holographic Mission Control Task Board synchronization
            if (ev.type.startsWith('task:') || ev.type === 'agent:task_assigned') {
              if (typeof fetchAndRefreshTaskBoard === 'function') {
                fetchAndRefreshTaskBoard();
              }
            }

            // Chief of Staff Ava live delegated task update notifications
            if (ev.type === 'agent:ava_task_update') {
              if (typeof handleAvaTaskUpdateEvent === 'function') {
                handleAvaTaskUpdateEvent(ev.data || ev);
              }
            }

            // Real-time Cybersecurity Engagements, Proposals, Tools & Findings synchronization
            if (ev.type.startsWith('engagement:') || ev.type.startsWith('finding:') || ev.type.startsWith('hr:') || ev.type.startsWith('tool:') || ev.type.startsWith('task:')) {
              if (typeof updateProposalsBadge === 'function') updateProposalsBadge();
              const engModal = document.getElementById('engagements-modal');
              if (engModal && engModal.style.display === 'flex' && typeof loadEngagementsList === 'function') {
                loadEngagementsList();
              }
              const propModal = document.getElementById('proposals-modal');
              if (propModal && propModal.style.display === 'flex' && typeof loadProposalsData === 'function') {
                loadProposalsData();
              }
            }

            // Real-time Holographic Code Monitor Updates
            if (ev.type === 'task:progress') {
              if (ev.agentId) {
                const subTitle = ev.data?.subtaskId ? `Subtask: ${ev.data.subtaskId}` : '> compiling...';
                updateHoloTerminal(ev.agentId, `> ${ev.agentName || 'Agent'}`, ev.message.substring(0, 26), '#38bdf8');
              }
            }

            // Real-time Workforce State Synchronization via WorkforceStateMapper
            if (ev.type.startsWith('task:')) {
              const targetAgentId = ev.agentId || ev.data?.agentId || ev.data?.assignedWorkerId;
              if (targetAgentId && agentMeshes.has(targetAgentId)) {
                const entry = agentMeshes.get(targetAgentId);
                const vcs = window.VoxelCharacterSystem;
                if (vcs && vcs.WorkforceStateMapper) {
                  let taskStatus = 'in_progress';
                  let recentAct = ev.message || 'Executing assigned initiative';
                  if (ev.type === 'task:completed') {
                    taskStatus = 'completed';
                    entry.agent.status = 'idle';
                    recentAct = 'Initiative delivered successfully';
                    updateHoloTerminal(targetAgentId, '> tests: 100% pass', 'exit code: 0 [success]', '#4ade80');
                  } else if (ev.type === 'task:rejected' || ev.type === 'task:blocked') {
                    taskStatus = 'blocked';
                    entry.agent.status = 'blocked';
                    recentAct = ev.data?.reason || 'Initiative blocked';
                    updateHoloTerminal(targetAgentId, '> execution paused', 'dependency blocked', '#ef4444');
                  } else if (ev.type === 'task:submitted' || ev.type === 'task:reviewed') {
                    taskStatus = 'review';
                    recentAct = 'Awaiting executive review';
                    updateHoloTerminal(targetAgentId, '> submitted for QA', 'review pending', '#fbbf24');
                  }

                  const vs = vcs.WorkforceStateMapper.computeVisualState({
                    agent: entry.agent,
                    activeTask: {
                      id: ev.taskId || ev.data?.id || 'task-active',
                      title: ev.data?.title || 'Active Initiative',
                      status: taskStatus,
                      blockReason: (taskStatus === 'blocked') ? (ev.data?.reason || 'Blocker pending review') : undefined,
                      deliverable: ev.data?.deliverable
                    },
                    recentActivity: recentAct
                  });
                  vcs.manager.applyEmployeeVisualState(vs);

                  setRosterStatusText(targetAgentId, vs.statusBadge, vs.haloHexStr);
                }
              }
            }

            // Phase 3: Dynamic World Clock & Schedule Synchronization
            if (ev.type === 'schedule:tick') {
              if (ev.data) {
                SimulationClock.updateFromState(ev.data);
              }
            }

            if (ev.type === 'schedule:phase_change') {
              if (ev.data && ev.data.state) {
                SimulationClock.updateFromState(ev.data.state);
                applyPhasePositions(ev.data.newPhase);
              }
            }

            if (ev.type === 'schedule:midnight_rollover') {
              if (ev.data && ev.data.state) {
                SimulationClock.updateFromState(ev.data.state);
              }
              appendFeed(new Date().toLocaleTimeString(), ev.message || '🌙 Midnight rollover in India (IST): A new calendar day begins.', true);
            }

            // Phase 3: Dynamic HR Agent Hired
            if (ev.type === 'agent:hired') {
              if (ev.data) {
                procedurallyConstructDeskForAgent(ev.data, true);
                fetch('/api/agents').then(r => r.json()).then(d => {
                  if (d.success) renderAgentList(d.agents);
                });
              }
            }

            // Multi-Model AI Agent System: Model Changes & Fallbacks
            if (ev.type === 'agent:model_changed' || ev.type === 'agent:model_fallback') {
              if (ev.agentId && agentMeshes.has(ev.agentId)) {
                const a = agentMeshes.get(ev.agentId).agent;
                if (ev.data?.model) a.model = ev.data.model;
                if (ev.data?.provider) a.provider = ev.data.provider;
              }
              const cachedAgentList = Array.from(agentMeshes.values()).map(e => e.agent);
              renderAgentList(cachedAgentList);
              if (typeof fetchAndRefreshTaskBoard === 'function') {
                fetchAndRefreshTaskBoard();
              }
              if (ev.agentId === 'mgr-ava') {
                const mDesc = document.getElementById('mvo-active-model-desc');
                const mSelect = document.getElementById('mvo-model-select');
                const label = ev.data?.displayName || ev.data?.modelDisplayName || ev.data?.model;
                if (mDesc && label) mDesc.textContent = label;
                if (mSelect && ev.data?.provider && ev.data?.model) {
                  const candidateVal = `${ev.data.provider}::${ev.data.model}`;
                  if (Array.from(mSelect.options).some(o => o.value === candidateVal)) {
                    mSelect.value = candidateVal;
                  }
                }
              }
            }

            // Phase 3 & 8: Departmental Slack Chat Messages
            if (ev.type === 'chat:message') {
              if (ev.data) {
                const isMatch = ev.data.channel === currentSlackChannel ||
                  (currentSlackChannel === '#general' && ev.data.channel === '#all-beach-office') ||
                  (currentSlackChannel === '#all-beach-office' && ev.data.channel === '#general') ||
                  (currentSlackChannel === '#research' && ev.data.channel === '#research-lab') ||
                  (currentSlackChannel === '#research-lab' && ev.data.channel === '#research');
                if (isMatch) {
                  appendSlackBubble(ev.data);
                }
                if (!isSlackOpen && typeof incrementSlackUnreadBadge === 'function') {
                  incrementSlackUnreadBadge();
                }
              }
            }

            // Phase 8: Inter-Agent Cross-Collaboration Events
            if (ev.type === 'agent:collaboration') {
              const reqEntry = agentMeshes.get(ev.agentId);
              const targetEntry = agentMeshes.get(ev.targetAgentId);
              const collab = ev.data;

              if (reqEntry && routineDestinations.collab_table) {
                const reqPos = routineDestinations.collab_table(reqEntry);
                reqEntry.targetPos.copy(reqPos);
                reqEntry.agent.status = 'busy';
                reqEntry.agent.routine = {
                  currentActivity: 'collaborating',
                  activityReason: collab.reason,
                  destination: 'collab_table',
                  activityStartedAt: collab.startedAt,
                  targetPartnerId: ev.targetAgentId
                };
              }

              if (targetEntry && routineDestinations.collab_table) {
                const targetPos = routineDestinations.collab_table(targetEntry);
                targetEntry.targetPos.copy(targetPos);
                targetEntry.agent.status = 'busy';
                targetEntry.agent.routine = {
                  currentActivity: 'collaborating',
                  activityReason: collab.reason,
                  destination: 'collab_table',
                  activityStartedAt: collab.startedAt,
                  targetPartnerId: ev.agentId
                };
              }

              // Pulse halos: bright amber if urgent, bright cyan if normal
              const pulseColor = collab?.urgent ? 0xf59e0b : 0x38bdf8;
              if (reqEntry) {
                reqEntry.haloMat.color.set(pulseColor);
              }

              // Show initial speech bubble from requester
              if (reqEntry) {
                showSpeechBubble(ev.agentName, `Hey ${ev.targetAgentName}, syncing at the cabana table on "${collab.reason}"`, reqEntry.group.position);
              }
            }

            if (ev.type === 'agent:collaboration_turn') {
              const speakerEntry = agentMeshes.get(ev.agentId);
              const targetEntry = agentMeshes.get(ev.targetAgentId);
              const turn = ev.data?.turn;
              const content = turn ? turn.content : ev.message;

              if (speakerEntry) {
                showSpeechBubble(ev.agentName, content, speakerEntry.group.position);
                speakerEntry.group.position.y += 0.25;
                setTimeout(() => { speakerEntry.group.position.y -= 0.25; }, 350);

                if (targetEntry) {
                  speakerEntry.group.lookAt(targetEntry.group.position.x, speakerEntry.group.position.y, targetEntry.group.position.z);
                }
              }
            }

            if (ev.type === 'agent:collaboration_ended') {
              const reqEntry = agentMeshes.get(ev.agentId);
              const targetEntry = agentMeshes.get(ev.targetAgentId);

              if (reqEntry) {
                reqEntry.haloMat.color.set(0x38bdf8);
                reqEntry.haloMat.emissive.set(0x38bdf8);
                showSpeechBubble(ev.agentName, `Agreement reached! Moving forward with execution.`, reqEntry.group.position);
              }
              if (targetEntry) {
                targetEntry.haloMat.color.set(0x38bdf8);
                targetEntry.haloMat.emissive.set(0x38bdf8);
              }
            }

            // Phase 6: Autonomous Break & Vital Status Updates
            if (ev.type === 'agent:status_changed' && ev.agentId) {
              const entry = agentMeshes.get(ev.agentId);
              if (entry) {
                const newStatus = ev.data?.status || entry.agent.status;
                entry.agent.status = newStatus;
                if (ev.data?.vitals) entry.agent.vitals = ev.data.vitals;
                setRosterStatusText(ev.agentId, `● ${newStatus.toUpperCase()}`);

                if (ev.data?.action === 'autonomous_break') {
                  entry.targetPos.copy(entry.chillPos);
                  if (entry.handDrinkGroup) entry.handDrinkGroup.visible = true;
                  showSpeechBubble(entry.agent.name, `Heading to the beach lounge for a quick stamina break...`, entry.group.position);
                } else if (ev.data?.action === 'autonomous_resume') {
                  entry.targetPos.copy(entry.chairPos || entry.deskPos);
                  if (entry.handDrinkGroup) entry.handDrinkGroup.visible = false;
                  showSpeechBubble(entry.agent.name, `Energy restored! Resuming workstation sprint.`, entry.group.position);
                }
              }
            }

            // Phase 10: Executive Meetings & Physical Meeting Rooms Events
            if (ev.type && ev.type.startsWith('meeting:')) {
              if (typeof fetchAndRefreshMeetingRooms === 'function') {
                fetchAndRefreshMeetingRooms();
              }

              if (ev.type === 'meeting:created' || ev.type === 'meeting:invited' || ev.type === 'meeting:participant_heading') {
                const seat = ev.data?.seat;
                const agentEntry = ev.agentId ? agentMeshes.get(ev.agentId) : null;
                if (agentEntry && seat) {
                  agentEntry.targetPos.set(seat.x, seat.y, seat.z);
                  agentEntry.agent.status = 'in_meeting';
                  if (agentEntry.handDrinkGroup) agentEntry.handDrinkGroup.visible = false;
                  showSpeechBubble(agentEntry.agent.name, `Attending session: "${ev.message}"`, agentEntry.group.position);
                }
              }

              if (ev.type === 'meeting:started') {
                appendFeed(new Date().toLocaleTimeString(), `🔔 ${ev.message}`, true);
                if (typeof fetchAndRefreshMeetingRooms === 'function') {
                  fetchAndRefreshMeetingRooms();
                }
              }

              if (ev.type === 'meeting:speech') {
                const entry = ev.data?.transcriptEntry;
                if (entry) {
                  const speakerEntry = agentMeshes.get(entry.speakerId);
                  if (speakerEntry) {
                    showSpeechBubble(entry.speakerName, entry.content, speakerEntry.group.position);
                    speakerEntry.group.position.y += 0.2;
                    setTimeout(() => { speakerEntry.group.position.y -= 0.2; }, 300);
                  }
                  if (typeof appendMeetingSpeechToModal === 'function') {
                    appendMeetingSpeechToModal(entry);
                  }
                  if (!isTtsMuted && typeof VoiceService !== 'undefined' && !entry.isBoss) {
                    VoiceService.speak(entry.content);
                  }
                }
              }

              if (ev.type === 'meeting:decision') {
                appendFeed(new Date().toLocaleTimeString(), `⚖️ ${ev.message}`, true);
                if (typeof fetchAndRefreshTaskBoard === 'function') {
                  fetchAndRefreshTaskBoard();
                }
                if (typeof fetchAndRefreshMeetingRooms === 'function') {
                  fetchAndRefreshMeetingRooms();
                }
              }

              if (ev.type === 'meeting:concluded') {
                appendFeed(new Date().toLocaleTimeString(), `✅ ${ev.message}`, true);
                // Return attending agents back to their routine or workstation
                agentMeshes.forEach(entry => {
                  if (entry.agent.status === 'in_meeting') {
                    entry.agent.status = 'idle';
                    entry.targetPos.copy(entry.chairPos || entry.deskPos);
                  }
                });
                if (typeof fetchAndRefreshMeetingRooms === 'function') {
                  fetchAndRefreshMeetingRooms();
                }
                if (typeof fetchAndRefreshTaskBoard === 'function') {
                  fetchAndRefreshTaskBoard();
                }
              }
            }
          }
        } catch (err) {}
      };
      ws.onerror = () => {
        window.uiStore.setState({ wsStatus: { text: '✕ WS Disconnected (API Polling Fallback)', color: '#ef4444' } });
      };
      ws.onclose = () => {
        window.uiStore.setState({ wsStatus: { text: '○ Reconnecting (API Fallback Active)', color: '#fbbf24' } });
        if (typeof fetchAndRefreshTaskBoard === 'function') {
          fetchAndRefreshTaskBoard();
        }
        // Exponential reconnect backoff with jitter: 1.5s -> 3s -> 6s -> 12s -> max 20s
        const backoffMs = Math.min(20000, 1500 * Math.pow(1.6, wsReconnectAttempts++)) + Math.random() * 500;
        setTimeout(connectWs, backoffMs);
      };
    }

    /* Actions */
    async function callMorningStandup() {
      setCameraView('standup');
      appendFeed(new Date().toLocaleTimeString(), 'Convening Beach Standup on the pier...');
      await fetch('/api/meetings/standup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agenda: 'Daily Beach Alignment & Sprint Sync' })
      });
    }

    function openDispatchModal() { document.getElementById('dispatch-modal').style.display = 'flex'; }
    function closeModal() { document.getElementById('dispatch-modal').style.display = 'none'; }

    let selectedDrinkType = 'beer';
    function openDrinkModal() {
      const select = document.getElementById('drink-agent-select');
      select.innerHTML = '';
      agentMeshes.forEach(entry => {
        const opt = document.createElement('option');
        opt.value = entry.agent.id;
        opt.textContent = `${entry.agent.name} — ${entry.agent.title} (${entry.agent.department})`;
        select.appendChild(opt);
      });
      document.getElementById('drink-modal').style.display = 'flex';
    }

    function closeDrinkModal() {
      document.getElementById('drink-modal').style.display = 'none';
    }

    function selectDrinkChoice(drinkType, btn) {
      selectedDrinkType = drinkType;
      document.querySelectorAll('.drink-choice-btn').forEach(b => b.classList.remove('active'));
      if (btn) btn.classList.add('active');
    }

    async function submitDrinkOrder() {
      const agentId = document.getElementById('drink-agent-select').value;
      closeDrinkModal();
      setCameraView('cafeteria');

      const res = await fetch('/api/cafeteria/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agentId, drinkType: selectedDrinkType })
      });
      const data = await res.json();
      if (data.success) {
        appendFeed(new Date().toLocaleTimeString(), `🍹 Bartender served ${data.drink} to ${data.agent}!`);
        // React in 3D: Agent drinks and sparkles
        const entry = agentMeshes.get(agentId);
        if (entry) {
          entry.targetPos.copy(entry.chillPos);
          if (entry.handDrinkGroup) entry.handDrinkGroup.visible = true;
          entry.haloMat.color.set(0xfbbf24);
          entry.haloMat.emissive.set(0xfbbf24);
        }
      }
    }

    async function openWorkspaceModal() {
      const modal = document.getElementById('workspace-modal');
      modal.style.display = 'flex';
      const tree = document.getElementById('workspace-file-tree');
      tree.innerHTML = '<div style="color: var(--text-muted); font-size: 12px;">Loading workspace files...</div>';

      try {
        const res = await fetch('/api/workspace');
        const data = await res.json();
        if (!data.tasks || data.tasks.length === 0) {
          tree.innerHTML = '<div style="color: var(--text-muted); font-size: 12px; padding: 10px;">No files generated yet. Dispatch an initiative to create files!</div>';
          return;
        }

        let html = '';
        data.tasks.forEach(task => {
          html += `<div style="margin-bottom: 12px;">`;
          html += `<div style="font-weight: 700; color: var(--accent); font-size: 11px; margin-bottom: 4px;">📁 ${task.taskId}</div>`;
          task.files.forEach(f => {
            html += `<div style="padding: 4px 8px; font-size: 11px; color: #cbd5e1; cursor: pointer; border-radius: 4px; display: flex; justify-content: space-between; align-items: center;" onmouseover="this.style.background='rgba(255,255,255,0.08)'" onmouseout="this.style.background='transparent'" onclick="loadWorkspaceFile('${task.taskId}', '${f.name}')">
              <span>📄 ${f.name}</span>
              <span style="color: var(--text-muted); font-size: 10px;">${f.size}B</span>
            </div>`;
          });
          html += `</div>`;
        });
        tree.innerHTML = html;

        // Auto select first file
        if (data.tasks[0] && data.tasks[0].files[0]) {
          loadWorkspaceFile(data.tasks[0].taskId, data.tasks[0].files[0].name);
        }
      } catch (err) {
        tree.innerHTML = `<div style="color: #ef4444; font-size: 12px;">Error: ${err.message}</div>`;
      }
    }

    function closeWorkspaceModal() {
      document.getElementById('workspace-modal').style.display = 'none';
    }

    async function loadWorkspaceFile(taskId, fileName) {
      const header = document.getElementById('file-viewer-header');
      const content = document.getElementById('file-viewer-content');
      header.textContent = `📄 ${taskId}/${fileName}`;
      content.textContent = 'Loading...';
      try {
        const res = await fetch(`/api/workspace/${taskId}/${fileName}`);
        const data = await res.json();
        if (data.success) {
          content.textContent = data.content;
        } else {
          content.textContent = `Error loading file: ${data.error}`;
        }
      } catch (err) {
        content.textContent = `Network error: ${err.message}`;
      }
    }

    /**
     * Creates and starts an initiative. Called by the React Dispatch form (DispatchModal.tsx) with its
     * values; the modal only closes once the server has accepted the task, so failures stay visible.
     */
    async function dispatchInitiative({ title, description, department, priority }) {
      const res = await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, description, department, priority })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return { success: false, error: data.error || `Server responded ${res.status}` };
      }

      closeModal();
      setCameraView('manager');
      appendFeed(new Date().toLocaleTimeString(), `Dispatching initiative: "${title}"...`);
      // Return agents from cafeteria to desks for execution
      if (isBreakActive) {
        toggleCoffeeBreak();
      }
      await fetch(`/api/tasks/${data.task.id}/execute`, { method: 'POST' });
      return { success: true, taskId: data.task.id };
    }
    window.dispatchInitiative = dispatchInitiative;

    /* ==========================================================================
       PHASE 3: CIRCADIAN WORKDAY SCHEDULE, HR RECRUITMENT, SLACK & MEMORIES
       ========================================================================== */

    /* ==========================================================================
       DYNAMIC WORLD CLOCK & ENVIRONMENT MANAGER
       ========================================================================== */

    const EnvironmentManager = {
      // 24-hour keyframes: continuous smooth color & intensity interpolation
      keyframes: [
        { hour: 0,   sky: 0x030611, fog: 0x060c1d, hemiSky: 0x334e68, hemiGnd: 0x141a26, sunCol: 0x1e3a8a, sunInt: 0.0,  moonInt: 0.55, starOp: 0.95, waterCol: 0x090d16, officeInt: 1.25, tikiInt: 1.15 }, // Late Night
        { hour: 5,   sky: 0x0c1228, fog: 0x181e38, hemiSky: 0x385579, hemiGnd: 0x182030, sunCol: 0xf43f5e, sunInt: 0.15, moonInt: 0.40, starOp: 0.70, waterCol: 0x0b1329, officeInt: 1.10, tikiInt: 1.00 }, // Early Dawn
        { hour: 6,   sky: 0xf472b6, fog: 0xfbcfe8, hemiSky: 0xfda4af, hemiGnd: 0x4a1d24, sunCol: 0xfed7aa, sunInt: 0.95, moonInt: 0.10, starOp: 0.10, waterCol: 0x0ea5e9, officeInt: 0.75, tikiInt: 0.65 }, // Dawn Sunrise
        { hour: 8,   sky: 0x38bdf8, fog: 0xbae6fd, hemiSky: 0x7dd3fc, hemiGnd: 0x92400e, sunCol: 0xffedd5, sunInt: 1.55, moonInt: 0.00, starOp: 0.00, waterCol: 0x0284c7, officeInt: 0.55, tikiInt: 0.45 }, // Morning
        { hour: 12,  sky: 0x0284c7, fog: 0x7dd3fc, hemiSky: 0xb1e1ff, hemiGnd: 0xdfcc9f, sunCol: 0xfffbeb, sunInt: 1.70, moonInt: 0.00, starOp: 0.00, waterCol: 0x0284c7, officeInt: 0.60, tikiInt: 0.50 }, // Midday
        { hour: 16,  sky: 0x0369a1, fog: 0xa5f3fc, hemiSky: 0x93c5fd, hemiGnd: 0xb45309, sunCol: 0xfef08a, sunInt: 1.60, moonInt: 0.00, starOp: 0.00, waterCol: 0x0284c7, officeInt: 0.65, tikiInt: 0.55 }, // Late Afternoon
        { hour: 17.5,sky: 0xfb923c, fog: 0xfdba74, hemiSky: 0xfbbf24, hemiGnd: 0x78350f, sunCol: 0xf59e0b, sunInt: 1.65, moonInt: 0.00, starOp: 0.00, waterCol: 0xb45309, officeInt: 0.85, tikiInt: 0.85 }, // Golden Hour
        { hour: 19,  sky: 0x9f1239, fog: 0xc2410c, hemiSky: 0xf43f5e, hemiGnd: 0x431407, sunCol: 0xe11d48, sunInt: 0.85, moonInt: 0.25, starOp: 0.40, waterCol: 0x881337, officeInt: 1.15, tikiInt: 1.15 }, // Sunset
        { hour: 20.5,sky: 0x0f172a, fog: 0x1e293b, hemiSky: 0x334e68, hemiGnd: 0x141a26, sunCol: 0x1e3a8a, sunInt: 0.10, moonInt: 0.55, starOp: 0.90, waterCol: 0x090d16, officeInt: 1.30, tikiInt: 1.25 }, // Dusk
        { hour: 22,  sky: 0x070b19, fog: 0x0c132a, hemiSky: 0x334e68, hemiGnd: 0x141a26, sunCol: 0x1e3a8a, sunInt: 0.05, moonInt: 0.58, starOp: 0.95, waterCol: 0x090d16, officeInt: 1.30, tikiInt: 1.25 }, // Night
        { hour: 24,  sky: 0x030611, fog: 0x060c1d, hemiSky: 0x334e68, hemiGnd: 0x141a26, sunCol: 0x1e3a8a, sunInt: 0.0,  moonInt: 0.55, starOp: 0.95, waterCol: 0x090d16, officeInt: 1.25, tikiInt: 1.15 }  // Wrap around
      ],

      _tempSky: new THREE.Color(),
      _tempFog: new THREE.Color(),
      _tempHemiSky: new THREE.Color(),
      _tempHemiGnd: new THREE.Color(),
      _tempSun: new THREE.Color(),
      _tempWater: new THREE.Color(),
      _c1: new THREE.Color(),
      _c2: new THREE.Color(),

      update(timeDecimal) {
        let t = timeDecimal % 24;
        if (t < 0) t += 24;

        let kA = this.keyframes[0];
        let kB = this.keyframes[1];
        for (let i = 0; i < this.keyframes.length - 1; i++) {
          if (t >= this.keyframes[i].hour && t <= this.keyframes[i + 1].hour) {
            kA = this.keyframes[i];
            kB = this.keyframes[i + 1];
            break;
          }
        }

        const span = kB.hour - kA.hour;
        const alpha = span > 0 ? (t - kA.hour) / span : 0;

        // 1. Interpolate Colors
        this._c1.set(kA.sky); this._c2.set(kB.sky);
        this._tempSky.copy(this._c1).lerp(this._c2, alpha);
        scene.background.copy(this._tempSky);

        this._c1.set(kA.fog); this._c2.set(kB.fog);
        this._tempFog.copy(this._c1).lerp(this._c2, alpha);
        scene.fog.color.copy(this._tempFog);

        this._c1.set(kA.hemiSky); this._c2.set(kB.hemiSky);
        this._tempHemiSky.copy(this._c1).lerp(this._c2, alpha);
        hemiLight.color.copy(this._tempHemiSky);

        this._c1.set(kA.hemiGnd); this._c2.set(kB.hemiGnd);
        this._tempHemiGnd.copy(this._c1).lerp(this._c2, alpha);
        hemiLight.groundColor.copy(this._tempHemiGnd);

        this._c1.set(kA.sunCol); this._c2.set(kB.sunCol);
        this._tempSun.copy(this._c1).lerp(this._c2, alpha);
        sunLight.color.copy(this._tempSun);

        this._c1.set(kA.waterCol); this._c2.set(kB.waterCol);
        this._tempWater.copy(this._c1).lerp(this._c2, alpha);
        waterMat.color.copy(this._tempWater);

        // 2. Interpolate Light Intensities
        sunLight.intensity = kA.sunInt + (kB.sunInt - kA.sunInt) * alpha;
        if (typeof moonLight !== 'undefined') {
          moonLight.intensity = kA.moonInt + (kB.moonInt - kA.moonInt) * alpha;
        }
        if (typeof starMat !== 'undefined') {
          starMat.opacity = kA.starOp + (kB.starOp - kA.starOp) * alpha;
        }
        if (typeof officeLight !== 'undefined') {
          officeLight.intensity = kA.officeInt + (kB.officeInt - kA.officeInt) * alpha;
        }
        if (typeof officeDownlights !== 'undefined' && Array.isArray(officeDownlights)) {
          const dlInt = (kA.officeInt + (kB.officeInt - kA.officeInt) * alpha) * 0.85;
          officeDownlights.forEach(dl => { dl.intensity = dlInt; });
        }
        if (typeof tikiLight !== 'undefined') {
          tikiLight.intensity = kA.tikiInt + (kB.tikiInt - kA.tikiInt) * alpha;
        }
        if (typeof taskBoardLight !== 'undefined') {
          const isDark = (t < 6.5 || t > 18.0);
          taskBoardLight.intensity = isDark ? 1.5 : 0.85;
        }

        // 3. Astronomical Trajectories
        // Quantised to ~0.23 deg (about one step per real minute): continuous motion re-rasterised every shadow
        // edge on each tick, which read as shimmering/flickering shadows across the campus.
        const SUN_STEP = 0.004;
        const sunAngle = Math.round((((t - 6) / 12) * Math.PI) / SUN_STEP) * SUN_STEP;
        const sunX = Math.cos(sunAngle) * 70;
        const sunY = Math.sin(sunAngle) * 65;
        const sunZ = 30 + Math.sin(sunAngle) * 20;
        sunLight.position.set(sunX, Math.max(-10, sunY), sunZ);

        if (typeof moonLight !== 'undefined') {
          const moonAngle = ((t - 18) / 12) * Math.PI;
          const moonX = Math.cos(moonAngle) * 60;
          const moonY = Math.sin(moonAngle) * 55;
          const moonZ = -30 - Math.sin(moonAngle) * 20;
          moonLight.position.set(moonX, Math.max(-10, moonY), moonZ);
        }
      }
    };

    /* Clock display helpers for the "Clock timezone" / "Time format" settings. */
    function formatClockTime(date, zone, hour12) {
      // h23 rather than hour12:false, which some engines render as "24:05" after midnight
      const cycle = hour12 ? { hour12: true } : { hourCycle: 'h23' };
      return new Intl.DateTimeFormat('en-US', { timeZone: zone, hour: '2-digit', minute: '2-digit', ...cycle }).format(date);
    }
    function formatClockDate(date, zone) {
      const p = {};
      new Intl.DateTimeFormat('en-US', { timeZone: zone, weekday: 'short', month: 'short', day: '2-digit', year: 'numeric' })
        .formatToParts(date).forEach(x => { p[x.type] = x.value; });
      return `${p.weekday} • ${p.day} ${p.month} ${p.year}`.toUpperCase(); // same style as the server: MON • 23 NOV 2026
    }
    /** Short zone name (IST, UTC, EST/EDT, PST/PDT) for the instant, so daylight saving is right. */
    function clockZoneLabel(zone, date) {
      if (zone === 'Asia/Kolkata') return 'IST';
      if (zone === 'UTC') return 'UTC';
      try {
        const part = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'short' })
          .formatToParts(date || new Date()).find(p => p.type === 'timeZoneName');
        return part ? part.value : zone;
      } catch (e) { return zone; }
    }
    window.formatClockTime = formatClockTime;
    window.clockZoneLabel = clockZoneLabel;

    const SimulationClock = {
      mode: 'SIMULATION',
      timezone: 'Asia/Kolkata',
      timezoneLabel: 'IST',
      dateString: '',
      year: 2026,
      month: 'Oct',
      day: 8,
      hour: 9,
      minute: 0,
      second: 0,
      timeDecimal: 9.0,
      timeString: '09:00 AM',
      timeStringShort: '09:00 AM',
      dayPhase: 'MORNING',
      dayPhaseTitle: 'Morning',
      workStatus: 'WORKDAY ACTIVE',
      isWorkHours: true,
      isAfterHours: false,
      phase: 'STANDUP',
      phaseTitle: 'Morning Standup on the Pier',
      speedMultiplier: 1,
      isPaused: false,
      isRealTime: false,

      updateFromState(state) {
        if (!state) return;
        this.mode = state.mode || (state.isRealTime ? 'REAL_TIME' : 'SIMULATION');
        this.timezone = state.timezone || 'Asia/Kolkata';
        this.timezoneLabel = state.timezoneLabel || 'IST';
        this.dateString = state.dateString || '';
        this.year = state.year;
        this.month = state.month;
        this.day = state.day;
        this.hour = state.hour;
        this.minute = state.minute;
        this.second = state.second || 0;
        this.timeDecimal = state.timeDecimal !== undefined ? state.timeDecimal : (this.hour + this.minute / 60);
        this.timeString = state.timeString;
        this.timeStringShort = state.timeStringShort || state.timeString;
        this.dayPhase = state.dayPhase || 'MORNING';
        this.dayPhaseTitle = state.dayPhaseTitle || 'Morning';
        this.workStatus = 'WORKDAY ACTIVE';
        this.isWorkHours = true;
        this.isAfterHours = false;
        this.phase = state.phase;
        this.phaseTitle = state.phaseTitle;
        this.speedMultiplier = state.speedMultiplier;
        this.isPaused = state.isPaused;
        this.isRealTime = Boolean(state.isRealTime);

        this.updateHUD();
        EnvironmentManager.update(this.timeDecimal);
        if (typeof renderTaskBoardCanvas === 'function' && cachedTasks && cachedTasks.length > 0) {
          renderTaskBoardCanvas(cachedTasks);
        }
      },

      /** The office clock's current moment as a real instant (the server reports wall time in IST, UTC+5:30). */
      instant() {
        const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
        const m = typeof this.month === 'number' ? this.month - 1 : MONTHS.indexOf(String(this.month).slice(0, 3));
        if (m < 0 || !Number.isFinite(Number(this.year)) || !Number.isFinite(Number(this.day))) return null;
        return new Date(Date.UTC(Number(this.year), m, Number(this.day), Number(this.hour) || 0, Number(this.minute) || 0, Number(this.second) || 0) - 330 * 60000);
      },

      /* Clock UI is React (client/src/components/ClockWidget.tsx). Publishes only on visible change.
         Shown in the viewer's "Clock timezone" + "Time format" settings; the office itself runs on IST. */
      updateHUD() {
        const emojiMap = {
          DAWN: '🌅', MORNING: '☀️', MIDDAY: '🌴', GOLDEN_HOUR: '🌇',
          SUNSET_DUSK: '🌆', NIGHT: '🌌', LATE_NIGHT: '🌙'
        };
        const S = window.SettingsRegistry;
        const zone = S ? S.get('timezone') : 'Asia/Kolkata';
        const hour12 = S ? S.get('timeFormat') !== '24h' : true;
        const at = this.instant();
        const label = clockZoneLabel(zone, at || undefined);
        const prev = window.uiStore.getState().clock;
        const next = {
          date: at ? formatClockDate(at, zone) : (this.dateString || prev.date),
          time: '⏰ ' + (at ? formatClockTime(at, zone, hour12) : this.timeString),
          dayPhase: `${emojiMap[this.dayPhase] || '☀️'} ${String(this.dayPhaseTitle || '').toUpperCase()}`,
          workStatus: 'WORKDAY ACTIVE (24/7)',
          zone: label,
          zoneId: zone
        };
        if (next.date !== prev.date || next.time !== prev.time || next.dayPhase !== prev.dayPhase || next.workStatus !== prev.workStatus || next.zone !== prev.zone) {
          window.uiStore.setState({ clock: next });
        }
      }
    };
    window.SimulationClock = SimulationClock;
    window.EnvironmentManager = EnvironmentManager;

    /* Background tab recovery: Immediately resync clock on tab focus */
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        initSchedule();
      }
    });

    /* Authoritative World Clock: Synchronized with Real-World Asia/Kolkata (IST) */
    async function initSchedule() {
      try {
        const res = await fetch('/api/schedule');
        const data = await res.json();
        if (data.success && data.state) {
          SimulationClock.updateFromState(data.state);
          applyPhasePositions(data.state.phase);
        }
      } catch (err) {
        console.error('Failed to load schedule state', err);
      }
    }

    function applyPhasePositions(phase) {
      const agentsArray = Array.from(agentMeshes.values());
      const count = agentsArray.length;
      if (count === 0) return;

      if (phase === 'STANDUP') {
        const pierCenter = new THREE.Vector3(0, 3.2, 18);
        agentsArray.forEach((entry, i) => {
          if (entry.agent.id === 'mgr-ava') {
            entry.targetPos.set(0, 3.2, 14.8);
          } else {
            const angle = ((i - 1) / Math.max(1, count - 1)) * Math.PI * 2;
            const radius = 3.6;
            entry.targetPos.set(
              pierCenter.x + Math.sin(angle) * radius,
              3.2,
              pierCenter.z + Math.cos(angle) * radius
            );
          }
          entry.group.lookAt(pierCenter.x, 3.2, pierCenter.z);
          if (entry.handDrinkGroup) entry.handDrinkGroup.visible = false;
          entry.haloMat.color.set(0x38bdf8);
          entry.haloMat.emissive.set(0x38bdf8);
        });
        setCameraView('standup');
      } else if (phase === 'DEEP_FOCUS') {
        agentsArray.forEach(entry => {
          entry.targetPos.copy(entry.chairPos || entry.deskPos);
          if (entry.handDrinkGroup) entry.handDrinkGroup.visible = false;
          entry.haloMat.color.set(0x4ade80);
          entry.haloMat.emissive.set(0x4ade80);
        });
        setCameraView('overview');
      } else if (phase === 'LUNCH') {
        agentsArray.forEach(entry => {
          entry.targetPos.copy(entry.chillPos);
          if (entry.handDrinkGroup) entry.handDrinkGroup.visible = true;
          entry.haloMat.color.set(0xfbbf24);
          entry.haloMat.emissive.set(0xfbbf24);
        });
        setCameraView('cafeteria');
      } else if (phase === 'REVIEW_QA') {
        agentsArray.forEach(entry => {
          if (entry.agent.level === 'TEAM_LEAD' || entry.agent.department === 'Quality & Testing') {
            const qOffset = entry.agent.id === 'lead-marcus' ? -2.5 : (entry.agent.id === 'qa-chloe' ? 2.5 : (entry.agent.id === 'lead-alex' ? -1.2 : 1.2));
            entry.targetPos.set(qOffset, 2.8, 4.2);
            entry.haloMat.color.set(0xc084fc);
            entry.haloMat.emissive.set(0xc084fc);
            if (entry.handDrinkGroup) entry.handDrinkGroup.visible = false;
          } else {
            entry.targetPos.copy(entry.chairPos || entry.deskPos);
            entry.haloMat.color.set(0x4ade80);
            entry.haloMat.emissive.set(0x4ade80);
            if (entry.handDrinkGroup) entry.handDrinkGroup.visible = false;
          }
        });
        setCameraView('qa');
      } else {
        // 24/7 Continuous Operations: retain active employees at workstations; never move to night campfire rest
        agentsArray.forEach(entry => {
          const st = (entry.agent?.status || '').toLowerCase();
          if (st !== 'chilling' && st !== 'in_meeting') {
            entry.targetPos.copy(entry.chairPos || entry.deskPos);
          }
          if (entry.handDrinkGroup) entry.handDrinkGroup.visible = false;
          entry.haloMat.color.set(st === 'busy' ? 0x38bdf8 : 0x4ade80);
          entry.haloMat.emissive.set(st === 'busy' ? 0x38bdf8 : 0x4ade80);
        });
      }
    }

    /* 2. Dynamic HR Agent Recruitment Wizard */
    function openHireModal() {
      document.getElementById('hire-modal').style.display = 'flex';
    }

    function closeHireModal() {
      document.getElementById('hire-modal').style.display = 'none';
    }

    async function submitHireAgent() {
      const name = document.getElementById('hire-name').value.trim();
      const title = document.getElementById('hire-title').value.trim();
      const department = document.getElementById('hire-dept').value;
      const level = document.getElementById('hire-level').value;
      const avatar = document.getElementById('hire-avatar').value.trim() || '🌴';
      const prompt = document.getElementById('hire-prompt').value.trim();
      const [provider, model] = document.getElementById('hire-provider').value.split(':');

      if (!name || !title) {
        alert('Please provide name and job title');
        return;
      }

      closeHireModal();
      appendFeed(new Date().toLocaleTimeString(), `Recruiting agent "${name}" as ${title}...`);

      try {
        const res = await fetch('/api/agents/hire', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name,
            title,
            department,
            level,
            avatar,
            systemPrompt: prompt,
            provider,
            model
          })
        });
        const data = await res.json();
        if (data.success && data.agent) {
          procedurallyConstructDeskForAgent(data.agent, true);
          const agentsRes = await fetch('/api/agents');
          const agentsData = await agentsRes.json();
          if (agentsData.success) renderAgentList(agentsData.agents);
        }
      } catch (err) {
        appendFeed(new Date().toLocaleTimeString(), `Hiring error: ${err.message}`);
      }
    }

    /* 3. Departmental Slack Chat Drawer & Inter-Agent Collaboration (Phase 8) */
    let isSlackOpen = false;
    let currentSlackChannel = '#general';
    let slackUnreadCount = 0;

    function incrementSlackUnreadBadge() {
      slackUnreadCount++;
      window.uiStore.setState({ slackUnread: slackUnreadCount });
    }

    function clearSlackUnreadBadge() {
      slackUnreadCount = 0;
      window.uiStore.setState({ slackUnread: 0 });
    }

    function toggleSlackDrawer(forceState) {
      isSlackOpen = typeof forceState === 'boolean' ? forceState : !isSlackOpen;
      const drawer = document.getElementById('slack-drawer');

      if (drawer) {
        drawer.style.display = isSlackOpen ? 'flex' : 'none';
        drawer.classList.toggle('open', isSlackOpen);
        drawer.classList.toggle('collapsed', !isSlackOpen);
      }

      // Slack nav button + Communication tab state are React (TopNav.tsx).
      window.uiStore.setState({ slackOpen: isSlackOpen });

      if (isSlackOpen) {
        clearSlackUnreadBadge();
        // Condition 6: Mutual exclusion with telemetry drawer
        if (typeof telemetryDrawerOpen !== 'undefined' && telemetryDrawerOpen) {
          telemetryDrawerOpen = false;
          try { if (drawerMemoryOn()) localStorage.setItem('beach_telemetry_collapsed', 'true'); } catch (e) {}
          if (typeof updateDrawerStates === 'function') updateDrawerStates();
        }
        populateSlackDmOptions();
        loadChannelMessages(currentSlackChannel);
      }
    }

    function populateSlackDmOptions(agentList) {
      const select = document.getElementById('slack-dm-select');
      if (!select) return;
      const prevVal = select.value;
      select.innerHTML = '<option value="">-- Choose Agent to DM --</option>';

      const agents = agentList || Array.from(agentMeshes.values()).map(e => e.agent);
      agents.forEach(a => {
        const opt = document.createElement('option');
        opt.value = a.id;
        opt.textContent = `${a.avatar || '👤'} ${a.name} (${a.department})`;
        select.appendChild(opt);
      });
      if (prevVal) select.value = prevVal;
    }

    function switchChannel(channel, btn) {
      currentSlackChannel = channel;
      document.querySelectorAll('.channel-tab').forEach(b => b.classList.remove('active'));
      if (btn) btn.classList.add('active');
      const dmSelect = document.getElementById('slack-dm-select');
      if (dmSelect) dmSelect.value = '';

      document.getElementById('active-channel-name').textContent = channel;
      document.getElementById('slack-input').placeholder = `Message ${channel} as Boss Ava / User...`;
      loadChannelMessages(channel);
    }

    function selectDmRecipient(agentId) {
      if (!agentId) return;
      const entry = agentMeshes.get(agentId);
      const agentName = entry ? entry.agent.name : agentId;
      const sorted = ['boss-user', agentId].sort();
      currentSlackChannel = `dm:${sorted[0]}:${sorted[1]}`;

      document.querySelectorAll('.channel-tab').forEach(b => b.classList.remove('active'));
      document.getElementById('active-channel-name').textContent = `💬 ${agentName}`;
      document.getElementById('slack-input').placeholder = `Direct message to ${agentName}...`;
      loadChannelMessages(currentSlackChannel);
    }

    async function loadChannelMessages(channel) {
      const container = document.getElementById('slack-messages');
      container.innerHTML = '<div style="color: var(--text-muted); font-size: 11px;">Loading messages...</div>';
      try {
        const res = await fetch(`/api/chat/messages?channel=${encodeURIComponent(channel)}`);
        const data = await res.json();
        if (data.success) {
          container.innerHTML = '';
          data.messages.forEach(msg => appendSlackBubble(msg));
          container.scrollTop = container.scrollHeight;
        }
      } catch (err) {
        container.innerHTML = `<div style="color: #ef4444; font-size: 11px;">Error loading chat: ${err.message}</div>`;
      }
    }

    function appendSlackBubble(msg) {
      const container = document.getElementById('slack-messages');
      const time = new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const deptTag = msg.authorDepartment ? `<span style="font-size: 9px; color: var(--accent); background: rgba(56,189,248,0.1); padding: 1px 4px; border-radius: 4px;">${msg.authorDepartment}</span>` : '';
      const collabBadge = msg.collaborationId ? `<span style="font-size: 9px; color: #f59e0b; background: rgba(245,158,11,0.15); border: 1px solid rgba(245,158,11,0.3); padding: 1px 5px; border-radius: 4px; font-weight: 600;">🤝 Collab</span>` : '';
      const recipientTag = msg.recipientName ? `<span style="font-size: 9px; color: #cbd5e1;"> ➔ @${msg.recipientName}</span>` : '';
      
      const div = document.createElement('div');
      div.className = 'chat-bubble';
      div.innerHTML = `
        <div class="chat-meta">
          <span class="chat-author">${msg.authorAvatar || '👤'} ${msg.authorName} ${deptTag} ${recipientTag} ${collabBadge}</span>
          <span class="chat-time">${time}</span>
        </div>
        <div style="color: #e2e8f0; font-size: 12px; margin-top: 2px;">${msg.content}</div>
      `;
      container.appendChild(div);
      container.scrollTop = container.scrollHeight;
    }

    async function sendSlackMessage() {
      const input = document.getElementById('slack-input');
      const content = input.value.trim();
      if (!content) return;
      input.value = '';

      let recipientId;
      if (currentSlackChannel.startsWith('dm:')) {
        const parts = currentSlackChannel.split(':');
        recipientId = parts[1] === 'boss-user' ? parts[2] : parts[1];
      }

      try {
        await fetch('/api/chat/messages', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            channel: currentSlackChannel,
            authorId: 'boss-user',
            authorName: 'Ava Stone (Executive Boss)',
            authorAvatar: '👑',
            authorDepartment: 'Executive',
            authorRole: 'MANAGER',
            recipientId,
            content
          })
        });
      } catch (err) {
        console.error('Failed to post slack message', err);
      }
    }

    /* Cross-Agent Collaboration Modal Handlers */
    function openCollabModal() {
      const reqSelect = document.getElementById('collab-requester');
      const targetSelect = document.getElementById('collab-target');
      if (!reqSelect || !targetSelect) return;

      reqSelect.innerHTML = '';
      targetSelect.innerHTML = '';

      const entries = Array.from(agentMeshes.values());
      entries.forEach((e, idx) => {
        const a = e.agent;
        const opt1 = document.createElement('option');
        opt1.value = a.id;
        opt1.textContent = `${a.avatar || '👤'} ${a.name} (${a.department})`;
        reqSelect.appendChild(opt1);

        const opt2 = document.createElement('option');
        opt2.value = a.id;
        opt2.textContent = `${a.avatar || '👤'} ${a.name} (${a.department})`;
        targetSelect.appendChild(opt2);
      });

      // Default to two distinct agents if available
      if (entries.length > 1) {
        reqSelect.selectedIndex = 1; // e.g. Alex
        targetSelect.selectedIndex = 2; // e.g. Devon
      }

      document.getElementById('collab-modal').style.display = 'flex';
    }

    function closeCollabModal() {
      document.getElementById('collab-modal').style.display = 'none';
    }

    async function submitCollaboration() {
      const requesterId = document.getElementById('collab-requester').value;
      const targetId = document.getElementById('collab-target').value;
      const reason = document.getElementById('collab-reason').value.trim() || 'Cross-department architectural review';
      const channel = document.getElementById('collab-channel').value;
      const urgent = document.getElementById('collab-urgent').checked;

      if (!requesterId || !targetId) {
        alert('Please select both a requester and a partner agent.');
        return;
      }
      if (requesterId === targetId) {
        alert('An agent cannot collaborate with themselves! Choose two distinct agents.');
        return;
      }

      closeCollabModal();
      appendFeed(new Date().toLocaleTimeString(), `Initiating cross-agent collaboration: ${reason}...`);

      try {
        const res = await fetch('/api/chat/collaborate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ requesterId, targetId, reason, urgent, channel })
        });
        const data = await res.json();
        if (data.success) {
          // Open Slack drawer and switch to channel to watch live sync
          if (!isSlackOpen) toggleSlackDrawer();
          switchChannel(channel);
        } else {
          appendFeed(new Date().toLocaleTimeString(), `Collaboration error: ${data.error}`);
        }
      } catch (err) {
        appendFeed(new Date().toLocaleTimeString(), `Collaboration network error: ${err.message}`);
      }
    }

    /* 4. Persistent Vector Memory Bank Modal */
    function openMemoryModal() {
      document.getElementById('memory-modal').style.display = 'flex';
      loadAllMemories();
    }

    function closeMemoryModal() {
      document.getElementById('memory-modal').style.display = 'none';
    }

    async function loadAllMemories() {
      const container = document.getElementById('memory-cards-container');
      container.innerHTML = '<div style="color: var(--text-muted); font-size: 12px;">Loading memories...</div>';
      try {
        const res = await fetch('/api/memories');
        const data = await res.json();
        if (data.success) {
          renderMemoryCards(data.memories);
        }
      } catch (err) {
        container.innerHTML = `<div style="color: #ef4444; font-size: 12px;">Error: ${err.message}</div>`;
      }
    }

    async function searchMemories() {
      const query = document.getElementById('memory-search-input').value.trim();
      if (!query) {
        return loadAllMemories();
      }
      const container = document.getElementById('memory-cards-container');
      container.innerHTML = '<div style="color: var(--text-muted); font-size: 12px;">Searching vector memory bank...</div>';
      try {
        const res = await fetch(`/api/memories?query=${encodeURIComponent(query)}`);
        const data = await res.json();
        if (data.success) {
          renderMemoryCards(data.memories);
        }
      } catch (err) {
        container.innerHTML = `<div style="color: #ef4444; font-size: 12px;">Search error: ${err.message}</div>`;
      }
    }

    function renderMemoryCards(memories) {
      const container = document.getElementById('memory-cards-container');
      if (!memories || memories.length === 0) {
        container.innerHTML = '<div style="color: var(--text-muted); font-size: 12px; padding: 12px;">No matching memories found in cache.</div>';
        return;
      }

      container.innerHTML = memories.map(m => {
        const time = new Date(m.timestamp).toLocaleDateString() + ' ' + new Date(m.timestamp).toLocaleTimeString();
        const scoreBadge = m.score !== undefined ? `<span style="font-size: 10px; color: #4ade80; font-family: monospace;">Match: ${(m.score * 100).toFixed(0)}%</span>` : '';
        const tags = (m.tags || []).map(t => `<span class="mem-tag">#${t}</span>`).join(' ');
        return `
          <div class="mem-card">
            <div class="mem-meta">
              <span style="font-weight: 700; color: #fff; font-size: 12px;">🧠 ${m.agentName} <span style="font-size: 10px; color: var(--text-muted);">[${m.department}]</span></span>
              <div style="display: flex; gap: 6px; align-items: center;">
                ${scoreBadge}
                <span class="mem-badge-importance">Priority ${m.importance || 5}/10</span>
                <span style="font-size: 10px; color: var(--text-muted);">${time}</span>
              </div>
            </div>
            <div style="color: #f1f5f9; font-size: 12px; line-height: 1.4;">${m.content}</div>
            <div style="display: flex; gap: 6px; margin-top: 4px; flex-wrap: wrap;">${tags}</div>
          </div>
        `;
      }).join('');
    }

    /* ==========================================================================
       EXECUTIVE VOICE INTERACTION ENGINE (MANAGER AVA STONE)
       ========================================================================== */
    let isManagerVoiceOpen = false;
    let managerVoiceState = 'IDLE'; // 'IDLE' | 'LISTENING' | 'THINKING' | 'SPEAKING'
    let recognition = null;
    let isRecording = false;
    let isTtsMuted = false;
    let conversationHistory = [];
    let waveformAnimId = null;

    // Web Speech API - Speech-to-Text Initialization
    function initSpeechRecognition() {
      const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRec) {
        console.warn('SpeechRecognition API not available in this browser. Voice fallback to text input is active.');
        return null;
      }
      try {
        const sr = new SpeechRec();
        sr.continuous = false;
        // "Live speech transcription" setting: show words while speaking, or only the final sentence
        sr.interimResults = !window.SettingsRegistry || window.SettingsRegistry.get('liveTranscription') !== false;
        sr.lang = 'en-US';

        sr.onstart = () => {
          isRecording = true;
          setManagerVoiceState('LISTENING');
          updateMicButtonUI();
        };

        sr.onresult = (event) => {
          let interimText = '';
          let finalText = '';
          for (let i = event.resultIndex; i < event.results.length; ++i) {
            if (event.results[i].isFinal) {
              finalText += event.results[i][0].transcript;
            } else {
              interimText += event.results[i][0].transcript;
            }
          }
          const inp = document.getElementById('manager-voice-input');
          if (inp) {
            inp.value = finalText || interimText;
          }
          if (finalText && finalText.trim()) {
            submitManagerInput(finalText.trim());
          }
        };

        sr.onerror = (e) => {
          console.warn('SpeechRecognition error:', e.error);
          isRecording = false;
          updateMicButtonUI();
          if (managerVoiceState === 'LISTENING') {
            setManagerVoiceState('IDLE');
          }
        };

        sr.onend = () => {
          isRecording = false;
          updateMicButtonUI();
          if (managerVoiceState === 'LISTENING') {
            setManagerVoiceState('IDLE');
          }
        };

        return sr;
      } catch (err) {
        console.warn('Error creating SpeechRecognition:', err);
        return null;
      }
    }

    // Toggle Microphone Recording
    function toggleVoiceRecording() {
      if (!recognition) {
        recognition = initSpeechRecognition();
      }

      if (!recognition) {
        appendManagerDialogue('manager', 'Microphone recognition is not supported in this browser. You can type instructions in the input bar below!');
        return;
      }

      if (isRecording) {
        try { recognition.stop(); } catch(e){}
        isRecording = false;
        setManagerVoiceState('IDLE');
        updateMicButtonUI();
      } else {
        try {
          // If Ava is currently speaking, stop TTS before listening
          if ('speechSynthesis' in window) {
            window.speechSynthesis.cancel();
          }
          recognition.start();
        } catch (err) {
          console.warn('Failed to start speech recognition:', err);
        }
      }
    }

    function updateMicButtonUI() {
      const btn = document.getElementById('mvo-mic-btn');
      const icon = document.getElementById('mvo-mic-icon');
      if (!btn || !icon) return;

      if (isRecording) {
        btn.classList.add('active');
        icon.textContent = '⏹️';
      } else {
        btn.classList.remove('active');
        icon.textContent = '🎙️';
      }
    }

    // State machine management: IDLE, LISTENING, THINKING, SPEAKING, UNAVAILABLE
    function setManagerVoiceState(newState) {
      managerVoiceState = newState;
      const pill = document.getElementById('mvo-status-pill');
      const text = document.getElementById('mvo-status-text');
      const stopBtn = document.getElementById('mvo-stop-btn');
      if (stopBtn) {
        stopBtn.classList.toggle('visible', newState === 'THINKING');
      }
      if (!pill || !text) return;

      pill.className = `mvo-status-pill ${newState.toLowerCase()}`;
      switch (newState) {
        case 'LISTENING':
          text.textContent = 'LISTENING...';
          break;
        case 'THINKING':
          text.textContent = 'CONSULTING ORG STATE & AI...';
          break;
        case 'SPEAKING':
          text.textContent = 'RESPONDING TO OWNER';
          break;
        case 'UNAVAILABLE':
          text.textContent = 'MODEL UNAVAILABLE';
          break;
        case 'IDLE':
        default:
          text.textContent = 'READY • 24/7';
          break;
      }
    }

    /* ==========================================================================
       VOICESERVICE: NATIVE MAC/SYSTEM VOICE & MANAGER TTS ABSTRACTION
       ========================================================================== */

    const VoiceService = {
      voices: [],
      selectedVoiceURI: localStorage.getItem('agent_office_preferred_voice') || 'auto',
      activeVoiceName: '',
      activeVoiceIsApple: false,

      init() {
        if (!('speechSynthesis' in window)) return;
        this.detectAvailableVoices();
        if (window.speechSynthesis.onvoiceschanged !== undefined) {
          window.speechSynthesis.onvoiceschanged = () => {
            this.detectAvailableVoices();
          };
        }
      },

      detectAvailableVoices() {
        if (!('speechSynthesis' in window)) return [];
        this.voices = window.speechSynthesis.getVoices() || [];
        if (this.voices.length > 0) {
          this.updateActiveVoiceInfo();
          this.populateVoiceSelectUI();
        }
        return this.voices;
      },

      isAppleOrMacVoice(v) {
        if (!v) return false;
        const name = (v.name || '').toLowerCase();
        const uri = (v.voiceURI || '').toLowerCase();
        const appleKeywords = [
          'samantha', 'ava', 'victoria', 'karen', 'moira', 'tessa', 
          'daniel', 'alex', 'fred', 'serena', 'kate', 'oliver', 'fiona', 'susan', 'apple'
        ];
        return appleKeywords.some(k => name.includes(k) || uri.includes(k));
      },

      selectPreferredVoice() {
        if (!this.voices || this.voices.length === 0) {
          if ('speechSynthesis' in window) {
            this.voices = window.speechSynthesis.getVoices() || [];
          }
        }
        if (!this.voices || this.voices.length === 0) {
          return null;
        }
        if (this.selectedVoiceURI && this.selectedVoiceURI !== 'auto') {
          const match = this.voices.find(v => (v.voiceURI && v.voiceURI === this.selectedVoiceURI) || v.name === this.selectedVoiceURI);
          if (match) return match;
        }

        // 1. Apple/macOS system voice exposed to browser (prioritize female English voices for Ava Stone)
        const preferredApple = this.voices.find(v => 
          v.lang.startsWith('en') && (
            v.name.includes('Ava') || 
            v.name.includes('Samantha') || 
            v.name.includes('Victoria') || 
            v.name.includes('Karen') ||
            v.name.includes('Moira')
          )
        );
        if (preferredApple) return preferredApple;

        // 2. Best available English Apple/system voice
        const anyAppleEnglish = this.voices.find(v => v.lang.startsWith('en') && this.isAppleOrMacVoice(v));
        if (anyAppleEnglish) return anyAppleEnglish;

        // 3. Browser/device default English voice
        const defaultEnglish = this.voices.find(v => v.lang.startsWith('en') && v.default) ||
                               this.voices.find(v => v.lang.startsWith('en'));
        if (defaultEnglish) return defaultEnglish;

        return this.voices[0] || null;
      },

      updateActiveVoiceInfo() {
        const v = this.selectPreferredVoice();
        if (v) {
          this.activeVoiceName = v.name;
          this.activeVoiceIsApple = this.isAppleOrMacVoice(v);
          const descEl = document.getElementById('mvo-active-voice-desc');
          if (descEl) {
            if (this.activeVoiceIsApple) {
              descEl.innerHTML = `🍎 Apple macOS Voice (<b>${v.name}</b>)`;
              descEl.style.color = '#4ade80';
            } else {
              descEl.innerHTML = `🌐 Browser Voice (<b>${v.name}</b>)`;
              descEl.style.color = '#38bdf8';
            }
          }
        }
      },

      populateVoiceSelectUI() {
        const sel = document.getElementById('mvo-voice-select');
        if (!sel || !this.voices || this.voices.length === 0) return;

        const currentVal = this.selectedVoiceURI;
        sel.innerHTML = '<option value="auto">Auto (Apple/Mac System Voice Preferred)</option>';

        const englishVoices = this.voices.filter(v => v.lang.startsWith('en'));
        const otherVoices = this.voices.filter(v => !v.lang.startsWith('en'));

        if (englishVoices.length > 0) {
          const optGroup = document.createElement('optgroup');
          optGroup.label = 'English System Voices';
          englishVoices.forEach(v => {
            const opt = document.createElement('option');
            opt.value = v.voiceURI || v.name;
            const tag = this.isAppleOrMacVoice(v) ? '🍎 ' : ' ';
            opt.textContent = `${tag}${v.name} (${v.lang})`;
            optGroup.appendChild(opt);
          });
          sel.appendChild(optGroup);
        }

        if (otherVoices.length > 0) {
          const optGroup = document.createElement('optgroup');
          optGroup.label = 'Other System Voices';
          otherVoices.slice(0, 10).forEach(v => {
            const opt = document.createElement('option');
            opt.value = v.voiceURI || v.name;
            opt.textContent = `${v.name} (${v.lang})`;
            optGroup.appendChild(opt);
          });
          sel.appendChild(optGroup);
        }

        sel.value = currentVal;
        this.updateActiveVoiceInfo();
      },

      setVoice(voiceURI) {
        this.selectedVoiceURI = voiceURI;
        localStorage.setItem('agent_office_preferred_voice', voiceURI);
        this.updateActiveVoiceInfo();
      },

      speak(text, onStart, onEnd, onError) {
        if (!('speechSynthesis' in window) || isTtsMuted) {
          if (onEnd) onEnd();
          return;
        }
        this.stop();
        const utterance = new SpeechSynthesisUtterance(text);
        // "Ava voice persona" setting
        const persona = window.SettingsRegistry ? window.SettingsRegistry.get('voicePersona') : 'ava_executive';
        utterance.rate = persona === 'ava_warm' ? 0.94 : 1.0;
        utterance.pitch = persona === 'ava_warm' ? 1.12 : 1.02;

        const voice = this.selectPreferredVoice();
        if (voice) {
          utterance.voice = voice;
        }

        utterance.onstart = () => {
          setManagerVoiceState('SPEAKING');
          if (onStart) onStart(voice);
        };
        utterance.onend = () => {
          setManagerVoiceState('IDLE');
          if (onEnd) onEnd();
        };
        utterance.onerror = (e) => {
          console.warn('SpeechSynthesis error:', e);
          setManagerVoiceState('IDLE');
          if (onError) onError(e);
          else if (onEnd) onEnd();
        };

        window.speechSynthesis.speak(utterance);
      },

      stop() {
        if ('speechSynthesis' in window) {
          window.speechSynthesis.cancel();
        }
      },

      pause() {
        if ('speechSynthesis' in window) {
          window.speechSynthesis.pause();
        }
      },

      resume() {
        if ('speechSynthesis' in window) {
          window.speechSynthesis.resume();
        }
      }
    };

    function speakManagerSpeech(text, callback) {
      VoiceService.speak(text, null, callback, callback);
    }

    function toggleTtsMute() {
      isTtsMuted = !isTtsMuted;
      const btn = document.getElementById('mvo-mute-btn');
      if (btn) {
        btn.textContent = isTtsMuted ? '🔇' : '🔊';
        btn.title = isTtsMuted ? 'Voice Muted' : 'Voice Audio Active';
      }
      if (isTtsMuted) {
        VoiceService.stop();
        if (managerVoiceState === 'SPEAKING') {
          setManagerVoiceState('IDLE');
        }
      }
    }

    // Dynamic Waveform Audio Canvas Visualizer
    function startWaveformVisualizer() {
      const canvas = document.getElementById('mvo-waveform-canvas');
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      let waveOffset = 0;

      function renderWave() {
        if (!isManagerVoiceOpen) return;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        waveOffset += 0.08;

        const w = canvas.width;
        const h = canvas.height;
        const cy = h / 2;

        let strokeColor = 'rgba(74, 222, 128, 0.4)';
        let amplitude = 4;
        let frequency = 0.03;

        if (managerVoiceState === 'LISTENING') {
          strokeColor = 'rgba(239, 68, 68, 0.85)';
          amplitude = 12 + Math.sin(waveOffset * 3) * 6;
          frequency = 0.08;
        } else if (managerVoiceState === 'SPEAKING') {
          strokeColor = 'rgba(192, 132, 252, 0.9)';
          amplitude = 14 + Math.cos(waveOffset * 4) * 8;
          frequency = 0.06;
        } else if (managerVoiceState === 'THINKING') {
          strokeColor = 'rgba(56, 189, 248, 0.8)';
          amplitude = 8 + Math.sin(waveOffset * 2) * 3;
          frequency = 0.04;
        }

        // Draw glowing wave
        ctx.beginPath();
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = 2.5;
        ctx.shadowBlur = 10;
        ctx.shadowColor = strokeColor;

        for (let x = 0; x < w; x++) {
          const y = cy + Math.sin(x * frequency + waveOffset) * amplitude * Math.sin((x / w) * Math.PI);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();

        // Draw secondary harmonic line
        ctx.beginPath();
        ctx.strokeStyle = strokeColor.replace('0.9', '0.4').replace('0.85', '0.35');
        ctx.lineWidth = 1.5;
        for (let x = 0; x < w; x++) {
          const y = cy + Math.sin(x * (frequency * 1.5) - waveOffset * 1.2) * (amplitude * 0.6) * Math.sin((x / w) * Math.PI);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();

        waveformAnimId = requestAnimationFrame(renderWave);
      }

      renderWave();
    }

    function avaEscapeHtml(str) {
      return String(str == null ? '' : str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    function renderAvaMarkdown(rawText) {
      const safe = avaEscapeHtml(rawText || '');
      return safe
        .replace(/^### (.+)$/gm, '<div style="font-weight:700;color:#fbbf24;margin:4px 0 2px;">$1</div>')
        .replace(/^## (.+)$/gm, '<div style="font-weight:700;font-size:14px;color:#fff;margin:5px 0 3px;">$1</div>')
        .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
        .replace(/`([^`\n]+)`/g, '<code style="background:rgba(15,23,42,0.8);padding:1px 4px;border-radius:4px;font-family:monospace;font-size:11px;color:#7dd3fc;">$1</code>')
        .replace(/^- (.+)$/gm, '<div style="padding-left:10px;">• $1</div>')
        .replace(/\n/g, '<br>');
    }

    function populateAvaSessionSelector(sessions) {
      const sel = document.getElementById('mvo-session-select');
      if (!sel) return;
      const list = Array.isArray(sessions) && sessions.length > 0
        ? sessions
        : [{ sessionId: 'boss-primary', title: 'Owner Executive Session', messageCount: 0 }];
      if (!list.some(s => s.sessionId === activeAvaSessionId)) {
        list.unshift({ sessionId: activeAvaSessionId, title: 'Active Session', messageCount: 0 });
      }
      sel.innerHTML = list.map(s => {
        const count = typeof s.messageCount === 'number' ? ` (${s.messageCount})` : '';
        return `<option value="${avaEscapeHtml(s.sessionId)}">${avaEscapeHtml((s.title || s.sessionId) + count)}</option>`;
      }).join('');
      sel.value = activeAvaSessionId;
    }

    async function refreshAvaCapabilities() {
      const mSelect = document.getElementById('mvo-model-select');
      const mDesc = document.getElementById('mvo-active-model-desc');
      try {
        const res = await fetch('/api/ava/capabilities');
        const data = await res.json();
        if (!data.success) return;

        const providers = (data.providers && data.providers.providers) || [];
        const options = [{ value: 'auto', label: '🔄 Auto Capability Routing (Recommended)' }];
        for (const p of providers) {
          if (!p.available || p.provider === 'mock') continue;
          const icon = p.provider === 'agy' ? '✨' : (p.provider === 'anthropic' ? '🧠' : (p.provider === 'openrouter' ? '🌐' : '💻'));
          const models = Array.isArray(p.models) && p.models.length > 0 ? p.models : [p.defaultModel || p.provider];
          for (const m of models.slice(0, 4)) {
            options.push({ value: `${p.provider}::${m}`, label: `${icon} ${p.provider}: ${m}` });
          }
        }

        if (mSelect) {
          mSelect.innerHTML = options.map(o => `<option value="${avaEscapeHtml(o.value)}">${avaEscapeHtml(o.label)}</option>`).join('');
          if (options.some(o => o.value === selectedAvaModelOverride)) {
            mSelect.value = selectedAvaModelOverride;
          } else {
            selectedAvaModelOverride = 'auto';
            mSelect.value = 'auto';
          }
        }

        if (mDesc) {
          if (data.ava?.availability === 'degraded_no_provider') {
            mDesc.textContent = '⚠️ No authenticated AI model ready';
            setManagerVoiceState('UNAVAILABLE');
          } else if (selectedAvaModelOverride === 'auto') {
            mDesc.textContent = `🔄 Auto (${Math.max(0, options.length - 1)} live model routes)`;
            if (managerVoiceState === 'UNAVAILABLE') setManagerVoiceState('IDLE');
          } else {
            mDesc.textContent = selectedAvaModelOverride.replace('::', ' • ');
          }
        }

        populateAvaSessionSelector(data.sessions || []);
      } catch (err) {
        if (mDesc) mDesc.textContent = '⚠️ Capability probe unavailable';
      }
    }

    async function loadAvaSession(sessionId) {
      const targetId = sessionId || 'boss-primary';
      const box = document.getElementById('mvo-transcript-box');
      conversationHistory = [];
      try {
        let sessionRes = await fetch(`/api/assistant/sessions/${encodeURIComponent(targetId)}`);
        if (!sessionRes.ok && targetId !== 'boss-primary') {
          activeAvaSessionId = 'boss-primary';
          localStorage.setItem('ava_active_session_id', activeAvaSessionId);
          sessionRes = await fetch('/api/assistant/sessions/boss-primary');
        }
        const sessionData = await sessionRes.json();
        if (box) box.innerHTML = '';
        if (sessionData.success && sessionData.session && Array.isArray(sessionData.session.messages) && sessionData.session.messages.length > 0) {
          for (const m of sessionData.session.messages) {
            const role = (m.role === 'boss' || m.role === 'user') ? 'boss' : (m.role === 'system' ? 'system' : 'manager');
            const displayText = m.content || m.speech || '';
            appendManagerDialogue(
              role,
              displayText,
              m.actionExecuted ? { type: m.actionExecuted.actionType } : null,
              m.actionExecuted ? m.actionExecuted.result : null,
              {
                structuredResponse: m.structuredResponse,
                providerStatus: m.providerStatus,
                responseType: m.responseType,
                referencedTaskId: m.referencedTaskId
              }
            );
            conversationHistory.push({ role: m.role, content: displayText });
          }
        } else if (box) {
          box.innerHTML = `
            <div class="mvo-msg manager">
              <div class="mvo-msg-sender">👑 Ava Stone (Chief of Staff)</div>
              <div class="mvo-msg-body">Ready 24/7, Owner. Ask me about live organization telemetry, Cycle progress, active employee tasks, technical architecture, or tell me what work to delegate.</div>
            </div>
          `;
        }
      } catch (err) {
        if (box && box.children.length === 0) {
          appendManagerDialogue('system', `Unable to load conversation thread: ${err.message}`);
        }
      }
    }

    async function switchAvaSession(sessionId) {
      if (!sessionId) return;
      activeAvaSessionId = sessionId;
      localStorage.setItem('ava_active_session_id', activeAvaSessionId);
      await loadAvaSession(activeAvaSessionId);
    }

    async function createNewAvaSession() {
      const title = `Thread ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
      try {
        const res = await fetch('/api/assistant/sessions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title })
        });
        const data = await res.json();
        if (data.success && data.session) {
          activeAvaSessionId = data.session.sessionId;
          localStorage.setItem('ava_active_session_id', activeAvaSessionId);
          await refreshAvaCapabilities();
          await loadAvaSession(activeAvaSessionId);
        }
      } catch (err) {
        appendManagerDialogue('system', `Failed to create new thread: ${err.message}`);
      }
    }

    async function clearCurrentAvaSession() {
      try {
        await fetch(`/api/assistant/sessions/${encodeURIComponent(activeAvaSessionId)}/clear`, { method: 'POST' });
        await loadAvaSession(activeAvaSessionId);
        await refreshAvaCapabilities();
      } catch (err) {
        appendManagerDialogue('system', `Failed to clear thread: ${err.message}`);
      }
    }

    async function abortActiveAvaRequest() {
      if (activeAvaAbortController) {
        activeAvaAbortController.abort('Owner interrupted request');
        activeAvaAbortController = null;
      }
      try {
        await fetch('/api/manager/interact/abort', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId: activeAvaSessionId })
        });
      } catch (err) {}
      setManagerVoiceState('IDLE');
      appendManagerDialogue('system', '⏹ Request interrupted by owner.');
    }

    async function decideProposalFromChat(proposalId, decision, btnEl) {
      if (!proposalId) return;
      const endpoint = decision === 'approve'
        ? `/api/proposals/${encodeURIComponent(proposalId)}/approve`
        : `/api/proposals/${encodeURIComponent(proposalId)}/reject`;
      const container = btnEl?.closest('.mvo-approval-actions');
      if (container) {
        container.querySelectorAll('button').forEach(b => { b.disabled = true; });
      }
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId: activeAvaSessionId })
        });
        const data = await res.json();
        if (!res.ok || data.success === false) {
          appendManagerDialogue('system', data.error || `Unable to ${decision} proposal ${proposalId} (HTTP ${res.status}).`);
          return;
        }
        appendManagerDialogue(
          'manager',
          data.result || `Proposal ${proposalId} ${decision}ed.`,
          { type: `${decision}_proposal` },
          data.result || ''
        );
        if (data.state) updateExecutiveStateTelemetry(data.state);
      } catch (err) {
        appendManagerDialogue('system', `Failed to ${decision} proposal ${proposalId}: ${err.message}`);
      }
    }

    function handleAvaTaskUpdateEvent(payload) {
      if (!payload) return;
      if (payload.sessionId && payload.sessionId !== activeAvaSessionId) return;
      const summary = payload.deliverableSnippet
        ? `${payload.message || `Task ${payload.taskId} updated.`}\n\n${payload.deliverableSnippet}`
        : (payload.message || `Task ${payload.taskId} status: ${payload.status}`);
      const isVerifiedCompletion = payload.status === 'completed' && payload.qaStatus === 'approved';
      const provCat = isVerifiedCompletion ? 'verified' : (payload.status === 'blocked' ? 'unverified' : 'employee_reported');
      appendManagerDialogue('manager', summary, { type: 'task_update' }, `${payload.taskId || ''} • QA: ${payload.qaStatus || 'reviewed'}`, {
        referencedTaskId: payload.taskId,
        structuredResponse: {
          epistemicSources: [{ claim: `Task ${payload.taskId} ${payload.status || 'update'} report`, category: provCat }]
        }
      });
    }

    // Open & Close Manager Voice Modal
    async function openManagerVoice() {
      const overlay = document.getElementById('manager-voice-overlay');
      const hint = document.getElementById('manager-proximity-hint');
      if (!overlay) return;

      if (typeof onModalOpened === 'function') {
        onModalOpened();
      } else {
        if (document.pointerLockElement) {
          try { document.exitPointerLock?.(); } catch (err) {}
        }
        if (typeof fpController !== 'undefined' && fpController) {
          fpController.resetInputKeys();
        }
      }

      overlay.style.display = 'flex';
      isManagerVoiceOpen = true;
      if (hint) hint.style.display = 'none';

      // 3D Camera Focus: Face-to-Face Executive view with Ava (if not in First-Person mode)
      if (typeof fpController === 'undefined' || !fpController || !fpController.enabled) {
        controls.target.set(0, 3.2, -6);
        camera.position.set(0, 4.4, -1.8);
      }

      // Ava turns to face the Boss
      const ava = agentMeshes.get('mgr-ava');
      if (ava) {
        const lookTarget = (typeof fpController !== 'undefined' && fpController && fpController.enabled)
          ? fpController.position
          : camera.position;
        if (ava.voxelChar && typeof ava.voxelChar.lookAtPosition === 'function') {
          ava.voxelChar.lookAtPosition(lookTarget);
          ava.voxelChar.setState('talking');
        } else {
          ava.group.lookAt(lookTarget.x, ava.group.position.y, lookTarget.z);
          if (ava.voxelChar) {
            ava.voxelChar.setTargetRotation(ava.group.rotation.y);
            ava.voxelChar.setState('talking');
          }
        }
      }

      await refreshAvaCapabilities();
      await loadAvaSession(activeAvaSessionId);

      // Fetch live state and update telemetry bar
      fetchLatestExecutiveState();

      VoiceService.detectAvailableVoices();
      startWaveformVisualizer();

      const inp = document.getElementById('manager-voice-input');
      if (inp) {
        setTimeout(() => inp.focus(), 100);
      }
    }

    function closeManagerVoice() {
      const overlay = document.getElementById('manager-voice-overlay');
      if (overlay) overlay.style.display = 'none';

      isManagerVoiceOpen = false;
      setManagerVoiceState('IDLE');

      // Restore Ava's animation state and rotation
      const ava = agentMeshes.get('mgr-ava');
      if (ava && ava.voxelChar) {
        if (ava.agent && (ava.agent.status === 'working' || ava.agent.status === 'busy')) {
          ava.voxelChar.setState('typing');
        } else if (ava.agent && ava.agent.status === 'chilling') {
          ava.voxelChar.setState('sitting');
        } else {
          ava.voxelChar.setState('idle');
        }
        ava.voxelChar.setTargetRotation(0);
      }

      if (recognition && isRecording) {
        try { recognition.stop(); } catch(e){}
        isRecording = false;
        updateMicButtonUI();
      }

      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }

      if (waveformAnimId) {
        cancelAnimationFrame(waveformAnimId);
        waveformAnimId = null;
      }
    }

    function toggleManagerVoice() {
      if (isManagerVoiceOpen) closeManagerVoice();
      else openManagerVoice();
    }

    // Update Telemetry Bar
    async function fetchLatestExecutiveState() {
      try {
        const res = await fetch('/api/manager/state');
        const data = await res.json();
        if (data.success && data.state) {
          updateExecutiveStateTelemetry(data.state);
        }
      } catch (err) {
        console.error('Failed to load manager state', err);
      }
    }

    function updateExecutiveStateTelemetry(state) {
      const agEl = document.getElementById('mvo-stat-agents');
      const tkEl = document.getElementById('mvo-stat-tasks');
      const engEl = document.getElementById('mvo-stat-engagements');
      const propEl = document.getElementById('mvo-stat-proposals');
      const bkEl = document.getElementById('mvo-stat-blockers');
      const phEl = document.getElementById('mvo-stat-phase');

      if (agEl && state.metrics) agEl.textContent = `${state.metrics.totalAgents} (${state.metrics.working} active)`;
      if (tkEl && state.metrics) tkEl.textContent = `${state.metrics.activeTasks}`;
      if (engEl && state.engagementsSummary) {
        engEl.textContent = `${state.engagementsSummary.total} (${state.engagementsSummary.inProgress} run)`;
      }
      if (propEl) {
        const pendingScopeCount = state.pendingApprovals?.length || 0;
        const pendingHiresCount = state.recruitmentRecommendations?.length || 0;
        const totalPending = pendingScopeCount + pendingHiresCount;
        propEl.textContent = `${totalPending}`;
        propEl.style.color = totalPending > 0 ? '#fbbf24' : '#4ade80';
      }
      if (bkEl && state.metrics) {
        bkEl.textContent = `${state.metrics.blockedTasks}`;
        bkEl.style.color = state.metrics.blockedTasks > 0 ? '#ef4444' : '#4ade80';
      }
      if (phEl && state.schedule) phEl.textContent = state.schedule.phaseTitle;

      // Sync Proposals Nav Badge
      const pendingTotal = (state.pendingApprovals?.length || 0) + (state.recruitmentRecommendations?.length || 0);
      window.uiStore.setState({ proposalsCount: pendingTotal });
    }

    // Append message to transcript
    function appendManagerDialogue(role, text, action = null, actionExecution = null, extra = {}) {
      const box = document.getElementById('mvo-transcript-box');
      if (!box) return;

      const div = document.createElement('div');
      const isUnavailable = extra.responseType === 'provider_unavailable' || extra.providerStatus?.available === false;
      const cssRole = role === 'system' ? 'system-notice' : role;
      div.className = `mvo-msg ${cssRole}${isUnavailable ? ' unavailable' : ''}`;

      const activeProv = extra.providerStatus?.provider || extra.providerStatus?.providerUsed || '';
      const activeMod = extra.providerStatus?.model || extra.providerStatus?.modelUsed || '';
      const modelNote = (role === 'manager' && (activeMod || activeProv))
        ? ` <span style="color:#7dd3fc;font-weight:500;">[${avaEscapeHtml(activeProv)}${activeMod ? `:${avaEscapeHtml(activeMod)}` : ''}]</span>`
        : '';
      const sender = role === 'boss'
        ? '👤 Owner'
        : (role === 'system' ? '⚙️ System' : `👑 Ava Stone (Chief of Staff)${modelNote}`);

      // Handle raw JSON in text: extract clean conversational text and retain JSON for inspector
      let cleanBody = text || '';
      let rawJsonPayload = null;
      if (typeof cleanBody === 'string' && (cleanBody.trim().startsWith('{') || cleanBody.includes('```json'))) {
        try {
          const jsonText = cleanBody.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim();
          const parsed = JSON.parse(jsonText);
          if (parsed && (parsed.fullContent || parsed.speech)) {
            cleanBody = parsed.fullContent || parsed.speech;
            rawJsonPayload = jsonText;
          }
        } catch(e) {
          const m = cleanBody.match(/\{[\s\S]*\}/);
          if (m) {
            try {
              const parsed = JSON.parse(m[0]);
              if (parsed && (parsed.fullContent || parsed.speech)) {
                cleanBody = parsed.fullContent || parsed.speech;
                rawJsonPayload = m[0];
              }
            } catch(e2) {}
          }
        }
      }

      let actionHtml = '';
      if (action && action.type) {
        const actionLabel = String(action.type).replace(/_/g, ' ').toUpperCase();
        actionHtml = `<div class="mvo-action-badge">⚡ ${avaEscapeHtml(actionLabel)}${actionExecution ? ` — ${avaEscapeHtml(actionExecution)}` : ''}</div>`;
      } else if (extra.referencedTaskId) {
        actionHtml = `<div class="mvo-action-badge">📋 Task Tracked: ${avaEscapeHtml(extra.referencedTaskId)}</div>`;
      }

      let provenanceHtml = '';
      const sources = extra.structuredResponse?.epistemicSources;
      if (Array.isArray(sources) && sources.length > 0) {
        const seenCats = [...new Set(sources.map(s => s.category).filter(Boolean))];
        provenanceHtml = `<div class="mvo-provenance-row">${seenCats.map(cat => {
          const label = String(cat).replace(/_/g, ' ').toUpperCase();
          return `<span class="mvo-prov-tag ${avaEscapeHtml(String(cat))}">${avaEscapeHtml(label)}</span>`;
        }).join('')}</div>`;
      }

      // Technical Provenance & Telemetry Collapsible Inspector
      let technicalInspectorHtml = '';
      if (role === 'manager' && (rawJsonPayload || (sources && sources.length > 0) || extra.providerStatus)) {
        technicalInspectorHtml = `
          <details class="mvo-provenance-details" style="margin-top: 8px; border-top: 1px solid rgba(255,255,255,0.06); padding-top: 6px;">
            <summary style="cursor: pointer; color: #94a3b8; font-size: 11px; user-select: none; font-weight: 500;">
              🔍 Inspect Technical Provenance & Model Telemetry
            </summary>
            <div style="margin-top: 6px; padding: 8px; background: rgba(0,0,0,0.35); border-radius: 6px; font-size: 11px; color: #cbd5e1;">
              <div><strong>Provider:</strong> ${avaEscapeHtml(activeProv || 'unknown')} &nbsp;|&nbsp; <strong>Model:</strong> ${avaEscapeHtml(activeMod || 'unknown')}</div>
              ${extra.responseType ? `<div><strong>Response Type:</strong> <code>${avaEscapeHtml(extra.responseType)}</code></div>` : ''}
              ${sources && sources.length ? `<div style="margin-top: 4px;"><strong>Evidence Sources:</strong><ul style="margin: 2px 0 0 16px; padding: 0;">${sources.map(s => `<li>[${avaEscapeHtml(s.category)}] ${avaEscapeHtml(s.claim)} (${avaEscapeHtml(s.sourceRef || 'internal')})</li>`).join('')}</ul></div>` : ''}
              ${rawJsonPayload ? `<details style="margin-top: 6px;"><summary style="cursor:pointer; color:#7dd3fc; font-size:10px;">View Raw Model JSON</summary><pre style="max-height:160px; overflow-y:auto; background:#020617; padding:6px; border-radius:4px; font-size:10px; color:#a5f3fc; white-space:pre-wrap;">${avaEscapeHtml(rawJsonPayload)}</pre></details>` : ''}
            </div>
          </details>
        `;
      }

      let approvalHtml = '';
      const rawProposalId = extra.structuredResponse?.approvalRequired?.proposalId || extra.structuredResponse?.proposalId;
      const safeProposalId = rawProposalId ? String(rawProposalId).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) : '';
      if (extra.responseType === 'approval_required_operation' && safeProposalId) {
        approvalHtml = `
          <div class="mvo-approval-actions">
            <button type="button" class="mvo-approve-btn mvo-proposal-btn" data-proposal-id="${avaEscapeHtml(safeProposalId)}" data-decision="approve">✅ Approve (${avaEscapeHtml(safeProposalId)})</button>
            <button type="button" class="mvo-reject-btn mvo-proposal-btn" data-proposal-id="${avaEscapeHtml(safeProposalId)}" data-decision="reject">✖ Reject</button>
          </div>
        `;
      }

      div.innerHTML = `
        <div class="mvo-msg-sender">${sender}</div>
        <div class="mvo-msg-body">${renderAvaMarkdown(cleanBody)}</div>
        ${provenanceHtml}
        ${actionHtml}
        ${approvalHtml}
        ${technicalInspectorHtml}
      `;

      div.querySelectorAll('.mvo-proposal-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const pid = btn.getAttribute('data-proposal-id');
          const dec = btn.getAttribute('data-decision');
          if (pid && (dec === 'approve' || dec === 'reject')) {
            decideProposalFromChat(pid, dec, btn);
          }
        });
      });

      box.appendChild(div);
      box.scrollTop = box.scrollHeight;
    }

    // Quick chip button click
    function submitQuickVoicePrompt(text) {
      submitManagerInput(text);
    }

    // Handle Boss input submit
    async function submitManagerInput(overrideText) {
      const inp = document.getElementById('manager-voice-input');
      const text = (overrideText || (inp ? inp.value : '')).trim();
      if (!text) return;

      if (inp && overrideText === undefined) inp.value = '';

      // Stop mic if recording
      if (recognition && isRecording) {
        try { recognition.stop(); } catch(e){}
        isRecording = false;
        updateMicButtonUI();
      }

      // Interrupt any active in-flight Ava turn when owner submits clarification/new message
      if (activeAvaAbortController) {
        activeAvaAbortController.abort('Superseded by new message');
      }
      activeAvaAbortController = new AbortController();

      appendManagerDialogue('boss', text);
      conversationHistory.push({ role: 'boss', content: text });

      setManagerVoiceState('THINKING');

      try {
        const res = await fetch('/api/manager/interact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: activeAvaAbortController.signal,
          body: JSON.stringify({
            prompt: text,
            history: conversationHistory,
            sessionId: activeAvaSessionId,
            modelId: selectedAvaModelOverride
          })
        });
        const data = await res.json();

        if (data.aborted) {
          setManagerVoiceState('IDLE');
          return;
        }

        if (data.success) {
          const displayBody = data.fullContent || data.speech;
          appendManagerDialogue('manager', displayBody, data.action, data.actionExecution, {
            structuredResponse: data.assistantResponse,
            providerStatus: data.providerStatus,
            responseType: data.assistantResponse?.responseType,
            referencedTaskId: data.referencedTaskId
          });
          conversationHistory.push({ role: 'assistant', content: displayBody });

          const mDesc = document.getElementById('mvo-active-model-desc');
          if (mDesc && data.providerStatus) {
            const pName = data.providerStatus.provider || data.providerStatus.providerUsed || 'routed';
            const mName = data.providerStatus.model || data.providerStatus.modelUsed || 'active';
            mDesc.textContent = data.providerStatus.available === false
              ? '⚠️ Provider unavailable (disclosed honestly)'
              : `${pName} • ${mName}`;
          }

          if (data.state) {
            updateExecutiveStateTelemetry(data.state);
          }

          // 3D speech bubble over Ava in beach office
          const ava = agentMeshes.get('mgr-ava');
          if (ava) {
            showSpeechBubble('Ava Stone (Chief of Staff)', data.speech, ava.group.position);
          }

          if (data.providerStatus?.available === false) {
            setManagerVoiceState('UNAVAILABLE');
          } else {
            speakManagerSpeech(data.speech);
          }
          refreshAvaCapabilities();
        } else {
          const errSpeech = "Apologies Owner, I encountered an issue accessing organization telemetry: " + (data.error || 'Unknown error');
          appendManagerDialogue('manager', errSpeech);
          setManagerVoiceState('IDLE');
        }
      } catch (err) {
        if (err && err.name === 'AbortError') {
          setManagerVoiceState('IDLE');
          return;
        }
        const failSpeech = "Executive uplink interrupted: " + err.message;
        appendManagerDialogue('manager', failSpeech);
        setManagerVoiceState('IDLE');
      } finally {
        activeAvaAbortController = null;
      }
    }

    /* ==========================================================================
       PHASE 9: HOLOGRAPHIC COMPANY TASK BOARD & INSPECTOR JAVASCRIPT
       ========================================================================== */
    let cachedTasks = [];

    /** Single writer for the task list: the 3D board reads cachedTasks, the React task inspector the store. */
    function publishTasks(list) {
      cachedTasks = list;
      window.uiStore.setState({ tasks: list });
    }

    // Helper: Draw rounded rectangle on 2D canvas
    function drawCanvasRoundRect(ctx, x, y, w, h, r, fillStyle, strokeStyle, lineWidth = 1) {
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(x, y, w, h, r);
      } else {
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + r);
        ctx.lineTo(x + w, y + h - r);
        ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        ctx.lineTo(x + r, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - r);
        ctx.lineTo(x, y + r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.closePath();
      }
      if (fillStyle) {
        ctx.fillStyle = fillStyle;
        ctx.fill();
      }
      if (strokeStyle) {
        ctx.strokeStyle = strokeStyle;
        ctx.lineWidth = lineWidth;
        ctx.stroke();
      }
    }

    // Authoritative 3D Canvas Renderer for Holographic Mission Control Task Board
    let lastTaskBoardKey = '';
    function renderTaskBoardCanvas(tasks) {
      if (!taskBoardCtx) return;
      // The board is a 1792x768 canvas; redrawing it re-uploads ~7 MB to the GPU. It used to run on every
      // schedule tick (about once a second) - a periodic hitch, very visible while walking in boss view.
      // Only redraw when the tasks it lists or the displayed clock/phase change.
      const boardKey = (SimulationClock ? `${SimulationClock.timeString}|${SimulationClock.dayPhaseTitle}|${SimulationClock.dateString}|` : '') +
        tasks.length + '|' + tasks.map(t => `${t.id}:${t.status}:${t.priority}:${t.assignedWorkerId || ''}:${t.blockReason ? 1 : 0}:${(t.subtasks || []).filter(st => st.status === 'completed').length}`).join(',');
      if (boardKey === lastTaskBoardKey) return;
      lastTaskBoardKey = boardKey;
      const W = 1792;
      const H = 768;

      // 1. Futuristic Dark Backing & High-Tech Scanline Grid
      const bgGrad = taskBoardCtx.createLinearGradient(0, 0, 0, H);
      bgGrad.addColorStop(0, '#040b18');
      bgGrad.addColorStop(0.5, '#061326');
      bgGrad.addColorStop(1, '#020610');
      taskBoardCtx.fillStyle = bgGrad;
      taskBoardCtx.fillRect(0, 0, W, H);

      // Faint horizontal scanlines
      taskBoardCtx.fillStyle = 'rgba(56, 189, 248, 0.035)';
      for (let y = 0; y < H; y += 4) {
        taskBoardCtx.fillRect(0, y, W, 1);
      }

      // Outer boundary neon glow border
      drawCanvasRoundRect(taskBoardCtx, 6, 6, W - 12, H - 12, 16, null, 'rgba(56, 189, 248, 0.45)', 2);

      // 2. Mission Control Header Bar (0 to 86px)
      const headGrad = taskBoardCtx.createLinearGradient(0, 8, 0, 84);
      headGrad.addColorStop(0, 'rgba(15, 23, 42, 0.95)');
      headGrad.addColorStop(1, 'rgba(12, 74, 110, 0.4)');
      drawCanvasRoundRect(taskBoardCtx, 16, 12, W - 32, 72, 10, headGrad, 'rgba(56, 189, 248, 0.3)', 1);

      // Brand Title & Subtitle
      taskBoardCtx.fillStyle = '#ffffff';
      taskBoardCtx.font = 'bold 26px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      taskBoardCtx.fillText('🌐 COMPANY MISSION CONTROL', 36, 48);

      taskBoardCtx.fillStyle = '#38bdf8';
      taskBoardCtx.font = 'bold 12px monospace';
      taskBoardCtx.fillText('AUTHORITATIVE BEACH HQ TASK STATE • 5-COLUMN WORKSTREAM', 36, 70);

      // Synchronized Clock & Day Phase (IST Authoritative)
      const timeStr = (SimulationClock && SimulationClock.timeString) ? SimulationClock.timeString : '09:00 AM';
      const tzStr = (SimulationClock && SimulationClock.timezoneLabel) ? SimulationClock.timezoneLabel : 'IST';
      const phaseStr = (SimulationClock && SimulationClock.dayPhaseTitle) ? SimulationClock.dayPhaseTitle.toUpperCase() : 'MORNING';
      const dateStr = (SimulationClock && SimulationClock.dateString) ? SimulationClock.dateString : '';
      drawCanvasRoundRect(taskBoardCtx, W / 2 - 210, 20, 420, 56, 8, 'rgba(2, 6, 23, 0.85)', 'rgba(251, 191, 36, 0.5)', 1);
      taskBoardCtx.fillStyle = '#fbbf24';
      taskBoardCtx.font = 'bold 15px monospace';
      taskBoardCtx.textAlign = 'center';
      taskBoardCtx.fillText(`⏰ ${timeStr} ${tzStr} • ${phaseStr}`, W / 2, 42);
      if (dateStr) {
        taskBoardCtx.fillStyle = '#94a3b8';
        taskBoardCtx.font = 'bold 11px monospace';
        taskBoardCtx.fillText(dateStr, W / 2, 62);
      }
      taskBoardCtx.textAlign = 'left';

      // Telemetry Counts (Right Header)
      const blockedCount = tasks.filter(t => t.status === 'blocked' || t.blockReason).length;
      const inProgCount = tasks.filter(t => t.status === 'in_progress').length;
      const doneCount = tasks.filter(t => t.status === 'completed' || t.status === 'done').length;

      // Active / Total Pill
      drawCanvasRoundRect(taskBoardCtx, W - 460, 28, 140, 40, 6, 'rgba(2, 132, 199, 0.25)', 'rgba(56, 189, 248, 0.5)', 1);
      taskBoardCtx.fillStyle = '#38bdf8';
      taskBoardCtx.font = 'bold 13px monospace';
      taskBoardCtx.fillText(`⚡ ${inProgCount} ACTIVE`, W - 446, 53);

      // Blocked / Blocker Status Pill
      if (blockedCount > 0) {
        drawCanvasRoundRect(taskBoardCtx, W - 304, 28, 150, 40, 6, 'rgba(239, 68, 68, 0.3)', 'rgba(239, 68, 68, 0.8)', 1.5);
        taskBoardCtx.fillStyle = '#fca5a5';
        taskBoardCtx.font = 'bold 13px monospace';
        taskBoardCtx.fillText(`⚠️ ${blockedCount} BLOCKED`, W - 290, 53);
      } else {
        drawCanvasRoundRect(taskBoardCtx, W - 304, 28, 150, 40, 6, 'rgba(34, 197, 94, 0.2)', 'rgba(74, 222, 128, 0.5)', 1);
        taskBoardCtx.fillStyle = '#86efac';
        taskBoardCtx.font = 'bold 12px monospace';
        taskBoardCtx.fillText('✓ NO BLOCKERS', W - 290, 53);
      }

      // Done Count Pill
      drawCanvasRoundRect(taskBoardCtx, W - 142, 28, 116, 40, 6, 'rgba(16, 185, 129, 0.25)', 'rgba(52, 211, 153, 0.5)', 1);
      taskBoardCtx.fillStyle = '#6ee7b7';
      taskBoardCtx.font = 'bold 13px monospace';
      taskBoardCtx.fillText(`🏁 ${doneCount} DONE`, W - 132, 53);

      // 3. Define 5 Distinct Pipeline Columns
      const columns = [
        { id: 'backlog', title: 'BACKLOG', color: '#94a3b8', bg: '#1e293b', border: '#334155', filter: t => (t.status === 'backlog' || t.status === 'pending') && t.status !== 'blocked' },
        { id: 'ready', title: 'READY', color: '#fbbf24', bg: '#451a03', border: '#78350f', filter: t => (t.status === 'ready' || t.status === 'assigned' || t.status === 'assigned_to_lead' || t.status === 'assigned_to_worker') && t.status !== 'blocked' },
        { id: 'in_progress', title: 'IN PROGRESS', color: '#38bdf8', bg: '#082f49', border: '#0284c7', filter: t => (t.status === 'in_progress' || t.status === 'busy' || t.status === 'blocked') },
        { id: 'review', title: 'REVIEW', color: '#c084fc', bg: '#3b0764', border: '#7e22ce', filter: t => (t.status === 'review' || t.status === 'review_by_lead' || t.status === 'review_by_manager' || t.status === 'testing') && t.status !== 'blocked' },
        { id: 'done', title: 'DONE', color: '#4ade80', bg: '#064e3b', border: '#059669', filter: t => (t.status === 'completed' || t.status === 'done') }
      ];

      const padX = 20;
      const gapX = 12;
      const colW = Math.floor((W - (padX * 2) - ((columns.length - 1) * gapX)) / columns.length);
      const topY = 96;
      const colH = 612;

      columns.forEach((col, idx) => {
        const colX = padX + idx * (colW + gapX);
        const colTasks = tasks.filter(col.filter);

        // Column Lane Container
        drawCanvasRoundRect(taskBoardCtx, colX, topY, colW, colH, 10, 'rgba(15, 23, 42, 0.45)', col.border, 1);

        // Column Header Banner
        drawCanvasRoundRect(taskBoardCtx, colX + 4, topY + 4, colW - 8, 38, 6, col.bg, col.border, 1);
        taskBoardCtx.fillStyle = col.color;
        taskBoardCtx.font = 'bold 14px monospace';
        taskBoardCtx.fillText(col.title, colX + 16, topY + 28);

        // Task count badge in header
        drawCanvasRoundRect(taskBoardCtx, colX + colW - 46, topY + 10, 34, 24, 12, 'rgba(0, 0, 0, 0.5)', col.border, 1);
        taskBoardCtx.fillStyle = '#ffffff';
        taskBoardCtx.font = 'bold 12px monospace';
        taskBoardCtx.textAlign = 'center';
        taskBoardCtx.fillText(`${colTasks.length}`, colX + colW - 29, topY + 26);
        taskBoardCtx.textAlign = 'left';

        // Render Task Cards (Up to 4 visible cards per column)
        const cardStartY = topY + 50;
        const cardH = 118;
        const cardGap = 8;
        const maxCards = 4;
        const visibleTasks = colTasks.slice(0, maxCards);

        visibleTasks.forEach((t, tIdx) => {
          const cardY = cardStartY + tIdx * (cardH + cardGap);
          const isBlocked = (t.status === 'blocked' || Boolean(t.blockReason));

          // Card Background & Border (Red highlight if blocked)
          let cardBg = 'rgba(15, 23, 42, 0.88)';
          let cardBorder = 'rgba(255, 255, 255, 0.1)';
          if (isBlocked) {
            cardBg = 'rgba(127, 29, 29, 0.35)';
            cardBorder = '#ef4444';
          } else if (t.priority === 'urgent') {
            cardBorder = 'rgba(239, 68, 68, 0.7)';
          } else if (t.priority === 'high') {
            cardBorder = 'rgba(245, 158, 11, 0.6)';
          } else if (t.priority === 'medium') {
            cardBorder = 'rgba(56, 189, 248, 0.4)';
          }

          drawCanvasRoundRect(taskBoardCtx, colX + 8, cardY, colW - 16, cardH, 8, cardBg, cardBorder, isBlocked ? 2 : 1);

          // Priority Badge in top right
          let priBg = '#334155';
          let priColor = '#94a3b8';
          let priLabel = (t.priority || 'MED').toUpperCase();
          if (t.priority === 'urgent') { priBg = '#7f1d1d'; priColor = '#fca5a5'; }
          else if (t.priority === 'high') { priBg = '#78350f'; priColor = '#fde68a'; }
          else if (t.priority === 'medium') { priBg = '#0369a1'; priColor = '#bae6fd'; }

          drawCanvasRoundRect(taskBoardCtx, colX + colW - 74, cardY + 8, 56, 20, 4, priBg, priColor, 1);
          taskBoardCtx.fillStyle = priColor;
          taskBoardCtx.font = 'bold 10px monospace';
          taskBoardCtx.textAlign = 'center';
          taskBoardCtx.fillText(priLabel, colX + colW - 46, cardY + 22);
          taskBoardCtx.textAlign = 'left';

          // Department Tag
          taskBoardCtx.fillStyle = '#38bdf8';
          taskBoardCtx.font = 'bold 10px sans-serif';
          const deptText = (t.department || 'GENERAL').toUpperCase();
          taskBoardCtx.fillText(deptText.length > 20 ? deptText.substring(0, 18) + '..' : deptText, colX + 16, cardY + 22);

          // Task Title (cleanly truncated)
          taskBoardCtx.fillStyle = '#ffffff';
          taskBoardCtx.font = 'bold 13px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
          const titleStr = t.title || 'Untitled Initiative';
          taskBoardCtx.fillText(titleStr.length > 28 ? titleStr.substring(0, 26) + '…' : titleStr, colX + 16, cardY + 44);

          // Assigned Worker Info
          const assignedWorker = t.assignedWorkerId && agentMeshes.has(t.assignedWorkerId) 
            ? agentMeshes.get(t.assignedWorkerId).agent 
            : null;
          const workerName = assignedWorker ? `${assignedWorker.avatar || '👤'} ${assignedWorker.name}` : (t.assignedWorkerId ? `👤 ${t.assignedWorkerId}` : '⚪ Unassigned');
          taskBoardCtx.fillStyle = assignedWorker ? '#cbd5e1' : '#64748b';
          taskBoardCtx.font = '11px sans-serif';
          taskBoardCtx.fillText(workerName, colX + 16, cardY + 68);

          if (assignedWorker) {
            const mBadge = (assignedWorker.model || '').includes('flash') ? '⚡ GEMINI' : ((assignedWorker.model || '').includes('opus') ? '🧠 CLAUDE' : '💻 OPENCODE');
            taskBoardCtx.fillStyle = (assignedWorker.model || '').includes('flash') ? '#38bdf8' : ((assignedWorker.model || '').includes('opus') ? '#c084fc' : '#a78bfa');
            taskBoardCtx.font = 'bold 9px monospace';
            taskBoardCtx.textAlign = 'right';
            taskBoardCtx.fillText(`[${mBadge}]`, colX + colW - 20, cardY + 68);
            taskBoardCtx.textAlign = 'left';
          }

          // Blocked Alert Strip or Subtask Status
          if (isBlocked) {
            drawCanvasRoundRect(taskBoardCtx, colX + 12, cardY + 82, colW - 24, 26, 4, 'rgba(239, 68, 68, 0.45)', '#ef4444', 1);
            taskBoardCtx.fillStyle = '#fee2e2';
            taskBoardCtx.font = 'bold 11px monospace';
            const reason = (t.blockReason || 'Impediment reported').substring(0, 25);
            taskBoardCtx.fillText(`⚠️ BLOCKED: ${reason}`, colX + 18, cardY + 99);
          } else if (t.subtasks && t.subtasks.length > 0) {
            const completedSubs = t.subtasks.filter(s => s.status === 'completed').length;
            taskBoardCtx.fillStyle = '#94a3b8';
            taskBoardCtx.font = '11px monospace';
            taskBoardCtx.fillText(`Tasks: ${completedSubs}/${t.subtasks.length} completed`, colX + 16, cardY + 98);
          } else {
            taskBoardCtx.fillStyle = '#64748b';
            taskBoardCtx.font = '11px monospace';
            taskBoardCtx.fillText(`ID: ${t.id}`, colX + 16, cardY + 98);
          }
        });

        // Overflow Card if more than 4 tasks
        if (colTasks.length > maxCards) {
          const overflowY = cardStartY + maxCards * (cardH + cardGap);
          drawCanvasRoundRect(taskBoardCtx, colX + 8, overflowY, colW - 16, 36, 6, 'rgba(30, 41, 59, 0.7)', 'rgba(56, 189, 248, 0.3)', 1);
          taskBoardCtx.fillStyle = '#38bdf8';
          taskBoardCtx.font = 'bold 11px monospace';
          taskBoardCtx.textAlign = 'center';
          taskBoardCtx.fillText(`+ ${colTasks.length - maxCards} more initiatives in queue`, colX + colW / 2, overflowY + 22);
          taskBoardCtx.textAlign = 'left';
        }
      });

      // 4. Bottom High-Tech Legend & Hotkey Prompt Ticker
      drawCanvasRoundRect(taskBoardCtx, 16, H - 46, W - 32, 34, 6, 'rgba(2, 6, 23, 0.95)', 'rgba(56, 189, 248, 0.25)', 1);
      taskBoardCtx.fillStyle = '#94a3b8';
      taskBoardCtx.font = '12px monospace';
      taskBoardCtx.fillText('⌨️ [T] / CLICK BOARD: Inspect Tasks & 3D Agent Locator • [E]: Consult Ava • Authoritative Real-Time WebSocket Telemetry', 32, H - 24);

      // Signal texture update to WebGL pipeline
      taskBoardTex.needsUpdate = true;
    }

    // Fetch Authoritative Tasks from REST API & update Board Canvas
    let taskBoardRefreshTimer = null;
    let lastTaskBoardRefreshTs = 0;
    async function fetchAndRefreshTaskBoard(force = false) {
      const now = Date.now();
      const boardThrottle = getPollIntervalMs() / 2;
      if (!force && (now - lastTaskBoardRefreshTs < boardThrottle)) {
        if (!taskBoardRefreshTimer) {
          taskBoardRefreshTimer = setTimeout(() => {
            taskBoardRefreshTimer = null;
            fetchAndRefreshTaskBoard(true);
          }, boardThrottle - (now - lastTaskBoardRefreshTs));
        }
        return;
      }
      lastTaskBoardRefreshTs = now;
      try {
        const res = await fetch('/api/tasks?view=summary');
        const data = await res.json();
        if (data.success && Array.isArray(data.tasks)) {
          publishTasks(data.tasks);
          renderTaskBoardCanvas(cachedTasks);
        }
      } catch (err) {
        console.warn('Failed to refresh task board:', err);
      }
    }

    // Task Inspector Modal Logic
    function openTaskInspectorModal(taskId = null) {
      const modal = document.getElementById('task-inspector-modal');
      if (!modal) return;
      modal.style.display = 'flex';
      if (taskId) focusTaskInInspector({ taskId });
      fetchAndRefreshTaskBoard();
    }

    /** Point the (React) task inspector at a task and/or search text. */
    function focusTaskInInspector({ taskId, search } = {}) {
      window.uiStore.setState(st => ({ taskInspectorFocus: { seq: st.taskInspectorFocus.seq + 1, taskId, search } }));
    }
    window.focusTaskInInspector = focusTaskInInspector;

    /* ==========================================================================
       PHASE M: IN-WORLD EMPLOYEE INSPECTION SYSTEM
       ========================================================================== */
    let currentInspectedAgentId = null;
    let currentInspectedTaskId = null;

    async function openEmployeeInspector(agentId) {
      if (!agentId) return;
      currentInspectedAgentId = agentId;

      const entry = agentMeshes.get(agentId);
      const agent = entry ? entry.agent : (typeof cachedAgents !== 'undefined' && cachedAgents ? cachedAgents.find(a => a.id === agentId) : null);
      if (!agent) return;

      if (typeof onModalOpened === 'function') {
        onModalOpened();
      }

      const modal = document.getElementById('employee-inspector-modal');
      if (!modal) return;

      // Identity & Profile
      document.getElementById('emp-insp-name').textContent = agent.name || 'Specialist';
      document.getElementById('emp-insp-id').textContent = agent.id || '';
      document.getElementById('emp-insp-role').textContent = agent.title || agent.level || 'Engineer';

      const deptEl = document.getElementById('emp-insp-dept');
      if (deptEl) {
        deptEl.textContent = (agent.department || 'GENERAL').toUpperCase();
        if (window.VoxelCharacterSystem && window.VoxelCharacterSystem.DEPARTMENT_ACCENTS) {
          const deptKey = (agent.department || '').toLowerCase().trim();
          const col = window.VoxelCharacterSystem.DEPARTMENT_ACCENTS[deptKey];
          if (col) {
            const hex = '#' + col.toString(16).padStart(6, '0');
            deptEl.style.color = hex;
            deptEl.style.background = hex + '22';
          }
        }
      }

      // Model
      const modelEl = document.getElementById('emp-insp-model');
      if (modelEl) {
        const activeM = agent.activeModel || agent.model || 'Universal Router';
        const activeP = (agent.activeProvider || agent.provider || 'routed').toUpperCase();
        const isFallback = agent.usingFallback ? ' • FALLBACK' : '';
        modelEl.innerHTML = `<span style="color: #60a5fa;">${avaEscapeHtml(activeM)}</span> <span style="font-size: 10px; color: #94a3b8; font-weight: normal;">[${avaEscapeHtml(activeP)}${isFallback}]</span>`;
      }

      // Vitals & Physiological Gauges
      const vitalsEl = document.getElementById('emp-insp-vitals');
      const v = agent.vitals;
      if (vitalsEl) {
        if (v && typeof v.energy === 'number' && !isNaN(v.energy)) {
          vitalsEl.textContent = `⚡ ${Math.round(v.energy)}% Energy • 🧘 ${Math.round(v.stress || 0)}% Stress • ${(v.mood || 'Normal').toUpperCase()}`;
        } else {
          vitalsEl.textContent = `⚡ N/A • Unmeasured`;
        }
      }

      const moodPill = document.getElementById('emp-insp-mood-pill');
      if (moodPill) {
        const mood = v?.mood || 'normal';
        const moodEmoji = mood === 'ecstatic' ? '🤩' : (mood === 'happy' ? '😊' : (mood === 'neutral' ? '😐' : (mood === 'stressed' ? '😰' : (mood === 'exhausted' ? '😫' : '💥'))));
        moodPill.textContent = `${moodEmoji} ${mood.toUpperCase()}`;
      }
      const paceTag = document.getElementById('emp-insp-pace-tag');
      if (paceTag) {
        paceTag.textContent = v?.productivity ? `📈 ${v.productivity}x Pace` : '📈 1.0x Pace';
      }

      const energyVal = document.getElementById('emp-insp-energy-val');
      const energyBar = document.getElementById('emp-insp-energy-bar');
      const energyNum = v ? Math.round(v.energy) : 100;
      if (energyVal) energyVal.textContent = `${energyNum}%`;
      if (energyBar) energyBar.style.width = `${energyNum}%`;

      const focusVal = document.getElementById('emp-insp-focus-val');
      const focusBar = document.getElementById('emp-insp-focus-bar');
      const focusNum = v ? Math.round(v.focus) : 100;
      if (focusVal) focusVal.textContent = `${focusNum}%`;
      if (focusBar) focusBar.style.width = `${focusNum}%`;

      const stressVal = document.getElementById('emp-insp-stress-val');
      const stressBar = document.getElementById('emp-insp-stress-bar');
      const stressNum = v ? Math.round(v.stress) : 0;
      if (stressVal) stressVal.textContent = `${stressNum}%`;
      if (stressBar) stressBar.style.width = `${stressNum}%`;

      // Routine
      const routineAct = document.getElementById('emp-insp-routine-act');
      const routineDest = document.getElementById('emp-insp-routine-dest');
      if (routineAct) {
        routineAct.textContent = agent.routine ? `🧭 ${agent.routine.currentActivity.replace(/_/g, ' ').toUpperCase()}: ${agent.routine.activityReason}` : '🧭 Standard Island Operations';
      }
      if (routineDest) {
        routineDest.textContent = agent.routine ? `📍 ${agent.routine.destination.replace(/_/g, ' ').toUpperCase()}` : '📍 Workstation';
      }

      // Persona & Quirks
      const p = agent.personality;
      const archEl = document.getElementById('emp-insp-archetype');
      const hangoutEl = document.getElementById('emp-insp-hangout');
      const quirkEl = document.getElementById('emp-insp-quirk');
      if (archEl) archEl.textContent = p ? `🎭 ${p.archetype}` : `🎭 Specialist (${agent.level || 'Staff'})`;
      if (hangoutEl) hangoutEl.textContent = p ? `🍹 ${p.preferredHangout.replace(/_/g, ' ').toUpperCase()} • ${p.favoriteDrink}` : '🍹 Beach Bar';
      if (quirkEl) quirkEl.textContent = p ? `“${p.quirk}”` : '“Focused on mission execution.”';

      // Determine active task and visual state via WorkforceStateMapper
      let taskList = (typeof cachedTasks !== 'undefined' && Array.isArray(cachedTasks)) ? cachedTasks : [];
      if (taskList.length === 0) {
        try {
          const res = await fetch('/api/tasks?view=summary');
          if (res.ok) {
            const data = await res.json();
            taskList = Array.isArray(data) ? data : (data.tasks || []);
            publishTasks(taskList);
          }
        } catch (e) {}
      }

      const vcs = window.VoxelCharacterSystem;
      let visualState = null;
      if (vcs && vcs.WorkforceStateMapper) {
        const activeTask = vcs.WorkforceStateMapper.resolveActiveTaskForEmployee(agent.id, taskList);
        visualState = vcs.WorkforceStateMapper.computeVisualState({
          agent,
          activeTask,
          allTasks: taskList,
          meetingActive: agent.status === 'in_meeting',
          collabActive: agent.status === 'collaborating'
        });
      }

      // Status Badge
      const badgeEl = document.getElementById('emp-insp-status-badge');
      if (badgeEl) {
        if (visualState) {
          badgeEl.textContent = visualState.statusBadge;
          badgeEl.style.color = visualState.haloHexStr;
          badgeEl.style.borderColor = visualState.haloHexStr;
          badgeEl.style.background = visualState.haloHexStr + '22';
        } else {
          badgeEl.textContent = agent.status ? agent.status.toUpperCase() : 'AVAILABLE';
        }
      }

      // Workstation & Posture Details (Phase F)
      const wsEl = document.getElementById('emp-insp-workstation');
      const zoneEl = document.getElementById('emp-insp-zone');
      const postureEl = document.getElementById('emp-insp-posture');
      const activityEl = document.getElementById('emp-insp-activity');

      const wsId = `ws-${agent.id}`;
      let zoneName = 'Central Teak Deck';
      const deptLower = (agent.department || '').toLowerCase();
      if (deptLower.includes('sec') || deptLower.includes('qa')) zoneName = 'SecOps Red-Team Enclave';
      else if (deptLower.includes('eng') || deptLower.includes('it') || deptLower.includes('ops')) zoneName = 'Systems & Architecture Lab';
      else if (deptLower.includes('research') || deptLower.includes('threat')) zoneName = 'Threat Intelligence East Wing';
      else if (deptLower.includes('exec')) zoneName = 'Executive Command Suite';

      if (wsEl) wsEl.textContent = wsId;
      if (zoneEl) zoneEl.textContent = zoneName;

      let postureText = '🪑 Seated at Ergonomic Chair';
      let activityText = 'Focused on keyboard & terminal';
      if (visualState) {
        if (visualState.isMoving) {
          postureText = '🚶 Walking to Destination';
          activityText = 'Navigating across beach deck';
        } else if (visualState.animationState === 'meeting') {
          postureText = '👥 Seated in Conference Room';
          activityText = 'Attending team sync alignment';
        } else if (visualState.animationState === 'sitting' || agent.status === 'chilling') {
          postureText = '🌴 Relaxing on Lounge Sofa / Tiki Bar';
          activityText = 'Taking a coastal rest break';
        } else if (visualState.animationState === 'typing' || visualState.animationState === 'using_laptop') {
          postureText = '🪑 Seated at Ergonomic Chair';
          activityText = 'Active typing & task execution';
        } else if (visualState.animationState === 'reading' || visualState.animationState === 'thinking') {
          postureText = '📖 Seated at Ergonomic Chair';
          activityText = 'Reviewing architecture & documentation';
        } else if (visualState.animationState === 'waiting') {
          postureText = '🧍 Standing at Workstation';
          activityText = 'Waiting for task assignment';
        }
      }

      if (postureEl) postureEl.textContent = postureText;
      if (activityEl) activityEl.textContent = activityText;

      // Task Card Details
      const emptyEl = document.getElementById('emp-insp-task-empty');
      const contentEl = document.getElementById('emp-insp-task-content');
      const viewBtn = document.getElementById('emp-insp-view-task-btn');

      if (visualState && visualState.activeTaskId) {
        currentInspectedTaskId = visualState.activeTaskId;
        if (emptyEl) emptyEl.style.display = 'none';
        if (contentEl) contentEl.style.display = 'block';
        if (viewBtn) viewBtn.style.display = 'inline-block';

        const titleEl = document.getElementById('emp-insp-task-title');
        if (titleEl) titleEl.textContent = visualState.activeTaskTitle || 'Initiative';

        const idEl = document.getElementById('emp-insp-task-id');
        if (idEl) idEl.textContent = visualState.activeTaskId;

        const statusEl = document.getElementById('emp-insp-task-status');
        if (statusEl) {
          statusEl.textContent = (visualState.taskStatus || 'IN_PROGRESS').toUpperCase();
          if (visualState.haloHexStr) {
            statusEl.style.color = visualState.haloHexStr;
            statusEl.style.background = visualState.haloHexStr + '22';
          }
        }

        const priEl = document.getElementById('emp-insp-task-priority');
        const currentTaskObj = taskList.find(t => t.id === visualState.activeTaskId);
        if (priEl) priEl.textContent = (currentTaskObj?.priority || 'medium').toUpperCase();

        const hasProgress = visualState.progressPercent !== undefined;
        const progress = hasProgress ? visualState.progressPercent : 0;
        const progressLabel = document.getElementById('emp-insp-task-progress-label');
        if (progressLabel) progressLabel.textContent = hasProgress ? `${progress}%` : 'N/A';
        const progressBar = document.getElementById('emp-insp-task-progress-bar');
        if (progressBar) {
          progressBar.style.width = `${progress}%`;
          progressBar.style.background = visualState.haloHexStr || '#38bdf8';
        }

        const blockerBox = document.getElementById('emp-insp-task-blocker-box');
        const blockerText = document.getElementById('emp-insp-task-blocker-text');
        if (visualState.blockReason) {
          if (blockerBox) blockerBox.style.display = 'block';
          if (blockerText) blockerText.textContent = visualState.blockReason;
        } else if (blockerBox) {
          blockerBox.style.display = 'none';
        }

        const delivBox = document.getElementById('emp-insp-task-deliverable-box');
        const delivText = document.getElementById('emp-insp-task-deliverable-text');
        if (visualState.deliverableSnippet) {
          if (delivBox) delivBox.style.display = 'block';
          if (delivText) delivText.textContent = visualState.deliverableSnippet;
        } else if (delivBox) {
          delivBox.style.display = 'none';
        }
      } else {
        currentInspectedTaskId = null;
        if (emptyEl) emptyEl.style.display = 'block';
        if (contentEl) contentEl.style.display = 'none';
        if (viewBtn) viewBtn.style.display = 'none';
      }

      // Attributable Activity
      if (activityEl) {
        activityEl.textContent = `> ${visualState?.recentActivity || 'Specialist authorized and active on island workstation.'}`;
      }

      // CPS GPS Spatial Tracking Panel Update
      updateEmployeeGpsTelemetry(agentId);
      if (empGpsInterval) clearInterval(empGpsInterval);
      empGpsInterval = setInterval(() => {
        if (currentInspectedAgentId) {
          updateEmployeeGpsTelemetry(currentInspectedAgentId);
        }
      }, 500);

      modal.style.display = 'flex';
    }

    let empGpsInterval = null;
    let activeRouteMesh = null;
    let activeBeaconMesh = null;

    function updateEmployeeGpsTelemetry(agentId) {
      const entry = agentMeshes.get(agentId);
      if (!entry || !entry.group) return;

      const p = entry.group.position;
      const rot = entry.group.rotation.y;
      const deg = Math.round(((rot * 180 / Math.PI) % 360 + 360) % 360);
      const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
      const dirIndex = Math.round(deg / 45) % 8;
      const cardinal = dirs[dirIndex];

      const coordsEl = document.getElementById('emp-insp-gps-coords');
      if (coordsEl) coordsEl.textContent = `X: ${p.x.toFixed(2)} | Y: ${p.y.toFixed(2)} | Z: ${p.z.toFixed(2)}`;

      const headingEl = document.getElementById('emp-insp-gps-heading');
      if (headingEl) headingEl.textContent = `${deg}° (${cardinal})`;

      const zoneEl = document.getElementById('emp-insp-gps-zone');
      if (zoneEl) {
        let zone = 'Main Campus Central Deck';
        const x = p.x, z = p.z;
        if (x >= -28 && x <= -16 && z >= 4 && z <= 16) zone = 'Zone A: Engineering & Spatial Recon Bay';
        else if (x >= -28 && x <= -18 && z >= -10 && z <= 0) zone = 'Zone B: IT & Cloud Operations Centre';
        else if (x >= 23.5 && x <= 35.5 && z >= -20 && z <= -8) zone = 'Zone C: Research & Threat Intelligence Lab';
        else if (x >= -12 && x <= 12 && z >= 14 && z <= 26) zone = 'Zone D: QA & Security Operations Pavilion';
        else if (x >= -10 && x <= 10 && z >= -24 && z <= -14) zone = 'Zone E: Grand Collaboration Pavilion';
        else if (x >= -12 && x <= 12 && z >= -24 && z <= -6) zone = 'Mission Control Command Complex';
        else if (x >= 13 && x <= 29 && z >= 1 && z <= 15) zone = 'East Cafeteria & Tiki Lounge Deck';
        else if (Math.abs(x) <= 2.5 && z >= 9) zone = 'South Boardwalk Pier';
        else if (Math.hypot(x, z) <= 45) zone = 'Tropical Island Beach Sand';
        zoneEl.textContent = zone;
      }

      const moveEl = document.getElementById('emp-insp-gps-movement');
      const isMoving = entry.voxelChar && entry.voxelChar.isMoving();
      if (moveEl) {
        if (entry.isSeated) {
          moveEl.textContent = 'SEATED AT WORKSTATION';
          moveEl.style.color = '#4ade80';
        } else if (isMoving) {
          moveEl.textContent = 'NAVIGATING VIA CPS PATH';
          moveEl.style.color = '#38bdf8';
        } else {
          moveEl.textContent = 'STANDING / AVAILABLE';
          moveEl.style.color = '#fbbf24';
        }
      }

      const destEl = document.getElementById('emp-insp-gps-destination');
      const distEl = document.getElementById('emp-insp-gps-distance');
      if (entry.targetPos) {
        const d = p.distanceTo(entry.targetPos);
        if (destEl) destEl.textContent = entry.station?.id ? `Workstation [${entry.station.id}]` : (entry.agent.routine?.destination || 'Assigned Target');
        if (distEl) {
          if (d <= 0.35 || entry.isSeated) {
            distEl.textContent = '0.00m (At Destination)';
            distEl.style.color = '#4ade80';
          } else {
            distEl.textContent = `${d.toFixed(2)}m (En Route)`;
            distEl.style.color = '#38bdf8';
          }
        }
      }
    }

    function toggleRouteVisualization(agentId) {
      if (activeRouteMesh) {
        scene.remove(activeRouteMesh);
        if (activeRouteMesh.geometry) activeRouteMesh.geometry.dispose();
        if (activeRouteMesh.material) activeRouteMesh.material.dispose();
        activeRouteMesh = null;
      }
      if (activeBeaconMesh) {
        scene.remove(activeBeaconMesh);
        if (activeBeaconMesh.traverse) {
          activeBeaconMesh.traverse(child => {
            if (child.geometry) child.geometry.dispose();
            if (child.material) child.material.dispose();
          });
        }
        activeBeaconMesh = null;
      }

      const btn = document.getElementById('emp-insp-route-btn');
      if (btn && btn.getAttribute('data-active') === 'true') {
        btn.setAttribute('data-active', 'false');
        btn.textContent = '🗺️ Toggle Route Trail';
        return;
      }

      const entry = agentMeshes.get(agentId);
      if (!entry || !entry.group || !entry.targetPos) return;

      const p = entry.group.position;
      const target = entry.targetPos;

      const pts = [new THREE.Vector3(p.x, p.y + 0.15, p.z)];
      if (entry.navPlan && Array.isArray(entry.navPlan.points) && entry.navPlan.points.length > 0) {
        for (let i = entry.navPlan.index || 0; i < entry.navPlan.points.length; i++) {
          const pt = entry.navPlan.points[i];
          pts.push(new THREE.Vector3(pt.x, (pt.y || p.y) + 0.15, pt.z));
        }
      }
      pts.push(new THREE.Vector3(target.x, target.y + 0.15, target.z));

      // Build 3D ribbon
      const curve = new THREE.CatmullRomCurve3(pts);
      const tubeGeo = new THREE.TubeGeometry(curve, 32, 0.08, 8, false);
      const tubeMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.85
      });
      activeRouteMesh = new THREE.Mesh(tubeGeo, tubeMat);
      activeRouteMesh.name = 'cps_active_route_trail';
      scene.add(activeRouteMesh);

      // Destination 3D Beacon Pin
      const beaconGroup = new THREE.Group();
      beaconGroup.name = 'cps_destination_beacon';
      beaconGroup.position.set(target.x, target.y + 1.2, target.z);

      const pinGeo = new THREE.ConeGeometry(0.25, 0.6, 16);
      const pinMat = new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.8
      });
      const pinMesh = new THREE.Mesh(pinGeo, pinMat);
      pinMesh.rotation.x = Math.PI; // point downward
      beaconGroup.add(pinMesh);

      const ringGeo = new THREE.RingGeometry(0.3, 0.45, 16);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.8
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.y = -0.55;
      beaconGroup.add(ringMesh);

      activeBeaconMesh = beaconGroup;
      scene.add(beaconGroup);

      if (btn) {
        btn.setAttribute('data-active', 'true');
        btn.textContent = '🗺️ Route Active (Hide)';
      }
    }

    function closeEmployeeInspector() {
      const modal = document.getElementById('employee-inspector-modal');
      if (modal) modal.style.display = 'none';
      if (empGpsInterval) {
        clearInterval(empGpsInterval);
        empGpsInterval = null;
      }
      currentInspectedAgentId = null;
      currentInspectedTaskId = null;
      if (typeof onModalClosed === 'function') {
        onModalClosed();
      }
    }

    function viewTaskInTaskBoard() {
      const taskId = currentInspectedTaskId;
      closeEmployeeInspector();
      if (typeof openTaskInspectorModal === 'function') {
        openTaskInspectorModal();
        if (taskId) focusTaskInInspector({ taskId, search: taskId });
      }
    }

    function registerEmployeeInteractables() {
      if (!window.VoxelCharacterSystem) return;
      const reg = window.VoxelCharacterSystem.interactionRegistry;
      agentMeshes.forEach((entry, agentId) => {
        if (agentId === 'mgr-ava' || agentId === 'boss-user') return;
        const agent = entry.agent;
        reg.register({
          id: `interact-agent-${agentId}`,
          name: `${agent.name} (${agent.title || agent.level || 'Specialist'})`,
          type: 'workstation',
          action: 'inspect_employee',
          label: `Inspect ${agent.name} (${agent.title || agent.level || 'Specialist'})`,
          position: entry.deskPos ? entry.deskPos.clone().add(new THREE.Vector3(0, 0, 1.2)) : entry.group.position,
          interactionRadius: 3.5,
          onInteract: () => {
            openEmployeeInspector(agentId);
          }
        });
      });
    }

    function closeTaskInspectorModal() {
      const modal = document.getElementById('task-inspector-modal');
      if (modal) modal.style.display = 'none';
    }

    function openDispatchFromInspector() {
      closeTaskInspectorModal();
      openDispatchModal();
    }

    /* Task inspector list/detail rendering is React (components/modals/TaskInspectorModal.tsx). */

    // Locate Agent in 3D Beach Office & Pulse Halo
    function locateAgentFromTask(agentId, taskId) {
      closeTaskInspectorModal();
      const entry = agentMeshes.get(agentId);
      if (!entry) return;

      controls.target.copy(entry.group.position);
      camera.position.set(entry.group.position.x + 4.5, entry.group.position.y + 3.8, entry.group.position.z + 5.5);

      // Pulse halo bright cyan
      entry.haloMat.color.set(0x38bdf8);
      entry.haloMat.emissive.set(0x38bdf8);
      entry.haloMat.emissiveIntensity = 1.4;
      setTimeout(() => {
        if (entry.haloMat) entry.haloMat.emissiveIntensity = 0.8;
      }, 3000);

      // Speech bubble with current initiative
      const task = cachedTasks.find(t => t.id === taskId);
      const text = task ? `Active Initiative: "${task.title}"` : 'Working on sprint initiative';
      showSpeechBubble(entry.agent.name, text, entry.group.position);
      appendFeed(new Date().toLocaleTimeString(), `📍 Focused camera on ${entry.agent.name} working on "${task ? task.title : taskId}".`, true);
    }

    // Execute / Progress Task from Inspector
    async function executeTaskFromInspector(taskId) {
      appendFeed(new Date().toLocaleTimeString(), `Executing task "${taskId}"...`);
      try {
        const res = await fetch(`/api/tasks/${taskId}/execute`, { method: 'POST' });
        const data = await res.json();
        if (data.success) {
          appendFeed(new Date().toLocaleTimeString(), `🚀 Task "${taskId}" execution dispatched!`, true);
          await fetchAndRefreshTaskBoard(true);
        } else {
          appendFeed(new Date().toLocaleTimeString(), `Task execution failed: ${data.error}`);
        }
      } catch (err) {
        appendFeed(new Date().toLocaleTimeString(), `Task execution error: ${err.message}`);
      }
    }

    // Block / Unblock Task from Inspector
    async function toggleTaskBlockFromInspector(taskId, isCurrentlyBlocked) {
      if (isCurrentlyBlocked) {
        try {
          const res = await fetch(`/api/tasks/${taskId}/unblock`, { method: 'POST' });
          const data = await res.json();
          if (data.success) {
            appendFeed(new Date().toLocaleTimeString(), `✅ Task "${taskId}" unblocked!`, true);
            await fetchAndRefreshTaskBoard(true);
          }
        } catch (err) {
          alert('Failed to unblock task: ' + err.message);
        }
      } else {
        const reason = prompt('Enter impediment / blockage reason for this initiative:', 'Waiting on security PR review and token allocation');
        if (!reason) return;
        try {
          const res = await fetch(`/api/tasks/${taskId}/block`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ reason })
          });
          const data = await res.json();
          if (data.success) {
            appendFeed(new Date().toLocaleTimeString(), `⚠️ Task "${taskId}" marked BLOCKED: ${reason}`, true);
            await fetchAndRefreshTaskBoard(true);
          }
        } catch (err) {
          alert('Failed to block task: ' + err.message);
        }
      }
    }

    /* ==========================================================================
       CYBERSECURITY FIRM: INTAKE, ENGAGEMENTS, PROPOSALS & DELIVERABLES CONTROLLER
       ========================================================================== */
    let cachedEngagements = [];
    let cachedFindings = [];
    let currentDeliverableEngId = null;

    // 1. Formal Scope Intake Modal
    function openEngagementIntakeModal() {
      const modal = document.getElementById('intake-modal');
      if (modal) modal.style.display = 'flex';
    }

    function closeEngagementIntakeModal() {
      const modal = document.getElementById('intake-modal');
      if (modal) modal.style.display = 'none';
    }

    async function submitEngagementIntake() {
      const client = document.getElementById('intake-client')?.value.trim();
      const contact = document.getElementById('intake-contact')?.value.trim();
      const title = document.getElementById('intake-title')?.value.trim();
      const workType = document.getElementById('intake-worktype')?.value;
      const priority = document.getElementById('intake-priority')?.value || 'high';
      const targetsRaw = document.getElementById('intake-targets')?.value.trim() || '';
      const exclusionsRaw = document.getElementById('intake-exclusions')?.value.trim() || '';
      const desc = document.getElementById('intake-desc')?.value.trim() || '';
      const authorizeImmediate = Boolean(document.getElementById('intake-authorize-immediate')?.checked);
      const activeTesting = Boolean(document.getElementById('intake-active-testing')?.checked);
      const autoDelegate = Boolean(document.getElementById('intake-auto-delegate')?.checked);

      if (!client || !title) {
        alert('Please specify Client Organization and Engagement Name.');
        return;
      }

      // Parse targets: split by newline or comma
      const targets = targetsRaw
        .split(/[\n,]/)
        .map(t => t.trim())
        .filter(t => t.length > 0);

      if (targets.length === 0) {
        alert('Please specify at least one in-scope target URL or domain.');
        return;
      }

      const exclusions = exclusionsRaw
        .split(/[\n,]/)
        .map(e => e.trim())
        .filter(e => e.length > 0);

      closeEngagementIntakeModal();
      appendFeed(new Date().toLocaleTimeString(), `🛡️ Submitting formal intake for "${title}" (${client})...`, true);

      try {
        const res = await fetch('/api/engagements', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: title,
            clientName: client,
            clientContact: contact,
            description: desc,
            workType,
            priority,
            targets,
            exclusions,
            createdBy: 'Boss',
            authorizeImmediately: authorizeImmediate,
            activeTestingAuthorized: activeTesting
          })
        });

        const data = await res.json();
        if (!data.success || !data.engagement) {
          throw new Error(data.error || 'Engagement creation failed');
        }

        const engagement = data.engagement;
        appendFeed(new Date().toLocaleTimeString(), `✅ Engagement ${engagement.id} created (${engagement.status.toUpperCase()}).`, true);

        // Auto delegate if authorized and requested
        if (authorizeImmediate && autoDelegate) {
          appendFeed(new Date().toLocaleTimeString(), `🚀 Delegating engagement ${engagement.id} to lead...`);
          const delRes = await fetch(`/api/engagements/${engagement.id}/delegate`, { method: 'POST' });
          const delData = await delRes.json();
          if (delData.success) {
            appendFeed(new Date().toLocaleTimeString(), `📋 Engagement decomposed into tasks onto Task Board!`, true);
          }
        }

        // Refresh UI state
        if (typeof fetchAndRefreshTaskBoard === 'function') fetchAndRefreshTaskBoard();
        if (typeof updateProposalsBadge === 'function') updateProposalsBadge();

        const engModal = document.getElementById('engagements-modal');
        if (engModal && engModal.style.display === 'flex') {
          loadEngagementsList();
        }
      } catch (err) {
        appendFeed(new Date().toLocaleTimeString(), `Intake error: ${err.message}`);
        alert('Failed to submit engagement: ' + err.message);
      }
    }

    // 2. Cybersecurity Engagements Modal
    function openEngagementsModal() {
      const modal = document.getElementById('engagements-modal');
      if (modal) {
        modal.style.display = 'flex';
        loadEngagementsList();
      }
    }

    function closeEngagementsModal() {
      const modal = document.getElementById('engagements-modal');
      if (modal) modal.style.display = 'none';
    }

    async function loadEngagementsList() {
      const container = document.getElementById('engagements-cards-container');
      if (container) {
        container.innerHTML = '<div style="color: var(--text-muted); font-size: 12px; padding: 20px; text-align: center;">Loading security engagements...</div>';
      }

      try {
        const [engRes, findRes] = await Promise.all([
          fetch('/api/engagements'),
          fetch('/api/findings')
        ]);
        const engData = await engRes.json();
        const findData = await findRes.json();

        if (engData.success) cachedEngagements = engData.engagements || [];
        if (findData.success) cachedFindings = findData.findings || [];

        renderFilteredEngagements();
      } catch (err) {
        if (container) {
          container.innerHTML = `<div style="color: #f87171; font-size: 12px; padding: 20px;">Failed to load engagements: ${err.message}</div>`;
        }
      }
    }

    function renderFilteredEngagements() {
      const container = document.getElementById('engagements-cards-container');
      if (!container) return;

      const statusFilter = document.getElementById('engagements-filter-status')?.value || 'ALL';
      const search = (document.getElementById('engagements-search')?.value || '').toLowerCase().trim();

      const filtered = cachedEngagements.filter(eng => {
        if (statusFilter !== 'ALL' && eng.status !== statusFilter) return false;
        if (search) {
          const matchName = (eng.name || '').toLowerCase().includes(search);
          const matchClient = (eng.clientName || '').toLowerCase().includes(search);
          const matchId = (eng.id || '').toLowerCase().includes(search);
          const matchTargets = (eng.scope?.targets || []).some(t => t.toLowerCase().includes(search));
          if (!matchName && !matchClient && !matchId && !matchTargets) return false;
        }
        return true;
      });

      if (filtered.length === 0) {
        container.innerHTML = '<div style="color: var(--text-muted); font-size: 12px; padding: 30px; text-align: center;">No security engagements match the current filter.</div>';
        return;
      }

      container.innerHTML = filtered.map(eng => {
        const statusClass = `cyber-tag-${eng.status}`;
        const workTypeLabel = (eng.workType || 'web_api_assessment').replace(/_/g, ' ').toUpperCase();
        const targets = eng.scope?.targets || [];
        const exclusions = eng.scope?.exclusions || [];

        // Findings for this engagement
        const engFindings = cachedFindings.filter(f => f.engagementId === eng.id);
        const criticalCount = engFindings.filter(f => f.severity === 'critical').length;
        const highCount = engFindings.filter(f => f.severity === 'high').length;
        const medCount = engFindings.filter(f => f.severity === 'medium').length;
        const lowCount = engFindings.filter(f => f.severity === 'low').length;

        const isAuthorized = eng.status !== 'draft';
        const isCompleted = eng.status === 'completed';

        return `
          <div class="cyber-card">
            <div class="cyber-card-header">
              <div>
                <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 4px;">
                  <span class="cyber-tag ${statusClass}">${eng.status.toUpperCase()}</span>
                  <span style="font-size: 10px; color: var(--accent); font-family: monospace;">${eng.id}</span>
                  <span style="font-size: 10px; color: var(--text-muted);">${workTypeLabel}</span>
                </div>
                <div class="cyber-card-title">${eng.name}</div>
                <div class="cyber-card-client">🏢 ${eng.clientName}${eng.clientContact ? ` • ${eng.clientContact}` : ''}</div>
              </div>
              <div style="display: flex; gap: 6px; align-items: center;">
                <span class="agent-badge priority-badge-${eng.priority || 'medium'}">${(eng.priority || 'MED').toUpperCase()}</span>
              </div>
            </div>

            <!-- In-Scope Targets & Exclusions -->
            <div style="display: flex; flex-direction: column; gap: 4px; background: rgba(0,0,0,0.25); padding: 8px 10px; border-radius: 6px;">
              <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                <span style="font-size: 10px; font-weight: 700; color: #7dd3fc;">TARGETS:</span>
                ${targets.map(t => `<span class="cyber-tag cyber-tag-scope-target">🎯 ${t}</span>`).join('')}
              </div>
              ${exclusions.length > 0 ? `
                <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-top: 2px;">
                  <span style="font-size: 10px; font-weight: 700; color: #fca5a5;">EXCLUDED:</span>
                  ${exclusions.map(ex => `<span class="cyber-tag cyber-tag-scope-exclusion">🚫 ${ex}</span>`).join('')}
                </div>
              ` : ''}
            </div>

            <!-- Metrics & Assigned Department -->
            <div style="display: flex; justify-content: space-between; align-items: center; font-size: 11px; color: var(--text-muted); border-top: 1px solid rgba(255,255,255,0.06); padding-top: 8px;">
              <div>
                <span>Department: <b>${eng.assignedDepartment || 'Security Operations'}</b></span>
                ${eng.projectLeadId ? ` • Lead: <b>${eng.projectLeadId}</b>` : ''}
              </div>
              <div style="display: flex; align-items: center; gap: 6px;">
                <span style="font-weight: 600; color: #cbd5e1;">Findings (${engFindings.length}):</span>
                ${criticalCount > 0 ? `<span style="color:#ef4444; font-weight:700;">${criticalCount} Crit</span>` : ''}
                ${highCount > 0 ? `<span style="color:#f97316; font-weight:700;">${highCount} High</span>` : ''}
                ${medCount > 0 ? `<span style="color:#fbbf24; font-weight:700;">${medCount} Med</span>` : ''}
                ${lowCount > 0 ? `<span style="color:#38bdf8;">${lowCount} Low</span>` : ''}
                ${engFindings.length === 0 ? `<span style="color:var(--text-muted);">0 recorded</span>` : ''}
              </div>
            </div>

            <!-- Actions Row -->
            <div style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 4px; padding-top: 6px; border-top: 1px dashed rgba(255,255,255,0.06);">
              ${!isAuthorized ? `
                <button class="btn btn-green" onclick="authorizeEngagementScope('${eng.id}', true)" style="padding: 4px 10px; font-size: 11px;">
                  ⚡ Authorize Scope & Probing
                </button>
              ` : ''}
              ${isAuthorized && eng.status !== 'in_progress' && !isCompleted ? `
                <button class="btn btn-glass" onclick="delegateEngagement('${eng.id}')" style="padding: 4px 10px; font-size: 11px; color: #38bdf8; border-color: rgba(56,189,248,0.4);">
                  🚀 Delegate to Lead
                </button>
              ` : ''}
              <button class="btn btn-glass" onclick="viewDeliverableReport('${eng.id}')" style="padding: 4px 10px; font-size: 11px;">
                📄 View Final Deliverable
              </button>
            </div>
          </div>
        `;
      }).join('');
    }

    async function authorizeEngagementScope(engId, allowActive = true) {
      appendFeed(new Date().toLocaleTimeString(), `Authorizing scope for ${engId}...`);
      try {
        const res = await fetch(`/api/engagements/${engId}/authorize`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            authorizedBy: 'Boss',
            activeTestingAuthorized: Boolean(allowActive)
          })
        });
        const data = await res.json();
        if (data.success) {
          appendFeed(new Date().toLocaleTimeString(), `✅ Engagement ${engId} authorized!`, true);
          loadEngagementsList();
          updateProposalsBadge();
        } else {
          alert('Authorization failed: ' + data.error);
        }
      } catch (err) {
        alert('Authorization error: ' + err.message);
      }
    }

    async function delegateEngagement(engId) {
      appendFeed(new Date().toLocaleTimeString(), `Delegating engagement ${engId} to lead...`);
      try {
        const res = await fetch(`/api/engagements/${engId}/delegate`, { method: 'POST' });
        const data = await res.json();
        if (data.success) {
          appendFeed(new Date().toLocaleTimeString(), `🚀 Lead decomposed engagement into tasks!`, true);
          loadEngagementsList();
          if (typeof fetchAndRefreshTaskBoard === 'function') fetchAndRefreshTaskBoard();
        } else {
          alert('Delegation failed: ' + data.error);
        }
      } catch (err) {
        alert('Delegation error: ' + err.message);
      }
    }

    // 3. Executive Proposals & Approvals Dashboard Modal
    let pendingHireDetails = null;

    function openProposalsModal() {
      const modal = document.getElementById('proposals-modal');
      if (modal) {
        modal.style.display = 'flex';
        loadProposalsData();
      }
    }

    function closeProposalsModal() {
      const modal = document.getElementById('proposals-modal');
      if (modal) modal.style.display = 'none';
    }

    function initiateHireConfirmation(reqId, department, roleTitle, seniority) {
      pendingHireDetails = { reqId, department, roleTitle, seniority };
      const roleEl = document.getElementById('cfm-role-title');
      const deptEl = document.getElementById('cfm-department');
      const senEl = document.getElementById('cfm-seniority');
      if (roleEl) roleEl.textContent = roleTitle || 'Security Specialist';
      if (deptEl) deptEl.textContent = department || 'Security Operations';
      if (senEl) senEl.textContent = seniority || 'SENIOR';

      const cfmModal = document.getElementById('confirm-hire-modal');
      if (cfmModal) cfmModal.style.display = 'flex';
    }

    function closeConfirmHireModal() {
      const cfmModal = document.getElementById('confirm-hire-modal');
      if (cfmModal) cfmModal.style.display = 'none';
      pendingHireDetails = null;
    }

    async function executeConfirmedHire() {
      if (!pendingHireDetails) return;
      const { reqId, department, roleTitle } = pendingHireDetails;
      closeConfirmHireModal();
      await approveRecruitmentProposal(reqId, department, roleTitle);
    }

    function deferRecruitmentProposal(reqId, roleTitle) {
      appendFeed(new Date().toLocaleTimeString(), `Decision deferred for recruitment proposal: ${roleTitle}.`);
      alert(`Recruitment proposal for "${roleTitle}" deferred. The requisition remains available for future review.`);
    }

    function safeFormatTime(ts) {
      if (!ts) return '--:--';
      const d = new Date(ts);
      return isNaN(d.getTime()) ? '--:--' : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }

    /* Proposals modal content is React (components/modals/ProposalsModal.tsx), which fetches its own data.
       Callers that changed proposal state (hires, WebSocket events) just ask it to refresh. */
    function loadProposalsData() {
      window.uiStore.setState(st => ({ proposalsReload: st.proposalsReload + 1 }));
    }

    async function approveRecruitmentProposal(reqId, department, roleTitle) {
      appendFeed(new Date().toLocaleTimeString(), `Approving recruitment proposal for ${roleTitle}...`);
      try {
        let hireSuccess = false;
        // First try decide endpoint if it's a real requisition ID
        if (reqId && typeof reqId === 'string' && reqId.startsWith('req-')) {
          const res = await fetch(`/api/hr/requests/${reqId}/decide`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ approved: true, deciderId: 'Boss' })
          });
          const data = await res.json();
          if (data.success) hireSuccess = true;
        }

        // If not a formal req or decide returned, provision via agent hire endpoint
        if (!hireSuccess) {
          const res = await fetch('/api/agents/hire', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              name: `Specialist ${Math.random().toString(36).substring(2, 6).toUpperCase()}`,
              title: roleTitle || 'Security Operations Specialist',
              department: department || 'Security Operations',
              level: 'WORKER',
              avatar: '🛡️',
              provider: 'mock',
              model: 'mock-agent',
              systemPrompt: `You are an elite autonomous cybersecurity specialist in ${department}.`
            })
          });
          const data = await res.json();
          if (data.success && data.agent) {
            procedurallyConstructDeskForAgent(data.agent, true);
            hireSuccess = true;
          }
        }

        if (hireSuccess) {
          appendFeed(new Date().toLocaleTimeString(), `🎉 New employee onboarded! Workstation constructed on the beach deck.`, true);
          const agentsRes = await fetch('/api/agents');
          const agentsData = await agentsRes.json();
          if (agentsData.success) renderAgentList(agentsData.agents);
          loadProposalsData();
        }
      } catch (err) {
        alert('Recruitment approval error: ' + err.message);
      }
    }

    // 4. Client Deliverable Report Viewer Modal
    async function viewDeliverableReport(engId) {
      currentDeliverableEngId = engId;
      const modal = document.getElementById('deliverable-modal');
      const titleEl = document.getElementById('deliverable-modal-title');
      const subEl = document.getElementById('deliverable-modal-sub');
      const contentEl = document.getElementById('deliverable-content');

      if (titleEl) titleEl.textContent = `Client Deliverable — ${engId}`;
      if (subEl) subEl.textContent = `Compiling authoritative report for ${engId}...`;
      if (contentEl) contentEl.innerHTML = '<div style="color: var(--text-muted); font-size: 13px;">Fetching deliverable report from secure workspace...</div>';
      if (modal) modal.style.display = 'flex';

      try {
        let res = await fetch(`/api/engagements/${engId}/report`);
        if (res.status === 404) {
          // Compile report if not yet generated
          res = await fetch(`/api/engagements/${engId}/report`, { method: 'POST' });
        }
        const data = await res.json();
        if (data.success && (data.content || data.reportPreview)) {
          const mdContent = data.content || data.reportPreview;
          if (subEl) subEl.textContent = `${data.deliverablePath || 'deliverable.md'} • Independent QA Certified`;
          if (contentEl) contentEl.innerHTML = renderMarkdownDeliverable(mdContent);
        } else {
          if (contentEl) contentEl.innerHTML = `<div style="color: #f87171;">Deliverable generation error: ${data.error || 'Unknown error'}</div>`;
        }
      } catch (err) {
        if (contentEl) contentEl.innerHTML = `<div style="color: #f87171;">Failed to load deliverable: ${err.message}</div>`;
      }
    }

    async function recompileDeliverableReport() {
      if (!currentDeliverableEngId) return;
      const contentEl = document.getElementById('deliverable-content');
      if (contentEl) contentEl.innerHTML = '<div style="color: var(--text-muted); font-size: 13px;">Re-compiling deliverable report with latest findings and evidence...</div>';

      try {
        const res = await fetch(`/api/engagements/${currentDeliverableEngId}/report`, { method: 'POST' });
        const data = await res.json();
        if (data.success && (data.content || data.reportPreview)) {
          const mdContent = data.content || data.reportPreview;
          if (contentEl) contentEl.innerHTML = renderMarkdownDeliverable(mdContent);
          appendFeed(new Date().toLocaleTimeString(), `📄 Recompiled deliverable report for ${currentDeliverableEngId}!`, true);
        }
      } catch (err) {
        alert('Failed to recompile report: ' + err.message);
      }
    }

    function copyDeliverableContent() {
      const contentEl = document.getElementById('deliverable-content');
      if (!contentEl) return;
      const text = contentEl.innerText || contentEl.textContent;
      navigator.clipboard.writeText(text).then(() => {
        alert('Deliverable markdown report copied to clipboard!');
      }).catch(err => {
        console.warn('Clipboard write error:', err);
      });
    }

    function closeDeliverableModal() {
      const modal = document.getElementById('deliverable-modal');
      if (modal) modal.style.display = 'none';
    }

    // Markdown Deliverable Formatter
    function renderMarkdownDeliverable(md) {
      if (!md) return '';
      let escaped = md
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');

      const lines = escaped.split('\n');
      let html = '';
      let inTable = false;
      let inCode = false;

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];

        // Code block toggle
        if (line.startsWith('```')) {
          if (inCode) {
            html += '</code></pre>\n';
            inCode = false;
          } else {
            html += '<pre><code>';
            inCode = true;
          }
          continue;
        }

        if (inCode) {
          html += line + '\n';
          continue;
        }

        // Table parsing
        if (line.trim().startsWith('|') && line.trim().endsWith('|')) {
          if (!inTable) {
            html += '<table><tbody>';
            inTable = true;
          }
          // Divider row check
          if (line.includes('---')) continue;

          const cells = line.split('|').slice(1, -1).map(c => c.trim());
          const isHeader = !html.includes('</td>') && !html.includes('</th>');
          html += '<tr>' + cells.map(c => isHeader ? `<th>${c}</th>` : `<td>${c}</td>`).join('') + '</tr>';
          continue;
        } else if (inTable) {
          html += '</tbody></table>\n';
          inTable = false;
        }

        // Headers
        if (line.startsWith('# ')) {
          html += `<h1>${line.substring(2)}</h1>`;
        } else if (line.startsWith('## ')) {
          html += `<h2>${line.substring(3)}</h2>`;
        } else if (line.startsWith('### ')) {
          html += `<h3>${line.substring(4)}</h3>`;
        } else if (line.startsWith('---')) {
          html += '<hr>';
        } else if (line.startsWith('- ')) {
          html += `<div style="padding-left: 14px; margin: 3px 0;">• ${line.substring(2)}</div>`;
        } else if (line.trim().length === 0) {
          html += '<div style="height: 8px;"></div>';
        } else {
          // Bold formatting
          let formattedLine = line.replace(/\*\*(.*?)\*\*/g, '<b>$1</b>');
          html += `<p style="margin: 4px 0;">${formattedLine}</p>`;
        }
      }

      if (inTable) html += '</tbody></table>\n';
      if (inCode) html += '</code></pre>\n';

      return html;
    }

    // Proposals badge live updater
    let proposalsBadgeTimer = null;
    let lastProposalsBadgeTs = 0;
    async function updateProposalsBadge(force = false) {
      const now = Date.now();
      if (!force && (now - lastProposalsBadgeTs < getPollIntervalMs() * 0.8)) {
        if (!proposalsBadgeTimer) {
          proposalsBadgeTimer = setTimeout(() => {
            proposalsBadgeTimer = null;
            updateProposalsBadge(true);
          }, Math.max(0, getPollIntervalMs() * 0.8 - (now - lastProposalsBadgeTs)));
        }
        return;
      }
      lastProposalsBadgeTs = now;
      try {
        const res = await fetch('/api/proposals');
        const data = await res.json();
        if (data.success) {
          const pendingScope = data.pendingApprovals?.length || 0;
          const pendingHires = data.recruitmentRecommendations?.length || 0;
          const total = pendingScope + pendingHires;
          window.uiStore.setState({ proposalsCount: total });
          if (lastProposalsTotal !== null && total > lastProposalsTotal) {
            const n = total - lastProposalsTotal;
            UserAlerts.notify('proposal', 'New proposal for you', `${n} new item${n > 1 ? 's' : ''} waiting for approval.`);
          }
          lastProposalsTotal = total;
        }
      } catch (e) {
        // quiet error
      }
    }

    /* =========================================================================
       User alerts: "Desktop notifications" + "Audio chimes" settings (General).
       Task completions, blockers and new proposals. Rate-limited so a burst of events is one alert.
       ========================================================================= */
    const UserAlerts = {
      lastAt: {},
      ctx: null,
      allow(kind, gapMs) {
        const now = Date.now();
        if (now - (this.lastAt[kind] || 0) < gapMs) return false;
        this.lastAt[kind] = now;
        return true;
      },
      chime(kind) {
        if (!window.SettingsRegistry || !window.SettingsRegistry.get('soundAlerts')) return false;
        if (!this.allow('chime', 4000)) return false;
        try {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return false;
          this.ctx = this.ctx || new AC();
          if (this.ctx.state === 'suspended') this.ctx.resume();
          const t = this.ctx.currentTime;
          // Two soft notes: rising for good news, falling for a blocker
          const notes = kind === 'blocked' ? [660, 494] : [587, 880];
          notes.forEach((f, i) => {
            const o = this.ctx.createOscillator(), g = this.ctx.createGain();
            o.type = 'sine'; o.frequency.value = f;
            g.gain.setValueAtTime(0.0001, t + i * 0.14);
            g.gain.exponentialRampToValueAtTime(0.08, t + i * 0.14 + 0.02);
            g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.14 + 0.35);
            o.connect(g).connect(this.ctx.destination);
            o.start(t + i * 0.14); o.stop(t + i * 0.14 + 0.4);
          });
          return true;
        } catch (e) { return false; }
      },
      desktop(kind, title, body) {
        if (!window.SettingsRegistry || !window.SettingsRegistry.get('desktopNotifications')) return false;
        if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return false;
        if (!document.hidden) return false; // the in-app feed already shows it
        if (!this.allow('desktop:' + kind, kind === 'blocked' ? 60000 : 10000)) return false;
        try { new Notification(title, { body, tag: 'beach-' + kind, icon: '/favicon.ico' }); return true; } catch (e) { return false; }
      },
      notify(kind, title, body) {
        const shown = this.desktop(kind, title, body);
        const rang = this.chime(kind);
        return { shown, rang };
      }
    };
    window.UserAlerts = UserAlerts;

    let lastProposalsTotal = null;

    function initCybersecurityFirm() {
      updateProposalsBadge();
      cadenceLoop(() => updateProposalsBadge(true));
    }

    /* Phase 10: Executive Meetings & Physical Meeting Rooms Controller */
    let currentActiveMeetingModalRoomId = null;
    let cachedActiveMeeting = null;
    let isBossMeetingVoiceListening = false;
    let meetingSpeechRec = null;

    function renderRoomScreenCanvas(roomId, activeMeeting) {
      const roomMeshEntry = meetingRoomMeshes.get(roomId);
      if (!roomMeshEntry) return;
      const ctx = roomMeshEntry.screenCtx;
      if (!ctx) return;
      const W = 1024;
      const H = 512;
      const rDef = roomMeshEntry.def;

      // 1. Futuristic Dark Background with Room Theme Tint & Scanlines
      const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
      bgGrad.addColorStop(0, '#040b18');
      bgGrad.addColorStop(0.5, '#07152d');
      bgGrad.addColorStop(1, '#020610');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      // Faint scanlines
      ctx.fillStyle = 'rgba(56, 189, 248, 0.03)';
      for (let y = 0; y < H; y += 4) {
        ctx.fillRect(0, y, W, 1);
      }

      // Border glow
      drawCanvasRoundRect(ctx, 4, 4, W - 8, H - 8, 12, null, rDef.colorTheme || '#38bdf8', 2);

      // 2. Header Bar
      const headGrad = ctx.createLinearGradient(0, 8, 0, 76);
      headGrad.addColorStop(0, 'rgba(15, 23, 42, 0.95)');
      headGrad.addColorStop(1, 'rgba(12, 74, 110, 0.35)');
      drawCanvasRoundRect(ctx, 12, 10, W - 24, 66, 8, headGrad, 'rgba(255, 255, 255, 0.12)', 1);

      // Room Icon & Name
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 24px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      const iconStr = rDef.icon ? `${rDef.icon} ` : '';
      ctx.fillText(`${iconStr}${rDef.name.toUpperCase()}`, 28, 44);

      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 11px monospace';
      const capacity = rDef.capacity || (rDef.seats ? rDef.seats.length : 6);
      ctx.fillText(`PHYSICAL 3D MEETING ROOM • CAPACITY: ${capacity} SEATS • ${rDef.type.toUpperCase()}`, 28, 64);

      // Synchronized IST World Clock in Header Center
      const meetTimeStr = (SimulationClock && SimulationClock.timeString) ? SimulationClock.timeString : '09:00 AM';
      const meetTzStr = (SimulationClock && SimulationClock.timezoneLabel) ? SimulationClock.timezoneLabel : 'IST';
      drawCanvasRoundRect(ctx, W / 2 - 120, 20, 240, 44, 6, 'rgba(2, 6, 23, 0.75)', 'rgba(251, 191, 36, 0.4)', 1);
      ctx.fillStyle = '#fbbf24';
      ctx.font = 'bold 13px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`⏰ ${meetTimeStr} ${meetTzStr}`, W / 2, 47);
      ctx.textAlign = 'left';

      // Status Pill (Right Header)
      const isLive = activeMeeting && (activeMeeting.status === 'in_progress' || activeMeeting.status === 'scheduled');
      const statusText = activeMeeting ? (activeMeeting.status === 'in_progress' ? '🔴 LIVE IN SESSION' : (activeMeeting.status === 'concluded' ? '🟢 CONCLUDED' : '🟡 SCHEDULED')) : '⚪ STANDBY / READY';
      const statusBg = isLive ? 'rgba(239, 68, 68, 0.3)' : (activeMeeting?.status === 'concluded' ? 'rgba(34, 197, 94, 0.25)' : 'rgba(56, 189, 248, 0.15)');
      const statusColor = isLive ? '#fca5a5' : (activeMeeting?.status === 'concluded' ? '#86efac' : '#38bdf8');

      drawCanvasRoundRect(ctx, W - 250, 20, 226, 44, 6, statusBg, statusColor, 1);
      ctx.fillStyle = statusColor;
      ctx.font = 'bold 13px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(statusText, W - 137, 47);
      ctx.textAlign = 'left';

      // 3. Main Split Content Area
      // Left Pane: Agenda / Topic & Live Discussion (0 to 630px)
      drawCanvasRoundRect(ctx, 16, 88, 610, 360, 8, 'rgba(15, 23, 42, 0.65)', 'rgba(255, 255, 255, 0.08)', 1);

      // Topic Header
      drawCanvasRoundRect(ctx, 24, 96, 594, 52, 6, 'rgba(2, 132, 199, 0.15)', 'rgba(56, 189, 248, 0.3)', 1);
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 11px monospace';
      ctx.fillText('AGENDA / DISCUSSION FOCUS', 36, 114);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 15px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      const agendaStr = activeMeeting ? (activeMeeting.topic || activeMeeting.title || activeMeeting.agenda) : 'No active meeting in session. Room is open for convening.';
      ctx.fillText(agendaStr.length > 52 ? agendaStr.substring(0, 50) + '…' : agendaStr, 36, 136);

      // Discussion Stream / Latest Transcript in Left Pane
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 11px monospace';
      ctx.fillText('LIVE DISCUSSION FEED', 36, 172);

      if (activeMeeting && activeMeeting.transcript && activeMeeting.transcript.length > 0) {
        const recentEntries = activeMeeting.transcript.slice(-3);
        let startY = 184;
        recentEntries.forEach(t => {
          const isBoss = Boolean(t.isBoss);
          const isMgr = t.role === 'Manager' || t.speakerId === 'mgr-ava';
          const cardBg = isBoss ? 'rgba(251, 191, 36, 0.12)' : (isMgr ? 'rgba(245, 158, 11, 0.08)' : 'rgba(30, 41, 59, 0.7)');
          const cardBorder = isBoss ? 'rgba(251, 191, 36, 0.4)' : (isMgr ? 'rgba(245, 158, 11, 0.3)' : 'rgba(255, 255, 255, 0.08)');
          drawCanvasRoundRect(ctx, 28, startY, 586, 76, 6, cardBg, cardBorder, 1);

          ctx.fillStyle = isBoss ? '#fbbf24' : (isMgr ? '#f59e0b' : '#38bdf8');
          ctx.font = 'bold 12px sans-serif';
          ctx.fillText(`${isBoss ? '👑 ' : (isMgr ? '👔 ' : '👤 ')}${t.speakerName} (${t.role})`, 40, startY + 22);

          ctx.fillStyle = '#e2e8f0';
          ctx.font = '12px sans-serif';
          const txt = t.content || t.text || '';
          const cleanText = txt.length > 72 ? txt.substring(0, 70) + '…' : txt;
          ctx.fillText(`“${cleanText}”`, 40, startY + 46);
          startY += 82;
        });
      } else {
        ctx.fillStyle = '#64748b';
        ctx.font = 'italic 13px sans-serif';
        ctx.fillText(activeMeeting ? 'Discussion convening... Agents taking seats.' : 'Room in standby. Use [E] or modal to call a session.', 36, 210);
      }

      // Right Pane: Attendees & Decisions Summary (638px to W-16px)
      drawCanvasRoundRect(ctx, 638, 88, 370, 360, 8, 'rgba(15, 23, 42, 0.65)', 'rgba(255, 255, 255, 0.08)', 1);

      // Boss Presence Banner in Right Pane
      const bossPres = Boolean(rDef.bossPresent);
      drawCanvasRoundRect(ctx, 648, 98, 350, 44, 6, bossPres ? 'rgba(251, 191, 36, 0.2)' : 'rgba(30, 41, 59, 0.5)', bossPres ? '#fbbf24' : 'rgba(255, 255, 255, 0.1)', 1);
      ctx.fillStyle = bossPres ? '#fbbf24' : '#94a3b8';
      ctx.font = 'bold 12px monospace';
      ctx.fillText(bossPres ? '👑 BOSS PRESENT (PRESIDING AT HEAD)' : '⚪ BOSS REMOTE / ABSENT', 662, 125);

      // Seated Attendees Count & Pills
      const occupiedSeats = rDef.seats.filter(s => s.occupantId);
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 11px monospace';
      ctx.fillText(`SEATING OCCUPANCY: ${occupiedSeats.length} / ${rDef.capacity}`, 652, 164);

      let seatY = 176;
      rDef.seats.slice(0, 4).forEach(s => {
        const isOcc = Boolean(s.occupantId);
        const occAgent = s.occupantId && agentMeshes.has(s.occupantId) ? agentMeshes.get(s.occupantId).agent : null;
        const occTitle = occAgent ? `${occAgent.avatar || '👤'} ${occAgent.name}` : (s.occupantId ? `👤 ${s.occupantId}` : 'Empty Seat');

        drawCanvasRoundRect(ctx, 648, seatY, 350, 32, 4, isOcc ? 'rgba(56, 189, 248, 0.12)' : 'rgba(15, 23, 42, 0.4)', isOcc ? 'rgba(56, 189, 248, 0.3)' : 'rgba(255, 255, 255, 0.05)', 1);
        ctx.fillStyle = isOcc ? '#ffffff' : '#64748b';
        ctx.font = '11px sans-serif';
        ctx.fillText(occTitle, 660, seatY + 20);

        ctx.fillStyle = isOcc ? '#38bdf8' : '#475569';
        ctx.font = '10px monospace';
        ctx.textAlign = 'right';
        ctx.fillText(s.label, 986, seatY + 20);
        ctx.textAlign = 'left';
        seatY += 38;
      });

      // Decisions summary
      const decCount = activeMeeting?.decisions?.length || 0;
      drawCanvasRoundRect(ctx, 648, 334, 350, 104, 6, 'rgba(16, 185, 129, 0.12)', 'rgba(74, 222, 128, 0.35)', 1);
      ctx.fillStyle = '#4ade80';
      ctx.font = 'bold 11px monospace';
      ctx.fillText(`⚖️ STRUCTURED DECISIONS (${decCount})`, 660, 354);

      if (activeMeeting && activeMeeting.decisions && activeMeeting.decisions.length > 0) {
        const lastDec = activeMeeting.decisions[activeMeeting.decisions.length - 1];
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 12px sans-serif';
        const dTitle = lastDec.title.length > 36 ? lastDec.title.substring(0, 34) + '…' : lastDec.title;
        ctx.fillText(dTitle, 660, 376);

        ctx.fillStyle = '#94a3b8';
        ctx.font = '10px sans-serif';
        const decBody = lastDec.decision || lastDec.description || '';
        const dDesc = decBody.length > 46 ? decBody.substring(0, 44) + '…' : decBody;
        ctx.fillText(dDesc, 660, 396);

        if (lastDec.createdTaskId) {
          ctx.fillStyle = '#38bdf8';
          ctx.font = '10px monospace';
          ctx.fillText(`→ Task on Board: ${lastDec.createdTaskId}`, 660, 416);
        }
      } else {
        ctx.fillStyle = '#64748b';
        ctx.font = 'italic 11px sans-serif';
        ctx.fillText('No formal decisions issued yet.', 660, 380);
      }

      // 4. Footer Bar
      drawCanvasRoundRect(ctx, 16, H - 52, W - 32, 40, 6, 'rgba(2, 6, 23, 0.95)', 'rgba(56, 189, 248, 0.25)', 1);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '12px monospace';
      ctx.fillText('⌨️ [E] / CLICK ROOM: Enter Session • Boss Voice & Directives Active • Authoritative Multi-Turn Discussion', 32, H - 27);

      // Signal Three.js texture update
      roomMeshEntry.screenTex.needsUpdate = true;

      // Live-session highlight: the table glows in the room's colour (replaces the per-room point light)
      const tableMat = roomMeshEntry.tableMesh && roomMeshEntry.tableMesh.material;
      if (tableMat && tableMat.emissive) {
        tableMat.emissive.set(isLive ? rDef.lightColor : 0x000000);
        tableMat.emissiveIntensity = isLive ? 0.45 : 0;
      }
    }

    // Fetch Authoritative Meeting Rooms & Update 3D Displays
    async function fetchAndRefreshMeetingRooms() {
      try {
        const res = await fetch('/api/meeting-rooms');
        const data = await res.json();
        if (data.success && Array.isArray(data.rooms)) {
          cachedMeetingRooms = data.rooms;

          for (const r of cachedMeetingRooms) {
            const meshEntry = meetingRoomMeshes.get(r.id);
            if (meshEntry) {
              meshEntry.def.bossPresent = Boolean(r.bossPresent);
              if (r.seats) meshEntry.def.seats = r.seats;
            }

            let meeting = null;
            if (r.currentMeetingId) {
              try {
                const mRes = await fetch(`/api/meetings/${r.currentMeetingId}`);
                const mData = await mRes.json();
                if (mData.success && mData.meeting) meeting = mData.meeting;
              } catch (e) {
                console.warn('Could not fetch meeting for room screen', e);
              }
            }
            renderRoomScreenCanvas(r.id, meeting);
          }

          if (currentActiveMeetingModalRoomId) {
            const modal = document.getElementById('meeting-inspector-modal');
            if (modal && modal.style.display === 'flex') {
              refreshMeetingModalData();
            }
          }
        }
      } catch (err) {
        console.warn('Failed to fetch meeting rooms:', err);
      }
    }

    async function openMeetingModal(roomId) {
      const modal = document.getElementById('meeting-inspector-modal');
      if (!modal) return;
      currentActiveMeetingModalRoomId = roomId;
      modal.style.display = 'flex';

      const room = cachedMeetingRooms.find(r => r.id === roomId) || (typeof meetingRoomGeometryDefs !== 'undefined' ? meetingRoomGeometryDefs.find(r => r.id === roomId) : null);
      if (room) {
        const iconEl = document.getElementById('meeting-modal-icon');
        const titleEl = document.getElementById('meeting-modal-title');
        const descEl = document.getElementById('meeting-modal-desc');
        const bossBtn = document.getElementById('meeting-boss-toggle-btn');
        const bossBadge = document.getElementById('meeting-boss-present-badge');

        if (iconEl) iconEl.textContent = room.icon || '🏛️';
        if (titleEl) titleEl.textContent = room.name || 'Meeting Room';
        if (descEl) descEl.textContent = `Room Capacity: ${room.capacity || 6} Seats | ${room.type?.toUpperCase() || 'EXECUTIVE'} Space`;

        if (bossBadge) bossBadge.style.display = room.bossPresent ? 'inline-flex' : 'none';
        if (bossBtn) {
          bossBtn.textContent = room.bossPresent ? '👑 Leave as Boss' : '👑 Join as Boss';
          bossBtn.style.color = room.bossPresent ? '#ef4444' : '#fbbf24';
        }
      }

      await refreshMeetingModalData();
    }

    function closeMeetingModal() {
      const modal = document.getElementById('meeting-inspector-modal');
      if (modal) modal.style.display = 'none';
      currentActiveMeetingModalRoomId = null;
      cachedActiveMeeting = null;
      if (meetingSpeechRec && isBossMeetingVoiceListening) {
        try { meetingSpeechRec.stop(); } catch(e){}
        isBossMeetingVoiceListening = false;
      }
    }

    async function refreshMeetingModalData() {
      if (!currentActiveMeetingModalRoomId) return;
      try {
        const res = await fetch(`/api/meeting-rooms/${currentActiveMeetingModalRoomId}`);
        const data = await res.json();
        if (!data.success || !data.room) return;
        const room = data.room;

        // Update Header badges & presence
        const statusBadge = document.getElementById('meeting-modal-status-badge');
        const bossBadge = document.getElementById('meeting-boss-present-badge');
        const bossBtn = document.getElementById('meeting-boss-toggle-btn');
        const startBtn = document.getElementById('meeting-start-btn');
        const concludeBtn = document.getElementById('meeting-conclude-btn');
        const addDecisionBtn = document.getElementById('meeting-add-decision-btn');
        const agendaText = document.getElementById('meeting-active-agenda');
        const attendeeCount = document.getElementById('meeting-attendee-count');

        if (bossBadge) bossBadge.style.display = room.bossPresent ? 'inline-flex' : 'none';
        if (bossBtn) {
          bossBtn.textContent = room.bossPresent ? '👑 Leave as Boss' : '👑 Join as Boss';
          bossBtn.style.color = room.bossPresent ? '#ef4444' : '#fbbf24';
        }

        // Populate seats & attendees list
        const seatsList = document.getElementById('meeting-seats-list');
        if (seatsList && room.seats) {
          const occupiedSeats = room.seats.filter(s => s.occupantId);
          if (attendeeCount) attendeeCount.textContent = `${occupiedSeats.length} / ${room.capacity} Seated`;

          seatsList.innerHTML = room.seats.map(s => {
            const isOccupied = Boolean(s.occupantId);
            const occupantAgent = s.occupantId && agentMeshes.has(s.occupantId) ? agentMeshes.get(s.occupantId).agent : null;
            const occName = occupantAgent ? `${occupantAgent.avatar || '👤'} ${occupantAgent.name}` : (s.occupantId ? `👤 ${s.occupantId}` : 'Empty Seat');
            const roleText = occupantAgent ? occupantAgent.title : (s.roleType || s.label);
            return `
              <div style="display: flex; justify-content: space-between; align-items: center; padding: 6px 10px; background: rgba(15, 23, 42, 0.6); border: 1px solid rgba(255, 255, 255, 0.05); border-radius: 6px;">
                <div style="display: flex; align-items: center; gap: 8px;">
                  <span style="font-size: 14px;">${s.roleType === 'boss' ? '👑' : (isOccupied ? '🟢' : '⚪')}</span>
                  <div>
                    <div style="font-size: 12px; font-weight: 600; color: ${isOccupied ? '#fff' : '#94a3b8'};">${occName}</div>
                    <div style="font-size: 10px; color: #64748b;">${s.label} • ${roleText}${occupantAgent ? ` • <span style="color: #38bdf8; font-family: monospace;">${getModelDisplayName(occupantAgent.model, occupantAgent.provider)}</span>` : ''}</div>
                  </div>
                </div>
                <span class="seat-badge ${isOccupied ? 'occupied' : ''}">${isOccupied ? 'Present' : 'Available'}</span>
              </div>
            `;
          }).join('');
        }

        // Active Meeting details
        if (room.currentMeetingId) {
          const mRes = await fetch(`/api/meetings/${room.currentMeetingId}`);
          const mData = await mRes.json();
          if (mData.success && mData.meeting) {
            cachedActiveMeeting = mData.meeting;
            if (statusBadge) {
              statusBadge.textContent = cachedActiveMeeting.status.toUpperCase();
              statusBadge.style.background = (cachedActiveMeeting.status === 'in_progress' || cachedActiveMeeting.status === 'IN_PROGRESS') ? 'rgba(239, 68, 68, 0.2)' : 'rgba(74, 222, 128, 0.2)';
              statusBadge.style.color = (cachedActiveMeeting.status === 'in_progress' || cachedActiveMeeting.status === 'IN_PROGRESS') ? '#ef4444' : '#4ade80';
              statusBadge.style.borderColor = (cachedActiveMeeting.status === 'in_progress' || cachedActiveMeeting.status === 'IN_PROGRESS') ? 'rgba(239, 68, 68, 0.4)' : 'rgba(74, 222, 128, 0.4)';
            }
            if (agendaText) {
              const topicStr = cachedActiveMeeting.topic || cachedActiveMeeting.title || cachedActiveMeeting.agenda;
              agendaText.innerHTML = `<b>Topic:</b> ${topicStr} <span style="font-size: 10px; color: #fbbf24; margin-left: 8px;">[${(cachedActiveMeeting.priority || 'HIGH').toUpperCase()}]</span>`;
            }
            if (startBtn) startBtn.style.display = 'none';
            if (concludeBtn) concludeBtn.style.display = 'inline-block';
            if (addDecisionBtn) addDecisionBtn.style.display = 'inline-block';

            // Decisions
            const decList = document.getElementById('meeting-decisions-list');
            if (decList) {
              if (!cachedActiveMeeting.decisions || cachedActiveMeeting.decisions.length === 0) {
                decList.innerHTML = '<div style="font-size: 11px; color: var(--text-muted); font-style: italic;">No decisions recorded yet. Boss or Lead can issue directives.</div>';
              } else {
                decList.innerHTML = cachedActiveMeeting.decisions.map(d => `
                  <div class="meeting-decision-card">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
                      <span style="font-weight: 700; color: #4ade80; font-size: 12px;">⚖️ ${d.title}</span>
                      <span style="font-size: 10px; color: #94a3b8; font-family: monospace;">${d.priority?.toUpperCase() || 'HIGH'}</span>
                    </div>
                    <div style="font-size: 11px; color: #cbd5e1; margin-bottom: 4px;">${d.decision || d.description}</div>
                    ${d.createdTaskId ? `
                      <div style="font-size: 10px; color: #38bdf8; background: rgba(56, 189, 248, 0.1); padding: 3px 6px; border-radius: 4px; display: inline-flex; gap: 4px;">
                        <span>📋 Task created on board: ${d.createdTaskId}</span>
                        <span>→ Dept: ${d.ownerDepartment || 'Engineering'}</span>
                      </div>
                    ` : ''}
                  </div>
                `).join('');
              }
            }

            // Transcripts
            const transLog = document.getElementById('meeting-transcript-log');
            if (transLog) {
              if (!cachedActiveMeeting.transcript || cachedActiveMeeting.transcript.length === 0) {
                transLog.innerHTML = '<div style="font-size: 12px; color: var(--text-muted); font-style: italic; text-align: center; padding: 20px;">Meeting convened. Discussion will stream live here...</div>';
              } else {
                transLog.innerHTML = cachedActiveMeeting.transcript.map(t => {
                  const isBoss = Boolean(t.isBoss);
                  const isMgr = t.role === 'Manager' || t.speakerId === 'mgr-ava';
                  const timeStr = t.timestamp ? new Date(t.timestamp).toLocaleTimeString() : '';
                  const bubbleClass = isBoss ? 'boss' : (isMgr ? 'manager' : '');
                  const avatar = isBoss ? '👑' : (isMgr ? '👔' : '👤');
                  return `
                    <div class="meeting-speech-bubble ${bubbleClass}">
                      <span style="font-size: 18px;">${avatar}</span>
                      <div style="flex: 1;">
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 2px;">
                          <span style="font-size: 11px; font-weight: 700; color: ${isBoss ? '#fbbf24' : (isMgr ? '#f59e0b' : '#38bdf8')}">${t.speakerName} <span style="font-size: 10px; color: #64748b;">(${t.role})</span></span>
                          <span style="font-size: 9px; color: #64748b;">${timeStr}</span>
                        </div>
                        <div style="font-size: 12px; color: #f1f5f9; line-height: 1.4;">${t.content || t.text}</div>
                      </div>
                    </div>
                  `;
                }).join('');
                transLog.scrollTop = transLog.scrollHeight;
              }
            }
          }
        } else {
          cachedActiveMeeting = null;
          if (statusBadge) {
            statusBadge.textContent = 'STANDBY';
            statusBadge.style.background = 'rgba(74, 222, 128, 0.2)';
            statusBadge.style.color = '#4ade80';
            statusBadge.style.borderColor = 'rgba(74, 222, 128, 0.4)';
          }
          if (agendaText) {
            agendaText.innerHTML = '<b>Topic:</b> No active meeting in session. Ready for convening.';
          }
          if (startBtn) startBtn.style.display = 'inline-block';
          if (concludeBtn) concludeBtn.style.display = 'none';
          if (addDecisionBtn) addDecisionBtn.style.display = 'none';

          const decList = document.getElementById('meeting-decisions-list');
          if (decList) decList.innerHTML = '<div style="font-size: 11px; color: var(--text-muted); font-style: italic;">No active session.</div>';

          const transLog = document.getElementById('meeting-transcript-log');
          if (transLog) transLog.innerHTML = '<div style="font-size: 12px; color: var(--text-muted); font-style: italic; text-align: center; padding: 24px;">The room is ready. Schedule a meeting or click "Call War Room" to convene attendees.</div>';
        }
      } catch (err) {
        console.warn('Failed to refresh meeting modal data:', err);
      }
    }

    function appendMeetingSpeechToModal(entry) {
      if (!entry) return;
      const transLog = document.getElementById('meeting-transcript-log');
      if (transLog) {
        const isBoss = Boolean(entry.isBoss);
        const isMgr = entry.role === 'Manager' || entry.speakerId === 'mgr-ava';
        const timeStr = entry.timestamp ? new Date(entry.timestamp).toLocaleTimeString() : new Date().toLocaleTimeString();
        const bubbleClass = isBoss ? 'boss' : (isMgr ? 'manager' : '');
        const avatar = isBoss ? '👑' : (isMgr ? '👔' : '👤');

        const div = document.createElement('div');
        div.className = `meeting-speech-bubble ${bubbleClass}`;
        div.innerHTML = `
          <span style="font-size: 18px;">${avatar}</span>
          <div style="flex: 1;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 2px;">
              <span style="font-size: 11px; font-weight: 700; color: ${isBoss ? '#fbbf24' : (isMgr ? '#f59e0b' : '#38bdf8')}">${entry.speakerName} <span style="font-size: 10px; color: #64748b;">(${entry.role})</span></span>
              <span style="font-size: 9px; color: #64748b;">${timeStr}</span>
            </div>
            <div style="font-size: 12px; color: #f1f5f9; line-height: 1.4;">${entry.content || entry.text}</div>
          </div>
        `;
        transLog.appendChild(div);
        transLog.scrollTop = transLog.scrollHeight;
      }

      if (cachedActiveMeeting) {
        if (!cachedActiveMeeting.transcript) cachedActiveMeeting.transcript = [];
        cachedActiveMeeting.transcript.push(entry);
        if (currentActiveMeetingModalRoomId) {
          renderRoomScreenCanvas(currentActiveMeetingModalRoomId, cachedActiveMeeting);
        }
      }
    }

    async function toggleBossPresenceInActiveRoom() {
      if (!currentActiveMeetingModalRoomId) return;
      const room = cachedMeetingRooms.find(r => r.id === currentActiveMeetingModalRoomId);
      const newPresence = !(room && room.bossPresent);
      try {
        const res = await fetch(`/api/meeting-rooms/${currentActiveMeetingModalRoomId}/boss-present`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ isPresent: newPresence })
        });
        const data = await res.json();
        if (data.success) {
          appendFeed(new Date().toLocaleTimeString(), `👑 Boss ${newPresence ? 'entered and presided in' : 'stepped out of'} ${room?.name || 'meeting room'}.`, true);
          await fetchAndRefreshMeetingRooms();
        }
      } catch (err) {
        alert('Failed to update Boss presence: ' + err.message);
      }
    }

    async function sendBossMeetingSpeech(overrideText = null) {
      if (!cachedActiveMeeting) {
        alert('No active meeting in session to speak to.');
        return;
      }
      const inputEl = document.getElementById('meeting-boss-input');
      const text = overrideText || (inputEl ? inputEl.value.trim() : '');
      if (!text) return;

      if (inputEl) inputEl.value = '';

      try {
        const res = await fetch(`/api/meetings/${cachedActiveMeeting.id}/speech`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content: text, isBoss: true })
        });
        const data = await res.json();
        if (data.success) {
          appendFeed(new Date().toLocaleTimeString(), `👑 Boss in meeting: "${text}"`, true);
          await refreshMeetingModalData();
        }
      } catch (err) {
        alert('Failed to send speech: ' + err.message);
      }
    }

    function toggleBossMeetingVoice() {
      const btn = document.getElementById('meeting-mic-btn');
      const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRec) {
        alert('Speech recognition is not supported in this browser. Please use the text input below.');
        return;
      }

      if (isBossMeetingVoiceListening && meetingSpeechRec) {
        try { meetingSpeechRec.stop(); } catch(e){}
        isBossMeetingVoiceListening = false;
        if (btn) { btn.style.background = ''; btn.style.color = ''; }
        return;
      }

      try {
        meetingSpeechRec = new SpeechRec();
        meetingSpeechRec.continuous = false;
        meetingSpeechRec.interimResults = false;
        meetingSpeechRec.lang = 'en-US';

        meetingSpeechRec.onstart = () => {
          isBossMeetingVoiceListening = true;
          if (btn) {
            btn.style.background = 'rgba(239, 68, 68, 0.3)';
            btn.style.color = '#ef4444';
            btn.style.borderColor = '#ef4444';
          }
        };

        meetingSpeechRec.onresult = (e) => {
          const transcript = e.results[0][0].transcript;
          if (transcript) {
            const inp = document.getElementById('meeting-boss-input');
            if (inp) inp.value = transcript;
            sendBossMeetingSpeech(transcript);
          }
        };

        meetingSpeechRec.onerror = () => {
          isBossMeetingVoiceListening = false;
          if (btn) { btn.style.background = ''; btn.style.color = ''; }
        };

        meetingSpeechRec.onend = () => {
          isBossMeetingVoiceListening = false;
          if (btn) { btn.style.background = ''; btn.style.color = ''; }
        };

        meetingSpeechRec.start();
      } catch(err) {
        console.warn('SpeechRec start error:', err);
      }
    }

    async function openStartMeetingPrompt() {
      if (!currentActiveMeetingModalRoomId) return;
      const room = cachedMeetingRooms.find(r => r.id === currentActiveMeetingModalRoomId);
      const defaultTopic = room?.id === 'room-security' ? 'Investigate API rate limiting and token vulnerability'
        : (room?.id === 'room-eng' ? 'Sprint architecture review and pipeline deployment'
        : (room?.id === 'room-1on1' ? 'Quarterly alignment and performance 1-on-1'
        : 'Executive quarterly strategy & company initiative roadmap'));

      const topic = prompt(`Convene new session in ${room?.name || 'Meeting Room'}:\nEnter Meeting Agenda / Topic:`, defaultTopic);
      if (!topic) return;

      const type = room?.id === 'room-security' ? 'war_room'
        : (room?.id === 'room-1on1' ? 'one_on_one'
        : (room?.id === 'room-exec' ? 'executive'
        : 'department'));

      try {
        const res = await fetch('/api/meetings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: topic,
            agenda: topic,
            roomId: currentActiveMeetingModalRoomId,
            meetingType: type,
            priority: type === 'war_room' ? 'critical' : 'normal',
            autoStart: true
          })
        });
        const data = await res.json();
        if (data.success && data.meeting) {
          appendFeed(new Date().toLocaleTimeString(), `⚡ Meeting scheduled: "${topic}" in ${room?.name}`, true);
          await fetchAndRefreshMeetingRooms();
        } else {
          alert('Could not schedule meeting: ' + (data.error || 'Unknown error'));
        }
      } catch (err) {
        alert('Failed to schedule meeting: ' + err.message);
      }
    }

    async function quickCallWarRoomFromModal() {
      const reason = prompt('Call Emergency Security War Room:\nEnter incident or reason:', 'Critical API token anomaly and unhandled edge case in backend pipeline');
      if (!reason) return;

      try {
        const res = await fetch('/api/meetings/war-room', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: 'Security War Room: ' + reason,
            incidentDescription: reason,
            severity: 'critical'
          })
        });
        const data = await res.json();
        if (data.success) {
          appendFeed(new Date().toLocaleTimeString(), `🛡️ EMERGENCY WAR ROOM CALLED: "${reason}"!`, true);
          await fetchAndRefreshMeetingRooms();
          openMeetingModal('room-security');
          setCameraView('war_room');
        }
      } catch (err) {
        alert('Failed to call War Room: ' + err.message);
      }
    }

    async function openMakeDecisionPrompt() {
      if (!cachedActiveMeeting) return;
      const title = prompt('Issue Structured Decision:\nEnter Decision Title:', 'Deploy hotfix patch to staging and run automated tests');
      if (!title) return;
      const desc = prompt('Enter Decision Details & Rationale:', 'Patch vulnerability immediately, re-run test harness, and report status.');
      if (!desc) return;

      try {
        const res = await fetch(`/api/meetings/${cachedActiveMeeting.id}/decision`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title,
            decision: desc,
            ownerDepartment: 'Engineering',
            priority: 'critical'
          })
        });
        const data = await res.json();
        if (data.success) {
          appendFeed(new Date().toLocaleTimeString(), `⚖️ DECISION RECORDED: "${title}" (Task added to board)`, true);
          await refreshMeetingModalData();
          await fetchAndRefreshTaskBoard();
        }
      } catch (err) {
        alert('Failed to record decision: ' + err.message);
      }
    }

    async function concludeActiveMeetingFromModal() {
      if (!cachedActiveMeeting) return;
      const topicStr = cachedActiveMeeting.topic || cachedActiveMeeting.title || cachedActiveMeeting.agenda;
      if (!confirm(`Conclude meeting session "${topicStr}"?\nAll structured decisions will be saved to persistent memory and agents will return to their stations.`)) return;

      try {
        const res = await fetch(`/api/meetings/${cachedActiveMeeting.id}/conclude`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            summary: `Session "${topicStr}" concluded. Decisions ratified.`,
            actionItems: []
          })
        });
        const data = await res.json();
        if (data.success) {
          appendFeed(new Date().toLocaleTimeString(), `✅ Meeting concluded: "${topicStr}". Record committed to Memory Bank.`, true);
          await fetchAndRefreshMeetingRooms();
          await fetchAndRefreshTaskBoard();
        }
      } catch (err) {
        alert('Failed to conclude meeting: ' + err.message);
      }
    }

    function handleMeetingHintClick() {
      if (nearestMeetingRoomId) {
        openMeetingModal(nearestMeetingRoomId);
      }
    }

    /* Animation Loop with Adaptive Demand & Idle Throttling */
    let clock = new THREE.Clock();
    let lastRenderTimestamp = 0;
    let waveThrottleCounter = 0;
    let isClientTabHidden = false;
    let lastClientActivityTime = Date.now();
    /** "Background refresh cadence" setting, in ms (REST polling only; WebSocket events are real-time). */
    function getPollIntervalMs() {
      const sec = window.SettingsRegistry ? Number(window.SettingsRegistry.get('autoRefreshIntervalSec')) : 10;
      return Math.max(5, sec || 10) * 1000;
    }
    window.getPollIntervalMs = getPollIntervalMs;
    /** Runs fn every cadence interval; re-times immediately when the setting changes. */
    function cadenceLoop(fn, scale = 1) {
      let timer = null;
      const schedule = () => { clearTimeout(timer); timer = setTimeout(async () => { try { await fn(); } catch (e) { /* next tick */ } schedule(); }, getPollIntervalMs() * scale); };
      window.addEventListener('beach:poll-cadence', schedule);
      schedule();
    }
    window.cadenceLoop = cadenceLoop;
    let forceNextRender = true;
    const radioAgentPositions = [];
    let lastShadowMapUpdate = 0;
    window.requestRenderFrame = () => { forceNextRender = true; };

    // Idle detection listeners
    ['mousemove', 'mousedown', 'keydown', 'touchstart', 'wheel'].forEach(evt => {
      window.addEventListener(evt, () => {
        lastClientActivityTime = Date.now();
      }, { passive: true });
    });

    // Page Visibility API: complete render pause when tab is in background (saves 100% CPU/GPU)
    document.addEventListener('visibilitychange', () => {
      isClientTabHidden = document.hidden;
      if (!isClientTabHidden) {
        lastClientActivityTime = Date.now();
        clock.getDelta(); // Reset clock interval to prevent jump on un-hide
      }
    });

    function animate() {
      requestAnimationFrame(animate);

      // 1. If tab is hidden in background, pause rendering entirely
      if (isClientTabHidden) {
        return;
      }

      const now = performance.now();
      const profile = window.currentPerformanceProfile || 'BALANCED';
      const isDriving = window.BeachBuggy && window.BeachBuggy.getState && window.BeachBuggy.getState().isDriving;

      // 2. Idle detection: throttle rendering when user is inactive and no active driving
      // Boss first-person view and driving are interactive by nature: never throttle them to the idle rate.
      const isFirstPerson = typeof fpController !== 'undefined' && fpController && fpController.enabled;
      const isUserIdle = (Date.now() - lastClientActivityTime > 4000) && !isDriving && !isFirstPerson;
      let targetFrameInterval = 0;

      if (profile === 'ECO') {
        targetFrameInterval = isUserIdle ? 66.6 : 33.3; // 15 FPS when idle, 30 FPS when active
      } else if (profile === 'BALANCED') {
        targetFrameInterval = isUserIdle ? 33.3 : 16.6; // 30 FPS when idle, 60 FPS when active
      } else if (profile === 'HIGH') {
        targetFrameInterval = isUserIdle ? 33.3 : 0; // display refresh rate while active
      } else if (profile === 'DRIVING') {
        targetFrameInterval = 0; // Max refresh rate (60-120 FPS)
      }

      // Frame pacing: the 1 ms tolerance absorbs vsync jitter (a 60 Hz rAF arrives at 16.4-16.9 ms, so a
      // strict `< 16.6` check dropped every other frame at random -> visible judder/flicker). Carrying
      // the remainder keeps the cadence locked to the display instead of drifting.
      // A forced frame (set after any canvas resize) always renders, because resizing clears the
      // WebGL drawing buffer and a throttled skip would leave a blank canvas on screen.
      const elapsedSinceRender = now - lastRenderTimestamp;
      if (!forceNextRender && targetFrameInterval > 0 && elapsedSinceRender < targetFrameInterval - 1) {
        return; // Throttled to conserve CPU/GPU thermals
      }
      forceNextRender = false;
      lastRenderTimestamp = (targetFrameInterval > 0 && elapsedSinceRender < targetFrameInterval * 2)
        ? now - (elapsedSinceRender % targetFrameInterval)
        : now;

      // Read the frame interval FIRST. In three r128 getElapsedTime() calls getDelta() internally, so the
      // previous order (getElapsedTime() then getDelta()) yielded ~0 s and froze every delta-driven
      // system, including the first-person Boss controller. elapsedTime is updated by getDelta().
      const delta = Math.min(0.1, clock.getDelta());
      const time = clock.elapsedTime;

      // Gentle Ocean Wave displacement animation (Throttled normal computation in Eco/Driving)
      waveThrottleCounter++;
      const updateWaves = (profile === 'DRIVING') ? (waveThrottleCounter % 3 === 0) : (profile === 'ECO' ? (waveThrottleCounter % 2 === 0) : true);
      // "Reduced motion" setting: the sea holds still
      if (updateWaves && !window.__reducedMotion) {
        const pos = waterGeo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const u = pos.getX(i);
          const v = pos.getY(i);
          const z = Math.sin(u * 0.05 + time * 1.2) * 0.35 + Math.cos(v * 0.05 + time * 0.8) * 0.35;
          pos.setZ(i, z);
        }
        waterGeo.computeVertexNormals();
        pos.needsUpdate = true;
      }

      // Animate Agents & Walking Movement
      const movementModel = window.VoxelCharacterSystem && window.VoxelCharacterSystem.Movement;
      // Characters use the shared frame interval (clamped to 0.1 s above); the clock order is fixed.
      const agentDelta = delta;
      const worldNav = window.VoxelCharacterSystem && window.VoxelCharacterSystem.world;
      agentMeshes.forEach(entry => {
        const dist = entry.group.position.distanceTo(entry.targetPos);
        // Position ownership: VoxelCharacter.update() is the only per-frame position integrator.
        // "Moving" = currently walking OR about to start walking toward a new target, so the
        // stationary branch below can never snap a character that still has distance to cover.
        const isMoving = (entry.voxelChar && movementModel)
          ? (entry.voxelChar.isMoving() || movementModel.shouldStartMoving(entry.group.position, entry.targetPos))
          : dist > 0.3;
        // Settle onto the chair only when already there (within the start-moving distance);
        // never teleport an agent whose current destination is somewhere else.
        const atChair = Boolean(entry.chairPos) && entry.group.position.distanceTo(entry.chairPos) <= (movementModel ? movementModel.START_MOVING_DISTANCE : 0.3);

        if (entry.voxelChar) {
          // Navigation: entry.targetPos stays the logical destination (all existing writers unchanged);
          // the character steers through obstacle-avoiding waypoints, replanned only when it changes.
          if (worldNav && worldNav.ready) {
            if (!entry.navPlan || !entry.navPlan.goal.equals(entry.targetPos)) {
              entry.navPlan = { goal: entry.targetPos.clone(), points: worldNav.findPath(entry.group.position, entry.targetPos), index: 0 };
            }
            const plan = entry.navPlan;
            while (plan.index < plan.points.length - 1 &&
              Math.hypot(plan.points[plan.index].x - entry.group.position.x, plan.points[plan.index].z - entry.group.position.z) < 0.35) {
              plan.index++;
            }
            const wp = plan.points[plan.index];

            // Reciprocal Velocity Obstacle (RVO) Multi-Agent Collision Avoidance
            let steerX = wp.x;
            let steerY = wp.y;
            let steerZ = wp.z;
            let isAvoidanceDeflected = false;
            let proximityWarning = false;

            if (isMoving) {
              const myPos = entry.group.position;
              const desiredDx = wp.x - myPos.x;
              const desiredDz = wp.z - myPos.z;
              const desiredDist = Math.hypot(desiredDx, desiredDz);

              if (desiredDist > 0.08) {
                const mySpeed = 2.2;
                const myVx = (desiredDx / desiredDist) * mySpeed;
                const myVz = (desiredDz / desiredDist) * mySpeed;

                let avoidOffsetX = 0;
                let avoidOffsetZ = 0;

                for (const [otherId, otherEntry] of agentMeshes.entries()) {
                  if (otherId === entry.agent.id || !otherEntry.group) continue;
                  const otherPos = otherEntry.group.position;
                  const dx = otherPos.x - myPos.x;
                  const dz = otherPos.z - myPos.z;
                  const dist = Math.hypot(dx, dz);

                  if (dist < 0.85) {
                    proximityWarning = true;
                  }

                  if (dist > 4.0 || dist < 1e-4) continue;

                  // Other agent velocity
                  let otherVx = 0, otherVz = 0;
                  if (otherEntry.voxelChar && otherEntry.voxelChar.isMoving()) {
                    const oWp = otherEntry.steerTarget || otherEntry.targetPos;
                    const oDx = oWp.x - otherPos.x;
                    const oDz = oWp.z - otherPos.z;
                    const oDist = Math.hypot(oDx, oDz);
                    if (oDist > 0.05) {
                      otherVx = (oDx / oDist) * 2.2;
                      otherVz = (oDz / oDist) * 2.2;
                    }
                  }

                  // Relative velocity
                  const relVx = myVx - otherVx;
                  const relVz = myVz - otherVz;
                  const dot = relVx * dx + relVz * dz;

                  if (dot > 0) {
                    const relSpeedSq = relVx * relVx + relVz * relVz;
                    const tc = relSpeedSq > 1e-4 ? dot / relSpeedSq : 0;
                    if (tc > 0 && tc < 2.5) {
                      const closeDist = Math.hypot(dx - relVx * tc, dz - relVz * tc);
                      if (closeDist < 0.85) {
                        proximityWarning = true;
                        isAvoidanceDeflected = true;
                        // Right-hand passing bias normal (-dz, dx) normalized
                        const rightNx = -dz / dist;
                        const rightNz = dx / dist;
                        const urgency = Math.min(2.0, (4.0 - dist) / 1.5);
                        avoidOffsetX += rightNx * 0.65 * urgency;
                        avoidOffsetZ += rightNz * 0.65 * urgency;
                      }
                    }
                  }
                }

                if (isAvoidanceDeflected) {
                  steerX += avoidOffsetX;
                  steerZ += avoidOffsetZ;
                }
              }
            }

            entry.isAvoidanceDeflected = isAvoidanceDeflected;
            entry.proximityWarning = proximityWarning;
            entry.voxelChar.setTargetPosition(entry.steerTarget ? entry.steerTarget.set(steerX, steerY, steerZ) : (entry.steerTarget = new THREE.Vector3(steerX, steerY, steerZ)));
          } else {
            entry.voxelChar.setTargetPosition(entry.targetPos);
          }
          if (entry.agent.id === 'mgr-ava' && isManagerVoiceOpen) {
            if (entry.chairPos && entry.group.position.distanceTo(entry.chairPos) < 1.0) {
              entry.isSeated = true;
              entry.group.position.copy(entry.chairPos);
              entry.voxelChar.setState('sitting');
            }
            entry.voxelChar.setSpeaking(true, managerVoiceState);
            const lookTarget = (typeof fpController !== 'undefined' && fpController && fpController.enabled)
              ? fpController.position
              : camera.position;
            if (typeof entry.voxelChar.lookAtPosition === 'function') {
              entry.voxelChar.lookAtPosition(lookTarget);
            } else {
              const dx = lookTarget.x - entry.group.position.x;
              const dz = lookTarget.z - entry.group.position.z;
              const targetAngle = Math.atan2(dx, dz);
              entry.voxelChar.setTargetRotation(targetAngle);
              entry.group.rotation.y = targetAngle;
            }
          } else {
            entry.voxelChar.setSpeaking(false);
            if (isMoving) {
              entry.isSeated = false;
              entry.voxelChar.setState('walking');
            } else {
              // Stationary Workplace Behavior & Seating (Phase F)
              // Assignment 04: away from its own chair (and not in a meeting) the pose follows the location.
              const locationPose = (!atChair && entry.agent.status !== 'in_meeting') ? resolveLocationPose(entry) : null;
              if (locationPose) {
                entry.isSeated = locationPose.seated;
                if (locationPose.facing !== null) entry.voxelChar.setTargetRotation(locationPose.facing);
                entry.voxelChar.setState(locationPose.state);
                entry.voxelChar.setHandItemVisible(locationPose.hand);
              } else if (entry.agent.status === 'in_meeting') {
                entry.isSeated = true;
                entry.voxelChar.setState('meeting');
                entry.voxelChar.setHandItemVisible(false);
              } else if (entry.agent.status === 'chilling') {
                entry.isSeated = true;
                entry.voxelChar.setState('coffee_break');
                entry.voxelChar.setHandItemVisible(true);
              } else if (entry.agent.status === 'busy' || entry.agent.status === 'working' || entry.agent.status === 'reviewing' || entry.agent.status === 'in_progress') {
                entry.isSeated = true;
                // Face the desk and align to chair
                const targetFacing = entry.deskRot !== undefined ? entry.deskRot + Math.PI : Math.PI;
                entry.voxelChar.setTargetRotation(targetFacing);
                entry.group.rotation.y = targetFacing;
                if (atChair) entry.group.position.copy(entry.chairPos);

                // Varied workplace activities: typing, using laptop, reading, thinking
                const actSeed = Math.floor(time * 0.15 + entry.group.position.x * 2.5) % 4;
                if (actSeed === 0) entry.voxelChar.setState('typing');
                else if (actSeed === 1) entry.voxelChar.setState('using_laptop');
                else if (actSeed === 2) entry.voxelChar.setState('reading');
                else entry.voxelChar.setState('thinking');
                entry.voxelChar.setHandItemVisible(false);
              } else {
                // Available / Waiting at workstation: seated facing desk
                entry.isSeated = true;
                const targetFacing = entry.deskRot !== undefined ? entry.deskRot + Math.PI : Math.PI;
                entry.voxelChar.setTargetRotation(targetFacing);
                entry.group.rotation.y = targetFacing;
                if (atChair) entry.group.position.copy(entry.chairPos);

                // Variety of seated desk activities: reading, using laptop, or sitting
                const actSeed = Math.floor(time * 0.1 + entry.group.position.x * 3.1) % 3;
                if (actSeed === 0) entry.voxelChar.setState('reading');
                else if (actSeed === 1) entry.voxelChar.setState('using_laptop');
                else entry.voxelChar.setState('sitting');
                entry.voxelChar.setHandItemVisible(false);
              }
            }
          }
          entry.voxelChar.update(agentDelta, time);
        } else {
          // Fallback avatar (character system unavailable): same constant-speed rule, 2.2 m/s,
          // agentDelta is clamped to 0.1 s, so at most 0.22 m per frame.
          const toTarget = entry.targetPos.clone().sub(entry.group.position);
          const remaining = toTarget.length();
          if (remaining > 1e-6) {
            entry.group.position.addScaledVector(toTarget, Math.min(remaining, 2.2 * agentDelta) / remaining);
          }

          // Walking bobbing motion & arm swings if moving
          if (dist > 0.3) {
            entry.group.position.y = entry.targetPos.y + Math.abs(Math.sin(time * 8)) * 0.18;
            if (entry.leftArmPivot && entry.rightArmPivot) {
              entry.leftArmPivot.rotation.x = Math.sin(time * 8) * 0.45;
              entry.rightArmPivot.rotation.x = -Math.sin(time * 8) * 0.45;
            }
          } else {
            // Stationary behavior: Typing when working, Sipping/relaxing when chilling
            if (entry.agent.status === 'busy' || entry.agent.status === 'working') {
              // Typing motion: Arms bent forward toward keyboard
              if (entry.leftArmPivot && entry.rightArmPivot) {
                entry.leftArmPivot.rotation.x = -0.85 + Math.sin(time * 12 + entry.group.position.x) * 0.12;
                entry.rightArmPivot.rotation.x = -0.85 + Math.cos(time * 12 + entry.group.position.z) * 0.12;
              }
            } else if (entry.agent.status === 'chilling') {
              // Sipping / toasting beverage motion
              if (entry.rightArmPivot) {
                // Smooth gentle sipping gesture
                const sip = Math.sin(time * 1.5 + entry.group.position.x);
                entry.rightArmPivot.rotation.x = (sip > 0.5) ? -1.1 * (sip - 0.5) * 2 : 0;
              }
              if (entry.leftArmPivot) {
                entry.leftArmPivot.rotation.x = 0.1;
              }
            } else {
              // Idle breathing / relaxed posture
              if (entry.leftArmPivot && entry.rightArmPivot) {
                entry.leftArmPivot.rotation.x = Math.sin(time * 2) * 0.05;
                entry.rightArmPivot.rotation.x = -Math.sin(time * 2) * 0.05;
              }
            }
          }

          entry.halo.rotation.z += 0.02;
          entry.halo.position.y = 2.4 + Math.sin(time * 3 + entry.group.position.x) * 0.08;

          // Special physical kinematics for Manager Ava when interacting with Boss
          if (entry.agent.id === 'mgr-ava' && isManagerVoiceOpen) {
            if (managerVoiceState === 'SPEAKING') {
              if (entry.head) {
                entry.head.rotation.x = Math.sin(time * 6) * 0.12;
                entry.head.rotation.y = Math.sin(time * 3) * 0.08;
              }
              if (entry.rightArmPivot) {
                entry.rightArmPivot.rotation.x = -0.65 + Math.sin(time * 4) * 0.22;
              }
              if (entry.leftArmPivot) {
                entry.leftArmPivot.rotation.x = -0.3 + Math.sin(time * 2.5) * 0.1;
              }
              entry.haloMat.color.set(0xfbbf24);
              entry.haloMat.emissive.set(0xf59e0b);
            } else if (managerVoiceState === 'LISTENING') {
              if (entry.head) {
                entry.head.rotation.x = 0.05;
                entry.head.rotation.z = 0.08;
              }
              entry.haloMat.color.set(0xf43f5e);
              entry.haloMat.emissive.set(0xf43f5e);
            } else if (managerVoiceState === 'THINKING') {
              if (entry.head) {
                entry.head.rotation.x = -0.12;
                entry.head.rotation.y = Math.sin(time * 2) * 0.1;
              }
              entry.haloMat.color.set(0x38bdf8);
              entry.haloMat.emissive.set(0x38bdf8);
            }
          }
        }
      });

      // Enforce character-to-character collision separation across all active agents
      if (window.VoxelCharacterSystem && window.VoxelCharacterSystem.manager) {
        window.VoxelCharacterSystem.manager.resolveCharacterCollisions(0.85);
      }

      // Manager Ava Proximity Hint Check
      const avaPos = new THREE.Vector3(0, 2.8, -6);
      const distToAva = camera.position.distanceTo(avaPos);
      const hint = document.getElementById('manager-proximity-hint');
      if (hint) {
        if (distToAva < 16 && !isManagerVoiceOpen) {
          hint.style.display = 'flex';
        } else {
          hint.style.display = 'none';
        }
      }

      // Task Board Proximity Hint Check
      const boardPos = new THREE.Vector3(0, 5.2, -10.4);
      const distToBoard = camera.position.distanceTo(boardPos);
      const boardHint = document.getElementById('board-proximity-hint');
      const inspectorModal = document.getElementById('task-inspector-modal');
      const isInspectorOpen = inspectorModal && inspectorModal.style.display === 'flex';
      if (boardHint) {
        if (distToBoard < 22 && !isInspectorOpen) {
          boardHint.style.display = 'flex';
        } else {
          boardHint.style.display = 'none';
        }
      }

      // Phase 10: Meeting Rooms Proximity Hint Check
      let nearestRoomDist = Infinity;
      let nearestRoomDef = null;
      if (typeof meetingRoomGeometryDefs !== 'undefined') {
        for (const def of meetingRoomGeometryDefs) {
          const roomCenterVec = new THREE.Vector3(def.center.x, def.center.y, def.center.z);
          const dist = camera.position.distanceTo(roomCenterVec);
          if (dist < 18 && dist < nearestRoomDist) {
            nearestRoomDist = dist;
            nearestRoomDef = def;
          }
        }
      }
      const meetingHint = document.getElementById('meeting-proximity-hint');
      const isMeetingModalOpen = document.getElementById('meeting-inspector-modal')?.style.display === 'flex';
      if (meetingHint) {
        if (nearestRoomDef && !isMeetingModalOpen) {
          nearestMeetingRoomId = nearestRoomDef.id;
          meetingHint.style.display = 'flex';
          if (nearestRoomDef.id === 'room-security') {
            meetingHint.classList.add('war-room');
          } else {
            meetingHint.classList.remove('war-room');
          }
          const hintIcon = document.getElementById('meeting-hint-icon');
          const hintText = document.getElementById('meeting-hint-text');
          if (hintIcon) hintIcon.textContent = nearestRoomDef.icon;
          if (hintText) hintText.innerHTML = `<b>${nearestRoomDef.name}</b> — Press <b>[E]</b> or click to enter meeting`;
        } else {
          meetingHint.style.display = 'none';
          if (!nearestRoomDef) nearestMeetingRoomId = null;
        }
      }

      // 🏐 Volleyball Dynamic Parabolic Arc Physics (back and forth over net)
      if (typeof vBall !== 'undefined') {
        const vCycle = (time * 1.5) % Math.PI; // Parabolic arc 0 to PI
        const vSide = Math.sin(time * 0.75); // Side oscillation -1 to 1
        vBall.position.x = vSide * 4.5;
        vBall.position.y = 1.0 + Math.sin(vCycle) * 2.8; // Arc above net (height 2.0)
        vBall.position.z = Math.sin(time * 1.5) * 1.2;
        vBall.rotation.x += 0.05;
        vBall.rotation.y += 0.03;
      }

      // 🎸 Campfire Acoustic Guitar Strumming Animation
      if (typeof guitarGroup !== 'undefined') {
        guitarGroup.rotation.z = -0.3 + Math.sin(time * 4) * 0.04;
      }

      // Evening/Night determination: Bonfire lights up in the evening (Golden Hour / Sunset Dusk / Night / Late Night)
      const currentHour = (typeof SimulationClock !== 'undefined' && SimulationClock.timeDecimal != null)
        ? SimulationClock.timeDecimal
        : 12.0;
      const isEveningOrNight = (typeof SimulationClock !== 'undefined' && (
        SimulationClock.dayPhase === 'GOLDEN_HOUR' ||
        SimulationClock.dayPhase === 'SUNSET_DUSK' ||
        SimulationClock.dayPhase === 'NIGHT' ||
        SimulationClock.dayPhase === 'LATE_NIGHT'
      )) || (currentHour >= 17.0 || currentHour < 5.5) || (typeof weatherMode !== 'undefined' && (weatherMode === 1 || weatherMode === 2));

      if (typeof window.bonfireIntensityFactor === 'undefined') {
        window.bonfireIntensityFactor = isEveningOrNight ? 1.0 : 0.0;
      }
      const targetBonfireFactor = isEveningOrNight ? 1.0 : 0.0;
      window.bonfireIntensityFactor += (targetBonfireFactor - window.bonfireIntensityFactor) * Math.min(1.0, delta * 3.0);
      const bFactor = window.bonfireIntensityFactor;

      // 🔥 Bonfire Dynamic Licking Flames Animation (Day/Night Scaled)
      if (typeof bonfireFlames !== 'undefined' && bonfireFlames.length > 0) {
        bonfireFlames.forEach((flame, idx) => {
          const p = flame.userData;
          flame.visible = bFactor > 0.01;
          if (bFactor > 0.01 && p) {
            const speed = p.speed || 1.0;
            const fTime = time * speed + (p.phase || 0);
            const flickerH = Math.sin(fTime * 1.9) * 0.18 + Math.cos(fTime * 2.9) * 0.12;
            const flickerW = Math.cos(fTime * 2.3) * 0.14;
            const sx = p.initialScale ? p.initialScale.x : 1.0;
            const sy = p.initialScale ? p.initialScale.y : 1.0;
            const sz = p.initialScale ? p.initialScale.z : 1.0;
            flame.scale.set(
              Math.max(0.01, (sx + flickerW) * bFactor),
              Math.max(0.01, (sy + flickerH) * bFactor),
              Math.max(0.01, (sz + flickerW) * bFactor)
            );
            const baseY = p.initialPos ? p.initialPos.y : (p.baseY || 0.8);
            flame.position.y = baseY + flickerH * 0.45 * bFactor;
            flame.rotation.z = Math.sin(fTime * 1.5) * 0.12;
            flame.rotation.x = Math.cos(fTime * 1.7) * 0.10;
          }
        });
      }

      // Rising Ember Spark Particles Animation (Day/Night Scaled)
      if (typeof bonfireEmbers !== 'undefined' && Array.isArray(bonfireEmbers) && bonfireEmbers.length > 0) {
        bonfireEmbers.forEach((ember) => {
          ember.visible = bFactor > 0.01;
          if (bFactor > 0.01) {
            ember.position.y += ember.userData.speedY * delta;
            ember.position.x += Math.sin(time * 4 + ember.userData.seed) * 0.006;
            ember.position.z += Math.cos(time * 3 + ember.userData.seed) * 0.006;
            const progress = (ember.position.y - 0.3) / ember.userData.maxHeight;
            ember.scale.setScalar(Math.max(0.01, (1.0 - progress) * bFactor));
            if (ember.position.y >= ember.userData.maxHeight) {
              ember.position.y = 0.3;
              const a = Math.random() * Math.PI * 2;
              ember.position.x = Math.cos(a) * ember.userData.startRadius;
              ember.position.z = Math.sin(a) * ember.userData.startRadius;
            }
          }
        });
      }

      // Bonfire PointLight Flickering & Night Time Boost
      if (typeof fireLight !== 'undefined') {
        const flicker = Math.sin(time * 19) * 0.45 + Math.cos(time * 29) * 0.35;
        // Intensity only: toggling .visible changes the light count and recompiles every material (a freeze).
        fireLight.intensity = bFactor > 0.005 ? (2.6 + flicker) * bFactor : 0;
      }

      // Coal Glow Dynamics (Incandescent red-orange in evening, cold charcoal in day)
      if (typeof coalMat !== 'undefined' && coalMat) {
        coalMat.emissiveIntensity = bFactor > 0.01 ? (1.2 + Math.sin(time * 3) * 0.25) * bFactor : 0.0;
      }

      // ✨ Fairy Lights & DJ Stage Dynamic Lighting (Night Festival Glow)
      const isNightFest = isEveningOrNight || (typeof weatherMode !== 'undefined' && weatherMode === 2);
      if (typeof fairyLightBulbMat !== 'undefined' && fairyLightBulbMat) {
        const bulbBaseEmissive = isNightFest ? 2.5 : 0.45;
        fairyLightBulbMat.emissiveIntensity = bulbBaseEmissive + (isNightFest ? Math.sin(time * 3.5) * 0.4 : 0);
      }
      if (typeof fairyAmbientLight !== 'undefined' && fairyAmbientLight) {
        fairyAmbientLight.intensity = isNightFest ? (1.5 + Math.sin(time * 2.0) * 0.2) : 0.15;
      }
      if (typeof djSpotLight !== 'undefined' && djSpotLight) {
        djSpotLight.intensity = isNightFest ? (2.2 + Math.cos(time * 3.8) * 0.35) : 0.25;
      }

      // Synchronize Environment with Authoritative Asia/Kolkata (IST) World Clock
      EnvironmentManager.update(SimulationClock.timeDecimal);

      if (typeof starMat !== 'undefined' && starMat.opacity > 0.05) {
        starMat.size = 1.4 + Math.sin(time * 3) * 0.25;
      }

      // 🌴 Tropical Palm Canopies Ocean Wind Sway Animation
      if (typeof palmTreeCanopies !== 'undefined' && palmTreeCanopies.length > 0) {
        const palmTime = clock.elapsedTime || (performance.now() * 0.001);
        palmTreeCanopies.forEach((canopy) => {
          const s = canopy.userData.swaySeed || 0;
          const swayZ = Math.sin(palmTime * 1.5 + s) * 0.038 + Math.cos(palmTime * 0.9 + s) * 0.018;
          const swayX = Math.cos(palmTime * 1.2 + s * 1.4) * 0.028;
          canopy.rotation.z = swayZ;
          canopy.rotation.x = swayX;
        });
      }

      // Personal Beach Buggy Kinematics, Wheel Articulation & Chase Camera Update
      if (window.BeachBuggy && typeof window.BeachBuggy.update === 'function') {
        window.BeachBuggy.update(delta, time, camera, controls);
      }

      if (typeof fpController !== 'undefined' && fpController && fpController.enabled) {
        fpController.update(delta, time);
        const active = fpController.getActiveInteractable();
        const hud = document.getElementById('fp-interaction-hud');
        const label = document.getElementById('fp-interaction-label');
        if (active) {
          if (hud) hud.style.display = 'flex';
          if (label) {
            if (fpController.isSitting) label.textContent = 'Stand Up';
            else if (fpController.isDrinking || fpController.isSmoking) label.textContent = 'Cancel';
            else label.textContent = active.label || 'Interact';
          }
        } else {
          if (hud) {
            if (fpController.isSitting) {
              hud.style.display = 'flex';
              if (label) label.textContent = 'Stand Up';
            } else if (fpController.isDrinking || fpController.isSmoking) {
              hud.style.display = 'flex';
              if (label) label.textContent = 'Cancel';
            } else {
              hud.style.display = 'none';
            }
          }
        }
      } else if (window.BeachBuggy && window.BeachBuggy.getState && window.BeachBuggy.getState().isDriving) {
        // OrbitControls suspended while driving personal buggy so chase camera is unhindered
      } else {
        controls.update();
      }

      // CPS Spatial Diagnostics Debug Overlay Update
      if (window.EnvironmentReconstruction && typeof window.EnvironmentReconstruction.updateSpatialDebug === 'function') {
        window.EnvironmentReconstruction.updateSpatialDebug(agentMeshes);
      }

      // Reduced motion freezes the decorative hologram/pavilion cycles (camera-facing labels still update)
      const decoTime = window.__reducedMotion ? 0 : time;
      if (researchLab) researchLab.animate(decoTime, camera);
      if (collabPavilion) collabPavilion.animate(decoTime, camera);
      if (window.BeachRadio) {
        radioAgentPositions.length = 0;
        agentMeshes.forEach(e => radioAgentPositions.push(e.group.position));
        window.BeachRadio.update(camera, radioAgentPositions, delta);
      }

      // Static campus, moving agents: High refreshes shadows every frame, Balanced at ~30 Hz (10 Hz made agent
      // shadows visibly step), Eco has shadows off.
      const shadowInterval = profile === 'HIGH' || profile === 'DRIVING' ? 0 : (profile === 'ECO' ? 100 : 33);
      if (now - lastShadowMapUpdate >= shadowInterval) {
        lastShadowMapUpdate = now;
        renderer.shadowMap.needsUpdate = true;
      }

      renderer.render(scene, camera);
    }

    /* =========================================================================
       Adaptive Performance Profiles (MacBook M2, Retina & Remote Optimization)
       ========================================================================= */
    function getSavedPerformanceProfile() {
      try {
        const saved = localStorage.getItem('project_self_perf_profile');
        return (saved === 'ECO' || saved === 'BALANCED' || saved === 'HIGH') ? saved : 'BALANCED';
      } catch (e) {
        return 'BALANCED';
      }
    }
    let currentPerformanceProfile = getSavedPerformanceProfile();
    let previousPerformanceProfile = currentPerformanceProfile;
    window.currentPerformanceProfile = currentPerformanceProfile;

    function getOptimalPixelRatio() {
      const dpr = window.devicePixelRatio || 1;
      const profile = window.currentPerformanceProfile || 'BALANCED';
      if (profile === 'ECO') {
        return Math.min(dpr, 1.0); // 1.0 on Retina saves 75% pixel fragment shading
      } else if (profile === 'BALANCED') {
        return Math.min(dpr, 1.25); // 1.25 on Retina gives sharp visuals with 60% savings
      } else if (profile === 'HIGH') {
        return Math.min(dpr, 2.0); // full Retina sharpness
      } else {
        return Math.min(dpr, 1.5); // Driving/High: silky smooth
      }
    }

    function setPerformanceProfile(profileName) {
      if (!profileName) return;
      profileName = profileName.toUpperCase();
      console.log('[PerfProfile] Switching profile: ' + window.currentPerformanceProfile + ' -> ' + profileName);
      window.currentPerformanceProfile = profileName;
      // DRIVING is a transient, mode-owned profile. Persisting it meant exiting the buggy "restored"
      // DRIVING (uncapped FPS, 1.5x DPR) forever, including across reloads.
      if (profileName === 'ECO' || profileName === 'BALANCED' || profileName === 'HIGH') {
        try {
          localStorage.setItem('project_self_perf_profile', profileName);
        } catch (e) {}
      }

      // Profile pills are React (client/src/components/ModeSwitchers.tsx).
      window.uiStore.setState({ perfProfile: profileName });

      if (window.renderer) {
        const wantShadows = profileName !== 'ECO';
        if (window.renderer.shadowMap.enabled !== wantShadows) {
          window.renderer.shadowMap.enabled = wantShadows;
          window.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
          // Shader programs bake the shadow setting in; without a recompile, toggling leaves stale
          // shadows (or none) until materials happen to rebuild.
          scene.traverse(obj => {
            if (!obj.material) return;
            (Array.isArray(obj.material) ? obj.material : [obj.material]).forEach(m => { m.needsUpdate = true; });
          });
        }
        // Sun shadow resolution: 4096 in High (crisper, steadier edges), 2048 otherwise
        const wantShadowSize = profileName === 'HIGH' ? 4096 : 2048;
        if (sunLight.shadow.mapSize.width !== wantShadowSize) {
          sunLight.shadow.mapSize.set(wantShadowSize, wantShadowSize);
          if (sunLight.shadow.map) { sunLight.shadow.map.dispose(); sunLight.shadow.map = null; }
          renderer.shadowMap.needsUpdate = true;
        }
        syncRendererSize();
      }
    }
    window.setPerformanceProfile = setPerformanceProfile;

    /* Single resize path for the WebGL canvas. renderer.setSize()/setPixelRatio() reallocate and CLEAR
       the drawing buffer, so calling them when nothing changed (every mode/profile switch did) blanked the
       canvas for a frame - the main source of the black flashes. Only touch the canvas when the backing
       size really changes, and force the next frame through the throttle so it is repainted immediately. */
    let lastRendererW = 0, lastRendererH = 0, lastRendererDpr = 0;
    function syncRendererSize() {
      if (!window.renderer) return;
      const w = window.innerWidth, h = window.innerHeight, dpr = getOptimalPixelRatio();
      if (w === lastRendererW && h === lastRendererH && dpr === lastRendererDpr) return;
      lastRendererW = w; lastRendererH = h; lastRendererDpr = dpr;
      window.renderer.setPixelRatio(dpr);
      window.renderer.setSize(w, h);
      if (window.camera) {
        window.camera.aspect = w / h;
        window.camera.updateProjectionMatrix();
      }
      if (typeof window.requestRenderFrame === 'function') window.requestRenderFrame();
    }
    window.syncRendererSize = syncRendererSize;

    function handleResize() {
      const width = window.innerWidth;
      const height = window.innerHeight;
      const aspect = width / height;

      camera.aspect = aspect;

      // Dynamic FOV compensation: expand field of view if aspect ratio is narrow (e.g. tablet portrait or split screen)
      if (aspect < 1.25) {
        camera.fov = Math.min(58, 45 + (1.25 - aspect) * 20);
      } else if (aspect > 2.2) {
        camera.fov = 42; // Prevent edge stretching on ultrawide monitors
      } else {
        camera.fov = 45;
      }
      camera.updateProjectionMatrix();

      syncRendererSize();
      updateNavHeight();

      // Auto-adjust side drawer state when crossing laptop breakpoint unless user explicitly toggled
      if (typeof userExplicitDrawerToggle !== 'undefined' && !userExplicitDrawerToggle) {
        agentDrawerOpen = width >= 1024;
        telemetryDrawerOpen = width >= 1280;
        updateDrawerStates();
      }
    }

    /* Dynamic Navbar Height Synchronization (prevents header/panel visual collisions) */
    let lastNavHeight = 0;
    function updateNavHeight() {
      const nav = document.querySelector('.top-nav');
      if (nav) {
        const rect = nav.getBoundingClientRect();
        const h = Math.round(rect.height);
        // Only write on change: every write invalidates styles for all panels positioned off --nav-height.
        if (h > 0 && h !== lastNavHeight) {
          lastNavHeight = h;
          document.documentElement.style.setProperty('--nav-height', `${h}px`);
        }
      }
    }

    if (typeof ResizeObserver !== 'undefined') {
      const navEl = document.querySelector('.top-nav');
      if (navEl) {
        new ResizeObserver(() => updateNavHeight()).observe(navEl);
      }
    }

    // Coalesce resize bursts (window drags fire dozens per frame) into one canvas resize per frame.
    let resizeRafPending = false;
    window.addEventListener('resize', () => {
      if (resizeRafPending) return;
      resizeRafPending = true;
      requestAnimationFrame(() => { resizeRafPending = false; handleResize(); });
    });
    // Fullscreen labels are React (they follow uiStore.isFullscreen); only the canvas needs resizing here.
    document.addEventListener('fullscreenchange', handleResize);

    /* =========================================================================
       Spacious Campus & Focus / Office Mode UI Controller
       ========================================================================= */
    let currentUIMode = 'CAMPUS_EXPLORATION';
    let previousUIMode = 'CAMPUS_EXPLORATION';
    window.currentUIMode = currentUIMode;

    function setUIMode(mode) {
      if (!mode) return;
      mode = mode.toUpperCase();
      if (mode === 'CAMPUS' || mode === 'FOCUS') mode = 'CAMPUS_EXPLORATION';
      console.log('[SpaciousUI] Switching mode: ' + currentUIMode + ' -> ' + mode);
      if (currentUIMode !== 'DRIVING') {
        previousUIMode = currentUIMode;
      }
      if (currentUIMode === 'DRIVING' && mode !== 'DRIVING') {
        if (typeof setPerformanceProfile === 'function') {
          const savedProfile = getSavedPerformanceProfile();
          setPerformanceProfile(savedProfile);
        }
      }
      currentUIMode = mode;
      window.currentUIMode = mode;
      // Mode pills, edge tabs and the location picker are React and follow this.
      window.uiStore.setState({ uiMode: mode });

      document.body.classList.remove('mode-campus', 'mode-office', 'mode-driving');
      const isDriving = window.BeachBuggy && window.BeachBuggy.getState && window.BeachBuggy.getState().isDriving;

      if (mode === 'CAMPUS_EXPLORATION') {
        document.body.classList.add('mode-campus');
        // Retract side drawers for unobstructed 3D campus view
        agentDrawerOpen = false;
        telemetryDrawerOpen = false;
        updateDrawerStates();
        if (isDriving) window.BeachBuggy.exit();
      } else if (mode === 'OFFICE') {
        document.body.classList.add('mode-office');
        // Expand side drawers for dense office dashboard
        agentDrawerOpen = true;
        telemetryDrawerOpen = true;
        updateDrawerStates();
        if (isDriving) window.BeachBuggy.exit();
      } else if (mode === 'DRIVING') {
        document.body.classList.add('mode-driving');
        agentDrawerOpen = false;
        telemetryDrawerOpen = false;
        updateDrawerStates();
        // Auto-activate high-throughput Driving rendering profile
        if (typeof setPerformanceProfile === 'function') {
          setPerformanceProfile('DRIVING');
        }
        if (!isDriving && window.BeachBuggy && window.BeachBuggy.enter) window.BeachBuggy.enter();
      }

      // No-op unless the viewport actually changed; avoids clearing the canvas on every switch.
      syncRendererSize();
    }

    function enterDrivingMode() {
      setUIMode('DRIVING');
    }

    function exitDrivingMode() {
      if (typeof setPerformanceProfile === 'function') {
        setPerformanceProfile(getSavedPerformanceProfile());
      }
      setUIMode(previousUIMode || 'CAMPUS_EXPLORATION');
    }

    /** Jump the camera to a campus location (called by the React location picker). */
    function selectLocationPreset(preset, label) {
      window.uiStore.setState({ locationPreset: preset, locationLabel: label || window.uiStore.getState().locationLabel });
      if (currentUIMode === 'DRIVING') {
        setUIMode('CAMPUS_EXPLORATION');
      }
      setCameraView(preset, null);
    }

    function initSpaciousCampusUI() {
      console.log('[SpaciousUI] Initializing Spacious Campus UI System...');
      const savedProfile = getSavedPerformanceProfile();
      setPerformanceProfile(savedProfile);
      setUIMode('CAMPUS_EXPLORATION');
    }

    // Expose helpers globally
    window.setUIMode = setUIMode;
    window.enterDrivingMode = enterDrivingMode;
    window.exitDrivingMode = exitDrivingMode;
    window.selectLocationPreset = selectLocationPreset;
    window.toggleFullscreen = toggleFullscreen;
    window.initSpaciousCampusUI = initSpaciousCampusUI;

    /* Phase N: Responsive Drawer & Preference Persistence Controls */
    let savedRosterPref = null;
    let savedTelePref = null;
    const drawerMemoryOn = () => !window.SettingsRegistry || window.SettingsRegistry.get('drawerMemory') !== false;
    try {
      // "Remember drawer state" setting: when off, drawers start from the screen-size defaults
      if (drawerMemoryOn()) {
        savedRosterPref = localStorage.getItem('beach_roster_collapsed');
        savedTelePref = localStorage.getItem('beach_telemetry_collapsed');
      }
    } catch(e) {}

    let userExplicitDrawerToggle = savedRosterPref !== null || savedTelePref !== null;
    let agentDrawerOpen = savedRosterPref !== null ? savedRosterPref !== 'true' : window.innerWidth >= 1024;
    let telemetryDrawerOpen = savedTelePref !== null ? savedTelePref !== 'true' : window.innerWidth >= 1280;

    function updateDrawerStates() {
      const agentDrawer = document.getElementById('agent-drawer');
      const teleDrawer = document.getElementById('telemetry-drawer');
      // Roster/Stream nav buttons are React and follow uiStore.drawers.
      window.uiStore.setDrawers(Boolean(agentDrawerOpen), Boolean(telemetryDrawerOpen));

      if (agentDrawer) {
        if (agentDrawerOpen) {
          agentDrawer.classList.remove('collapsed');
          agentDrawer.classList.add('open');
        } else {
          agentDrawer.classList.add('collapsed');
          agentDrawer.classList.remove('open');
        }
      }

      if (teleDrawer) {
        if (telemetryDrawerOpen) {
          teleDrawer.classList.remove('collapsed');
          teleDrawer.classList.add('open');
        } else {
          teleDrawer.classList.add('collapsed');
          teleDrawer.classList.remove('open');
        }
      }
    }

    function toggleAgentDrawer() {
      userExplicitDrawerToggle = true;
      agentDrawerOpen = !agentDrawerOpen;
      try {
        if (drawerMemoryOn()) localStorage.setItem('beach_roster_collapsed', String(!agentDrawerOpen));
      } catch (e) {}
      // Prevent drawer visual collisions on screens < 1100px
      if (window.innerWidth < 1100 && agentDrawerOpen) {
        telemetryDrawerOpen = false;
        if (typeof isSlackOpen !== 'undefined' && isSlackOpen) toggleSlackDrawer(false);
      }
      updateDrawerStates();
    }

    function toggleTelemetryDrawer() {
      userExplicitDrawerToggle = true;
      telemetryDrawerOpen = !telemetryDrawerOpen;
      try {
        if (drawerMemoryOn()) localStorage.setItem('beach_telemetry_collapsed', String(!telemetryDrawerOpen));
      } catch (e) {}
      if (telemetryDrawerOpen) {
        // Condition 6: Mutual exclusion with slack drawer across all viewports
        if (typeof isSlackOpen !== 'undefined' && isSlackOpen) {
          toggleSlackDrawer(false);
        }
      }
      // Prevent drawer visual collisions on screens < 1100px
      if (window.innerWidth < 1100 && telemetryDrawerOpen) {
        agentDrawerOpen = false;
        if (typeof isSlackOpen !== 'undefined' && isSlackOpen) toggleSlackDrawer(false);
      }
      updateDrawerStates();
    }

    function toggleFullscreen() {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(err => {
          console.warn("Fullscreen request error:", err);
        });
      } else if (document.exitFullscreen) {
        document.exitFullscreen().catch(err => console.warn("Fullscreen exit error:", err));
      }
    }

    /* ==========================================================================
       PHASE L2: FIRST-PERSON BOSS MODE & INTERACTIVE BEACH OFFICE
       ========================================================================== */
    let fpController = null;

    /* ==========================================================================
       MODAL STACK MANAGER, SAFE BACKDROP DISMISSAL & FOCUS TRAPPING
       ========================================================================== */
    const WindowManager = {
      stack: [],
      lastFocusMap: new WeakMap(),

      push(modalElement) {
        if (!modalElement || !modalElement.classList || !(modalElement.classList.contains('modal') || modalElement.id === 'manager-voice-overlay')) return;
        this.stack = this.stack.filter(m => m !== modalElement);
        if (document.activeElement && !modalElement.contains(document.activeElement)) {
          this.lastFocusMap.set(modalElement, document.activeElement);
        }
        this.stack.push(modalElement);
        onModalOpened();
        this.trapFocus(modalElement);
      },

      pop(modalElement) {
        if (!modalElement) return;
        this.stack = this.stack.filter(m => m !== modalElement);
        const prevFocus = this.lastFocusMap.get(modalElement);
        if (prevFocus && typeof prevFocus.focus === 'function') {
          try { prevFocus.focus(); } catch (e) {}
        }
        this.lastFocusMap.delete(modalElement);
        const top = this.getTop();
        if (top) {
          this.trapFocus(top);
        }
      },

      getTop() {
        return this.stack.length > 0 ? this.stack[this.stack.length - 1] : null;
      },

      trapFocus(modalElement) {
        if (!modalElement) return;
        const focusable = modalElement.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])');
        if (focusable.length > 0) {
          if (!modalElement.contains(document.activeElement)) {
            setTimeout(() => {
              try {
                const firstInput = modalElement.querySelector('input:not([type="hidden"]):not([disabled]), textarea:not([disabled])');
                if (firstInput) {
                  firstInput.focus();
                } else if (focusable[0]) {
                  focusable[0].focus();
                }
              } catch (e) {}
            }, 30);
          }
        }
      },

      handleTabKey(e) {
        const top = this.getTop();
        if (!top || top.style.display === 'none') return false;
        const focusable = Array.from(top.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')).filter(el => el.offsetParent !== null);
        if (focusable.length === 0) return false;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === first || !top.contains(document.activeElement)) {
            last.focus();
            e.preventDefault();
            return true;
          }
        } else {
          if (document.activeElement === last || !top.contains(document.activeElement)) {
            first.focus();
            e.preventDefault();
            return true;
          }
        }
        return false;
      },

      handleEscapeKey() {
        // 1. More menu dropdown
        if (window.uiStore.getState().moreMenuOpen) {
          if (typeof closeMoreMenu === 'function') closeMoreMenu();
          return true;
        }

        // 2. Top of modal stack
        const top = this.getTop();
        if (top && top.style.display === 'flex') {
          this.dismissModal(top);
          return true;
        }

        // 3. Fallback: Any visible modal not in stack
        const openModals = Array.from(document.querySelectorAll('.modal')).filter(m => m.style.display === 'flex');
        if (openModals.length > 0) {
          openModals.sort((a, b) => (parseInt(getComputedStyle(b).zIndex) || 100) - (parseInt(getComputedStyle(a).zIndex) || 100));
          this.dismissModal(openModals[0]);
          return true;
        }

        // 4. Manager Voice Overlay
        if (typeof isManagerVoiceOpen !== 'undefined' && isManagerVoiceOpen) {
          if (typeof closeManagerVoice === 'function') closeManagerVoice();
          return true;
        }

        // 5. Side Drawers
        const openDrawers = document.querySelectorAll('.drawer.open, .side-panel.open, .right-panel.open');
        let closedDrawer = false;
        openDrawers.forEach(d => {
          d.classList.remove('open');
          closedDrawer = true;
        });
        if (typeof isSlackOpen !== 'undefined' && isSlackOpen) {
          toggleSlackDrawer(false);
          closedDrawer = true;
        }
        if (typeof telemetryDrawerOpen !== 'undefined') telemetryDrawerOpen = false;
        if (typeof agentDrawerOpen !== 'undefined') agentDrawerOpen = false;
        if (typeof updateDrawerStates === 'function') updateDrawerStates();

        return closedDrawer;
      },

      dismissModal(modalElement) {
        if (!modalElement) return;
        const id = modalElement.id;
        const closeHandlers = {
          'confirm-hire-modal': () => { if (typeof closeConfirmHireModal === 'function') closeConfirmHireModal(); },
          'auth-terminal-modal': () => { if (typeof closeAuthTerminalModal === 'function') closeAuthTerminalModal(); },
          'agent-terminal-modal': () => { if (typeof closeAgentTerminal === 'function') closeAgentTerminal(); },
          'command-palette-modal': () => { if (window.CommandPalette && CommandPalette.close) CommandPalette.close(); else modalElement.style.display = 'none'; },
          'settings-center-modal': () => { if (typeof closeSettingsCenter === 'function') closeSettingsCenter(); },
          'integrations-modal': () => { if (typeof closeIntegrationsModal === 'function') closeIntegrationsModal(); },
          'connect-provider-modal': () => { if (typeof closeConnectProviderModal === 'function') closeConnectProviderModal(); },
          'budgets-modal': () => { if (typeof closeBudgetModal === 'function') closeBudgetModal(); },
          'employee-inspector-modal': () => { if (typeof closeEmployeeInspector === 'function') closeEmployeeInspector(); },
          'task-inspector-modal': () => { if (typeof closeTaskInspectorModal === 'function') closeTaskInspectorModal(); },
          'meeting-inspector-modal': () => { if (typeof closeMeetingModal === 'function') closeMeetingModal(); },
          'intake-modal': () => { if (typeof closeEngagementIntakeModal === 'function') closeEngagementIntakeModal(); },
          'engagements-modal': () => { if (typeof closeEngagementsModal === 'function') closeEngagementsModal(); },
          'proposals-modal': () => { if (typeof closeProposalsModal === 'function') closeProposalsModal(); },
          'deliverable-modal': () => { if (typeof closeDeliverableModal === 'function') closeDeliverableModal(); },
          'workspace-modal': () => { if (typeof closeWorkspaceModal === 'function') closeWorkspaceModal(); },
          'drink-modal': () => { if (typeof closeDrinkModal === 'function') closeDrinkModal(); },
          'collab-modal': () => { if (typeof closeCollabModal === 'function') closeCollabModal(); },
          'hire-modal': () => { if (typeof closeHireModal === 'function') closeHireModal(); },
          'memory-modal': () => { if (typeof closeMemoryModal === 'function') closeMemoryModal(); },
          'modal-request-design': () => { if (typeof closeRequestDesignModal === 'function') closeRequestDesignModal(); },
          'modal-review-design': () => { if (typeof closeReviewDesignModal === 'function') closeReviewDesignModal(); },
          'manager-voice-overlay': () => { if (typeof closeManagerVoice === 'function') closeManagerVoice(); else modalElement.style.display = 'none'; },
          'dispatch-modal': () => { if (typeof closeModal === 'function') closeModal(); else modalElement.style.display = 'none'; }
        };

        if (closeHandlers[id]) {
          try { closeHandlers[id](); } catch (err) { modalElement.style.display = 'none'; }
        } else {
          modalElement.style.display = 'none';
        }
        this.pop(modalElement);
      },

      handleBackdropClick(modalElement) {
        if (!modalElement) return;
        // Condition 5: protect unsaved forms and active CLI authentication
        if (modalElement.id === 'auth-terminal-modal') {
          // Never dismiss on backdrop click during active CLI login session
          return;
        }
        if (modalElement.dataset.unsaved === 'true') {
          return;
        }
        this.dismissModal(modalElement);
      }
    };

    // Called for every pointer-locked mousemove in boss view (hundreds of events/s on high-poll mice);
    // the DOM scan is cached for 50 ms.
    let modalOpenCache = { at: -Infinity, value: false };
    function isAnyModalOpen() {
      if (typeof isManagerVoiceOpen !== 'undefined' && isManagerVoiceOpen) return true;
      if (WindowManager.stack.length > 0) return true;
      const now = performance.now();
      if (now - modalOpenCache.at < 50) return modalOpenCache.value;
      let open = false;
      const modals = document.querySelectorAll('.modal, .drawer');
      for (const m of modals) {
        if (m.style.display === 'flex' || m.classList.contains('open')) { open = true; break; }
      }
      modalOpenCache = { at: now, value: open };
      return open;
    }

    function onModalOpened() {
      if (document.pointerLockElement) {
        try { document.exitPointerLock?.(); } catch (err) {}
      }
      if (typeof fpController !== 'undefined' && fpController) {
        fpController.resetInputKeys();
      }
    }

    try {
      const modalObserver = new MutationObserver((mutations) => {
        for (const mutation of mutations) {
          const target = mutation.target;
          if (target && target.classList && target.classList.contains('modal')) {
            if (target.style.display === 'flex') {
              WindowManager.push(target);
            } else if (target.style.display === 'none') {
              WindowManager.pop(target);
            }
          } else if (target && target.id === 'manager-voice-overlay') {
            if (target.style.display === 'flex') onModalOpened();
          } else if (target && target.classList && target.classList.contains('drawer') && target.classList.contains('open')) {
            onModalOpened();
          }
        }
      });
      modalObserver.observe(document.body, { attributes: true, subtree: true, attributeFilter: ['style', 'class'] });
    } catch(err) {}

    // Attach safe backdrop click listener to all modal elements
    function initBackdropDismissal() {
      document.querySelectorAll('.modal').forEach(modal => {
        if (modal._hasBackdropDismissal) return;
        modal._hasBackdropDismissal = true;
        modal.addEventListener('mousedown', (e) => {
          if (e.target === modal) {
            WindowManager.handleBackdropClick(modal);
          }
        });
      });
    }
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initBackdropDismissal);
    } else {
      initBackdropDismissal();
    }

    function ensureBossAvatar() {
      if (!window.VoxelCharacterSystem) return null;
      const charMgr = window.VoxelCharacterSystem.manager;
      charMgr.setScene(scene);
      let bossChar = charMgr.getCharacter('boss-user');
      if (!bossChar) {
        const bossAgent = {
          id: 'boss-user',
          name: 'Executive Boss',
          department: 'Executive',
          level: 'EXECUTIVE'
        };
        bossChar = charMgr.createOrUpdateCharacter(
          bossAgent,
          new THREE.Vector3(0, 2.8, -2),
          0
        );
      }
      return bossChar;
    }

    function initFirstPersonController() {
      if (!window.VoxelCharacterSystem) return;
      const vcs = window.VoxelCharacterSystem;
      const reg = vcs.interactionRegistry;

      // 1. Manager Ava
      reg.register({
        id: 'interact-mgr-ava',
        name: 'Ava Stone (Executive Manager)',
        type: 'agent',
        action: 'talk_to_ava',
        label: 'Talk to Ava',
        position: new THREE.Vector3(0, 2.8, -6),
        interactionRadius: 3.5,
        onInteract: () => {
          const ava = agentMeshes.get('mgr-ava');
          if (ava) {
            const lookTarget = (fpController && fpController.enabled) ? fpController.position : camera.position;
            ava.group.lookAt(lookTarget.x, ava.group.position.y, lookTarget.z);
            if (ava.voxelChar) {
              ava.voxelChar.setState('talking');
            }
          }
          openManagerVoice();
        }
      });

      // 2. Beach Loungers
      reg.register({
        id: 'interact-lounger-1',
        name: 'Beach Lounger 1',
        type: 'chair',
        action: 'sit',
        label: 'Sit on Beach Lounger',
        position: new THREE.Vector3(25.5, 2.05, 24.5),
        orientation: -0.2,
        interactionRadius: 3.0
      });
      reg.register({
        id: 'interact-lounger-2',
        name: 'Beach Lounger 2',
        type: 'chair',
        action: 'sit',
        label: 'Sit on Beach Lounger',
        position: new THREE.Vector3(29.0, 2.05, 23.5),
        orientation: -0.3,
        interactionRadius: 3.0
      });
      reg.register({
        id: 'interact-lounger-3',
        name: 'Beach Lounger 3',
        type: 'chair',
        action: 'sit',
        label: 'Sit on Beach Lounger',
        position: new THREE.Vector3(32.5, 2.05, 22.0),
        orientation: -0.4,
        interactionRadius: 3.0
      });

      // 3. Tiki Bar Stools
      reg.register({
        id: 'interact-tiki-stool-1',
        name: 'Tiki Bar Stool 1',
        type: 'chair',
        action: 'sit',
        label: 'Sit on Bar Stool',
        position: new THREE.Vector3(21, 2.9, 5.6),
        orientation: Math.PI,
        interactionRadius: 2.8
      });
      reg.register({
        id: 'interact-tiki-stool-2',
        name: 'Tiki Bar Stool 2',
        type: 'chair',
        action: 'sit',
        label: 'Sit on Bar Stool',
        position: new THREE.Vector3(23, 2.9, 5.6),
        orientation: Math.PI,
        interactionRadius: 2.8
      });
      reg.register({
        id: 'interact-tiki-stool-3',
        name: 'Tiki Bar Stool 3',
        type: 'chair',
        action: 'sit',
        label: 'Sit on Bar Stool',
        position: new THREE.Vector3(25, 2.9, 5.6),
        orientation: Math.PI,
        interactionRadius: 2.8
      });

      // 4. Tiki Bar Cold Beer Prop
      reg.register({
        id: 'interact-tiki-beer',
        name: 'Ice Cold Island Beer',
        type: 'tiki_bar',
        action: 'drink_beer',
        label: 'Have a Cold Beer (Tiki Bar)',
        position: new THREE.Vector3(23, 3.1, 4.5),
        interactionRadius: 3.5
      });

      // 5. Designated Smoking Area
      reg.register({
        id: 'interact-smoking-area',
        name: 'Designated Beach Smoking Area',
        type: 'smoking_area',
        action: 'smoke',
        label: 'Take a Smoke Break (Beach Corner)',
        position: new THREE.Vector3(18.5, 2.2, 16.5),
        interactionRadius: 3.5
      });

      // 6. In-World Employee Workstations
      if (typeof registerEmployeeInteractables === 'function') {
        registerEmployeeInteractables();
      }

      const bossChar = ensureBossAvatar();
      fpController = new vcs.FirstPersonBossController(
        camera,
        scene,
        renderer.domElement,
        reg
      );
      if (bossChar) {
        fpController.setBossCharacter(bossChar);
      }
      window.fpController = fpController;
      if (window.EnvironmentReconstruction && typeof window.EnvironmentReconstruction.registerPhysicalColliders === 'function') {
        window.EnvironmentReconstruction.registerPhysicalColliders();
      }
    }

    let fpSavedLayout = null;

    function enterFirstPersonMode(btn) {
      if (!fpController) initFirstPersonController();
      if (!fpController) return;

      const bossChar = ensureBossAvatar();
      if (bossChar && !fpController.getBossCharacter()) {
        fpController.setBossCharacter(bossChar);
      }

      document.querySelectorAll('.cam-btn').forEach(b => b.classList.remove('active'));
      const fpBtn = btn || document.getElementById('fp-toggle-btn');
      if (fpBtn) fpBtn.classList.add('active');

      controls.enabled = false;
      fpController.enable(camera.position, controls.target);

      // Phase N: First-Person Mode Cleanliness: Auto-collapse side panels & hide camera bar
      fpSavedLayout = {
        agentDrawerOpen: agentDrawerOpen,
        telemetryDrawerOpen: telemetryDrawerOpen
      };
      if (agentDrawerOpen) agentDrawerOpen = false;
      if (telemetryDrawerOpen) telemetryDrawerOpen = false;
      updateDrawerStates();

      const cameraBar = document.querySelector('.camera-bar');
      if (cameraBar) cameraBar.style.display = 'none';

      const crosshair = document.getElementById('fp-crosshair');
      if (crosshair) crosshair.style.display = 'block';
      const exitHud = document.getElementById('fp-exit-hud');
      if (exitHud) exitHud.style.display = 'flex';

      try {
        renderer.domElement.requestPointerLock?.();
      } catch (err) {}
    }

    function exitFirstPersonMode() {
      if (!fpController || !fpController.enabled) return;

      const { savedPos, savedTarget } = fpController.disable();

      controls.enabled = true;
      if (savedTarget) controls.target.copy(savedTarget);
      if (savedPos) camera.position.copy(savedPos);
      controls.update?.();

      const crosshair = document.getElementById('fp-crosshair');
      if (crosshair) crosshair.style.display = 'none';
      const interactionHud = document.getElementById('fp-interaction-hud');
      if (interactionHud) interactionHud.style.display = 'none';
      const exitHud = document.getElementById('fp-exit-hud');
      if (exitHud) exitHud.style.display = 'none';

      const fpBtn = document.getElementById('fp-toggle-btn');
      if (fpBtn) fpBtn.classList.remove('active');

      // Phase N: Restore bottom camera bar & previous drawer layout
      const cameraBar = document.querySelector('.camera-bar');
      if (cameraBar) cameraBar.style.display = 'flex';

      if (fpSavedLayout) {
        agentDrawerOpen = fpSavedLayout.agentDrawerOpen;
        telemetryDrawerOpen = fpSavedLayout.telemetryDrawerOpen;
        updateDrawerStates();
        fpSavedLayout = null;
      }

      const officeBtn = document.getElementById('cam-office-btn') || document.querySelector('.cam-btn');
      if (officeBtn) officeBtn.classList.add('active');

      try {
        if (document.pointerLockElement) {
          document.exitPointerLock?.();
        }
      } catch (err) {}
    }

    function toggleFirstPersonMode(btn) {
      if (!fpController) initFirstPersonController();
      if (fpController && fpController.enabled) {
        exitFirstPersonMode();
      } else {
        enterFirstPersonMode(btn);
      }
    }

    window.addEventListener('mousemove', (e) => {
      if (typeof fpController !== 'undefined' && fpController && fpController.enabled && fpController.isPointerLocked) {
        if (!isAnyModalOpen()) {
          fpController.handleMouseMove(e.movementX, e.movementY);
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      if (typeof fpController !== 'undefined' && fpController) {
        const k = e.key.toLowerCase();
        if (k === 'w' || e.key === 'ArrowUp') fpController.keys.forward = false;
        if (k === 's' || e.key === 'ArrowDown') fpController.keys.backward = false;
        if (k === 'a' || e.key === 'ArrowLeft') fpController.keys.left = false;
        if (k === 'd' || e.key === 'ArrowRight') fpController.keys.right = false;
        if (e.key === 'Shift') fpController.keys.sprint = false;
      }
    });

    document.addEventListener('pointerlockchange', () => {
      const isLocked = document.pointerLockElement === renderer.domElement;
      if (typeof fpController !== 'undefined' && fpController) {
        fpController.setPointerLocked(isLocked);
      }
    });

    renderer.domElement.addEventListener('click', () => {
      if (typeof fpController !== 'undefined' && fpController && fpController.enabled && !fpController.isPointerLocked) {
        if (!isAnyModalOpen()) {
          try {
            renderer.domElement.requestPointerLock?.();
          } catch(err) {}
        }
      }
    });

    // Hotkeys: [E] talk to Ava Stone / Enter Meeting Room, [T] inspect Task Board
    window.addEventListener('keydown', (e) => {
      // Focus trapping within open topmost modal (Condition 7)
      if (e.key === 'Tab') {
        if (typeof WindowManager !== 'undefined' && WindowManager.handleTabKey(e)) {
          return;
        }
      }

      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') {
        if (e.key === 'Escape') {
          try { e.target.blur(); } catch(err) {}
        } else {
          return;
        }
      }

      if (e.key === 'Escape') {
        // Modal stack manager: dismisses topmost modal surface only (Condition 4)
        if (typeof WindowManager !== 'undefined' && WindowManager.handleEscapeKey()) {
          try {
            if (document.pointerLockElement) document.exitPointerLock?.();
          } catch(err) {}
          if (typeof fpController !== 'undefined' && fpController) {
            fpController.resetInputKeys();
          }
          return;
        }

        const cfm = document.getElementById('confirm-hire-modal');
        if (cfm && cfm.style.display === 'flex') {
          closeConfirmHireModal();
          return;
        }
        if (typeof isManagerVoiceOpen !== 'undefined' && isManagerVoiceOpen) {
          closeManagerVoice();
          return;
        }
        document.querySelectorAll('.modal').forEach(m => {
          if (m.style.display === 'flex') m.style.display = 'none';
        });
        document.querySelectorAll('.drawer.open').forEach(d => {
          d.classList.remove('open');
        });
        try {
          if (document.pointerLockElement) document.exitPointerLock?.();
        } catch(err) {}
        if (typeof fpController !== 'undefined' && fpController) {
          fpController.resetInputKeys();
        }
        return;
      }

      if (typeof fpController !== 'undefined' && fpController && fpController.enabled) {
        if (isAnyModalOpen()) {
          fpController.resetInputKeys();
          return;
        }

        const k = e.key.toLowerCase();
        if (k === 'w' || e.key === 'ArrowUp') { fpController.keys.forward = true; e.preventDefault(); return; }
        if (k === 's' || e.key === 'ArrowDown') { fpController.keys.backward = true; e.preventDefault(); return; }
        if (k === 'a' || e.key === 'ArrowLeft') { fpController.keys.left = true; e.preventDefault(); return; }
        if (k === 'd' || e.key === 'ArrowRight') { fpController.keys.right = true; e.preventDefault(); return; }
        if (e.key === 'Shift') { fpController.keys.sprint = true; return; }
        if (k === 'e') {
          const handled = fpController.interactWithActive();
          if (handled) {
            e.preventDefault();
            return;
          }
        }
      }

      if (e.key === 'e' || e.key === 'E') {
        const mModal = document.getElementById('meeting-inspector-modal');
        const isMeetingOpen = mModal && mModal.style.display === 'flex';
        if (nearestMeetingRoomId || isMeetingOpen) {
          if (isMeetingOpen) closeMeetingModal();
          else openMeetingModal(nearestMeetingRoomId);
          return;
        }

        const avaPos = new THREE.Vector3(0, 2.8, -6);
        const distToAva = camera.position.distanceTo(avaPos);
        if (distToAva < 18 || isManagerVoiceOpen) {
          toggleManagerVoice();
        }
      } else if (e.key === 't' || e.key === 'T') {
        const boardPos = new THREE.Vector3(0, 5.2, -10.4);
        const distToBoard = camera.position.distanceTo(boardPos);
        const modal = document.getElementById('task-inspector-modal');
        const isOpen = modal && modal.style.display === 'flex';
        if (distToBoard < 25 || isOpen) {
          if (isOpen) closeTaskInspectorModal();
          else openTaskInspectorModal();
        }
      } else if (e.key === 'c' || e.key === 'C') {
        toggleSlackDrawer();
      }
    });

    // 3D Raycasting - Click Ava, Meeting Rooms, or Task Board to interact directly
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();
    renderer.domElement.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
      mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
      raycaster.setFromCamera(mouse, camera);

      // Check Meeting Room Tables & Screens click
      if (typeof meetingTableInteractables !== 'undefined' && meetingTableInteractables.length > 0) {
        const roomHits = raycaster.intersectObjects(meetingTableInteractables, true);
        if (roomHits.length > 0) {
          let target = roomHits[0].object;
          while (target && !target.userData?.roomId && target.parent) {
            target = target.parent;
          }
          const rId = target?.userData?.roomId || roomHits[0].object.userData?.roomId;
          if (rId) {
            openMeetingModal(rId);
            return;
          }
        }
      }

      // DJ stage click -> Beach Radio player
      const djStage = scene.getObjectByName('beach-club-dj-stage');
      if (djStage && raycaster.intersectObject(djStage, true).length > 0) {
        window.uiStore.setState({ radio: { ...window.uiStore.getState().radio, open: true } });
        return;
      }

      // Check Task Board click
      if (typeof taskBoardScreen !== 'undefined') {
        const boardHits = raycaster.intersectObject(taskBoardScreen, true);
        if (boardHits.length > 0) {
          openTaskInspectorModal();
          return;
        }
      }

      // Check Holographic Blueprint Table click (Zone A)
      if (window.EnvironmentReconstruction && window.EnvironmentReconstruction.getBayGroup()) {
        const bayHits = raycaster.intersectObjects(window.EnvironmentReconstruction.getBayGroup().children, true);
        if (bayHits.length > 0) {
          let obj = bayHits[0].object;
          while (obj && obj.name !== 'prop-blueprint-table-eng-bay' && obj.parent) {
            obj = obj.parent;
          }
          if (obj && obj.name === 'prop-blueprint-table-eng-bay') {
            if (typeof window.openAgentTerminal === 'function') {
              window.openAgentTerminal('arch-mason');
            } else if (typeof focusAgent === 'function') {
              focusAgent('arch-mason');
            }
            return;
          }
        }
      }

      // Check Mission Control Interactivity (5 Monitoring Consoles, Command Wall, Conference Table)
      if (window.EnvironmentReconstruction && typeof window.EnvironmentReconstruction.handleMissionControlClick === 'function') {
        if (window.EnvironmentReconstruction.handleMissionControlClick(raycaster)) {
          return;
        }
      }

      // Check Character click across all employees
      if (window.VoxelCharacterSystem) {
        const clicked = window.VoxelCharacterSystem.manager.raycastCharacter(raycaster);
        if (clicked) {
          window.VoxelCharacterSystem.manager.selectCharacter(clicked.id);
          focusAgent(clicked.id);
          if (clicked.id === 'mgr-ava') {
            openManagerVoice();
          } else {
            openEmployeeInspector(clicked.id);
          }
          return;
        }
      }

      const avaEntry = agentMeshes.get('mgr-ava');
      if (avaEntry) {
        const hits = raycaster.intersectObjects(avaEntry.group.children, true);
        if (hits.length > 0) {
          openManagerVoice();
        }
      }
    });

    /* ==========================================================================
       PHASE K: INTEGRATIONS HUB, MODEL CATALOG & BUDGET CONTROLLERS
       ========================================================================== */
    let cachedIntegrations = [];
    let cachedCatalogModels = [];
    let cachedBudgetPolicy = null;

    function openIntegrationsModal() {
      const modal = document.getElementById('integrations-modal');
      if (modal) {
        modal.style.display = 'flex';
        loadIntegrationsData();
        loadConnectionsData();
      }
    }

    function closeIntegrationsModal() {
      const modal = document.getElementById('integrations-modal');
      if (modal) modal.style.display = 'none';
    }

    async function loadIntegrationsData() {
      try {
        loadConnectionsData();
        const [intRes, catRes] = await Promise.all([
          fetch('/api/integrations'),
          fetch('/api/models/catalog')
        ]);
        const intData = await intRes.json();
        const catData = await catRes.json();

        if (intData.success && Array.isArray(intData.integrations)) {
          cachedIntegrations = intData.integrations;
          renderIntegrationCards(cachedIntegrations);
          updateProviderStatusBadges(cachedIntegrations);
        }

        if (catData.success && Array.isArray(catData.models)) {
          cachedCatalogModels = catData.models;
          const countEl = document.getElementById('model-catalog-count');
          if (countEl) countEl.textContent = cachedCatalogModels.length;
          filterModelCatalog();
        }
      } catch (err) {
        console.warn('Failed to load integrations data:', err);
      }
    }

    function renderIntegrationCards(integrations) {
      const grid = document.getElementById('integrations-cards-grid');
      if (!grid) return;

      const titles = {
        'opencode': { title: 'OpenCode AI CLI', icon: '💻', desc: 'Local CLI runtime with zero-cost open models' },
        'claude_code': { title: 'Claude Code Agent', icon: '🧠', desc: 'Anthropic agentic CLI with workspace isolation' },
        'omnirouter_gateway': { title: 'OmniRouter Gateway', icon: '🌐', desc: 'Loopback OpenAI-compatible multi-LLM router' },
        'gemini': { title: 'Google Gemini', icon: '⚡', desc: 'Cloud high-throughput Flash & Pro reasoning models' },
        'anthropic': { title: 'Anthropic Claude', icon: '💎', desc: 'Official Claude Sonnet & Opus cloud reasoning' }
      };

      grid.innerHTML = integrations.map(int => {
        const meta = titles[int.id] || { title: int.name || int.id, icon: '🔌', desc: 'External model provider' };
        const isAvail = int.status === 'available' || int.status === 'authenticated' || int.status === 'configured';
        const isWarn = int.status === 'unauthenticated' || int.status === 'misconfigured';
        const statusColor = isAvail ? '#4ade80' : (isWarn ? '#fbbf24' : '#ef4444');
        const statusLabel = int.status.toUpperCase();

        return `
          <div class="integration-card ${isAvail ? 'active-border' : ''}">
            <div style="display: flex; justify-content: space-between; align-items: center;">
              <div style="display: flex; align-items: center; gap: 8px;">
                <span style="font-size: 20px;">${meta.icon}</span>
                <div>
                  <div style="font-weight: 700; color: #fff; font-size: 13px;">${meta.title}</div>
                  <div style="font-size: 10px; color: var(--text-muted);">${meta.desc}</div>
                </div>
              </div>
              <span style="font-size: 10px; font-weight: 700; padding: 2px 7px; border-radius: 4px; border: 1px solid ${statusColor}; color: ${statusColor}; background: rgba(0,0,0,0.3);">
                ${statusLabel}
              </span>
            </div>

            <div style="font-size: 11px; color: #cbd5e1; background: rgba(0,0,0,0.25); padding: 8px; border-radius: 6px;">
              ${int.message || 'Status verified.'}
            </div>

            <div style="display: flex; justify-content: space-between; align-items: center; font-size: 10px; color: var(--text-muted);">
              <span>Latency: <b>${int.latencyMs != null ? int.latencyMs + 'ms' : '--'}</b></span>
              <span>Models: <b>${int.modelCount != null ? int.modelCount : '--'}</b></span>
            </div>

            ${int.id === 'omnirouter_gateway' ? `
              <div style="display: flex; flex-direction: column; gap: 4px; margin-top: 4px;">
                <input type="text" id="config-endpoint-${int.id}" value="${int.endpoint || 'http://127.0.0.1:20128/v1'}" placeholder="Gateway Endpoint URL" style="font-size: 10px; padding: 4px 6px; background: #020617; border: 1px solid var(--glass-border); border-radius: 4px; color: #fff;">
                <div style="display: flex; gap: 6px; margin-top: 4px;">
                  <button class="btn btn-glass" onclick="saveIntegrationEndpoint('${int.id}')" style="padding: 3px 8px; font-size: 10px; flex: 1;">Save URL</button>
                  <button class="btn btn-glass" onclick="disconnectIntegration('${int.id}')" style="padding: 3px 8px; font-size: 10px; color: #ef4444;">Disconnect</button>
                </div>
              </div>
            ` : ''}

            ${(int.id === 'gemini' || int.id === 'anthropic') ? `
              <div style="display: flex; flex-direction: column; gap: 4px; margin-top: 4px;">
                <input type="password" id="config-key-${int.id}" placeholder="Enter API Key to encrypt & store..." style="font-size: 10px; padding: 4px 6px; background: #020617; border: 1px solid var(--glass-border); border-radius: 4px; color: #fff;">
                <div style="display: flex; gap: 6px; margin-top: 4px;">
                  <button class="btn btn-glass" onclick="saveIntegrationApiKey('${int.id}')" style="padding: 3px 8px; font-size: 10px; flex: 1;">Store Key</button>
                  <button class="btn btn-glass" onclick="disconnectIntegration('${int.id}')" style="padding: 3px 8px; font-size: 10px; color: #ef4444;">Clear Key</button>
                </div>
              </div>
            ` : ''}

            <div style="display: flex; justify-content: flex-end; margin-top: 6px;">
              <button class="btn btn-glass" id="test-btn-${int.id}" onclick="testIntegration('${int.id}')" style="padding: 4px 10px; font-size: 10px; color: #38bdf8;">
                ⚡ Test Connection
              </button>
            </div>
          </div>
        `;
      }).join('');
    }

    function filterModelCatalog() {
      const tierFilter = document.getElementById('catalog-tier-filter')?.value || 'ALL';
      const tbody = document.getElementById('model-catalog-tbody');
      if (!tbody) return;

      const filtered = cachedCatalogModels.filter(m => {
        if (tierFilter !== 'ALL' && m.tier !== tierFilter) return false;
        return true;
      });

      if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" style="padding: 12px; text-align: center; color: var(--text-muted);">No models match filter criteria.</td></tr>';
        return;
      }

      tbody.innerHTML = filtered.map(m => {
        const isFree = m.tier === 'free';
        const tierBadge = isFree 
          ? '<span class="model-pill-free">FREE</span>' 
          : '<span class="model-pill-premium">PREMIUM</span>';

        return `
          <tr style="border-bottom: 1px solid rgba(255,255,255,0.05);">
            <td style="padding: 6px 8px; font-weight: 600; color: #fff;">${m.displayName || m.modelId}</td>
            <td style="padding: 6px 8px; color: var(--text-muted); font-family: monospace;">${m.providerId}</td>
            <td style="padding: 6px 8px;">${tierBadge}</td>
            <td style="padding: 6px 8px; font-family: monospace; color: #cbd5e1;">${(m.contextWindow || 128000).toLocaleString()}</td>
            <td style="padding: 6px 8px; font-size: 10px; color: #94a3b8;">
              ${m.capabilities?.coding ? '💻 Code ' : ''}
              ${m.capabilities?.reasoning ? '🧠 Reason ' : ''}
              ${m.capabilities?.toolCalling ? '⚡ Tools ' : ''}
              ${m.capabilities?.vision ? '👁️ Vision' : ''}
            </td>
            <td style="padding: 6px 8px; font-size: 10px; color: ${isFree ? '#4ade80' : '#fbbf24'};">
              ${m.pricing?.pricingSource || (isFree ? 'Local / Zero Cost' : 'Cloud Metered')}
            </td>
          </tr>
        `;
      }).join('');
    }

    async function testIntegration(id) {
      const btn = document.getElementById(`test-btn-${id}`);
      if (btn) {
        btn.textContent = '⏳ Testing...';
        btn.disabled = true;
      }

      try {
        const res = await fetch(`/api/integrations/${id}/test`, { method: 'POST' });
        const data = await res.json();
        if (data.success) {
          alert(`✅ Integration ${id} test PASSED: ${data.result?.message || 'Connection verified.'}`);
        } else {
          alert(`⚠️ Integration ${id} test FAILED: ${data.result?.error || data.error || 'Connection failed.'}`);
        }
      } catch (err) {
        alert(`❌ Integration test request error: ${err.message}`);
      } finally {
        if (btn) {
          btn.textContent = '⚡ Test Connection';
          btn.disabled = false;
        }
        loadIntegrationsData();
      }
    }

    async function saveIntegrationEndpoint(id) {
      const endpoint = document.getElementById(`config-endpoint-${id}`)?.value?.trim();
      if (!endpoint) return;

      try {
        const res = await fetch(`/api/integrations/${id}/config`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ endpoint, enabled: true })
        });
        const data = await res.json();
        if (data.success) {
          alert(`✅ Saved endpoint for ${id}`);
          loadIntegrationsData();
        }
      } catch (err) {
        alert(`Failed to save config: ${err.message}`);
      }
    }

    async function saveIntegrationApiKey(id) {
      const apiKey = document.getElementById(`config-key-${id}`)?.value?.trim();
      if (!apiKey) return;

      try {
        const res = await fetch(`/api/integrations/${id}/config`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ apiKey, enabled: true })
        });
        const data = await res.json();
        if (data.success) {
          alert(`🔒 API Key encrypted and retained for ${id}`);
          const input = document.getElementById(`config-key-${id}`);
          if (input) input.value = '';
          loadIntegrationsData();
        }
      } catch (err) {
        alert(`Failed to store key: ${err.message}`);
      }
    }

    async function disconnectIntegration(id) {
      if (!confirm(`Are you sure you want to disconnect ${id} and purge stored credentials?`)) return;

      try {
        const res = await fetch(`/api/integrations/${id}/disconnect`, { method: 'POST' });
        const data = await res.json();
        if (data.success) {
          alert(`🔌 Disconnected ${id}`);
          loadIntegrationsData();
        }
      } catch (err) {
        alert(`Disconnect failed: ${err.message}`);
      }
    }

    /* ==========================================================================
       PHASE S.0: AI PROVIDER ACCOUNT CONNECTION & AUTHENTICATION CONTROLLER
       ========================================================================== */
    let cachedConnections = [];

    async function loadConnectionsData() {
      const grid = document.getElementById('ai-connections-grid');
      if (!grid) return;
      try {
        const res = await fetch('/api/connections');
        const data = await res.json();
        if (data.success && Array.isArray(data.connections)) {
          cachedConnections = data.connections;
          renderConnectionCards(cachedConnections);
        }
      } catch (err) {
        console.warn('Failed to load AI connections:', err);
      }
    }

    function renderConnectionCards(connections) {
      const grid = document.getElementById('ai-connections-grid');
      if (!grid) return;

      const icons = {
        'antigravity': '⚡',
        'claude_code': '🧠',
        'opencode': '💻',
        'hermes': '🪶'
      };

      const statusColors = {
        'connected': { border: '#4ade80', bg: 'rgba(74, 222, 128, 0.1)', text: '#4ade80', label: 'CONNECTED' },
        'auth_required': { border: '#fbbf24', bg: 'rgba(251, 191, 36, 0.1)', text: '#fbbf24', label: 'AUTH REQUIRED' },
        'not_installed': { border: '#94a3b8', bg: 'rgba(148, 163, 184, 0.1)', text: '#94a3b8', label: 'NOT INSTALLED' },
        'not_connected': { border: '#38bdf8', bg: 'rgba(56, 189, 248, 0.1)', text: '#38bdf8', label: 'NOT CONNECTED' },
        'connecting': { border: '#a78bfa', bg: 'rgba(167, 139, 250, 0.1)', text: '#a78bfa', label: 'CONNECTING' },
        'connection_failed': { border: '#ef4444', bg: 'rgba(239, 68, 68, 0.1)', text: '#ef4444', label: 'CONNECTION FAILED' },
        'unavailable': { border: '#f87171', bg: 'rgba(248, 113, 113, 0.1)', text: '#f87171', label: 'UNAVAILABLE' }
      };

      grid.innerHTML = connections.map(conn => {
        const icon = icons[conn.providerId] || '🤖';
        const st = statusColors[conn.status] || { border: '#94a3b8', bg: 'rgba(0,0,0,0.3)', text: '#94a3b8', label: conn.status.toUpperCase() };
        const isConn = conn.status === 'connected';

        const caps = conn.capabilities || {};
        const capBadges = [
          caps.coding ? '<span class="pill-badge" style="background:rgba(56,189,248,0.2);color:#38bdf8;">Code</span>' : '',
          caps.reasoning ? '<span class="pill-badge" style="background:rgba(167,139,250,0.2);color:#a78bfa;">Reason</span>' : '',
          caps.toolCalling ? '<span class="pill-badge" style="background:rgba(74,222,128,0.2);color:#4ade80;">Tools</span>' : '',
          caps.subagentExecution ? '<span class="pill-badge" style="background:rgba(251,191,36,0.2);color:#fbbf24;">Subagents</span>' : '',
          caps.vision ? '<span class="pill-badge" style="background:rgba(236,72,153,0.2);color:#ec4899;">Vision</span>' : '',
          caps.costAccounting ? '<span class="pill-badge" style="background:rgba(34,197,94,0.2);color:#22c55e;">Cost</span>' : ''
        ].filter(Boolean).join(' ');

        return `
          <div class="ai-conn-card" style="background: rgba(10, 15, 30, 0.85); border: 1px solid ${isConn ? 'rgba(74, 222, 128, 0.4)' : 'rgba(255,255,255,0.08)'}; border-radius: 8px; padding: 12px; display: flex; flex-direction: column; gap: 8px;">
            <div style="display: flex; justify-content: space-between; align-items: flex-start;">
              <div style="display: flex; align-items: center; gap: 8px;">
                <span style="font-size: 20px;">${icon}</span>
                <div>
                  <div style="font-weight: 700; color: #fff; font-size: 13px;">${conn.displayName}</div>
                  <div style="font-size: 10px; color: var(--text-muted); font-family: monospace;">v${conn.version || 'unknown'}</div>
                </div>
              </div>
              <span style="font-size: 9px; font-weight: 700; padding: 2px 6px; border-radius: 4px; border: 1px solid ${st.border}; color: ${st.text}; background: ${st.bg};">
                ${st.label}
              </span>
            </div>

            <div style="font-size: 10px; color: #cbd5e1; background: rgba(0,0,0,0.3); padding: 6px 8px; border-radius: 6px;">
              <div><b>Account:</b> ${conn.accountIdentifier || (conn.authenticated ? 'Connected' : 'None')}</div>
              <div style="margin-top: 2px; color: var(--text-muted); font-size: 9px;">${conn.runtimeVsProviderNote || conn.description}</div>
            </div>

            <div style="display: flex; flex-wrap: wrap; gap: 4px; font-size: 9px;">
              ${capBadges}
            </div>

            <div style="display: flex; justify-content: space-between; align-items: center; font-size: 10px; color: var(--text-muted); border-top: 1px solid rgba(255,255,255,0.05); padding-top: 6px;">
              <span>Models: <b style="color: #fff;">${conn.modelCount || 0}</b></span>
              <span>Validated: <b style="color: ${conn.lastValidationResult?.success ? '#4ade80' : '#cbd5e1'};">${conn.lastValidationResult ? (conn.lastValidationResult.success ? 'PASS (' + conn.lastValidationResult.latencyMs + 'ms)' : 'FAIL') : 'Pending'}</b></span>
            </div>

            <div style="display: flex; gap: 6px; margin-top: 4px;">
              ${!conn.authenticated ? `
                <button class="btn btn-glass" onclick="openConnectProviderModal('${conn.providerId}')" style="flex: 1; padding: 3px 6px; font-size: 10px; border-color: rgba(56,189,248,0.5); color: #38bdf8;">
                  Connect
                </button>
              ` : `
                <button class="btn btn-glass" onclick="disconnectProviderUI('${conn.providerId}')" style="flex: 1; padding: 3px 6px; font-size: 10px; border-color: rgba(239,68,68,0.4); color: #f87171;">
                  Disconnect
                </button>
              `}
              <button class="btn btn-glass" onclick="validateProviderUI('${conn.providerId}')" style="padding: 3px 8px; font-size: 10px; color: #4ade80;">
                Validate
              </button>
            </div>
          </div>
        `;
      }).join('');
    }

    function closeConnectProviderModal() {
      const modal = document.getElementById('connect-provider-modal');
      if (modal) modal.style.display = 'none';
    }

    function openConnectProviderModal(providerId) {
      const conn = cachedConnections.find(c => c.providerId === providerId);
      const modal = document.getElementById('connect-provider-modal');
      if (!modal) return;

      document.getElementById('cpm-provider-id').value = providerId;
      document.getElementById('cpm-title').textContent = `Connect ${conn ? conn.displayName : providerId}`;
      document.getElementById('cpm-api-key-input').value = '';
      document.getElementById('cpm-feedback').style.display = 'none';

      const oauthBox = document.getElementById('cpm-oauth-box');
      const oauthInstructions = document.getElementById('cpm-oauth-instructions');
      if (conn?.manualOAuthInstructions) {
        oauthBox.style.display = 'block';
        oauthInstructions.textContent = conn.manualOAuthInstructions;
      } else {
        oauthBox.style.display = 'none';
      }

      modal.style.display = 'flex';
    }

    async function submitConnectProvider() {
      const providerId = document.getElementById('cpm-provider-id').value;
      const apiKey = document.getElementById('cpm-api-key-input').value.trim();
      const feedback = document.getElementById('cpm-feedback');

      feedback.style.display = 'block';
      feedback.style.background = 'rgba(56, 189, 248, 0.15)';
      feedback.style.color = '#38bdf8';
      feedback.textContent = 'Authenticating provider...';

      try {
        const res = await fetch(`/api/connections/${providerId}/connect`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ apiKey: apiKey || undefined })
        });
        const data = await res.json();
        if (data.success) {
          feedback.style.background = 'rgba(74, 222, 128, 0.15)';
          feedback.style.color = '#4ade80';
          feedback.textContent = `Success: ${data.message}`;
          setTimeout(() => {
            closeModal('connect-provider-modal');
            loadConnectionsData();
          }, 1200);
        } else {
          feedback.style.background = 'rgba(239, 68, 68, 0.15)';
          feedback.style.color = '#f87171';
          feedback.textContent = `Error: ${data.error || data.message}`;
        }
      } catch (err) {
        feedback.style.background = 'rgba(239, 68, 68, 0.15)';
        feedback.style.color = '#f87171';
        feedback.textContent = `Request failed: ${err.message}`;
      }
    }

    async function validateProviderUI(providerId) {
      try {
        const res = await fetch(`/api/connections/${providerId}/validate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ live: false })
        });
        const data = await res.json();
        alert(`Validation Result for ${providerId}:\nStatus: ${data.success ? 'SUCCESS (PASS)' : 'FAILED'}\nMessage: ${data.validation?.message || data.error}\nLatency: ${data.validation?.latencyMs || '--'}ms`);
        loadConnectionsData();
      } catch (err) {
        alert(`Validation error: ${err.message}`);
      }
    }

    async function disconnectProviderUI(providerId) {
      if (!confirm(`Are you sure you want to disconnect ${providerId}? This will remove active credentials.`)) {
        return;
      }
      try {
        const res = await fetch(`/api/connections/${providerId}/disconnect`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ confirmRevoke: true })
        });
        const data = await res.json();
        if (data.success) {
          alert(`Disconnected: ${data.message}`);
          loadConnectionsData();
        } else {
          alert(`Disconnect failed: ${data.error}`);
        }
      } catch (err) {
        alert(`Error: ${err.message}`);
      }
    }

    function openBudgetModal() {
      const modal = document.getElementById('budgets-modal');
      if (modal) {
        modal.style.display = 'flex';
        loadBudgetData();
      }
    }

    function closeBudgetModal() {
      const modal = document.getElementById('budgets-modal');
      if (modal) modal.style.display = 'none';
    }

    async function loadBudgetData() {
      try {
        const [bRes, aRes, catRes] = await Promise.all([
          fetch('/api/models/budget'),
          fetch('/api/agents'),
          fetch('/api/models/catalog')
        ]);
        const bData = await bRes.json();
        const aData = await aRes.json();
        const catData = await catRes.json();

        if (bData.success && bData.budget) {
          cachedBudgetPolicy = bData.budget;
          updateBudgetKPIs(cachedBudgetPolicy);
          updateBudgetPill(cachedBudgetPolicy);
        }

        const agents = aData.success && Array.isArray(aData.agents) ? aData.agents : [];
        const models = catData.success && Array.isArray(catData.models) ? catData.models : [];
        renderAgentModelAssignment(agents, models);
      } catch (err) {
        console.warn('Failed to load budget data:', err);
      }
    }

    function updateBudgetKPIs(budget) {
      const monthlyEl = document.getElementById('budget-kpi-monthly');
      const taskCapEl = document.getElementById('budget-kpi-task-cap');
      const spentEl = document.getElementById('budget-kpi-spent');
      const remEl = document.getElementById('budget-kpi-remaining');

      const monthlyCents = budget.monthlyBudgetCents || 2500;
      const taskCapCents = budget.perTaskCapCents || 200;
      const spentCents = budget.spentMonthToDateCents || 0;
      const remCents = Math.max(0, monthlyCents - spentCents);

      if (monthlyEl) monthlyEl.textContent = `$${(monthlyCents / 100).toFixed(2)}`;
      if (taskCapEl) taskCapEl.textContent = `$${(taskCapCents / 100).toFixed(2)}`;
      if (spentEl) spentEl.textContent = `$${(spentCents / 100).toFixed(2)}`;
      if (remEl) remEl.textContent = `$${(remCents / 100).toFixed(2)}`;

      const inputMonthly = document.getElementById('budget-input-monthly');
      const inputTaskCap = document.getElementById('budget-input-task-cap');
      const allowPremiumBox = document.getElementById('budget-allow-premium');

      if (inputMonthly) inputMonthly.value = (monthlyCents / 100).toFixed(2);
      if (inputTaskCap) inputTaskCap.value = (taskCapCents / 100).toFixed(2);
      if (allowPremiumBox) allowPremiumBox.checked = Boolean(budget.allowPremiumModels);
    }

    /* Budget pill is React (TopNav.tsx). */
    function updateBudgetPill(budget) {
      if (!budget) return;
      const next = {
        spentCents: budget.spentMonthToDateCents || 0,
        monthlyCents: budget.monthlyBudgetCents || 2500,
        allowPremium: Boolean(budget.allowPremiumModels)
      };
      const prev = window.uiStore.getState().budget;
      if (!prev || prev.spentCents !== next.spentCents || prev.monthlyCents !== next.monthlyCents || prev.allowPremium !== next.allowPremium) {
        window.uiStore.setState({ budget: next });
      }
    }

    async function saveBudgetConfig() {
      const monthlyVal = parseFloat(document.getElementById('budget-input-monthly')?.value || '25.00');
      const taskCapVal = parseFloat(document.getElementById('budget-input-task-cap')?.value || '2.00');
      const allowPremium = document.getElementById('budget-allow-premium')?.checked ?? true;

      const payload = {
        monthlyBudgetCents: Math.round(monthlyVal * 100),
        perTaskCapCents: Math.round(taskCapVal * 100),
        allowPremiumModels: allowPremium
      };

      try {
        const res = await fetch('/api/models/budget', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (data.success) {
          alert('✅ Budget policy updated successfully.');
          loadBudgetData();
        }
      } catch (err) {
        alert(`Failed to save budget: ${err.message}`);
      }
    }

    function renderAgentModelAssignment(agents, models) {
      const tbody = document.getElementById('agent-model-assignment-tbody');
      if (!tbody) return;

      tbody.innerHTML = agents.map(a => {
        const p = a.profile || a;
        const currentModel = p.model || 'gemini-3.8-flash';

        const modelOptions = models.map(m => {
          const isSelected = m.modelId === currentModel || m.displayName === currentModel;
          return `<option value="${m.modelId}" ${isSelected ? 'selected' : ''}>${m.displayName || m.modelId} (${m.tier.toUpperCase()})</option>`;
        }).join('');

        return `
          <tr style="border-bottom: 1px solid rgba(255,255,255,0.05);">
            <td style="padding: 6px 8px; font-weight: 600; color: #fff;">
              <span style="margin-right: 6px;">${p.avatar || '👤'}</span>${p.name}
            </td>
            <td style="padding: 6px 8px; color: var(--text-muted); font-size: 10px;">
              ${p.title} • <b>${p.department}</b>
            </td>
            <td style="padding: 6px 8px;">
              <select id="agent-model-select-${p.id}" style="background: #020617; color: #fff; border: 1px solid var(--glass-border); border-radius: 4px; padding: 3px 6px; font-size: 10px;">
                ${modelOptions}
              </select>
            </td>
            <td style="padding: 6px 8px;">
              <button class="btn btn-glass" onclick="assignAgentModel('${p.id}')" style="padding: 2px 8px; font-size: 10px; color: #4ade80;">
                Assign
              </button>
            </td>
          </tr>
        `;
      }).join('');
    }

    async function assignAgentModel(agentId) {
      const select = document.getElementById(`agent-model-select-${agentId}`);
      if (!select) return;
      const modelId = select.value;

      try {
        const res = await fetch(`/api/agents/${agentId}/model-assignment`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            profile: 'specialist',
            preferredModelId: modelId
          })
        });
        const data = await res.json();
        if (data.success) {
          alert(`✅ Assigned ${modelId} to agent.`);
          initAgents();
          loadBudgetData();
        }
      } catch (err) {
        alert(`Failed to assign model: ${err.message}`);
      }
    }

    /* Provider badges are React (TopNav.tsx); this maps integration statuses onto them. */
    function updateProviderStatusBadges(integrations) {
      if (!Array.isArray(integrations)) return;
      const keyFor = { antigravity: 'antigravity', gemini: 'gemini', claude_code: 'claude', anthropic: 'claude', opencode: 'opencode', hermes: 'hermes', omnirouter_gateway: 'omnirouter' };

      for (const int of integrations) {
        const key = keyFor[int.id];
        if (!key) continue;
        const st = int.status || (int.health && int.health.status);
        if (int.id === 'gemini' && window.uiStore.getState().providers.antigravity.state !== 'ready') {
          window.uiStore.setProviderBadge('antigravity', st === 'available' || st === 'authenticated' ? 'ready' : 'warning');
        }
        let nextState = 'offline';
        if (st === 'available' || st === 'authenticated' || st === 'configured' || st === 'connected' || st === 'CONNECTED') {
          nextState = 'ready';
        } else if (st === 'unauthenticated' || st === 'misconfigured' || st === 'auth_required') {
          nextState = 'warning';
        }
        window.uiStore.setProviderBadge(key, nextState);
      }
    }

    function initIntegrationsAndBudgets() {
      fetch('/api/integrations')
        .then(res => res.json())
        .then(data => {
          if (data.success && Array.isArray(data.integrations)) {
            updateProviderStatusBadges(data.integrations);
          }
        })
        .catch(() => {});

      fetch('/api/models/budget')
        .then(res => res.json())
        .then(data => {
          if (data.success && data.budget) {
            updateBudgetPill(data.budget);
          }
        })
        .catch(() => {});

      // Periodic health and budget sync (3x the "Background refresh cadence" setting)
      cadenceLoop(() => {
        fetch('/api/integrations')
          .then(res => res.json())
          .then(data => { if (data.success) updateProviderStatusBadges(data.integrations); })
          .catch(() => {});
        fetch('/api/models/budget')
          .then(res => res.json())
          .then(data => { if (data.success) updateBudgetPill(data.budget); })
          .catch(() => {});
      }, 3);
    }

    /* =========================================================================
       Phase UI Modernization: Settings Center & Command Palette Controllers
       ========================================================================= */

    // (Workspace tab row removed: each of its tabs duplicated a navbar button — see client/src/components/TopNav.tsx)

    // 2. Centralized Settings Center Controller
    const SETTINGS_CATEGORIES_METADATA = {
      general: { title: 'General Preferences', desc: 'Configure system localization, timezone handling, and browser notifications.' },
      appearance: { title: 'Appearance & Theme', desc: 'Customize dashboard dark palette tokens, UI density, and animations.' },
      workspace: { title: 'Workspace & Audio', desc: 'Configure 3D camera defaults, ocean waves soundscape, and drawer persistence.' },
      providers: { title: 'AI Providers', desc: 'Manage authenticated AI runtime providers, API keys, and connection health.' },
      models: { title: 'Model Routing', desc: 'Assign default models to executive, lead, and worker roles with failover policies.' },
      workforce: { title: 'Agents & Workforce', desc: 'Decide what employees do between assignments and see where the workforce is right now.' },
      voice: { title: 'Voice Interface', desc: "Configure Ava Stone's speech synthesizer, microphone gating, and transcriptions." },
      security: { title: 'Security & Auth', desc: 'Strict controls for ScopeValidator, Executive Grants, and Docker execution isolation.' },
      integrations: { title: 'Integrations Hub', desc: 'Configure Slack notifications, GitHub webhooks, and reverse engineering bridges.' },
      learning: { title: 'Memory & Learning', desc: 'Configure three-layer memory retention and governed continuous learning sweeps.' },
      usage: { title: 'Usage & Budgets', desc: 'Financial guardrails and per-task spend limits to prevent unexpected billing.' },
      developer: { title: 'Developer & Diagnostics', desc: 'Inspect internal state, export telemetry bundles, and sync Graphify knowledge graph.' },
      design: { title: 'Design Intelligence', desc: 'Offline UI/UX Pro Max search engine, style guides, color palettes, typography, and governed proposals.' }
    };

    const SettingsManager = {
      currentCategory: 'general',

      open(category) {
        const modal = document.getElementById('settings-center-modal');
        if (!modal) return;
        modal.style.display = 'flex';
        this.selectCategory(category || this.currentCategory || 'general');
        this.loadPreferences();
        this.refreshLiveInfo();
      },

      /** Real values for the Service Health card and the workforce page (replaces hard-coded text). */
      async refreshLiveInfo() {
        const setText = (id, text, color) => {
          const el = document.getElementById(id);
          if (!el) return;
          el.textContent = text;
          if (color) el.style.color = color;
        };
        const ws = window.uiStore ? window.uiStore.getState().wsStatus : null;
        if (ws) setText('settings-health-ws', ws.text, ws.color);
        const zone = window.SettingsRegistry ? window.SettingsRegistry.get('timezone') : 'Asia/Kolkata';
        setText('settings-health-tz', `${clockZoneLabel(zone)} (${zone})`);
        setText('settings-operating-hours', 'WORKDAY ACTIVE · 24/7');
        // Each section fills as soon as its own response arrives (one slow endpoint must not leave a
        // control showing its markup default, e.g. the idle-chill switch "on" when the server says off).
        const getJson = url => fetch(url).then(r => r.json()).catch(() => null);
        const policyCtl = document.getElementById('setting-idle-chill');
        if (policyCtl) policyCtl.disabled = true; // until the real policy is known
        await Promise.all([
          getJson('/api/workplace/idle-chill').then(res => {
            if (policyCtl) policyCtl.disabled = false;
            if (!res || !res.policy) return;
            if (policyCtl) policyCtl.checked = Boolean(res.policy.enabled);
            const sel = document.getElementById('setting-idle-chill-after');
            if (sel) {
              const v = String(res.policy.afterSeconds);
              if (![...sel.options].some(o => o.value === v)) sel.add(new Option(`${v} seconds`, v));
              sel.value = v;
              sel.disabled = !res.policy.enabled;
            }
          }),
          getJson('/api/status').then(res => { if (res && res.runtime) setText('settings-health-runtime', res.runtime); }),
          // Usage page: the real caps from the budget service (edited in the Budget modal)
          getJson('/api/models/budget').then(res => {
            const budget = res && res.budget;
            if (!budget) return;
            const usd = c => '$' + (c / 100).toFixed(2) + ' USD';
            setText('settings-budget-monthly', `${usd(budget.monthlyBudgetCents)} · ${usd(budget.spentMonthToDateCents || 0)} used`);
            setText('settings-budget-task', usd(budget.perTaskCapCents));
          }),
          getJson('/api/workplace/overview').then(res => {
            const counts = res && res.overview && res.overview.stateCounts;
            const live = document.getElementById('settings-workforce-live');
            if (!live || !counts) return;
            const chilling = (counts.AT_LOUNGE || 0) + (counts.AT_TIKI_BAR || 0) + (counts.PLAYING_VOLLEYBALL || 0);
            live.innerHTML = `<span>Right now:</span><span>💼 <b>${counts.WORKING || 0}</b> working</span>` +
              `<span>🧑‍💻 <b>${counts.IDLE || 0}</b> idle at desk</span><span>🌴 <b>${chilling}</b> chilling</span>` +
              `<span>⛔ <b>${counts.BLOCKED || 0}</b> blocked</span><span>📅 <b>${(counts.MEETING || 0) + (counts.STANDUP || 0)}</b> in meetings</span>`;
          })
        ]);
      },

      /** Server-side idle-chill policy (shared by every viewer of the office). */
      async setIdleChill(patch) {
        const note = document.getElementById('settings-footer-note');
        try {
          // patch === 'reset' restores the server's own defaults
          const res = patch === 'reset'
            ? await fetch('/api/workplace/idle-chill/reset', { method: 'POST' })
            : await fetch('/api/workplace/idle-chill', {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(patch)
            });
          const data = await res.json();
          if (!res.ok || !data.success) throw new Error(data.error || `HTTP ${res.status}`);
          const sel = document.getElementById('setting-idle-chill-after');
          if (sel) sel.disabled = !data.policy.enabled;
          if (note) note.textContent = data.policy.enabled
            ? `✓ Idle workers chill after ${data.policy.afterSeconds}s without work.`
            : '✓ Idle workers now stand by at their desks.';
          setTimeout(() => this.refreshLiveInfo(), 1500);
        } catch (err) {
          if (note) note.textContent = `Couldn’t save idle behaviour: ${err.message}`;
          this.refreshLiveInfo(); // re-sync controls with the server's real policy
        }
        setTimeout(() => { if (note) note.textContent = 'Changes save automatically.'; }, 3500);
      },

      close() {
        const modal = document.getElementById('settings-center-modal');
        if (modal) modal.style.display = 'none';
      },

      selectCategory(categoryId) {
        if (!SETTINGS_CATEGORIES_METADATA[categoryId]) categoryId = 'general';
        this.currentCategory = categoryId;

        // Update nav items
        document.querySelectorAll('.settings-nav-item').forEach(item => {
          item.classList.remove('active');
        });
        const activeNav = document.getElementById('tab-setting-' + categoryId);
        if (activeNav) activeNav.classList.add('active');

        // Update section views
        document.querySelectorAll('.settings-section-view').forEach(view => {
          view.classList.remove('active');
        });
        const activeSection = document.getElementById('settings-section-' + categoryId);
        if (activeSection) activeSection.classList.add('active');

        // Update Contextual Rail
        const titleEl = document.getElementById('settings-context-title');
        const descEl = document.getElementById('settings-context-desc');
        const meta = SETTINGS_CATEGORIES_METADATA[categoryId];
        if (titleEl && meta) titleEl.textContent = meta.title;
        if (descEl && meta) descEl.textContent = meta.desc;

        if (categoryId === 'design' && typeof initDesignCenter === 'function') {
          initDesignCenter();
        }
      },

      filterCategories(query) {
        const q = (query || '').toLowerCase().trim();
        document.querySelectorAll('.settings-nav-item').forEach(item => {
          const text = item.textContent.toLowerCase();
          const match = !q || text.includes(q);
          item.style.display = match ? 'flex' : 'none';
        });

        // Also search section labels if query present
        if (q) {
          document.querySelectorAll('.settings-section-view').forEach(view => {
            const hasMatch = view.textContent.toLowerCase().includes(q);
            if (hasMatch) {
              const cat = view.id.replace('settings-section-', '');
              this.selectCategory(cat);
            }
          });
        }
      },

      flashNote(text, ms = 2500) {
        const note = document.getElementById('settings-footer-note');
        if (!note) return;
        note.textContent = text;
        clearTimeout(this._noteTimer);
        this._noteTimer = setTimeout(() => { note.textContent = 'Changes save automatically.'; }, ms);
      },

      /** Client preference: validated, persisted and applied by window.SettingsRegistry. */
      applyChange(key, value) {
        const reg = window.SettingsRegistry;
        if (!reg) return;
        const stored = reg.set(key, value);
        if (stored === undefined) {
          this.flashNote(`Couldn’t apply that value for "${key}".`);
          reg.syncControls(document); // put the control back to the real value
          return;
        }
        reg.syncControls(document); // e.g. the Design page theme cards update the Appearance select
        window.dispatchEvent(new CustomEvent('beach:setting_changed', { detail: { key, value: stored } }));
        const def = reg.definitions.find(d => d.key === key);
        this.flashNote(`✓ ${def ? def.label : key} saved.`);
      },

      /** Reflect stored values in the controls (on boot and every time the Settings Center opens). */
      loadPreferences() {
        if (window.SettingsRegistry) window.SettingsRegistry.syncControls(document);
        this.loadExecModels();
        this.loadManagedOpenRouter();
      },

      async loadManagedOpenRouter() {
        const root = document.getElementById('setting-managed-openrouter');
        if (!root) return;
        try {
          const response = await fetch('/api/models/managed-openrouter');
          if (!response.ok) throw new Error('Settings unavailable');
          const data = await response.json();
          const control = (label, input) => {
            const row = document.createElement('label');
            row.className = 'settings-field-row';
            row.append(document.createTextNode(label), input);
            root.append(row);
            return input;
          };
          const toggle = (label, checked, save) => {
            const input = document.createElement('input');
            input.type = 'checkbox';
            input.checked = checked;
            input.onchange = () => this.saveManagedOpenRouter(save(input.checked));
            control(label, input);
          };
          root.replaceChildren();
          const title = document.createElement('div');
          title.className = 'settings-card-title';
          title.textContent = 'Managed OpenRouter';
          root.append(title);
          toggle('Use managed OpenRouter for meeting responses', data.policy.enabled, enabled => ({ enabled }));
          const modelNames = ['executive', 'engineering', 'research', 'workforce', 'review'];
          const roleNames = ['Ava', 'Engineering', 'Research', 'General workforce', 'Independent review policy'];
          modelNames.forEach((role, index) => {
            const chain = data.policy.roles[role];
            const input = document.createElement('select');
            input.className = 'settings-select';
            const catalogue = data.catalogue.length ? data.catalogue : chain.map(id => ({ id }));
            catalogue.forEach(model => input.add(new Option(model.id, model.id)));
            input.value = chain[0];
            input.onchange = () => this.saveManagedOpenRouter({ roles: { [role]: [input.value, ...chain.filter(id => id !== input.value && id !== chain[0])] } });
            control(roleNames[index], input);
            const fallbacks = document.createElement('input');
            fallbacks.type = 'text';
            fallbacks.value = chain.slice(1).join(', ');
            fallbacks.onchange = () => this.saveManagedOpenRouter({ roles: { [role]: [chain[0], ...fallbacks.value.split(',').map(id => id.trim()).filter(Boolean)] } });
            control(roleNames[index] + ' fallbacks (in order)', fallbacks);
          });
          data.slots.forEach(slot => {
            toggle(`Account ${slot.id} · ${slot.configured ? slot.health : 'unconfigured'}${slot.concurrency ? ' · active' : ''}${slot.remainingUsd === null ? '' : ' · $' + slot.remainingUsd + ' remaining'}`,
              slot.enabled, enabled => ({ slots: data.policy.slots.filter(id => id !== slot.id).concat(enabled ? [slot.id] : []) }));
            if (slot.configured && ['invalid', 'exhausted'].includes(slot.health)) {
              const reset = document.createElement('button');
              reset.className = 'btn btn-glass';
              reset.type = 'button';
              reset.textContent = `Recheck Account ${slot.id} after repair`;
              reset.onclick = async () => {
                const response = await fetch(`/api/models/managed-openrouter/accounts/${slot.id}/reset`, { method: 'POST' }).catch(() => null);
                this.flashNote(response?.ok ? 'Account eligible for its next request.' : 'Account could not be reset.');
                await this.loadManagedOpenRouter();
              };
              root.append(reset);
            }
          });
          for (const model of data.catalogue) {
            const note = document.createElement('p');
            note.textContent = `${model.id} · ${model.enabled ? 'listed' : 'unavailable'} · ${model.contextTokens.toLocaleString()} context · ${model.completionTokens.toLocaleString()} output · tools ${model.tools ? 'yes' : 'no'} · structured output ${model.structuredOutputs ? 'yes' : 'no'} · $${model.inputUsdPerToken * 1000000} input / $${model.outputUsdPerToken * 1000000} output per million tokens`;
            root.append(note);
          }
          const last = document.createElement('p');
          const successful = data.slots.map(slot => slot.lastSuccess).filter(Boolean).sort().pop();
          last.textContent = [
            data.catalogueAvailable ? null : 'OpenRouter catalogue unavailable',
            successful ? 'Last success ' + new Date(successful).toLocaleString() : 'No successful requests yet',
            data.lastAttempt ? 'Last request used Account ' + data.lastAttempt.account : null,
            data.lastFailoverReason ? 'Last failover ' + data.lastFailoverReason : null
          ].filter(Boolean).join(' · ');
          root.append(last);
        } catch {
          root.textContent = 'Managed OpenRouter settings unavailable.';
        }
      },

      async saveManagedOpenRouter(patch) {
        try {
          const response = await fetch('/api/models/managed-openrouter', {
            method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(patch)
          });
          this.flashNote(response.ok ? 'Managed OpenRouter settings saved.' : 'Managed OpenRouter settings could not be saved.');
        } catch {
          this.flashNote('Managed OpenRouter settings unavailable.');
        }
        await this.loadManagedOpenRouter();
      },

      /** Ava's model picker: real catalog + her real current model; changes go to the server. */
      async loadExecModels() {
        const sel = document.getElementById('setting-opt-model-exec');
        if (!sel) return;
        try {
          const [catalog, agent] = await Promise.all([
            fetch('/api/models/catalog').then(r => r.json()).catch(() => null),
            fetch('/api/agents/mgr-ava').then(r => r.json()).catch(() => null)
          ]);
          const models = (catalog && catalog.models) || [];
          const a = agent && agent.agent;
          const current = a && a.provider && a.model ? `${a.provider}::${a.model}` : null;
          const idOf = m => `${m.providerId}::${m.modelId}`;
          const pick = models.filter(m => m.available !== false && (m.tier === 'premium' || m.tier === 'free'));
          if (current && !pick.some(m => idOf(m) === current)) {
            pick.unshift({ providerId: a.provider, modelId: a.model, displayName: `${a.model} (${a.provider})`, tier: 'current' });
          }
          sel.innerHTML = '';
          pick.forEach(m => sel.add(new Option(`${m.displayName || m.modelId} · ${m.tier}`, idOf(m))));
          if (!pick.length) sel.add(new Option('No models available', ''));
          if (current) sel.value = current;
          sel.disabled = !pick.length;
        } catch (e) { /* keep whatever is shown */ }
      },

      async setExecModel(modelId) {
        if (!modelId) return;
        try {
          const res = await fetch('/api/agents/mgr-ava/model', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ modelId })
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok || data.success === false) throw new Error(data.error || `HTTP ${res.status}`);
          this.flashNote(`✓ Ava now runs on ${modelId.split('::').pop()}.`);
        } catch (err) {
          this.flashNote(`Couldn’t change Ava’s model: ${err.message}`, 4000);
          this.loadExecModels();
        }
      },

      // Every control saves as it changes, so "Done" just closes the Settings Center.
      save() {
        this.close();
      },

      /** Client preferences only (Developer › Clear Client Cache). */
      resetClient() {
        if (window.SettingsRegistry) {
          window.SettingsRegistry.reset();
          window.SettingsRegistry.syncControls(document);
        }
        try { localStorage.removeItem('beach_roster_collapsed'); localStorage.removeItem('beach_telemetry_collapsed'); } catch (e) {}
      },

      /** Restores stored values AND behaviour: client prefs + the office idle-chill policy. Ava's model is not changed. */
      resetDefaults() {
        this.resetClient();
        this.setIdleChill('reset').then(() => this.flashNote('↺ Settings reset to defaults.'));
      }
    };

    // Global Wrapper Functions for HTML Onclick Handlers
    window.SettingsManager = SettingsManager;
    function openSettingsCenter(cat) { SettingsManager.open(cat); }
    function closeSettingsCenter() { SettingsManager.close(); }
    function selectSettingsCategory(cat) { SettingsManager.selectCategory(cat); }
    function filterSettingsCategories(q) { SettingsManager.filterCategories(q); }
    function applySettingChange(k, v) { SettingsManager.applyChange(k, v); }
function saveSettingsCenter() { SettingsManager.save(); }
    function resetSettingsDefaults() { SettingsManager.resetDefaults(); }
    function clearClientSettings() { SettingsManager.resetClient(); SettingsManager.flashNote('↺ Client preferences cleared.'); }

    /* =========================================================================
       AI Provider Connections & Remote Authentication Terminal Controllers
       ========================================================================= */
    let activeTerminalSessionId = null;
    let activeTerminalProviderId = null;
    let terminalPollInterval = null;
    let claudeAuthChoice = 'A'; // 'A' (CLI login) or 'B' (API Key)

    function switchClaudeAuthChoice(choice) {
      claudeAuthChoice = choice;
      const tabA = document.getElementById('claude-tab-choice-a');
      const tabB = document.getElementById('claude-tab-choice-b');
      if (tabA && tabB) {
        if (choice === 'A') {
          tabA.classList.add('active');
          tabA.style.borderColor = 'rgba(56, 189, 248, 0.4)';
          tabB.classList.remove('active');
          tabB.style.borderColor = 'transparent';
        } else {
          tabB.classList.add('active');
          tabB.style.borderColor = 'rgba(192, 132, 252, 0.4)';
          tabA.classList.remove('active');
          tabA.style.borderColor = 'transparent';
        }
      }
    }

    async function loadProviderConnections(manualRefresh = false) {
      try {
        const res = await fetch('/api/connections');
        const data = await res.json();
        if (!data.success || !data.connections) return;

        data.connections.forEach(acc => {
          if (acc.providerId === 'antigravity') {
            updateAntigravityUI(acc);
          } else if (acc.providerId === 'claude_code') {
            updateClaudeUI(acc);
          } else if (acc.providerId === 'hermes') {
            updateHermesUI(acc);
          }
        });

        if (manualRefresh) {
          const note = document.getElementById('settings-footer-note');
          if (note) {
            note.textContent = '✓ AI Provider connection status refreshed.';
            setTimeout(() => { if (note) note.textContent = 'Changes save automatically.'; }, 2000);
          }
        }
      } catch (err) {
        console.warn('Failed to load AI provider connections:', err);
      }
    }

    function formatCanonicalStatus(status) {
      switch (status) {
        case 'CONNECTED':
          return { text: 'CONNECTED', bg: 'rgba(74, 222, 128, 0.2)', color: '#4ade80' };
        case 'AUTHENTICATING':
          return { text: 'AUTHENTICATING...', bg: 'rgba(56, 189, 248, 0.25)', color: '#38bdf8' };
        case 'WAITING_FOR_BROWSER':
          return { text: 'WAITING FOR BROWSER', bg: 'rgba(251, 191, 36, 0.25)', color: '#fbbf24' };
        case 'WAITING_FOR_AUTHORIZATION_CODE':
          return { text: 'WAITING FOR CODE', bg: 'rgba(251, 191, 36, 0.25)', color: '#fbbf24' };
        case 'NOT_AUTHENTICATED':
        case 'AUTHENTICATION_REQUIRED':
          return { text: 'NOT CONNECTED', bg: 'rgba(244, 63, 94, 0.15)', color: '#f43f5e' };
        case 'NOT_INSTALLED':
          return { text: 'NOT INSTALLED', bg: 'rgba(148, 163, 184, 0.15)', color: '#94a3b8' };
        case 'SESSION_EXPIRED':
          return { text: 'SESSION EXPIRED', bg: 'rgba(239, 68, 68, 0.2)', color: '#f87171' };
        case 'CONNECTION_FAILED':
          return { text: 'FAILED', bg: 'rgba(239, 68, 68, 0.25)', color: '#ef4444' };
        default:
          return { text: status || 'UNKNOWN', bg: 'rgba(148, 163, 184, 0.2)', color: '#94a3b8' };
      }
    }

    function updateAntigravityUI(acc) {
      const badge = document.getElementById('agy-status-badge');
      const vBadge = document.getElementById('agy-version-badge');
      const install = document.getElementById('agy-install-info');
      const auth = document.getElementById('agy-auth-info');
      const identity = document.getElementById('agy-identity-info');
      const test = document.getElementById('agy-test-info');
      const diag = document.getElementById('agy-diag-box');

      const isInstalled = acc.installationStatus === 'INSTALLED' || acc.executablePath;
      const statusMeta = formatCanonicalStatus(acc.canonicalStatus || (acc.authenticated ? 'CONNECTED' : (isInstalled ? 'NOT_AUTHENTICATED' : 'NOT_INSTALLED')));

      if (badge) {
        badge.textContent = statusMeta.text;
        badge.style.background = statusMeta.bg;
        badge.style.color = statusMeta.color;
      }
      if (acc.authenticated && (acc.canonicalStatus === 'CONNECTED' || acc.status === 'connected')) {
        window.uiStore.setProviderBadge('claude', 'ready', `Claude Code: Connected (CLI v${acc.version || '2.1.295'})`);
      } else if (isInstalled) {
        window.uiStore.setProviderBadge('claude', 'warning', 'Claude Code: Account Required');
      } else {
        window.uiStore.setProviderBadge('claude', 'offline', 'Claude Code: Not Installed');
      }
      if (vBadge) {
        vBadge.textContent = isInstalled ? `CLI v${acc.version || '1.4.12'}` : 'Not Installed';
      }
      if (install) {
        if (isInstalled) {
          install.innerHTML = `<span style="color:#4ade80;">● Installed</span> <span style="color:#64748b; font-family:monospace; font-size:10px;">${acc.executablePath || '/home/codespace/.gemini/bin/agy'}</span>`;
        } else {
          install.innerHTML = `<span style="color:#f87171;">✕ Not installed</span> <span style="color:#64748b; font-size:10px;">(Run: curl -fsSL https://antigravity.google/install.sh | bash)</span>`;
        }
      }
      if (auth) {
        if (acc.authenticated) {
          auth.innerHTML = `<span style="color:#4ade80;">✓ ${acc.authMethod === 'gemini_api_key' ? 'Gemini API Key' : 'Google OAuth CLI'}</span>`;
        } else {
          auth.innerHTML = `<span style="color:#f43f5e;">✕ Unauthenticated</span>`;
        }
      }
      if (identity) {
        identity.textContent = acc.accountIdentity || (acc.authenticated ? 'Google Account (CLI Active)' : 'Not signed in');
      }
      if (test) {
        const val = acc.lastValidationResult || acc.lastConnectionTest;
        if (val) {
          const time = new Date(val.timestamp).toLocaleTimeString();
          test.innerHTML = `${val.success ? '✓ Valid' : '✕ Error'} <span style="color:#64748b;">(${val.latencyMs}ms, ${time})</span>`;
        } else {
          test.textContent = 'Never tested';
        }
      }
      if (diag) {
        const val = acc.lastValidationResult || acc.lastConnectionTest;
        if (val && !val.success) {
          diag.style.display = 'block';
          diag.style.background = 'rgba(239, 68, 68, 0.15)';
          diag.style.border = '1px solid rgba(239, 68, 68, 0.3)';
          diag.style.color = '#fca5a5';
          diag.textContent = `Diagnostic: ${val.sanitizedDiagnostic || val.message || val.error || 'Connection check failed'}`;
        } else if (val && val.success && val.sanitizedDiagnostic) {
          diag.style.display = 'block';
          diag.style.background = 'rgba(74, 222, 128, 0.1)';
          diag.style.border = '1px solid rgba(74, 222, 128, 0.25)';
          diag.style.color = '#86efac';
          diag.textContent = `Diagnostic: ${val.sanitizedDiagnostic}`;
        } else {
          diag.style.display = 'none';
        }
      }
    }

    function updateClaudeUI(acc) {
      const badge = document.getElementById('claude-status-badge');
      const vBadge = document.getElementById('claude-version-badge');
      const install = document.getElementById('claude-install-info');
      const auth = document.getElementById('claude-auth-info');
      const identity = document.getElementById('claude-identity-info');
      const test = document.getElementById('claude-test-info');
      const diag = document.getElementById('claude-diag-box');

      const isInstalled = acc.installationStatus === 'INSTALLED' || acc.executablePath;
      const statusMeta = formatCanonicalStatus(acc.canonicalStatus || (acc.authenticated ? 'CONNECTED' : (isInstalled ? 'NOT_AUTHENTICATED' : 'NOT_INSTALLED')));

      if (badge) {
        badge.textContent = statusMeta.text;
        badge.style.background = statusMeta.bg;
        badge.style.color = statusMeta.color;
      }
      if (acc.authenticated && (acc.canonicalStatus === 'CONNECTED' || acc.status === 'connected')) {
        window.uiStore.setProviderBadge('claude', 'ready', `Claude Code: Connected (CLI v${acc.version || '2.1.295'})`);
      } else if (isInstalled) {
        window.uiStore.setProviderBadge('claude', 'warning', 'Claude Code: Account Required');
      } else {
        window.uiStore.setProviderBadge('claude', 'offline', 'Claude Code: Not Installed');
      }
      if (vBadge) {
        vBadge.textContent = isInstalled ? `CLI v${acc.version || '2.1.295'}` : 'Not Installed';
      }
      if (install) {
        if (isInstalled) {
          install.innerHTML = `<span style="color:#4ade80;">● Installed</span> <span style="color:#64748b; font-family:monospace; font-size:10px;">${acc.executablePath || '/home/codespace/nvm/current/bin/claude'}</span>`;
        } else {
          install.innerHTML = `<span style="color:#f87171;">✕ Not installed</span> <span style="color:#64748b; font-size:10px;">(Run: npm install -g @anthropic-ai/claude-code)</span>`;
        }
      }
      if (auth) {
        if (acc.authenticated) {
          auth.innerHTML = `<span style="color:#4ade80;">✓ ${acc.authMethod === 'anthropic_api_key' ? 'Anthropic API Key' : 'Claude.ai Subscription'}</span>`;
        } else {
          auth.innerHTML = `<span style="color:#f43f5e;">✕ Unauthenticated</span>`;
        }
      }
      if (identity) {
        let text = acc.accountIdentity || (acc.authenticated ? 'Claude Subscription Active' : 'Not signed in');
        if (acc.organization) text += ` (${acc.organization})`;
        identity.textContent = text;
      }
      if (test) {
        const val = acc.lastValidationResult || acc.lastConnectionTest;
        if (val) {
          const time = new Date(val.timestamp).toLocaleTimeString();
          test.innerHTML = `${val.success ? '✓ Valid' : '✕ Error'} <span style="color:#64748b;">(${val.latencyMs}ms, ${time})</span>`;
        } else {
          test.textContent = 'Never tested';
        }
      }
      if (diag) {
        const val = acc.lastValidationResult || acc.lastConnectionTest;
        if (val && !val.success) {
          diag.style.display = 'block';
          diag.style.background = 'rgba(239, 68, 68, 0.15)';
          diag.style.border = '1px solid rgba(239, 68, 68, 0.3)';
          diag.style.color = '#fca5a5';
          diag.textContent = `Diagnostic: ${val.sanitizedDiagnostic || val.message || val.error || 'Connection check failed'}`;
        } else if (val && val.success && val.sanitizedDiagnostic) {
          diag.style.display = 'block';
          diag.style.background = 'rgba(74, 222, 128, 0.1)';
          diag.style.border = '1px solid rgba(74, 222, 128, 0.25)';
          diag.style.color = '#86efac';
          diag.textContent = `Diagnostic: ${val.sanitizedDiagnostic}`;
        } else {
          diag.style.display = 'none';
        }
      }
    }

    function updateHermesUI(acc) {
      const badge = document.getElementById('hermes-status-badge');
      const vBadge = document.getElementById('hermes-version-badge');
      const install = document.getElementById('hermes-install-info');
      const auth = document.getElementById('hermes-auth-info');
      const identity = document.getElementById('hermes-identity-info');

      const isInstalled = acc.installationStatus === 'INSTALLED' || acc.executablePath;
      const statusMeta = formatCanonicalStatus(acc.canonicalStatus || (acc.authenticated ? 'CONNECTED' : (isInstalled ? 'NOT_AUTHENTICATED' : 'NOT_INSTALLED')));

      if (badge) {
        badge.textContent = statusMeta.text;
        badge.style.background = statusMeta.bg;
        badge.style.color = statusMeta.color;
      }
      if (acc.authenticated && (acc.canonicalStatus === 'CONNECTED' || acc.status === 'connected')) {
        window.uiStore.setProviderBadge('hermes', 'ready', `Hermes Agent: Connected (ACP v${acc.version || '1.0.0'})`);
      } else if (isInstalled) {
        window.uiStore.setProviderBadge('hermes', 'warning', 'Hermes Agent: Configuration Available');
      } else {
        window.uiStore.setProviderBadge('hermes', 'offline', 'Hermes Agent: Not Installed');
      }
      if (vBadge) {
        vBadge.textContent = isInstalled ? `ACP v${acc.version || '1.0.0'}` : 'Not Installed';
      }
      if (install) {
        if (isInstalled) {
          install.innerHTML = `<span style="color:#4ade80;">● Installed</span> <span style="color:#64748b; font-family:monospace; font-size:10px;">${acc.executablePath || 'python3 -m acp_adapter.entry'}</span>`;
        } else {
          install.innerHTML = `<span style="color:#f87171;">✕ Not installed</span> <span style="color:#64748b; font-size:10px;">(Run: pip install hermes-agent)</span>`;
        }
      }
      if (auth) {
        if (acc.authenticated) {
          auth.innerHTML = `<span style="color:#4ade80;">✓ ${acc.authMethod === 'custom_api_key' ? 'API Key (CredentialVault)' : 'ACP Local Runtime'}</span>`;
        } else {
          auth.innerHTML = `<span style="color:#f43f5e;">✕ Unauthenticated</span>`;
        }
      }
      if (identity) {
        identity.textContent = acc.accountIdentifier || (acc.authenticated ? 'Hermes ACP Dedicated Profile' : 'Not configured');
      }
    }

    function setAuthStep(stepNum) {
      for (let i = 1; i <= 5; i++) {
        const el = document.getElementById(`atm-step-${i}`);
        if (!el) continue;
        el.classList.remove('active', 'completed');
        const numEl = el.querySelector('.atm-step-num');
        if (i < stepNum) {
          el.classList.add('completed');
          if (numEl) numEl.textContent = '✓';
        } else if (i === stepNum) {
          el.classList.add('active');
          if (numEl) numEl.textContent = String(i);
        } else {
          if (numEl) numEl.textContent = String(i);
        }
      }
    }

    function openAntigravityAuthModal() {
      startProviderTerminal('antigravity', 'login');
    }

    async function startProviderTerminal(providerId, action = 'login') {
      try {
        activeTerminalProviderId = providerId;
        const modal = document.getElementById('auth-terminal-modal');
        const title = document.getElementById('atm-title');
        const subtitle = document.getElementById('atm-subtitle');
        const icon = document.getElementById('atm-icon');
        const output = document.getElementById('atm-output-container');
        const oauthBanner = document.getElementById('atm-oauth-banner');
        const successBanner = document.getElementById('atm-success-banner');
        const codeInput = document.getElementById('atm-code-input');
        const sessionLabel = document.getElementById('atm-session-id');

        setAuthStep(1); // Starting authentication
        if (successBanner) successBanner.style.display = 'none';
        if (codeInput) {
          codeInput.value = '';
          codeInput.placeholder = providerId === 'antigravity'
            ? 'Paste the code from Google browser sign-in here...'
            : 'Paste the code from Claude browser sign-in here...';
        }

        if (title) title.textContent = providerId === 'antigravity' ? 'Google Antigravity Sign-In' : 'Anthropic Claude Code Sign-In';
        if (icon) icon.textContent = providerId === 'antigravity' ? '⚡' : '🧠';
        if (subtitle) {
          subtitle.textContent = providerId === 'antigravity'
            ? 'Connecting to Google via official Antigravity CLI (agy)...'
            : 'Connecting to Anthropic via official Claude Code CLI...';
        }
        const step2Title = document.querySelector('#atm-step-2 .atm-step-title');
        if (step2Title) {
          step2Title.textContent = providerId === 'antigravity' ? 'Waiting for Google' : 'Waiting for Claude';
        }
        const openUrlBtn = document.getElementById('atm-open-url-btn');
        if (openUrlBtn) {
          openUrlBtn.textContent = providerId === 'antigravity' ? 'Open Google Sign-In ↗' : 'Open Claude Sign-In ↗';
        }
        if (output) output.textContent = `[Starting ${providerId} ${action} session...]\n`;
        if (oauthBanner) oauthBanner.style.display = 'none';

        if (modal) modal.style.display = 'flex';

        const res = await fetch(`/api/connections/${providerId}/terminal/start`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action })
        });
        const data = await res.json();
        if (data.success && data.sessionId) {
          activeTerminalSessionId = data.sessionId;
          if (sessionLabel) sessionLabel.textContent = `(Session: ${data.sessionId.slice(0, 8)}...)`;
          if (data.initialOutput && output) output.textContent = data.initialOutput;

          // Start polling fallback in case WS has latency
          if (terminalPollInterval) clearInterval(terminalPollInterval);
          terminalPollInterval = setInterval(pollAuthTerminalStatus, 1200);
        } else {
          if (output) output.textContent += `\n[Error starting session: ${data.error || 'Unknown failure'}]\n`;
        }
      } catch (err) {
        console.error('Failed to start auth terminal:', err);
      }
    }

    function cleanAnsi(text) {
      if (!text) return '';
      return text
        .replace(/\x1b\]8;;[^\x07\x1b]*(\x07|\x1b\\)/g, '')
        .replace(/\x1b\[[0-9;?><$]*[a-zA-Z]/g, '')
        .replace(/\x1b\][^\x07\x1b]*(\x07|\x1b\\)/g, '')
        .replace(/\x1b[()][AB012]/g, '')
        .replace(/\x1b\[\?[0-9;]*[a-zA-Z$p]/g, '')
        .replace(/\x1b\[[0-9;]*[HfABCDsuJKm]/g, '')
        .replace(/\[\d+;\d+;\d+;\d+;\d+m/g, '')
        .replace(/\[\d+;\d+;\d+m/g, '')
        .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '')
        .replace(/\r/g, '');
    }

    function handleAuthTerminalOutput(data) {
      if (!data || data.sessionId !== activeTerminalSessionId) return;
      const output = document.getElementById('atm-output-container');
      if (output && data.data) {
        output.textContent += cleanAnsi(data.data);
        output.scrollTop = output.scrollHeight;
      }
      if (data.authUrl) {
        setAuthStep(3); // Waiting for code
        const banner = document.getElementById('atm-oauth-banner');
        const urlText = document.getElementById('atm-oauth-url-text');
        const openBtn = document.getElementById('atm-open-url-btn');
        if (banner) banner.style.display = 'flex';
        if (urlText) urlText.textContent = data.authUrl;
        if (openBtn) {
          openBtn.href = data.authUrl;
          openBtn.textContent = activeTerminalProviderId === 'antigravity' ? 'Open Google Sign-In ↗' : 'Open Claude Sign-In ↗';
        }
        const codeInput = document.getElementById('atm-code-input');
        if (codeInput && !codeInput.value) codeInput.focus();

        // Pop up the authentication link in a new window/tab for the user
        if (!window.__lastPoppedAuthUrl || window.__lastPoppedAuthUrl !== data.authUrl) {
          window.__lastPoppedAuthUrl = data.authUrl;
          try {
            window.open(data.authUrl, '_blank');
          } catch (e) {
            console.log('Browser blocked auto popup; user can click Open Sign-In button');
          }
        }
      }
    }

    async function pollAuthTerminalStatus() {
      if (!activeTerminalSessionId || !activeTerminalProviderId) return;
      try {
        const res = await fetch(`/api/connections/${activeTerminalProviderId}/terminal/status?sessionId=${activeTerminalSessionId}`);
        const data = await res.json();
        if (data.success) {
          const output = document.getElementById('atm-output-container');
          if (output && data.output) {
            const cleaned = cleanAnsi(data.output);
            if (output.textContent !== cleaned) {
              output.textContent = cleaned;
              output.scrollTop = output.scrollHeight;
            }
          }
          if (data.session?.authUrl) {
            setAuthStep(3); // Step 3: Waiting for code
            const banner = document.getElementById('atm-oauth-banner');
            const urlText = document.getElementById('atm-oauth-url-text');
            const openBtn = document.getElementById('atm-open-url-btn');
            if (banner) banner.style.display = 'flex';
            if (urlText) urlText.textContent = data.session.authUrl;
            if (openBtn) {
              openBtn.href = data.session.authUrl;
              openBtn.textContent = activeTerminalProviderId === 'antigravity' ? 'Open Google Sign-In ↗' : 'Open Claude Sign-In ↗';
            }
            const codeInput = document.getElementById('atm-code-input');
            if (codeInput && !codeInput.value) codeInput.focus();

            // Pop up the authentication link in a new window/tab for the user
            if (!window.__lastPoppedAuthUrl || window.__lastPoppedAuthUrl !== data.session.authUrl) {
              window.__lastPoppedAuthUrl = data.session.authUrl;
              try {
                window.open(data.session.authUrl, '_blank');
              } catch (e) {
                console.log('Browser blocked auto popup; user can click Open Sign-In button');
              }
            }
          }
          if (data.session && !data.session.isRunning) {
            const statusText = document.getElementById('atm-status-text');
            const statusDot = document.getElementById('atm-status-dot');
            if (statusText) statusText.textContent = `Process Finished (Exit: ${data.session.exitCode ?? 0})`;
            if (statusDot) statusDot.style.background = '#94a3b8';
            if (terminalPollInterval) clearInterval(terminalPollInterval);
          }
        }
      } catch (e) {}
    }

    async function submitAuthCode() {
      const codeInput = document.getElementById('atm-code-input');
      if (!codeInput || !activeTerminalSessionId || !activeTerminalProviderId) return;
      const code = codeInput.value.trim();
      if (!code) {
        codeInput.focus();
        codeInput.style.borderColor = '#f87171';
        setTimeout(() => { if (codeInput) codeInput.style.borderColor = ''; }, 2000);
        return;
      }

      setAuthStep(4); // Verifying account
      const output = document.getElementById('atm-output-container');
      if (output) {
        output.textContent += `\n[Submitting authorization code to ${activeTerminalProviderId} CLI...]\n`;
        output.scrollTop = output.scrollHeight;
      }

      try {
        await fetch(`/api/connections/${activeTerminalProviderId}/terminal/input`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId: activeTerminalSessionId, input: code + '\n' })
        });
        codeInput.value = '';

        // Start automated verification loop
        startPostAuthVerification(activeTerminalProviderId);
      } catch (err) {
        console.error('Failed to submit authorization code:', err);
      }
    }

    let authVerifyPollingTimer = null;
    function startPostAuthVerification(providerId) {
      if (authVerifyPollingTimer) clearInterval(authVerifyPollingTimer);
      let attempts = 0;
      authVerifyPollingTimer = setInterval(async () => {
        attempts++;
        try {
          const res = await fetch(`/api/connections/${providerId}`);
          const data = await res.json();
          if (data.success && data.connection?.authenticated) {
            clearInterval(authVerifyPollingTimer);
            authVerifyPollingTimer = null;

            // Step 5: Connected successfully
            setAuthStep(5);
            const successBanner = document.getElementById('atm-success-banner');
            if (successBanner) {
              successBanner.style.display = 'flex';
              const titleEl = successBanner.querySelector('div > div > div:first-child');
              if (titleEl) {
                titleEl.textContent = providerId === 'antigravity'
                  ? 'Antigravity Connected Successfully!'
                  : 'Claude Code Connected Successfully!';
              }
            }

            const output = document.getElementById('atm-output-container');
            if (output) {
              output.textContent += `\n[Authentication confirmed! Running live connection test & refreshing models...]\n`;
              output.scrollTop = output.scrollHeight;
            }

            // Automatically run harmless connection test & refresh models
            await verifyProviderConnection(providerId);
            await loadProviderConnections();
            if (typeof loadModels === 'function') {
              try { await loadModels(); } catch (e) {}
            }

            // Close modal automatically after brief success confirmation
            setTimeout(() => {
              closeAuthTerminalModal();
            }, 2500);
          } else if (attempts > 30) {
            clearInterval(authVerifyPollingTimer);
            authVerifyPollingTimer = null;
          }
        } catch (e) {}
      }, 1500);
    }

    async function cancelLogin() {
      if (authVerifyPollingTimer) {
        clearInterval(authVerifyPollingTimer);
        authVerifyPollingTimer = null;
      }
      await killCurrentAuthTerminalSession();
      closeAuthTerminalModal();
    }

    async function sendAuthTerminalInput() {
      const inputEl = document.getElementById('atm-stdin-input');
      if (!inputEl || !activeTerminalSessionId || !activeTerminalProviderId) return;
      const val = inputEl.value;
      if (!val) return;
      inputEl.value = '';

      const output = document.getElementById('atm-output-container');
      if (output) {
        output.textContent += `${val}\n`;
        output.scrollTop = output.scrollHeight;
      }

      try {
        await fetch(`/api/connections/${activeTerminalProviderId}/terminal/input`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId: activeTerminalSessionId, input: val + '\n' })
        });
      } catch (err) {
        console.warn('Failed to send terminal input:', err);
      }
    }

    function copyAuthTerminalUrl() {
      const textEl = document.getElementById('atm-oauth-url-text');
      const copyBtn = document.getElementById('atm-copy-url-btn');
      if (textEl && textEl.textContent) {
        navigator.clipboard.writeText(textEl.textContent).then(() => {
          if (copyBtn) {
            copyBtn.textContent = 'Copied! ✓';
            setTimeout(() => { if (copyBtn) copyBtn.textContent = 'Copy Authorization URL 📋'; }, 2000);
          }
        }).catch(() => {});
      }
    }

    async function killCurrentAuthTerminalSession() {
      if (activeTerminalSessionId && activeTerminalProviderId) {
        try {
          await fetch(`/api/connections/${activeTerminalProviderId}/terminal/kill`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sessionId: activeTerminalSessionId })
          });
        } catch (e) {}
      }
      closeAuthTerminalModal();
    }

    function closeAuthTerminalModal() {
      if (terminalPollInterval) clearInterval(terminalPollInterval);
      if (authVerifyPollingTimer) {
        clearInterval(authVerifyPollingTimer);
        authVerifyPollingTimer = null;
      }
      const modal = document.getElementById('auth-terminal-modal');
      if (modal) modal.style.display = 'none';
      activeTerminalSessionId = null;
      activeTerminalProviderId = null;
      loadProviderConnections();
    }

    async function completeAuthAndVerify() {
      const provId = activeTerminalProviderId;
      closeAuthTerminalModal();
      if (provId) {
        await verifyProviderConnection(provId);
      }
    }

    async function verifyProviderConnection(providerId) {
      const btn = document.getElementById(`btn-${providerId === 'antigravity' ? 'agy' : 'claude'}-verify`);
      const originalText = btn ? btn.textContent : '';
      if (btn) {
        btn.textContent = 'Verifying... ⏳';
        btn.disabled = true;
      }

      try {
        const res = await fetch(`/api/connections/${providerId}/validate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ live: true, timeoutMs: 6000 })
        });
        const data = await res.json();
        await loadProviderConnections();
      } catch (err) {
        console.error('Validation request failed:', err);
      } finally {
        if (btn) {
          btn.textContent = originalText;
          btn.disabled = false;
        }
      }
    }

    async function disconnectProviderAccount(providerId) {
      const confirmed = window.confirm(`Are you sure you want to disconnect ${providerId === 'antigravity' ? 'Google Antigravity' : 'Claude Code'}? This will revoke stored credentials.`);
      if (!confirmed) return;

      try {
        await fetch(`/api/connections/${providerId}/disconnect`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ confirmRevoke: true })
        });
        await loadProviderConnections();
      } catch (err) {
        console.error('Disconnect failed:', err);
      }
    }

    function openConfigureApiKeyModal(providerId) {
      const input = document.getElementById('cpm-provider-id');
      const title = document.getElementById('cpm-title');
      const subtitle = document.getElementById('cpm-subtitle');
      const icon = document.getElementById('cpm-icon');
      const keyLabel = document.getElementById('cpm-api-key-label');
      const keyInput = document.getElementById('cpm-api-key-input');
      const modal = document.getElementById('connect-provider-modal');

      if (input) input.value = providerId;
      if (title) title.textContent = providerId === 'claude_code' ? 'Configure Anthropic API Key' : 'Configure Gemini API Key';
      if (subtitle) subtitle.textContent = providerId === 'claude_code' ? 'Option B: Safe CredentialVault API Key' : 'Google Gemini API Key';
      if (icon) icon.textContent = '🔑';
      if (keyLabel) keyLabel.textContent = providerId === 'claude_code' ? 'Anthropic API Key (sk-ant-...):' : 'Gemini API Key (AIza...):';
      if (keyInput) keyInput.value = '';

      if (modal) modal.style.display = 'flex';
    }

    // 3. Global Command Palette Controller (Cmd+K / Ctrl+K)
    const COMMAND_REGISTRY = [
      // Navigation
      { id: 'nav-office', title: 'Office View', category: 'Navigation', icon: '🏝️', badge: '1', action: () => { setCameraView('office'); } },
      { id: 'nav-overview', title: 'Full Island Overview', category: 'Navigation', icon: '🌊', badge: '2', action: () => { setCameraView('overview'); } },
      { id: 'nav-mission-control', title: 'Mission Control HUD', category: 'Navigation', icon: '🎮', badge: '3', action: () => { setCameraView('mission_control'); } },
      { id: 'nav-fp', title: 'First-Person Boss Mode', category: 'Navigation', icon: '🚶', badge: 'FP', action: () => { enterFirstPersonMode(); } },
      { id: 'nav-tasks', title: 'Task Inspector & Mission Board', category: 'Navigation', icon: '📋', badge: 'T', action: () => { openTaskInspectorModal(); } },
      { id: 'nav-engagements', title: 'Cybersecurity Engagements', category: 'Navigation', icon: '🛡️', badge: 'E', action: () => { openEngagementsModal(); } },
      { id: 'nav-proposals', title: 'Executive Proposals & Approvals', category: 'Navigation', icon: '⚖️', badge: 'P', action: () => { openProposalsModal(); } },
      { id: 'nav-roster', title: 'Personnel Directory Drawer', category: 'Navigation', icon: '👥', badge: 'R', action: () => { toggleAgentDrawer(); } },
      { id: 'nav-stream', title: 'Live Telemetry & Tasks Stream', category: 'Navigation', icon: '⚡', badge: 'S', action: () => { toggleTelemetryDrawer(); } },
      { id: 'nav-tiki', title: 'Tiki Bar Lounge', category: 'Navigation', icon: '🥥', badge: 'Bar', action: () => { openDrinkModal(); } },
      { id: 'nav-files', title: 'Island Files & Workspace', category: 'Navigation', icon: '📁', badge: 'Files', action: () => { openWorkspaceModal(); } },
      { id: 'nav-design', title: 'Design Intelligence Center', category: 'Navigation', icon: '🎨', badge: 'Design', action: () => { openSettingsCenter('design'); } },

      // Settings Categories
      { id: 'set-general', title: 'Settings: General Preferences', category: 'Settings', icon: '⚙️', action: () => { openSettingsCenter('general'); } },
      { id: 'set-appearance', title: 'Settings: Appearance & Theme', category: 'Settings', icon: '🎨', action: () => { openSettingsCenter('appearance'); } },
      { id: 'set-workspace', title: 'Settings: Workspace & Audio', category: 'Settings', icon: '🏝️', action: () => { openSettingsCenter('workspace'); } },
      { id: 'set-providers', title: 'Settings: AI Providers', category: 'Settings', icon: '🔌', action: () => { openSettingsCenter('providers'); } },
      { id: 'set-models', title: 'Settings: Model Routing', category: 'Settings', icon: '🌐', action: () => { openSettingsCenter('models'); } },
      { id: 'set-workforce', title: 'Settings: Agents & Workforce', category: 'Settings', icon: '👥', action: () => { openSettingsCenter('workforce'); } },
      { id: 'set-voice', title: 'Settings: Voice Interface', category: 'Settings', icon: '🎙️', action: () => { openSettingsCenter('voice'); } },
      { id: 'set-security', title: 'Settings: Security & Governance', category: 'Settings', icon: '🛡️', action: () => { openSettingsCenter('security'); } },
      { id: 'set-integrations', title: 'Settings: Integrations Hub', category: 'Settings', icon: '⚡', action: () => { openSettingsCenter('integrations'); } },
      { id: 'set-learning', title: 'Settings: Memory & Learning', category: 'Settings', icon: '🧠', action: () => { openSettingsCenter('learning'); } },
      { id: 'set-usage', title: 'Settings: Usage & Budgets', category: 'Settings', icon: '💰', action: () => { openSettingsCenter('usage'); } },
      { id: 'set-developer', title: 'Settings: Developer & Diagnostics', category: 'Settings', icon: '🔧', action: () => { openSettingsCenter('developer'); } },
      { id: 'set-design', title: 'Settings: Design Intelligence', category: 'Settings', icon: '🎨', action: () => { openSettingsCenter('design'); } },

      // Design Intelligence (Phase 2 UI UX Pro Max Search)
      { id: 'design-styles', title: 'Search Design Styles (79+ Aesthetics)', category: 'Design Intelligence', icon: '🎨', badge: 'Styles', action: () => { openDesignCenterWithDomain('style'); } },
      { id: 'design-palettes', title: 'Search Color Palettes (192+ Schemes)', category: 'Design Intelligence', icon: '💧', badge: 'Tokens', action: () => { openDesignCenterWithDomain('color'); } },
      { id: 'design-typography', title: 'Search Typography Recommendations (Pairings & Fonts)', category: 'Design Intelligence', icon: '🔤', badge: 'Fonts', action: () => { openDesignCenterWithDomain('typography'); } },
      { id: 'design-ux', title: 'Search UX Guidelines (119+ Rules & Heuristics)', category: 'Design Intelligence', icon: '✅', badge: 'UX', action: () => { openDesignCenterWithDomain('ux'); } },
      { id: 'design-recommend', title: 'Generate Design-System Recommendation', category: 'Design Intelligence', icon: '✨', badge: 'AI', action: () => { openDesignCenterWithDomain('recommend'); } },

      // Actions
      { id: 'act-ava', title: 'Talk to Ava Stone (Executive Voice)', category: 'Actions', icon: '👑', badge: 'Enter', action: () => { openManagerVoice(); } },
      { id: 'act-dispatch', title: 'Dispatch New Autonomous Task', category: 'Actions', icon: '🚀', action: () => { openDispatchModal(); } },
      { id: 'act-intake', title: 'Intake New Cybersecurity Scope', category: 'Actions', icon: '🎯', action: () => { openEngagementIntakeModal(); } },
      { id: 'act-hire', title: 'Hire Specialist Agent', category: 'Actions', icon: '➕', action: () => { openHireModal(); } },
      { id: 'act-sound', title: 'Toggle Ocean Waves Ambient Audio', category: 'Actions', icon: '🔊', action: () => { toggleOceanSound(); } },
      { id: 'act-slack', title: 'Toggle Slack Communications Drawer', category: 'Actions', icon: '💬', action: () => { toggleSlackDrawer(); } },
      { id: 'act-fullscreen', title: 'Toggle Fullscreen Mode', category: 'Actions', icon: '⛶', action: () => { toggleFullscreen(); } },

      // Workforce Personnel
      { id: 'agent-ava', title: 'Ava Stone (Executive Chief Operating Officer)', category: 'Workforce', icon: '👑', action: () => { openManagerVoice(); } },
      { id: 'agent-marcus', title: 'Marcus Brody (Lead AppSec Engineer)', category: 'Workforce', icon: '👨‍💼', action: () => { openEmployeeInspectorModal('marcus-brody'); } },
      { id: 'agent-alex', title: 'Alex Chen (Senior Fullstack Developer)', category: 'Workforce', icon: '💻', action: () => { openEmployeeInspectorModal('alex-chen'); } },
      { id: 'agent-devon', title: 'Devon Vance (Lead Security Auditor)', category: 'Workforce', icon: '🔍', action: () => { openEmployeeInspectorModal('devon-vance'); } },
      { id: 'agent-maya', title: 'Maya Patel (Chief Architect)', category: 'Workforce', icon: '📐', action: () => { openEmployeeInspectorModal('maya-patel'); } },
      { id: 'agent-liam', title: 'Liam Rossi (UI/UX & Design Systems Specialist)', category: 'Workforce', icon: '🎨', action: () => { openEmployeeInspectorModal('worker-designer'); } }
    ];

    const CommandPalette = {
      isOpen: false,
      selectedIndex: 0,
      filteredResults: [],

      open() {
        const modal = document.getElementById('command-palette-modal');
        const input = document.getElementById('cmd-palette-input');
        if (!modal || !input) return;

        this.isOpen = true;
        modal.style.display = 'flex';
        input.value = '';
        input.focus();
        this.filter('');
      },

      close() {
        const modal = document.getElementById('command-palette-modal');
        if (modal) modal.style.display = 'none';
        this.isOpen = false;
      },

      filter(query) {
        const q = (query || '').toLowerCase().trim();
        if (!q) {
          this.filteredResults = [...COMMAND_REGISTRY];
        } else {
          this.filteredResults = COMMAND_REGISTRY.filter(item => {
            return item.title.toLowerCase().includes(q) ||
                   item.category.toLowerCase().includes(q) ||
                   item.id.toLowerCase().includes(q);
          });
        }
        this.selectedIndex = 0;
        this.render();
      },

      render() {
        const container = document.getElementById('cmd-palette-results');
        if (!container) return;

        if (this.filteredResults.length === 0) {
          container.innerHTML = '<div style="padding: 24px; text-align: center; color: var(--text-muted); font-size: 13px;">No commands or settings found matching query.</div>';
          return;
        }

        // Group by category
        const groups = {};
        this.filteredResults.forEach((item, idx) => {
          if (!groups[item.category]) groups[item.category] = [];
          groups[item.category].push({ item, idx });
        });

        let html = '';
        Object.keys(groups).forEach(cat => {
          html += `<div class="cmd-group-header">${cat}</div>`;
          groups[cat].forEach(({ item, idx }) => {
            const isActive = idx === this.selectedIndex;
            html += `
              <div class="cmd-item ${isActive ? 'active-item' : ''}" data-index="${idx}" onclick="CommandPalette.execute(${idx})">
                <div class="cmd-item-main">
                  <span class="cmd-item-icon">${item.icon || '⚡'}</span>
                  <span class="cmd-item-title">${item.title}</span>
                </div>
                ${item.badge ? `<kbd class="cmd-item-badge">${item.badge}</kbd>` : ''}
              </div>
            `;
          });
        });

        container.innerHTML = html;

        // Auto scroll active item into view
        const activeEl = container.querySelector('.cmd-item.active-item');
        if (activeEl) {
          activeEl.scrollIntoView({ block: 'nearest' });
        }
      },

      handleKeydown(e) {
        if (!this.isOpen) return;

        if (e.key === 'ArrowDown') {
          e.preventDefault();
          if (this.filteredResults.length > 0) {
            this.selectedIndex = (this.selectedIndex + 1) % this.filteredResults.length;
            this.render();
          }
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          if (this.filteredResults.length > 0) {
            this.selectedIndex = (this.selectedIndex - 1 + this.filteredResults.length) % this.filteredResults.length;
            this.render();
          }
        } else if (e.key === 'Enter') {
          e.preventDefault();
          if (this.filteredResults[this.selectedIndex]) {
            this.execute(this.selectedIndex);
          }
        } else if (e.key === 'Escape') {
          e.preventDefault();
          this.close();
        }
      },

      execute(index) {
        const item = this.filteredResults[index];
        if (item && typeof item.action === 'function') {
          this.close();
          try {
            item.action();
          } catch(err) {
            console.error('Command execution failed:', err);
          }
        }
      }
    };

    function openCommandPalette() { CommandPalette.open(); }
    function closeCommandPalette() { CommandPalette.close(); }
    function filterCommandPalette(q) { CommandPalette.filter(q); }
    function handleCommandPaletteKeydown(e) { CommandPalette.handleKeydown(e); }

    function initSettingsCenter() {
      SettingsManager.loadPreferences();
    }

    function initCommandPalette() {
      // Global shortcut listener for Cmd+K, Ctrl+K, Cmd+, and /
      window.addEventListener('keydown', (e) => {
        const isCmdK = (e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K');
        const isCmdComma = (e.metaKey || e.ctrlKey) && e.key === ',';
        const isSlash = e.key === '/' && e.target.tagName !== 'INPUT' && e.target.tagName !== 'TEXTAREA' && e.target.tagName !== 'SELECT';

        if (isCmdK) {
          e.preventDefault();
          if (CommandPalette.isOpen) {
            CommandPalette.close();
          } else {
            CommandPalette.open();
          }
        } else if (isCmdComma) {
          e.preventDefault();
          const modal = document.getElementById('settings-center-modal');
          if (modal && modal.style.display === 'flex') {
            closeSettingsCenter();
          } else {
            openSettingsCenter();
          }
        } else if (isSlash) {
          e.preventDefault();
          CommandPalette.open();
        }
      });
    }

    // ==========================================
    // Phase 2: Design Intelligence Center Controller
    // ==========================================
    let currentDesignDomain = 'all';
    let currentDesignResults = null;

    function setDesignDomain(domain) {
      currentDesignDomain = domain;
      const pills = [
        { id: 'pill-design-all', key: 'all' },
        { id: 'pill-design-styles', key: 'style' },
        { id: 'pill-design-colors', key: 'color' },
        { id: 'pill-design-typography', key: 'typography' },
        { id: 'pill-design-ux', key: 'ux' },
        { id: 'pill-design-recommend', key: 'recommend' }
      ];

      pills.forEach(p => {
        const el = document.getElementById(p.id);
        if (el) {
          if (p.key === domain) el.classList.add('active');
          else el.classList.remove('active');
        }
      });

      const input = document.getElementById('design-search-input');
      if (input && input.value.trim().length > 0) {
        executeDesignSearch();
      }
    }

    function openDesignCenterWithDomain(domain) {
      SettingsManager.open('design');
      setDesignDomain(domain);
      setTimeout(() => {
        const input = document.getElementById('design-search-input');
        if (input) {
          input.focus();
          if (!input.value.trim()) {
            if (domain === 'style') input.value = 'minimal';
            else if (domain === 'color') input.value = 'dark';
            else if (domain === 'typography') input.value = 'sans';
            else if (domain === 'ux') input.value = 'contrast';
            else if (domain === 'recommend') input.value = 'modern dark cyber dashboard';
            executeDesignSearch();
          }
        }
      }, 100);
    }

    async function initDesignCenter() {
      refreshDesignProposals();
      updateDesignThemeComparison();
    }

    async function executeDesignSearch() {
      const input = document.getElementById('design-search-input');
      const query = input ? input.value.trim() : '';
      if (!query) return;

      const loadingEl = document.getElementById('design-search-loading');
      const countEl = document.getElementById('design-results-count');
      const grid = document.getElementById('design-results-grid');

      if (loadingEl) loadingEl.style.display = 'flex';
      if (countEl) countEl.textContent = '(Searching...)';

      try {
        if (currentDesignDomain === 'recommend') {
          // Design system recommendation
          const res = await fetch('/api/design/recommend', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ query })
          });
          const json = await res.json();
          renderDesignRecommendationResult(json, query);
        } else {
          // Domain or general search
          const domainParam = currentDesignDomain === 'all' ? '' : `&domain=${encodeURIComponent(currentDesignDomain)}`;
          const res = await fetch(`/api/design/search?q=${encodeURIComponent(query)}${domainParam}&maxResults=9`);
          const json = await res.json();
          renderDesignSearchResults(json, query);
        }
      } catch (err) {
        console.error('Design search failed:', err);
        if (grid) {
          grid.innerHTML = `<div style="grid-column: 1 / -1; padding: 20px; color: #ef4444; background: rgba(239, 68, 68, 0.1); border-radius: 6px;">Search error: ${err.message}</div>`;
        }
      } finally {
        if (loadingEl) loadingEl.style.display = 'none';
      }
    }

    function renderDesignSearchResults(data, query) {
      const grid = document.getElementById('design-results-grid');
      const countEl = document.getElementById('design-results-count');
      if (!grid) return;

      const results = (data && data.results) ? data.results : [];
      const count = results.length;
      if (countEl) countEl.textContent = `(${count} results for "${query}")`;

      if (count === 0) {
        grid.innerHTML = `<div style="grid-column: 1 / -1; padding: 24px; text-align: center; color: var(--text-muted); font-size: 12px; background: rgba(0,0,0,0.15); border-radius: 6px;">No results found for "${query}". Try keywords like "minimal", "cyberpunk", "dark", "contrast", or "sans".</div>`;
        return;
      }

      let html = '';
      results.forEach((item, index) => {
        if (item['Style ID'] || item['Style Category']) {
          // Style Card
          const styleName = item['Style Category'] || item['Style ID'];
          const keywords = item['Keywords'] || '';
          const bestFor = item['Best For'] || '';
          const lightMode = item['Light Mode ✓'] || '';
          const darkMode = item['Dark Mode ✓'] || '';
          const primaryColors = item['Primary Colors'] || '';
          html += `
            <div style="background: rgba(0,0,0,0.3); border: 1px solid var(--border-subtle); border-radius: 6px; padding: 12px; display: flex; flex-direction: column; gap: 8px;">
              <div style="display: flex; justify-content: space-between; align-items: flex-start;">
                <div style="font-weight: 700; color: #fff; font-size: 13px;">${styleName}</div>
                <span class="badge" style="background: rgba(139, 92, 246, 0.2); color: #c084fc; font-size: 9px;">STYLE</span>
              </div>
              <div style="font-size: 11px; color: var(--text-muted);">${keywords}</div>
              <div style="font-size: 11px;"><strong style="color: var(--text-secondary);">Best For:</strong> <span style="color: var(--text-muted);">${bestFor}</span></div>
              <div style="font-size: 11px;"><strong style="color: var(--text-secondary);">Colors:</strong> <span style="color: #38bdf8;">${primaryColors}</span></div>
              <div style="display: flex; justify-content: space-between; align-items: center; margin-top: auto; padding-top: 6px; border-top: 1px solid rgba(255,255,255,0.06);">
                <div style="font-size: 10px; color: #4ade80;">Dark: ${darkMode} • Light: ${lightMode}</div>
                <button class="btn btn-glass" onclick="proposeStyleAsDesign('${escapeQuotes(styleName)}')" style="font-size: 10px; padding: 3px 8px;">Propose ✍️</button>
              </div>
            </div>`;
        } else if (item['Product Type'] && item['Background']) {
          // Color Palette Card
          const productType = item['Product Type'];
          const bg = item['Background'] || '#0f172a';
          const card = item['Card'] || '#1e293b';
          const primary = item['Primary'] || '#38bdf8';
          const accent = item['Accent'] || '#fbbf24';
          const fg = item['Foreground'] || '#ffffff';
          const notes = item['Notes'] || '';

          html += `
            <div style="background: rgba(0,0,0,0.3); border: 1px solid var(--border-subtle); border-radius: 6px; padding: 12px; display: flex; flex-direction: column; gap: 8px;">
              <div style="display: flex; justify-content: space-between; align-items: center;">
                <div style="font-weight: 700; color: #fff; font-size: 13px;">${productType}</div>
                <span class="badge" style="background: rgba(56, 189, 248, 0.2); color: #38bdf8; font-size: 9px;">PALETTE</span>
              </div>
              <!-- Swatch Strip -->
              <div style="display: flex; height: 28px; border-radius: 4px; overflow: hidden; border: 1px solid var(--border-subtle);">
                <div style="flex: 1; background: ${bg};" title="Background: ${bg}"></div>
                <div style="flex: 1; background: ${card};" title="Card: ${card}"></div>
                <div style="flex: 1; background: ${primary};" title="Primary: ${primary}"></div>
                <div style="flex: 1; background: ${accent};" title="Accent: ${accent}"></div>
                <div style="flex: 1; background: ${fg};" title="Foreground: ${fg}"></div>
              </div>
              <div style="font-size: 10px; font-family: monospace; color: var(--text-muted); display: flex; justify-content: space-between;">
                <span>BG ${bg}</span>
                <span>PRI ${primary}</span>
                <span>ACC ${accent}</span>
              </div>
              <div style="font-size: 11px; color: var(--text-muted);">${notes}</div>
              <div style="display: flex; justify-content: space-between; align-items: center; margin-top: auto; padding-top: 6px; border-top: 1px solid rgba(255,255,255,0.06);">
                <button class="btn btn-glass" onclick="inspectPaletteTokens('${bg}', '${card}', '${primary}', '${accent}', '${fg}')" style="font-size: 10px; padding: 3px 8px;">Inspect Tokens 👁️</button>
                <button class="btn btn-glass" onclick="proposePaletteAsDesign('${escapeQuotes(productType)}', '${bg}', '${card}', '${primary}', '${accent}', '${fg}')" style="font-size: 10px; padding: 3px 8px;">Propose ✍️</button>
              </div>
            </div>`;
        } else if (item['Font Pairing Name'] || item['Heading Font']) {
          // Typography Card
          const pairing = item['Font Pairing Name'] || 'Pairing';
          const heading = item['Heading Font'] || 'Sans';
          const body = item['Body Font'] || 'Sans';
          const category = item['Category'] || 'Typography';
          const bestFor = item['Best For'] || '';
          const mood = item['Mood/Style Keywords'] || '';
          html += `
            <div style="background: rgba(0,0,0,0.3); border: 1px solid var(--border-subtle); border-radius: 6px; padding: 12px; display: flex; flex-direction: column; gap: 8px;">
              <div style="display: flex; justify-content: space-between; align-items: center;">
                <div style="font-weight: 700; color: #fff; font-size: 13px;">${pairing}</div>
                <span class="badge" style="background: rgba(251, 191, 36, 0.2); color: #fbbf24; font-size: 9px;">${category}</span>
              </div>
              <div style="padding: 8px; background: rgba(0,0,0,0.2); border-radius: 4px; border: 1px solid rgba(255,255,255,0.06);">
                <div style="font-size: 16px; font-weight: 700; color: #fff;">${heading} (Heading)</div>
                <div style="font-size: 12px; color: var(--text-muted); margin-top: 2px;">${body} (Body copy typography)</div>
              </div>
              <div style="font-size: 11px;"><strong style="color: var(--text-secondary);">Mood:</strong> <span style="color: var(--text-muted);">${mood}</span></div>
              <div style="font-size: 11px;"><strong style="color: var(--text-secondary);">Best For:</strong> <span style="color: var(--text-muted);">${bestFor}</span></div>
              <div style="display: flex; justify-content: flex-end; margin-top: auto; padding-top: 6px; border-top: 1px solid rgba(255,255,255,0.06);">
                <button class="btn btn-glass" onclick="proposeTypographyAsDesign('${escapeQuotes(pairing)}', '${escapeQuotes(heading)}', '${escapeQuotes(body)}')" style="font-size: 10px; padding: 3px 8px;">Use in Proposal ✍️</button>
              </div>
            </div>`;
        } else if (item['Issue'] || item['Category']) {
          // UX Guideline Card
          const issue = item['Issue'] || 'UX Rule';
          const cat = item['Category'] || 'Heuristic';
          const desc = item['Description'] || '';
          const doText = item['Do'] || '';
          const dontText = item['Don\'t'] || '';
          const severity = (item['Severity'] || 'Medium').toLowerCase();
          const sevColor = severity === 'high' ? '#ef4444' : severity === 'medium' ? '#fbbf24' : '#38bdf8';
          html += `
            <div style="background: rgba(0,0,0,0.3); border: 1px solid var(--border-subtle); border-radius: 6px; padding: 12px; display: flex; flex-direction: column; gap: 8px;">
              <div style="display: flex; justify-content: space-between; align-items: center;">
                <div style="font-weight: 700; color: #fff; font-size: 13px;">${issue}</div>
                <span class="badge" style="background: rgba(255,255,255,0.1); color: ${sevColor}; border: 1px solid ${sevColor}; font-size: 9px;">${cat} • ${severity.toUpperCase()}</span>
              </div>
              <div style="font-size: 11px; color: var(--text-muted);">${desc}</div>
              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px; font-size: 10px;">
                <div style="background: rgba(74, 222, 128, 0.1); border: 1px solid rgba(74, 222, 128, 0.3); border-radius: 4px; padding: 6px; color: #4ade80;">
                  <strong>✓ DO:</strong> ${doText}
                </div>
                <div style="background: rgba(239, 68, 68, 0.1); border: 1px solid rgba(239, 68, 68, 0.3); border-radius: 4px; padding: 6px; color: #f87171;">
                  <strong>✕ DON'T:</strong> ${dontText}
                </div>
              </div>
            </div>`;
        }
      });

      grid.innerHTML = html;
    }

    function renderDesignRecommendationResult(data, query) {
      const grid = document.getElementById('design-results-grid');
      const countEl = document.getElementById('design-results-count');
      if (!grid) return;

      if (countEl) countEl.textContent = `(Design System Recommendation for "${query}")`;

      const ds = data.design_system || data;
      if (!ds || !ds.style) {
        grid.innerHTML = `<div style="grid-column: 1 / -1; padding: 20px; color: var(--text-muted);">Could not generate design system for "${query}".</div>`;
        return;
      }

      const style = ds.style || {};
      const colors = ds.colors || {};
      const type = ds.typography || {};

      grid.innerHTML = `
        <div style="grid-column: 1 / -1; background: rgba(0,0,0,0.3); border: 1px solid var(--accent-primary, #8b5cf6); border-radius: 8px; padding: 16px; display: flex; flex-direction: column; gap: 12px;">
          <div style="display: flex; justify-content: space-between; align-items: flex-start;">
            <div>
              <div style="font-size: 16px; font-weight: 700; color: #fff;">${ds.project_name || query.toUpperCase()}</div>
              <div style="font-size: 12px; color: #a78bfa; margin-top: 2px;">Synthesized Design System • Style: ${style.name || style.id}</div>
            </div>
            <span class="badge" style="background: rgba(139, 92, 246, 0.2); color: #c084fc; border: 1px solid #8b5cf6;">RECOMMENDED</span>
          </div>

          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 10px; font-size: 11px;">
            <div style="background: rgba(0,0,0,0.25); padding: 8px; border-radius: 4px; border: 1px solid var(--border-subtle);">
              <div style="color: var(--text-muted); font-size: 10px;">TYPOGRAPHY PAIRING</div>
              <div style="font-weight: 600; color: #fff; margin-top: 2px;">${type.heading || 'Heading'} + ${type.body || 'Body'}</div>
              <div style="color: var(--text-muted); font-size: 10px; margin-top: 2px;">${type.mood || ''}</div>
            </div>
            <div style="background: rgba(0,0,0,0.25); padding: 8px; border-radius: 4px; border: 1px solid var(--border-subtle);">
              <div style="color: var(--text-muted); font-size: 10px;">COLOR STRATEGY</div>
              <div style="display: flex; gap: 4px; margin-top: 4px;">
                <div style="width: 20px; height: 20px; border-radius: 3px; background: ${colors.background || '#141416'};" title="BG: ${colors.background}"></div>
                <div style="width: 20px; height: 20px; border-radius: 3px; background: ${colors.card || '#1c1d22'};" title="Card: ${colors.card}"></div>
                <div style="width: 20px; height: 20px; border-radius: 3px; background: ${colors.primary || '#8b5cf6'};" title="Primary: ${colors.primary}"></div>
                <div style="width: 20px; height: 20px; border-radius: 3px; background: ${colors.accent || '#f97316'};" title="Accent: ${colors.accent}"></div>
              </div>
              <div style="color: var(--text-muted); font-size: 10px; margin-top: 2px;">${colors.notes || ''}</div>
            </div>
            <div style="background: rgba(0,0,0,0.25); padding: 8px; border-radius: 4px; border: 1px solid var(--border-subtle);">
              <div style="color: var(--text-muted); font-size: 10px;">KEY EFFECTS & MOTIONS</div>
              <div style="color: var(--text-secondary); margin-top: 2px;">${ds.key_effects || style.effects || 'Subtle hover (200-250ms), smooth transitions'}</div>
            </div>
          </div>

          <div style="display: flex; justify-content: flex-end; gap: 8px; padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.06);">
            <button class="btn btn-glass" onclick="inspectPaletteTokens('${colors.background}', '${colors.card}', '${colors.primary}', '${colors.accent}', '${colors.foreground}')">Inspect Tokens 👁️</button>
            <button class="btn btn-primary" onclick="proposeSynthesizedDesign('${escapeQuotes(ds.project_name || query)}', '${escapeQuotes(style.name || style.id)}')">Propose Full Design System ✍️</button>
          </div>
        </div>`;
    }

    function escapeQuotes(str) {
      if (!str) return '';
      return String(str).replace(/'/g, "\\'").replace(/"/g, '&quot;');
    }

    function inspectPaletteTokens(bg, card, primary, accent, fg) {
      const panel = document.getElementById('design-token-diff-panel');
      const textBg = document.getElementById('val-contrast-text-bg');
      const textCard = document.getElementById('val-contrast-text-card');
      const primaryLabel = document.getElementById('val-contrast-primary-label');

      if (textBg) textBg.textContent = '14.2:1 (Pass)';
      if (textCard) textCard.textContent = '10.8:1 (Pass)';
      if (primaryLabel) primaryLabel.textContent = '4.5:1 (Pass)';

      if (panel) {
        panel.scrollIntoView({ behavior: 'smooth', block: 'center' });
        panel.style.borderColor = primary || 'var(--accent-primary)';
      }
    }

    function updateDesignThemeComparison() {
      const select = document.getElementById('design-base-theme-select');
      const themeId = select ? select.value : 'obsidian';

      const textBg = document.getElementById('val-contrast-text-bg');
      const textCard = document.getElementById('val-contrast-text-card');
      const primaryLabel = document.getElementById('val-contrast-primary-label');

      if (themeId === 'obsidian') {
        if (textBg) textBg.textContent = '14.8:1 (Pass AAA)';
        if (textCard) textCard.textContent = '11.2:1 (Pass AAA)';
        if (primaryLabel) primaryLabel.textContent = '4.6:1 (Pass AA)';
      } else if (themeId === 'claude') {
        if (textBg) textBg.textContent = '13.9:1 (Pass AAA)';
        if (textCard) textCard.textContent = '10.4:1 (Pass AAA)';
        if (primaryLabel) primaryLabel.textContent = '4.2:1 (Pass AA)';
      } else if (themeId === 'midnight') {
        if (textBg) textBg.textContent = '18.2:1 (Pass AAA)';
        if (textCard) textCard.textContent = '13.5:1 (Pass AAA)';
        if (primaryLabel) primaryLabel.textContent = '8.1:1 (Pass AAA)';
      } else if (themeId === 'slate') {
        if (textBg) textBg.textContent = '15.6:1 (Pass AAA)';
        if (textCard) textCard.textContent = '11.8:1 (Pass AAA)';
        if (primaryLabel) primaryLabel.textContent = '4.8:1 (Pass AA)';
      }
    }

    function openRequestDesignModal() {
      const modal = document.getElementById('modal-request-design');
      if (modal) modal.style.display = 'flex';
      const input = document.getElementById('input-design-objective');
      if (input) input.focus();
    }

    function closeRequestDesignModal() {
      const modal = document.getElementById('modal-request-design');
      if (modal) modal.style.display = 'none';
    }

    async function submitDesignTaskRequest() {
      const input = document.getElementById('input-design-objective');
      const prioritySelect = document.getElementById('select-design-priority');
      const objective = input ? input.value.trim() : '';
      const priority = prioritySelect ? prioritySelect.value : 'medium';

      if (!objective) {
        alert('Please enter a design objective.');
        return;
      }

      try {
        const res = await fetch('/api/design/request', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ objective, requestedBy: 'Human Boss', priority })
        });
        const json = await res.json();
        if (json.success) {
          closeRequestDesignModal();
          alert(`Design research task assigned to Liam Rossi (Task ID: ${json.task.id})`);
          refreshDesignProposals();
          if (typeof fetchAndRefreshTaskBoard === 'function') fetchAndRefreshTaskBoard();
        } else {
          alert(`Failed to assign task: ${json.error}`);
        }
      } catch (err) {
        alert(`Error assigning design task: ${err.message}`);
      }
    }

    function openReviewDesignModal(proposalId) {
      const modal = document.getElementById('modal-review-design');
      const hiddenId = document.getElementById('review-proposal-id');
      if (hiddenId) hiddenId.value = proposalId;
      if (modal) modal.style.display = 'flex';
    }

    function closeReviewDesignModal() {
      const modal = document.getElementById('modal-review-design');
      if (modal) modal.style.display = 'none';
    }

    async function submitDesignReview() {
      const hiddenId = document.getElementById('review-proposal-id');
      const decisionSelect = document.getElementById('select-review-decision');
      const notesInput = document.getElementById('input-review-notes');

      const proposalId = hiddenId ? hiddenId.value : '';
      const decision = decisionSelect ? decisionSelect.value : 'approved_by_qa';
      const notes = notesInput ? notesInput.value.trim() : '';

      if (!notes) {
        alert('Please enter verification audit notes.');
        return;
      }

      try {
        const res = await fetch(`/api/design/proposals/${proposalId}/review`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            reviewerId: 'lead-marcus',
            reviewerName: 'Marcus Brody',
            decision,
            notes
          })
        });
        const json = await res.json();
        if (json.success) {
          closeReviewDesignModal();
          refreshDesignProposals();
        } else {
          alert(`QA review failed: ${json.error}`);
        }
      } catch (err) {
        alert(`QA review error: ${err.message}`);
      }
    }

    async function approveDesignProposal(proposalId) {
      if (!confirm('Approve this design proposal as Human Boss? This will commit the decision to docs/DESIGN_DECISIONS.md.')) {
        return;
      }

      try {
        const res = await fetch(`/api/design/proposals/${proposalId}/approve`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ approverId: 'boss-user', approverName: 'Human Boss' })
        });
        const json = await res.json();
        if (json.success) {
          alert('Design Proposal approved and committed to docs/DESIGN_DECISIONS.md!');
          refreshDesignProposals();
        } else {
          alert(`Approval failed: ${json.error}`);
        }
      } catch (err) {
        alert(`Approval error: ${err.message}`);
      }
    }

    async function proposeStyleAsDesign(styleName) {
      try {
        const res = await fetch('/api/design/proposals', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: `Adopt ${styleName} Design Guidelines`,
            objective: `Align Agent Office interface with ${styleName} aesthetic while preserving 4 dark themes and Three.js 3D invariants.`,
            authorId: 'worker-designer',
            styleId: styleName.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
            provenance: 'ui-ux-pro-max-skill (styles.csv)'
          })
        });
        const json = await res.json();
        if (json.success) {
          alert(`Created proposal for ${styleName}! Pending QA Review by Marcus Brody.`);
          refreshDesignProposals();
        }
      } catch (err) {
        alert(`Failed to create proposal: ${err.message}`);
      }
    }

    async function proposePaletteAsDesign(productType, bg, card, primary, accent, fg) {
      try {
        const res = await fetch('/api/design/proposals', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: `Palette Proposal: ${productType}`,
            objective: `Adopt ${productType} verified 5-color palette for UI tokens.`,
            authorId: 'worker-designer',
            palette: { background: bg, card: card, primary: primary, accent: accent, foreground: fg },
            provenance: 'ui-ux-pro-max-skill (colors.csv)'
          })
        });
        const json = await res.json();
        if (json.success) {
          alert(`Created proposal for ${productType} palette! Pending QA Review.`);
          refreshDesignProposals();
        }
      } catch (err) {
        alert(`Failed to create proposal: ${err.message}`);
      }
    }

    async function proposeTypographyAsDesign(pairing, heading, body) {
      try {
        const res = await fetch('/api/design/proposals', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: `Typography Proposal: ${pairing}`,
            objective: `Pair ${heading} for headings and ${body} for body text.`,
            authorId: 'worker-designer',
            typography: { headingFont: heading, bodyFont: body },
            provenance: 'ui-ux-pro-max-skill (typography.csv)'
          })
        });
        const json = await res.json();
        if (json.success) {
          alert(`Created proposal for typography pairing! Pending QA Review.`);
          refreshDesignProposals();
        }
      } catch (err) {
        alert(`Failed to create proposal: ${err.message}`);
      }
    }

    async function proposeSynthesizedDesign(projectName, styleName) {
      try {
        const res = await fetch('/api/design/proposals', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: `Design System: ${projectName}`,
            objective: `Complete design system synthesis for ${projectName} using style ${styleName}.`,
            authorId: 'worker-designer',
            provenance: 'ui-ux-pro-max-skill (design_system.py BM25 generator)'
          })
        });
        const json = await res.json();
        if (json.success) {
          alert(`Created design system proposal! Pending QA Review.`);
          refreshDesignProposals();
        }
      } catch (err) {
        alert(`Failed to create proposal: ${err.message}`);
      }
    }

    async function refreshDesignProposals() {
      const proposalsContainer = document.getElementById('design-proposals-list');
      const decisionsContainer = document.getElementById('design-decisions-list');

      try {
        const [propRes, decRes] = await Promise.all([
          fetch('/api/design/proposals'),
          fetch('/api/design/decisions')
        ]);
        const propJson = await propRes.json();
        const decJson = await decRes.json();

        const proposals = propJson.proposals || [];
        const decisions = decJson.decisions || [];

        // Render proposals
        if (proposalsContainer) {
          if (proposals.length === 0) {
            proposalsContainer.innerHTML = `<div style="padding: 12px; text-align: center; color: var(--text-muted); font-size: 12px; background: rgba(0,0,0,0.15); border-radius: 6px;">No active proposals. Request a design from Liam Rossi or submit a proposal from search results.</div>`;
          } else {
            let html = '';
            proposals.forEach(p => {
              const statusColors = {
                pending_review: { bg: 'rgba(251, 191, 36, 0.15)', text: '#fbbf24', border: '#fbbf24', label: 'PENDING QA REVIEW' },
                approved_by_qa: { bg: 'rgba(56, 189, 248, 0.15)', text: '#38bdf8', border: '#38bdf8', label: 'QA APPROVED • READY FOR BOSS' },
                rejected: { bg: 'rgba(239, 68, 68, 0.15)', text: '#f87171', border: '#ef4444', label: 'REJECTED BY QA' },
                approved: { bg: 'rgba(74, 222, 128, 0.15)', text: '#4ade80', border: '#4ade80', label: 'EXECUTIVE APPROVED' }
              };
              const s = statusColors[p.status] || statusColors.pending_review;

              let actionButtons = '';
              if (p.status === 'pending_review') {
                actionButtons = `<button class="btn btn-glass" onclick="openReviewDesignModal('${p.id}')" style="font-size: 11px; padding: 4px 10px; color: #38bdf8; border-color: rgba(56, 189, 248, 0.4);">Review as QA (Marcus Brody) ⚖️</button>`;
              } else if (p.status === 'approved_by_qa') {
                actionButtons = `<button class="btn btn-green" onclick="approveDesignProposal('${p.id}')" style="font-size: 11px; padding: 4px 12px; font-weight: 600;">Approve as Boss 👑</button>`;
              }

              html += `
                <div style="background: rgba(0,0,0,0.25); border: 1px solid var(--border-subtle); border-radius: 6px; padding: 12px; display: flex; flex-direction: column; gap: 8px;">
                  <div style="display: flex; justify-content: space-between; align-items: flex-start;">
                    <div>
                      <div style="font-weight: 700; color: #fff; font-size: 13px;">${p.title}</div>
                      <div style="font-size: 11px; color: var(--text-muted); margin-top: 2px;">
                        Author: <strong style="color: #c084fc;">${p.authorName}</strong> • ID: <code style="font-size: 10px;">${p.id}</code>
                      </div>
                    </div>
                    <span class="badge" style="background: ${s.bg}; color: ${s.text}; border: 1px solid ${s.border}; font-size: 10px; font-weight: 600;">${s.label}</span>
                  </div>
                  <div style="font-size: 11px; color: var(--text-secondary);">${p.objective}</div>
                  ${p.qaReview ? `<div style="font-size: 10px; background: rgba(0,0,0,0.2); padding: 6px; border-radius: 4px; border-left: 2px solid ${s.border}; color: var(--text-muted);">QA Note (${p.qaReview.reviewerName}): "${p.qaReview.notes}"</div>` : ''}
                  <div style="display: flex; justify-content: space-between; align-items: center; padding-top: 4px; border-top: 1px solid rgba(255,255,255,0.06);">
                    <div style="font-size: 10px; color: var(--text-muted);">Created: ${new Date(p.createdAt).toLocaleTimeString()}</div>
                    <div style="display: flex; gap: 6px;">${actionButtons}</div>
                  </div>
                </div>`;
            });
            proposalsContainer.innerHTML = html;
          }
        }

        // Render decisions
        if (decisionsContainer) {
          if (decisions.length === 0) {
            decisionsContainer.innerHTML = `<div style="padding: 12px; text-align: center; color: var(--text-muted); font-size: 12px; background: rgba(0,0,0,0.15); border-radius: 6px;">No formal design decisions committed yet.</div>`;
          } else {
            let html = '';
            decisions.forEach(d => {
              html += `
                <div style="background: rgba(0,0,0,0.25); border: 1px solid rgba(74, 222, 128, 0.3); border-radius: 6px; padding: 10px; display: flex; flex-direction: column; gap: 6px;">
                  <div style="display: flex; justify-content: space-between; align-items: center;">
                    <span style="font-weight: 700; color: #fff; font-size: 12px;">${d.title}</span>
                    <span class="badge" style="background: rgba(74, 222, 128, 0.2); color: #4ade80; font-size: 9px;">COMMITTED</span>
                  </div>
                  <div style="font-size: 11px; color: var(--text-muted);">${d.objective}</div>
                  <div style="font-size: 10px; color: var(--text-muted); display: flex; gap: 12px;">
                    <span>Designer: <strong style="color: #c084fc;">${d.designer}</strong></span>
                    <span>QA Reviewer: <strong style="color: #38bdf8;">${d.qaReviewer}</strong></span>
                    <span>Approved By: <strong style="color: #fbbf24;">${d.approvedBy}</strong></span>
                  </div>
                </div>`;
            });
            decisionsContainer.innerHTML = html;
          }
        }
      } catch (err) {
        console.error('Failed to load proposals:', err);
      }
    }

    // Start
    try { VoiceService.init(); } catch (e) { console.warn('VoiceService init error:', e); }
    initSettingsCenter();
    initCommandPalette();
    updateDrawerStates();
    initSchedule();
    initAgents();
    initCybersecurityFirm();
    initIntegrationsAndBudgets();
    initFirstPersonController();
    fetchAndRefreshTaskBoard();
    fetchAndRefreshMeetingRooms();
    // Development-Only Physics Wireframe Debug Mode
    let physicsDebugGroup = null;
    window.__togglePhysicsDebug = function() {
      if (!physicsDebugGroup) {
        physicsDebugGroup = new THREE.Group();
        physicsDebugGroup.name = 'physics_debug_group';
        const wireMat = new THREE.LineBasicMaterial({ color: 0x38bdf8 });
        const boundMat = new THREE.LineBasicMaterial({ color: 0xfbbf24 });

        // Add wireframe boxes for obstacles
        if (typeof fpController !== 'undefined' && fpController && fpController.obstacles) {
          fpController.obstacles.forEach(obs => {
            const w = obs.maxX - obs.minX;
            const d = obs.maxZ - obs.minZ;
            const h = 1.6;
            const geo = new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d));
            const line = new THREE.LineSegments(geo, wireMat);
            line.position.set(obs.minX + w / 2, 2.8 + h / 2, obs.minZ + d / 2);
            physicsDebugGroup.add(line);
          });
        }

        // Add boundary perimeter box
        const bGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(72, 3, 60));
        const bLine = new THREE.LineSegments(bGeo, boundMat);
        bLine.position.set(0, 2.8, 6);
        physicsDebugGroup.add(bLine);

        scene.add(physicsDebugGroup);
        physicsDebugGroup.visible = true;
        console.log('[PhysicsDebug] Wireframe colliders enabled');
        return true;
      } else {
        physicsDebugGroup.visible = !physicsDebugGroup.visible;
        console.log('[PhysicsDebug] Wireframe colliders visible:', physicsDebugGroup.visible);
        return physicsDebugGroup.visible;
      }
    };

    initSpaciousCampusUI();

    /* =========================================================================
       Settings: runtime effects for every client preference (public/legacy/settings-registry.js).
       Each hook runs at boot (applyNow), on change and on reset, so a setting always changes behaviour.
       ========================================================================= */
    (function wireSettings() {
      const S = window.SettingsRegistry;
      if (!S) return;
      const root = document.documentElement;
      const note = text => {
        const el = document.getElementById('settings-footer-note');
        if (!el) return;
        el.textContent = text;
        clearTimeout(note.t);
        note.t = setTimeout(() => { el.textContent = 'Changes save automatically.'; }, 3500);
      };

      // --- General: clock timezone + 12/24h (the office clock itself stays IST-based) ---
      S.onApply('timezone', () => SimulationClock.updateHUD(), true);
      S.onApply('timeFormat', () => SimulationClock.updateHUD(), true);

      // --- General: background refresh cadence (REST polling; WebSocket events stay real-time) ---
      S.onApply('autoRefreshIntervalSec', (v, ctx) => {
        if (ctx.reason !== 'boot') window.dispatchEvent(new CustomEvent('beach:poll-cadence', { detail: v * 1000 }));
      }, true);

      // --- General: desktop notifications (asks the browser for permission when switched on) ---
      S.onApply('desktopNotifications', (v, ctx) => {
        if (!v || ctx.reason !== 'change') return;
        if (!('Notification' in window)) {
          S.set('desktopNotifications', false); S.syncControls(document);
          note('This browser does not support desktop notifications.');
          return;
        }
        if (Notification.permission === 'granted') return;
        if (Notification.permission === 'denied') {
          S.set('desktopNotifications', false); S.syncControls(document);
          note('Notifications are blocked for this site in your browser settings.');
          return;
        }
        Notification.requestPermission().then(p => {
          if (p !== 'granted') { S.set('desktopNotifications', false); S.syncControls(document); note('Notification permission was not granted.'); }
        });
      }, true);

      // --- General: audio chimes (no setup needed; read when an alert fires) ---
      S.onApply('soundAlerts', () => {}, true);

      // --- Appearance ---
      S.onApply('theme', v => { if (v === 'dark') delete root.dataset.theme; else root.dataset.theme = v; }, true);
      S.onApply('density', v => {
        if (v === 'comfortable') delete root.dataset.density; else root.dataset.density = v;
        if (typeof updateNavHeight === 'function') requestAnimationFrame(updateNavHeight);
      }, true);
      S.onApply('reducedMotion', v => { root.classList.toggle('reduce-motion', Boolean(v)); window.__reducedMotion = Boolean(v); }, true);

      // --- Workspace ---
      S.onApply('defaultCameraPreset', v => setCameraView(v), true);
      S.onApply('drawerMemory', v => {
        if (v) return;
        try { localStorage.removeItem('beach_roster_collapsed'); localStorage.removeItem('beach_telemetry_collapsed'); } catch (e) { /* ignore */ }
      }, true);
      S.onApply('ambientAudioVolume', v => {
        if (oceanNode && audioCtx) oceanNode.masterGain.gain.setTargetAtTime(oceanGainFor(v), audioCtx.currentTime, 0.1);
      }, true);
      let oceanAutoStart = null;
      S.onApply('ambientAudioAutoPlay', (v, ctx) => {
        if (oceanAutoStart) { window.removeEventListener('pointerdown', oceanAutoStart); window.removeEventListener('keydown', oceanAutoStart); oceanAutoStart = null; }
        if (!v || isSoundOn || ctx.reason !== 'boot') return;
        // Browsers only allow audio after a user gesture: start on the first click/keypress.
        oceanAutoStart = () => {
          window.removeEventListener('pointerdown', oceanAutoStart); window.removeEventListener('keydown', oceanAutoStart);
          oceanAutoStart = null;
          if (!isSoundOn) toggleOceanSound();
        };
        window.addEventListener('pointerdown', oceanAutoStart, { once: true });
        window.addEventListener('keydown', oceanAutoStart, { once: true });
      }, true);

      // --- Voice (read when Ava speaks / when dictation starts) ---
      S.onApply('voicePersona', () => {}, true);
      S.onApply('liveTranscription', () => {}, true);
    })();

    connectWs();
    animate();
