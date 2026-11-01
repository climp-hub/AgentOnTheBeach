import { Department } from '../core/types';
import { SkillDefinition } from '../skills/types';
import { ExecutiveIdentityType } from '../core/TrustedExecutiveAuth';

export type KnowledgeSourceType =
  | 'tech_docs'
  | 'github_releases'
  | 'framework_updates'
  | 'security_advisories'
  | 'vulnerability_dbs'
  | 'model_updates'
  | 'user_documents';

export interface KnowledgeSource {
  id: string;
  name: string;
  type: KnowledgeSourceType;
  url: string;
  pollIntervalMinutes: number;
  lastPolledAt?: string;
  lastContentHash?: string;
  license?: string;
  trusted: boolean;
  rateLimitPerMinute: number;
  etag?: string;
  customHeaders?: Record<string, string>;
  active: boolean;
}

export interface AcquiredKnowledgeItem {
  id: string;
  sourceId: string;
  sourceUrl: string;
  title: string;
  content: string;
  sanitizedContent: string;
  publicationDate: string;
  retrievedAt: string;
  contentHash: string;
  license?: string;
  authoritativeVerification: boolean;
  tags: string[];
  metadata?: Record<string, any>;
  hasSuspiciousDirectives?: boolean;
}

export type MemoryLayer = 'episodic' | 'semantic' | 'procedural';

export interface EpisodicMemoryRecord {
  id: string;
  taskId?: string;
  executionId?: string;
  employeeId?: string;
  employeeName?: string;
  department?: Department | string;
  outcome: 'success' | 'failure' | 'blocked';
  category: 'task' | 'tool_call' | 'reviewer_finding' | 'user_feedback' | 'decision';
  summary: string;
  details: string;
  timestamp: string;
  tags: string[];
  importance: number; // 1 to 10
  errorReason?: string;
  costUsd?: number;
  durationMs?: number;
  isPrivate?: boolean;
  ownerEmployeeId?: string;
  restrictedToEmployeeId?: string;
  restrictedDepartments?: (Department | string)[];
}

export interface SemanticMemoryRecord {
  id: string;
  concept: string;
  category: 'architecture' | 'framework' | 'security_cve' | 'research' | 'org_policy';
  summary: string;
  content: string;
  provenanceSource: string;
  sourceUrl?: string;
  confidence: number; // 0.0 to 1.0
  verificationStatus: 'unverified' | 'verified' | 'deprecated';
  verifiedBy?: string;
  createdAt: string;
  updatedAt: string;
  expiresAt?: string;
  staleAfterDays: number;
  tags: string[];
  departments: (Department | string)[];
  isPrivate?: boolean;
  restrictedToEmployeeId?: string;
  restrictedDepartments?: (Department | string)[];
}

export interface ProceduralMemoryRecord {
  id: string;
  skillId?: string;
  name: string;
  procedureType: 'skill_definition' | 'troubleshooting' | 'testing_protocol' | 'tool_pattern' | 'workflow';
  content: string;
  codeOrInstructions: string;
  allowedTools: string[];
  confidence: number;
  provenance: string;
  version: string;
  lastValidatedAt: string;
  isDeprecated: boolean;
  tags: string[];
}

export interface ExperiencePattern {
  id: string;
  patternType: 'tool_failure' | 'reviewer_rejection' | 'capability_gap' | 'latency_bottleneck' | 'successful_workflow';
  frequency: number;
  affectedDepartment: Department | string;
  affectedSkills: string[];
  rootCauseHypothesis: string;
  evidenceSummary: string;
  sampleTaskIds: string[];
  firstObservedAt: string;
  lastObservedAt: string;
  confidence: number;
}

export type UpdateRiskTier =
  | 'TIER_1_KNOWLEDGE'
  | 'TIER_2_SKILL'
  | 'TIER_3_BEHAVIORAL'
  | 'TIER_4_SYSTEM';

export type ProposalCategory =
  | 'new_skill'
  | 'skill_improvement'
  | 'prompt_tuning'
  | 'routing_optimization'
  | 'task_decomposition'
  | 'tool_integration'
  | 'technical_knowledge'
  | 'code_engineering';

export type ProposalStatus =
  | 'draft'
  | 'evaluating'
  | 'validated'
  | 'approved'
  | 'promoted'
  | 'rejected'
  | 'rolled_back';

export interface ProposalEvaluationCriterion {
  metricName: string;
  baselineValue: number;
  targetValue: number;
  required: boolean;
}

export interface ProposalRollbackStrategy {
  strategyType: 'memory_evict' | 'skill_revert' | 'prompt_revert' | 'git_revert';
  instructions: string;
  revertPayload?: any;
}

export interface ImprovementProposal {
  id: string;
  tier: UpdateRiskTier;
  category: ProposalCategory;
  title: string;
  problemStatement: string;
  evidence: {
    taskIds?: string[];
    toolExecutions?: string[];
    reviewerFindings?: string[];
    sourceUrls?: string[];
    metrics?: Record<string, any>;
  };
  expectedBenefit: string;
  affectedAgents: string[];
  affectedWorkflows: string[];
  riskClassification: 'low' | 'medium' | 'high' | 'critical';
  proposedModifications: {
    type: 'semantic_record' | 'skill_definition' | 'agent_prompt' | 'routing_rule' | 'code_patch';
    payload: any;
    diff?: string;
  };
  evaluationCriteria: ProposalEvaluationCriterion[];
  rollbackStrategy: ProposalRollbackStrategy;
  createdAt: string;
  status: ProposalStatus;
  evaluationResults?: EvaluationReport;
  approval?: {
    approvedBy: string;
    approvedAt: string;
    identityType: ExecutiveIdentityType;
    grantId?: string;
    notes?: string;
  };
  appliedAt?: string;
  rolledBackAt?: string;
  rollbackReason?: string;
}

export type EvaluationDimension =
  | 'accuracy'
  | 'correctness'
  | 'code_quality'
  | 'test_pass_rate'
  | 'security_compliance'
  | 'skill_selection'
  | 'tool_selection'
  | 'knowledge_freshness'
  | 'cost'
  | 'latency';

export interface EvaluationMetric {
  metricName: string;
  dimension: EvaluationDimension;
  score: number; // 0 to 100
  passed: boolean;
  details?: string;
}

export interface EvaluationReport {
  proposalId: string;
  evaluatedAt: string;
  passed: boolean;
  overallScore: number; // 0 to 100
  metrics: EvaluationMetric[];
  regressionsDetected: string[];
  securityViolations: string[];
  recommendation: 'promote' | 'revise' | 'reject';
}

export interface LearningAuditRecord {
  id: string;
  timestamp: string;
  eventType:
    | 'knowledge_acquired'
    | 'pattern_identified'
    | 'proposal_created'
    | 'evaluation_completed'
    | 'proposal_approved'
    | 'update_promoted'
    | 'update_rolled_back';
  proposalId?: string;
  tier?: UpdateRiskTier;
  actor: string;
  summary: string;
  details: Record<string, any>;
}

export interface ScheduledSourceState {
  sourceId: string;
  lastPolledAt?: string;
  nextPollAt: string;
  retryCount: number;
  maxRetries: number;
  lastError?: string;
  status: 'idle' | 'polling' | 'failed' | 'active';
}

export interface LearningScheduleState {
  lastSweepAt?: string;
  nextSweepAt: string;
  sweepIntervalMinutes: number;
  status: 'active' | 'paused' | 'running';
  sources: Record<string, ScheduledSourceState>;
  updatedAt: string;
}


