import { EventEmitter } from 'events';
import crypto from 'crypto';
import {
  TerminalExecutionEvent,
  TerminalStream,
  TerminalEventType,
  TerminalExecutionState,
  EmployeeTerminalSummary,
  TerminalOverview
} from './types';
import { SecretRedactor } from './SecretRedactor';
import { CampusPositioningSystem } from '../spatial/CampusPositioningSystem';

export class AgentTerminalService {
  private static instance: AgentTerminalService;
  private bus: EventEmitter;
  private readonly MAX_EVENTS_PER_EMPLOYEE = 1000;

  // Per-employee isolated circular buffers
  private buffers: Map<string, TerminalExecutionEvent[]> = new Map();

  // Active execution metadata per employee
  private activeMetadata: Map<string, {
    state: TerminalExecutionState;
    taskId?: string;
    taskTitle?: string;
    provider?: string;
    model?: string;
    processId?: string;
    lastCommand?: string;
    startTime?: string;
    artifactReferences: Set<string>;
  }> = new Map();

  // Known roster metadata
  private static readonly KNOWN_EMPLOYEES: Array<{
    id: string;
    name: string;
    role: string;
    department: string;
    avatar: string;
  }> = [
    { id: 'mgr-ava', name: 'Ava Stone', role: 'Chief of Staff & General Manager', department: 'Executive', avatar: '👑' },
    { id: 'lead-alex', name: 'Alex Chen', role: 'VP of Engineering & Lead Architect', department: 'Engineering & Automation', avatar: '💻' },
    { id: 'dev-devon', name: 'Devon Brooks', role: 'Senior Systems Engineer', department: 'Engineering & Automation', avatar: '⚡' },
    { id: 'worker-designer', name: 'Liam Rossi', role: 'UI/UX Designer & 3D Specialist', department: 'Engineering & Automation', avatar: '🎨' },
    { id: 'ops-mira', name: 'Mira Lin', role: 'DevOps & Infrastructure Lead', department: 'IT & Operations', avatar: '🔧' },
    { id: 'lead-elena', name: 'Dr. Elena Rostova', role: 'VP of Research & AI Intelligence', department: 'Research & Threat Intelligence', avatar: '🔬' },
    { id: 'res-zara', name: 'Zara Bloom', role: 'Staff AI Researcher', department: 'Research & Threat Intelligence', avatar: '📚' },
    { id: 'res-leo', name: 'Leo Vance', role: 'Threat Intelligence & Security Researcher', department: 'Research & Threat Intelligence', avatar: '🛡️' },
    { id: 'lead-marcus', name: 'Marcus Brody', role: 'VP of Security Operations', department: 'Security Operations', avatar: '🔒' },
    { id: 'qa-chloe', name: 'Chloe Bennett', role: 'Lead Quality & Assurance Engineer', department: 'Security Operations', avatar: '🧪' },
    { id: 'arch-mason', name: 'Mason Vance', role: 'Lead Environment Architect & Spatial Director', department: 'Environment Reconstruction & Spatial Engineering', avatar: '🏛️' },
    { id: 'recon-kai', name: 'Kai Thorne', role: 'Senior 3D Reconstruction Engineer', department: 'Environment Reconstruction & Spatial Engineering', avatar: '🏗️' },
    { id: 'spatial-orion', name: 'Orion Cruz', role: 'Spatial Systems & Physics Engineer', department: 'Environment Reconstruction & Spatial Engineering', avatar: '📐' },
    { id: 'qa-talia', name: 'Talia Ramos', role: 'Lead Environment & Visual QA Engineer', department: 'Environment Reconstruction & Spatial Engineering', avatar: '🔍' }
  ];

  constructor(bus?: EventEmitter) {
    this.bus = bus || new EventEmitter();
    this.bus.setMaxListeners(100);

    // Initialize buffers for known employees
    for (const emp of AgentTerminalService.KNOWN_EMPLOYEES) {
      this.buffers.set(emp.id, []);
      this.activeMetadata.set(emp.id, {
        state: 'idle',
        artifactReferences: new Set()
      });
    }
  }

  public static getInstance(bus?: EventEmitter): AgentTerminalService {
    if (!AgentTerminalService.instance) {
      AgentTerminalService.instance = new AgentTerminalService(bus);
    }
    return AgentTerminalService.instance;
  }

