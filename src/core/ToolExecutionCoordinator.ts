import { EventEmitter } from 'events';
import crypto from 'crypto';
import { OrgChart } from './OrgChart';
import { EngagementService } from './EngagementService';
import { TaskBoard } from './TaskBoard';
import { ToolRegistry } from '../tools/ToolRegistry';
import { ScopeValidator } from './ScopeValidator';
import { ToolExecutionPersistence } from './ToolExecutionPersistence';
import { ToolExecutionRecord } from './types';
import { SkillRegistry } from '../skills/SkillRegistry';
import { ThreeLayerMemoryManager } from '../learning/ThreeLayerMemoryManager';
import { ToolGuardrailEngine } from './ToolGuardrailEngine';
import { SecretRedactor } from './SecretRedactor';
import { ExecutionPrincipalStore } from './ExecutionPrincipal';

export interface ExecuteParams {
  employeeId: string;
  toolName: string;
  toolParams: Record<string, any>;
  engagementId?: string;
  taskId?: string;
  hypothesisId?: string;
  skillId?: string;
  timeoutMs?: number;
  abortSignal?: AbortSignal;
  isRetry?: boolean;
  recursionDepth?: number;
  idempotencyKey?: string;
  throwOnPolicyError?: boolean;
}

export class ToolExecutionCoordinator {
  private static instance: ToolExecutionCoordinator;
  private executions: Map<string, ToolExecutionRecord> = new Map();
  private org: OrgChart;
  private engagements: EngagementService;
  private taskBoard: TaskBoard;
  private bus: EventEmitter;

  private static readonly REVIEWER_ALLOWED_READONLY_TOOLS = [
    'file_system',
    'code_audit',
    'dns_recon',
    'web_search',
    'git_ops',
    'read_file',
    'grep_search',
    'file_search',
    'architecture_query',
    'ui_ux_search'
  ];

  constructor(org?: OrgChart, engagements?: EngagementService, taskBoard?: TaskBoard, bus?: EventEmitter) {
    this.bus = bus || new EventEmitter();
    this.org = org || new OrgChart(this.bus);
    this.engagements = engagements || new EngagementService(this.org, this.bus);
    this.taskBoard = taskBoard || new TaskBoard(this.bus);

    const persisted = ToolExecutionPersistence.load();
    for (const exec of persisted.executions) {
      this.executions.set(exec.id, exec);
    }
  }

  public static getInstance(): ToolExecutionCoordinator {
    if (!ToolExecutionCoordinator.instance) {
      ToolExecutionCoordinator.instance = new ToolExecutionCoordinator();
    }
    return ToolExecutionCoordinator.instance;
  }

  public static resetInstance(): void {
    ToolExecutionCoordinator.instance = new ToolExecutionCoordinator();
  }

  public configure(options: {
    org?: OrgChart;
    engagements?: EngagementService;
    taskBoard?: TaskBoard;
    bus?: EventEmitter;
  }): void {
    if (options.org) this.org = options.org;
    if (options.engagements) this.engagements = options.engagements;
    if (options.taskBoard) this.taskBoard = options.taskBoard;
    if (options.bus) this.bus = options.bus;
  }

  public getExecutions(filter?: {
    engagementId?: string;
    employeeId?: string;
    taskId?: string;
  }): ToolExecutionRecord[] {
    let list = Array.from(this.executions.values());
    if (filter?.engagementId) {
      list = list.filter(e => e.engagementId === filter.engagementId);
    }
    if (filter?.employeeId) {
      list = list.filter(e => e.employeeId === filter.employeeId);
    }
    if (filter?.taskId) {
      list = list.filter(e => e.taskId === filter.taskId);
    }
    return list;
  }

  public getExecution(id: string): ToolExecutionRecord | undefined {
    return this.executions.get(id);
  }

  private persist(): void {
    ToolExecutionPersistence.save({
      version: '1.0.0',
      executions: Array.from(this.executions.values()),
      updatedAt: new Date().toISOString()
    });
  }

