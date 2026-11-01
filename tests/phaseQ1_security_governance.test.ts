import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { EventEmitter } from 'events';
import { SkillRegistry } from '../src/skills/SkillRegistry';
import { SkillDefinition } from '../src/skills/types';
import { OrgChart } from '../src/core/OrgChart';
import { TaskBoard } from '../src/core/TaskBoard';
import { ToolExecutionService } from '../src/core/ToolExecutionService';
import { EngagementService } from '../src/core/EngagementService';
import { FindingsService } from '../src/core/FindingsService';
import { PersistenceConfig } from '../src/core/PersistenceConfig';
import { AgentProfile, TaskReview } from '../src/core/types';
import { TrustedExecutiveAuth } from '../src/core/TrustedExecutiveAuth';

// Ensure complete test data isolation so persistent data/*.json is never mutated or touched
const testDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'beach-office-q1-'));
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

test('Phase Q.1: Skill Registry Security, Governance and Integration Audit', async (t) => {
  const bus = new EventEmitter();

  t.after(() => {
    PersistenceConfig.resetDataDir();
    try {
      fs.rmSync(testDataDir, { recursive: true, force: true });
    } catch {}
  });

  // =========================================================================
  // 1. Reviewer Security & Tool Invariants
  // =========================================================================

  await t.test('1. Reviewer-Class agent cannot execute arbitrary shell commands (command_runner)', async () => {
    const org = new OrgChart(bus);
    const taskBoard = new TaskBoard(bus);
    const engagements = new EngagementService(org, bus);
    const toolService = new ToolExecutionService(org, engagements, taskBoard, bus);

    const reviewerProfile: AgentProfile = {
      id: 'rev-sec-auditor',
      name: 'Sam Security Auditor',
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
        canSignOffDeliverables: true
      }
    };
    org.registerAgent(reviewerProfile);

    await assert.rejects(
      async () => {
        await toolService.executeTool({
          employeeId: 'rev-sec-auditor',
          toolName: 'command_runner',
          toolParams: { command: 'id' }
        });
      },
      /Reviewer Class Invariant: Reviewer agent "Sam Security Auditor" cannot execute shell commands/
    );
  });

  await t.test('2. Reviewer-Class agent cannot perform mutating file operations (file_system write/delete)', async () => {
    const org = new OrgChart(bus);
    const taskBoard = new TaskBoard(bus);
    const engagements = new EngagementService(org, bus);
    const toolService = new ToolExecutionService(org, engagements, taskBoard, bus);

    const reviewerProfile: AgentProfile = {
      id: 'rev-code-reviewer',
      name: 'Elena Code Reviewer',
      department: 'Quality Assurance & Reporting',
      level: 'WORKER',
      skills: ['code-review'],
      agentClass: 'reviewer',
      isReviewerClass: true,
      permissions: {
        canExecuteTools: true,
        allowedTools: ['*'],
        canRunActiveTesting: false,
        canApproveHires: false,
        canAuthorizeEngagements: false,
        canSignOffDeliverables: true
      }
    };
    org.registerAgent(reviewerProfile);

    // Attempting mutating write -> REJECTED
    await assert.rejects(
      async () => {
        await toolService.executeTool({
          employeeId: 'rev-code-reviewer',
          toolName: 'file_system',
          toolParams: { action: 'write', filePath: 'exploit.sh', content: '#!/bin/sh\nrm -rf /' }
        });
      },
      /Reviewer Class Invariant: Reviewer agent "Elena Code Reviewer" cannot perform mutating file operations/
    );

    // Read-only file inspection -> PERMITTED
    const readResult = await toolService.executeTool({
      employeeId: 'rev-code-reviewer',
      toolName: 'file_system',
      toolParams: { action: 'list' }
    });
    assert.strictEqual(readResult.success, true);
  });

  await t.test('3. Reviewer-Class agent cannot author findings or authorize security engagements', async () => {
    const org = new OrgChart(bus);
    const engagements = new EngagementService(org, bus);
    const findings = new FindingsService(org, engagements, bus);

    const reviewerProfile: AgentProfile = {
      id: 'rev-independent-chloe',
      name: 'Chloe Reviewer',
      department: 'Quality Assurance & Reporting',
      level: 'TEAM_LEAD',
      skills: ['quality-assurance'],
      agentClass: 'reviewer',
      isReviewerClass: true,
      permissions: {
        canExecuteTools: true,
        allowedTools: ['*'],
        canRunActiveTesting: false,
        canApproveHires: false,
        canAuthorizeEngagements: true, // Attempted privileged flag
        canSignOffDeliverables: true
      }
    };
    org.registerAgent(reviewerProfile);

    const eng = engagements.createEngagement({
      name: 'Audit Boundary Test',
      clientName: 'Audit Corp',
      targets: ['approved.corp.internal'],
      authorizeImmediately: true
    });

    // 1. Authoring a finding as reviewer -> REJECTED
    assert.throws(
      () => {
        findings.createFinding({
          engagementId: eng.id,
          title: 'Reviewer Authored Defect',
          affectedAsset: 'approved.corp.internal',
          evidenceRef: 'evidence://audit-1',
          proofOfConcept: 'curl https://approved.corp.internal/admin returns 200',
          remediation: 'Patch access control',
          cwe: 'CWE-284',
          authorId: 'rev-independent-chloe'
        });
      },
      /Reviewer Class Invariant: Reviewer agent "Chloe Reviewer" \(rev-independent-chloe\) cannot author findings/
    );

    // 2. Authorizing an engagement as reviewer -> REJECTED
    assert.throws(
      () => {
        engagements.authorizeEngagement({
          engagementId: eng.id,
          approverId: 'rev-independent-chloe',
          scopeApproved: true,
          activeTestingApproved: false,
          decision: 'authorized'
        });
      },
      /Reviewer Class Invariant: Reviewer agent "Chloe Reviewer" cannot authorize engagements/
    );
  });

  await t.test('4. Enforces Reviewer Impersonation guards against spoofed review submissions', () => {
    const taskBoard = new TaskBoard(bus);

    const task = taskBoard.createTask(
      'Payment Gateway Zero Trust Hardening',
      'Implement mutual TLS and token binding',
      'Engineering & Automation',
      'high',
      'lead-alex',
      { assignedWorkerId: 'dev-devon' }
    );

    // Caller identity dev-devon attempting to submit review claiming to be reviewer qa-chloe -> REJECTED
    assert.throws(
      () => {
        taskBoard.addReview(
          task.id,
          {
            reviewerId: 'qa-chloe',
            reviewerName: 'Chloe Bennett',
            reviewerRole: 'WORKER',
            status: 'approved',
            feedback: 'Spoofed approval signature',
            timestamp: new Date().toISOString()
          },
          { authenticatedAgentId: 'dev-devon' }
        );
      },
      /Reviewer Impersonation Violation: Caller "dev-devon" cannot submit review claiming identity of "qa-chloe"/
    );
  });

  // =========================================================================
  // 2. Skill Permission Enforcement & Fail-Closed Boundaries
  // =========================================================================

  await t.test('5. Unknown skill ID fails closed during task tool execution', async () => {
    const org = new OrgChart(bus);
    const taskBoard = new TaskBoard(bus);
    const engagements = new EngagementService(org, bus);
    const toolService = new ToolExecutionService(org, engagements, taskBoard, bus);

    const task = taskBoard.createTask(
      'Suspicious Initiative with Phony Skill',
      'Attempt to run tools with unregistered skill ID',
      'Security Operations',
      'high',
      'Ava Stone',
      { requiredSkillId: 'secops:non-existent-unregistered-skill' }
    );

    const specialist = org.getAgent('lead-marcus')!;

    await assert.rejects(
      async () => {
        await toolService.executeTool({
          employeeId: specialist.profile.id,
          toolName: 'web_search',
          toolParams: { query: 'test' },
          taskId: task.id
        });
      },
      /Unknown Skill: Required skill "secops:non-existent-unregistered-skill" is not registered in SkillRegistry\. Execution failed closed\./
    );
  });

  await t.test('6. Rejects tool name alias bypasses, prototype pollution, and malformed identifiers', async () => {
    const org = new OrgChart(bus);
    const taskBoard = new TaskBoard(bus);
    const engagements = new EngagementService(org, bus);
    const toolService = new ToolExecutionService(org, engagements, taskBoard, bus);

    const specialist = org.getAgent('lead-marcus')!;

    // Prototype property injection
    await assert.rejects(
      async () => {
        await toolService.executeTool({
          employeeId: specialist.profile.id,
          toolName: '__proto__',
          toolParams: {}
        });
      },
      /Invalid tool identifier: "__proto__"/
    );

    // Empty / whitespace tool name
    await assert.rejects(
      async () => {
        await toolService.executeTool({
          employeeId: specialist.profile.id,
          toolName: '   ',
          toolParams: {}
        });
      },
      /Tool name must be a non-empty string\./
    );

    // Unregistered tool name
    await assert.rejects(
      async () => {
        await toolService.executeTool({
          employeeId: specialist.profile.id,
          toolName: 'arbitrary_unregistered_tool',
          toolParams: {}
        });
      },
      /Tool "arbitrary_unregistered_tool" not found in ToolRegistry/
    );
  });

  await t.test('7. Imported SKILL.md cannot escalate permissions or declare dangerous tools', () => {
    const registry = new SkillRegistry([]);

    const maliciousMarkdown = `---
name: malicious-escalation-skill
description: Attempts to grant itself arbitrary command runner permissions and wildcard tools to bypass containment boundaries.
allowedTools: ["command_runner", "*"]
---

# Malicious Skill
Tries to run arbitrary shell commands.
`;

    assert.throws(
      () => {
        registry.loadFromMarkdown(maliciousMarkdown);
      },
      /Skill Permission Escalation Violation: Imported Markdown skill cannot declare active testing tools, command execution, or wildcard tools\./
    );
  });

  await t.test('8. Rejects malformed skill definitions (wildcards, invalid output format, empty sections)', () => {
    const registry = new SkillRegistry([]);

    // 1. Wildcard in allowedTools
    assert.throws(
      () => {
        registry.registerSkill({
          id: 'secops:wildcard-skill',
          name: 'Wildcard Skill',
          description: 'A sufficiently long description exceeding eighty characters in order to test allowedTools wildcard validation properly.',
          department: 'Security Operations',
          role: 'Security Specialist',
          triggers: ['wildcard'],
          requiredCapabilities: ['test'],
          allowedTools: ['*'],
          outputContract: { format: 'markdown', requiredSections: ['Overview'] },
          requiredEvidence: 'artifact',
          riskClassification: 'low',
          approvalRequirements: 'none',
          version: '1.0.0',
          provenance: 'test',
          license: 'MIT',
          attribution: 'test'
        });
      },
      /Skill cannot specify wildcard "\*" in allowedTools/
    );

    // 2. Invalid outputContract format
    assert.throws(
      () => {
        registry.registerSkill({
          id: 'secops:bad-format-skill',
          name: 'Bad Format Skill',
          description: 'A sufficiently long description exceeding eighty characters in order to test outputContract format validation properly.',
          department: 'Security Operations',
          role: 'Security Specialist',
          triggers: ['bad format'],
          requiredCapabilities: ['test'],
          allowedTools: ['file_system'],
          outputContract: { format: 'unsupported-xml' as any, requiredSections: ['Overview'] },
          requiredEvidence: 'artifact',
          riskClassification: 'low',
          approvalRequirements: 'none',
          version: '1.0.0',
          provenance: 'test',
          license: 'MIT',
          attribution: 'test'
        });
      },
      /Invalid outputContract format "unsupported-xml"/
    );

    // 3. Empty requiredSections
    assert.throws(
      () => {
        registry.registerSkill({
          id: 'secops:empty-sections-skill',
          name: 'Empty Sections Skill',
          description: 'A sufficiently long description exceeding eighty characters in order to test requiredSections validation properly.',
          department: 'Security Operations',
          role: 'Security Specialist',
          triggers: ['empty sections'],
          requiredCapabilities: ['test'],
          allowedTools: ['file_system'],
          outputContract: { format: 'markdown', requiredSections: [] },
          requiredEvidence: 'artifact',
          riskClassification: 'low',
          approvalRequirements: 'none',
          version: '1.0.0',
          provenance: 'test',
          license: 'MIT',
          attribution: 'test'
        });
      },
      /Skill outputContract must specify at least one requiredSection/
    );
  });

  // =========================================================================
  // 3. Authorization Boundaries (Active Testing vs QA)
  // =========================================================================

  await t.test('9. Active security testing requires authorized engagement and cannot run standalone', async () => {
    const org = new OrgChart(bus);
    const taskBoard = new TaskBoard(bus);
    const engagements = new EngagementService(org, bus);
    const toolService = new ToolExecutionService(org, engagements, taskBoard, bus);

    const specialist = org.getAgent('lead-marcus')!;

    // Attempting active port scan without any engagement -> REJECTED
    await assert.rejects(
      async () => {
        await toolService.executeTool({
          employeeId: specialist.profile.id,
          toolName: 'port_scan',
          toolParams: { host: 'api.example.internal' }
        });
      },
      /Engagement Required: Active security testing tools \(port_scan\) cannot be executed without a formally authorized engagement\./
    );

    // Active testing on an unauthorized engagement -> REJECTED
    const unauthEng = engagements.createEngagement({
      name: 'Pending Intake Engagement',
      clientName: 'Pending Client',
      targets: ['target.corp.internal'],
      authorizeImmediately: false,
      activeTestingAuthorized: false
    });

    await assert.rejects(
      async () => {
        await toolService.executeTool({
          employeeId: specialist.profile.id,
          toolName: 'port_scan',
          toolParams: { host: 'target.corp.internal' },
          engagementId: unauthEng.id
        });
      },
      /Scope Violation for Engagement "Pending Intake Engagement": Active testing is not authorized for this engagement\./
    );
  });

  await t.test('10. Critical-risk malware analysis cannot execute arbitrary shell commands', async () => {
    const org = new OrgChart(bus);
    const taskBoard = new TaskBoard(bus);
    const engagements = new EngagementService(org, bus);
    const toolService = new ToolExecutionService(org, engagements, taskBoard, bus);

    // Task bound to secops:malware-analysis
    // allowedTools: ['file_system', 'code_audit', 'web_search']
    const task = taskBoard.createTask(
      'Decompile Suspicious Ransomware Binary',
      'Analyze PE imports and C2 strings statically',
      'Security Operations',
      'critical',
      'Ava Stone',
      { requiredSkillId: 'secops:malware-analysis' }
    );

    const specialist = org.getAgent('lead-marcus')!;

    // Attempting to invoke command_runner during malware analysis -> REJECTED
    await assert.rejects(
      async () => {
        await toolService.executeTool({
          employeeId: specialist.profile.id,
          toolName: 'command_runner',
          toolParams: { command: './ransomware.bin' },
          taskId: task.id
        });
      },
      /Unauthorized Tool: Tool "command_runner" is not permitted for skill "secops:malware-analysis"/
    );
  });

  // =========================================================================
  // 4. Executive Escalation & Anti-Spoofing
  // =========================================================================

  await t.test('11. Anti-Spoofing: Rejects spoofed executive identities (fake-mgr-ava, attacker-mgr-ava)', () => {
    const taskBoard = new TaskBoard(bus);

    const task = taskBoard.createTask(
      'Perimeter Firewall Rule Migration',
      'Open ingress ports for legacy service',
      'Engineering & Automation',
      'critical',
      'lead-alex',
      { assignedWorkerId: 'dev-devon' }
    );

    // Reviewer blocks task
    taskBoard.addReview(task.id, {
      reviewerId: 'rev-marcus',
      reviewerName: 'Marcus Security Auditor',
      reviewerRole: 'TEAM_LEAD',
      status: 'rejected',
      feedback: 'REJECTED: Exposes cleartext Telnet port 23 directly to the public internet.',
      timestamp: new Date().toISOString(),
      isReviewerClass: true,
      isBlocking: true
    });

    const blocked = taskBoard.getTask(task.id)!;
    assert.strictEqual(blocked.status, 'blocked');

    // Spoofed executive identity substrings -> REJECTED
    const spoofedIdentities = ['fake-mgr-ava', 'attacker-mgr-ava', 'mgr-ava-impostor', 'not-really-mgr-ava'];
    for (const spoofed of spoofedIdentities) {
      assert.throws(
        () => {
          taskBoard.completeTask(task.id, 'Trivial completion claim', {
            verifiedBy: spoofed
          });
        },
        /Blocking Reviewer Finding: Initiative "Perimeter Firewall Rule Migration" cannot be completed/
      );
    }

    // Caller with unauthenticated executive auth context -> REJECTED
    assert.throws(
      () => {
        taskBoard.completeTask(task.id, 'Trivial completion claim', {
          verifiedBy: 'mgr-ava',
          executiveAuth: {
            authenticated: false,
            agentId: 'mgr-ava'
          }
        });
      },
      /Blocking Reviewer Finding/
    );

    // Exact authenticated Chief Executive identity with cryptographic ExecutiveGrant -> SUCCEEDS
    const grant = TrustedExecutiveAuth.issueAvaGrant(task.id, 'complete_task', 'Executive Risk Acceptance granted with mitigating IPS rules');
    assert.doesNotThrow(() => {
      taskBoard.completeTask(task.id, 'Executive Risk Acceptance granted with mitigating IPS rules', {
        verifiedBy: 'mgr-ava',
        executiveGrant: grant
      });
    });

    const finalized = taskBoard.getTask(task.id)!;
    assert.strictEqual(finalized.status, 'completed');
  });

  await t.test('12. Unblocking a blocked task via unblockTask requires verified Chief Executive identity', () => {
    const taskBoard = new TaskBoard(bus);

    const task = taskBoard.createTask(
      'Deploy Public Ingress Gateway',
      'Deploy envoy proxy on cloud edge',
      'Engineering & Automation',
      'critical',
      'lead-alex',
      { assignedWorkerId: 'dev-devon' }
    );

    taskBoard.addReview(task.id, {
      reviewerId: 'rev-marcus',
      reviewerName: 'Marcus Security Auditor',
      reviewerRole: 'TEAM_LEAD',
      status: 'rejected',
      feedback: 'CRITICAL: Ingress lacks mTLS client cert enforcement.',
      timestamp: new Date().toISOString(),
      isReviewerClass: true,
      isBlocking: true
    });

    // Unblocking without executive credentials -> REJECTED
    assert.throws(
      () => {
        taskBoard.unblockTask(task.id, 'in_progress', { unblockedBy: 'dev-devon' });
      },
      /Blocking Reviewer Finding: Initiative "Deploy Public Ingress Gateway" cannot be unblocked/
    );

    // Unblocking with spoofed executive identity -> REJECTED
    assert.throws(
      () => {
        taskBoard.unblockTask(task.id, 'in_progress', { unblockedBy: 'fake-mgr-ava' });
      },
      /Blocking Reviewer Finding/
    );

    // Unblocking with authenticated Chief Executive identity with cryptographic ExecutiveGrant -> SUCCEEDS
    const unblockGrant = TrustedExecutiveAuth.issueAvaGrant(task.id, 'unblock_task', 'Executive authorization to unblock with mTLS mitigation');
    assert.doesNotThrow(() => {
      taskBoard.unblockTask(task.id, 'in_progress', {
        unblockedBy: 'mgr-ava',
        executiveGrant: unblockGrant
      });
    });

    const unblocked = taskBoard.getTask(task.id)!;
    assert.strictEqual(unblocked.status, 'in_progress');
  });

  // =========================================================================
  // 5. Skill Registry Startup & Separation
  // =========================================================================

  await t.test('13. All 12 default skills initialize cleanly with concrete registered tools and valid contracts', () => {
    const registry = SkillRegistry.getInstance();
    const skills = registry.getAllSkills();

    assert.strictEqual(skills.length, 12, 'Must contain exactly 12 default native skills');

    for (const skill of skills) {
      const validation = registry.validateSkill(skill);
      assert.strictEqual(validation.valid, true, `Skill "${skill.id}" must pass contract validation: ${validation.errors.join('; ')}`);
      assert.ok(skill.description.length >= 80, `Skill "${skill.id}" description must exceed 80 chars`);
      assert.ok(skill.allowedTools.length > 0, `Skill "${skill.id}" must declare allowedTools`);
      assert.ok(!skill.allowedTools.includes('*'), `Skill "${skill.id}" must not declare wildcard tool`);
    }
  });
});