  public static resetInstanceForTest(): void {
    if (AgentTerminalService.instance) {
      AgentTerminalService.instance.buffers.clear();
      AgentTerminalService.instance.activeMetadata.clear();
      AgentTerminalService.instance = null as any;
    }
  }

  /**
   * Records and emits a genuine execution event for an employee.
   * Redacts secrets before persistence and buffers.
   */
  public emitEvent(params: {
    employee_id: string;
    execution_id: string;
    event_type: TerminalEventType;
    stream: TerminalStream;
    output: string;
    task_id?: string;
    task_title?: string;
    process_id?: string;
    provider?: string;
    model?: string;
    command?: string;
    exit_code?: number;
    duration_ms?: number;
    artifact_references?: string[];
    correlation_id?: string;
  }): TerminalExecutionEvent {
    const timestamp = new Date().toISOString();
    const eventId = `evt-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;

    // Apply strict secret redaction
    const redactedOutput = SecretRedactor.redact(params.output || '');
    const redactedCommand = params.command ? SecretRedactor.redact(params.command) : undefined;

    const event: TerminalExecutionEvent = {
      event_id: eventId,
      execution_id: params.execution_id,
      employee_id: params.employee_id,
      task_id: params.task_id,
      timestamp,
      event_type: params.event_type,
      stream: params.stream,
      process_id: params.process_id,
      provider: params.provider,
      model: params.model,
      command: redactedCommand,
      output: redactedOutput,
      exit_code: params.exit_code,
      duration_ms: params.duration_ms,
      artifact_references: params.artifact_references,
      correlation_id: params.correlation_id
    };

    // 1. Maintain isolated buffer for employee
    let buffer = this.buffers.get(params.employee_id);
    if (!buffer) {
      buffer = [];
      this.buffers.set(params.employee_id, buffer);
    }

    buffer.push(event);
    if (buffer.length > this.MAX_EVENTS_PER_EMPLOYEE) {
      buffer.shift(); // Drop oldest to enforce bounded memory
    }

    // 2. Update active metadata state
    let meta = this.activeMetadata.get(params.employee_id);
    if (!meta) {
      meta = { state: 'idle', artifactReferences: new Set() };
      this.activeMetadata.set(params.employee_id, meta);
    }

    if (params.task_id) meta.taskId = params.task_id;
    if (params.task_title) meta.taskTitle = params.task_title;
    if (params.provider) meta.provider = params.provider;
    if (params.model) meta.model = params.model;
    if (params.process_id) meta.processId = params.process_id;
    if (params.command) meta.lastCommand = redactedCommand;

    if (params.artifact_references && params.artifact_references.length > 0) {
      params.artifact_references.forEach(a => meta!.artifactReferences.add(a));
    }

    // State transition logic
    if (params.event_type === 'process_start' || params.event_type === 'tool_start' || params.event_type === 'model_start' || params.event_type === 'task_start') {
      meta.state = 'running';
      if (!meta.startTime) meta.startTime = timestamp;
    } else if (params.event_type === 'process_exit' || params.event_type === 'tool_end' || params.event_type === 'model_end') {
      if (params.exit_code !== undefined && params.exit_code !== 0) {
        meta.state = params.exit_code === 124 ? 'blocked' : 'failed';
      } else {
        meta.state = 'completed';
      }
    } else if (params.event_type === 'task_status') {
      if (params.output.toLowerCase().includes('blocked')) {
        meta.state = 'blocked';
      } else if (params.output.toLowerCase().includes('in_progress')) {
        meta.state = 'running';
      } else if (params.output.toLowerCase().includes('completed')) {
        meta.state = 'completed';
      }
    } else if (params.event_type === 'task_end') {
      meta.state = 'completed';
      meta.startTime = undefined;
    }

    // 3. Emit real-time pub/sub events for SSE and WebSocket
    this.bus.emit(`terminal:event:${params.employee_id}`, event);
    this.bus.emit('terminal:event:all', event);

    return event;
  }

  /**
   * Retrieves events from an employee's isolated buffer with optional filtering.
   */
  public getEvents(
    employeeId: string,
    options?: {
      stream?: TerminalStream;
      eventType?: TerminalEventType;
      since?: string;
      limit?: number;
    }
  ): TerminalExecutionEvent[] {
    const buffer = this.buffers.get(employeeId) || [];
    let filtered = buffer;

    if (options?.stream) {
      filtered = filtered.filter(e => e.stream === options.stream);
    }

    if (options?.eventType) {
      filtered = filtered.filter(e => e.event_type === options.eventType);
    }

    if (options?.since) {
      const sinceTime = new Date(options.since).getTime();
      filtered = filtered.filter(e => new Date(e.timestamp).getTime() >= sinceTime);
    }

    const limit = options?.limit || 200;
    return filtered.slice(-limit);
  }

  /**
   * Generates a global overview of all 10 workforce terminals.
   */
  public getOverview(): TerminalOverview {
    const summaries: EmployeeTerminalSummary[] = AgentTerminalService.KNOWN_EMPLOYEES.map(emp => {
      const buffer = this.buffers.get(emp.id) || [];
      const meta = this.activeMetadata.get(emp.id) || { state: 'idle', artifactReferences: new Set() };
      const lastEvent = buffer.length > 0 ? buffer[buffer.length - 1] : undefined;

      let elapsedSeconds: number | undefined;
      if (meta.startTime) {
        elapsedSeconds = Math.max(0, Math.floor((Date.now() - new Date(meta.startTime).getTime()) / 1000));
      }

      let spatialPosition: { x: number; y: number; z: number; zone: string; movementState: string; heading: number } | undefined;
      try {
        const cps = CampusPositioningSystem.getInstance();
        const entity = cps.getEntity(emp.id);
        if (entity) {
          spatialPosition = {
            x: entity.position.x,
            y: entity.position.y,
            z: entity.position.z,
            zone: entity.currentZone || cps.getZoneForPosition(entity.position),
            movementState: entity.movementState,
            heading: entity.heading
          };
        }
      } catch {}

      return {
        employeeId: emp.id,
        name: emp.name,
        role: emp.role,
        department: emp.department,
        avatar: emp.avatar,
        state: meta.state,
        activeTaskId: meta.taskId,
        activeTaskTitle: meta.taskTitle,
        currentProvider: meta.provider,
        currentModel: meta.model,
        activeProcessId: meta.processId,
        lastCommand: meta.lastCommand,
        startTime: meta.startTime,
        elapsedSeconds,
        totalEvents: buffer.length,
        lastEvent,
        artifactCount: meta.artifactReferences.size,
        spatialPosition
      };
    });

    const activeEmployees = summaries.filter(s => s.state === 'running').length;
    const idleEmployees = summaries.filter(s => s.state === 'idle' || s.state === 'completed').length;
    const blockedEmployees = summaries.filter(s => s.state === 'blocked' || s.state === 'failed').length;

    return {
      timestamp: new Date().toISOString(),
      totalEmployees: summaries.length,
      activeEmployees,
      idleEmployees,
      blockedEmployees,
      employees: summaries
    };
  }

  /**
   * Formats execution history into a downloadable plaintext log.
   */
  public getDownloadLog(employeeId: string): string {
    const emp = AgentTerminalService.KNOWN_EMPLOYEES.find(e => e.id === employeeId);
    const buffer = this.buffers.get(employeeId) || [];
    const meta = this.activeMetadata.get(employeeId);

    const header = [
      '=========================================================================',
      `AGENT ON THE BEACH — LIVE EXECUTION LOG`,
      `Employee: ${emp ? emp.name : employeeId} (${emp ? emp.role : 'Specialist'})`,
      `Department: ${emp ? emp.department : 'General'}`,
      `Current State: ${meta ? meta.state.toUpperCase() : 'UNKNOWN'}`,
      `Active Task: ${meta?.taskId ? `${meta.taskId} ("${meta.taskTitle || 'Untitled'}")` : 'None'}`,
      `Exported At: ${new Date().toISOString()}`,
      `Total Recorded Events: ${buffer.length}`,
      '=========================================================================\n'
    ].join('\n');

    const lines = buffer.map(e => {
      const streamTag = `[${e.stream.toUpperCase()}]`.padEnd(9);
      const typeTag = `[${e.event_type}]`.padEnd(16);
      return `${e.timestamp} ${streamTag} ${typeTag} ${e.output}`;
    });

    return header + lines.join('\n');
  }

  /**
   * Subscribes a listener to live events for an employee. Returns an unsubscribe function.
   */
  public subscribe(employeeId: string, callback: (event: TerminalExecutionEvent) => void): () => void {
    const eventName = `terminal:event:${employeeId}`;
    this.bus.on(eventName, callback);
    return () => {
      this.bus.off(eventName, callback);
    };
  }
}
