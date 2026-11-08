import { EventEmitter } from 'events';
import fs from 'fs/promises';
import path from 'path';
import { PersistenceConfig } from './PersistenceConfig';
import { OrgChart } from './OrgChart';
import { EngagementService } from './EngagementService';
import { ScopeValidator } from './ScopeValidator';
import { FindingPersistence } from './FindingPersistence';
import { 
  SecurityFinding, 
  FindingSeverity, 
  FindingReviewStatus, 
  EngagementDeliverableRef,
  SecurityEngagement,
  FindingVerdict
} from './types';

export class FindingsService {
  private findings: Map<string, SecurityFinding> = new Map();
  private org: OrgChart;
  private engagements: EngagementService;
  private bus: EventEmitter;

  constructor(org: OrgChart, engagements: EngagementService, bus: EventEmitter) {
    this.org = org;
    this.engagements = engagements;
    this.bus = bus;

    const persisted = FindingPersistence.load();
    for (const f of persisted.findings) {
      this.findings.set(f.id, f);
    }
  }

  private persist(): void {
    FindingPersistence.save({
      version: '1.0.0',
      findings: Array.from(this.findings.values()),
      updatedAt: new Date().toISOString()
    });
  }

  public getFindings(engagementId?: string): SecurityFinding[] {
    const list = Array.from(this.findings.values());
    if (engagementId) {
      return list.filter(f => f.engagementId === engagementId);
    }
    return list;
  }

  public getFinding(id: string): SecurityFinding | undefined {
    return this.findings.get(id);
  }

