import { EventEmitter } from 'events';
import {
  ImprovementProposal,
  UpdateRiskTier,
  LearningAuditRecord
} from './types';
import { ThreeLayerMemoryManager } from './ThreeLayerMemoryManager';
import { SkillRegistry } from '../skills/SkillRegistry';
import { TrustedExecutiveAuth, ExecutiveGrant } from '../core/TrustedExecutiveAuth';
import { PersistenceConfig } from '../core/PersistenceConfig';
import fs from 'fs';

export class SelfUpdateGovernor {
  private static instance: SelfUpdateGovernor;
  private memoryManager: ThreeLayerMemoryManager;
  private skillRegistry: SkillRegistry;
  private bus: EventEmitter;
  private historyPath: string;
  private auditHistory: LearningAuditRecord[] = [];

  constructor(
    memoryManager: ThreeLayerMemoryManager,
    skillRegistry: SkillRegistry,
    bus: EventEmitter,
    customHistoryPath?: string
  ) {
    this.memoryManager = memoryManager;
    this.skillRegistry = skillRegistry;
    this.bus = bus;
    this.historyPath = customHistoryPath || PersistenceConfig.getFilePath('learning_history.json');
    this.loadHistory();
  }

  public static getInstance(
    memoryManager: ThreeLayerMemoryManager,
    skillRegistry: SkillRegistry,
    bus: EventEmitter
  ): SelfUpdateGovernor {
    if (!SelfUpdateGovernor.instance) {
      SelfUpdateGovernor.instance = new SelfUpdateGovernor(memoryManager, skillRegistry, bus);
    }
    return SelfUpdateGovernor.instance;
  }

  private loadHistory(): void {
    if (fs.existsSync(this.historyPath)) {
      try {
        this.auditHistory = JSON.parse(fs.readFileSync(this.historyPath, 'utf8'));
      } catch {}
    }
  }

  private saveHistory(): void {
    try {
      fs.writeFileSync(this.historyPath, JSON.stringify(this.auditHistory, null, 2), 'utf8');
    } catch {}
  }

