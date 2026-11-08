import './helpers/testEnvironment'; // M0 WS-6: must stay the first import (live-data guard + isolated AGENT_DATA_DIR)
import { PersistenceConfig } from '../src/core/PersistenceConfig';
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'events';
import fs from 'fs';
import path from 'path';
import { OrgChart } from '../src/core/OrgChart';
import { HRRecruitmentService } from '../src/core/HRRecruitmentService';
import { HRPersistence } from '../src/core/HRPersistence';

test('Phase B: HR & Dynamic Recruitment Workflow', async (t) => {
  const bus = new EventEmitter();
  const testHrFile = PersistenceConfig.getFilePath('hiring_records.json'); // isolated test store (M0 WS-6), not live data/

  await t.test('1. Creates hiring requisition with explicit role, skills, and justification', () => {
    const org = new OrgChart(bus);
    const hr = new HRRecruitmentService(org, bus);

    const req = hr.createHiringRequest({
      role: 'Senior API Security Specialist',
      department: 'Security Operations',
      level: 'WORKER',
      seniority: 'senior',
      requiredSkills: ['API Penetration Testing', 'GraphQL Security', 'OAuth2 Auditing'],
      justification: 'High volume of external authorized client API security assessments requires dedicated API specialist.',
      requestedBy: 'lead-marcus'
    });

    assert.ok(req.id.startsWith('req-'));
    assert.equal(req.role, 'Senior API Security Specialist');
    assert.equal(req.department, 'Security Operations');
    assert.equal(req.status, 'sourcing');
    assert.ok(fs.existsSync(testHrFile), 'hiring_records.json must exist');
  });

  await t.test('2. Sources candidate profile and prevents duplicate active hires', () => {
    const org = new OrgChart(bus);
    const hr = new HRRecruitmentService(org, bus);

    const req = hr.createHiringRequest({
      role: 'Reverse Engineer & Malware Analyst',
      department: 'Security Operations',
      requiredSkills: ['Ghidra', 'Binary Decompilation', 'Malware Analysis'],
      justification: 'Client submitted suspicious binary sample for forensic deconstruction.'
    });

    const candidate = hr.sourceCandidate(req.id, {
      name: 'Kai Nakamura',
      skills: ['Ghidra', 'IDA Pro', 'x86_64 Assembly', 'Binary Decompilation'],
      bio: 'Former senior malware researcher specializing in firmware and obfuscated binaries.',
      experienceYears: 7
    });

    assert.equal(candidate.name, 'Kai Nakamura');
    assert.equal(candidate.hiringRequestId, req.id);
    assert.equal(candidate.status, 'candidate');

    // Attempt duplicate name with existing active employee (e.g., Ava Stone)
    assert.throws(() => {
      hr.sourceCandidate(req.id, { name: 'Ava Stone' });
    }, /conflicts with active employee/);
  });

  await t.test('3. Evaluates candidate against explicit technical and security criteria', () => {
    const org = new OrgChart(bus);
    const hr = new HRRecruitmentService(org, bus);

    const req = hr.createHiringRequest({
      role: 'Web Application Pentester',
      department: 'Security Operations',
      requiredSkills: ['Burp Suite', 'SSRF', 'IDOR', 'CSRF'],
      justification: 'Upcoming client engagement requires Web pentest specialist.'
    });

    const candidate = hr.sourceCandidate(req.id, {
      name: 'Sora Tanaka',
      skills: ['Burp Suite Pro', 'SSRF', 'IDOR Exploitation', 'Auth Bypass']
    });

    const evaluation = hr.evaluateCandidate({
      candidateId: candidate.id,
      evaluatorId: 'lead-marcus',
      evaluatorName: 'Marcus Brody',
      evaluatorRole: 'LEAD',
      criteria: {
        technicalProficiency: 9,
        securityRigor: 9,
        collaboration: 8,
        adaptability: 8
      },
      notes: 'Demonstrated superior depth in multi-step IDOR exploitation and clean proof-of-concept synthesis.',
      verdict: 'recommend'
    });

    assert.ok(evaluation.score >= 80);
    assert.equal(evaluation.verdict, 'recommend');
    assert.equal(candidate.status, 'evaluation');
    assert.equal(candidate.technicalRecommendation, 'strong_hire');

    // Requisition updated to pending_approval
    const updatedReq = hr.getHiringRequest(req.id);
    assert.equal(updatedReq?.status, 'pending_approval');
    assert.equal(updatedReq?.selectedCandidateId, candidate.id);
  });

  await t.test('4. Authorized approver accepts hire and enforces approval policy', () => {
    const org = new OrgChart(bus);
    const hr = new HRRecruitmentService(org, bus);

    const req = hr.createHiringRequest({
      role: 'Threat Intelligence Analyst',
      department: 'Research & Threat Intelligence',
      requiredSkills: ['Threat Modeling', 'ATT&CK Mapping'],
      justification: 'Threat feed expansion.'
    });

    const candidate = hr.sourceCandidate(req.id, { name: 'Nadia Vance' });
    hr.evaluateCandidate({
      candidateId: candidate.id,
      evaluatorId: 'lead-elena',
      evaluatorName: 'Dr. Elena Rostova',
      evaluatorRole: 'LEAD',
      criteria: { technicalProficiency: 8, securityRigor: 8, collaboration: 8, adaptability: 8 },
      notes: 'Strong analytical background in cyber-threat actor profiling.'
    });

    // Boss decides approval
    const decided = hr.decideApproval({
      hiringRequestId: req.id,
      candidateId: candidate.id,
      decision: 'approved',
      approverId: 'boss-user',
      notes: 'Approved. Proceed to workstation allocation and onboarding.'
    });

    assert.equal(decided.status, 'approved');
    assert.equal(decided.approverDecision, 'approved');
    assert.equal(candidate.status, 'approved');
  });

  await t.test('5. Hires candidate into OrgChart, allocates workstation, and manages onboarding', () => {
    const org = new OrgChart(bus);
    const hr = new HRRecruitmentService(org, bus);

    const req = hr.createHiringRequest({
      role: 'Cloud Security Pentester',
      department: 'Security Operations',
      requiredSkills: ['AWS Pentesting', 'IAM Escalation'],
      justification: 'Cloud assessments requested by client.'
    });

    const candidateName = `Rohan Mehta ${Date.now()}`;
    const candidate = hr.sourceCandidate(req.id, {
      name: candidateName,
      skills: ['AWS Pentesting', 'CloudTrail Auditing', 'Container Security']
    });

    hr.decideApproval({
      hiringRequestId: req.id,
      decision: 'approved',
      approverId: 'boss-user'
    });

    const { agent, onboarding } = hr.hireCandidate(candidate.id, {
      provider: 'gemini',
      model: 'gemini-3.8-flash'
    });

    assert.ok(agent, 'Agent must be instantiated');
    assert.equal(agent.profile.name, candidateName);
    assert.equal(agent.profile.department, 'Security Operations');
    assert.equal(agent.profile.lifecycleStatus, 'active');
    assert.ok(onboarding, 'Onboarding plan must be generated');
    assert.equal(onboarding.status, 'in_progress');
    assert.ok(onboarding.workstationAssigned.zone.includes('Security'));

    // Verify presence in OrgChart
    const inOrg = org.getAgent(agent.profile.id);
    assert.ok(inOrg, 'Newly hired agent must be retrievable from OrgChart');

    // Complete onboarding
    const completedPlan = hr.completeOnboarding(agent.profile.id);
    assert.equal(completedPlan.status, 'completed');
    assert.equal(inOrg.profile.availability, 'available');
  });

  await t.test('6. Persistence: Hiring requests, candidates, and onboarding survive reload', () => {
    const onDisk = HRPersistence.load();
    assert.ok(onDisk.requests.length >= 1, 'Requests must be stored in data/hiring_records.json');
    assert.ok(onDisk.candidates.length >= 1, 'Candidates must be stored in data/hiring_records.json');
    assert.ok(onDisk.onboardingPlans.length >= 1, 'Onboarding plans must be stored');

    // Create fresh instance and verify
    const org = new OrgChart(bus);
    const hr = new HRRecruitmentService(org, bus);
    const hired = hr.getCandidates().find(c => c.status === 'hired');
    assert.ok(hired, 'Hired candidate profile must survive restart');
    assert.equal(hired.status, 'hired');
  });
});
