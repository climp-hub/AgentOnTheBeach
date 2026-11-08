import './helpers/testEnvironment'; // M0 WS-6: must stay the first import (live-data guard + isolated AGENT_DATA_DIR)
import { PersistenceConfig } from '../src/core/PersistenceConfig';
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'events';
import fs from 'fs';
import path from 'path';
import { OrgChart } from '../src/core/OrgChart';
import { EngagementService } from '../src/core/EngagementService';
import { ScopeValidator } from '../src/core/ScopeValidator';
import { EngagementPersistence } from '../src/core/EngagementPersistence';

test('Phase C: Formal Engagement Work Intake & Scope Authorization', async (t) => {
  const bus = new EventEmitter();
  const testEngFile = PersistenceConfig.getFilePath('engagements.json'); // isolated test store (M0 WS-6), not live data/

  await t.test('1. Work intake creates engagement with formal scope, default passive status', () => {
    const org = new OrgChart(bus);
    const service = new EngagementService(org, bus);

    const eng = service.createEngagement({
      name: 'Acme Fintech Authorized API Pentest',
      description: 'Comprehensive OAuth2 authentication and GraphQL endpoint assessment.',
      workType: 'web_api_assessment',
      clientName: 'Acme Fintech Corp',
      clientContact: 'ciso@acmefintech.com',
      targets: ['https://api.acmefintech.com', 'auth.acmefintech.com'],
      exclusions: ['https://api.acmefintech.com/v1/payments/live-charge', 'billing.acmefintech.com'],
      priority: 'high'
    });

    assert.ok(eng.id.startsWith('eng-'));
    assert.equal(eng.status, 'pending_authorization', 'Must require authorization before execution');
    assert.equal(eng.scope.activeTestingAuthorized, false, 'Must default to passive until authorized');
    assert.equal(eng.assignedDepartment, 'Security Operations', 'Web/API pentest must route to Security Operations');
    assert.equal(eng.scope.targets.length, 2);
    assert.equal(eng.scope.exclusions.length, 2);
    assert.ok(fs.existsSync(testEngFile), 'engagements.json must exist in the isolated test store');
  });

  await t.test('2. Backend ScopeValidator strictly enforces approved targets, exclusions, and active testing flags', () => {
    const scope = {
      targets: ['acmefintech.com', 'api.acmefintech.com'],
      exclusions: ['billing.acmefintech.com', '/v1/live-charge'],
      activeTestingAuthorized: false
    };

    // Passive scan on in-scope target
    const res1 = ScopeValidator.validate('https://api.acmefintech.com/v1/users', scope, false);
    assert.equal(res1.allowed, true);

    // Active scan attempted without authorization
    const res2 = ScopeValidator.validate('https://api.acmefintech.com/v1/users', scope, true);
    assert.equal(res2.allowed, false);
    assert.ok(res2.reason.includes('Active testing is not authorized'));

    // In-scope target under excluded subdomain
    const res3 = ScopeValidator.validate('https://billing.acmefintech.com/receipts', scope, false);
    assert.equal(res3.allowed, false);
    assert.ok(res3.reason.includes('excluded scope'));

    // Completely out of scope target
    const res4 = ScopeValidator.validate('https://unauthorized-victim.org', scope, false);
    assert.equal(res4.allowed, false);
    assert.ok(res4.reason.includes('not listed in approved scope'));
  });

  await t.test('3. Executive authorization workflow records approvals and activates active testing mode', () => {
    const org = new OrgChart(bus);
    const service = new EngagementService(org, bus);

    const eng = service.createEngagement({
      name: 'CyberShield Banking Mobile API Review',
      description: 'Zero-trust API authorization pentest.',
      clientName: 'CyberShield Banking',
      targets: ['api.cybershield.bank']
    });

    // Worker agent cannot authorize engagements
    assert.throws(() => {
      service.authorizeEngagement({
        engagementId: eng.id,
        approverId: 'qa-chloe',
        scopeApproved: true,
        activeTestingApproved: true,
        decision: 'authorized'
      });
    }, /does not have executive permissions/);

    // Boss or Executive Manager authorizes engagement
    const authorized = service.authorizeEngagement({
      engagementId: eng.id,
      approverId: 'mgr-ava',
      scopeApproved: true,
      activeTestingApproved: true,
      decision: 'authorized',
      notes: 'Client authorization and testing window signed off by CISO.'
    });

    assert.equal(authorized.status, 'authorized');
    assert.equal(authorized.scope.activeTestingAuthorized, true);
    assert.equal(authorized.approvals.length, 1);
    assert.equal(authorized.approvals[0].decision, 'authorized');

    // Now active testing scope check succeeds
    const check = service.checkTargetScope(eng.id, 'https://api.cybershield.bank/v2/accounts', true);
    assert.equal(check.allowed, true);
  });

  await t.test('4. Assigns Department Project Lead to coordinate engagement', () => {
    const org = new OrgChart(bus);
    const service = new EngagementService(org, bus);

    const eng = service.createEngagement({
      name: 'IoT Gateway Firmware Reverse Engineering',
      description: 'Binary analysis of client supplied IoT hub firmware image.',
      workType: 'malware_analysis',
      clientName: 'SecureIoT Labs',
      targets: ['firmware_sample_v2.bin']
    });

    const updated = service.assignProjectLead(eng.id, 'lead-marcus');
    assert.equal(updated.projectLeadId, 'lead-marcus');
  });

  await t.test('5. URL submitted by Boss creates a formal Engagement through intake pipeline', () => {
    const org = new OrgChart(bus);
    const service = new EngagementService(org, bus);

    const targetUrl = 'https://target-portal.alpha-defense.com';
    const bossEngagement = service.createEngagement({
      name: `External Assessment for ${targetUrl}`,
      description: `Initiated by Boss directive for authorized target ${targetUrl}`,
      workType: 'web_api_assessment',
      clientName: 'Alpha Defense Client',
      targets: [targetUrl],
      priority: 'urgent',
      createdBy: 'boss-user'
    });

    assert.ok(bossEngagement.id.startsWith('eng-'));
    assert.equal(bossEngagement.scope.targets[0], 'target-portal.alpha-defense.com');
    assert.equal(bossEngagement.status, 'pending_authorization');
  });

  await t.test('6. Persistence: Engagements, scopes, and approvals survive reload', () => {
    const onDisk = EngagementPersistence.load();
    assert.ok(onDisk.engagements.length >= 2, 'Engagements must be saved in data/engagements.json');

    const org = new OrgChart(bus);
    const service = new EngagementService(org, bus);
    const all = service.getEngagements();
    assert.ok(all.length >= 2);
    const fintech = all.find(e => e.clientName === 'Acme Fintech Corp');
    assert.ok(fintech);
    assert.equal(fintech?.scope.targets[0], 'api.acmefintech.com');
  });
});
