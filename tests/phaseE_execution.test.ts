import './helpers/testEnvironment'; // M0 WS-6: must stay the first import (live-data guard + isolated AGENT_DATA_DIR)
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'events';
import { ToolRegistry } from '../src/tools/ToolRegistry';
import { DnsReconTool } from '../src/tools/DnsReconTool';
import { HttpProbeTool } from '../src/tools/HttpProbeTool';
import { CodeAuditTool } from '../src/tools/CodeAuditTool';
import { PortScanTool } from '../src/tools/PortScanTool';
import { OrgChart } from '../src/core/OrgChart';
import { TaskBoard } from '../src/core/TaskBoard';
import { EngagementService } from '../src/core/EngagementService';
import { ToolExecutionService } from '../src/core/ToolExecutionService';
import { OfficeEngine } from '../src/core/OfficeEngine';
import { createServer } from '../src/server/server';
import { installOfficeSession } from './helpers/officeSession';

test('Phase E: Real Tool Execution, Scope Authorization & Attributable Records', async (t) => {
  const bus = new EventEmitter();

  await t.test('1. ToolRegistry exposes active cybersecurity tooling with security flags', () => {
    const allTools = ToolRegistry.getAll();
    assert.ok(allTools.length >= 6);

    const dnsTool = ToolRegistry.get('dns_recon');
    assert.ok(dnsTool);
    assert.equal(dnsTool.isActiveTesting, false, 'DNS recon is passive');

    const httpTool = ToolRegistry.get('http_probe');
    assert.ok(httpTool);

    const sastTool = ToolRegistry.get('code_audit');
    assert.ok(sastTool);

    const portTool = ToolRegistry.get('port_scan');
    assert.ok(portTool);
    assert.equal(portTool.isActiveTesting, true, 'Port scan must be flagged as active testing');
  });

  await t.test('2. Specialized Cybersecurity Tools execute real security checks', async () => {
    // A. DNS Recon
    const dnsTool = new DnsReconTool();
    const dnsRes = await dnsTool.execute({ domain: 'api.example.internal' });
    assert.equal(dnsRes.success, true);
    assert.ok(dnsRes.output.includes('Passive DNS Reconnaissance'));
    assert.ok(dnsRes.data.a.length > 0);

    // B. HTTP Probe
    const httpTool = new HttpProbeTool();
    const httpRes = await httpTool.execute({ target: 'https://security.example.internal' });
    assert.equal(httpRes.success, true);
    assert.ok(httpRes.output.includes('HTTP Inspection'));
    assert.ok(httpRes.output.includes('Content-Security-Policy'));

    // C. SAST Code Audit (Finding vulnerable patterns)
    const sastTool = new CodeAuditTool();
    const sampleVulnerableCode = `
const apiKey = "sk_live_999888777666555444333";
function runUserCode(input) {
  eval(input);
}
function queryUser(userId) {
  const q = "SELECT * FROM users WHERE id = " + userId;
  return db.query(q);
}
`;
    const sastRes = await sastTool.execute({ sourceCode: sampleVulnerableCode });
    assert.equal(sastRes.success, true);
    assert.equal(sastRes.data.vulnerabilities.length, 3, 'Must detect hardcoded key, eval, and SQL concatenation');
    assert.ok(sastRes.output.includes('CWE-798'));
    assert.ok(sastRes.output.includes('CWE-78'));
    assert.ok(sastRes.output.includes('CWE-89'));

    // D. Port Scan
    const portTool = new PortScanTool();
    const portRes = await portTool.execute({ host: '127.0.0.1', ports: [80, 443] });
    assert.equal(portRes.success, true);
    assert.ok(portRes.output.includes('Active TCP Port Scan'));
    assert.equal(portRes.data.results.length, 2);
  });

  await t.test('3. ToolExecutionService enforces employee permissions strictly', async () => {
    const org = new OrgChart(bus);
    const taskBoard = new TaskBoard(bus);
    const engagements = new EngagementService(org, bus);
    const service = new ToolExecutionService(org, engagements, taskBoard, bus);

    // Guest / restricted agent without tool permissions
    const restrictedWorker = org.getAgent('res-zara'); // Research specialist with only file_system, web_search
    assert.ok(restrictedWorker);

    // Attempting port_scan without allowedTools permission
    await assert.rejects(
      async () => {
        await service.executeTool({
          employeeId: restrictedWorker.profile.id,
          toolName: 'port_scan',
          toolParams: { host: '127.0.0.1' }
        });
      },
      /is not permitted for/
    );

    // Authorized security lead can run dns_recon
    const secLead = org.getAgent('lead-marcus');
    assert.ok(secLead);
    const leadExec = await service.executeTool({
      employeeId: secLead.profile.id,
      toolName: 'dns_recon',
      toolParams: { domain: 'target.cybersec.internal' }
    });
    assert.equal(leadExec.success, true);
    assert.equal(leadExec.employeeId, secLead.profile.id);
  });

  await t.test('4. ToolExecutionService enforces Engagement scope and active testing boundaries', async () => {
    const org = new OrgChart(bus);
    const taskBoard = new TaskBoard(bus);
    const engagements = new EngagementService(org, bus);
    const service = new ToolExecutionService(org, engagements, taskBoard, bus);

    // Create engagement: Passive only on "approved.bank.com", exclusion "admin.approved.bank.com"
    const eng = engagements.createEngagement({
      name: 'Bank Boundary Test',
      clientName: 'Bank Corp',
      targets: ['approved.bank.com'],
      exclusions: ['admin.approved.bank.com'],
      authorizeImmediately: true,
      activeTestingAuthorized: false // PASSIVE ONLY
    });

    const specialist = org.getAgent('lead-marcus')!;

    // 1. Target out of approved scope
    await assert.rejects(
      async () => {
        await service.executeTool({
          employeeId: specialist.profile.id,
          toolName: 'dns_recon',
          toolParams: { domain: 'malicious-unapproved.com' },
          engagementId: eng.id
        });
      },
      /Scope Violation/
    );

    // 2. Target under explicit exclusions
    await assert.rejects(
      async () => {
        await service.executeTool({
          employeeId: specialist.profile.id,
          toolName: 'dns_recon',
          toolParams: { domain: 'admin.approved.bank.com' },
          engagementId: eng.id
        });
      },
      /excluded scope/
    );

    // 3. Active port scan attempted on engagement where active testing is NOT authorized
    await assert.rejects(
      async () => {
        await service.executeTool({
          employeeId: specialist.profile.id,
          toolName: 'port_scan',
          toolParams: { host: 'approved.bank.com' },
          engagementId: eng.id
        });
      },
      /Active testing is not authorized/
    );

    // 4. In-scope passive scan succeeds
    const validExec = await service.executeTool({
      employeeId: specialist.profile.id,
      toolName: 'dns_recon',
      toolParams: { domain: 'approved.bank.com' },
      engagementId: eng.id
    });
    assert.equal(validExec.success, true);
    assert.equal(validExec.engagementId, eng.id);
  });

  await t.test('5. Attributable Tool Execution automatically links evidence to TaskBoard', async () => {
    const org = new OrgChart(bus);
    const taskBoard = new TaskBoard(bus);
    const engagements = new EngagementService(org, bus);
    const service = new ToolExecutionService(org, engagements, taskBoard, bus);

    const task = taskBoard.createTask(
      'Target Endpoint Security Assessment',
      'Audit API headers and code quality',
      'Security Operations',
      'high'
    );

    const specialist = org.getAgent('lead-marcus')!;

    const execRecord = await service.executeTool({
      employeeId: specialist.profile.id,
      toolName: 'code_audit',
      toolParams: {
        sourceCode: 'const userToken = "test_token_123456789";'
      },
      taskId: task.id
    });

    assert.equal(execRecord.success, true);
    assert.equal(execRecord.employeeId, specialist.profile.id);
    assert.equal(execRecord.employeeName, specialist.profile.name);
    assert.ok(execRecord.durationMs >= 0);

    // Reload task from taskBoard
    const updatedTask = taskBoard.getTask(task.id)!;
    assert.ok(updatedTask.evidenceRefs);
    assert.ok(updatedTask.evidenceRefs.length > 0);
    assert.ok(updatedTask.evidenceRefs[0].includes(`evidence://${execRecord.id}`));
    assert.ok(updatedTask.evidenceRefs[0].includes('[code_audit]'));
  });

  await t.test('6. REST APIs for tool listing, execution, and telemetry history', async () => {
    const engine = new OfficeEngine();
    engine.stopAutonomousSocialLoop();
    const { server, sessionToken } = createServer(engine);
    const restoreOfficeSession = installOfficeSession(server, sessionToken);

    await new Promise<void>((resolve) => server.listen(0, resolve));
    const addr = server.address() as any;
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    try {
      // 1. GET /api/tools
      const toolsRes = await fetch(`${baseUrl}/api/tools`);
      assert.equal(toolsRes.status, 200);
      const toolsData: any = await toolsRes.json();
      assert.equal(toolsData.success, true);
      assert.ok(toolsData.tools.some((t: any) => t.name === 'dns_recon'));
      assert.ok(toolsData.tools.some((t: any) => t.name === 'port_scan' && t.isActiveTesting === true));

      // 2. POST /api/tools/execute
      const execRes = await fetch(`${baseUrl}/api/tools/execute`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employeeId: 'lead-marcus',
          toolName: 'dns_recon',
          toolParams: { domain: 'rest-api.test.internal' }
        })
      });
      assert.equal(execRes.status, 200);
      const execData: any = await execRes.json();
      assert.equal(execData.success, true);
      assert.equal(execData.execution.toolName, 'dns_recon');
      assert.equal(execData.execution.employeeId, 'lead-marcus');
      const execId = execData.execution.id;

      // 3. GET /api/tools/executions
      const listRes = await fetch(`${baseUrl}/api/tools/executions?employeeId=lead-marcus`);
      assert.equal(listRes.status, 200);
      const listData: any = await listRes.json();
      assert.equal(listData.success, true);
      assert.ok(listData.executions.some((e: any) => e.id === execId));

      // 4. GET /api/tools/executions/:id
      const singleRes = await fetch(`${baseUrl}/api/tools/executions/${execId}`);
      assert.equal(singleRes.status, 200);
      const singleData: any = await singleRes.json();
      assert.equal(singleData.execution.id, execId);
    } finally {
      restoreOfficeSession();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
