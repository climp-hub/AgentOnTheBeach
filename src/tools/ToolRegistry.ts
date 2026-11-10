import { ITool, ToolResult } from './ITool';
import { FileSystemTool } from './FileSystemTool';
import { CommandRunnerTool } from './CommandRunnerTool';
import { WebSearchTool } from './WebSearchTool';
import { GitTool } from './GitTool';
import { DnsReconTool } from './DnsReconTool';
import { HttpProbeTool } from './HttpProbeTool';
import { CodeAuditTool } from './CodeAuditTool';
import { PortScanTool } from './PortScanTool';
import { UiUxSearchTool } from './UiUxSearchTool';
import { ToolExecutionCoordinator } from '../core/ToolExecutionCoordinator';

export class ToolRegistry {
  private static tools: Map<string, ITool> = new Map();

  static {
    this.register(new FileSystemTool());
    this.register(new CommandRunnerTool());
    this.register(new WebSearchTool());
    this.register(new GitTool());
    this.register(new DnsReconTool());
    this.register(new HttpProbeTool());
    this.register(new CodeAuditTool());
    this.register(new PortScanTool());
    this.register(new UiUxSearchTool());
  }

  static register(tool: ITool): void {
    this.tools.set(tool.name, tool);
  }

  static get(name: string): ITool | undefined {
    return this.tools.get(name);
  }

  static getAll(): ITool[] {
    return Array.from(this.tools.values());
  }

  /**
   * Delegates directly to the single authoritative ToolExecutionCoordinator pipeline.
   * Guarantees that agent-initiated direct calls never bypass authentication,
   * role permissions, reviewer-class invariants, scope checks, or audit persistence.
   */
  static async execute(toolName: string, params: Record<string, any>): Promise<ToolResult> {
    const rawToolName = toolName;
    if (typeof rawToolName !== 'string' || !rawToolName.trim()) {
      return { success: false, output: '', error: 'Tool name must be a non-empty string.' };
    }

    const {
      employeeId,
      taskId,
      engagementId,
      hypothesisId,
      skillId,
      timeoutMs,
      abortSignal,
      isRetry,
      recursionDepth,
      idempotencyKey,
      ...toolParams
    } = params || {};

    const coordinator = ToolExecutionCoordinator.getInstance();
    const record = await coordinator.execute({
      employeeId,
      toolName: rawToolName,
      toolParams,
      taskId,
      engagementId,
      hypothesisId,
      skillId,
      timeoutMs,
      abortSignal,
      isRetry,
      recursionDepth,
      idempotencyKey,
      throwOnPolicyError: false
    });

    return {
      success: record.success,
      output: record.sanitizedOutput,
      error: record.error,
      data: {
        executionId: record.id,
        guardrailStatus: record.guardrailStatus,
        guardrailReason: record.guardrailReason,
        fingerprint: record.fingerprint,
        cancellationRequested: record.cancellationRequested,
        cancellationConfirmed: record.cancellationConfirmed,
        idempotencyKey: record.idempotencyKey,
        ...(record.data || {})
      }
    };
  }
}