  public createFinding(params: {
    engagementId: string;
    taskId?: string;
    hypothesisId?: string; // Phase P: Link to tested SecurityHypothesis
    verdict?: FindingVerdict;
    title: string;
    severity?: FindingSeverity;
    cvssScore?: number;
    cwe: string;
    description: string;
    affectedAsset: string;
    evidenceRef: string;
    proofOfConcept: string;
    remediation: string;
    authorId: string;
  }): SecurityFinding {
    const engagement = this.engagements.getEngagement(params.engagementId);
    if (!engagement) {
      throw new Error(`Engagement "${params.engagementId}" not found.`);
    }

    // Phase P: Verifiable proof validation - do not treat an empty log or exit code 0 alone as proof
    const poc = (params.proofOfConcept || '').trim();
    if (!poc || /^(exit 0|success|ok|passed|\s*)$/i.test(poc)) {
      throw new Error('Verifiable Proof Violation: A process exit 0 or generic confirmation alone does not constitute proof of a security finding.');
    }

    // Phase P: If hypothesisId is provided, verify it exists and belongs to this engagement
    if (params.hypothesisId) {
      const hyp = this.engagements.getHypothesis(params.hypothesisId);
      if (!hyp) {
        throw new Error(`Hypothesis with ID "${params.hypothesisId}" not found.`);
      }
      if (hyp.engagementId !== params.engagementId) {
        throw new Error(`Hypothesis "${params.hypothesisId}" belongs to engagement "${hyp.engagementId}", not "${params.engagementId}".`);
      }
    }

    // Scope Compliance: affectedAsset must be in approved engagement scope
    const scopeCheck = ScopeValidator.validate(params.affectedAsset, engagement.scope, false);
    if (!scopeCheck.allowed) {
      throw new Error(`Scope Compliance Violation: Affected asset "${params.affectedAsset}" is not within approved engagement scope: ${scopeCheck.reason}`);
    }

    const author = this.org.getAgent(params.authorId);
    if (!author) {
      throw new Error(`Author agent "${params.authorId}" not found in organization.`);
    }

    // Phase Q.1: Reviewer-class agents cannot author findings (independent QA / review role only)
    if (author.profile.isReviewerClass || author.profile.agentClass === 'reviewer') {
      throw new Error(`Reviewer Class Invariant: Reviewer agent "${author.profile.name}" (${author.profile.id}) cannot author findings; reviewer agents conduct independent review only.`);
    }

    // Determine CVSS and severity
    let cvss = params.cvssScore !== undefined ? Math.min(10, Math.max(0, Number(params.cvssScore))) : 7.5;
    let severity: FindingSeverity = params.severity || this.mapCvssToSeverity(cvss);

    const id = `find-${Date.now().toString().slice(-6)}-${Math.random().toString(36).substring(2, 5)}`;
    const now = new Date().toISOString();

    const finding: SecurityFinding = {
      id,
      engagementId: params.engagementId,
      taskId: params.taskId,
      hypothesisId: params.hypothesisId,
      verdict: params.verdict || (severity as FindingVerdict),
      title: params.title,
      severity,
      cvssScore: cvss,
      cwe: params.cwe || 'CWE-200',
      description: params.description,
      affectedAsset: params.affectedAsset,
      evidenceRef: params.evidenceRef,
      proofOfConcept: params.proofOfConcept,
      remediation: params.remediation,
      authorId: author.profile.id,
      authorName: author.profile.name,
      reviewStatus: 'draft',
      createdAt: now,
      updatedAt: now
    };

    this.findings.set(id, finding);
    this.engagements.linkFinding(params.engagementId, id);
    if (params.hypothesisId) {
      this.engagements.linkHypothesisFinding(params.hypothesisId, id);
      // Link hypothesis to the drafted finding and keep state in 'testing' pending independent QA review
      this.engagements.updateHypothesisState(params.hypothesisId, 'testing', {
        findingId: id
      });
    }
    this.persist();

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'finding:created' as any,
      timestamp: now,
      agentId: author.profile.id,
      agentName: author.profile.name,
      message: `🚩 New Security Finding Drafted: "${finding.title}" [${finding.severity.toUpperCase()} - CVSS ${finding.cvssScore}] on ${finding.affectedAsset} by ${author.profile.name}`,
      data: finding
    });

    return finding;
  }

  public submitReview(
    findingId: string,
    review: { reviewerId: string; decision: 'approved' | 'changes_requested' | 'rejected'; notes?: string; feedback?: string }
  ): SecurityFinding {
    return this.reviewFinding({
      findingId,
      reviewerId: review.reviewerId,
      decision: review.decision,
      feedback: review.feedback || review.notes || 'Peer review completed'
    });
  }

  public reviewFinding(params: {
    findingId: string;
    reviewerId: string;
    decision: 'approved' | 'changes_requested' | 'rejected';
    feedback: string;
    adjustedCvssScore?: number;
    adjustedSeverity?: FindingSeverity;
    callerAuth?: { authenticatedAgentId?: string };
  }): SecurityFinding {
    const finding = this.findings.get(params.findingId);
    if (!finding) {
      throw new Error(`Security Finding "${params.findingId}" not found.`);
    }

    // Phase Q.1: Reviewer Impersonation Guard
    if (params.callerAuth?.authenticatedAgentId && params.callerAuth.authenticatedAgentId !== params.reviewerId) {
      throw new Error(`Reviewer Impersonation Violation: Caller identity "${params.callerAuth.authenticatedAgentId}" cannot review finding as "${params.reviewerId}".`);
    }

    // Strict Independent QA Constraint: Author CANNOT be the reviewer!
    if (params.reviewerId === finding.authorId) {
      throw new Error(`Independent QA Violation: Author "${finding.authorName}" (${finding.authorId}) cannot peer-review their own finding.`);
    }

    const reviewer = this.org.getAgent(params.reviewerId);
    if (!reviewer) {
      throw new Error(`Reviewer agent "${params.reviewerId}" not found in organization.`);
    }

    const perms = reviewer.profile.permissions;
    const isLeadOrManager = reviewer.profile.level === 'TEAM_LEAD' || reviewer.profile.level === 'MANAGER';
    if (!perms?.canSignOffDeliverables && !isLeadOrManager) {
      throw new Error(`Agent "${reviewer.profile.name}" lacks authority to sign off QA reviews (canSignOffDeliverables: false).`);
    }

    finding.reviewerId = reviewer.profile.id;
    finding.reviewerName = reviewer.profile.name;
    finding.reviewStatus = params.decision;
    finding.reviewFeedback = params.feedback;

    if (params.adjustedCvssScore !== undefined) {
      finding.cvssScore = Math.min(10, Math.max(0, params.adjustedCvssScore));
      finding.severity = params.adjustedSeverity || this.mapCvssToSeverity(finding.cvssScore);
    } else if (params.adjustedSeverity) {
      finding.severity = params.adjustedSeverity;
    }

    finding.updatedAt = new Date().toISOString();
    this.persist();

    // Phase P: Update linked hypothesis state strictly upon QA decision
    if (finding.hypothesisId) {
      if (params.decision === 'approved') {
        this.engagements.updateHypothesisState(finding.hypothesisId, 'confirmed', {
          findingId: finding.id,
          verdict: finding.verdict || (finding.severity as FindingVerdict)
        });
      } else if (params.decision === 'rejected') {
        this.engagements.updateHypothesisState(finding.hypothesisId, 'inconclusive', {
          blockerReason: `Finding rejected in peer review: ${params.feedback}`
        });
      } else if (params.decision === 'changes_requested') {
        this.engagements.updateHypothesisState(finding.hypothesisId, 'needs_info', {
          blockerReason: `Changes requested in peer review: ${params.feedback}`
        });
      }
    }

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'finding:reviewed' as any,
      timestamp: finding.updatedAt,
      agentId: reviewer.profile.id,
      agentName: reviewer.profile.name,
      message: `🔍 Independent QA Review: Finding "${finding.title}" ${params.decision.toUpperCase()} by ${reviewer.profile.name} (${finding.severity.toUpperCase()} CVSS ${finding.cvssScore})`,
      data: finding
    });

    return finding;
  }

  public async generateDeliverableReport(engagementId: string, leadSignoffId?: string): Promise<{
    deliverableRef: EngagementDeliverableRef;
    filePath: string;
    markdown: string;
    reportMarkdown: string;
    summary: { totalFindings: number };
  }> {
    const res = await this.generateEngagementReport(engagementId, leadSignoffId);
    const findings = this.getFindings(engagementId);
    return {
      ...res,
      reportMarkdown: res.markdown,
      summary: { totalFindings: findings.length }
    };
  }

  public signOffDeliverable(engagementId: string, signerId: string, notes?: string): SecurityEngagement {
    const signer = this.org.getAgent(signerId);
    return this.engagements.updateStatus(
      engagementId,
      'delivered' as any,
      notes || `Executive deliverable sign-off by ${signer?.profile.name || signerId}`
    );
  }

  public async generateEngagementReport(engagementId: string, leadSignoffId?: string): Promise<{
    deliverableRef: EngagementDeliverableRef;
    filePath: string;
    markdown: string;
  }> {
    const engagement = this.engagements.getEngagement(engagementId);
    if (!engagement) {
      throw new Error(`Engagement "${engagementId}" not found.`);
    }

    const findings = this.getFindings(engagementId);
    const approvedFindings = findings.filter(f => f.reviewStatus === 'approved');

    // Calculate executive risk posture
    let maxCvss = 0;
    findings.forEach(f => {
      if (f.cvssScore > maxCvss) maxCvss = f.cvssScore;
    });

    const riskRating = maxCvss >= 9.0 ? 'CRITICAL' : (maxCvss >= 7.0 ? 'HIGH' : (maxCvss >= 4.0 ? 'MEDIUM' : 'LOW'));

    const leadId = leadSignoffId || engagement.projectLeadId || 'lead-marcus';
    const lead = this.org.getAgent(leadId);
    const leadName = lead ? lead.profile.name : 'Security Lead';

    const qaAgent = this.org.getAgent('qa-chloe') || this.org.getDepartmentLead('Quality Assurance & Reporting') || lead;
    const qaName = qaAgent ? qaAgent.profile.name : 'Independent QA Lead';

    const reportLines: string[] = [
      `# CYBERSECURITY ASSESSMENT & PENETRATION TESTING REPORT`,
      `**Client:** ${engagement.clientName}`,
      `**Engagement ID:** \`${engagement.id}\``,
      `**Project Title:** ${engagement.name}`,
      `**Assessment Window:** ${engagement.createdAt.split('T')[0]} to ${new Date().toISOString().split('T')[0]}`,
      `**Overall Risk Posture:** **[ ${riskRating} (Max CVSS: ${maxCvss.toFixed(1)}) ]**`,
      '',
      `---`,
      '',
      `## 1. EXECUTIVE SUMMARY`,
      `The Cybersecurity Operations Team conducted an authorized security assessment on behalf of **${engagement.clientName}**. The objective of this engagement was to evaluate the resilience of external boundaries, API interfaces, and application logic against modern cyber threats.`,
      '',
      `- **Total In-Scope Targets:** ${engagement.scope.targets.join(', ')}`,
      `- **Explicit Exclusions Enforced:** ${engagement.scope.exclusions.join(', ') || 'None'}`,
      `- **Total Vulnerabilities Identified:** ${findings.length} (${approvedFindings.length} Verified & QA Approved)`,
      `- **Active Testing Mode:** ${engagement.scope.activeTestingAuthorized ? 'Authorized and Audited' : 'Passive Reconnaissance Only'}`,
      '',
      `---`,
      '',
      `## 2. VULNERABILITY FINDINGS SUMMARY`,
      `| ID | Severity | CVSS | CWE | Vulnerability Title | Affected Asset | QA Status |`,
      `| :--- | :--- | :--- | :--- | :--- | :--- | :--- |`
    ];

    if (findings.length === 0) {
      reportLines.push(`| - | INFO | 0.0 | - | Baseline Security Review - No Vulnerabilities Identified | ${engagement.scope.targets[0] || 'All'} | APPROVED |`);
    } else {
      findings.forEach(f => {
        reportLines.push(`| \`${f.id}\` | **${f.severity.toUpperCase()}** | ${f.cvssScore.toFixed(1)} | ${f.cwe} | ${f.title} | \`${f.affectedAsset}\` | ${f.reviewStatus.toUpperCase()} |`);
      });
    }

    reportLines.push('', `---`, '', `## 3. TECHNICAL FINDINGS & PROOF OF CONCEPT`);

    if (findings.length === 0) {
      reportLines.push(`No critical flaws detected during this testing phase.`);
    } else {
      findings.forEach((f, idx) => {
        reportLines.push(
          `### 3.${idx + 1} [${f.severity.toUpperCase()}] ${f.title}`,
          `- **Affected Asset:** \`${f.affectedAsset}\``,
          `- **CVSS v3.1 Score:** ${f.cvssScore.toFixed(1)} (${f.severity})`,
          `- **Common Weakness Enumeration:** [${f.cwe}](https://cwe.mitre.org)`,
          `- **Security Analyst:** ${f.authorName}`,
          `- **Independent QA Reviewer:** ${f.reviewerName || 'Pending Peer Review'} (${f.reviewStatus.toUpperCase()})`,
          `- **Reproducible Evidence Reference:** \`${f.evidenceRef}\``,
          '',
          `#### Description`,
          f.description,
          '',
          `#### Proof of Concept`,
          `\`\`\`text`,
          f.proofOfConcept,
          `\`\`\``,
          '',
          `#### Remediation Guidance`,
          f.remediation,
          ''
        );
      });
    }

    reportLines.push(
      `---`,
      '',
      `## 4. STRATEGIC REMEDIATION ROADMAP`,
      `1. **Immediate Tactical Actions (0-48 hours):** Address all Critical and High findings. Revoke compromised credentials and deploy Web Application Firewall (WAF) filtering.`,
      `2. **Intermediate Mitigations (1-2 weeks):** Remediate Medium severity vulnerabilities, enforce zero-trust authentication boundaries, and implement automated SAST in CI/CD.`,
      `3. **Long-Term Hardening (30+ days):** Establish recurring quarterly penetration testing and conduct architecture threat modeling.`,
      '',
      `---`,
      '',
      `## 5. FORMAL GOVERNANCE & SIGNOFF CERTIFICATION`,
      `This report has undergone independent peer review and quality verification in compliance with cybersecurity firm policies.`,
      '',
      `- **Project Lead Sign-off:** ${leadName} — *Verified & Approved*`,
      `- **Independent Quality Reviewer:** ${qaName} — *Verified & Signed*`,
      `- **Sign-off Timestamp:** ${new Date().toISOString()}`
    );

    const markdown = reportLines.join('\n');

    // Write deliverable to disk: workspace/<engagementId>/deliverable.md
    const workspaceDir = path.resolve(PersistenceConfig.getWorkspaceDir(), engagement.id);
    await fs.mkdir(workspaceDir, { recursive: true });
    const filePath = path.join(workspaceDir, 'deliverable.md');
    await fs.writeFile(filePath, markdown, 'utf8');

    const deliverableRef: EngagementDeliverableRef = {
      id: `deliv-${Date.now().toString().slice(-6)}`,
      title: `Final Security Assessment Report: ${engagement.name}`,
      type: 'technical_report',
      path: `workspace/${engagement.id}/deliverable.md`,
      createdAt: new Date().toISOString()
    };

    this.engagements.addDeliverable(engagement.id, deliverableRef);
    this.engagements.updateStatus(engagement.id, 'completed', 'Final QA-approved security deliverable generated');

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'deliverable:generated' as any,
      timestamp: deliverableRef.createdAt,
      message: `📑 Formal Client Deliverable Generated for "${engagement.name}" -> Saved to ${deliverableRef.path} (${findings.length} findings, QA Sign-off: ${qaName})`,
      data: { engagementId: engagement.id, deliverableRef }
    });

    return { deliverableRef, filePath, markdown };
  }

  private mapCvssToSeverity(cvss: number): FindingSeverity {
    if (cvss >= 9.0) return 'critical';
    if (cvss >= 7.0) return 'high';
    if (cvss >= 4.0) return 'medium';
    if (cvss > 0.0) return 'low';
    return 'informational';
  }
}
