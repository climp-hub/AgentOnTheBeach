import './helpers/testEnvironment'; // M0 WS-6: must stay the first import (live-data guard + isolated AGENT_DATA_DIR)
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'events';
import { OfficeEngine } from '../src/core/OfficeEngine';
import { createServer } from '../src/server/server';
import { installOfficeSession } from './helpers/officeSession';

test('Phase G: Autonomous Company Coordination & Executive Daily Operations', async (t) => {
  const bus = new EventEmitter();

  await t.test('1. CompanyStateService synthesizes comprehensive cybersecurity telemetry', () => {
    const engine = new OfficeEngine();
    engine.stopAutonomousSocialLoop();

    // Create an unapproved engagement to trigger pending approval
    const eng = engine.engagements.createEngagement({
      name: `Fintech Gateway Security Audit ${Date.now()}`,
      clientName: 'Fintech Global',
      targets: ['https://api.fintechglobal.internal'],
      authorizeImmediately: false // PENDING APPROVAL
    });

    // Create a hiring request pending approval
    const hiringReq = engine.hr.createHiringRequest({
      role: 'Reverse Engineering & Malware Analyst',
      department: 'Security Operations',
      justification: 'Critical demand for analyzing client firmware samples',
      requiredSkills: ['reverse_engineering', 'ghidra']
    });

    const state = engine.companyStateService.getLiveState();

    // 1. Engagements summary
    assert.ok(state.engagementsSummary);
    assert.ok(state.engagementsSummary.total >= 1);
    assert.ok(state.engagementsSummary.pendingAuthorization >= 1);

    // 2. Pending approvals
    assert.ok(state.pendingApprovals);
    assert.ok(state.pendingApprovals.length >= 2);
    assert.ok(state.pendingApprovals.some(p => p.type === 'engagement_scope' && p.id === eng.id));
    assert.ok(state.pendingApprovals.some(p => p.type === 'hiring' && p.id === hiringReq.id));

    // 3. Recruitment recommendations
    assert.ok(state.recruitmentRecommendations);
    assert.ok(state.recruitmentRecommendations.length >= 1);

    // 4. Strict IST World Clock verification
    assert.ok(state.schedule.time);
    assert.equal(state.schedule.timezone, 'Asia/Kolkata');
    assert.equal(state.schedule.timezoneLabel, 'IST');
  });

  await t.test('2. Manager Ava delivers grounded executive responses for Boss queries', async () => {
    const engine = new OfficeEngine();
    engine.stopAutonomousSocialLoop();

    const manager = engine.org.getManager();
    assert.ok(manager);

    // Create pending engagement
    engine.engagements.createEngagement({
      name: `Core Banking Pentest ${Date.now()}`,
      clientName: 'CoreBank',
      targets: ['https://bank.internal'],
      authorizeImmediately: false
    });

    const liveState = engine.companyStateService.getLiveState();

    // A. Query about pending approvals
    const approvalResponse = await manager.interactWithBoss('What proposals or items require my executive approval?', liveState);
    assert.ok(approvalResponse.speech.toLowerCase().includes('approval') || approvalResponse.speech.toLowerCase().includes('proposal'));
    assert.ok(approvalResponse.speech.length > 20);

    // B. Query about recruitment & staffing capacity
    const hiringResponse = await manager.interactWithBoss('What is our current hiring capacity and staffing recommendation?', liveState);
    assert.ok(hiringResponse.speech.toLowerCase().includes('staffing') || hiringResponse.speech.toLowerCase().includes('capacity') || hiringResponse.speech.toLowerCase().includes('headcount'));

    // C. Query about security engagements
    const engResponse = await manager.interactWithBoss('Brief me on our active security engagements and pentest pipeline.', liveState);
    assert.ok(engResponse.speech.toLowerCase().includes('engagement') || engResponse.speech.toLowerCase().includes('pipeline'));
  });

  await t.test('3. Ava executes Boss delegation command for authorized engagement', async () => {
    const engine = new OfficeEngine();
    engine.stopAutonomousSocialLoop();

    const manager = engine.org.getManager();
    assert.ok(manager);

    // Create and authorize engagement
    const eng = engine.engagements.createEngagement({
      name: `Mobile Banking API Review ${Date.now()}`,
      clientName: 'MobileBank Corp',
      targets: ['https://mobile.api.internal'],
      authorizeImmediately: true
    });

    // Execute manager delegation action
    const actionResult = await engine.executeManagerAction({
      type: 'delegate_engagement',
      parameters: { engagementId: eng.id }
    });

    assert.ok(actionResult.includes('delegated to Lead'));
    assert.ok(actionResult.includes('tasks scheduled'));

    const updatedEng = engine.engagements.getEngagement(eng.id)!;
    assert.equal(updatedEng.status, 'in_progress');
    assert.equal(updatedEng.taskIds.length, 4);
  });

  await t.test('4. REST APIs for Executive Control, Proposals, and Telemetry', async () => {
    const engine = new OfficeEngine();
    engine.stopAutonomousSocialLoop();
    const { server, sessionToken } = createServer(engine);
    const restoreOfficeSession = installOfficeSession(server, sessionToken);

    await new Promise<void>((resolve) => server.listen(0, resolve));
    const addr = server.address() as any;
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    try {
      // 1. GET /api/company/state
      const stateRes = await fetch(`${baseUrl}/api/company/state`);
      assert.equal(stateRes.status, 200);
      const stateData: any = await stateRes.json();
      assert.equal(stateData.success, true);
      assert.equal(stateData.state.schedule.timezoneLabel, 'IST');

      // 2. GET /api/proposals
      const propRes = await fetch(`${baseUrl}/api/proposals`);
      assert.equal(propRes.status, 200);
      const propData: any = await propRes.json();
      assert.equal(propData.success, true);
      assert.ok(Array.isArray(propData.pendingApprovals));
      assert.ok(Array.isArray(propData.recruitmentRecommendations));

      // 3. POST /api/manager/interact
      const chatRes = await fetch(`${baseUrl}/api/manager/interact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: 'Ava, give me an executive status briefing on our cybersecurity operations.'
        })
      });
      assert.equal(chatRes.status, 200);
      const chatData: any = await chatRes.json();
      assert.equal(chatData.success, true);
      assert.ok(chatData.speech.length > 20);
    } finally {
      restoreOfficeSession();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
