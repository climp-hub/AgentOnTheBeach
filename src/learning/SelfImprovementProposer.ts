import crypto from 'crypto';
import fs from 'fs';
import { EventEmitter } from 'events';
import {
  ImprovementProposal,
  UpdateRiskTier,
  ProposalCategory,
  ExperiencePattern,
  AcquiredKnowledgeItem
} from './types';
import { PersistenceConfig } from '../core/PersistenceConfig';
import { SkillDefinition } from '../skills/types';

export class SelfImprovementProposer {
  private static instance: SelfImprovementProposer;
  private proposals: Map<string, ImprovementProposal> = new Map();
  private bus: EventEmitter;
  private filePath: string;

  constructor(bus: EventEmitter, customPath?: string) {
    this.bus = bus;
    this.filePath = customPath || PersistenceConfig.getFilePath('improvement_proposals.json');
    this.loadState();
  }

  public static getInstance(bus?: EventEmitter): SelfImprovementProposer {
    if (!SelfImprovementProposer.instance) {
      SelfImprovementProposer.instance = new SelfImprovementProposer(bus || new EventEmitter());
    }
    return SelfImprovementProposer.instance;
  }

  private loadState(): void {
    if (fs.existsSync(this.filePath)) {
      try {
        const raw = fs.readFileSync(this.filePath, 'utf8');
        const list: ImprovementProposal[] = JSON.parse(raw);
        for (const p of list) {
          this.proposals.set(p.id, p);
        }
      } catch {}
    }
  }

  private saveState(): void {
    try {
      const data = Array.from(this.proposals.values());
      fs.writeFileSync(this.filePath, JSON.stringify(data, null, 2), 'utf8');
    } catch {}
  }

  /**
   * Generates a Tier 1 (Knowledge Update) proposal from an acquired knowledge item.
   */
  public proposeKnowledgeUpdate(item: AcquiredKnowledgeItem): ImprovementProposal {
    const id = `prop-kn-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
    const proposal: ImprovementProposal = {
      id,
      tier: 'TIER_1_KNOWLEDGE',
      category: 'technical_knowledge',
      title: `Adopt Technical Knowledge: ${item.title}`,
      problemStatement: `Knowledge base lacks verified updates from authoritative source "${item.sourceUrl}".`,
      evidence: {
        sourceUrls: [item.sourceUrl],
        metrics: { contentHash: item.contentHash, publicationDate: item.publicationDate }
      },
      expectedBenefit: 'Improves agent domain expertise with latest specifications and CVE definitions.',
      affectedAgents: ['mgr-ava', 'lead-alex', 'lead-marcus'],
      affectedWorkflows: ['All technical task executions'],
      riskClassification: 'low',
      proposedModifications: {
        type: 'semantic_record',
        payload: {
          concept: item.title,
          category: 'framework',
          summary: item.title,
          content: item.sanitizedContent,
          provenanceSource: item.sourceUrl,
          confidence: item.authoritativeVerification ? 0.95 : 0.7,
          verificationStatus: item.authoritativeVerification ? 'verified' : 'unverified',
          tags: item.tags,
          staleAfterDays: 60
        }
      },
      evaluationCriteria: [
        { metricName: 'knowledge_freshness', baselineValue: 50, targetValue: 90, required: true },
        { metricName: 'prompt_injection_safety', baselineValue: 100, targetValue: 100, required: true }
      ],
      rollbackStrategy: {
        strategyType: 'memory_evict',
        instructions: `Evict semantic record "${item.title}" from Semantic Memory if content is found invalid.`,
        revertPayload: { concept: item.title }
      },
      createdAt: new Date().toISOString(),
      status: 'draft'
    };

    this.proposals.set(id, proposal);
    this.saveState();
    this.emitProposalEvent(proposal);
    return proposal;
  }

  /**
   * Generates a Tier 2 (Skill Update) proposal from an identified capability gap or new skill need.
   */
  public proposeSkillCreation(skill: SkillDefinition, evidenceReason: string): ImprovementProposal {
    const id = `prop-sk-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
    const proposal: ImprovementProposal = {
      id,
      tier: 'TIER_2_SKILL',
      category: 'new_skill',
      title: `Register New Capability: "${skill.name}" (${skill.id})`,
      problemStatement: `Capability gap observed in ${skill.department}: ${evidenceReason}`,
      evidence: {
        metrics: { skillId: skill.id, risk: skill.riskClassification }
      },
      expectedBenefit: `Enables specialist agents to reliably execute ${skill.name} with formal input/output contracts.`,
      affectedAgents: [skill.role, 'mgr-ava'],
      affectedWorkflows: [`Tasks matching triggers: ${skill.triggers.slice(0, 3).join(', ')}`],
      riskClassification: skill.riskClassification === 'critical' ? 'high' : 'medium',
      proposedModifications: {
        type: 'skill_definition',
        payload: skill
      },
      evaluationCriteria: [
        { metricName: 'contract_validation', baselineValue: 0, targetValue: 100, required: true },
        { metricName: 'trigger_scoring_accuracy', baselineValue: 0, targetValue: 80, required: true }
      ],
      rollbackStrategy: {
        strategyType: 'skill_revert',
        instructions: `Unregister skill "${skill.id}" from SkillRegistry upon regression or reviewer failure.`,
        revertPayload: { skillId: skill.id }
      },
      createdAt: new Date().toISOString(),
      status: 'draft'
    };

    this.proposals.set(id, proposal);
    this.saveState();
    this.emitProposalEvent(proposal);
    return proposal;
  }

