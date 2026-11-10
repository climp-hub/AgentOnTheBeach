import { EventEmitter } from 'events';
import { OrgChart } from './OrgChart';
import { EngagementService } from './EngagementService';
import { TaskBoard } from './TaskBoard';
import { ToolExecutionRecord } from './types';
import { ToolExecutionCoordinator } from './ToolExecutionCoordinator';

export class ToolExecutionService {
  private coordinator: ToolExecutionCoordinator;

  constructor(org: OrgChart, engagements: EngagementService, taskBoard: TaskBoard, bus: EventEmitter) {
    this.coordinator = ToolExecutionCoordinator.getInstance();
    this.coordinator.configure({ org, engagements, taskBoard, bus });
  }

  public getExecutions(filter?: {
    engagementId?: string;
    employeeId?: string;
    taskId?: string;
  }): ToolExecutionRecord[] {
    return this.coordinator.getExecutions(filter);
  }

  public getExecution(id: string): ToolExecutionRecord | undefined {
    return this.coordinator.getExecution(id);
  }

  public async executeTool(params: {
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
  }): Promise<ToolExecutionRecord> {
    return await this.coordinator.execute({
      ...params,
      throwOnPolicyError: true
    });
  }

  public sanitizeParams(params: Record<string, any>): Record<string, any> {
    return this.coordinator.sanitizeParams(params);
  }
}
