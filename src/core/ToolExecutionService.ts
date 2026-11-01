import { EventEmitter } from 'events';
import { OrgChart } from './OrgChart';
import { EngagementService } from './EngagementService';
import { TaskBoard } from './TaskBoard';
import { ToolRegistry } from '../tools/ToolRegistry';
import { ScopeValidator } from './ScopeValidator';
import { ToolExecutionPersistence } from './ToolExecutionPersistence';
import { ToolExecutionRecord } from './types';
import { SkillRegistry } from '../skills/SkillRegistry';
import { ThreeLayerMemoryManager } from '../learning/ThreeLayerMemoryManager';

export class ToolExecutionService {
  private executions: Map<string, ToolExecutionRecord> = new Map();
  private org: OrgChart;
  private engagements: EngagementService;
  private taskBoard: TaskBoard;
  private bus: EventEmitter;

  constructor(org: OrgChart, engagements: EngagementService, taskBoard: TaskBoard, bus: EventEmitter) {
    this.org = org;
    this.engagements = engagements;
    this.taskBoard = taskBoard;
    this.bus = bus;

    const persisted = ToolExecutionPersistence.load();
    for (const exec of persisted.executions) {
      this.executions.set(exec.id, exec);
    }
  }

  private persist(): void {
    ToolExecutionPersistence.save({
      version: '1.0.0',
      executions: Array.from(this.executions.values()),
      updatedAt: new Date().toISOString()
    });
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

  public async executeTool(params: {
    employeeId: string;
    toolName: string;
    toolParams: Record<string, any>;
    engagementId?: string;
    taskId?: string;
    hypothesisId?: string; // Phase P: Hypothesis-driven tool execution
  }): Promise<ToolExecutionRecord> {
    const startedAt = new Date().toISOString();
    const startTime = Date.now();

    // 1. Verify Employee and Permissions
    const agent = this.org.getAgent(params.employeeId);
    if (!agent) {
      throw new Error(`Agent with ID "${params.employeeId}" not found in organization.`);
    }

    // Normalize and validate tool name against alias bypasses
    const rawToolName = params.toolName;
    if (typeof rawToolName !== 'string' || !rawToolName.trim()) {
      throw new Error(`Tool name must be a non-empty string.`);
    }
    const normalizedToolName = rawToolName.trim().toLowerCase();
    if (!/^[a-z0-9_-]+$/.test(normalizedToolName) || Object.prototype.hasOwnProperty.call(Object.prototype, normalizedToolName)) {
      throw new Error(`Invalid tool identifier: "${rawToolName}"`);
    }

    // 2. Lookup Tool in Registry (fail early if tool does not exist)
    const tool = ToolRegistry.get(normalizedToolName);
    if (!tool || tool.name.toLowerCase() !== normalizedToolName) {
      throw new Error(`Tool "${params.toolName}" not found in ToolRegistry.`);
    }

    const perms = agent.profile.permissions;
    if (!perms || !perms.canExecuteTools) {
      throw new Error(`Agent "${agent.profile.name}" (${agent.profile.id}) lacks tool execution permissions (canExecuteTools: false).`);
    }

    const allowed = perms.allowedTools || [];
    if (!allowed.includes('*') && !allowed.includes(normalizedToolName) && !allowed.includes(params.toolName)) {
      throw new Error(`Tool "${params.toolName}" is not permitted for ${agent.profile.name}. Allowed tools: ${allowed.join(', ') || 'None'}`);
    }

    const isActive = Boolean(tool.isActiveTesting || params.toolParams.activeProbe || params.toolParams.activeTesting);
    const isReviewer = Boolean(agent.profile.isReviewerClass || agent.profile.agentClass === 'reviewer');

    // Phase Q & Q.1: Reviewer-class invariants - strictly read-only, no active testing, no command runner, no file mutations
    if (isReviewer) {
      if (isActive) {
        throw new Error(`Reviewer Class Invariant: Reviewer agent "${agent.profile.name}" is strictly read-only and cannot execute active security testing tools.`);
      }

      if (normalizedToolName === 'command_runner') {
        throw new Error(`Reviewer Class Invariant: Reviewer agent "${agent.profile.name}" cannot execute shell commands (command_runner). Reviewer agents are strictly read-only.`);
      }

      if (normalizedToolName === 'file_system') {
        const action = params.toolParams?.action;
        if (action !== 'read' && action !== 'list') {
          throw new Error(`Reviewer Class Invariant: Reviewer agent "${agent.profile.name}" cannot perform mutating file operations (${action || 'write'}). Reviewer agents are strictly read-only.`);
        }
      }

      if (normalizedToolName === 'git_ops') {
        const action = params.toolParams?.action;
        if (action !== 'diff' && action !== 'log') {
          throw new Error(`Reviewer Class Invariant: Reviewer agent "${agent.profile.name}" cannot perform mutating git operations (${action || 'mutating'}). Reviewer agents are strictly read-only.`);
        }
      }

      // Explicitly permitted read-only tools whitelist
      const REVIEWER_ALLOWED_READONLY_TOOLS = [
        'file_system',
        'code_audit',
        'dns_recon',
        'web_search',
        'git_ops',
        'read_file',
        'grep_search',
        'file_search',
        'architecture_query'
      ];
      if (!REVIEWER_ALLOWED_READONLY_TOOLS.includes(normalizedToolName)) {
        throw new Error(`Reviewer Class Invariant: Tool "${params.toolName}" is not in the permitted read-only tools for Reviewer agent "${agent.profile.name}". Permitted tools: ${REVIEWER_ALLOWED_READONLY_TOOLS.join(', ')}`);
      }
    }

    if (isActive && !perms.canRunActiveTesting) {
      throw new Error(`Agent "${agent.profile.name}" lacks permission for active security testing (canRunActiveTesting: false).`);
    }

    // Phase Q & Q.1: Skill Allowed Tools Boundary check (fails closed on unknown skills)
    if (params.taskId) {
      const task = this.taskBoard.getTask(params.taskId);
      if (task && task.requiredSkillId) {
        const skill = SkillRegistry.getInstance().getSkill(task.requiredSkillId);
        if (!skill) {
          throw new Error(`Unknown Skill: Required skill "${task.requiredSkillId}" is not registered in SkillRegistry. Execution failed closed.`);
        }
        const skillAllowed = (skill.allowedTools || []).map(t => t.trim().toLowerCase());
        if (!skillAllowed.includes('*') && !skillAllowed.includes(normalizedToolName) && !skillAllowed.includes(params.toolName)) {
          throw new Error(`Unauthorized Tool: Tool "${params.toolName}" is not permitted for skill "${skill.id}". Allowed tools: ${skill.allowedTools.join(', ')}`);
        }
      }
    }

    // 3. Verify Engagement and Scope Authorization
    let target = params.toolParams.target || params.toolParams.domain || params.toolParams.host || params.toolParams.url;

    // Operational Authorization Guard: Active security testing MUST be backed by an authorized engagement
    if (isActive) {
      let effectiveEngagementId = params.engagementId;
      if (!effectiveEngagementId && params.taskId) {
        const linkedTask = this.taskBoard.getTask(params.taskId);
        if (linkedTask && linkedTask.engagementId) {
          effectiveEngagementId = linkedTask.engagementId;
        }
      }
      if (!effectiveEngagementId) {
        throw new Error(`Engagement Required: Active security testing tools (${normalizedToolName}) cannot be executed without a formally authorized engagement.`);
      }
      const engagement = this.engagements.getEngagement(effectiveEngagementId);
      if (!engagement) {
        throw new Error(`Engagement "${effectiveEngagementId}" not found.`);
      }
      if (engagement.status !== 'authorized' || !engagement.scope.activeTestingAuthorized) {
        throw new Error(`Scope Violation for Engagement "${engagement.name}": Active testing is not authorized for this engagement.`);
      }
      if (!target && engagement.scope.targets.length > 0) {
        target = engagement.scope.targets[0];
      }
      if (target) {
        const scopeCheck = ScopeValidator.validate(target, engagement.scope, true);
        if (!scopeCheck.allowed) {
          throw new Error(`Scope Violation for Engagement "${engagement.name}": ${scopeCheck.reason}`);
        }
      }
      params.toolParams.scope = engagement.scope;
    } else if (params.engagementId) {
      const engagement = this.engagements.getEngagement(params.engagementId);
      if (!engagement) {
        throw new Error(`Engagement "${params.engagementId}" not found.`);
      }

      if (!target && engagement.scope.targets.length > 0) {
        target = engagement.scope.targets[0];
      }

      if (target) {
        const scopeCheck = ScopeValidator.validate(target, engagement.scope, false);
        if (!scopeCheck.allowed) {
          throw new Error(`Scope Violation for Engagement "${engagement.name}": ${scopeCheck.reason}`);
        }
      }

      // Propagate scope to tool parameters for downstream redirect validation
      params.toolParams.scope = engagement.scope;
    } else if (target) {
      // Standalone execution SSRF validation
      const prohibited = ScopeValidator.isProhibitedOrPrivateDestination(target);
      const allowLocal = Boolean(params.toolParams.allowPrivateDestinations || process.env.NODE_ENV === 'test');
      if (prohibited.prohibited && !allowLocal) {
        throw new Error(`SSRF Violation: Target "${target}" is a prohibited destination (${prohibited.reason}).`);
      }
    }

    // 4. Execute Tool
    const id = `exec-${Date.now().toString().slice(-6)}-${Math.random().toString(36).substring(2, 5)}`;
    let success = false;
    let sanitizedOutput = '';
    let errorMessage: string | undefined;

    // Propagate runtime metadata and containment parameters to tool execution context
    if (!params.toolParams.taskId && params.taskId) {
      params.toolParams.taskId = params.taskId;
    }
    if (!params.toolParams.engagementId && params.engagementId) {
      params.toolParams.engagementId = params.engagementId;
    }
    if (!params.toolParams.employeeId && params.employeeId) {
      params.toolParams.employeeId = params.employeeId;
    }
    if (params.toolParams.isAuthorizedActiveTesting === undefined) {
      params.toolParams.isAuthorizedActiveTesting = isActive;
    }

    try {
      const result = await tool.execute(params.toolParams);
      success = result.success;
      if (result.success) {
        // Sanitize output: limit length, preserve strictly as data
        sanitizedOutput = this.sanitizeData(result.output);
      } else {
        errorMessage = result.error || 'Tool reported non-zero execution error';
        sanitizedOutput = this.sanitizeData(result.output || errorMessage);
      }
    } catch (err: any) {
      success = false;
      errorMessage = err.message || 'Execution threw unexpected exception';
      sanitizedOutput = `ERROR: ${errorMessage}`;
    }

    const durationMs = Date.now() - startTime;
    const completedAt = new Date().toISOString();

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
      params: params.toolParams,
      sanitizedOutput,
      success,
      error: errorMessage,
      startedAt,
      completedAt,
      durationMs
    };

    this.executions.set(id, record);
    this.persist();

    // Record episodic execution outcome into Continuous Learning Memory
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

    // 5. Attach Evidence to Task if linked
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

    // 6. Link to Security Hypothesis if provided (Fennec pattern)
    if (params.hypothesisId) {
      this.engagements.linkHypothesisExecution(params.hypothesisId, record.id);
      if (!success) {
        // Missing prerequisite or failed execution transitions hypothesis to needs_info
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

    // 6. Emit Office Event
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

  private sanitizeData(raw: string): string {
    if (!raw) return '';
    // Prevent prompt injection overrides from untrusted network data
    const sanitized = raw
      .replace(/<\|im_start\|>/g, '[token]')
      .replace(/<\|im_end\|>/g, '[token]')
      .replace(/<system>/gi, '[system]')
      .replace(/<\/system>/gi, '[/system]');

    // Max 15000 characters
    if (sanitized.length > 15000) {
      return sanitized.slice(0, 15000) + '\n... [TRUNCATED FOR WORKSPACE SIZE SAFETY]';
    }
    return sanitized;
  }
}