  /**
   * Generates a Tier 3 (Behavioral Update) proposal to tune prompts or routing based on QA rejection patterns.
   */
  public proposeBehavioralImprovement(pattern: ExperiencePattern): ImprovementProposal {
    const id = `prop-beh-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
    const proposal: ImprovementProposal = {
      id,
      tier: 'TIER_3_BEHAVIORAL',
      category: 'prompt_tuning',
      title: `Remediate Reviewer Rejections: ${pattern.rootCauseHypothesis.slice(0, 50)}`,
      problemStatement: pattern.rootCauseHypothesis,
      evidence: {
        taskIds: pattern.sampleTaskIds,
        metrics: { rejectionCount: pattern.frequency }
      },
      expectedBenefit: 'Reduces reviewer rejections by enforcing pre-submission compliance verification in agent prompts.',
      affectedAgents: ['dev-devon', 'lead-alex', 'lead-marcus'],
      affectedWorkflows: ['Engineering code submissions & deliverable reviews'],
      riskClassification: 'medium',
      proposedModifications: {
        type: 'agent_prompt',
        payload: {
          additionalInstruction: `CRITICAL PRE-SUBMISSION MANDATE: ${pattern.rootCauseHypothesis}. Verify compliance prior to lead review.`
        }
      },
      evaluationCriteria: [
        { metricName: 'regression_impact', baselineValue: 0, targetValue: 0, required: true },
        { metricName: 'rejection_rate_reduction', baselineValue: 40, targetValue: 10, required: true }
      ],
      rollbackStrategy: {
        strategyType: 'prompt_revert',
        instructions: 'Remove added pre-submission instruction from agent system prompt context.',
        revertPayload: { patternId: pattern.id }
      },
      createdAt: new Date().toISOString(),
      status: 'draft'
    };

    this.proposals.set(id, proposal);
    this.saveState();
    this.emitProposalEvent(proposal);
    return proposal;
  }

  /**
   * Generates a Tier 4 (System / Code-Level) proposal for architectural or runtime improvements.
   * STRICT INVARIANT: Requires Human Boss Authorization.
   */
  public proposeSystemUpdate(data: {
    title: string;
    problemStatement: string;
    expectedBenefit: string;
    diff: string;
    affectedWorkflows: string[];
  }): ImprovementProposal {
    const id = `prop-sys-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
    const proposal: ImprovementProposal = {
      id,
      tier: 'TIER_4_SYSTEM',
      category: 'code_engineering',
      title: data.title,
      problemStatement: data.problemStatement,
      evidence: {
        metrics: { patchSizeBytes: data.diff.length }
      },
      expectedBenefit: data.expectedBenefit,
      affectedAgents: ['All Agents', 'Human Boss'],
      affectedWorkflows: data.affectedWorkflows,
      riskClassification: 'critical',
      proposedModifications: {
        type: 'code_patch',
        payload: { patchDescription: data.title },
        diff: data.diff
      },
      evaluationCriteria: [
        { metricName: 'full_suite_tests_pass', baselineValue: 100, targetValue: 100, required: true },
        { metricName: 'zero_security_boundary_regressions', baselineValue: 100, targetValue: 100, required: true },
        { metricName: 'independent_reviewer_signoff', baselineValue: 0, targetValue: 100, required: true }
      ],
      rollbackStrategy: {
        strategyType: 'git_revert',
        instructions: 'Revert git patch using git apply -R or restore previous working tree baseline.',
        revertPayload: { diff: data.diff }
      },
      createdAt: new Date().toISOString(),
      status: 'draft'
    };

    this.proposals.set(id, proposal);
    this.saveState();
    this.emitProposalEvent(proposal);
    return proposal;
  }

  private emitProposalEvent(proposal: ImprovementProposal): void {
    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'proposal:created',
      timestamp: proposal.createdAt,
      proposalId: proposal.id,
      tier: proposal.tier,
      message: `💡 Improvement Proposal [${proposal.tier}]: "${proposal.title}" formulated by Ava Stone.`
    });
  }

  public getProposals(filter?: { tier?: UpdateRiskTier; status?: ImprovementProposal['status'] }): ImprovementProposal[] {
    let list = Array.from(this.proposals.values());
    if (filter?.tier) list = list.filter(p => p.tier === filter.tier);
    if (filter?.status) list = list.filter(p => p.status === filter.status);
    return list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  public getProposal(id: string): ImprovementProposal | undefined {
    return this.proposals.get(id);
  }

  public updateProposal(proposal: ImprovementProposal): void {
    this.proposals.set(proposal.id, proposal);
    this.saveState();
  }
}

