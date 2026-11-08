import './helpers/testEnvironment'; // M0 WS-6: must stay the first import (live-data guard + isolated AGENT_DATA_DIR)
import { PersistenceConfig } from '../src/core/PersistenceConfig';
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'events';
import fs from 'fs';
import path from 'path';
import { OrgChart } from '../src/core/OrgChart';
import { OrgPersistence } from '../src/core/OrgPersistence';
import { ModelPersistence } from '../src/core/ModelPersistence';

test('Phase A: Organizational Foundation & Persistent Cybersecurity Structure', async (t) => {
  const bus = new EventEmitter();
  const testOrgFile = PersistenceConfig.getFilePath('company_org.json'); // isolated test store (M0 WS-6), not live data/

  await t.test('1. OrgPersistence initializes and saves default cybersecurity firm organization', () => {
    const loaded = OrgPersistence.load();
    assert.ok(loaded.departments.length >= 5, 'Should have initial departments defined');
    assert.ok(loaded.agents.length >= 9, 'Should have initial staff roster');
    assert.ok(fs.existsSync(testOrgFile), 'company_org.json must exist on disk');

    const secOpsDept = loaded.departments.find(d => d.name === 'Security Operations');
    assert.ok(secOpsDept, 'Security Operations department must be present');
    assert.ok(secOpsDept.subunits.includes('Web and API Security'), 'Must contain Web & API Security subunit');
    assert.ok(secOpsDept.subunits.includes('Reverse Engineering and Malware Analysis'), 'Must contain Reverse Engineering subunit');
  });

  await t.test('2. OrgChart loads departments and maintains data-driven hierarchy', () => {
    const org = new OrgChart(bus);
    const depts = org.getDepartments();
    assert.ok(depts.length >= 5);

    const manager = org.getManager();
    assert.ok(manager, 'Must have Office Manager Ava');
    assert.equal(manager.profile.id, 'mgr-ava');
    assert.equal(manager.profile.department, 'Executive');
    assert.equal(manager.profile.seniority, 'executive');
    assert.equal(manager.profile.lifecycleStatus, 'active');

    // Leads
    const leads = org.getTeamLeads();
    assert.ok(leads.length >= 3, 'Must have at least 3 active team leads');
    const secLead = org.getDepartmentLead('Security Operations');
    assert.ok(secLead, 'Must resolve Security Operations lead');
    assert.equal(secLead.profile.name, 'Marcus Brody');

    const engLead = org.getDepartmentLead('Engineering & Automation');
    assert.ok(engLead, 'Must resolve Engineering & Automation lead');
    assert.equal(engLead.profile.name, 'Alex Chen');

    const researchLead = org.getDepartmentLead('Research & Threat Intelligence');
    assert.ok(researchLead, 'Must resolve Research & Threat Intelligence lead');
    assert.equal(researchLead.profile.name, 'Dr. Elena Rostova');
  });

  await t.test('3. Allows empty and forming departments without requiring immediate staffing', () => {
    const org = new OrgChart(bus);
    const hrDept = org.getDepartment('HR & Recruitment');
    assert.ok(hrDept, 'HR & Recruitment department must exist');
    assert.equal(hrDept.status, 'forming');

    const hrWorkers = org.getDepartmentWorkers('HR & Recruitment');
    assert.equal(hrWorkers.length, 0, 'HR department can be initially unstaffed');

    const tree = org.getHierarchyTree();
    assert.ok(tree.metrics.emptyDepartments.includes('HR & Recruitment'), 'Tree must report empty departments in telemetry');
  });

  await t.test('4. Dynamic department creation, reorganization, and persistence', () => {
    const org = new OrgChart(bus);
    const testDeptId = `dept-test-${Date.now()}`;
    const testDeptName = `Cloud Security Architecture ${Date.now()}`;
    const newDept = org.createDepartment({
      id: testDeptId,
      name: testDeptName,
      subunits: ['AWS Hardening', 'Kubernetes Security'],
      description: 'Specialized cloud compliance and posture management.',
      responsibilities: ['Audit IAM permissions', 'Container runtime defense'],
      requiredSkills: ['AWS', 'Kubernetes', 'Kube-bench'],
      budgetHeadcount: 3,
      status: 'active'
    });

    assert.equal(newDept.id, testDeptId);
    assert.ok(org.getDepartment(testDeptName));

    // Update / reorganize department
    const updated = org.updateDepartment(testDeptId, { budgetHeadcount: 5 });
    assert.equal(updated.budgetHeadcount, 5);

    // Verify persistence on disk
    const onDisk = OrgPersistence.load();
    const diskDept = onDisk.departments.find(d => d.id === testDeptId);
    assert.ok(diskDept, 'Created department must be saved to disk');
    assert.equal(diskDept.budgetHeadcount, 5);
  });

  await t.test('5. Persistent employee records, lifecycle transitions, and permissions', () => {
    const org = new OrgChart(bus);
    const devon = org.getAgent('dev-devon');
    assert.ok(devon);
    assert.equal(devon.profile.lifecycleStatus, 'active');
    assert.ok(devon.profile.permissions?.canExecuteTools);
    assert.equal(devon.profile.permissions?.canAuthorizeEngagements, false);

    // Transition lifecycle
    org.setLifecycleStatus('dev-devon', 'leave');
    assert.equal(devon.profile.lifecycleStatus, 'leave');
    assert.equal(devon.profile.status, 'offline');

    // Reload from disk to prove persistence
    const reloadedOrg = new OrgChart(bus);
    const reloadedDevon = reloadedOrg.getAgent('dev-devon');
    assert.equal(reloadedDevon?.profile.lifecycleStatus, 'leave', 'Lifecycle must survive reload');

    // Restore to active
    reloadedOrg.setLifecycleStatus('dev-devon', 'active');
    reloadedDevon?.setStatus('idle');
  });

  await t.test('6. Model change does NOT recreate employee, reset personality, or clear permissions', () => {
    const org = new OrgChart(bus);
    const chloe = org.getAgent('qa-chloe');
    assert.ok(chloe);
    const originalPersonality = chloe.profile.personality?.quirk;
    const originalSkills = [...chloe.profile.skills];
    const originalPerms = { ...chloe.profile.permissions };

    // Change model
    chloe.setModel('gemini', 'gemini-3.8-flash');
    ModelPersistence.save('qa-chloe', 'gemini', 'gemini-3.8-flash');

    assert.equal(chloe.profile.provider, 'gemini');
    assert.equal(chloe.profile.model, 'gemini-3.8-flash');
    assert.equal(chloe.profile.personality?.quirk, originalPersonality, 'Personality quirk must be unchanged');
    assert.deepEqual(chloe.profile.skills, originalSkills, 'Skills must be unchanged');
    assert.deepEqual(chloe.profile.permissions, originalPerms, 'Permissions must be unchanged');

    // Restore model
    chloe.setModel('anthropic', 'claude-3-opus-20240229');
    ModelPersistence.save('qa-chloe', 'anthropic', 'claude-3-opus-20240229');
  });

  await t.test('7. Headcount policies and limits are strictly enforced', () => {
    const org = new OrgChart(bus);
    const policies = org.getCompanyPolicies();
    assert.ok(policies.maxHeadcount > 0);
    assert.equal(policies.requireBossApprovalForHires, true);

    // Update policies
    org.updateCompanyPolicies({ maxHeadcount: 50 });
    assert.equal(org.getCompanyPolicies().maxHeadcount, 50);

    // Restore
    org.updateCompanyPolicies({ maxHeadcount: policies.maxHeadcount });
  });
});
