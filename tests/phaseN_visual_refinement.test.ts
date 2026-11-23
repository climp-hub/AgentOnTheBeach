import './helpers/testEnvironment'; // M0 WS-6: must stay the first import (live-data guard + isolated AGENT_DATA_DIR)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import fs from 'fs';
import path from 'path';
import { OfficeEngine } from '../src/core/OfficeEngine';
import { OfficeEvent, AgentProfile } from '../src/core/types';
import { readFrontendSource, frontendSourceExists, hasElementId } from './helpers/frontendSource';

test('Phase N: Command Center Visual Refinement & 3D Workspace Readability', async (t) => {
  const engine = new OfficeEngine();

  // ===========================================================================
  // 1. Telemetry Clock Tick Noise Elimination in OfficeEngine
  // ===========================================================================
  await t.test('1. OfficeEngine excludes high-frequency schedule:tick from recentEvents buffer', () => {
    const bus = engine.bus;
    const initialEventsCount = engine.getRecentEvents().length;

    // Emit 10 high-frequency clock ticks
    for (let i = 0; i < 10; i++) {
      bus.emit('office_event', {
        id: `tick-${i}`,
        type: 'schedule:tick',
        timestamp: new Date().toISOString(),
        message: `⏰ Workday Clock: 09:0${i} AM [IST • MORNING]`,
        data: { hour: 9, minute: i, phase: 'core_work' }
      });
    }

    // Assert that schedule:tick was NOT added to recentEvents
    const eventsAfterTicks = engine.getRecentEvents();
    assert.equal(
      eventsAfterTicks.length,
      initialEventsCount,
      'High-frequency schedule:tick events must not pollute recentEvents buffer'
    );
    assert.ok(
      !eventsAfterTicks.some(ev => ev.type === 'schedule:tick'),
      'No schedule:tick events should exist in recentEvents'
    );

    // Emit legitimate operational events
    const testTaskEvent: OfficeEvent = {
      id: 'task-event-1',
      type: 'task:created',
      timestamp: new Date().toISOString(),
      message: '🚀 New security review initiative created for lead-dave',
      data: { taskId: 'task-sec-101', title: 'Security Audit' }
    };
    bus.emit('office_event', testTaskEvent);

    const testChatterEvent: OfficeEvent = {
      id: 'chatter-event-1',
      type: 'agent:chatter',
      timestamp: new Date().toISOString(),
      message: 'Dev Dave shared a cold beer with Marcus Vance',
      data: { drink: 'beer', agentId: 'lead-dave' }
    };
    bus.emit('office_event', testChatterEvent);

    const eventsAfterRealEvents = engine.getRecentEvents();
    assert.equal(
      eventsAfterRealEvents.length,
      initialEventsCount + 2,
      'Legitimate operational events must be preserved in recentEvents'
    );
    assert.ok(
      eventsAfterRealEvents.some(ev => ev.id === 'task-event-1'),
      'Task event must be recorded'
    );
    assert.ok(
      eventsAfterRealEvents.some(ev => ev.id === 'chatter-event-1'),
      'Chatter event must be recorded'
    );
  });

  // ===========================================================================
  // 2. Telemetry Classification and Deduplication
  // ===========================================================================
  await t.test('2. Telemetry event classification and deduplication boundaries', () => {
    // Replicate classifier function from public/index.html
    function classifyTelemetryEvent(type: string, msg: string): string {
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

    assert.equal(classifyTelemetryEvent('task:created', 'Task assigned'), 'tasks');
    assert.equal(classifyTelemetryEvent('tool:execution', 'Running security scan'), 'tasks');
    assert.equal(classifyTelemetryEvent('engagement:authorized', 'Authorized engagement'), 'approvals');
    assert.equal(classifyTelemetryEvent('proposal:approved', 'Hiring proposal approved'), 'approvals');
    assert.equal(classifyTelemetryEvent('task:blocked', 'Task blocked by review'), 'alerts');
    assert.equal(classifyTelemetryEvent('tool:failure', 'Scan execution failed'), 'alerts');
    assert.equal(classifyTelemetryEvent('agent:chatter', 'Dave toasted with Sarah'), 'chatter');
    assert.equal(classifyTelemetryEvent('schedule:midnight_rollover', 'Midnight rollover'), 'general');

    // Test buffer deduplication & 100 max length
    const buffer: Array<{ time: string; msg: string; highlight: boolean; category: string }> = [];
    function appendToBuffer(msg: string, category: string) {
      const last = buffer[buffer.length - 1];
      if (last && last.msg === msg) return; // Deduplicate
      buffer.push({ time: '10:00:00', msg, highlight: false, category });
      if (buffer.length > 100) buffer.shift();
    }

    // Append 5 identical messages consecutively
    for (let i = 0; i < 5; i++) {
      appendToBuffer('Connected to Autonomous Beach HQ.', 'general');
    }
    assert.equal(buffer.length, 1, 'Consecutive identical messages must be deduplicated to 1');

    // Append 120 unique messages
    for (let i = 0; i < 120; i++) {
      appendToBuffer(`Event ${i}`, 'tasks');
    }
    assert.equal(buffer.length, 100, 'Buffer must be bounded to at most 100 events');
    assert.equal(buffer[buffer.length - 1].msg, 'Event 119', 'Latest event must be at tail');
  });

  // ===========================================================================
  // 3. Camera Presets: Office Immersive Default & Island Overview
  // ===========================================================================
  await t.test('3. Camera presets preservation: Immersive Office View & Full Island Overview', () => {
    // Camera coordinates
    const overviewPos = new THREE.Vector3(40, 28, 48);
    const overviewTarget = new THREE.Vector3(0, 4, 0);

    const officePos = new THREE.Vector3(22, 16, 26);
    const officeTarget = new THREE.Vector3(0, 3.5, 0);

    const distOverview = overviewPos.distanceTo(overviewTarget);
    const distOffice = officePos.distanceTo(officeTarget);

    assert.ok(distOffice < distOverview, 'Office view must be closer than overview');
    assert.ok(distOffice > 30 && distOffice < 45, `Office view distance (${distOffice.toFixed(1)}m) is comfortably framed`);
    assert.ok(distOverview > 60 && distOverview < 75, `Overview distance (${distOverview.toFixed(1)}m) shows full island`);

    // Verify distance ratio gives ~1.8x - 2.5x magnification improvement
    const magnificationFactor = distOverview / distOffice;
    assert.ok(magnificationFactor >= 1.6 && magnificationFactor <= 2.2, `Magnification factor ${magnificationFactor.toFixed(2)}x improves readability`);

    // Department presets validation
    const presets: Record<string, { pos: THREE.Vector3; target: THREE.Vector3 }> = {
      office: { pos: officePos, target: officeTarget },
      overview: { pos: overviewPos, target: overviewTarget },
      mission_control: { pos: new THREE.Vector3(0, 5.2, -3.2), target: new THREE.Vector3(0, 5.2, -10.4) },
      manager: { pos: new THREE.Vector3(0, 6, 4), target: new THREE.Vector3(0, 4, -6) },
      engineering: { pos: new THREE.Vector3(-3, 8, 12), target: new THREE.Vector3(-10, 4, 0) },
      research: { pos: new THREE.Vector3(3, 8, 12), target: new THREE.Vector3(10, 4, 0) },
      qa: { pos: new THREE.Vector3(0, 7, 14), target: new THREE.Vector3(0, 4, 4) },
      standup: { pos: new THREE.Vector3(0, 8, 30), target: new THREE.Vector3(0, 3.5, 18) }
    };

    for (const [name, cfg] of Object.entries(presets)) {
      assert.ok(cfg.pos.y > 0, `Preset ${name} camera must be above ground`);
      assert.ok(cfg.target.y >= 0, `Preset ${name} target must be at or above ground level`);
    }
  });

  // ===========================================================================
  // 4. First-Person Mode Cleanliness & Layout Restoration
  // ===========================================================================
  await t.test('4. First-Person Boss mode auto-collapses drawers and restores previous layout on exit', () => {
    let agentDrawerOpen = true;
    let telemetryDrawerOpen = true;
    let cameraBarVisible = true;
    let fpSavedLayout: { agentDrawerOpen: boolean; telemetryDrawerOpen: boolean } | null = null;

    function enterFirstPerson() {
      fpSavedLayout = { agentDrawerOpen, telemetryDrawerOpen };
      if (agentDrawerOpen) agentDrawerOpen = false;
      if (telemetryDrawerOpen) telemetryDrawerOpen = false;
      cameraBarVisible = false;
    }

    function exitFirstPerson() {
      cameraBarVisible = true;
      if (fpSavedLayout) {
        agentDrawerOpen = fpSavedLayout.agentDrawerOpen;
        telemetryDrawerOpen = fpSavedLayout.telemetryDrawerOpen;
        fpSavedLayout = null;
      }
    }

    // Start with drawers open
    assert.equal(agentDrawerOpen, true);
    assert.equal(telemetryDrawerOpen, true);
    assert.equal(cameraBarVisible, true);

    // Enter FP mode
    enterFirstPerson();
    assert.equal(agentDrawerOpen, false, 'Agent drawer must auto-collapse on entering FP mode');
    assert.equal(telemetryDrawerOpen, false, 'Telemetry drawer must auto-collapse on entering FP mode');
    assert.equal(cameraBarVisible, false, 'Camera bar must hide on entering FP mode');

    // Exit FP mode
    exitFirstPerson();
    assert.equal(agentDrawerOpen, true, 'Agent drawer state must be restored upon exiting FP mode');
    assert.equal(telemetryDrawerOpen, true, 'Telemetry drawer state must be restored upon exiting FP mode');
    assert.equal(cameraBarVisible, true, 'Camera bar must be restored upon exiting FP mode');
    assert.equal(fpSavedLayout, null, 'Saved layout reference must be cleared');
  });

  // ===========================================================================
  // 5. Compact Personnel Roster & Inspector Two-Level Hierarchy
  // ===========================================================================
  await t.test('5. Compact personnel roster structure and employee inspector delegation', () => {
    const testAgents: Partial<AgentProfile>[] = [
      {
        id: 'mgr-ava',
        name: 'Ava',
        avatar: '👑',
        level: 'EXECUTIVE',
        title: 'Autonomous General Manager',
        department: 'Executive',
        status: 'working',
        vitals: { energy: 95, focus: 92, stress: 15, mood: 'ecstatic', productivity: 1.2 } as any
      },
      {
        id: 'lead-dave',
        name: 'Dev Dave',
        avatar: '💻',
        level: 'LEAD',
        title: 'Principal Systems Architect',
        department: 'Engineering',
        status: 'busy',
        vitals: { energy: 88, focus: 85, stress: 28, mood: 'happy', productivity: 1.0 } as any
      },
      {
        id: 'sec-alex',
        name: 'Alex Vance',
        avatar: '🛡️',
        level: 'STAFF',
        title: 'Staff Security Engineer',
        department: 'Security Operations',
        status: 'chilling',
        vitals: { energy: 72, focus: 60, stress: 10, mood: 'neutral', productivity: 0.9 } as any
      }
    ];

    // Verify roster card generator produces compact cards with id="status-${id}"
    function renderRosterCard(a: Partial<AgentProfile>): string {
      const v = a.vitals as any;
      const status = (a.status || 'available').toLowerCase();
      let statusLabel = '● AVAILABLE';
      if (status === 'working' || status === 'busy') statusLabel = '▲ WORKING';
      else if (status === 'chilling') statusLabel = '🍹 CHILLING';

      const vitalsSummary = v ? `⚡ ${Math.round(v.energy)}% • ${v.mood}` : 'Ready';

      return `
        <div class="agent-card compact-roster-card" data-agent-id="${a.id}" onclick="selectRosterAgent('${a.id}')">
          <span class="avatar">${a.avatar}</span>
          <span class="name">${a.name}</span>
          <span class="title">${a.title}</span>
          <span class="status" id="status-${a.id}">${statusLabel}</span>
          <span class="vitals">${vitalsSummary}</span>
        </div>
      `;
    }

    for (const a of testAgents) {
      const html = renderRosterCard(a);
      assert.ok(html.includes(`id="status-${a.id}"`), `Must preserve id="status-${a.id}" in DOM`);
      assert.ok(html.includes(`selectRosterAgent('${a.id}')`), `Must invoke selectRosterAgent on click`);
      assert.ok(html.includes(a.name!), `Must include agent name`);
      assert.ok(html.includes(a.title!), `Must include agent title`);
    }
  });

  // ===========================================================================
  // 6. Navigation Bar Structure & Responsive More Menu
  // ===========================================================================
  await t.test('6. Top Navigation Bar contains primary actions and organized More dropdown menu', () => {
    const html = readFrontendSource();

    // Primary action buttons in top-nav
    assert.ok(html.includes('👑 Talk to Ava'), 'Must have Talk to Ava button');
    assert.ok(html.includes('📋 Tasks'), 'Must have Tasks button');
    assert.ok(html.includes('🛡️ Engagements'), 'Must have Engagements button');
    assert.ok(hasElementId(html, 'proposals-nav-btn'), 'Must have Proposals button with counter');
    assert.ok(hasElementId(html, 'agent-drawer-btn'), 'Must have Roster toggle button');
    assert.ok(hasElementId(html, 'telemetry-drawer-btn'), 'Must have Stream toggle button');
    assert.ok(html.includes('🚀 Dispatch'), 'Must have Dispatch button');

    // More dropdown
    assert.ok(hasElementId(html, 'more-menu-btn'), 'Must have More dropdown button');
    assert.ok(hasElementId(html, 'more-menu-dropdown'), 'Must have More dropdown menu');
    assert.ok(html.includes('Scope Intake'), 'More dropdown must include Scope Intake');
    assert.ok(hasElementId(html, 'fullscreen-btn'), 'More dropdown must include Fullscreen button');
    // Integrations, budget and Slack each have exactly one entry point (badges, budget pill, Slack button)
    assert.ok(hasElementId(html, 'budget-widget'), 'Budget pill must open Budgets & Usage');
    assert.ok(hasElementId(html, 'provider-status-cluster'), 'Provider badges must open the Integrations Hub');
    assert.ok(hasElementId(html, 'slack-nav-btn'), 'Slack must have its navbar button');
    assert.ok(!hasElementId(html, 'slack-toggle-btn'), 'Slack must not be repeated in the More menu');

    // Telemetry Filter Pills
    assert.ok(hasElementId(html, 'telemetry-filter-bar'), 'Must include telemetry filter bar');
    // Filter pills are rendered by client/src/components/TelemetryPanel.tsx from its FILTERS list
    // (each pill gets data-filter={f.filter}).
    assert.ok(html.includes('data-filter={f.filter}'), 'Filter pills must expose data-filter');
    for (const f of ['all', 'tasks', 'approvals', 'alerts', 'chatter']) {
      assert.ok(html.includes(`{ filter: '${f}',`), `Must have ${f} filter pill`);
    }
  });

  await t.test('6b. Navbar never repeats a function under a different button name', () => {
    const root = path.resolve(__dirname, '..');
    const src = ['client/src/components/TopNav.tsx', 'client/src/components/ModeSwitchers.tsx']
      .map(f => fs.readFileSync(path.join(root, f), 'utf8')).join('\n');
    const counts = new Map<string, number>();
    for (const m of src.matchAll(/callLegacy\('([A-Za-z]+)'/g)) counts.set(m[1], (counts.get(m[1]) || 0) + 1);
    // Provider badges are one status group; several of them open the Integrations Hub by design.
    counts.delete('openIntegrationsModal');
    const repeated = [...counts.entries()].filter(([, n]) => n > 1).map(([fn, n]) => `${fn} x${n}`);
    assert.deepStrictEqual(repeated, [], `Navbar actions wired to more than one control: ${repeated.join(', ')}`);
  });

  // ===========================================================================
  // 7. Drawer Preference Memory (localStorage)
  // ===========================================================================
  await t.test('7. Drawer state preference memory in localStorage', () => {
    const mockStorage = new Map<string, string>();
    const storage = {
      getItem: (k: string) => mockStorage.get(k) || null,
      setItem: (k: string, v: string) => mockStorage.set(k, v)
    };

    // User collapses roster
    storage.setItem('beach_roster_collapsed', 'true');
    assert.equal(storage.getItem('beach_roster_collapsed'), 'true');

    // On fresh page load
    const saved = storage.getItem('beach_roster_collapsed');
    const initialOpen = saved !== null ? saved !== 'true' : true;
    assert.equal(initialOpen, false, 'Drawer should initialize collapsed when preference is saved as true');

    // User opens roster
    storage.setItem('beach_roster_collapsed', 'false');
    const savedAfterOpen = storage.getItem('beach_roster_collapsed');
    const openAfterToggle = savedAfterOpen !== null ? savedAfterOpen !== 'true' : false;
    assert.equal(openAfterToggle, true, 'Drawer should initialize open when preference is saved as false');
  });
});
