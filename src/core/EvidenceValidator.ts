import fs from 'fs';
import path from 'path';
import os from 'os';
import { Task, TaskEvidence, EvidenceVerdict, FindingReviewStatus, FindingSeverity } from './types';
import { PersistenceConfig } from './PersistenceConfig';

export interface ExecutionLookup {
  getExecution(id: string): {
    id: string;
    toolName: string;
    employeeId: string;
    taskId?: string;
    engagementId?: string;
    hypothesisId?: string;
    target?: string;
    success: boolean;
    error?: string;
    sanitizedOutput: string;
    params?: Record<string, any>;
  } | undefined;
}

export interface FindingLookup {
  getFinding(id: string): {
    id: string;
    engagementId: string;
    taskId?: string;
    hypothesisId?: string;
    title: string;
    severity: FindingSeverity;
    reviewStatus: FindingReviewStatus;
    proofOfConcept: string;
    authorId: string;
  } | undefined;
}

export interface EngagementLookup {
  getEngagement(id: string): {
    id: string;
    name: string;
    scope: {
      targets: string[];
      exclusions?: string[];
      activeTestingAuthorized?: boolean;
    };
  } | undefined;
}

export interface OrgLookup {
  getAgent(id: string): {
    profile: {
      id: string;
      name: string;
      level?: string;
      permissions?: {
        canSignOffDeliverables?: boolean;
      };
    };
  } | undefined;
}

export interface EvidenceValidationContext {
  tools?: ExecutionLookup;
  findings?: FindingLookup;
  engagements?: EngagementLookup;
  org?: OrgLookup;
}

export interface EvidenceValidationResult {
  valid: boolean;
  verdict: EvidenceVerdict;
  proofSummary: string;
  rejectionReason?: string;
  hasValidArtifact: boolean;
  hasValidExecution: boolean;
  hasValidFindings: boolean;
  hasIndependentReviewer: boolean;
}

/**
 * Phase P.3: Narrow, testable evidence validation boundary.
 * Enforces artifact containment, symlink escape prevention, foreign record cross-referencing,
 * reviewer independence, and outcome validation.
 */
export class EvidenceValidator {
  private context: EvidenceValidationContext;

  constructor(context: EvidenceValidationContext = {}) {
    this.context = context;
  }

  public setContext(context: EvidenceValidationContext): void {
    this.context = { ...this.context, ...context };
  }

  /**
   * Validates that an artifact path resolves within approved filesystem storage boundaries
   * and does NOT escape via symbolic links to host directories.
   */
  public static isApprovedArtifactPath(filePath: string): boolean {
    if (!filePath || typeof filePath !== 'string' || filePath.trim().length === 0) return false;
    try {
      const resolved = path.resolve(filePath);
      const approvedRoots = [
        path.resolve(process.cwd()),
        path.resolve(os.tmpdir()),
        path.resolve(PersistenceConfig.getDataDir())
      ];

      // 1. Initial normalized path containment
      const isWithinApprovedRoots = approvedRoots.some(
        root => resolved === root || resolved.startsWith(root + path.sep)
      );
      if (!isWithinApprovedRoots) return false;

      // 2. Symlink escape check: if path exists, canonical realpath must ALSO resolve within approved roots
      if (fs.existsSync(resolved)) {
        const canonical = fs.realpathSync(resolved);
        const isCanonicalWithinApprovedRoots = approvedRoots.some(
          root => canonical === root || canonical.startsWith(root + path.sep)
        );
        if (!isCanonicalWithinApprovedRoots) {
          return false;
        }
      } else {
        // If file does not exist yet, check the nearest existing ancestor directory
        let parent = path.dirname(resolved);
        while (parent && parent !== path.dirname(parent)) {
          if (fs.existsSync(parent)) {
            const canonicalParent = fs.realpathSync(parent);
            const isParentWithinRoots = approvedRoots.some(
              root => canonicalParent === root || canonicalParent.startsWith(root + path.sep)
            );
            if (!isParentWithinRoots) return false;
            break;
          }
          parent = path.dirname(parent);
        }
      }

      return true;
    } catch {
      return false;
    }
  }

