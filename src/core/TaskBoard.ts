import { EventEmitter } from 'events';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { Department, EvidenceVerdict, SubTask, Task, TaskEvidence, TaskEvidenceRecord, TaskPriority, TaskReview, TaskStatus } from './types';
import { TaskPersistence } from './TaskPersistence';
import { BlockedWorkforceRecovery } from './BlockedWorkforceRecovery';
import { PersistenceConfig } from './PersistenceConfig';
import { EvidenceValidator } from './EvidenceValidator';
import { TrustedExecutiveAuth, ExecutiveGrant } from './TrustedExecutiveAuth';

export class TaskBoard {
  private static readonly BLOCKED_ESCALATION_WINDOW_MS = 15 * 60 * 1000;
  private tasks: Map<string, Task> = new Map();
  private bus: EventEmitter;
  private evidenceValidator: EvidenceValidator = new EvidenceValidator();

  /**
   * Validates that an artifact path resolves within approved filesystem storage boundaries
   * and does not escape via symbolic links.
   */
  public static isApprovedArtifactPath(filePath: string): boolean {
    return EvidenceValidator.isApprovedArtifactPath(filePath);
  }

  public setEvidenceValidator(validator: EvidenceValidator): void {
    this.evidenceValidator = validator;
  }

  public getEvidenceValidator(): EvidenceValidator {
    return this.evidenceValidator;
  }

  constructor(bus: EventEmitter, evidenceValidator?: EvidenceValidator) {
    this.bus = bus;
    if (evidenceValidator) {
      this.evidenceValidator = evidenceValidator;
    }

    const persisted = TaskPersistence.load();
    if (persisted.tasks && persisted.tasks.length > 0) {
      for (const t of persisted.tasks) {
        this.tasks.set(t.id, t);
      }
    } else {
      this.seedInitialTasks();
    }
  }

  private persist(): void {
    TaskPersistence.save({
      version: '1.0.0',
      tasks: Array.from(this.tasks.values()),
      updatedAt: new Date().toISOString()
    });
  }

  public createTask(
    title: string,
    description: string,
    department: Department = 'Security Operations',
    priority: TaskPriority = 'medium',
    createdBy: string = 'User',
    options?: {
      engagementId?: string;
      dependsOn?: string[];
      acceptanceCriteria?: string[];
      reviewers?: string[];
      assignedManagerId?: string;
      assignedLeadId?: string;
      assignedWorkerId?: string;
      requiredSkillId?: string;
      requiredCapabilities?: string[];
    }
  ): Task {
    const id = `task-${Date.now().toString().slice(-6)}-${Math.random().toString(36).substring(2, 5)}`;
    const task: Task = {
      id,
      title,
      description,
      department,
      priority,
      status: 'backlog',
      createdBy,
      engagementId: options?.engagementId,
      dependsOn: options?.dependsOn || [],
      acceptanceCriteria: options?.acceptanceCriteria || [],
      evidenceRefs: [],
      reviewers: options?.reviewers || [],
      assignedManagerId: options?.assignedManagerId,
      assignedLeadId: options?.assignedLeadId,
      assignedWorkerId: options?.assignedWorkerId,
      requiredSkillId: options?.requiredSkillId,
      requiredCapabilities: options?.requiredCapabilities,
      delegationPath: options?.assignedManagerId ? [options.assignedManagerId] : [],
      subtasks: [],
      reviews: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    if (options?.assignedLeadId && !task.delegationPath.includes(options.assignedLeadId)) {
      task.delegationPath.push(options.assignedLeadId);
    }
    if (options?.assignedWorkerId && !task.delegationPath.includes(options.assignedWorkerId)) {
      task.delegationPath.push(options.assignedWorkerId);
    }

    this.tasks.set(id, task);
    this.persist();

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'task:created',
      timestamp: task.createdAt,
      taskId: id,
      message: `New office initiative logged: "${title}" [${department}] Priority: ${priority}${task.engagementId ? ` (Engagement: ${task.engagementId})` : ''}`,
      data: task
    });

