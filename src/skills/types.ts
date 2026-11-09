import { Department } from '../core/types';

export interface SkillAuthority {
  name: string;
  url: string;
  authorityFor: string;
  licenseNotice: string;
}

export interface SkillOutputContract {
  format: 'markdown' | 'json' | 'code' | 'raw';
  requiredSections: string[];
}

export type SkillRiskClassification = 'low' | 'medium' | 'high' | 'critical';
export type SkillApprovalRequirement = 'none' | 'lead_approval' | 'executive_approval' | 'independent_qa';
export type SkillEvidenceType = 'artifact' | 'execution' | 'qa_approval' | 'none';

export interface SkillDefinition {
  /**
   * Unique lowercase-hyphenated identifier with optional department prefix.
   * Example: 'secops:threat-modeling' or 'threat-modeling'
   */
  id: string;
  name: string;
  /** Substantive description (min 80 chars) defining purpose and triggering conditions */
  description: string;
  department: Department;
  /** Title of the specialist agent role responsible for this skill */
  role: string;
  /** Trigger keywords, key phrases, or regex patterns */
  triggers: string[];
  /** Capability tags required of an agent to execute this skill */
  requiredCapabilities: string[];
  /** Strictly bounded list of tools allowed during skill execution */
  allowedTools: string[];
  inputContract?: Record<string, any>;
  outputContract: SkillOutputContract;
  requiredEvidence: SkillEvidenceType;
  riskClassification: SkillRiskClassification;
  approvalRequirements: SkillApprovalRequirement;
  version: string;
  provenance: string;
  license: string;
  attribution: string;
  authorities?: SkillAuthority[];
  instructions?: string;
  neverConstraints?: string[];
  filePath?: string;
  enabled?: boolean;
  isHydrated?: boolean;
  pinnedVersion?: string;
}

export interface SkillManifest {
  id: string;
  name: string;
  role: string;
  department: Department;
  summary: string;
  version: string;
  provenance: string;
  license: string;
  enabled: boolean;
  isHydrated: boolean;
}

export interface SkillExecutionRecord {
  id: string;
  skillId: string;
  employeeId: string;
  taskId?: string;
  timestamp: string;
  durationMs: number;
  status: 'success' | 'failed' | 'aborted';
  allowedToolsUsed: string[];
  deliverableHash?: string;
  approvalTrail?: string;
  error?: string;
}

export interface SkillExecutionPolicy {
  canExecute: boolean;
  reason?: string;
  requiresLeadApproval?: boolean;
  requiresExecutiveApproval?: boolean;
  requiresIndependentQa?: boolean;
}

export interface SkillRoleAssignment {
  skillId: string;
  role: string;
  employeeId?: string;
  assignedAt: string;
}

export interface SkillMatchResult {
  skill: SkillDefinition;
  confidence: number;
  matchedTriggers: string[];
  recommendedDepartment: Department;
  recommendedRole: string;
  recommendedWorkerId?: string;
}

export interface TaskDecompositionSubtask {
  title: string;
  description: string;
  assignedWorkerId?: string;
  requiredCapabilities: string[];
  dependsOnSubtaskIndices?: number[];
  isReviewSubtask?: boolean;
}

export interface TaskDecompositionPlan {
  skill: SkillDefinition;
  subtasks: TaskDecompositionSubtask[];
  requiresIndependentReview: boolean;
  riskClassification: SkillRiskClassification;
}

