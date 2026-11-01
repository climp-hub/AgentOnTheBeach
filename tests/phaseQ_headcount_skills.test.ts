import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { EventEmitter } from 'events';
import { SkillRegistry } from '../src/skills/SkillRegistry';
import { SkillDefinition } from '../src/skills/types';
import { OfficeEngine } from '../src/core/OfficeEngine';
import { OrgChart } from '../src/core/OrgChart';
import { TaskBoard } from '../src/core/TaskBoard';
import { ToolExecutionService } from '../src/core/ToolExecutionService';
import { EngagementService } from '../src/core/EngagementService';
import { ManagerAgent } from '../src/agents/ManagerAgent';
import { PersistenceConfig } from '../src/core/PersistenceConfig';
import { AgentProfile, TaskReview } from '../src/core/types';
import { TrustedExecutiveAuth } from '../src/core/TrustedExecutiveAuth';

// Ensure complete test data isolation so persistent data/*.json is never mutated or touched
const testDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'beach-office-q-'));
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

test('Phase Q: Headcount-Based Company Skills & Workforce Integration', async (t) => {
  const bus = new EventEmitter();

  t.after(() => {
    PersistenceConfig.resetDataDir();
    try {
      fs.rmSync(testDataDir, { recursive: true, force: true });
    } catch {}
  });

  // =========================================================================
  // 1. Skill Contract Validation
  // =========================================================================

  await t.test('1. Skill Contract rejects thin descriptions (<80 chars)', () => {
    const registry = new SkillRegistry([]);
    const validation = registry.validateSkill({
      id: 'secops:test-skill',
      name: 'Test Skill',
      description: 'Too short description',
      department: 'Security Operations',
      role: 'Security Specialist',
      triggers: ['test'],
      requiredCapabilities: ['test'],
      allowedTools: ['read_file'],
      outputContract: {
        format: 'markdown',
        requiredSections: ['Summary']
      }
    });

    assert.strictEqual(validation.valid, false);
    assert.ok(validation.errors.some(e => e.includes('too thin')));
  });

  await t.test('2. Skill Contract enforces lowercase-hyphenated ID format', () => {
    const registry = new SkillRegistry([]);
    const invalidIds = ['SecOps:Web-Pentest', 'web pentest', 'secops/web-pentest', 'web_pentest!'];

    for (const id of invalidIds) {
      const validation = registry.validateSkill({
        id,
        name: 'Valid Name Here',
        description: 'A sufficiently detailed description that exceeds eighty characters to pass the minimum substantive trigger length requirement.',
        department: 'Security Operations',
        role: 'Security Specialist',
        triggers: ['test'],
        requiredCapabilities: ['test'],
        allowedTools: ['read_file'],
        outputContract: {
          format: 'markdown',
          requiredSections: ['Summary']
        }
      });

      assert.strictEqual(validation.valid, false, `ID "${id}" should be rejected`);
      assert.ok(validation.errors.some(e => e.includes('valid lowercase-hyphenated format')));
    }
  });

  await t.test('3. Skill Contract validates all mandatory sections and successfully registers', () => {
    const registry = new SkillRegistry([]);
    const validSkill: SkillDefinition = {
      id: 'secops:cloud-boundary-audit',
      name: 'Cloud Perimeter & IAM Boundary Audit',
      description: 'Inspects public cloud perimeter assets, security group rules, IAM assume-role policies, and S3 bucket ACLs for unauthorized public exposure or privilege escalation paths.',
      department: 'Security Operations',
      role: 'Cloud Security Architect',
      triggers: ['cloud security', 'iam policy', 's3 bucket', 'security group', 'aws perimeter'],
      requiredCapabilities: ['cloud-security', 'iam-audit', 'boundary-analysis'],
      allowedTools: ['read_file', 'grep_search', 'web_search'],
      outputContract: {
        format: 'markdown',
        requiredSections: ['Scope & Cloud Accounts', 'Misconfigurations Identified', 'Remediation Steps']
      },
      requiredEvidence: 'artifact',
      riskClassification: 'high',
      approvalRequirements: 'independent_qa',
      version: '1.0.0',
      provenance: 'Native test skill',
      license: 'MIT',
      attribution: 'Agent Office on the Beach'
    };

    assert.doesNotThrow(() => {
      registry.registerSkill(validSkill);
    });

    const retrieved = registry.getSkill('secops:cloud-boundary-audit');
    assert.ok(retrieved);
    assert.strictEqual(retrieved?.id, 'secops:cloud-boundary-audit');
    // Also accessible via bare name alias
    const aliasRetrieved = registry.getSkill('cloud-boundary-audit');
    assert.ok(aliasRetrieved);
    assert.strictEqual(aliasRetrieved?.id, 'secops:cloud-boundary-audit');
  });

  // =========================================================================
  // 2. Headcount-Compatible Markdown SKILL.md Parsing
  // =========================================================================

  await t.test('4. Markdown SKILL.md parser parses frontmatter, instructions, and "Never" invariants', () => {
    const registry = new SkillRegistry([]);
    const markdownContent = `---
name: zero-trust-network-audit
description: Rigorously evaluates enterprise microsegmentation, lateral movement paths, mutual TLS enforcement, and identity-aware proxy policies across internal network zones.
---

# Zero-Trust Network Audit

Inspect microsegmentation policies between kubernetes namespaces and on-premise enclaves.

## Operational Workflow
1. Map inter-service communication matrix.
2. Verify SPIFFE/mTLS cryptographic identities.
3. Validate egress proxy filtering.

## Never
- Never approve any cleartext HTTP traffic across tenant boundaries
- Never assume an IP address alone constitutes a reliable client identity
- Never disable certificate verification in service mesh proxies
`;

    const parsed = registry.loadFromMarkdown(markdownContent, 'Security Operations', 'Network Architect');

    assert.strictEqual(parsed.id, 'zero-trust-network-audit');
    assert.strictEqual(parsed.name, 'Zero Trust Network Audit');
    assert.ok(parsed.description.includes('Rigorously evaluates enterprise microsegmentation'));
    assert.ok(parsed.instructions?.includes('Operational Workflow'));
    assert.ok(parsed.neverConstraints && parsed.neverConstraints.length === 3);
    assert.strictEqual(parsed.neverConstraints[0], 'Never approve any cleartext HTTP traffic across tenant boundaries');
    assert.strictEqual(parsed.neverConstraints[1], 'Never assume an IP address alone constitutes a reliable client identity');
    assert.strictEqual(parsed.neverConstraints[2], 'Never disable certificate verification in service mesh proxies');

    // Registry now has the skill
    assert.ok(registry.getSkill('zero-trust-network-audit'));
  });

  await t.test('5. Markdown SKILL.md parser rejects missing frontmatter or thin description', () => {
    const registry = new SkillRegistry([]);

    // Missing frontmatter
    assert.throws(() => {
      registry.loadFromMarkdown('# Just a Title\nNo frontmatter here.');
    }, /Missing YAML frontmatter/);

    // Thin description
    const thinMarkdown = `---
name: thin-skill
description: Too brief.
---
# Thin Skill
`;
    assert.throws(() => {
      registry.loadFromMarkdown(thinMarkdown);
    }, /Skill description is too thin/);
  });

  // =========================================================================
  // 3. Capability-Based Task Matching & Deterministic Trigger Scoring
  // =========================================================================

  await t.test('6. Accurately matches Security Operations tasks to native skills via trigger scoring', () => {
    const registry = SkillRegistry.getInstance();

    // Threat Modeling task
    const matchThreat = registry.matchSkillsForTask(
      'STRIDE Threat Modeling for Payment Microservice',
      'Analyze trust boundaries, assets, and potential tampering or spoofing vectors.'
    );
    assert.ok(matchThreat.length > 0);
    assert.strictEqual(matchThreat[0].skill.id, 'secops:threat-modeling');
    assert.ok(matchThreat[0].confidence > 0.5);
    assert.strictEqual(matchThreat[0].recommendedDepartment, 'Security Operations');

    // Web VAPT task
    const matchVapt = registry.matchSkillsForTask(
      'Web Application Penetration Test on Customer Portal',
      'Assess OWASP top 10 flaws, sql injection, xss, and auth bypass.'
    );
    assert.ok(matchVapt.length > 0);
    assert.strictEqual(matchVapt[0].skill.id, 'secops:web-vapt');
    assert.ok(matchVapt[0].confidence > 0.5);

    // PCAP Forensics task
    const matchPcap = registry.matchSkillsForTask(
      'PCAP Packet Capture Traffic Analysis',
      'Analyze network capture file for malicious C2 beacons, DNS tunneling, and packet payload anomalies.'
    );
    assert.ok(matchPcap.length > 0);
    assert.strictEqual(matchPcap[0].skill.id, 'secops:pcap-forensics');
    assert.ok(matchPcap[0].confidence > 0.5);
  });

  await t.test('7. Resolves ambiguous tasks using title triggers and department weighting', () => {
    const registry = SkillRegistry.getInstance();

    // Title explicitly specifies "Web Application Penetration Test", but description mentions network ports
    const ambiguousTask = registry.matchSkillsForTask(
      'Web Pentest of Staging API Gateway',
      'Review exposed open port endpoints and check for sql injection and owasp weaknesses.',
      'Security Operations'
    );

    assert.ok(ambiguousTask.length > 0);
    assert.strictEqual(ambiguousTask[0].skill.id, 'secops:web-vapt');
    assert.ok(ambiguousTask[0].confidence > 0.6);
  });

  await t.test('8. Gracefully handles unmapped capabilities without hallucinating matches', () => {
    const registry = SkillRegistry.getInstance();

    const unrelatedTask = registry.matchSkillsForTask(
      'Bake chocolate chip cookies for beach barbecue',
      'Mix brown sugar, chocolate chips, and butter for the evening beach luau.'
    );

    assert.strictEqual(unrelatedTask.length, 0, 'Completely unrelated task must yield 0 matches');

    // ManagerAgent fallback routing
    const manager = new ManagerAgent({
      id: 'mgr-ava',
      name: 'Ava Stone',
      department: 'Executive',
      level: 'MANAGER',
      skills: ['Leadership', 'Strategic Planning']
    }, bus);

    const fallbackResult = manager.routeTaskByCapabilities({
      id: 'task-test-unrelated',
      title: 'Bake chocolate chip cookies for beach barbecue',
      description: 'Mix brown sugar, chocolate chips, and butter for the evening beach luau.',
      department: 'Executive',
      priority: 'low',
      status: 'backlog',
      createdBy: 'Boss',
      reviews: [],
      dependencies: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }, []);

    assert.strictEqual(fallbackResult.matchedSkill, undefined);
    assert.strictEqual(fallbackResult.department, 'Engineering');
  });

  // =========================================================================
  // 4. Task Decomposition & Reviewer Assignment
  // =========================================================================

  await t.test('9. Decomposes high-risk skill into structured subtasks with independent reviewer', () => {
    const registry = SkillRegistry.getInstance();
    const vaptSkill = registry.getSkill('secops:web-vapt')!;

    const mockWorkers: AgentProfile[] = [
      {
        id: 'sec-worker-1',
        name: 'Devon PenTester',
        department: 'Security Operations',
        level: 'WORKER',
        skills: ['web-security', 'penetration-testing']
      },
      {
        id: 'qa-reviewer-1',
        name: 'Chloe QA',
        department: 'Quality Assurance & Reporting',
        level: 'WORKER',
        skills: ['quality-assurance', 'code-review'],
        isReviewerClass: true
      }
    ];

    const plan = registry.decomposeTask(
      vaptSkill,
      'Pentest Staging Customer Gateway',
      'Assess auth bypass and IDOR',
      mockWorkers
    );

    assert.strictEqual(plan.requiresIndependentReview, true);
    assert.strictEqual(plan.subtasks.length, 3);
    assert.strictEqual(plan.subtasks[0].assignedWorkerId, 'sec-worker-1');
    assert.strictEqual(plan.subtasks[1].assignedWorkerId, 'sec-worker-1');
    // Subtask 3 must be assigned to the independent reviewer
    assert.strictEqual(plan.subtasks[2].assignedWorkerId, 'qa-reviewer-1');
    assert.strictEqual(plan.subtasks[2].isReviewSubtask, true);
  });

  // =========================================================================
  // 5. Tool Execution Boundary & Reviewer-Class Invariants
  // =========================================================================

  await t.test('10. Enforces skill allowedTools boundary on task executions', async () => {
    const org = new OrgChart(bus);
    const taskBoard = new TaskBoard(bus);
    const engagements = new EngagementService(org, bus);
    const toolService = new ToolExecutionService(org, engagements, taskBoard, bus);

    // Create a task bound to secops:threat-modeling
    // allowedTools: ['read_file', 'grep_search', 'file_search', 'web_search']
    const task = taskBoard.createTask(
      'Threat Model Auth Service',
      'STRIDE analysis',
      'Security Operations',
      'high',
      'Ava Stone',
      { requiredSkillId: 'secops:threat-modeling' }
    );

    const specialist = org.getAgent('lead-marcus')!;

    // Attempting to run 'port_scan' on this task should be blocked by skill boundary
    await assert.rejects(
      async () => {
        await toolService.executeTool({
          employeeId: specialist.profile.id,
          toolName: 'port_scan',
          toolParams: { host: '127.0.0.1' },
          taskId: task.id
        });
      },
      /Unauthorized Tool: Tool "port_scan" is not permitted for skill "secops:threat-modeling"/
    );
  });

  await t.test('11. Reviewer-Class agent is strictly read-only and cannot execute active testing tools', async () => {
    const org = new OrgChart(bus);
    const taskBoard = new TaskBoard(bus);
    const engagements = new EngagementService(org, bus);
    const toolService = new ToolExecutionService(org, engagements, taskBoard, bus);

    // Register a reviewer-class agent
    const reviewerProfile: AgentProfile = {
      id: 'rev-audit-chloe',
      name: 'Chloe Reviewer',
      department: 'Quality Assurance & Reporting',
      level: 'WORKER',
      skills: ['qa-review', 'audit'],
      agentClass: 'reviewer',
      isReviewerClass: true,
      permissions: {
        canExecuteTools: true,
        allowedTools: ['*'],
        canRunActiveTesting: true,
        canApproveHires: false,
        canAuthorizeEngagements: false,
        canSignOffDeliverables: false
      }
    };
    org.registerAgent(reviewerProfile);

    // Attempt to execute an active testing tool (port_scan has isActiveTesting: true)
    await assert.rejects(
      async () => {
        await toolService.executeTool({
          employeeId: 'rev-audit-chloe',
          toolName: 'port_scan',
          toolParams: { host: '127.0.0.1' }
        });
      },
      /Reviewer Class Invariant: Reviewer agent "Chloe Reviewer" is strictly read-only and cannot execute active security testing tools/
    );

    // But executing a passive/read-only tool (http_probe without active probe or code_audit) succeeds
    const codeAuditResult = await toolService.executeTool({
      employeeId: 'rev-audit-chloe',
      toolName: 'code_audit',
      toolParams: { sourceCode: 'const x = 42;' }
    });
    assert.strictEqual(codeAuditResult.success, true);
  });

  // =========================================================================
  // 6. Reviewer Independence Enforcement (author !== reviewer)
  // =========================================================================

  await t.test('12. Prevents author or assigned worker from reviewing their own task', () => {
    const taskBoard = new TaskBoard(bus);

    const task = taskBoard.createTask(
      'Core Authentication Architecture',
      'Implement OAuth2 PKCE token exchange',
      'Engineering & Automation',
      'high',
      'dev-devon',
      { assignedWorkerId: 'dev-devon' }
    );

    // Author attempts to submit review -> REJECTED
    assert.throws(
      () => {
        taskBoard.addReview(task.id, {
          reviewerId: 'dev-devon',
          reviewerName: 'Devon Worker',
          reviewerRole: 'WORKER',
          status: 'approved',
          feedback: 'I review my own code and certify it is clean.',
          timestamp: new Date().toISOString()
        });
      },
      /Reviewer Independence Violation: Agent "Devon Worker" cannot review their own initiative/
    );

    // Creator attempts to verify evidence in completeTask -> REJECTED
    assert.throws(
      () => {
        taskBoard.completeTask(task.id, 'Self-certified code deliverable', {
          reviewerId: 'dev-devon'
        });
      },
      /Reviewer Independence Violation: Task creator\/worker \(dev-devon\) cannot verify their own evidence/
    );

    // Independent reviewer can review successfully
    assert.doesNotThrow(() => {
      taskBoard.addReview(task.id, {
        reviewerId: 'qa-chloe',
        reviewerName: 'Chloe Bennett',
        reviewerRole: 'WORKER',
        status: 'approved',
        feedback: 'Independent QA verified all unit tests and security headers.',
        timestamp: new Date().toISOString()
      });
    });
  });

  // =========================================================================
  // 7. Non-Overrulable Blocking Reviewer Findings
  // =========================================================================

  await t.test('13. Reviewer-Class rejection blocks task and prevents worker/lead completion', () => {
    const taskBoard = new TaskBoard(bus);

    const task = taskBoard.createTask(
      'Deploy Production Ingress Controller',
      'Expose customer microservices on internet gateway',
      'Engineering & Automation',
      'critical',
      'lead-alex',
      { assignedWorkerId: 'dev-devon' }
    );

    // Independent Reviewer submits a rejected finding
    const rejectedReview: TaskReview = {
      reviewerId: 'rev-sec-marcus',
      reviewerName: 'Marcus Security Auditor',
      reviewerRole: 'TEAM_LEAD',
      status: 'rejected',
      feedback: 'CRITICAL SECURITY DEFECT: Ingress lacks rate-limiting and leaves default cluster admin credentials exposed.',
      timestamp: new Date().toISOString(),
      isReviewerClass: true,
      isBlocking: true
    };

    taskBoard.addReview(task.id, rejectedReview);

    // Task must immediately transition to 'blocked'
    const blockedTask = taskBoard.getTask(task.id)!;
    assert.strictEqual(blockedTask.status, 'blocked');
    assert.ok(blockedTask.blockReason?.includes('Marcus Security Auditor'));

    // Worker or Lead attempting to force complete the task must be BLOCKED
    assert.throws(
      () => {
        taskBoard.updateStatus(task.id, 'completed', 'Devon marked task done anyway');
      },
      /Blocking Reviewer Finding: Initiative "Deploy Production Ingress Controller" cannot transition to completed/
    );

    // Another lead attempting to complete without executive authority is blocked by the open reviewer finding
    assert.throws(
      () => {
        taskBoard.completeTask(task.id, 'Plausible deliverable without resolving audit finding', {
          reviewerId: 'lead-elena'
        });
      },
      /Blocking Reviewer Finding/
    );

    // Only Chief Executive (mgr-ava) can formally resolve or risk-accept via authenticated ExecutiveGrant
    const grant = TrustedExecutiveAuth.issueAvaGrant(task.id, 'complete_task', 'Executive Risk Acceptance signed by Ava Stone');
    assert.doesNotThrow(() => {
      taskBoard.completeTask(task.id, 'Executive Risk Acceptance signed by Ava Stone', {
        verifiedBy: 'mgr-ava',
        executiveGrant: grant
      });
    });

    const finalizedTask = taskBoard.getTask(task.id)!;
    assert.strictEqual(finalizedTask.status, 'completed');
  });

  // =========================================================================
  // 8. End-to-End Security Operations Task Workflow Integration Spike
  // =========================================================================

  await t.test('14. Full Security Operations workflow executes with capability routing, decomposition, and review', async () => {
    const engine = new OfficeEngine();

    // Clean up scheduler and loops when done
    t.after(() => {
      engine.stopAutonomousSocialLoop();
      engine.getWorkdayScheduler().stop();
    });

    const skillRegistry = engine.getSkillRegistry();
    assert.ok(skillRegistry);
    assert.ok(skillRegistry.getAllSkills().length >= 12);

    // 1. Submit an offensive security assessment task
    const task = engine.getTaskBoard().createTask(
      'Web Application Penetration Test against Staging GraphQL Endpoint',
      'Assess OWASP Top 10 vulnerabilities, query depth injection, and authorization flaws.',
      'Security Operations',
      'high',
      'Ava Stone'
    );

    // 2. Capability matching
    const matches = skillRegistry.matchSkillsForTask(task.title, task.description, task.department);
    assert.ok(matches.length > 0);
    const best = matches[0];
    assert.strictEqual(best.skill.id, 'secops:web-vapt');
    assert.strictEqual(best.recommendedDepartment, 'Security Operations');

    // 3. Task decomposition
    const allProfiles = engine.getOrgChart().getAllProfiles();
    const plan = skillRegistry.decomposeTask(best.skill, task.title, task.description, allProfiles);
    assert.strictEqual(plan.requiresIndependentReview, true);
    assert.ok(plan.subtasks.length >= 2);

    // 4. Attach required skill to task
    task.requiredSkillId = best.skill.id;
    task.requiredCapabilities = best.skill.requiredCapabilities;

    // 5. Worker execution producing deliverable fulfilling output contract
    const deliverable = `# Security Assessment Deliverable: Staging GraphQL Endpoint

## Assessment Scope & Targets
- Target: https://api-staging.internal.beachoffice/graphql
- Method: OWASP Testing Guide v4.2

## Vulnerabilities Identified
- Finding 1: Unrestricted Query Depth (CVSS 5.3)
- Finding 2: Introspection enabled in production-like staging environment

## Proof of Concept Steps
1. Executed circular nested query past depth 15.
2. Verified denial-of-service vulnerability and response lag.

## Remediation Guidelines
1. Implement query depth limiting of max 7 levels.
2. Disable GraphQL introspection outside development enclaves.
`;

    // 6. Independent reviewer audit
    engine.getTaskBoard().addReview(task.id, {
      reviewerId: 'lead-elena',
      reviewerName: 'Elena Rostova',
      reviewerRole: 'TEAM_LEAD',
      status: 'approved',
      feedback: 'Independent security review complete. All contract sections satisfied.',
      timestamp: new Date().toISOString(),
      isReviewerClass: true
    });

    // 7. Complete task with verified evidence and executive signoff
    const completedTask = engine.getTaskBoard().completeTask(task.id, deliverable, {
      verifiedBy: 'mgr-ava',
      evidence: {
        verdict: 'proven',
        proofSummary: 'Verified GraphQL query depth limit PoC and introspection disablement patch.'
      }
    });

    assert.strictEqual(completedTask.status, 'completed');
    assert.strictEqual(completedTask.evidenceVerdict, 'proven');
    assert.ok(completedTask.reviews.length >= 1);
  });
});
