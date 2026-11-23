/**
 * Agent Terminal Type Definitions
 * Mandated by Project SELF Agent Terminal Initiative
 */

export type TerminalStream = 'stdout' | 'stderr' | 'system' | 'tool' | 'model';

export type TerminalEventType =
  | 'process_start'
  | 'process_stdout'
  | 'process_stderr'
  | 'process_exit'
  | 'tool_start'
  | 'tool_end'
  | 'model_start'
  | 'model_end'
  | 'task_start'
  | 'task_status'
  | 'task_end'
  | 'qa_cert_issued';

export type TerminalExecutionState = 'idle' | 'running' | 'waiting' | 'blocked' | 'completed' | 'failed';

export interface TerminalExecutionEvent {
  event_id: string;               // Unique sequential ID
  execution_id: string;           // Correlating execution session
  employee_id: string;            // Authorized worker ID
  task_id?: string;               // Current task ID
  timestamp: string;              // ISO timestamp
  event_type: TerminalEventType;  // Process, tool, model, or task event
  stream: TerminalStream;         // Target stream
  process_id?: string;            // OS PID or container name
  provider?: string;              // Model provider
  model?: string;                 // Model identifier
  command?: string;               // Executed command (redacted)
  output: string;                 // Output chunk or message (sanitized)
  exit_code?: number;             // Exit code
  duration_ms?: number;           // Duration
  artifact_references?: string[]; // Referenced or produced files
  correlation_id?: string;        // Upstream correlation
}

export interface EmployeeTerminalSummary {
  employeeId: string;
  name: string;
  role: string;
  department: string;
  avatar: string;
  state: TerminalExecutionState;
  activeTaskId?: string;
  activeTaskTitle?: string;
  currentProvider?: string;
  currentModel?: string;
  activeProcessId?: string;
  lastCommand?: string;
  startTime?: string;
  elapsedSeconds?: number;
  totalEvents: number;
  lastEvent?: TerminalExecutionEvent;
  artifactCount: number;
  spatialPosition?: {
    x: number;
    y: number;
    z: number;
    zone: string;
    movementState: string;
    heading: number;
  };
}

export interface TerminalOverview {
  timestamp: string;
  totalEmployees: number;
  activeEmployees: number;
  idleEmployees: number;
  blockedEmployees: number;
  employees: EmployeeTerminalSummary[];
}
