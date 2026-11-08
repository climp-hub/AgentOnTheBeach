import './helpers/testEnvironment'; // M0 WS-6: must stay the first import (live-data guard + isolated AGENT_DATA_DIR)
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'events';
import http from 'http';
import os from 'os';
import path from 'path';
import fs from 'fs';

import { OrgChart } from '../src/core/OrgChart';
import { TaskBoard } from '../src/core/TaskBoard';
import { EngagementService } from '../src/core/EngagementService';
import { ToolExecutionService } from '../src/core/ToolExecutionService';
import { FindingsService } from '../src/core/FindingsService';
import { OfficeEngine } from '../src/core/OfficeEngine';
import { ScopeValidator } from '../src/core/ScopeValidator';
import { HttpProbeTool } from '../src/tools/HttpProbeTool';
import { PortScanTool } from '../src/tools/PortScanTool';
import { DnsReconTool } from '../src/tools/DnsReconTool';
import { ProviderFactory } from '../src/providers/ProviderFactory';
import { PersistenceConfig } from '../src/core/PersistenceConfig';

test('Phase I: Production Readiness & End-to-End Verification', async (t) => {
  // Isolate test data directory to ensure production data/ is never contaminated
  const testDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'beach-phaseI-'));
  PersistenceConfig.setDataDir(testDataDir);

  t.after(() => {
    try {
      PersistenceConfig.resetDataDir();
      fs.rmSync(testDataDir, { recursive: true, force: true });
    } catch {}
  });

  const bus = new EventEmitter();

  await t.test('Workflow A: End-to-end authorized assessment from intake to deliverable sign-off', async () => {
    const engine = new OfficeEngine();
    engine.stopAutonomousSocialLoop();

    const org = engine.getOrgChart();
    const taskBoard = engine.getTaskBoard();
    const engagements = engine.getEngagements();
    const toolService = engine.getToolService();
    const findingsService = engine.getFindingsService();

    // 1. Intake: Boss submits formal assessment
    const targetUrl = 'https://app.clientsecurity.corp';
    const eng = engagements.createEngagement({
      name: 'Client Portal OAuth2 & API Security Assessment',
      description: 'Formal security assessment of API gateways and client authentication endpoints.',
      workType: 'web_api_assessment',
      clientName: 'Client Security Corp',
      clientContact: 'secops@clientsecurity.corp',
      targets: [targetUrl],
      exclusions: ['https://app.clientsecurity.corp/payments/live'],
      priority: 'high',
      createdBy: 'boss-user'
    });

    assert.equal(eng.status, 'pending_authorization');
    assert.equal(eng.scope.activeTestingAuthorized, false);

    // 2. Executive Authorization with active testing sign-off
    const authorized = engagements.authorizeEngagement({
      engagementId: eng.id,
      approverId: 'mgr-ava',
      scopeApproved: true,
      activeTestingApproved: true,
      decision: 'authorized',
      notes: 'Authorization granted with client testing window signed.'
    });
    assert.equal(authorized.status, 'authorized');
    assert.equal(authorized.scope.activeTestingAuthorized, true);

    // 3. Delegation & Decomposition: Office Engine delegates to lead
    const delegation = await engine.delegateEngagementToLead(eng.id);
    assert.equal(delegation.tasks.length >= 3, true, 'Must decompose into sequential tasks');
    assert.equal(delegation.engagement.status, 'in_progress');

    const firstTask = delegation.tasks[0];
    const secondTask = delegation.tasks[1];
    assert.ok(secondTask.dependsOn?.includes(firstTask.id), 'Task 2 must depend on Task 1');

    // 4. Approved tool execution: Lead Marcus executes tool on authorized target
    const secLead = org.getAgent('lead-marcus')!;
    const toolExec = await toolService.executeTool({
      employeeId: secLead.profile.id,
      toolName: 'dns_recon',
      toolParams: { domain: 'app.clientsecurity.corp', allowInternalTestFixtures: true },
      engagementId: eng.id,
      taskId: firstTask.id
    });

    assert.equal(toolExec.success, true);
    assert.equal(toolExec.employeeId, secLead.profile.id);

    // 5. Evidence linked to TaskBoard
    const updatedFirstTask = taskBoard.getTask(firstTask.id)!;
    assert.ok(updatedFirstTask.evidenceRefs.some(ref => ref.includes(`evidence://${toolExec.id}`)));
    assert.ok(updatedFirstTask.evidenceRefs.some(ref => ref.includes('VERIFIED')));

    // Mark first task completed
    taskBoard.updateStatus(firstTask.id, 'completed', 'Passive reconnaissance complete.');

    // 6. Finding creation & Independent QA peer review
    const finding = findingsService.createFinding({
      engagementId: eng.id,
      taskId: firstTask.id,
      title: 'Missing Content Security Policy on API Gateway',
      cwe: 'CWE-1021',
      severity: 'medium',
      cvssScore: 5.4,
      affectedAsset: targetUrl,
      evidenceRef: `evidence://${toolExec.id}`,
      proofOfConcept: `curl -I ${targetUrl}`,
      description: 'API gateway lacks standard security response headers.',
      remediation: 'Configure strict Content-Security-Policy headers on reverse proxy.',
      authorId: secLead.profile.id
    });
    assert.equal(finding.reviewStatus, 'draft');

    // Author CANNOT peer review own finding
    assert.throws(() => {
      findingsService.submitReview(finding.id, {
        reviewerId: secLead.profile.id,
        decision: 'approved',
        notes: 'Self-approval is forbidden.'
      });
    }, /Independent QA Violation/);

    // Independent QA reviewer approves finding (Lead Elena Rostova from Research & Threat Intel)
    const reviewed = findingsService.submitReview(finding.id, {
      reviewerId: 'lead-elena',
      decision: 'approved',
      notes: 'Independently verified tool telemetry and HTTP headers.'
    });
    assert.equal(reviewed.reviewStatus, 'approved');

    // 7. Deliverable report generation and executive sign-off
    const deliverable = await findingsService.generateDeliverableReport(eng.id);
    assert.ok(deliverable.reportMarkdown.includes('Missing Content Security Policy'));
    assert.ok(deliverable.reportMarkdown.includes('CVSS: 5.4'));
    assert.equal(deliverable.summary.totalFindings, 1);

    const signed = findingsService.signOffDeliverable(eng.id, 'mgr-ava', 'Executive audit sign-off by Ava.');
    assert.equal(signed.status, 'delivered');
  });

  await t.test('Workflow B: SSRF and redirect blocking at tool execution boundary', async () => {
    const org = new OrgChart(bus);
    const taskBoard = new TaskBoard(bus);
    const engagements = new EngagementService(org, bus);
    const toolService = new ToolExecutionService(org, engagements, taskBoard, bus);
    const specialist = org.getAgent('lead-marcus')!;

    const eng = engagements.createEngagement({
      name: 'Scope Enforcement Engagement',
      clientName: 'Alpha Corp',
      targets: ['alpha.example.com'],
      authorizeImmediately: true,
      activeTestingAuthorized: true
    });

    // 1. Direct SSRF against loopback
    await assert.rejects(
      async () => {
        await toolService.executeTool({
          employeeId: specialist.profile.id,
          toolName: 'http_probe',
          toolParams: { target: 'http://127.0.0.1:8080/admin' },
          engagementId: eng.id
        });
      },
      /Prohibited target destination|SSRF Violation/
    );

    // 2. Direct SSRF against cloud metadata endpoint
    await assert.rejects(
      async () => {
        await toolService.executeTool({
          employeeId: specialist.profile.id,
          toolName: 'http_probe',
          toolParams: { target: 'http://169.254.169.254/latest/meta-data' },
          engagementId: eng.id
        });
      },
      /Prohibited target destination|SSRF Violation/
    );

    // 3. Direct SSRF against GCP metadata hostname
    await assert.rejects(
      async () => {
        await toolService.executeTool({
          employeeId: specialist.profile.id,
          toolName: 'dns_recon',
          toolParams: { domain: 'metadata.google.internal' },
          engagementId: eng.id
        });
      },
      /Prohibited target destination|SSRF Violation/
    );

    // 4. Out-of-scope target
    await assert.rejects(
      async () => {
        await toolService.executeTool({
          employeeId: specialist.profile.id,
          toolName: 'dns_recon',
          toolParams: { domain: 'unauthorized-target.org' },
          engagementId: eng.id
        });
      },
      /Scope Violation/
    );

    // 5. SSRF via HTTP Redirect: Local server returns 302 redirecting to AWS metadata
    const redirectServer = http.createServer((req, res) => {
      if (req.url === '/redirect-to-metadata') {
        res.writeHead(302, { Location: 'http://169.254.169.254/latest/meta-data/' });
        res.end();
      } else if (req.url === '/redirect-out-of-scope') {
        res.writeHead(302, { Location: 'https://evil-unauthorized-destination.com/' });
        res.end();
      } else {
        res.writeHead(200, { 'Content-Type': 'text/plain' });
        res.end('OK');
      }
    });

    await new Promise<void>((resolve) => redirectServer.listen(0, resolve));
    const port = (redirectServer.address() as any).port;
    const serverUrl = `http://127.0.0.1:${port}`;

    try {
      const httpTool = new HttpProbeTool();

      // Probing redirect that leads to prohibited 169.254.169.254 metadata
      const ssrfRedirectRes = await httpTool.execute({
        target: `${serverUrl}/redirect-to-metadata`,
        allowInternalTestFixtures: false
      });
      assert.equal(ssrfRedirectRes.success, false);
      assert.ok(
        ssrfRedirectRes.error?.includes('SSRF defense') || ssrfRedirectRes.error?.includes('prohibited destination'),
        `Error must identify SSRF redirect block: ${ssrfRedirectRes.error}`
      );

      // Probing redirect that leads out of authorized engagement scope
      const scopeRedirectRes = await httpTool.execute({
        target: `${serverUrl}/redirect-out-of-scope`,
        scope: { targets: ['127.0.0.1'], exclusions: [], activeTestingAuthorized: true }
      });
      assert.equal(scopeRedirectRes.success, false);
      assert.ok(
        scopeRedirectRes.error?.includes('out-of-scope') || scopeRedirectRes.error?.includes('blocked'),
        `Error must identify scope redirect block: ${scopeRedirectRes.error}`
      );
    } finally {
      await new Promise<void>((resolve) => redirectServer.close(() => resolve()));
    }
  });

  await t.test('Workflow C: Tool failure/timeout records actual error and keeps downstream tasks blocked', async () => {
    const org = new OrgChart(bus);
    const taskBoard = new TaskBoard(bus);
    const engagements = new EngagementService(org, bus);
    const toolService = new ToolExecutionService(org, engagements, taskBoard, bus);
    const secSpecialist = org.getAgent('lead-marcus')!;

    // Create prerequisite task
    const prereqTask = taskBoard.createTask(
      'Firewall Connectivity Check',
      'Verify port accessibility',
      'Security Operations',
      'high'
    );

    // Create downstream task depending on prerequisite
    const downstreamTask = taskBoard.createTask(
      'Deep Vulnerability Assessment',
      'Run in-depth exploit verification',
      'Security Operations',
      'high',
      'lead-marcus',
      { dependsOn: [prereqTask.id] }
    );

    // Run tool that times out on unreachable endpoint
    const failedExec = await toolService.executeTool({
      employeeId: secSpecialist.profile.id,
      toolName: 'http_probe',
      toolParams: {
        target: 'https://nonexistent-unreachable-domain-xyz.corp',
        timeoutMs: 80
      },
      taskId: prereqTask.id
    });

    // Verification 1: Execution reports honest failure, NOT simulated 200 OK!
    assert.equal(failedExec.success, false, 'Failed tool execution must not report success');
    assert.ok(failedExec.error && failedExec.error.length > 0);

    // Verification 2: Evidence on prerequisite task records FAILED
    const updatedPrereq = taskBoard.getTask(prereqTask.id)!;
    assert.ok(updatedPrereq.evidenceRefs.some(ref => ref.includes('FAILED')));
    assert.ok(updatedPrereq.blockReason?.includes('failed'));

    // Verification 3: Downstream task remains blocked
    const depCheck = taskBoard.checkDependencies(downstreamTask.id);
    assert.equal(depCheck.satisfied, false);
    assert.ok(depCheck.reasons[0].includes('must be completed'));

    // Attempting to advance downstream task forces it to blocked state
    const advancedDownstream = taskBoard.updateStatus(downstreamTask.id, 'in_progress');
    assert.equal(advancedDownstream.status, 'blocked');
    assert.ok(advancedDownstream.blockReason?.includes('blocked by prerequisites'));
  });

  await t.test('Workflow D: Pending authorization strictly prevents active security testing', async () => {
    const org = new OrgChart(bus);
    const taskBoard = new TaskBoard(bus);
    const engagements = new EngagementService(org, bus);
    const toolService = new ToolExecutionService(org, engagements, taskBoard, bus);
    const specialist = org.getAgent('lead-marcus')!;

    const eng = engagements.createEngagement({
      name: 'Unconfirmed Client API Scan',
      clientName: 'Pending Client Inc',
      targets: ['api.pendingclient.corp']
    });

    assert.equal(eng.status, 'pending_authorization');
    assert.equal(eng.scope.activeTestingAuthorized, false);

    // Active tool (port_scan) is rejected
    await assert.rejects(
      async () => {
        await toolService.executeTool({
          employeeId: specialist.profile.id,
          toolName: 'port_scan',
          toolParams: { host: 'api.pendingclient.corp' },
          engagementId: eng.id
        });
      },
      /Active testing is not authorized/
    );

    // After Boss authorizes with activeTestingApproved = true
    engagements.authorizeEngagement({
      engagementId: eng.id,
      approverId: 'mgr-ava',
      scopeApproved: true,
      activeTestingApproved: true,
      decision: 'authorized'
    });

    const check = engagements.checkTargetScope(eng.id, 'api.pendingclient.corp', true);
    assert.equal(check.allowed, true);
  });

  await t.test('Workflow E: Server restart recovery restores real state without fabricating completed work', async () => {
    // Stage initial persistent state
    const org = new OrgChart(bus);
    const taskBoard = new TaskBoard(bus);
    const engagements = new EngagementService(org, bus);
    const toolService = new ToolExecutionService(org, engagements, taskBoard, bus);
    const findingsService = new FindingsService(org, engagements, bus);

    const eng = engagements.createEngagement({
      name: 'Restart Integrity Test Engagement',
      clientName: 'Persistence Corp',
      targets: ['persistence.corp']
    });

    const task = taskBoard.createTask(
      'Audit Subnet Configuration',
      'Inspect public subnets',
      'Security Operations',
      'urgent',
      'mgr-ava',
      { engagementId: eng.id }
    );
    taskBoard.updateStatus(task.id, 'in_progress', 'Started analysis');

    const exec = await toolService.executeTool({
      employeeId: 'lead-marcus',
      toolName: 'dns_recon',
      toolParams: { domain: 'persistence.corp', allowInternalTestFixtures: true },
      engagementId: eng.id,
      taskId: task.id
    });

    const finding = findingsService.createFinding({
      engagementId: eng.id,
      taskId: task.id,
      title: 'DNS Zone Transfer Allowed',
      cwe: 'CWE-200',
      severity: 'high',
      cvssScore: 7.2,
      affectedAsset: 'persistence.corp',
      evidenceRef: `evidence://${exec.id}`,
      proofOfConcept: 'dig axfr @ns1.persistence.corp persistence.corp',
      description: 'AXFR request succeeded on public nameserver.',
      remediation: 'Restrict zone transfer requests to trusted secondary nameservers.',
      authorId: 'lead-marcus'
    });

    // SIMULATE APPLICATION RESTART: Create fresh instances loading from disk
    const reloadedOrg = new OrgChart(bus);
    const reloadedTaskBoard = new TaskBoard(bus);
    const reloadedEngagements = new EngagementService(reloadedOrg, bus);
    const reloadedToolService = new ToolExecutionService(reloadedOrg, reloadedEngagements, reloadedTaskBoard, bus);
    const reloadedFindings = new FindingsService(reloadedOrg, reloadedEngagements, bus);

    // Verify Engagement survived with exact status
    const recoveredEng = reloadedEngagements.getEngagement(eng.id);
    assert.ok(recoveredEng);
    assert.equal(recoveredEng.name, 'Restart Integrity Test Engagement');
    assert.equal(recoveredEng.status, 'pending_authorization');

    // Verify Task survived in in_progress state (did NOT fabricate completed status!)
    const recoveredTask = reloadedTaskBoard.getTask(task.id);
    assert.ok(recoveredTask);
    assert.equal(recoveredTask.status, 'in_progress');
    assert.ok(recoveredTask.evidenceRefs.some(ref => ref.includes(`evidence://${exec.id}`)));

    // Verify Tool Execution record recovered exactly
    const recoveredExec = reloadedToolService.getExecution(exec.id);
    assert.ok(recoveredExec);
    assert.equal(recoveredExec.employeeId, 'lead-marcus');
    assert.equal(recoveredExec.toolName, 'dns_recon');

    // Verify Finding survived with exact status and CVSS
    const recoveredFinding = reloadedFindings.getFinding(finding.id);
    assert.ok(recoveredFinding);
    assert.equal(recoveredFinding.reviewStatus, 'draft');
    assert.equal(recoveredFinding.cvssScore, 7.2);
  });

  await t.test('Workflow F: Ava conversational orchestration & provider health feedback', async () => {
    const engine = new OfficeEngine();
    engine.stopAutonomousSocialLoop();

    const manager = engine.getOrgChart().getManager()!;
    assert.ok(manager);

    const state = engine.getCompanyStateService().getExecutiveState();

    // 1. Incomplete user request asks for missing scope
    const responseMissingScope = await manager.interactWithBoss('Please start a security penetration test right now', state);
    assert.ok(
      responseMissingScope.speech.toLowerCase().includes('scope') || responseMissingScope.speech.toLowerCase().includes('target'),
      `Ava must ask for missing scope: "${responseMissingScope.speech}"`
    );

    // 2. Clear provider health checks
    const geminiHealth = await ProviderFactory.getHealth('gemini-3.8-flash');
    assert.ok(['available', 'unconfigured'].includes(geminiHealth.status));
    assert.ok(geminiHealth.message.length > 0);

    const claudeHealth = await ProviderFactory.getHealth('claude-3-opus');
    assert.ok(['available', 'unconfigured'].includes(claudeHealth.status));

    const gptHealth = await ProviderFactory.getHealth('gpt-4o-mini');
    assert.ok(['available', 'unconfigured'].includes(gptHealth.status));

    // 3. Manager Action Execution for Authorizing Engagement
    const testEng = engine.getEngagements().createEngagement({
      name: 'Ava Orchestrated Pentest',
      clientName: 'Target Corp',
      targets: ['target.corp']
    });

    const actionResult = await engine.executeManagerAction({
      type: 'authorize_engagement' as any,
      parameters: {
        engagementId: testEng.id,
        activeTestingApproved: true
      }
    });

    assert.ok(actionResult.includes('authorized'));
    const updatedTestEng = engine.getEngagements().getEngagement(testEng.id)!;
    assert.equal(updatedTestEng.status, 'authorized');
    assert.equal(updatedTestEng.scope.activeTestingAuthorized, true);
  });
});
