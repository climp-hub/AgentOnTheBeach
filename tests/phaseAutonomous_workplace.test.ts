import './helpers/testEnvironment'; // M0 WS-6: must stay the first import (live-data guard + isolated AGENT_DATA_DIR)
import { createIsolatedDataDir } from './helpers/testDataIsolation';
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'os';
import path from 'path';
import fs from 'fs';
import { PersistenceConfig } from '../src/core/PersistenceConfig';
import { OfficeEngine } from '../src/core/OfficeEngine';
import { AutonomousWorkplaceManager } from '../src/core/AutonomousWorkplaceManager';

// Isolate test environment
const testDataDir = createIsolatedDataDir('beach-autonomous-workplace'); // fixture-seeded temp dir (M0 WS-6); never copies live data/
process.env.AGENT_DATA_DIR = testDataDir;
PersistenceConfig.setDataDir(testDataDir);

test('Assignment 05: Autonomous Workplace Behavior, Social Intelligence, Recreation & Meetings', async (t) => {
  const engine = new OfficeEngine();
  const manager = engine.getAutonomousWorkplace();
  const org = engine.org;
  const taskBoard = engine.taskBoard;

  t.after(() => {
    engine.stop();
    PersistenceConfig.resetDataDir();
  });

  // ===========================================================================
  // 1. Physical Recreational Capacity Initialization
  // ===========================================================================
  await t.test('1. Physical recreational slots are calibrated with valid capacities and coordinates', () => {
    const tikiSlots = manager.getTikiSlots();
    assert.equal(tikiSlots.length, 5, 'Tiki Bar has exactly 5 slots');
    const stools = tikiSlots.filter(s => s.subType === 'stool');
    const stands = tikiSlots.filter(s => s.subType === 'stand');
    assert.equal(stools.length, 3, 'Exactly 3 bar stools');
    assert.equal(stands.length, 2, 'Exactly 2 standing slots');

    for (const slot of tikiSlots) {
      assert.equal(slot.position.y, 2.5, 'Tiki bar slots sit on calibrated deck (y=2.5m)');
      assert.equal(slot.occupantId, null, 'Initially unoccupied');
    }

    const loungeSlots = manager.getLoungeSlots();
    assert.equal(loungeSlots.length, 10, 'Lounge has exactly 10 slots (4 benches + 6 campfire seats)');
    const benches = loungeSlots.filter(s => s.subType === 'bench');
    const fireSeats = loungeSlots.filter(s => s.subType === 'campfire');
    assert.equal(benches.length, 4, '4 picnic benches');
    assert.equal(fireSeats.length, 6, '6 campfire circle seats');

    const volleyballSlots = manager.getVolleyballSlots();
    assert.equal(volleyballSlots.length, 6, 'Volleyball court has 6 player slots');
    const westSlots = volleyballSlots.filter(s => s.subType === 'court_west');
    const eastSlots = volleyballSlots.filter(s => s.subType === 'court_east');
    assert.equal(westSlots.length, 3, '3 Team West slots');
    assert.equal(eastSlots.length, 3, '3 Team East slots');
    for (const slot of volleyballSlots) {
      assert.equal(slot.position.y, 2.0, 'Volleyball court slots sit on calibrated sand surface (y=2.0m)');
    }
  });

  // ===========================================================================
  // 2. Social Intelligence Handshake & State Management
  // ===========================================================================
  await t.test('2. Social handshake establishes pair conversation, faces partner, and blocks duplicates', () => {
    const agentA = org.getAgent('dev-devon');
    const agentB = org.getAgent('qa-chloe');
    assert.ok(agentA && agentB);

    agentA.setStatus('idle');
    agentB.setStatus('idle');

    let socialStartedFired = false;
    let eventData: any = null;
    const listener = (ev: any) => {
      if (ev.type === 'agent:social_started') {
        socialStartedFired = true;
        eventData = ev;
      }
    };
    engine.bus.on('office_event', listener);

    const baseTime = 1000000;
    const accepted = manager.requestSocialInteraction(agentA.profile.id, agentB.profile.id, baseTime);
    assert.equal(accepted, true, 'Handshake accepted between idle agents');
    assert.equal(socialStartedFired, true, 'agent:social_started event emitted');
    assert.equal(eventData.agentId, agentA.profile.id);
    assert.equal(eventData.targetAgentId, agentB.profile.id);

    // Verify both agents updated to socializing
    assert.equal(agentA.profile.status, 'chilling');
    assert.equal(agentB.profile.status, 'chilling');
    assert.equal(agentA.profile.routine?.currentActivity, 'socializing');
    assert.equal(agentB.profile.routine?.currentActivity, 'socializing');
    assert.equal(agentA.profile.routine?.targetPartnerId, agentB.profile.id);
    assert.equal(agentB.profile.routine?.targetPartnerId, agentA.profile.id);

    // Handshake rejection: Cannot start another conversation while already in one
    const agentC = org.getAgent('res-leo');
    assert.ok(agentC);
    agentC.setStatus('idle');
    const duplicateAttempt = manager.requestSocialInteraction(agentC.profile.id, agentA.profile.id, baseTime);
    assert.equal(duplicateAttempt, false, 'Rejected: Agent A is already in a conversation');

    // Natural termination
    manager.concludeSocialSession(eventData.data.sessionId, baseTime + 20000);
    assert.equal(agentA.profile.routine?.targetPartnerId, undefined, 'Partner unlinked upon conclusion');
    assert.equal(agentB.profile.routine?.targetPartnerId, undefined, 'Partner unlinked upon conclusion');

    // Peer cooldown guard: cannot immediately chat with same peer
    const immediateRepeat = manager.requestSocialInteraction(agentA.profile.id, agentB.profile.id, baseTime + 25000);
    assert.equal(immediateRepeat, false, 'Rejected: Peer social cooldown active (< 30s)');

    // After cooldown elapsed (35s later), can chat again
    const laterChat = manager.requestSocialInteraction(agentA.profile.id, agentB.profile.id, baseTime + 55000);
    assert.equal(laterChat, true, 'Accepted: Peer social cooldown elapsed (> 30s)');
    manager.concludeSocialSession(manager.getAgentRecord(agentA.profile.id)!.activeSessionId!, baseTime + 70000);

    engine.bus.off('office_event', listener);
  });

  // ===========================================================================
  // 3. Social Interaction Decline on Busy / In Meeting / High Focus
  // ===========================================================================
  await t.test('3. Social invitations are politely declined when target is busy, in meeting, or deep focus', () => {
    const devon = org.getAgent('dev-devon')!;
    const marcus = org.getAgent('lead-marcus')!;
    devon.setStatus('idle');

    // Case A: Target is busy
    marcus.setStatus('busy');
    assert.equal(manager.requestSocialInteraction(devon.profile.id, marcus.profile.id), false, 'Declined when busy');

    // Case B: Target is in meeting
    marcus.setStatus('in_meeting');
    assert.equal(manager.requestSocialInteraction(devon.profile.id, marcus.profile.id), false, 'Declined when in meeting');

    // Case C: Target is in deep focus (focus > 85)
    marcus.setStatus('idle');
    marcus.profile.vitals = { energy: 80, focus: 95, stress: 20, mood: 'happy', productivity: 1.2, consecutiveWorkMinutes: 30, totalWorkMinutesToday: 30, totalBreakMinutesToday: 0 };
    const available = manager.findAvailableColleague(devon.profile.id);
    if (available) {
      assert.notEqual(available.profile.id, marcus.profile.id, 'High-focus colleague excluded from candidate pool');
    }
  });

  // ===========================================================================
  // 4. Tiki Bar Capacity & Overflow Fallback to Lounge
  // ===========================================================================
  await t.test('4. Tiki Bar handles capacity (5 slots) and overflows gracefully to Lounge', () => {
    const agents = org.getAllAgents();
    const time = 2000000;

    // Fill all 5 Tiki Bar slots
    const claimedSlots = [];
    for (let i = 0; i < 5; i++) {
      const slot = manager.claimTikiBarSlot(agents[i].profile.id, time);
      assert.ok(slot, `Agent ${i} claimed slot`);
      assert.equal(slot.zone, 'tiki_bar');
      claimedSlots.push(slot);
    }

    assert.equal(claimedSlots.length, 5);
    const overview = manager.getWorkplaceOverview();
    assert.equal(overview.tikiBarOccupancy.occupied, 5);
    assert.equal(overview.tikiBarOccupancy.capacity, 5);

    // 6th agent tries to visit Tiki Bar -> Gracefully falls back to Lounge!
    const overflowAgent = agents[5];
    const fallbackSlot = manager.claimTikiBarSlot(overflowAgent.profile.id, time);
    assert.ok(fallbackSlot, 'Overflow agent receives fallback slot');
    assert.equal(fallbackSlot.zone, 'lounge', 'Fallback slot is in lounge zone');

    // Release all claimed slots
    for (let i = 0; i < 5; i++) {
      manager.releaseTikiBarSlot(agents[i].profile.id, time + 40000);
      assert.equal(manager.getAgentRecord(agents[i].profile.id)?.currentActivity, 'RETURNING_TO_WORK');
    }
    manager.releaseLoungeSlot(overflowAgent.profile.id, time + 40000);
  });

  // ===========================================================================
  // 5. Beach Volleyball Match Formation, Rallies, Point & Conclude
  // ===========================================================================
  await t.test('5. Beach Volleyball coordinates team balance, rally volleys, point scoring, and cleanup', () => {
    const agents = org.getAllAgents();
    const time = 3000000;

    // 4 agents join (2v2 match)
    const p1 = agents[0].profile.id;
    const p2 = agents[1].profile.id;
    const p3 = agents[2].profile.id;
    const p4 = agents[3].profile.id;

    assert.equal(manager.joinVolleyball(p1, time), true);
    assert.equal(manager.joinVolleyball(p2, time), true);
    assert.equal(manager.joinVolleyball(p3, time), true);
    assert.equal(manager.joinVolleyball(p4, time), true);

    const match = manager.getActiveVolleyballMatch();
    assert.ok(match, 'Volleyball match formed');
    assert.equal(match.teamWest.length, 2, '2 players on Team West');
    assert.equal(match.teamEast.length, 2, '2 players on Team East');
    assert.equal(match.state, 'in_progress', 'Match transitioned to in_progress');

    // Step rallies
    let completed = false;
    for (let r = 0; r < 12; r++) {
      const step = manager.stepVolleyballRally(time + r * 2000);
      if (step.completed) {
        completed = true;
        assert.ok(step.scoringTeam, 'Scoring team identified');
        break;
      }
    }

    assert.equal(completed, true, 'Match reached target rallies and scored point');
    assert.equal(manager.getActiveVolleyballMatch(), null, 'Match cleaned up after conclusion');

    // Verify all players returned to work
    for (const pid of [p1, p2, p3, p4]) {
      const rec = manager.getAgentRecord(pid);
      assert.equal(rec?.currentActivity, 'RETURNING_TO_WORK');
      assert.equal(org.getAgent(pid)?.profile.routine?.destination, 'workstation');
    }
  });

  // ===========================================================================
  // 6. Meeting Preemption over Social and Recreation
  // ===========================================================================
  await t.test('6. Urgent meetings immediately preempt active recreation and social activities', () => {
    const devon = org.getAgent('dev-devon')!;
    const time = 4000000;

    // Devon is currently chilling at the Tiki Bar
    devon.setStatus('idle');
    manager.claimTikiBarSlot(devon.profile.id, time);
    assert.equal(manager.getAgentRecord(devon.profile.id)?.currentActivity, 'AT_TIKI_BAR');

    // Meeting is called
    manager.handleMeetingCalled(devon.profile.id, 'meeting-urgent-sync', 'room-exec', time + 5000);
    assert.equal(manager.getAgentRecord(devon.profile.id)?.currentActivity, 'MEETING');
    assert.equal(devon.profile.status, 'in_meeting');
    assert.equal(devon.profile.routine?.destination, 'meeting_room');

    // Tiki slot was cleanly vacated
    const tikiSlots = manager.getTikiSlots();
    assert.equal(tikiSlots.some(s => s.occupantId === devon.profile.id), false, 'Tiki slot vacated');

    // Conclude meeting
    manager.handleMeetingConcluded(devon.profile.id, time + 25000);
    assert.equal(manager.getAgentRecord(devon.profile.id)?.currentActivity, 'RETURNING_TO_WORK');
    assert.equal(devon.profile.status, 'idle');
    assert.equal(devon.profile.routine?.destination, 'workstation');
  });

  // ===========================================================================
  // 7. Decision Matrix Priority Ladder & Anti-Oscillation Cooldowns
  // ===========================================================================
  await t.test('7. Priority hierarchy strictly governs state transitions with anti-oscillation cooldowns', () => {
    const devon = org.getAgent('dev-devon')!;
    const time = 5000000;
    // Explicit precondition (M0 WS-6): Devon has no active high/urgent task, so the decision is governed by
    // cooldowns rather than Priority 1 (urgent business task). With isolated fixture data the default
    // TaskBoard seed assigns an in-progress high-priority task to dev-devon; this test previously relied
    // on whatever the live task board happened to contain.
    for (const task of taskBoard.getAllTasks()) {
      const active = task.status === 'in_progress' || task.status === 'assigned_to_lead' || task.status === 'delegated_to_worker';
      const ownedByDevon = task.assignedWorkerId === devon.profile.id || task.assignedLeadId === devon.profile.id;
      if (active && ownedByDevon && (task.priority === 'urgent' || task.priority === 'high')) task.priority = 'medium';
    }
    devon.setStatus('idle');
    const rec = manager.getAgentRecord(devon.profile.id)!;
    rec.currentActivity = 'IDLE';
    rec.workStartedAt = time - 5000; // only worked 5 seconds (< 30s min work duration)
    rec.lastBreakFinishedAt = time - 10000; // broke 10 seconds ago (< 45s cooldown)

    // Fatigue simulated
    devon.profile.vitals = { energy: 15, focus: 40, stress: 90, mood: 'stressed', productivity: 0.8, consecutiveWorkMinutes: 45, totalWorkMinutesToday: 45, totalBreakMinutesToday: 0 };

    // Evaluation: should NOT thrash to break because cooldowns are active
    const decision1 = manager.evaluateAgentDecision(devon, time);
    assert.equal(decision1, 'IDLE', 'Anti-oscillation guard holds agent at desk until cooldown elapses');

    // Fast-forward past both minimum work duration (30s) and break cooldown (45s)
    const futureTime = time + 60000;
    rec.workStartedAt = time; // worked 60s
    const decision2 = manager.evaluateAgentDecision(devon, futureTime);
    assert.ok(decision2 === 'AT_TIKI_BAR' || decision2 === 'AT_LOUNGE' || decision2 === 'PLAYING_VOLLEYBALL', 'Fatigue-driven break triggered once cooldown elapsed');

    // Clean up
    if (decision2 === 'AT_TIKI_BAR') manager.releaseTikiBarSlot(devon.profile.id, futureTime + 35000);
    else if (decision2 === 'AT_LOUNGE') manager.releaseLoungeSlot(devon.profile.id, futureTime + 35000);
    else manager.concludeVolleyballMatch(futureTime + 35000);
  });

  // ===========================================================================
  // 8. Workplace Overview Telemetry
  // ===========================================================================
  await t.test('8. getWorkplaceOverview accurately tallies state counts and occupancy', () => {
    const overview = manager.getWorkplaceOverview();
    assert.equal(overview.totalAgents, org.getAllAgents().length, 'All org agents tracked');
    assert.ok(overview.stateCounts.IDLE >= 0);
    assert.ok(overview.stateCounts.WORKING >= 0);
    assert.equal(overview.tikiBarOccupancy.capacity, 5);
    assert.equal(overview.loungeOccupancy.capacity, 10);
    assert.equal(overview.volleyballOccupancy.capacity, 6);
  });
});