  /**
   * Validates an artifact file reference against boundaries, existence, file type, and task relevance.
   */
  public validateArtifact(
    task: Task,
    artifactPath: string,
    verifiedBy?: string
  ): { valid: boolean; reason?: string } {
    if (!artifactPath || typeof artifactPath !== 'string' || artifactPath.trim().length === 0) {
      return { valid: false, reason: 'Empty artifact path provided' };
    }

    if (!EvidenceValidator.isApprovedArtifactPath(artifactPath)) {
      return {
        valid: false,
        reason: `Artifact reference rejected: file path "${artifactPath}" is outside approved storage boundaries or resolves via symlink outside allowed directories.`
      };
    }

    if (!fs.existsSync(artifactPath)) {
      return {
        valid: false,
        reason: `Artifact reference unverified: file "${artifactPath}" not found on disk.`
      };
    }

    const stat = fs.statSync(artifactPath);
    if (!stat.isFile()) {
      return {
        valid: false,
        reason: `Artifact reference invalid: "${artifactPath}" is a directory, not a verifiable artifact file.`
      };
    }

    if (stat.size === 0) {
      return {
        valid: false,
        reason: `Artifact file "${artifactPath}" is empty (0 bytes), cannot substantiate completion.`
      };
    }

    // Artifact relevance check:
    // Merely pointing to an existing file in the repository (e.g. package.json, tsconfig.json, .gitignore)
    // cannot prove that the task was completed without independent reviewer verification.
    const isIndependentReviewer = Boolean(
      verifiedBy &&
      verifiedBy !== task.createdBy &&
      (!task.assignedWorkerId || verifiedBy !== task.assignedWorkerId)
    );

    if (!isIndependentReviewer) {
      const baseName = path.basename(artifactPath).toLowerCase();
      const genericFiles = [
        'package.json',
        'package-lock.json',
        'tsconfig.json',
        '.gitignore',
        '.env',
        'readme.md'
      ];
      const isGenericRepoFile = genericFiles.includes(baseName);

      const isTaskSpecific = 
        Boolean(task.engagementId && artifactPath.includes(task.engagementId)) ||
        artifactPath.includes(task.id) ||
        artifactPath.includes(`task-${task.id}`) ||
        task.title.toLowerCase().includes(baseName) ||
        task.description.toLowerCase().includes(baseName);

      if (isGenericRepoFile && !isTaskSpecific) {
        return {
          valid: false,
          reason: `Artifact reference rejected: "${artifactPath}" is an existing generic repository configuration file, not a verifiable deliverable produced by task "${task.title}".`
        };
      }
    }

    return { valid: true };
  }

  /**
   * Validates a tool execution reference against real execution records and task context.
   */
  public validateExecution(
    task: Task,
    executionId: string
  ): { valid: boolean; reason?: string } {
    if (!executionId || typeof executionId !== 'string' || executionId.trim().length === 0) {
      return { valid: false, reason: 'Empty execution ID provided' };
    }

    const trimmedId = executionId.trim();

    if (this.context.tools) {
      const execution = this.context.tools.getExecution(trimmedId);
      if (!execution) {
        return {
          valid: false,
          reason: `Referenced tool execution "${trimmedId}" does not exist in the execution registry.`
        };
      }

      // Check outcome: A failed tool execution cannot prove task completion!
      if (!execution.success || execution.error) {
        return {
          valid: false,
          reason: `Referenced tool execution "${trimmedId}" failed: ${execution.error || 'command exited with error'}. Failed executions cannot prove task completion.`
        };
      }

      // Check task correlation:
      if (execution.taskId && execution.taskId !== task.id) {
        return {
          valid: false,
          reason: `Referenced tool execution "${trimmedId}" belongs to task "${execution.taskId}", not "${task.id}".`
        };
      }

      // Check engagement correlation:
      if (task.engagementId && execution.engagementId && execution.engagementId !== task.engagementId) {
        return {
          valid: false,
          reason: `Referenced tool execution "${trimmedId}" belongs to engagement "${execution.engagementId}", not "${task.engagementId}".`
        };
      }

      // A successful command exit code alone must not automatically prove a security claim
      if (task.department === 'Security Operations' && execution.toolName === 'command_runner') {
        const out = (execution.sanitizedOutput || '').trim();
        if (/^(exit 0|done|ok|success|\s*)$/i.test(out)) {
          return {
            valid: false,
            reason: `A generic command runner exit code (0) alone does not constitute substantive proof of a security operations deliverable.`
          };
        }
      }

      if (!execution.sanitizedOutput || execution.sanitizedOutput.trim().length === 0) {
        return {
          valid: false,
          reason: `Referenced tool execution "${trimmedId}" produced no substantive output.`
        };
      }
    } else {
      if (trimmedId.length < 3) {
        return { valid: false, reason: `Invalid execution ID format: "${trimmedId}".` };
      }
    }

    return { valid: true };
  }

  /**
   * Validates security finding references against real finding records and engagement scope.
   */
  public validateFindings(
    task: Task,
    findingIds: string[]
  ): { valid: boolean; reason?: string } {
    if (!findingIds || !Array.isArray(findingIds) || findingIds.length === 0) {
      return { valid: false, reason: 'Empty finding IDs provided' };
    }

    if (this.context.findings) {
      for (const fId of findingIds) {
        const finding = this.context.findings.getFinding(fId);
        if (!finding) {
          return {
            valid: false,
            reason: `Referenced security finding "${fId}" does not exist in findings registry.`
          };
        }

        // Check engagement relationship
        if (task.engagementId && finding.engagementId !== task.engagementId) {
          return {
            valid: false,
            reason: `Security finding "${fId}" belongs to engagement "${finding.engagementId}", not "${task.engagementId}".`
          };
        }

        // Check task relationship if set
        if (finding.taskId && finding.taskId !== task.id) {
          return {
            valid: false,
            reason: `Security finding "${fId}" is linked to task "${finding.taskId}", not "${task.id}".`
          };
        }

        // Check review status: rejected findings cannot prove completion
        if (finding.reviewStatus === 'rejected') {
          return {
            valid: false,
            reason: `Referenced security finding "${fId}" was rejected during peer review.`
          };
        }

        // A draft finding without QA sign-off cannot prove completion without independent review
        if (finding.reviewStatus === 'draft' || finding.reviewStatus === 'changes_requested') {
          return {
            valid: false,
            reason: `Referenced security finding "${fId}" is in "${finding.reviewStatus}" status and has not received independent QA approval.`
          };
        }
      }
    }

    return { valid: true };
  }