    return task;
  }

  public getTask(id: string): Task | undefined {
    return this.tasks.get(id);
  }

  public getAllTasks(): Task[] {
    return Array.from(this.tasks.values());
  }

  public getTasksForEngagement(engagementId: string): Task[] {
    return Array.from(this.tasks.values()).filter(t => t.engagementId === engagementId);
  }

  public getDependentTasks(taskId: string): Task[] {
    return Array.from(this.tasks.values()).filter(t => t.dependsOn && t.dependsOn.includes(taskId));
  }

  public checkDependencies(taskId: string): { satisfied: boolean; pendingTasks: Task[]; reasons: string[] } {
    const task = this.tasks.get(taskId);
    if (!task || !task.dependsOn || task.dependsOn.length === 0) {
      return { satisfied: true, pendingTasks: [], reasons: [] };
    }

    const pendingTasks: Task[] = [];
    const reasons: string[] = [];

    for (const depId of task.dependsOn) {
      const depTask = this.tasks.get(depId);
      if (!depTask) {
        reasons.push(`Prerequisite task "${depId}" does not exist`);
      } else if (depTask.status !== 'completed') {
        pendingTasks.push(depTask);
        reasons.push(`Prerequisite task "${depTask.title}" is in status "${depTask.status}" (must be completed)`);
      }
    }

    return {
      satisfied: pendingTasks.length === 0 && reasons.length === 0,
      pendingTasks,
      reasons
    };
  }

  public updateStatus(
    id: string, 
    status: TaskStatus, 
    logMessage?: string,
    options?: {
      executiveGrant?: ExecutiveGrant;
    }
  ): Task {
    const task = this.tasks.get(id);
    if (!task) throw new Error(`Task with ID ${id} not found.`);

    // Enforce dependencies if transitioning into active or completed statuses
    if (status === 'in_progress' || status === 'completed' || status === 'worker_submitted' || status === 'lead_approved') {
      const depCheck = this.checkDependencies(id);
      if (!depCheck.satisfied) {
        task.status = 'blocked';
        task.blockReason = `Cannot transition to "${status}": blocked by prerequisites: ${depCheck.pendingTasks.map(t => t.title).join(', ')}`;
        this.applyBlockedRecoveryMetadata(task, `Resolve prerequisites: ${depCheck.reasons.join('; ')}`);
        task.updatedAt = new Date().toISOString();
        this.persist();

        this.bus.emit('office_event', {
          id: Math.random().toString(36).substring(2, 9),
          type: 'task:progress',
          timestamp: task.updatedAt,
          taskId: id,
          message: `🚨 Task "${task.title}" is BLOCKED by unfinished dependencies: ${depCheck.reasons.join('; ')}`
        });

        return task;
      }
    }

    if (status === 'completed') {
      // Phase Q & Q.2: Check for unresolved blocking reviewer findings
      const blockingReview = task.reviews.find(r => r.isReviewerClass && r.status === 'rejected' && r.isBlocking !== false);
      if (blockingReview) {
        const verification = TrustedExecutiveAuth.verifyAndConsumeGrant(options?.executiveGrant, task.id, 'complete_task');
        if (!verification.valid || !verification.grant) {
          throw new Error(
            `Blocking Reviewer Finding: Initiative "${task.title}" cannot transition to completed while blocking findings from independent reviewer "${blockingReview.reviewerName}" remain unresolved. Requires trusted server-side executive authorization (${verification.error || 'No valid grant provided'}).`
          );
        }
        blockingReview.isBlocking = false;
        blockingReview.feedback += `\n[EXECUTIVE RISK ACCEPTED]: Formally resolved and signed off by ${verification.identityType} (${verification.principalId}) - Reason: ${verification.grant.reason} [Grant: ${verification.grant.grantId}].`;
      }
    }

    if (status !== 'blocked') this.resolveBlockedRecovery(task, status);
    task.status = status;
    task.updatedAt = new Date().toISOString();
    if (status === 'blocked') {
      task.blockReason ||= logMessage;
      this.applyBlockedRecoveryMetadata(task, logMessage || task.blockReason || 'Lead must classify the blocker and define a recovery action.');
    }
    if (status === 'completed') {
      task.executionStatus = 'completed';
      task.blockReason = undefined;
      // Phase P: Evidence verification guard - completion claim alone defaults to unproven if no evidence attached
      if (!task.evidence) {
        task.evidence = {
          verdict: 'unproven',
          proofSummary: 'Task completed without verified deliverable, execution artifact, or proof.',
          verifiedAt: task.updatedAt
        };
        task.evidenceVerdict = 'unproven';
      } else if (task.evidence.verdict === 'proven') {
        const valRes = this.evidenceValidator.validate(task, {
          deliverable: task.deliverable,
          evidence: task.evidence,
          verifiedBy: task.evidence.verifiedBy
        });
        if (valRes.verdict !== 'proven') {
          task.evidence.verdict = 'unproven';
          task.evidenceVerdict = 'unproven';
          task.evidence.proofSummary = valRes.proofSummary || 'Unsupported completion claim demoted to unproven: lacks independent review, verified artifact, or execution proof.';
        }
      }
      // Evaluate downstream dependent tasks for unblocking
      this.evaluateDownstreamTasks(task.id);
    } else if (status === 'in_progress' || status === 'backlog') {
      // Reopened or retried task: cannot retain proven completion evidence
      if (task.evidence?.verdict === 'proven') {
        task.evidence.verdict = 'open';
        task.evidenceVerdict = 'open';
        task.evidence.proofSummary = 'Task reopened for active work; previous evidence verification held open.';
      }
    } else if (status === 'rejected' || status === 'blocked') {
      if (!task.evidence) {
        task.evidence = {
          verdict: 'unproven',
          proofSummary: logMessage || `Task marked as ${status}.`,
          verifiedAt: task.updatedAt
        };
        task.evidenceVerdict = 'unproven';
      } else if (task.evidence.verdict === 'proven') {
        task.evidence.verdict = 'unproven';
        task.evidenceVerdict = 'unproven';
        task.evidence.proofSummary = logMessage || `Task transitioned to ${status}; previous completion evidence invalidated.`;
      }
    }

    this.persist();

    if (logMessage) {
      this.bus.emit('office_event', {
        id: Math.random().toString(36).substring(2, 9),
        type: 'task:progress',
        timestamp: task.updatedAt,
        taskId: id,
        message: logMessage
      });
    }

    return task;
  }

  private applyBlockedRecoveryMetadata(task: Task, recoveryAction: string): void {
    const now = Date.now();
    if (!task.blockedAt || task.escalationStatus === 'resolved') {
      task.blockedAt = new Date(now).toISOString();
      task.escalationDeadline = new Date(now + TaskBoard.BLOCKED_ESCALATION_WINDOW_MS).toISOString();
      task.escalationStatus = 'pending';
      task.escalatedAt = undefined;
      task.escalationTrigger = undefined;
      task.recoveryOwnerId = undefined;
    }
    task.recoveryOwnerId ||= task.assignedLeadId || task.assignedManagerId || task.assignedWorkerId || 'mgr-ava';
    task.recoveryAction = recoveryAction;
    task.executionStatus = 'blocked';
  }

  private resolveBlockedRecovery(task: Task, status: TaskStatus): void {
    if (task.status !== 'blocked') return;
    task.blockReason = undefined;
    if (task.escalationStatus) task.escalationStatus = 'resolved';
    if (task.executionStatus === 'blocked' || task.executionStatus === 'failed') {
      task.executionStatus = status === 'in_progress' ? 'running' : undefined;
    }
  }

  /** Escalate every overdue blocker during the normal workplace tick. */
  public escalateOverdueBlockedTasks(nowMs: number = Date.now()): Task[] {
    const escalated: Task[] = [];
    const recovery = new BlockedWorkforceRecovery();
    let tasks: Task[] | undefined;
    let changed = false;
    for (const task of this.tasks.values()) {
      if (task.status !== 'blocked' || task.escalationStatus === 'escalated') continue;
      const classification = recovery.classifyBlockedTask(task, tasks ??= this.getAllTasks());

      if (!Number.isFinite(Date.parse(task.blockedAt || ''))) {
        const lastUpdate = Date.parse(task.updatedAt) || Date.parse(task.createdAt);
        task.blockedAt = new Date(Number.isFinite(lastUpdate) ? lastUpdate : nowMs).toISOString();
        changed = true;
      }
      if (!task.recoveryOwnerId || !task.recoveryAction || !Number.isFinite(Date.parse(task.escalationDeadline || '')) || task.escalationStatus !== 'pending') {
        const blockedAtMs = Date.parse(task.blockedAt || '');
        task.recoveryOwnerId ||= task.assignedLeadId || task.assignedManagerId || task.assignedWorkerId || 'mgr-ava';
        task.recoveryAction ||= classification.recommendedAction;
        if (!Number.isFinite(Date.parse(task.escalationDeadline || ''))) {
          task.escalationDeadline = new Date(
            (Number.isFinite(blockedAtMs) ? blockedAtMs : nowMs) + TaskBoard.BLOCKED_ESCALATION_WINDOW_MS
          ).toISOString();
        }
        task.escalationStatus = 'pending';
        changed = true;
      }

      if (classification.escalationRequired || Date.parse(task.escalationDeadline!) <= nowMs) {
        if (!classification.hasValidOwner) task.recoveryOwnerId = 'mgr-ava';
        task.escalationStatus = 'escalated';
        task.escalatedAt = new Date(nowMs).toISOString();
        task.escalationTrigger = classification.escalationRequired ? 'immediate' : 'deadline';
        escalated.push(task);
        changed = true;
      }
    }

    if (changed) this.persist();
    if (escalated.length > 0) {
      this.bus.emit('office_event', {
        id: Math.random().toString(36).substring(2, 9),
        type: 'task:blockers_escalated',
        timestamp: new Date(nowMs).toISOString(),
        message: `Escalated ${escalated.length} overdue blocked task(s) to their recovery owners.`,
        data: { taskIds: escalated.map(task => task.id), owners: escalated.map(task => ({
          taskId: task.id, ownerId: task.recoveryOwnerId
        })) }
      });
    }
    return escalated;
  }

  private evaluateDownstreamTasks(completedTaskId: string): void {
    const downstream = this.getDependentTasks(completedTaskId);
    for (const dep of downstream) {
      if (dep.status === 'blocked' && dep.blockReason?.includes('prerequisites')) {
        const check = this.checkDependencies(dep.id);
        if (check.satisfied) {
          this.resolveBlockedRecovery(dep, 'backlog');
          dep.status = 'backlog';
          dep.updatedAt = new Date().toISOString();
          this.bus.emit('office_event', {
            id: Math.random().toString(36).substring(2, 9),
            type: 'task:progress',
            timestamp: dep.updatedAt,
            taskId: dep.id,
            message: `✔ All dependencies satisfied for "${dep.title}". Ready for execution.`
          });
        }
      }
    }
  }

  public addSubtask(taskId: string, title: string, description: string, workerId: string): SubTask {
    const task = this.tasks.get(taskId);
    if (!task) throw new Error(`Task ${taskId} not found.`);

    const subtask: SubTask = {
      id: `sub-${Math.random().toString(36).substring(2, 7)}`,
      title,
      description,
      assignedWorkerId: workerId,
      status: 'pending'
    };

    task.subtasks.push(subtask);
    task.updatedAt = new Date().toISOString();
    this.persist();
    return subtask;
  }

  public completeSubtask(taskId: string, subtaskId: string, result: string): void {
    const task = this.tasks.get(taskId);
    if (!task) return;

    const sub = task.subtasks.find(s => s.id === subtaskId);
    if (sub) {
      sub.status = 'completed';
      sub.result = result;
      sub.completedAt = new Date().toISOString();
    }
    task.updatedAt = new Date().toISOString();
    this.persist();
  }

  public addEvidence(
    taskId: string, 
    evidenceRef: string,
    metadata?: { executionId?: string; artifactPath?: string; verdict?: EvidenceVerdict }
  ): void {
    const task = this.tasks.get(taskId);
    if (task) {
      if (!task.evidenceRefs) task.evidenceRefs = [];
      task.evidenceRefs.push(evidenceRef);
      if (metadata) {
        if (!task.evidence) {
          task.evidence = {
            verdict: metadata.verdict || 'open',
            executionId: metadata.executionId,
            artifactPath: metadata.artifactPath,
            proofSummary: evidenceRef,
            verifiedAt: new Date().toISOString()
          };
          task.evidenceVerdict = metadata.verdict || 'open';
        } else {
          if (metadata.executionId) task.evidence.executionId = metadata.executionId;
          if (metadata.artifactPath) task.evidence.artifactPath = metadata.artifactPath;
          if (metadata.verdict) {
            task.evidence.verdict = metadata.verdict;
            task.evidenceVerdict = metadata.verdict;
          }
        }
      }
      task.updatedAt = new Date().toISOString();
      this.persist();
    }
  }

  /**
   * Phase P: Complete a task with formal evidence evaluation (Hermes Virtual Office pattern).
   * Distinguishes 'proven' (substantive proof), 'unproven' (claim without proof), and 'open' (pending review).
   */
  public completeTask(
    id: string,
    deliverable?: string,
    options?: {
      evidence?: Partial<TaskEvidence>;
      reviewerId?: string;
      verifiedBy?: string;
      executiveGrant?: ExecutiveGrant;
      executiveAuth?: {
        authenticated: boolean;
        agentId: string;
      };
    }
  ): Task {
    const task = this.tasks.get(id);
    if (!task) throw new Error(`Task with ID ${id} not found.`);

    if (deliverable) {
      task.deliverable = deliverable;
    }

    const verifiedBy = options?.verifiedBy || options?.reviewerId;

    // Strict Reviewer Independence: Author/Worker cannot verify their own work if reviewer signoff is claimed
    if (verifiedBy && (verifiedBy === task.createdBy || (task.assignedWorkerId && verifiedBy === task.assignedWorkerId))) {
      throw new Error(`Reviewer Independence Violation: Task creator/worker (${verifiedBy}) cannot verify their own evidence.`);
    }

    // Phase Q & Q.1 & Q.2: Check for unresolved blocking reviewer findings
    const blockingReview = task.reviews.find(r => r.isReviewerClass && r.status === 'rejected' && r.isBlocking !== false);
    if (blockingReview) {
      const verification = TrustedExecutiveAuth.verifyAndConsumeGrant(options?.executiveGrant, task.id, 'complete_task');
      if (!verification.valid || !verification.grant) {
        throw new Error(
          `Blocking Reviewer Finding: Initiative "${task.title}" cannot be completed while blocking findings from independent reviewer "${blockingReview.reviewerName}" remain unresolved. Requires trusted server-side executive authorization (${verification.error || 'No valid grant provided'}).`
        );
      }

      blockingReview.isBlocking = false;
      blockingReview.feedback += `\n[EXECUTIVE RISK ACCEPTED]: Formally resolved and signed off by ${verification.identityType} (${verification.principalId}) - Reason: ${verification.grant.reason} [Grant: ${verification.grant.grantId}].`;
    }

    // Phase P.3: Validate evidence references against real records and boundaries via EvidenceValidator
    const validation = this.evidenceValidator.validate(task, {
      deliverable,
      evidence: options?.evidence,
      reviewerId: options?.reviewerId,
      verifiedBy: options?.verifiedBy
    });

    const verdict = validation.verdict;
    const proofSummary = validation.proofSummary;
    const artifactPath = options?.evidence?.artifactPath;
    const executionId = options?.evidence?.executionId;
    const findingIds = options?.evidence?.findingIds;

    const evidenceRecord: TaskEvidence = {
      verdict,
      proofSummary,
      artifactPath,
      findingIds,
      executionId,
      verifiedAt: new Date().toISOString(),
      verifiedBy,
      records: options?.evidence?.records || [
        {
          id: `ev-${Date.now().toString().slice(-6)}-${Math.random().toString(36).substring(2, 5)}`,
          taskId: id,
          verdict,
          executionId,
          artifactPath,
          proofSummary,
          verifiedBy,
          verifiedAt: new Date().toISOString()
        }
      ]
    };

    task.evidence = evidenceRecord;
    task.evidenceVerdict = verdict;

    return this.updateStatus(id, 'completed', `✔ Task "${task.title}" completed [Evidence: ${verdict.toUpperCase()}]`, {
      executiveGrant: options?.executiveGrant
    });
  }

  /**
   * Phase P: Independent evidence verification signoff (enforces author !== reviewer).
   */
  public verifyEvidence(
    taskId: string,
    verification: {
      verdict: EvidenceVerdict;
      proofSummary?: string;
      verifiedBy: string;
      artifactPath?: string;
      notes?: string;
    }
  ): Task {
    const task = this.tasks.get(taskId);
    if (!task) throw new Error(`Task with ID ${taskId} not found.`);

    // Strict Reviewer Independence: Author/Worker cannot peer-review or verify their own work
    if (verification.verifiedBy === task.createdBy || (task.assignedWorkerId && verification.verifiedBy === task.assignedWorkerId)) {
      throw new Error(`Reviewer Independence Violation: Agent "${verification.verifiedBy}" cannot verify evidence for their own initiative.`);
    }

    let verdict = verification.verdict;
    let proofSummary = verification.proofSummary || '';

    // If an artifact path is provided, validate containment, symlinks, and existence
    if (verification.artifactPath) {
      const artRes = this.evidenceValidator.validateArtifact(task, verification.artifactPath, verification.verifiedBy);
      if (!artRes.valid) {
        verdict = 'unproven';
        proofSummary = artRes.reason || 'Artifact validation failed.';
      }
    }

    if (!proofSummary) {
      proofSummary = verdict === 'proven' 
        ? `Evidence verified by ${verification.verifiedBy}` 
        : `Evidence marked ${verdict} by ${verification.verifiedBy}`;
    }

    const rec: TaskEvidenceRecord = {
      id: `ev-${Date.now().toString().slice(-6)}-${Math.random().toString(36).substring(2, 5)}`,
      taskId,
      verdict,
      artifactPath: verification.artifactPath,
      proofSummary,
      verifiedBy: verification.verifiedBy,
      verifiedAt: new Date().toISOString(),
      notes: verification.notes
    };

    const existingRecords = task.evidence?.records || [];
    task.evidence = {
      verdict,
      proofSummary,
      artifactPath: verification.artifactPath || task.evidence?.artifactPath,
      findingIds: task.evidence?.findingIds,
      executionId: task.evidence?.executionId,
      verifiedAt: new Date().toISOString(),
      verifiedBy: verification.verifiedBy,
      records: [...existingRecords, rec]
    };
    task.evidenceVerdict = verdict;
    task.updatedAt = new Date().toISOString();
    this.persist();

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'task:progress',
      timestamp: task.updatedAt,
      taskId,
      message: `🔍 Evidence Signoff for "${task.title}": [${verdict.toUpperCase()}] signed by ${verification.verifiedBy}`
    });

    return task;
  }

  public addReview(
    taskId: string, 
    review: TaskReview,
    callerAuth?: { authenticatedAgentId?: string }
  ): void {
    const task = this.tasks.get(taskId);
    if (!task) return;

    // Strict Anti-Impersonation: Caller identity must match claimed reviewer ID
    if (callerAuth?.authenticatedAgentId && callerAuth.authenticatedAgentId !== review.reviewerId) {
      throw new Error(`Reviewer Impersonation Violation: Caller "${callerAuth.authenticatedAgentId}" cannot submit review claiming identity of "${review.reviewerId}".`);
    }

    // Strict Reviewer Independence: Author/worker cannot review their own initiative
    if (review.reviewerId === task.createdBy || (task.assignedWorkerId && review.reviewerId === task.assignedWorkerId)) {
      throw new Error(`Reviewer Independence Violation: Agent "${review.reviewerName}" cannot review their own initiative.`);
    }

    task.reviews.push(review);
    task.updatedAt = new Date().toISOString();

    // Phase Q: Reviewer-class blocking findings transition task to blocked
    if (review.isReviewerClass && review.status === 'rejected') {
      task.status = 'blocked';
      task.blockReason = `Blocking finding from independent reviewer ${review.reviewerName}: ${review.feedback}`;
      this.applyBlockedRecoveryMetadata(task, task.blockReason);
    }

    this.persist();
  }

  public blockTask(id: string, reason: string): Task {
    const task = this.tasks.get(id);
    if (!task) throw new Error(`Task with ID ${id} not found.`);

    task.status = 'blocked';
    task.blockReason = reason;
    this.applyBlockedRecoveryMetadata(task, reason);
    task.updatedAt = new Date().toISOString();
    this.persist();

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'task:progress',
      timestamp: task.updatedAt,
      taskId: id,
      message: `🚨 Task "${task.title}" is BLOCKED: ${reason}`
    });

    return task;
  }

  public unblockTask(
    id: string, 
    resumeStatus: TaskStatus = 'in_progress',
    options?: {
      unblockedBy?: string;
      executiveGrant?: ExecutiveGrant;
      executiveAuth?: {
        authenticated: boolean;
        agentId: string;
      };
    }
  ): Task {
    const task = this.tasks.get(id);
    if (!task) throw new Error(`Task with ID ${id} not found.`);

    if (resumeStatus === 'blocked') throw new Error('An unblock must resume to a non-blocked status.');
    const dependencies = this.checkDependencies(id);
    if (resumeStatus !== 'backlog' && !dependencies.satisfied) {
      throw new Error(`Unresolved prerequisites: ${dependencies.reasons.join(', ')}`);
    }

    // Phase Q.1 & Q.2: Enforce that blocking reviewer findings cannot be bypassed via unblockTask without Chief Executive authorization
    const blockingReview = task.reviews.find(r => r.isReviewerClass && r.status === 'rejected' && r.isBlocking !== false);
    if (blockingReview) {
      const verification = TrustedExecutiveAuth.verifyAndConsumeGrant(options?.executiveGrant, task.id, 'unblock_task');
      if (!verification.valid || !verification.grant) {
        throw new Error(
          `Blocking Reviewer Finding: Initiative "${task.title}" cannot be unblocked while blocking findings from independent reviewer "${blockingReview.reviewerName}" remain unresolved. Chief Executive authorization required (${verification.error || 'No valid grant provided'}).`
        );
      }

      blockingReview.isBlocking = false;
      blockingReview.feedback += `\n[EXECUTIVE OVERRIDE]: Unblocked and resumed by ${verification.identityType} (${verification.principalId}) - Reason: ${verification.grant.reason} [Grant: ${verification.grant.grantId}].`;
    }

    this.resolveBlockedRecovery(task, resumeStatus);
    task.status = resumeStatus;
    task.blockReason = undefined;
    task.updatedAt = new Date().toISOString();
    this.persist();

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'task:progress',
      timestamp: task.updatedAt,
      taskId: id,
      message: `✔ Task "${task.title}" is unblocked and resumed (${resumeStatus}).`
    });

    return task;
  }

  public seedInitialTasks(): void {
    if (this.tasks.size > 0) return;

    const now = Date.now();

    // 1. Engineering: In Progress
    const t1: Task = {
      id: 'task-eng-101',
      title: 'Distributed Redis Lock & Lease Renewal Engine',
      description: 'Implement distributed locking algorithm with atomic token leases and automatic renewal heartbeat to guarantee high availability on island edge cluster.',
      department: 'Engineering & Automation',
      priority: 'high',
      status: 'in_progress',
      createdBy: 'Ava Stone (Manager)',
      assignedManagerId: 'mgr-ava',
      assignedLeadId: 'lead-alex',
      assignedWorkerId: 'dev-devon',
      delegationPath: ['mgr-ava', 'lead-alex', 'dev-devon'],
      dependsOn: [],
      subtasks: [
        {
          id: 'sub-eng-1',
          title: 'Design distributed lock key schema and atomic Lua script',
          description: 'Ensure atomic check-and-set semantics for acquire and release operations.',
          assignedWorkerId: 'dev-devon',
          status: 'completed',
          result: 'Implemented atomic Lua script with SHA1 caching and millisecond lease TTL.',
          completedAt: new Date(now - 3600000 * 2).toISOString()
        },
        {
          id: 'sub-eng-2',
          title: 'Benchmark lock acquisition throughput under 1,000 concurrent leases',
          description: 'Measure deadlock immunity and lease expiry recovery.',
          assignedWorkerId: 'dev-devon',
          status: 'in_progress'
        }
      ],
      reviews: [],
      createdAt: new Date(now - 3600000 * 4).toISOString(),
      updatedAt: new Date(now - 3600000 * 1.5).toISOString()
    };
    this.tasks.set(t1.id, t1);

    // 2. Security: Review
    const t2: Task = {
      id: 'task-sec-102',
      title: 'API Authentication Token Expiration & Replay Pentest',
      description: 'Probe authentication middleware for edge-case nonce replay attacks and verify token revocation propagation speed.',
      department: 'Security Operations',
      priority: 'urgent',
      status: 'review_by_lead',
      createdBy: 'Marcus Brody (QA Lead)',
      assignedManagerId: 'mgr-ava',
      assignedLeadId: 'lead-marcus',
      assignedWorkerId: 'qa-chloe',
      delegationPath: ['mgr-ava', 'lead-marcus', 'qa-chloe'],
      dependsOn: [],
      subtasks: [
        {
          id: 'sub-sec-1',
          title: 'Automated fuzz testing against authorization bearer header',
          description: 'Send malformed, expired, and duplicate tokens concurrently.',
          assignedWorkerId: 'qa-chloe',
          status: 'completed',
          result: 'Discovered token race condition under 200+ rps. Patched with distributed nonce verification.',
          completedAt: new Date(now - 3600000 * 3).toISOString()
        },
        {
          id: 'sub-sec-2',
          title: 'Draft zero-trust security audit deliverable',
          description: 'Document boundary test coverage and remediation roadmap.',
          assignedWorkerId: 'qa-chloe',
          status: 'completed',
          result: 'Completed comprehensive audit report with 100% boundary test passing.',
          completedAt: new Date(now - 3600000 * 1.8).toISOString()
        }
      ],
      reviews: [
        {
          reviewerId: 'lead-marcus',
          reviewerName: 'Marcus Brody',
          reviewerRole: 'TEAM_LEAD',
          status: 'changes_requested',
          feedback: 'Verify that token revocation propagates to island edge caching nodes within 250ms before final approval.',
          timestamp: new Date(now - 3600000 * 1.2).toISOString()
        }
      ],
      createdAt: new Date(now - 3600000 * 5).toISOString(),
      updatedAt: new Date(now - 3600000 * 1.2).toISOString()
    };
    this.tasks.set(t2.id, t2);

    // 3. Research: In Progress
    const t3: Task = {
      id: 'task-res-103',
      title: 'OpenCode Multi-Modal Precision & Latency Benchmark',
      description: 'Benchmark free OpenCode checkpoints against synthetic evaluation datasets for semantic reasoning precision and tokens/sec velocity.',
      department: 'Research & Threat Intelligence',
      priority: 'medium',
      status: 'in_progress',
      createdBy: 'Dr. Elena Rostova',
      assignedManagerId: 'mgr-ava',
      assignedLeadId: 'lead-elena',
      assignedWorkerId: 'res-zara',
      delegationPath: ['mgr-ava', 'lead-elena', 'res-zara'],
      dependsOn: [],
      subtasks: [
        {
          id: 'sub-res-1',
          title: 'Curate 150 prompt evaluation corpus across 4 cognitive domains',
          description: 'Include multi-turn memory recall and code refactoring tasks.',
          assignedWorkerId: 'res-zara',
          status: 'completed',
          result: 'Curated 150 diverse test prompts with ground-truth verification assertions.',
          completedAt: new Date(now - 3600000 * 2.5).toISOString()
        },
        {
          id: 'sub-res-2',
          title: 'Execute comparative latency benchmarks across candidate models',
          description: 'Measure time-to-first-token and throughput stability.',
          assignedWorkerId: 'res-zara',
          status: 'in_progress'
        }
      ],
      reviews: [],
      createdAt: new Date(now - 3600000 * 6).toISOString(),
      updatedAt: new Date(now - 3600000 * 2.0).toISOString()
    };
    this.tasks.set(t3.id, t3);

    this.persist();
  }
}
