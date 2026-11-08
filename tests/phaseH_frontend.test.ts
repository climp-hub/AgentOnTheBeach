import './helpers/testEnvironment'; // M0 WS-6: must stay the first import (live-data guard + isolated AGENT_DATA_DIR)
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'fs';
import path from 'path';
import { OfficeEngine } from '../src/core/OfficeEngine';
import { createServer } from '../src/server/server';

test('Phase H: Frontend UI Integration & Cybersecurity Firm Experience', async (t) => {
  const indexPath = path.resolve(process.cwd(), 'public/index.html');
  assert.ok(fs.existsSync(indexPath), 'public/index.html must exist');
  const indexHtml = fs.readFileSync(indexPath, 'utf-8');

  await t.test('1. public/index.html contains cybersecurity navbar controls and live proposals badge', () => {
    assert.match(indexHtml, /openEngagementsModal\(\)/, 'Must have Engagements button in nav');
    assert.match(indexHtml, /openProposalsModal\(\)/, 'Must have Proposals button in nav');
    assert.match(indexHtml, /openEngagementIntakeModal\(\)/, 'Must have Scope Intake button in nav');
    assert.match(indexHtml, /id="proposals-badge"/, 'Must have proposals-badge element');
  });

  await t.test('2. public/index.html contains all 4 cybersecurity modals', () => {
    assert.match(indexHtml, /id="intake-modal"/, 'Must contain intake-modal');
    assert.match(indexHtml, /id="engagements-modal"/, 'Must contain engagements-modal');
    assert.match(indexHtml, /id="proposals-modal"/, 'Must contain proposals-modal');
    assert.match(indexHtml, /id="deliverable-modal"/, 'Must contain deliverable-modal');
  });

  await t.test('3. public/index.html contains cybersecurity controller functions and live hooks', () => {
    assert.match(indexHtml, /function openEngagementIntakeModal/, 'Must define openEngagementIntakeModal');
    assert.match(indexHtml, /function submitEngagementIntake/, 'Must define submitEngagementIntake');
    assert.match(indexHtml, /function openEngagementsModal/, 'Must define openEngagementsModal');
    assert.match(indexHtml, /function loadEngagementsList/, 'Must define loadEngagementsList');
    assert.match(indexHtml, /function openProposalsModal/, 'Must define openProposalsModal');
    assert.match(indexHtml, /function loadProposalsData/, 'Must define loadProposalsData');
    assert.match(indexHtml, /function viewDeliverableReport/, 'Must define viewDeliverableReport');
    assert.match(indexHtml, /function updateProposalsBadge/, 'Must define updateProposalsBadge');
    assert.match(indexHtml, /function initCybersecurityFirm/, 'Must define initCybersecurityFirm');
  });

  await t.test('4. Task Inspector modal displays linked engagement, dependencies, and attributable tool evidence', () => {
    assert.match(indexHtml, /task\.engagementId/, 'Task inspector must inspect linked engagement');
    assert.match(indexHtml, /task\.dependencies/, 'Task inspector must inspect upstream dependencies');
    assert.match(indexHtml, /task\.toolExecutions/, 'Task inspector must inspect attributable tool evidence');
  });

  await t.test('5. Ava Executive Manager overlay includes Engagements and Proposals telemetry', () => {
    assert.match(indexHtml, /id="mvo-stat-engagements"/, 'Ava overlay must have engagements stat');
    assert.match(indexHtml, /id="mvo-stat-proposals"/, 'Ava overlay must have proposals stat');
    assert.match(indexHtml, /Security Engagements/, 'Ava overlay must have quick prompt chip for engagements');
  });

  await t.test('6. Server serves public/index.html and API endpoints supporting UI workflow', async () => {
    const engine = new OfficeEngine();
    const { server } = createServer(engine);
    await new Promise<void>((resolve) => server.listen(0, () => resolve()));
    const port = (server.address() as any).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
      // 1. Static HTML serves 200
      const htmlRes = await fetch(`${baseUrl}/`);
      assert.strictEqual(htmlRes.status, 200);
      const htmlText = await htmlRes.text();
      assert.ok(htmlText.includes('Agent Office on the Beach'));

      // 2. GET /api/proposals returns 200
      const propRes = await fetch(`${baseUrl}/api/proposals`);
      assert.strictEqual(propRes.status, 200);
      const propData = await propRes.json();
      assert.strictEqual(propData.success, true);
      assert.ok(Array.isArray(propData.pendingApprovals));

      // 3. GET /api/engagements returns 200
      const engRes = await fetch(`${baseUrl}/api/engagements`);
      assert.strictEqual(engRes.status, 200);
      const engData = await engRes.json();
      assert.strictEqual(engData.success, true);
      assert.ok(Array.isArray(engData.engagements));

      // 4. GET /api/company/state returns 200
      const stateRes = await fetch(`${baseUrl}/api/company/state`);
      assert.strictEqual(stateRes.status, 200);
      const stateData = await stateRes.json();
      assert.strictEqual(stateData.success, true);
      assert.ok(stateData.state.engagementsSummary);
    } finally {
      server.close();
    }
  });
});