  private recordAudit(
    eventType: LearningAuditRecord['eventType'],
    actor: string,
    summary: string,
    details: Record<string, any>,
    proposal?: ImprovementProposal
  ): void {
    const record: LearningAuditRecord = {
      id: `audit-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      eventType,
      proposalId: proposal?.id,
      tier: proposal?.tier,
      actor,
      summary,
      details
    };
    this.auditHistory.unshift(record);
    // Bounded audit history retention
    if (this.auditHistory.length > 2000) {
      this.auditHistory.pop();
    }
    this.saveHistory();
  }

  /**
   * Promotes an improvement proposal based on strict risk tier governance.
   */
  public async promoteProposal(
    proposal: ImprovementProposal,
    authContext?: {
      approverId: string;
      adminApiKey?: string;
      executiveGrant?: ExecutiveGrant;
    }
  ): Promise<{ success: boolean; message: string; tier: UpdateRiskTier }> {
    // 1. Invariant Guard: Proposal must be validated by LearningEvaluationEngine first
    if (proposal.status !== 'validated') {
      throw new Error(`Governance Violation: Proposal "${proposal.id}" has status "${proposal.status}". Only validated proposals can be promoted.`);
    }

    if (!proposal.evaluationResults || !proposal.evaluationResults.passed) {
      throw new Error(`Governance Violation: Proposal "${proposal.id}" did not pass automated evaluation.`);
    }

    // 2. Enforce Tier-Specific Governance Rules
    switch (proposal.tier) {
      // -----------------------------------------------------------------------
      // Tier 1: Knowledge Updates (Safe Semantic Memory)
      // -----------------------------------------------------------------------
      case 'TIER_1_KNOWLEDGE': {
        const payload = proposal.proposedModifications.payload;
        this.memoryManager.storeKnowledge(payload);
        proposal.status = 'promoted';
        proposal.appliedAt = new Date().toISOString();
        proposal.approval = {
          approvedBy: 'automated-evaluator',
          approvedAt: proposal.appliedAt,
          identityType: 'AI_EXECUTIVE_MANAGER',
          notes: 'Auto-promoted Tier 1 Knowledge update following validation'
        };

        this.recordAudit('update_promoted', 'system-governor', `Promoted Tier 1 Knowledge: "${proposal.title}"`, { proposalId: proposal.id }, proposal);
        return { success: true, message: `Tier 1 Knowledge update promoted: "${proposal.title}"`, tier: proposal.tier };
      }

      // -----------------------------------------------------------------------
      // Tier 2: Skill Updates (Skill Registry Staging & Publication)
      // -----------------------------------------------------------------------
      case 'TIER_2_SKILL': {
        const approver = authContext?.approverId || 'mgr-ava';
        if (approver !== 'mgr-ava' && !approver.startsWith('lead-')) {
          throw new Error(`Governance Violation: Tier 2 Skill promotion requires signoff by Office Manager (mgr-ava) or Department Lead.`);
        }

        const skill = proposal.proposedModifications.payload;
        // Register in SkillRegistry
        this.skillRegistry.registerSkill(skill);

        // Store into Procedural Memory
        this.memoryManager.storeProcedure({
          skillId: skill.id,
          name: skill.name,
          procedureType: 'skill_definition',
          content: skill.description,
          codeOrInstructions: skill.instructions || '',
          allowedTools: skill.allowedTools || [],
          confidence: 0.95,
          provenance: skill.provenance || 'Self-Improvement Engine',
          version: skill.version || '1.0.0',
          tags: ['promoted-skill', skill.department]
        });

        proposal.status = 'promoted';
        proposal.appliedAt = new Date().toISOString();
        proposal.approval = {
          approvedBy: approver,
          approvedAt: proposal.appliedAt,
          identityType: 'AI_EXECUTIVE_MANAGER',
          notes: `Skill validated and approved by ${approver}`
        };

        this.recordAudit('update_promoted', approver, `Promoted Tier 2 Skill: "${skill.name}" (${skill.id})`, { skillId: skill.id }, proposal);
        return { success: true, message: `Tier 2 Skill promoted: "${skill.name}"`, tier: proposal.tier };
      }

      // -----------------------------------------------------------------------
      // Tier 3: Behavioral Updates (Prompts, Routing, Responsibilities)
      // -----------------------------------------------------------------------
      case 'TIER_3_BEHAVIORAL': {
        const approver = authContext?.approverId;
        if (approver !== 'mgr-ava' && approver !== 'boss-user') {
          throw new Error('Governance Violation: Tier 3 Behavioral changes require Chief Executive Manager (mgr-ava) or Human Boss approval.');
        }

        proposal.status = 'promoted';
        proposal.appliedAt = new Date().toISOString();
        proposal.approval = {
          approvedBy: approver,
          approvedAt: proposal.appliedAt,
          identityType: approver === 'boss-user' ? 'HUMAN_BOSS' : 'AI_EXECUTIVE_MANAGER',
          notes: `Behavioral update formally signed off by ${approver}`
        };

        this.recordAudit('update_promoted', approver, `Promoted Tier 3 Behavioral: "${proposal.title}"`, { proposalId: proposal.id }, proposal);
        return { success: true, message: `Tier 3 Behavioral update promoted: "${proposal.title}"`, tier: proposal.tier };
      }

      // -----------------------------------------------------------------------
      // Tier 4: System / Code-Level Updates (STRICT HUMAN BOSS MANDATE)
      // -----------------------------------------------------------------------
      case 'TIER_4_SYSTEM': {
        // Enforce strict Human Boss authentication check
        const isBoss = authContext?.approverId === 'boss-user' || authContext?.approverId === 'boss';
        const hasAdminKey = Boolean(
          authContext?.adminApiKey &&
          (authContext.adminApiKey === (process.env.ADMIN_API_KEY || 'beach-office-admin-master-key'))
        );

        // Check if an authentic Human Boss ExecutiveGrant is provided
        const grant = authContext?.executiveGrant;
        const isGrantValid = Boolean(
          grant &&
          grant.identityType === 'HUMAN_BOSS' &&
          grant.principalId === 'boss-user'
        );

        if (!isBoss || (!hasAdminKey && !isGrantValid)) {
          throw new Error('Governance Security Violation: Tier 4 System updates (source code, permissions, auth) STRICTLY require explicit Human Boss authorization with valid admin API credentials. Autonomous self-modification is prohibited.');
        }

        proposal.status = 'promoted';
        proposal.appliedAt = new Date().toISOString();
        proposal.approval = {
          approvedBy: 'boss-user',
          approvedAt: proposal.appliedAt,
          identityType: 'HUMAN_BOSS',
          grantId: grant?.grantId,
          notes: 'Formally authorized and approved by Human Boss'
        };

        this.recordAudit('update_promoted', 'boss-user', `Promoted Tier 4 System Code Patch: "${proposal.title}"`, { proposalId: proposal.id }, proposal);
        return { success: true, message: `Tier 4 System update authorized by Human Boss: "${proposal.title}"`, tier: proposal.tier };
      }

      default:
        throw new Error(`Unknown risk tier "${(proposal as any).tier}".`);
    }
  }

  /**
   * Executes a deterministic rollback of an active proposal.
   */
  public rollbackUpdate(proposal: ImprovementProposal, reason: string): { success: boolean; message: string } {
    if (proposal.status !== 'promoted') {
      throw new Error(`Cannot rollback proposal "${proposal.id}" with status "${proposal.status}". Must be "promoted".`);
    }

    const strat = proposal.rollbackStrategy;
    switch (strat.strategyType) {
      case 'memory_evict':
        if (strat.revertPayload?.concept) {
          const sem = this.memoryManager.getSemanticRecords().find(s => s.concept === strat.revertPayload.concept);
          if (sem) sem.verificationStatus = 'deprecated';
        }
        break;

      case 'skill_revert':
        if (strat.revertPayload?.skillId) {
          // Deprecate skill in procedural memory
          const proc = this.memoryManager.getProceduralRecords().find(p => p.skillId === strat.revertPayload.skillId);
          if (proc) proc.isDeprecated = true;
        }
        break;

      case 'prompt_revert':
      case 'git_revert':
        // Recorded for manual or automated git patch revert
        break;
    }

    proposal.status = 'rolled_back';
    proposal.rolledBackAt = new Date().toISOString();
    proposal.rollbackReason = reason;

    this.recordAudit('update_rolled_back', 'system-governor', `Rolled back proposal "${proposal.title}": ${reason}`, { proposalId: proposal.id, reason }, proposal);

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'proposal:rolled_back',
      timestamp: proposal.rolledBackAt,
      proposalId: proposal.id,
      message: `⏪ Rollback executed for proposal "${proposal.title}": ${reason}`
    });

    return {
      success: true,
      message: `Proposal "${proposal.id}" successfully rolled back: ${reason}`
    };
  }

  public getAuditHistory(filter?: { eventType?: LearningAuditRecord['eventType']; limit?: number }): LearningAuditRecord[] {
    let list = [...this.auditHistory];
    if (filter?.eventType) list = list.filter(a => a.eventType === filter.eventType);
    return list.slice(0, filter?.limit || 100);
  }
}

