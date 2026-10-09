import { EventEmitter } from 'events';
import { OrgChart } from './OrgChart';
import { EngagementService } from './EngagementService';
import { TaskBoard } from './TaskBoard';
import { ToolRegistry } from '../tools/ToolRegistry';
import { ScopeValidator } from './ScopeValidator';
import { ToolExecutionPersistence } from './ToolExecutionPersistence';
import { ToolExecutionRecord } from './types';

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
  }): Promise<ToolExecutionRecord> {
    const startedAt = new Date().toISOString();
    const startTime = Date.now();

    // 1. Verify Employee and Permissions
    const agent = this.org.getAgent(params.employeeId);
    if (!agent) {
      throw new Error(`Agent with ID "${params.employeeId}" not found in organization.`);
    }

    const perms = agent.profile.permissions;
    if (!perms || !perms.canExecuteTools) {
      throw new Error(`Agent "${agent.profile.name}" (${agent.profile.id}) lacks tool execution permissions (canExecuteTools: false).`);
    }

    const allowed = perms.allowedTools || [];
    if (!allowed.includes('*') && !allowed.includes(params.toolName)) {
      throw new Error(`Tool "${params.toolName}" is not permitted for ${agent.profile.name}. Allowed tools: ${allowed.join(', ') || 'None'}`);
    }

    // 2. Lookup Tool in Registry
    const tool = ToolRegistry.get(params.toolName);
    if (!tool) {
      throw new Error(`Tool "${params.toolName}" not found in ToolRegistry.`);
    }

    const isActive = Boolean(tool.isActiveTesting || params.toolParams.activeProbe || params.toolParams.activeTesting);

    if (isActive && !perms.canRunActiveTesting) {
      throw new Error(`Agent "${agent.profile.name}" lacks permission for active security testing (canRunActiveTesting: false).`);
    }

    // 3. Verify Engagement and Scope Authorization
    let target = params.toolParams.target || params.toolParams.domain || params.toolParams.host || params.toolParams.url;

    if (params.engagementId) {
      const engagement = this.engagements.getEngagement(params.engagementId);
      if (!engagement) {
        throw new Error(`Engagement "${params.engagementId}" not found.`);
      }

      if (!target && engagement.scope.targets.length > 0) {
        target = engagement.scope.targets[0];
      }

      if (target) {
        const scopeCheck = ScopeValidator.validate(target, engagement.scope, isActive);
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

    // 5. Attach Evidence to Task if linked
    if (params.taskId) {
      const evidenceRef = `evidence://${record.id} [${params.toolName}] - ${success ? 'VERIFIED' : 'FAILED'} [Target: ${target || 'workspace'}]`;
      this.taskBoard.addEvidence(params.taskId, evidenceRef);
      if (!success) {
        const task = this.taskBoard.getTask(params.taskId);
        if (task) {
          task.blockReason = `Prerequisite tool [${params.toolName}] failed: ${errorMessage || 'Non-zero exit'}`;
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
