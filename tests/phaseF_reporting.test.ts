import './helpers/testEnvironment'; // M0 WS-6: must stay the first import (live-data guard + isolated AGENT_DATA_DIR)
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'events';
import fs from 'fs';
import path from 'path';
import { OrgChart } from '../src/core/OrgChart';
import { EngagementService } from '../src/core/EngagementService';
import { FindingsService } from '../src/core/FindingsService';
import { OfficeEngine } from '../src/core/OfficeEngine';
import { createServer } from '../src/server/server';
import { installOfficeSession } from './helpers/officeSession';

test('Phase F: Independent Quality Assurance & Formal Reporting', async (t) => {
  const bus = new EventEmitter();

  await t.test('1. Creates draft security finding with CVSS, CWE, and scope validation', () => {
    const org = new OrgChart(bus);
    const engagements = new EngagementService(org, bus);
    const findings = new FindingsService(org, engagements, bus);

    const eng = engagements.createEngagement({
      name: `Fintech App Security Review ${Date.now()}`,
      clientName: 'Fintech Safe Corp',
      targets: ['api.fintechsafe.internal'],
      exclusions: ['admin.fintechsafe.internal'],
      authorizeImmediately: true
    });

    const specialist = org.getAgent('ops-mira') || org.getAgent('lead-marcus')!;

    // Case A: Affected asset is outside approved scope -> Rejected
    assert.throws(() => {
      findings.createFinding({
        engagementId: eng.id,
        title: 'Unauthenticated RCE on Rogue Server',
        cvssScore: 9.8,
        cwe: 'CWE-78',
        description: 'Command injection on unapproved server',
        affectedAsset: 'https://unauthorized-victim.org',
        evidenceRef: 'evidence://sample-1',
        proofOfConcept: 'curl https://unauthorized-victim.org/exec',
        remediation: 'Sanitize input',
        authorId: specialist.profile.id
      });
    }, /Scope Compliance Violation/);

    // Case B: Affected asset is in exclusions -> Rejected
    assert.throws(() => {
      findings.createFinding({
        engagementId: eng.id,
        title: 'Admin Token Leak',
        cvssScore: 7.5,
        cwe: 'CWE-798',
        description: 'Secret on excluded admin asset',
        affectedAsset: 'https://admin.fintechsafe.internal/config',
        evidenceRef: 'evidence://sample-2',
        proofOfConcept: 'GET /config',
        remediation: 'Protect config',
        authorId: specialist.profile.id
      });
    }, /Scope Compliance Violation/);

    // Case C: In-scope asset -> Draft finding created successfully
    const finding = findings.createFinding({
      engagementId: eng.id,
      title: 'Broken Object Level Authorization (BOLA) on Account Balance',
      cvssScore: 8.6,
      cwe: 'CWE-639',
      description: 'API endpoint does not verify user ownership before returning sensitive account balances.',
      affectedAsset: 'https://api.fintechsafe.internal/v1/accounts/123/balance',
      evidenceRef: 'evidence://exec-bola-01 [http_probe] - VERIFIED',
      proofOfConcept: 'GET /v1/accounts/999/balance with Bearer token of user 123 returns 200 OK with account details.',
      remediation: 'Enforce tenant-level authorization checks in object-relational mapping layer.',
      authorId: specialist.profile.id
    });

    assert.ok(finding.id.startsWith('find-'));
    assert.equal(finding.severity, 'high');
    assert.equal(finding.cvssScore, 8.6);
    assert.equal(finding.reviewStatus, 'draft');
    assert.equal(finding.authorId, specialist.profile.id);
  });

  await t.test('2. Independent QA constraint: Finding author CANNOT peer-review own finding', () => {
    const org = new OrgChart(bus);
    const engagements = new EngagementService(org, bus);
    const findings = new FindingsService(org, engagements, bus);

    const eng = engagements.createEngagement({
      name: `Healthcare API Review ${Date.now()}`,
      clientName: 'HealthTrust',
      targets: ['portal.healthtrust.internal'],
      authorizeImmediately: true
    });

    const author = org.getAgent('lead-marcus')!;

    const finding = findings.createFinding({
      engagementId: eng.id,
      title: 'Hardcoded Secret in Production Frontend',
      cvssScore: 9.1,
      cwe: 'CWE-798',
      description: 'AWS secret key leaked in bundle.js',
      affectedAsset: 'https://portal.healthtrust.internal/bundle.js',
      evidenceRef: 'evidence://exec-code-01 [code_audit] - VERIFIED',
      proofOfConcept: 'grep -r "AKIA" portal.healthtrust.internal/bundle.js',
      remediation: 'Revoke key and rotate via AWS Secrets Manager.',
      authorId: author.profile.id
    });

    // Author attempts to peer-review their own work -> Must throw Independent QA Violation!
    assert.throws(() => {
      findings.reviewFinding({
        findingId: finding.id,
        reviewerId: author.profile.id,
        decision: 'approved',
        feedback: 'Looks good to me (self review)'
      });
    }, /Independent QA Violation/);

    // Independent QA reviewer approves finding
    const independentReviewer = org.getAgent('mgr-ava') || org.getAgent('lead-alex')!;
    const reviewed = findings.reviewFinding({
      findingId: finding.id,
      reviewerId: independentReviewer.profile.id,
      decision: 'approved',
      feedback: 'Evidence verified against raw source code. Critical severity confirmed.'
    });

    assert.equal(reviewed.reviewStatus, 'approved');
    assert.equal(reviewed.reviewerId, independentReviewer.profile.id);
  });

  await t.test('3. Formal Deliverable Generation compiles evidence-backed report and signs off', async () => {
    const org = new OrgChart(bus);
    const engagements = new EngagementService(org, bus);
    const findings = new FindingsService(org, engagements, bus);

    const eng = engagements.createEngagement({
      name: `OmniBank Core Pentest ${Date.now()}`,
      clientName: 'OmniBank International',
      targets: ['https://core.omnibank.internal'],
      authorizeImmediately: true,
      activeTestingAuthorized: true
    });

    const author = org.getAgent('lead-marcus')!;
    const qaReviewer = org.getAgent('mgr-ava')!;

    // Create 2 findings
    const f1 = findings.createFinding({
      engagementId: eng.id,
      title: 'SQL Injection in Transaction History Filter',
      cvssScore: 9.8,
      cwe: 'CWE-89',
      description: 'Dynamic SQL query concatenation exposes entire transaction table.',
      affectedAsset: 'https://core.omnibank.internal/api/tx',
      evidenceRef: 'evidence://exec-sql-99 [code_audit] - VERIFIED',
      proofOfConcept: "GET /api/tx?status=active' OR '1'='1 returns all customer records.",
      remediation: 'Utilize parameterized queries.',
      authorId: author.profile.id
    });

    findings.reviewFinding({
      findingId: f1.id,
      reviewerId: qaReviewer.profile.id,
      decision: 'approved',
      feedback: 'Critical flaw validated.'
    });

    const reportResult = await findings.generateEngagementReport(eng.id, author.profile.id);

    assert.ok(reportResult.deliverableRef);
    assert.ok(fs.existsSync(reportResult.filePath), 'Deliverable file must exist on disk');
    assert.ok(reportResult.markdown.includes('CYBERSECURITY ASSESSMENT & PENETRATION TESTING REPORT'));
    assert.ok(reportResult.markdown.includes('OmniBank International'));
    assert.ok(reportResult.markdown.includes('CRITICAL'));
    assert.ok(reportResult.markdown.includes('CWE-89'));
    assert.ok(reportResult.markdown.includes('STRATEGIC REMEDIATION ROADMAP'));
    assert.ok(reportResult.markdown.includes('FORMAL GOVERNANCE & SIGNOFF CERTIFICATION'));

    // Check engagement status
    const updatedEng = engagements.getEngagement(eng.id)!;
    assert.equal(updatedEng.status, 'completed');
    assert.ok(updatedEng.deliverables.length > 0);
  });

  await t.test('4. REST APIs for findings management, peer review, and report generation', async () => {
    const engine = new OfficeEngine();
    engine.stopAutonomousSocialLoop();
    const { server, sessionToken } = createServer(engine);
    const restoreOfficeSession = installOfficeSession(server, sessionToken);

    await new Promise<void>((resolve) => server.listen(0, resolve));
    const addr = server.address() as any;
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    try {
      // 1. Create engagement
      const engRes = await fetch(`${baseUrl}/api/engagements`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: `CryptoVault API Assessment ${Date.now()}`,
          clientName: 'CryptoVault Inc',
          targets: ['https://vault.cryptovault.internal'],
          authorizeImmediately: true
        })
      });
      assert.equal(engRes.status, 201);
      const engData: any = await engRes.json();
      const engId = engData.engagement.id;

      // 2. POST /api/findings
      const findRes = await fetch(`${baseUrl}/api/findings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          engagementId: engId,
          title: 'JWT Token Weak Signature Algorithm',
          cvssScore: 7.4,
          cwe: 'CWE-347',
          description: 'JWT tokens accept alg: none in token header.',
          affectedAsset: 'https://vault.cryptovault.internal/auth',
          evidenceRef: 'evidence://exec-jwt-01 [http_probe] - VERIFIED',
          proofOfConcept: 'Supplying alg: none bypasses signature verification.',
          remediation: 'Strictly enforce RS256 algorithm.',
          authorId: 'lead-marcus'
        })
      });
      assert.equal(findRes.status, 201);
      const findData: any = await findRes.json();
      assert.equal(findData.success, true);
      const findingId = findData.finding.id;

      // 3. Author attempts self-review -> Rejected
      const selfReviewRes = await fetch(`${baseUrl}/api/findings/${findingId}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reviewerId: 'lead-marcus',
          decision: 'approved',
          feedback: 'Self approval'
        })
      });
      assert.equal(selfReviewRes.status, 400);

      // 4. Independent review -> Approved
      const qaReviewRes = await fetch(`${baseUrl}/api/findings/${findingId}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reviewerId: 'mgr-ava',
          decision: 'approved',
          feedback: 'Independent QA verified.'
        })
      });
      assert.equal(qaReviewRes.status, 200);

      // 5. POST /api/engagements/:id/report
      const reportRes = await fetch(`${baseUrl}/api/engagements/${engId}/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leadSignoffId: 'lead-marcus' })
      });
      assert.equal(reportRes.status, 200);
      const reportData: any = await reportRes.json();
      assert.equal(reportData.success, true);
      assert.ok(reportData.markdown.includes('CryptoVault Inc'));

      // 6. GET /api/engagements/:id/report
      const getReportRes = await fetch(`${baseUrl}/api/engagements/${engId}/report`);
      assert.equal(getReportRes.status, 200);
      const getReportData: any = await getReportRes.json();
      assert.ok(getReportData.markdown.includes('JWT Token Weak Signature Algorithm'));
    } finally {
      restoreOfficeSession();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
