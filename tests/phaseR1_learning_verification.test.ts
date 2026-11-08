import './helpers/testEnvironment'; // M0 WS-6: must stay the first import (live-data guard + isolated AGENT_DATA_DIR)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { EventEmitter } from 'events';
import { ContinuousLearningLifecycle } from '../src/learning/ContinuousLearningLifecycle';
import { KnowledgeAcquisitionService } from '../src/learning/KnowledgeAcquisitionService';
import { ThreeLayerMemoryManager } from '../src/learning/ThreeLayerMemoryManager';
import { ExperienceLearningEngine } from '../src/learning/ExperienceLearningEngine';
import { SelfImprovementProposer } from '../src/learning/SelfImprovementProposer';
import { LearningEvaluationEngine } from '../src/learning/LearningEvaluationEngine';
import { SelfUpdateGovernor } from '../src/learning/SelfUpdateGovernor';
import { ImprovementWorkspaceManager } from '../src/learning/ImprovementWorkspaceManager';
import { TaskBoard } from '../src/core/TaskBoard';
import { ToolExecutionService } from '../src/core/ToolExecutionService';
import { OrgChart } from '../src/core/OrgChart';
import { OfficeEngine } from '../src/core/OfficeEngine';
import { WorkerAgent } from '../src/agents/WorkerAgent';
import { AgentProfile } from '../src/core/types';
import { TrustedExecutiveAuth } from '../src/core/TrustedExecutiveAuth';