  /**
   * Main evidence validation entrypoint for task completion and status updates.
   */
  public validate(
    task: Task,
    options?: {
      deliverable?: string;
      evidence?: Partial<TaskEvidence>;
      reviewerId?: string;
      verifiedBy?: string;
    }
  ): EvidenceValidationResult {
    const deliverable = options?.deliverable !== undefined ? options.deliverable : task.deliverable;
    const requestedVerdict = options?.evidence?.verdict || 'unproven';
    const artifactPath = options?.evidence?.artifactPath || task.evidence?.artifactPath;
    const executionId = options?.evidence?.executionId || task.evidence?.executionId;
    const findingIds = options?.evidence?.findingIds || task.evidence?.findingIds;
    const verifiedBy = options?.verifiedBy || options?.reviewerId || options?.evidence?.verifiedBy;

    // 1. Strict Reviewer Independence check
    let hasIndependentReviewer = false;
    if (verifiedBy) {
      if (verifiedBy === task.createdBy || (task.assignedWorkerId && verifiedBy === task.assignedWorkerId)) {
        throw new Error(`Reviewer Independence Violation: Task creator/worker (${verifiedBy}) cannot verify their own evidence.`);
      }
      hasIndependentReviewer = true;
    }

    // 2. Validate Artifact if supplied
    let hasValidArtifact = false;
    let artifactRejection: string | undefined;
    if (artifactPath) {
      const artRes = this.validateArtifact(task, artifactPath, verifiedBy);
      if (artRes.valid) {
        hasValidArtifact = true;
      } else {
        artifactRejection = artRes.reason;
      }
    }

    // 3. Validate Execution if supplied
    let hasValidExecution = false;
    let execRejection: string | undefined;
    if (executionId) {
      const execRes = this.validateExecution(task, executionId);
      if (execRes.valid) {
        hasValidExecution = true;
      } else {
        execRejection = execRes.reason;
      }
    }

    // 4. Validate Findings if supplied
    let hasValidFindings = false;
    let findingsRejection: string | undefined;
    if (findingIds && findingIds.length > 0) {
      const findRes = this.validateFindings(task, findingIds);
      if (findRes.valid) {
        hasValidFindings = true;
      } else {
        findingsRejection = findRes.reason;
      }
    }

    // 5. Deliverable text check
    const isDeliverableEmptyOrTrivial = 
      !deliverable || 
      deliverable.trim().length === 0 || 
      /^(done|completed|ok|finished|exit 0)\s*$/i.test(deliverable.trim());

    // Compute verdict
    let verdict: EvidenceVerdict = requestedVerdict;
    let rejectionReason: string | undefined = artifactRejection || execRejection || findingsRejection;

    if (rejectionReason) {
      verdict = 'unproven';
    } else if (isDeliverableEmptyOrTrivial && !hasValidArtifact && !hasValidExecution && !hasValidFindings) {
      verdict = 'unproven';
      rejectionReason = 'Claimed completion lacks substantive evidence, artifacts, or execution proof.';
    } else if (verdict === 'proven' && !hasIndependentReviewer && !hasValidArtifact && !hasValidExecution && !hasValidFindings) {
      // Ordinary text deliverable alone without independent reviewer verification, execution proof, or verified artifacts MUST remain unproven
      verdict = 'unproven';
      rejectionReason = 'Completion claim with text deliverable remains unproven pending independent verification, execution proof, or verified artifact.';
    }

    let proofSummary = options?.evidence?.proofSummary || '';
    if (!proofSummary) {
      if (verdict === 'proven') {
        proofSummary = deliverable ? `Verified deliverable: ${deliverable.slice(0, 100)}...` : 'Evidence verified with valid supporting artifacts.';
      } else if (verdict === 'open') {
        proofSummary = 'Verification is pending independent review.';
      } else {
        proofSummary = rejectionReason || 'Task completed without sufficient verifiable proof.';
      }
    } else if (rejectionReason && !proofSummary.includes(rejectionReason)) {
      proofSummary = `${rejectionReason} ${proofSummary}`;
    }

    return {
      valid: verdict === 'proven',
      verdict,
      proofSummary,
      rejectionReason,
      hasValidArtifact,
      hasValidExecution,
      hasValidFindings,
      hasIndependentReviewer
    };
  }
}