  /**
   * Authoritative 10-step Execution and Policy Enforcement Pipeline.
   * Every tool call in the office must pass through this single boundary.
   */
  public async execute(params: ExecuteParams): Promise<ToolExecutionRecord> {
    const startedAt = new Date().toISOString();
    const startTime = Date.now();
    const throwOnPolicyError = params.throwOnPolicyError !== false;

    const buildPolicyFailure = (errorMessage: string): ToolExecutionRecord => {
      const id = `exec-${Date.now().toString().slice(-6)}-${Math.random().toString(36).substring(2, 5)}`;
      const completedAt = new Date().toISOString();
      const record: ToolExecutionRecord = {
        id,
        toolName: params.toolName || 'unknown_tool',
        employeeId: params.employeeId || 'unauthenticated',
        employeeName: 'Unauthenticated Caller',
        taskId: params.taskId,
        engagementId: params.engagementId,
        hypothesisId: params.hypothesisId,
        params: this.sanitizeParams(params.toolParams || {}),
        sanitizedOutput: `POLICY_DENIED: ${errorMessage}`,
        success: false,
        error: errorMessage,
        startedAt,
        completedAt,
        durationMs: Date.now() - startTime,
        guardrailStatus: 'unauthorized_retry',
        guardrailReason: errorMessage
      };
      this.executions.set(id, record);
      this.persist();
      return record;
    };

    // =========================================================================
    // STEP 1: Context Authentication & Structural Principal Binding
    // =========================================================================
    const activePrincipal = ExecutionPrincipalStore.get();
    let effectiveEmployeeId = params.employeeId;
    let effectiveRecursionDepth = params.recursionDepth ?? 0;

    if (activePrincipal) {
      // Structural binding invariant:
      // If an active execution principal is bound in the async call stack,
      // caller cannot supply a different employeeId (caller spoofing blocked).
      if (params.employeeId && params.employeeId.trim() !== activePrincipal.principalId) {
        const msg = `Context Authentication Error: Caller supplied employeeId "${params.employeeId}" does not match active execution principal "${activePrincipal.principalId}" (caller spoofing attempt blocked).`;
        if (throwOnPolicyError) throw new Error(msg);
        return buildPolicyFailure(msg);
      }
      effectiveEmployeeId = activePrincipal.principalId;

      // Recursion depth invariant:
      // Recursion depth cannot be reset to 0 by caller; it monotonically advances from the active principal
      effectiveRecursionDepth = activePrincipal.recursionDepth + 1;
    }

    if (!effectiveEmployeeId || typeof effectiveEmployeeId !== 'string' || !effectiveEmployeeId.trim()) {
      const msg = 'Context Authentication Error: Tool execution requires an authenticated employee context (missing employeeId).';
      if (throwOnPolicyError) throw new Error(msg);
      return buildPolicyFailure(msg);
    }

    const agent = this.org.getAgent(effectiveEmployeeId.trim());
    if (!agent) {
      const msg = `Agent with ID "${effectiveEmployeeId}" not found in organization.`;
      if (throwOnPolicyError) throw new Error(msg);
      return buildPolicyFailure(msg);
    }

    // Structural task binding: if taskId is provided and specific agents are assigned, verify caller is authorized for the task
    if (params.taskId) {
      const task = this.taskBoard.getTask(params.taskId);
      if (task) {
        const assignedStaff = [task.assignedWorkerId, task.assignedLeadId, task.assignedManagerId, ...(task.delegationPath || [])].filter(Boolean) as string[];
        if (assignedStaff.length > 0) {
          if (!assignedStaff.includes(agent.profile.id) && !agent.profile.permissions?.canAuthorizeEngagements) {
            const msg = `Context Authorization Error: Agent "${agent.profile.name}" (${agent.profile.id}) is not authorized for task "${task.id}". Task is assigned to ${task.assignedWorkerId || task.assignedLeadId || 'others'}.`;
            if (throwOnPolicyError) throw new Error(msg);
            return buildPolicyFailure(msg);
          }
        }
      }
    }

    // =========================================================================
    // STEP 2: Tool Name & Argument Normalization
    // =========================================================================
    const rawToolName = params.toolName;
    if (typeof rawToolName !== 'string' || !rawToolName.trim()) {
      const msg = 'Tool name must be a non-empty string.';
      if (throwOnPolicyError) throw new Error(msg);
      return buildPolicyFailure(msg);
    }

    const normalizedToolName = rawToolName.trim().toLowerCase();
    if (!/^[a-z0-9_-]+$/.test(normalizedToolName) || Object.prototype.hasOwnProperty.call(Object.prototype, normalizedToolName)) {
      const msg = `Invalid tool identifier: "${rawToolName}"`;
      if (throwOnPolicyError) throw new Error(msg);
      return buildPolicyFailure(msg);
    }

    const tool = ToolRegistry.get(normalizedToolName);
    if (!tool || tool.name.toLowerCase() !== normalizedToolName) {
      const msg = `Tool "${params.toolName}" not found in ToolRegistry.`;
      if (throwOnPolicyError) throw new Error(msg);
      return buildPolicyFailure(msg);
    }

    // =========================================================================
    // STEP 3: Organization Permissions
    // =========================================================================
    const perms = agent.profile.permissions;
    if (!perms || !perms.canExecuteTools) {
      const msg = `Agent "${agent.profile.name}" (${agent.profile.id}) lacks tool execution permissions (canExecuteTools: false).`;
      if (throwOnPolicyError) throw new Error(msg);
      return buildPolicyFailure(msg);
    }

    const allowed = perms.allowedTools || [];
    if (!allowed.includes('*') && !allowed.includes(normalizedToolName) && !allowed.includes(params.toolName)) {
      const msg = `Tool "${params.toolName}" is not permitted for ${agent.profile.name}. Allowed tools: ${allowed.join(', ') || 'None'}`;
      if (throwOnPolicyError) throw new Error(msg);
      return buildPolicyFailure(msg);
    }

    const isActive = Boolean(tool.isActiveTesting || params.toolParams?.activeProbe || params.toolParams?.activeTesting);
    const isReviewer = Boolean(agent.profile.isReviewerClass || agent.profile.agentClass === 'reviewer');

    // =========================================================================
    // STEP 4: Reviewer-Class Read-Only Invariants
    // =========================================================================
    if (isReviewer) {
      if (isActive) {
        const msg = `Reviewer Class Invariant: Reviewer agent "${agent.profile.name}" is strictly read-only and cannot execute active security testing tools.`;
        if (throwOnPolicyError) throw new Error(msg);
        return buildPolicyFailure(msg);
      }

      if (normalizedToolName === 'command_runner') {
        const msg = `Reviewer Class Invariant: Reviewer agent "${agent.profile.name}" cannot execute shell commands (command_runner). Reviewer agents are strictly read-only.`;
        if (throwOnPolicyError) throw new Error(msg);
        return buildPolicyFailure(msg);
      }

      if (normalizedToolName === 'file_system') {
        const action = params.toolParams?.action;
        if (action !== 'read' && action !== 'list') {
          const msg = `Reviewer Class Invariant: Reviewer agent "${agent.profile.name}" cannot perform mutating file operations (${action || 'write'}). Reviewer agents are strictly read-only.`;
          if (throwOnPolicyError) throw new Error(msg);
          return buildPolicyFailure(msg);
        }
      }

      if (normalizedToolName === 'git_ops') {
        const action = params.toolParams?.action;
        if (action !== 'diff' && action !== 'log') {
          const msg = `Reviewer Class Invariant: Reviewer agent "${agent.profile.name}" cannot perform mutating git operations (${action || 'mutating'}). Reviewer agents are strictly read-only.`;
          if (throwOnPolicyError) throw new Error(msg);
          return buildPolicyFailure(msg);
        }
      }

      if (!ToolExecutionCoordinator.REVIEWER_ALLOWED_READONLY_TOOLS.includes(normalizedToolName)) {
        const msg = `Reviewer Class Invariant: Tool "${params.toolName}" is not in the permitted read-only tools for Reviewer agent "${agent.profile.name}". Permitted tools: ${ToolExecutionCoordinator.REVIEWER_ALLOWED_READONLY_TOOLS.join(', ')}`;
        if (throwOnPolicyError) throw new Error(msg);
        return buildPolicyFailure(msg);
      }
    }

    if (isActive && !perms.canRunActiveTesting) {
      const msg = `Agent "${agent.profile.name}" lacks permission for active security testing (canRunActiveTesting: false).`;
      if (throwOnPolicyError) throw new Error(msg);
      return buildPolicyFailure(msg);
    }

    // =========================================================================
    // STEP 5: Skill Registry Allowed-Tool Validation
    // =========================================================================
    let effectiveSkillId = params.skillId;
    if (!effectiveSkillId && params.taskId) {
      const task = this.taskBoard.getTask(params.taskId);
      if (task && task.requiredSkillId) {
        effectiveSkillId = task.requiredSkillId;
      }
    }

    if (effectiveSkillId) {
      const skill = SkillRegistry.getInstance().getSkill(effectiveSkillId);
      if (!skill) {
        const msg = `Unknown Skill: Required skill "${effectiveSkillId}" is not registered in SkillRegistry. Execution failed closed.`;
        if (throwOnPolicyError) throw new Error(msg);
        return buildPolicyFailure(msg);
      }
      const skillAllowed = (skill.allowedTools || []).map(t => t.trim().toLowerCase());
      if (!skillAllowed.includes('*') && !skillAllowed.includes(normalizedToolName) && !skillAllowed.includes(params.toolName)) {
        const msg = `Unauthorized Tool: Tool "${params.toolName}" is not permitted for skill "${skill.id}". Allowed tools: ${skill.allowedTools.join(', ')}`;
        if (throwOnPolicyError) throw new Error(msg);
        return buildPolicyFailure(msg);
      }
    }

    // =========================================================================
    // STEP 6: Engagement, CIDR & SSRF Scope Authorization
    // =========================================================================
    const toolParams = params.toolParams ? { ...params.toolParams } : {};
    let target = toolParams.target || toolParams.domain || toolParams.host || toolParams.url;

    if (isActive) {
      let effectiveEngagementId = params.engagementId;
      if (!effectiveEngagementId && params.taskId) {
        const linkedTask = this.taskBoard.getTask(params.taskId);
        if (linkedTask && linkedTask.engagementId) {
          effectiveEngagementId = linkedTask.engagementId;
        }
      }
      if (!effectiveEngagementId) {
        const msg = `Engagement Required: Active security testing tools (${normalizedToolName}) cannot be executed without a formally authorized engagement.`;
        if (throwOnPolicyError) throw new Error(msg);
        return buildPolicyFailure(msg);
      }
      const engagement = this.engagements.getEngagement(effectiveEngagementId);
      if (!engagement) {
        const msg = `Engagement "${effectiveEngagementId}" not found.`;
        if (throwOnPolicyError) throw new Error(msg);
        return buildPolicyFailure(msg);
      }
      if (engagement.status !== 'authorized' || !engagement.scope.activeTestingAuthorized) {
        const msg = `Scope Violation for Engagement "${engagement.name}": Active testing is not authorized for this engagement.`;
        if (throwOnPolicyError) throw new Error(msg);
        return buildPolicyFailure(msg);
      }
      if (!target && engagement.scope.targets.length > 0) {
        target = engagement.scope.targets[0];
      }
      if (target) {
        const scopeCheck = ScopeValidator.validate(target, engagement.scope, true);
        if (!scopeCheck.allowed) {
          const msg = `Scope Violation for Engagement "${engagement.name}": ${scopeCheck.reason}`;
          if (throwOnPolicyError) throw new Error(msg);
          return buildPolicyFailure(msg);
        }
      }
      toolParams.scope = engagement.scope;
    } else if (params.engagementId) {
      const engagement = this.engagements.getEngagement(params.engagementId);
      if (!engagement) {
        const msg = `Engagement "${params.engagementId}" not found.`;
        if (throwOnPolicyError) throw new Error(msg);
        return buildPolicyFailure(msg);
      }

      if (!target && engagement.scope.targets.length > 0) {
        target = engagement.scope.targets[0];
      }

      if (target) {
        const scopeCheck = ScopeValidator.validate(target, engagement.scope, false);
        if (!scopeCheck.allowed) {
          const msg = `Scope Violation for Engagement "${engagement.name}": ${scopeCheck.reason}`;
          if (throwOnPolicyError) throw new Error(msg);
          return buildPolicyFailure(msg);
        }
      }
      toolParams.scope = engagement.scope;
    } else if (target) {
      const prohibited = ScopeValidator.isProhibitedOrPrivateDestination(target);
      const allowLocal = Boolean(toolParams.allowPrivateDestinations || process.env.NODE_ENV === 'test');
      if (prohibited.prohibited && !allowLocal) {
        const msg = `SSRF Violation: Target "${target}" is a prohibited destination (${prohibited.reason}).`;
        if (throwOnPolicyError) throw new Error(msg);
        return buildPolicyFailure(msg);
      }
    }

    // =========================================================================
    // STEP 7: Guardrail Evaluation (Cycles, Stalls, Recursion, Idempotency)
    // =========================================================================
    const guardrail = ToolGuardrailEngine.getInstance();
    const guardrailDecision = guardrail.evaluateInvocation({
      toolName: normalizedToolName,
      params: toolParams,
      employeeId: agent.profile.id,
      taskId: params.taskId,
      engagementId: params.engagementId,
      abortSignal: params.abortSignal,
      isRetry: params.isRetry,
      recursionDepth: effectiveRecursionDepth,
      timeoutMs: params.timeoutMs,
      isActiveTesting: isActive,
      idempotencyKey: params.idempotencyKey
    });

    const id = `exec-${Date.now().toString().slice(-6)}-${Math.random().toString(36).substring(2, 5)}`;

    if (!guardrailDecision.allowed) {
      const durationMs = Date.now() - startTime;
      const completedAt = new Date().toISOString();
      const errorMessage = `GUARDRAIL_${guardrailDecision.code}: ${guardrailDecision.reason}`;
      const sanitizedOutput = `GUARDRAIL_BLOCKED: ${errorMessage}`;

      const blockedRecord: ToolExecutionRecord = {
        id,
        toolName: params.toolName,
        employeeId: agent.profile.id,
        employeeName: agent.profile.name,
        taskId: params.taskId,
        engagementId: params.engagementId,
        hypothesisId: params.hypothesisId,
        target: target ? String(target) : undefined,
        isActiveTesting: isActive,
        params: this.sanitizeParams(toolParams),
        sanitizedOutput,
        success: false,
        error: errorMessage,
        startedAt,
        completedAt,
        durationMs,
        guardrailStatus: (guardrailDecision.code.toLowerCase() as any),
        guardrailReason: guardrailDecision.reason,
        fingerprint: guardrailDecision.fingerprint,
        idempotencyKey: params.idempotencyKey
      };

      this.executions.set(id, blockedRecord);
      this.persist();

      try {
        ThreeLayerMemoryManager.getInstance().recordExperience({
          taskId: params.taskId,
          executionId: id,
          employeeId: agent.profile.id,
          employeeName: agent.profile.name,
          department: agent.profile.department,
          outcome: 'failure',
          category: 'tool_call',
          summary: `Tool Guardrail Blocked: ${params.toolName} (${guardrailDecision.code})`,
          details: errorMessage.slice(0, 300),
          errorReason: errorMessage,
          durationMs,
          importance: 7,
          tags: ['tool-guardrail', guardrailDecision.code.toLowerCase(), params.toolName]
        });
      } catch {}

      if (params.taskId) {
        const evidenceRef = `evidence://${blockedRecord.id} [${params.toolName}] - BLOCKED [${guardrailDecision.code}]`;
        this.taskBoard.addEvidence(params.taskId, evidenceRef, {
          executionId: blockedRecord.id,
          verdict: 'unproven'
        });
      }

      return blockedRecord;
    }

    // =========================================================================
    // STEP 8: Timeout & True Cancellation Handling
    // =========================================================================
    let success = false;
    let sanitizedOutput = '';
    let errorMessage: string | undefined;
    let timedOut = false;
    let cancelled = false;
    let childData: any = undefined;

    if (!toolParams.taskId && params.taskId) toolParams.taskId = params.taskId;
    if (!toolParams.engagementId && params.engagementId) toolParams.engagementId = params.engagementId;
    if (!toolParams.employeeId && params.employeeId) toolParams.employeeId = params.employeeId;
    if (toolParams.isAuthorizedActiveTesting === undefined) toolParams.isAuthorizedActiveTesting = isActive;
    if (params.abortSignal) toolParams.abortSignal = params.abortSignal;

    const timeoutMs = params.timeoutMs || 30000;
    toolParams.timeoutMs = timeoutMs;

    let timeoutHandle: NodeJS.Timeout | undefined;
    const timeoutPromise = new Promise<{ success: boolean; output: string; error?: string }>((resolve) => {
      timeoutHandle = setTimeout(() => {
        timedOut = true;
        resolve({
          success: false,
          output: '',
          error: `Tool execution timed out after ${timeoutMs}ms (stall detected).`
        });
      }, timeoutMs);
    });

    let abortListener: (() => void) | undefined;
    const abortPromise = new Promise<{ success: boolean; output: string; error?: string }>((resolve) => {
      if (params.abortSignal) {
        if (params.abortSignal.aborted) {
          cancelled = true;
          resolve({
            success: false,
            output: '',
            error: 'Tool execution was cancelled.'
          });
        } else {
          abortListener = () => {
            cancelled = true;
            resolve({
              success: false,
              output: '',
              error: 'Tool execution was cancelled.'
            });
          };
          params.abortSignal.addEventListener('abort', abortListener, { once: true });
        }
      }
    });

    // =========================================================================
    // STEP 9: Secure Execution & Subprocess Dispatch
    // =========================================================================
    try {
      const execPromise = ExecutionPrincipalStore.run(
        {
          principalId: agent.profile.id,
          principalName: agent.profile.name,
          taskId: params.taskId,
          engagementId: params.engagementId,
          recursionDepth: effectiveRecursionDepth
        },
        () => tool.execute(toolParams)
      );

      const result = await Promise.race([
        execPromise,
        timeoutPromise,
        ...(params.abortSignal ? [abortPromise] : [])
      ]);

      if (timeoutHandle) clearTimeout(timeoutHandle);
      if (abortListener && params.abortSignal) {
        params.abortSignal.removeEventListener('abort', abortListener);
      }

      success = result.success;
      childData = (result as any).data;
      if (result.success) {
        sanitizedOutput = this.sanitizeData(result.output);
      } else {
        errorMessage = result.error || 'Tool reported non-zero execution error';
        sanitizedOutput = this.sanitizeData(result.output || errorMessage);
      }
    } catch (err: any) {
      if (timeoutHandle) clearTimeout(timeoutHandle);
      if (abortListener && params.abortSignal) {
        params.abortSignal.removeEventListener('abort', abortListener);
      }
      success = false;
      errorMessage = err.message || 'Execution threw unexpected exception';
      sanitizedOutput = `ERROR: ${errorMessage}`;
    }

    guardrail.recordExecutionOutcome(
      {
        toolName: normalizedToolName,
        params: toolParams,
        employeeId: agent.profile.id,
        taskId: params.taskId,
        idempotencyKey: params.idempotencyKey
      },
      { success, output: sanitizedOutput, error: errorMessage }
    );

    const durationMs = Date.now() - startTime;
    const completedAt = new Date().toISOString();

    const guardrailStatus = cancelled ? 'cancelled' : timedOut ? 'timeout' : 'allowed';
    const cancellationConfirmed = Boolean(
      cancelled || (childData && childData.cancellationConfirmed)
    );

    // =========================================================================
    // STEP 10: Attributable Audit Recording, Memory & Learning
    // =========================================================================
    const record: ToolExecutionRecord = {
      id,
      toolName: params.toolName,
      employeeId: agent.profile.id,
      employeeName: agent.profile.name,
      taskId: params.taskId,
      engagementId: params.engagementId,
      hypothesisId: params.hypothesisId,
      target: target ? String(target) : undefined,
      isActiveTesting: isActive,
      params: this.sanitizeParams(toolParams),
      sanitizedOutput,
      success,
      error: errorMessage,
      startedAt,
      completedAt,
      durationMs,
      guardrailStatus,
      guardrailReason: timedOut ? 'Tool execution exceeded budget timeout.' : cancelled ? 'Execution cancelled by caller.' : undefined,
      fingerprint: guardrailDecision.fingerprint,
      cancellationRequested: cancelled || Boolean(params.abortSignal?.aborted),
      cancellationConfirmed,
      idempotencyKey: params.idempotencyKey,
      data: childData
    };

    this.executions.set(id, record);
    this.persist();

    try {
      ThreeLayerMemoryManager.getInstance().recordExperience({
        taskId: params.taskId,
        executionId: id,
        employeeId: agent.profile.id,
        employeeName: agent.profile.name,
        department: agent.profile.department,
        outcome: success ? 'success' : 'failure',
        category: 'tool_call',
        summary: `Tool Execution: ${params.toolName} (${success ? 'SUCCESS' : 'FAILED'})`,
        details: sanitizedOutput.slice(0, 300),
        errorReason: errorMessage,
        durationMs,
        importance: success ? 5 : 7,
        tags: ['tool-execution', params.toolName, agent.profile.department]
      });
    } catch {}

    if (params.taskId) {
      const evidenceRef = `evidence://${record.id} [${params.toolName}] - ${success ? 'VERIFIED' : 'FAILED'} [Target: ${target || 'workspace'}]`;
      this.taskBoard.addEvidence(params.taskId, evidenceRef, {
        executionId: record.id,
        verdict: success ? 'open' : 'unproven'
      });
      if (!success) {
        const task = this.taskBoard.getTask(params.taskId);
        if (task) {
          task.blockReason = `Prerequisite tool [${params.toolName}] failed: ${errorMessage || 'Non-zero exit'}`;
        }
      }
    }

    if (params.hypothesisId) {
      this.engagements.linkHypothesisExecution(params.hypothesisId, record.id);
      if (!success) {
        this.engagements.updateHypothesisState(params.hypothesisId, 'needs_info', {
          blockerReason: errorMessage || `Tool [${params.toolName}] execution failed`
        });
      } else {
        const hyp = this.engagements.getHypothesis(params.hypothesisId);
        if (hyp && hyp.state === 'formulated') {
          this.engagements.updateHypothesisState(params.hypothesisId, 'testing');
        }
      }
    }

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'tool:executed' as any,
      timestamp: completedAt,
      agentId: agent.profile.id,
      agentName: agent.profile.name,
      taskId: params.taskId,
      message: `🔧 ${agent.profile.name} ran [${params.toolName}] on ${target || 'local workspace'}: ${success ? 'SUCCESS' : 'FAILED'} (${durationMs}ms)`,
      data: record
    });

    return record;
  }

  public sanitizeParams(params: Record<string, any>): Record<string, any> {
    if (!params || typeof params !== 'object') return {};
    const sanitized: Record<string, any> = {};
    for (const [key, val] of Object.entries(params)) {
      if (/(?:key|secret|token|password|auth|credential|apikey)/i.test(key)) {
        sanitized[key] = ToolGuardrailEngine.getInstance().maskSecretWithKeyedHash(val);
      } else if (typeof val === 'string') {
        sanitized[key] = SecretRedactor.redact(val);
      } else if (typeof val === 'object' && val !== null) {
        sanitized[key] = this.sanitizeParams(val);
      } else {
        sanitized[key] = val;
      }
    }
    return sanitized;
  }

  private sanitizeData(raw: string): string {
    if (!raw) return '';
    let sanitized = raw
      .replace(/<\|im_start\|>/g, '[token]')
      .replace(/<\|im_end\|>/g, '[token]')
      .replace(/<system>/gi, '[system]')
      .replace(/<\/system>/gi, '[/system]');

    sanitized = SecretRedactor.redact(sanitized);

    if (sanitized.length > 15000) {
      return sanitized.slice(0, 15000) + '\n... [TRUNCATED FOR WORKSPACE SIZE SAFETY]';
    }
    return sanitized;
  }
}