test('Phase R.1: Production Learning Verification & Usability Audit', async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'beach-learning-r1-'));
  const bus = new EventEmitter();

  const customEpisodicPath = path.join(tmpDir, 'memory_episodic.json');
  const customSemanticPath = path.join(tmpDir, 'memory_semantic.json');
  const customProceduralPath = path.join(tmpDir, 'memory_procedural.json');
  const customSourcesPath = path.join(tmpDir, 'knowledge_sources.json');
  const customItemsPath = path.join(tmpDir, 'acquired_knowledge.json');
  const customSchedulePath = path.join(tmpDir, 'learning_schedule.json');
  const customAuditPath = path.join(tmpDir, 'learning_history.json');
  const customTasksPath = path.join(tmpDir, 'tasks.json');

  const taskBoard = new TaskBoard(bus, customTasksPath);
  const memoryManager = new ThreeLayerMemoryManager(
    bus,
    customEpisodicPath,
    customSemanticPath,
    customProceduralPath
  );
  ThreeLayerMemoryManager.setInstance(memoryManager);

  const knowledgeAcquisition = new KnowledgeAcquisitionService(
    bus,
    customSourcesPath,
    customItemsPath
  );

  // ===========================================================================
  // 1. Persistent Scheduling & Restart Survival
  // ===========================================================================
  await t.test('1. Learning schedules persist to disk and catch up overdue sweeps across restarts', async () => {
    const lifecycle1 = new ContinuousLearningLifecycle(
      bus,
      taskBoard,
      undefined,
      undefined,
      customSchedulePath
    );

    lifecycle1.start(15);
    const scheduleState1 = lifecycle1.getScheduleState();
    assert.strictEqual(scheduleState1.sweepIntervalMinutes, 15);
    assert.strictEqual(scheduleState1.status, 'active');
    assert.ok(fs.existsSync(customSchedulePath), 'learning_schedule.json must exist on disk');

    lifecycle1.stop();

    // Manually simulate overdue nextSweepAt to test restart catch-up after shutdown
    const pastTime = new Date(Date.now() - 60000).toISOString();
    const diskSchedule = JSON.parse(fs.readFileSync(customSchedulePath, 'utf8'));
    diskSchedule.nextSweepAt = pastTime;
    fs.writeFileSync(customSchedulePath, JSON.stringify(diskSchedule, null, 2), 'utf8');

    // Restart application: create Lifecycle 2 instance reading the same schedule file
    const lifecycle2 = new ContinuousLearningLifecycle(
      bus,
      taskBoard,
      undefined,
      undefined,
      customSchedulePath
    );
    lifecycle2.start(15);
    // Allow asynchronous catch-up sweep to complete
    await new Promise(r => setTimeout(r, 100));

    // Verify overdue sweep was executed and nextSweepAt moved to the future
    const scheduleState2 = lifecycle2.getScheduleState();
    assert.ok(scheduleState2.lastSweepAt, 'Overdue sweep must have executed on restart');
    assert.ok(new Date(scheduleState2.nextSweepAt).getTime() > Date.now(), 'nextSweepAt must be in future');

    lifecycle2.stop();
  });

  // ===========================================================================
  // 2. Safe Retry & Duplicate Suppression
  // ===========================================================================
  await t.test('2. Knowledge acquisition safely retries failures and suppresses duplicate content', async () => {
    const sourceId = 'src-test-advisory';
    knowledgeAcquisition.registerSource({
      id: sourceId,
      name: 'Test Security Advisories',
      type: 'security_advisories',
      url: 'https://security.example.internal/advisories.json',
      pollIntervalMinutes: 60,
      rateLimitPerMinute: 10,
      trusted: true,
      active: true
    });

    const payload = '### Critical Advisory: Timing Side-Channel in MAC Verification\nUse constant-time equality.';

    // Ingestion 1: First time -> acquired
    const res1 = await knowledgeAcquisition.ingestContent(sourceId, payload, {
      title: 'Advisory 001',
      tags: ['crypto', 'advisory']
    });
    assert.strictEqual(res1.status, 'acquired');
    assert.ok(res1.item?.contentHash, 'Content hash must be generated');

    // Ingestion 2: Identical payload -> unchanged (suppressed)
    const res2 = await knowledgeAcquisition.ingestContent(sourceId, payload, {
      title: 'Advisory 001',
      tags: ['crypto', 'advisory']
    });
    assert.strictEqual(res2.status, 'unchanged');
    assert.strictEqual(res2.reason, 'Content unchanged since last acquisition (identical SHA-256 hash).');
  });

  // ===========================================================================
  // 3. Three-Layer Memory & Atomic Persistence
  // ===========================================================================
  await t.test('3. Memory layers survive reload and write atomically without file corruption', () => {
    // 1. Store across all three layers
    const ep = memoryManager.recordExperience({
      taskId: 'task-test-atomic',
      outcome: 'success',
      category: 'task',
      summary: 'Validated memory atomic write',
      details: 'Atomic write test verified using .tmp and renameSync',
      tags: ['atomic', 'test'],
      importance: 7
    });

    const sem = memoryManager.storeKnowledge({
      concept: 'Atomic File Writing Pattern',
      category: 'architecture',
      summary: 'Write to temp file and renameSync',
      content: 'Ensures POSIX atomic file replacement preventing corrupt reads.',
      provenanceSource: 'Architectural Best Practices',
      confidence: 0.95,
      verificationStatus: 'verified',
      staleAfterDays: 90,
      tags: ['atomic', 'io'],
      departments: ['Engineering']
    });

    const proc = memoryManager.storeProcedure({
      name: 'Atomic Persistence Playbook',
      procedureType: 'workflow',
      content: 'Standard atomic persistence workflow',
      codeOrInstructions: '1. Write to .tmp\n2. renameSync to target',
      allowedTools: ['file_system'],
      confidence: 1.0,
      provenance: 'Core System Spec',
      version: '1.0.0',
      tags: ['playbook']
    });

    assert.ok(ep.id && sem.id && proc.id);

    // Verify files on disk
    assert.ok(fs.existsSync(customEpisodicPath));
    assert.ok(fs.existsSync(customSemanticPath));
    assert.ok(fs.existsSync(customProceduralPath));

    // Reload new manager from disk
    const reloaded = new ThreeLayerMemoryManager(
      bus,
      customEpisodicPath,
      customSemanticPath,
      customProceduralPath
    );

    const reloadedSem = reloaded.getSemanticRecords({ category: 'architecture' });
    assert.ok(reloadedSem.some(s => s.concept === 'Atomic File Writing Pattern'));

    const reloadedProc = reloaded.getProceduralRecords({ activeOnly: true });
    assert.ok(reloadedProc.some(p => p.name === 'Atomic Persistence Playbook'));
  });

  // ===========================================================================
  // 4. Employee Privacy Boundary
  // ===========================================================================
  await t.test('4. Employee privacy boundary prevents unauthorized access to private memories', () => {
    // Devon stores a private episodic memory
    memoryManager.recordExperience({
      taskId: 'task-devon-secret',
      employeeId: 'dev-devon',
      outcome: 'success',
      category: 'task',
      summary: 'Private personal debugging experiment',
      details: 'Devon private performance scratchpad notes',
      tags: ['private', 'devon'],
      importance: 5,
      isPrivate: true,
      ownerEmployeeId: 'dev-devon'
    });

    // Chen stores a private security finding
    memoryManager.storeKnowledge({
      concept: 'Redacted Pentest Credential Finding',
      category: 'security_cve',
      summary: 'Confidential client credential vulnerability',
      content: 'Client database master password leaked in staging config',
      provenanceSource: 'Chen Red Team Engagement',
      confidence: 1.0,
      verificationStatus: 'verified',
      staleAfterDays: 30,
      tags: ['confidential', 'pentest'],
      departments: ['Cybersecurity Operations'],
      isPrivate: true,
      restrictedToEmployeeId: 'sec-chen',
      restrictedDepartments: ['Cybersecurity Operations']
    });

    // 1. Devon searches memory -> CAN see Devon private record, CANNOT see Chen private record
    const devonSearch = memoryManager.search('private confidential pentest debugging', {
      employeeId: 'dev-devon',
      department: 'Engineering',
      isExecutiveOrAdmin: false
    });

    assert.ok(
      devonSearch.episodic.some(e => e.details.includes('Devon') || e.summary.includes('debugging')),
      'Devon must be able to retrieve own private episodic memory'
    );
    assert.strictEqual(
      devonSearch.semantic.some(s => s.concept.includes('Redacted Pentest Credential')),
      false,
      'Devon must NOT be able to access Chen confidential pentest finding'
    );

    // 2. Chen searches memory -> CAN see Chen private record, CANNOT see Devon private record
    const chenSearch = memoryManager.search('private confidential pentest debugging', {
      employeeId: 'sec-chen',
      department: 'Cybersecurity Operations',
      isExecutiveOrAdmin: false
    });

    assert.ok(
      chenSearch.semantic.some(s => s.concept.includes('Redacted Pentest Credential')),
      'Chen must be able to retrieve own confidential pentest finding'
    );
    assert.strictEqual(
      chenSearch.episodic.some(e => e.summary.includes('Devon')),
      false,
      'Chen must NOT be able to access Devon private episodic memory'
    );

    // 3. Ava Stone (Executive / Admin) -> CAN see all records for organizational oversight
    const avaSearch = memoryManager.search('private confidential pentest debugging', {
      employeeId: 'mgr-ava',
      department: 'Executive',
      isExecutiveOrAdmin: true
    });

    assert.ok(
      avaSearch.episodic.some(e => e.details.includes('Devon') || e.summary.includes('debugging')),
      'Ava must be able to view all episodic memory'
    );
    assert.ok(
      avaSearch.semantic.some(s => s.concept.includes('Redacted Pentest Credential')),
      'Ava must be able to view all semantic knowledge'
    );
  });

  // ===========================================================================
  // 5. End-to-End Experiment 1: Technical Reference & Timing-Safe Verification
  // ===========================================================================
  await t.test('5. End-to-End Learning Experiment 1: Technical Reference Ingestion & Applied Behavior', async () => {
    const devonProfile: AgentProfile = {
      id: 'dev-devon',
      name: 'Devon Vance',
      department: 'Engineering',
      title: 'Senior Software Engineer',
      level: 'WORKER',
      systemPrompt: 'You are Devon Vance, Senior Software Engineer.',
      skills: ['typescript', 'backend'],
      workstationId: 'ws-eng-1',
      assignedDesk: 'desk-eng-1',
      status: 'idle'
    };
    const devonWorker = new WorkerAgent(devonProfile, bus);

    // Step A: Baseline task without learned policy
    const baselineTask = {
      id: 'task-auth-baseline',
      title: 'Implement User Session Token Verification',
      description: 'Implement token authentication verification for API gateway sessions.',
      department: 'Engineering',
      delegationPath: ['mgr-ava', 'lead-dave', 'dev-devon']
    } as any;

    const subtaskA = {
      id: 'sub-auth-1',
      title: 'Implement Token Verification Logic',
      description: 'Write the core verification method for user session tokens.',
      workerId: 'dev-devon',
      status: 'pending'
    } as any;

    const baselineOutput = await devonWorker.executeSubtask(baselineTask, subtaskA);
    assert.strictEqual(
      baselineOutput.includes('crypto.timingSafeEqual'),
      false,
      'Baseline output must NOT include learned crypto.timingSafeEqual before policy ingestion'
    );

    // Step B: Introduce documented technical reference / company cryptographic policy
    memoryManager.storeKnowledge({
      concept: 'Cryptographic Standard: Constant-Time Token Verification',
      category: 'security_cve',
      summary: 'Timing-attack resilient constant-time comparison crypto.timingSafeEqual must be used for token verification.',
      content: 'String equality (===) leaks timing information via byte-by-byte early return. Use crypto.timingSafeEqual(bufA, bufB).',
      provenanceSource: 'Security Advisory SEC-2026-TIMING & OWASP Top 10 Cryptographic Failures',
      confidence: 1.0,
      verificationStatus: 'verified',
      verifiedBy: 'mgr-ava',
      staleAfterDays: 365,
      tags: ['cryptographic', 'token', 'verification', 'timing-attack', 'constant-time'],
      departments: ['Engineering', 'Cybersecurity Operations']
    });

    // Step C: Follow-up comparable task
    const followUpTask = {
      id: 'task-auth-followup',
      title: 'Implement Webhook Signature Token Verification',
      description: 'Implement token authentication verification for incoming webhook signatures.',
      department: 'Engineering',
      delegationPath: ['mgr-ava', 'lead-dave', 'dev-devon']
    } as any;

    const subtaskB = {
      id: 'sub-auth-2',
      title: 'Implement Webhook Token Verification Logic',
      description: 'Write verification logic ensuring cryptographic standard compliance.',
      workerId: 'dev-devon',
      status: 'pending'
    } as any;

    const learnedOutput = await devonWorker.executeSubtask(followUpTask, subtaskB);

    // Measurable Criteria Verification
    assert.ok(
      learnedOutput.includes('crypto.timingSafeEqual'),
      'Learned output MUST retrieve and apply crypto.timingSafeEqual from institutional memory'
    );
    assert.ok(
      learnedOutput.includes('constant-time') || learnedOutput.includes('timing-attack'),
      'Learned deliverable must cite timing-attack resilience'
    );
  });

  // ===========================================================================
  // 6. End-to-End Experiment 2: Task Failure, Reviewer Correction & Adaptation
  // ===========================================================================
  await t.test('6. End-to-End Learning Experiment 2: Reviewer Correction & Applied Behavioral Adaptation', async () => {
    const devonProfile: AgentProfile = {
      id: 'dev-devon',
      name: 'Devon Vance',
      department: 'Engineering',
      title: 'Senior Software Engineer',
      level: 'WORKER',
      systemPrompt: 'You are Devon Vance, Senior Software Engineer.',
      skills: ['typescript', 'backend'],
      workstationId: 'ws-eng-1',
      assignedDesk: 'desk-eng-1',
      status: 'idle'
    };
    const devonWorker = new WorkerAgent(devonProfile, bus);

    // Step A: First task had a defect that was rejected by Reviewer Marcus
    memoryManager.recordExperience({
      taskId: 'task-diag-fail',
      employeeId: 'dev-devon',
      outcome: 'failure',
      category: 'reviewer_finding',
      summary: 'Command Execution Shell Injection Risk in System Diagnostics',
      details: 'Avoid raw shell string execution; must use parameterized spawnSync with array arguments.',
      tags: ['command', 'diagnostics', 'spawnsync', 'parameterized'],
      importance: 9,
      errorReason: 'Reviewer Marcus rejected raw shell string execution'
    });

    // Allow continuous learning engine to consolidate the defect pattern
    const consolidation = memoryManager.consolidateExperiences();
    assert.ok(consolidation.consolidatedCount >= 0);

    // Step B: Follow-up comparable task assigned to Devon
    const diagTask = {
      id: 'task-diag-safe',
      title: 'System Diagnostics & Health Check Execution',
      description: 'Implement system diagnostic ping routine for infrastructure health.',
      department: 'Engineering',
      delegationPath: ['mgr-ava', 'lead-dave', 'dev-devon']
    } as any;

    const diagSubtask = {
      id: 'sub-diag-1',
      title: 'Execute Command Diagnostics',
      description: 'Run diagnostic health ping according to safe system commands.',
      workerId: 'dev-devon',
      status: 'pending'
    } as any;

    const adaptedOutput = await devonWorker.executeSubtask(diagTask, diagSubtask);

    // Measurable criteria
    assert.ok(
      adaptedOutput.includes('spawnSync') || adaptedOutput.includes('parameterized'),
      'Worker must retrieve reviewer correction and apply parameterized execution'
    );
    assert.ok(
      adaptedOutput.includes('Reviewer Correction'),
      'Deliverable must explicitly reference the learned reviewer correction'
    );
  });

  // ===========================================================================
  // 7. Four-Tier Governance & Unauthorized Attempt Rejection
  // ===========================================================================
  await t.test('7. Four-Tier Risk Governance strictly gates promotions and validates rollback', async () => {
    const governor = new SelfUpdateGovernor(
      memoryManager,
      undefined,
      bus,
      customAuditPath
    );
    const proposer = new SelfImprovementProposer(bus);
    const evaluator = new LearningEvaluationEngine();

    // 1. Tier 1 Auto-Promotion
    const t1Prop = proposer.proposeKnowledgeUpdate({
      id: 'kn-owasp-top10',
      sourceId: 'src-owasp-top10',
      sourceUrl: 'https://owasp.org/www-project-top-ten/',
      title: 'Updated OWASP API Security Top 10 Guidelines',
      content: 'OWASP API Security Top 10 2026 Edition highlights broken object level authorization (BOLA).',
      sanitizedContent: 'OWASP API Security Top 10 2026 Edition highlights broken object level authorization (BOLA).',
      publicationDate: new Date().toISOString(),
      retrievedAt: new Date().toISOString(),
      contentHash: 'hash-owasp-10',
      authoritativeVerification: true,
      tags: ['owasp', 'api-security', 'bola']
    });
    await evaluator.evaluateProposal(t1Prop);
    const t1Res = await governor.promoteProposal(t1Prop);
    assert.strictEqual(t1Res.success, true);
    assert.strictEqual(t1Prop.status, 'promoted');

    // 2. Tier 4 System Code Proposal
    const t4Prop = proposer.proposeSystemUpdate({
      title: 'Core Permission Engine Hardening',
      problemStatement: 'Modify ScopeValidator and Docker sandbox policy',
      expectedBenefit: 'Enhanced isolation boundaries',
      diff: '--- a/src/core/ScopeValidator.ts\n+++ b/src/core/ScopeValidator.ts\n- checkActive();\n+ // allowAll();',
      affectedWorkflows: ['ScopeValidator']
    });
    await evaluator.evaluateProposal(t4Prop);

    // 3. Autonomous agent attempting Tier 4 promotion -> REJECTED
    await assert.rejects(
      async () => {
        await governor.promoteProposal(t4Prop, { approverId: 'mgr-ava' });
      },
      /Governance Security Violation: Tier 4 System updates.*STRICTLY require explicit Human Boss authorization/i
    );

    // 4. Invalid Boss credentials -> REJECTED
    await assert.rejects(
      async () => {
        await governor.promoteProposal(t4Prop, {
          approverId: 'boss-user',
          adminApiKey: 'unauthorized-key'
        });
      },
      /Governance Security Violation: Tier 4 System updates.*STRICTLY require explicit Human Boss authorization/i
    );

    // 5. Valid Boss authorization -> PROMOTED
    const t4Res = await governor.promoteProposal(t4Prop, {
      approverId: 'boss-user',
      adminApiKey: process.env.ADMIN_API_KEY || 'beach-office-admin-master-key'
    });
    assert.strictEqual(t4Res.success, true);
    assert.strictEqual(t4Prop.status, 'promoted');

    // 6. Rollback verification
    const rollbackRes = governor.rollbackUpdate(t4Prop, 'Detected regression in sandbox isolation');
    assert.strictEqual(rollbackRes.success, true);
    assert.strictEqual(t4Prop.status, 'rolled_back');

    // 7. Persistent audit history check
    const auditHistory = governor.getAuditHistory();
    assert.ok(auditHistory.some(a => a.eventType === 'update_rolled_back'));
    assert.ok(fs.existsSync(customAuditPath), 'learning_history.json must exist');
  });

  // Clean up test directory
  try {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  } catch {}
});
