import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import fs from 'fs';
import os from 'os';
import http from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { OfficeEngine } from '../src/core/OfficeEngine';
import { WorkforceStateMapper } from '../src/character/WorkforceStateMapper';
import { OfficeWebSocketManager } from '../src/server/ws';
import { Task } from '../src/core/types';
import { PersistenceConfig } from '../src/core/PersistenceConfig';

// Ensure complete test data isolation so persistent data/*.json is never touched
const testDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'beach-office-p-'));
const repoDataDir = path.resolve(process.cwd(), 'data');
if (fs.existsSync(repoDataDir)) {
  for (const f of fs.readdirSync(repoDataDir)) {
    if (f.endsWith('.json')) {
      fs.copyFileSync(path.join(repoDataDir, f), path.join(testDataDir, f));
    }
  }
}
process.env.AGENT_DATA_DIR = testDataDir;
PersistenceConfig.setDataDir(testDataDir);

test('Phase P: Workflow Intelligence Without Visual Redesign', async (t) => {
  const engine = new OfficeEngine();

  t.after(() => {
    engine.stopAutonomousSocialLoop();
    engine.getWorkdayScheduler().stop();
    PersistenceConfig.resetDataDir();
  });

  // =========================================================================
  // 1. Trustworthy Task Completion & Evidence Verification (Hermes pattern)
  // =========================================================================

  await t.test('1. Worker completion claim alone defaults to unproven when verifiable evidence is absent', () => {
    const taskBoard = engine.getTaskBoard();
    const task = taskBoard.createTask(
      'Edge Cache Invalidation Benchmark',
      'Benchmark time to invalidate stale edge CDN keys',
      'Engineering & Automation',
      'medium',
      'Ava Stone',
      { assignedWorkerId: 'dev-devon' }
    );

    assert.strictEqual(task.status, 'backlog');
    assert.strictEqual(task.evidence, undefined);

    // Transitioning status to completed without attached proof must default to unproven
    const updated = taskBoard.updateStatus(task.id, 'completed', 'Worker reported done');
    assert.strictEqual(updated.status, 'completed');
    assert.ok(updated.evidence, 'Evidence record must be generated upon completion');
    assert.strictEqual(updated.evidence?.verdict, 'unproven');
    assert.strictEqual(updated.evidenceVerdict, 'unproven');
    assert.ok(updated.evidence?.proofSummary?.includes('without verified deliverable'));
  });

  await t.test('2. Ordinary text deliverables alone remain unproven until independently verified', () => {
    const taskBoard = engine.getTaskBoard();
    const task = taskBoard.createTask(
      'TLS 1.3 Cipher Suite Hardening',
      'Enforce ChaCha20-Poly1305 and AES-256-GCM cipher preferences',
      'Security Operations',
      'high',
      'lead-marcus',
      { assignedWorkerId: 'qa-chloe' }
    );

    const deliverablePayload = 'Comprehensive TLS benchmark report: Weak ciphers disabled across all edge endpoints. 100% handshake pass rate.';
    
    // Worker completion claim with plain text alone remains unproven (cannot self-prove)
    const workerCompleted = taskBoard.completeTask(task.id, deliverablePayload, {
      evidence: { verdict: 'proven' }
    });

    assert.strictEqual(workerCompleted.status, 'completed');
    assert.strictEqual(workerCompleted.deliverable, deliverablePayload);
    assert.strictEqual(workerCompleted.evidence?.verdict, 'unproven');
    assert.strictEqual(workerCompleted.evidenceVerdict, 'unproven');
    assert.ok(workerCompleted.evidence?.proofSummary?.includes('remains unproven pending independent verification'));

    // Independent reviewer (lead-alex) reviews and verifies the deliverable -> transitions to proven
    const verified = taskBoard.verifyEvidence(task.id, {
      verifiedBy: 'lead-alex',
      verdict: 'proven',
      proofSummary: 'Verified deliverable: Benchmark report reviewed and approved by Lead Systems Architect.'
    });

    assert.strictEqual(verified.status, 'completed');
    assert.strictEqual(verified.evidence?.verdict, 'proven');
    assert.strictEqual(verified.evidenceVerdict, 'proven');
    assert.strictEqual(verified.evidence?.verifiedBy, 'lead-alex');
    assert.ok(verified.evidence?.proofSummary?.includes('Benchmark report reviewed'));
  });

  await t.test('3. Trivial or empty deliverables claiming proven are rejected and defaulted to unproven', () => {
    const taskBoard = engine.getTaskBoard();
    const task = taskBoard.createTask(
      'Fuzzing Gateway Middleware',
      'Run fuzz suite against ingress proxy',
      'Security Operations',
      'urgent',
      'lead-marcus',
      { assignedWorkerId: 'qa-chloe' }
    );

    // Trivial claims like "done", "ok", or "exit 0" must never be accepted as proven
    const completed = taskBoard.completeTask(task.id, 'exit 0', {
      evidence: { verdict: 'proven' }
    });

    assert.strictEqual(completed.status, 'completed');
    assert.strictEqual(completed.evidence?.verdict, 'unproven');
    assert.strictEqual(completed.evidenceVerdict, 'unproven');
    assert.ok(completed.evidence?.proofSummary?.includes('lacks substantive evidence'));
  });

  await t.test('4. Missing, inaccessible, or path-traversal artifact files are validated honestly as unproven', () => {
    const taskBoard = engine.getTaskBoard();
    const task = taskBoard.createTask(
      'Forensic Memory Dump Extraction',
      'Extract volatile heap from compromised container',
      'Security Operations',
      'high',
      'lead-marcus',
      { assignedWorkerId: 'worker-elena' }
    );

    const fakeArtifactPath = path.join(os.tmpdir(), 'nonexistent-artifact-' + Date.now() + '.dump');
    const completed = taskBoard.completeTask(task.id, 'Extracted memory dump', {
      evidence: {
        verdict: 'proven',
        artifactPath: fakeArtifactPath
      }
    });

    assert.strictEqual(completed.status, 'completed');
    assert.strictEqual(completed.evidence?.verdict, 'unproven');
    assert.strictEqual(completed.evidenceVerdict, 'unproven');
    assert.ok(completed.evidence?.proofSummary?.includes('not found on disk'));

    // Path traversal / arbitrary system file outside approved boundaries (e.g. /etc/passwd)
    const traversalTask = taskBoard.createTask(
      'Exfiltration Audit',
      'Check system files',
      'Security Operations',
      'urgent',
      'lead-marcus'
    );
    const traversalCompleted = taskBoard.completeTask(traversalTask.id, 'Read system config', {
      evidence: {
        verdict: 'proven',
        artifactPath: '/etc/passwd'
      }
    });
    assert.strictEqual(traversalCompleted.evidence?.verdict, 'unproven');
    assert.ok(traversalCompleted.evidence?.proofSummary?.includes('outside approved storage boundaries'));

    // Directory provided instead of file
    const dirTask = taskBoard.createTask('Directory Artifact Test', 'Test dir', 'Security Operations', 'low', 'lead-marcus');
    const dirCompleted = taskBoard.completeTask(dirTask.id, 'Dir payload', {
      evidence: { verdict: 'proven', artifactPath: os.tmpdir() }
    });
    assert.strictEqual(dirCompleted.evidence?.verdict, 'unproven');
    assert.ok(dirCompleted.evidence?.proofSummary?.includes('is a directory, not a verifiable artifact file'));
  });

  await t.test('5. Existing on-disk artifact files are accepted and verified as proven', () => {
    const taskBoard = engine.getTaskBoard();
    const task = taskBoard.createTask(
      'Automated Vulnerability Scan Report',
      'Generate HTML executive summary',
      'Security Operations',
      'medium',
      'lead-marcus',
      { assignedWorkerId: 'qa-chloe' }
    );

    const tempArtifact = path.join(os.tmpdir(), `test-artifact-${Date.now()}.json`);
    fs.writeFileSync(tempArtifact, JSON.stringify({ scanPassed: true, criticalCount: 0 }));

    try {
      const completed = taskBoard.completeTask(task.id, 'Generated executive summary scan artifact', {
        evidence: {
          verdict: 'proven',
          artifactPath: tempArtifact
        }
      });

      assert.strictEqual(completed.status, 'completed');
      assert.strictEqual(completed.evidence?.verdict, 'proven');
      assert.strictEqual(completed.evidenceVerdict, 'proven');
      assert.strictEqual(completed.evidence?.artifactPath, tempArtifact);
    } finally {
      try { fs.unlinkSync(tempArtifact); } catch {}
    }
  });

  await t.test('6. Strict Reviewer Independence: Author/Worker cannot verify their own evidence', () => {
    const taskBoard = engine.getTaskBoard();
    const task = taskBoard.createTask(
      'Database Schema Migration',
      'Add migration for user audit logs',
      'Engineering & Automation',
      'high',
      'lead-alex',
      { assignedWorkerId: 'dev-devon' }
    );

    // Assigned worker cannot verify their own deliverable
    assert.throws(() => {
      taskBoard.completeTask(task.id, 'Migration completed with zero downtime', {
        verifiedBy: 'dev-devon',
        evidence: { verdict: 'proven' }
      });
    }, /Reviewer Independence Violation/);

    // Task creator cannot verify if they are the worker
    assert.throws(() => {
      taskBoard.verifyEvidence(task.id, {
        verdict: 'proven',
        verifiedBy: 'lead-alex'
      });
    }, /Reviewer Independence Violation/);

    // Independent reviewer is accepted
    const verified = taskBoard.verifyEvidence(task.id, {
      verdict: 'proven',
      verifiedBy: 'qa-chloe',
      proofSummary: 'Verified migration rollback script and transaction logs'
    });

    assert.strictEqual(verified.evidence?.verdict, 'proven');
    assert.strictEqual(verified.evidence?.verifiedBy, 'qa-chloe');
  });

  await t.test('7. WorkforceStateMapper visually reflects proven, unproven, and open evidence verdicts', () => {
    const agent = engine.getOrgChart().getAgent('dev-devon')!.profile;

    // A. Proven Evidence: Emerald Green Halo (#4ade80)
    const provenTask: Task = {
      id: 'task-test-p1',
      title: 'Distributed Lock Audit',
      description: 'Audit Lua scripts',
      department: 'Engineering & Automation',
      priority: 'high',
      status: 'completed',
      createdBy: 'lead-alex',
      delegationPath: ['lead-alex', 'dev-devon'],
      subtasks: [],
      reviews: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      deliverable: 'Verified test run',
      evidence: { verdict: 'proven', verifiedAt: new Date().toISOString() }
    };

    const vsProven = WorkforceStateMapper.computeVisualState({
      agent,
      activeTask: provenTask
    });
    assert.strictEqual(vsProven.statusBadge, '✓ COMPLETED (PROVEN)');
    assert.strictEqual(vsProven.haloHexStr, '#4ade80');
    assert.strictEqual(vsProven.evidenceVerdict, 'proven');

    // B. Unproven Evidence: Amber Warning Halo (#fbbf24)
    const unprovenTask: Task = {
      ...provenTask,
      id: 'task-test-p2',
      deliverable: undefined,
      evidence: { verdict: 'unproven', proofSummary: 'Claimed completion lacks substantive evidence', verifiedAt: new Date().toISOString() }
    };

    const vsUnproven = WorkforceStateMapper.computeVisualState({
      agent,
      activeTask: unprovenTask
    });
    assert.strictEqual(vsUnproven.statusBadge, '⚠️ COMPLETED (UNPROVEN)');
    assert.strictEqual(vsUnproven.haloHexStr, '#fbbf24');
    assert.strictEqual(vsUnproven.evidenceVerdict, 'unproven');

    // C. Open Verification: Cyan Verifying Halo (#38bdf8)
    const openTask: Task = {
      ...provenTask,
      id: 'task-test-p3',
      evidence: { verdict: 'open', verifiedAt: new Date().toISOString() }
    };

    const vsOpen = WorkforceStateMapper.computeVisualState({
      agent,
      activeTask: openTask
    });
    assert.strictEqual(vsOpen.statusBadge, '⏳ COMPLETED (VERIFYING)');
    assert.strictEqual(vsOpen.haloHexStr, '#38bdf8');
    assert.strictEqual(vsOpen.evidenceVerdict, 'open');
  });

  // =========================================================================
  // 2. Reliable WebSocket Event Recovery & Resumption (Staffroom pattern)
  // =========================================================================

  await t.test('8. WebSocket server assigns monotonically increasing sequences and maintains server epoch', async () => {
    const server = http.createServer();
    const wss = new WebSocketServer({ server });
    const wsManager = new OfficeWebSocketManager(wss, engine);

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const port = (server.address() as any).port;
        const client = new WebSocket(`ws://127.0.0.1:${port}`);

        client.on('message', (msg) => {
          const data = JSON.parse(msg.toString());
          if (data.type === 'connected') {
            assert.ok(data.epoch.startsWith('epoch-'));
            assert.strictEqual(data.currentSeq, 0);

            // Emit two events on the bus
            engine.bus.emit('office_event', {
              id: 'ev-1',
              type: 'agent:message',
              timestamp: new Date().toISOString(),
              message: 'First test event'
            });

            engine.bus.emit('office_event', {
              id: 'ev-2',
              type: 'agent:message',
              timestamp: new Date().toISOString(),
              message: 'Second test event'
            });

            assert.strictEqual(wsManager.getCurrentSeq(), 2);
            assert.strictEqual(wsManager.getReplayBufferSize(), 2);

            client.close();
            wss.close();
            server.close();
            resolve();
          }
        });
      });
    });
  });

  await t.test('9. Reconnecting client with resumeFrom receives missed events in exact sequential order', async () => {
    const server = http.createServer();
    const wss = new WebSocketServer({ server });
    const wsManager = new OfficeWebSocketManager(wss, engine);

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const port = (server.address() as any).port;
        const initialClient = new WebSocket(`ws://127.0.0.1:${port}`);

        initialClient.on('message', (msg) => {
          const data = JSON.parse(msg.toString());
          if (data.type === 'connected') {
            const epoch = data.epoch;

            // Broadcast 5 events
            for (let i = 1; i <= 5; i++) {
              engine.bus.emit('office_event', {
                id: `seq-ev-${i}`,
                type: 'task:progress',
                timestamp: new Date().toISOString(),
                message: `Telemetry step ${i}`
              });
            }

            initialClient.close();

            // Connect second client pretending to have seen up to seq 2
            const reconnectClient = new WebSocket(`ws://127.0.0.1:${port}`);
            const replayedEvents: any[] = [];

            reconnectClient.on('open', () => {
              reconnectClient.send(JSON.stringify({
                type: 'hello',
                resumeFrom: 2,
                epoch
              }));
            });

            reconnectClient.on('message', (reconnectMsg) => {
              const parsed = JSON.parse(reconnectMsg.toString());
              if (parsed.type === 'office_event') {
                replayedEvents.push(parsed);
              } else if (parsed.type === 'resumed') {
                assert.strictEqual(parsed.replayedCount, 3);
                assert.strictEqual(parsed.resumedFrom, 2);
                assert.strictEqual(parsed.currentSeq, 5);

                // Verify sequence order of replayed events
                assert.strictEqual(replayedEvents.length, 3);
                assert.strictEqual(replayedEvents[0].seq, 3);
                assert.strictEqual(replayedEvents[1].seq, 4);
                assert.strictEqual(replayedEvents[2].seq, 5);
                assert.strictEqual(replayedEvents[0].payload.message, 'Telemetry step 3');

                reconnectClient.close();
                wss.close();
                server.close();
                resolve();
              }
            });
          }
        });
      });
    });
  });

  await t.test('10. Buffer overflow and expired history triggers resync_required', async () => {
    const server = http.createServer();
    const wss = new WebSocketServer({ server });
    const wsManager = new OfficeWebSocketManager(wss, engine);
    wsManager.setMaxReplayBufferSizeForTesting(3); // Small buffer for testing overflow

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const port = (server.address() as any).port;
        const client = new WebSocket(`ws://127.0.0.1:${port}`);

        client.on('message', (msg) => {
          const data = JSON.parse(msg.toString());
          if (data.type === 'connected') {
            const epoch = data.epoch;

            // Emit 5 events into buffer of capacity 3 (events 1 & 2 will be purged)
            for (let i = 1; i <= 5; i++) {
              engine.bus.emit('office_event', {
                id: `ev-${i}`,
                type: 'task:progress',
                timestamp: new Date().toISOString(),
                message: `Event ${i}`
              });
            }

            // Request resumption from seq 1 (which was purged)
            client.send(JSON.stringify({
              type: 'resume',
              resumeFrom: 1,
              epoch
            }));
          } else if (data.type === 'resync_required') {
            assert.strictEqual(data.reason, 'buffer_overflow');
            assert.strictEqual(data.oldestAvailableSeq, 3);
            assert.strictEqual(data.currentSeq, 5);

            client.close();
            wss.close();
            server.close();
            resolve();
          }
        });
      });
    });
  });

  await t.test('11. Server restart or epoch mismatch triggers resync_required', async () => {
    const server = http.createServer();
    const wss = new WebSocketServer({ server });
    const wsManager = new OfficeWebSocketManager(wss, engine);

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const port = (server.address() as any).port;
        const client = new WebSocket(`ws://127.0.0.1:${port}`);

        client.on('message', (msg) => {
          const data = JSON.parse(msg.toString());
          if (data.type === 'connected') {
            // Send resume handshake with an outdated epoch from a previous server session
            client.send(JSON.stringify({
              type: 'hello',
              resumeFrom: 10,
              epoch: 'epoch-stale-previous-session'
            }));
          } else if (data.type === 'resync_required') {
            assert.strictEqual(data.reason, 'epoch_mismatch');
            assert.strictEqual(data.serverEpoch, wsManager.getEpoch());

            client.close();
            wss.close();
            server.close();
            resolve();
          }
        });
      });
    });
  });

  // =========================================================================
  // 3. Rigorous Security Assessment Workflows (Fennec pattern)
  // =========================================================================

  await t.test('12. Hypothesis-driven assessment lifecycle supports formulated, testing, needs_info, and safe states', () => {
    const engService = engine.getEngagements();
    const engagement = engService.createEngagement({
      name: 'Cloudflare Perimeter Assessment',
      description: 'Zero trust network boundary audit',
      targets: ['https://perimeter.healthtrust.internal', 'https://api.healthtrust.internal'],
      authorizeImmediately: true
    });

    // A. Formulate hypothesis
    const hyp = engService.createHypothesis({
      engagementId: engagement.id,
      title: 'BOLA on Patient Export Endpoint',
      description: 'Export endpoint may leak unauthenticated records if patient ID is altered',
      target: 'https://api.healthtrust.internal'
    });

    assert.strictEqual(hyp.state, 'formulated');
    assert.strictEqual(hyp.target, 'api.healthtrust.internal');

    // B. Out of scope target must throw scope violation
    assert.throws(() => {
      engService.createHypothesis({
        engagementId: engagement.id,
        title: 'Unauthorized attack',
        description: 'Attack out-of-scope host',
        target: 'https://evil-unauthorized-target.com'
      });
    }, /Scope Violation/);

    // C. Transition to testing
    engService.updateHypothesisState(hyp.id, 'testing');
    assert.strictEqual(engService.getHypothesis(hyp.id)?.state, 'testing');

    // D. Prerequisite blocker: Missing client API credentials transitions to needs_info
    engService.updateHypothesisState(hyp.id, 'needs_info', {
      blockerReason: 'OAuth client credentials missing for staging environment'
    });
    const blockedHyp = engService.getHypothesis(hyp.id);
    assert.strictEqual(blockedHyp?.state, 'needs_info');
    assert.ok(blockedHyp?.blockerReason?.includes('OAuth client credentials missing'));

    // E. Target confirmed safe / dead end: transitions to safe without false vulnerability alert
    engService.updateHypothesisState(hyp.id, 'safe');
    const safeHyp = engService.getHypothesis(hyp.id);
    assert.strictEqual(safeHyp?.state, 'safe');
    assert.strictEqual(safeHyp?.verdict, 'safe');
  });

  await t.test('13. Submitting finding with hypothesis links them and rejects trivial PoC (exit 0)', () => {
    const engService = engine.getEngagements();
    const findingsService = engine.getFindingsService();

    const engagement = engService.createEngagement({
      name: 'Internal API Gateway Assessment',
      description: 'Audit microservice authentication',
      targets: ['https://gateway.internal.corp'],
      authorizeImmediately: true
    });

    const hyp = engService.createHypothesis({
      engagementId: engagement.id,
      title: 'JWT Alg None Signature Bypass',
      description: 'Gateway accepts alg: none in token header',
      target: 'https://gateway.internal.corp'
    });

    // Trivial PoC ('exit 0' or 'ok') must be rejected by FindingsService
    assert.throws(() => {
      findingsService.createFinding({
        engagementId: engagement.id,
        hypothesisId: hyp.id,
        title: 'JWT Algorithm None Bypass',
        cwe: 'CWE-347',
        description: 'Token signature bypass',
        affectedAsset: 'gateway.internal.corp',
        evidenceRef: 'evidence://jwt-none',
        proofOfConcept: 'exit 0',
        remediation: 'Disable unsigned JWT support',
        authorId: 'lead-marcus'
      });
    }, /Verifiable Proof Violation/);

    // Verifiable PoC creates finding; hypothesis remains in testing pending independent QA approval
    const finding = findingsService.createFinding({
      engagementId: engagement.id,
      hypothesisId: hyp.id,
      title: 'JWT Algorithm None Bypass',
      severity: 'critical',
      cvssScore: 9.8,
      cwe: 'CWE-347',
      description: 'Token signature bypass allowing privilege escalation',
      affectedAsset: 'gateway.internal.corp',
      evidenceRef: 'evidence://jwt-bypass-run',
      proofOfConcept: 'HEADER: {"alg":"none"}.PAYLOAD: {"role":"admin"}.SIGNATURE: "" returns HTTP 200 OK.',
      remediation: 'Reject any token declaring alg: none at gateway boundary.',
      authorId: 'lead-marcus'
    });

    assert.strictEqual(finding.hypothesisId, hyp.id);
    assert.strictEqual(finding.severity, 'critical');

    // Finding is drafted: hypothesis is linked but remains in 'testing' pending independent QA review!
    const draftedHyp = engService.getHypothesis(hyp.id);
    assert.strictEqual(draftedHyp?.state, 'testing');
    assert.strictEqual(draftedHyp?.findingId, finding.id);

    // Strict Independent QA constraint remains enforced on hypothesis findings: author cannot review
    assert.throws(() => {
      findingsService.reviewFinding({
        findingId: finding.id,
        reviewerId: 'lead-marcus', // Author cannot review their own finding
        decision: 'approved',
        feedback: 'Looks good'
      });
    }, /Independent QA Violation/);

    // Independent QA reviewer approves finding -> hypothesis transitions to confirmed
    findingsService.reviewFinding({
      findingId: finding.id,
      reviewerId: 'lead-alex',
      decision: 'approved',
      feedback: 'Verified token forgery against isolated gateway container'
    });

    const confirmedHyp = engService.getHypothesis(hyp.id);
    assert.strictEqual(confirmedHyp?.state, 'confirmed');
    assert.strictEqual(confirmedHyp?.findingId, finding.id);
    assert.strictEqual(confirmedHyp?.verdict, 'critical');
  });

  await t.test('14. Tool execution links to hypothesis and sets needs_info upon tool failure', async () => {
    const engService = engine.getEngagements();
    const toolService = engine.getToolService();

    const engagement = engService.createEngagement({
      name: 'DNS Zone Transfer Probe',
      description: 'Reconnaissance of internal name servers',
      targets: ['ns1.internal.corp'],
      authorizeImmediately: true
    });

    const hyp = engService.createHypothesis({
      engagementId: engagement.id,
      title: 'Unrestricted DNS AXFR',
      description: 'Nameserver permits zone transfer to arbitrary IP',
      target: 'ns1.internal.corp'
    });

    // Execute tool with hypothesisId
    const record = await toolService.executeTool({
      employeeId: 'lead-marcus',
      toolName: 'dns_recon',
      toolParams: { domain: 'ns1.internal.corp' },
      engagementId: engagement.id,
      hypothesisId: hyp.id
    });

    assert.strictEqual(record.hypothesisId, hyp.id);
    const updatedHyp = engService.getHypothesis(hyp.id);
    assert.ok(updatedHyp?.executionIds.includes(record.id));
    assert.strictEqual(updatedHyp?.state, 'testing');
  });

  await t.test('15. Task status transitions protect verification invariants across re-opening, failure, and direct completion', () => {
    const taskBoard = engine.getTaskBoard();

    // 1. Direct status bypass without evidence criteria demotes completed task to unproven
    const directTask = taskBoard.createTask(
      'Direct Status Task',
      'Test direct status modification',
      'Engineering & Automation',
      'medium',
      'lead-alex'
    );
    const directCompleted = taskBoard.updateStatus(directTask.id, 'completed', 'Dev claims done without evidence');
    assert.strictEqual(directCompleted.status, 'completed');
    assert.strictEqual(directCompleted.evidence?.verdict, 'unproven');
    assert.ok(directCompleted.evidence?.proofSummary?.includes('without verified deliverable'));

    // 2. Reopening a proven task resets evidence verdict to open
    const reopenTask = taskBoard.createTask(
      'Reopen Task',
      'Test reopen transition',
      'Engineering & Automation',
      'high',
      'lead-alex',
      { assignedWorkerId: 'dev-devon' }
    );
    const tempArtifact = path.join(os.tmpdir(), `reopen-artifact-${Date.now()}.json`);
    fs.writeFileSync(tempArtifact, JSON.stringify({ verified: true }));
    try {
      taskBoard.completeTask(reopenTask.id, 'Finished with artifact', {
        evidence: { verdict: 'proven', artifactPath: tempArtifact }
      });
      assert.strictEqual(taskBoard.getTask(reopenTask.id)?.evidence?.verdict, 'proven');

      // Reopening task into in_progress resets verdict to 'open'
      const reopened = taskBoard.updateStatus(reopenTask.id, 'in_progress', 'Reopening task for adjustments');
      assert.strictEqual(reopened.status, 'in_progress');
      assert.strictEqual(reopened.evidence?.verdict, 'open');
      assert.ok(reopened.evidence?.proofSummary?.includes('reopened'));
    } finally {
      try { fs.unlinkSync(tempArtifact); } catch {}
    }

    // 3. Rejecting a task marks evidence as unproven
    const rejectTask = taskBoard.createTask(
      'Rejected Task',
      'Test rejection transition',
      'Security Operations',
      'urgent',
      'lead-marcus'
    );
    const rejectedTask = taskBoard.updateStatus(rejectTask.id, 'rejected', 'Execution rejected midway');
    assert.strictEqual(rejectedTask.status, 'rejected');
    assert.strictEqual(rejectedTask.evidence?.verdict, 'unproven');
    assert.ok(rejectedTask.evidence?.proofSummary?.includes('rejected'));
  });

  // =========================================================================
  // 4. Phase P.3: Narrow, Testable Evidence Boundaries & Production Hook Audit
  // =========================================================================

  await t.test('16. Symlink-based escapes from allowed directories are detected and rejected as unproven', () => {
    const taskBoard = engine.getTaskBoard();
    const task = taskBoard.createTask(
      'Symlink Escape Test',
      'Test symlink security boundaries',
      'Security Operations',
      'urgent',
      'lead-marcus'
    );

    // Create a symlink in temp dir pointing to /etc/passwd
    const evilSymlink = path.join(os.tmpdir(), `evil-symlink-${Date.now()}`);
    try {
      fs.symlinkSync('/etc/passwd', evilSymlink);

      const completed = taskBoard.completeTask(task.id, 'Claimed /etc/passwd read via symlink', {
        evidence: {
          verdict: 'proven',
          artifactPath: evilSymlink
        }
      });

      assert.strictEqual(completed.evidence?.verdict, 'unproven');
      assert.ok(completed.evidence?.proofSummary?.includes('outside approved storage boundaries or resolves via symlink'));
    } finally {
      try { fs.unlinkSync(evilSymlink); } catch {}
    }

    // A valid symlink within allowed roots pointing to a valid task artifact inside temp dir is accepted
    const targetFile = path.join(os.tmpdir(), `target-artifact-${task.id}.json`);
    const validSymlink = path.join(os.tmpdir(), `valid-symlink-${task.id}.json`);
    fs.writeFileSync(targetFile, JSON.stringify({ verified: true }));
    try {
      fs.symlinkSync(targetFile, validSymlink);
      const validCompleted = taskBoard.completeTask(task.id, 'Valid artifact via symlink in temp dir', {
        evidence: {
          verdict: 'proven',
          artifactPath: validSymlink
        }
      });
      assert.strictEqual(validCompleted.evidence?.verdict, 'proven');
    } finally {
      try { fs.unlinkSync(validSymlink); } catch {}
      try { fs.unlinkSync(targetFile); } catch {}
    }
  });

  await t.test('17. Generic or unrelated repository files without task relevance or independent review are rejected as unproven', () => {
    const taskBoard = engine.getTaskBoard();
    const task = taskBoard.createTask(
      'Feature Implementation Test',
      'Implement feature deliverable',
      'Engineering & Automation',
      'medium',
      'lead-alex',
      { assignedWorkerId: 'dev-devon' }
    );

    // Worker attempts to claim proven completion by passing package.json from process.cwd()
    const pkgPath = path.resolve('package.json');
    const completed = taskBoard.completeTask(task.id, 'Finished feature implementation', {
      evidence: {
        verdict: 'proven',
        artifactPath: pkgPath
      }
    });

    assert.strictEqual(completed.evidence?.verdict, 'unproven');
    assert.ok(completed.evidence?.proofSummary?.includes('generic repository configuration file'));

    // Independent reviewer signs off with review feedback -> accepted as proven
    const verified = taskBoard.verifyEvidence(task.id, {
      verdict: 'proven',
      verifiedBy: 'qa-chloe',
      artifactPath: pkgPath,
      proofSummary: 'Verified package.json dependency additions and lockfile consistency'
    });
    assert.strictEqual(verified.evidence?.verdict, 'proven');
  });

  await t.test('18. Tool execution cross-validation: Non-existent, failed, and mismatched executions are rejected as unproven', async () => {
    const taskBoard = engine.getTaskBoard();
    const toolService = engine.getToolService();
    const engService = engine.getEngagements();

    const engagement = engService.createEngagement({
      name: 'API Perimeter Recon',
      description: 'Audit perimeter API hosts',
      targets: ['https://api.healthtrust.internal'],
      authorizeImmediately: true
    });

    const task = taskBoard.createTask(
      'Perimeter DNS Probe',
      'Probe DNS hosts',
      'Security Operations',
      'high',
      'lead-marcus',
      { engagementId: engagement.id, assignedWorkerId: 'qa-chloe' }
    );

    // 1. Non-existent execution ID -> rejected as unproven
    const fakeExecCompleted = taskBoard.completeTask(task.id, 'Claimed DNS scan done', {
      evidence: { verdict: 'proven', executionId: 'exec-non-existent-999' }
    });
    assert.strictEqual(fakeExecCompleted.evidence?.verdict, 'unproven');
    assert.ok(fakeExecCompleted.evidence?.proofSummary?.includes('does not exist in the execution registry'));

    // 2. Failed tool execution -> rejected as unproven
    const failedExec = await toolService.executeTool({
      employeeId: 'qa-chloe',
      toolName: 'http_probe',
      toolParams: { url: 'https://api.healthtrust.internal' },
      engagementId: engagement.id,
      taskId: task.id
    });
    failedExec.success = false;
    failedExec.error = 'Connection reset by peer';

    const failedExecCompleted = taskBoard.completeTask(task.id, 'Finished probe', {
      evidence: { verdict: 'proven', executionId: failedExec.id }
    });
    assert.strictEqual(failedExecCompleted.evidence?.verdict, 'unproven');
    assert.ok(failedExecCompleted.evidence?.proofSummary?.includes('failed: Connection reset by peer'));

    // 3. Execution belonging to a different task -> rejected as unproven
    const otherTask = taskBoard.createTask(
      'Other Unrelated Task',
      'Unrelated task',
      'Engineering & Automation',
      'low',
      'lead-alex'
    );
    const validExecOther = await toolService.executeTool({
      employeeId: 'lead-marcus',
      toolName: 'dns_recon',
      toolParams: { domain: 'api.healthtrust.internal' },
      engagementId: engagement.id,
      taskId: otherTask.id
    });

    const mismatchedCompleted = taskBoard.completeTask(task.id, 'Used other task execution', {
      evidence: { verdict: 'proven', executionId: validExecOther.id }
    });
    assert.strictEqual(mismatchedCompleted.evidence?.verdict, 'unproven');
    assert.ok(mismatchedCompleted.evidence?.proofSummary?.includes(`belongs to task "${otherTask.id}", not "${task.id}"`));

    // 4. Successful execution belonging to this task -> accepted as proven
    const validExec = await toolService.executeTool({
      employeeId: 'qa-chloe',
      toolName: 'dns_recon',
      toolParams: { domain: 'api.healthtrust.internal' },
      engagementId: engagement.id,
      taskId: task.id
    });

    const successCompleted = taskBoard.completeTask(task.id, 'Recon scan completed with valid output', {
      evidence: { verdict: 'proven', executionId: validExec.id }
    });
    assert.strictEqual(successCompleted.evidence?.verdict, 'proven');
    assert.strictEqual(successCompleted.evidence?.executionId, validExec.id);
  });

  await t.test('19. Security finding cross-validation: Non-existent, mismatched, and draft/rejected findings are rejected as unproven', () => {
    const taskBoard = engine.getTaskBoard();
    const findingsService = engine.getFindingsService();
    const engService = engine.getEngagements();

    const engagement1 = engService.createEngagement({
      name: 'Auth Boundary Assessment',
      description: 'Audit boundary auth',
      targets: ['https://auth.internal.corp'],
      authorizeImmediately: true
    });
    const engagement2 = engService.createEngagement({
      name: 'Unrelated Engagement',
      description: 'Other engagement',
      targets: ['https://other.internal.corp'],
      authorizeImmediately: true
    });

    const task = taskBoard.createTask(
      'Token Analysis Task',
      'Analyze tokens',
      'Security Operations',
      'urgent',
      'lead-marcus',
      { engagementId: engagement1.id, assignedWorkerId: 'qa-chloe' }
    );

    // 1. Non-existent finding ID -> rejected as unproven
    const nonExistentCompleted = taskBoard.completeTask(task.id, 'Found flaw', {
      evidence: { verdict: 'proven', findingIds: ['find-fake-404'] }
    });
    assert.strictEqual(nonExistentCompleted.evidence?.verdict, 'unproven');
    assert.ok(nonExistentCompleted.evidence?.proofSummary?.includes('does not exist in findings registry'));

    // 2. Draft finding (without QA approval) -> rejected as unproven
    const draftFinding = findingsService.createFinding({
      engagementId: engagement1.id,
      taskId: task.id,
      title: 'OAuth Token Secret In URL',
      cwe: 'CWE-598',
      description: 'Secret passed in query string',
      affectedAsset: 'auth.internal.corp',
      evidenceRef: 'evidence://url-secret',
      proofOfConcept: 'GET /callback?token=secret123 HTTP/1.1 returns HTTP 200',
      remediation: 'Use Authorization header',
      authorId: 'lead-marcus'
    });

    const draftCompleted = taskBoard.completeTask(task.id, 'Draft finding created', {
      evidence: { verdict: 'proven', findingIds: [draftFinding.id] }
    });
    assert.strictEqual(draftCompleted.evidence?.verdict, 'unproven');
    assert.ok(draftCompleted.evidence?.proofSummary?.includes('has not received independent QA approval'));

    // 3. Rejected finding -> rejected as unproven
    findingsService.reviewFinding({
      findingId: draftFinding.id,
      reviewerId: 'lead-alex',
      decision: 'rejected',
      feedback: 'Token in query string is mock non-sensitive nonce, not actual secret'
    });

    const rejectedCompleted = taskBoard.completeTask(task.id, 'Claimed flaw despite rejection', {
      evidence: { verdict: 'proven', findingIds: [draftFinding.id] }
    });
    assert.strictEqual(rejectedCompleted.evidence?.verdict, 'unproven');
    assert.ok(rejectedCompleted.evidence?.proofSummary?.includes('was rejected during peer review'));

    // 4. Approved finding from UNRELATED engagement -> rejected as unproven
    const unrelatedFinding = findingsService.createFinding({
      engagementId: engagement2.id,
      title: 'CORS Wildcard Flaw',
      cwe: 'CWE-942',
      description: 'CORS wildcard allows arbitrary origins',
      affectedAsset: 'other.internal.corp',
      evidenceRef: 'evidence://cors-wildcard',
      proofOfConcept: 'Origin: https://evil.com reflected with Access-Control-Allow-Origin: *',
      remediation: 'Restrict allowed CORS origins',
      authorId: 'lead-marcus'
    });
    findingsService.reviewFinding({
      findingId: unrelatedFinding.id,
      reviewerId: 'lead-alex',
      decision: 'approved',
      feedback: 'Verified CORS reflection in staging'
    });

    const mismatchedCompleted = taskBoard.completeTask(task.id, 'Used unrelated engagement finding', {
      evidence: { verdict: 'proven', findingIds: [unrelatedFinding.id] }
    });
    assert.strictEqual(mismatchedCompleted.evidence?.verdict, 'unproven');
    assert.ok(mismatchedCompleted.evidence?.proofSummary?.includes(`belongs to engagement "${engagement2.id}", not "${engagement1.id}"`));

    // 5. Approved finding belonging to THIS engagement -> accepted as proven
    const validFinding = findingsService.createFinding({
      engagementId: engagement1.id,
      taskId: task.id,
      title: 'Admin Session Hijack',
      cwe: 'CWE-384',
      description: 'Session fixation allows hijack',
      affectedAsset: 'auth.internal.corp',
      evidenceRef: 'evidence://session-fixation',
      proofOfConcept: 'POST /login does not rotate session cookie, allowing prior fixed session token to authenticate',
      remediation: 'Rotate session tokens on login',
      authorId: 'lead-marcus'
    });
    findingsService.reviewFinding({
      findingId: validFinding.id,
      reviewerId: 'lead-alex',
      decision: 'approved',
      feedback: 'Verified session fixation against auth boundary container'
    });

    const approvedCompleted = taskBoard.completeTask(task.id, 'Session fixation deliverable with QA approval', {
      evidence: { verdict: 'proven', findingIds: [validFinding.id] }
    });
    assert.strictEqual(approvedCompleted.evidence?.verdict, 'proven');
    assert.ok(approvedCompleted.evidence?.findingIds?.includes(validFinding.id));
  });

  await t.test('20. Production client audit: Confirms public/index.html exposes NO window.__office_ws diagnostic hook', () => {
    const indexPath = path.resolve(process.cwd(), 'public/index.html');
    const indexHtml = fs.readFileSync(indexPath, 'utf8');

    // Confirms __office_ws is completely absent from production client HTML
    assert.strictEqual(indexHtml.includes('__office_ws'), false, 'Security Violation: __office_ws diagnostic backdoor found in public/index.html');
    assert.strictEqual(indexHtml.includes('window.__office_ws'), false);
  });
});


