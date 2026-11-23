import express, { Request, Response } from 'express';
import http from 'http';
import cors from 'cors';
import { WebSocketServer } from 'ws';
import { OfficeEngine } from '../core/OfficeEngine';
import { OfficeWebSocketManager } from './ws';
import { Department, TaskPriority } from '../core/types';
import { MODEL_CATALOG, getModelConfig, getAvailableModels } from '../core/models';
import { ProviderFactory } from '../providers/ProviderFactory';
import { ToolRegistry } from '../tools/ToolRegistry';
import { IntegrationRegistry } from '../integrations/IntegrationRegistry';
import { ModelRoutingService } from '../core/ModelRoutingService';
import { IntegrationId } from '../integrations/types';
import { TrustedExecutiveAuth, ExecutiveGrant } from '../core/TrustedExecutiveAuth';
import { ProviderConnectionManager } from '../connection/ProviderConnectionManager';
import { ProviderId } from '../connection/types';
import { ProviderCapabilityRegistry } from '../connection/ProviderCapabilityRegistry';
import { AuthTerminalAction } from '../connection/types';
import { DesignIntelligenceService } from '../design/DesignIntelligenceService';
import { PersistenceConfig } from '../core/PersistenceConfig';
import {
  ServerSecurityOptions,
  buildSecurityConfig,
  createHttpAccessControl,
  corsOriginCallback,
  verifyWebSocketClient,
  injectSessionTokenMeta,
  requireSessionToken
} from './security';

import path from 'path';
import fs from 'fs';

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { ColabProvider } from '../providers/ColabProvider';
import { AutonomousWorkplaceManager } from '../core/AutonomousWorkplaceManager';
import { WorkforceStateMapper } from '../character/WorkforceStateMapper';
import { EnvironmentReconstructionManager } from '../workplace/EnvironmentReconstructionManager';
import { AgentTerminalService } from '../terminal/AgentTerminalService';
import { TerminalStream, TerminalEventType } from '../terminal/types';
import { CampusPositioningSystem } from '../spatial/CampusPositioningSystem';
import { ParallelComputePool } from '../core/ParallelComputePool';
import { BlockedWorkforceRecovery } from '../core/BlockedWorkforceRecovery';
import { ManagedOpenRouter } from '../core/ManagedOpenRouter';
import { getConversationModelRole } from '../core/OpenRouterModelRegistry';

const execFileAsync = promisify(execFile);

const clip = (v: unknown, max: number): string | undefined =>
  typeof v === 'string' ? (v.length > max ? v.slice(0, max) + '…' : v) : undefined;

/** Lightweight task projection for the browser (GET /api/tasks?view=summary). Full detail: GET /api/tasks/:id. */
export function toTaskSummary(t: any) {
  return {
    id: t.id,
    title: t.title,
    description: clip(t.description, 600),
    department: t.department,
    priority: t.priority,
    status: t.status,
    executionStatus: t.executionStatus,
    blockReason: clip(t.blockReason, 300),
    blockedAt: t.blockedAt,
    recoveryOwnerId: t.recoveryOwnerId,
    recoveryAction: clip(t.recoveryAction, 300),
    escalationDeadline: t.escalationDeadline,
    escalatedAt: t.escalatedAt,
    escalationTrigger: t.escalationTrigger,
    escalationStatus: t.escalationStatus,
    assignedWorkerId: t.assignedWorkerId,
    assignedLeadId: t.assignedLeadId,
    engagementId: t.engagementId,
    dependsOn: t.dependsOn,
    dependencies: t.dependencies,
    deliverable: clip(t.deliverable, 200),
    subtasks: Array.isArray(t.subtasks) ? t.subtasks.map((s: any) => ({ id: s.id, title: s.title, status: s.status })) : [],
    toolExecutions: Array.isArray(t.toolExecutions)
      ? t.toolExecutions.map((e: any) => ({ id: e.id, toolName: e.toolName, status: e.status }))
      : undefined,
    createdAt: t.createdAt,
    updatedAt: t.updatedAt
  };
}

export function createServer(engine: OfficeEngine, securityOptions: ServerSecurityOptions = {}) {
  const app = express();
  // BUG-001: Host allow-list, Origin/CSRF validation and session-token auth for state-changing requests.
  const security = buildSecurityConfig(securityOptions);
  app.use(createHttpAccessControl(security));
  app.use(cors({ origin: corsOriginCallback(security) }));
  app.use(express.json());

  const publicDir = fs.existsSync(path.join(process.cwd(), 'public'))
    ? path.join(process.cwd(), 'public')
    : path.resolve(__dirname, '../../public');

  // React client (client/, built by Vite into client/dist). public/ keeps the legacy runtime and 3D assets.
  const clientDistDir = fs.existsSync(path.join(process.cwd(), 'client', 'dist'))
    ? path.join(process.cwd(), 'client', 'dist')
    : path.resolve(__dirname, '../../client/dist');

  // The UI receives the session token same-origin via a meta tag; never cached.
  app.get(['/', '/index.html'], async (_req: Request, res: Response) => {
    try {
      const html = await fs.promises.readFile(path.join(clientDistDir, 'index.html'), 'utf-8');
      res.set('Cache-Control', 'no-store');
      res.type('html').send(injectSessionTokenMeta(html, security.sessionToken));
    } catch (err: any) {
      res.status(503).type('text').send('UI bundle not built. Run `npm run build:client` (or `npm run server`, which builds it first).');
    }
  });
  // Hashed bundle assets are immutable; everything else follows express defaults.
  app.use('/assets', express.static(path.join(clientDistDir, 'assets'), { index: false, immutable: true, maxAge: '1y' }));
  app.use(express.static(publicDir, { index: false }));

  // Production security & authorization guard for sensitive operations
  const requireAdminAuth = (req: Request, res: Response, next: () => void) => {
    if (process.env.NODE_ENV === 'production' && process.env.ADMIN_API_KEY) {
      const authHeader = req.headers['authorization'];
      const adminKey = req.headers['x-admin-key'];
      const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : adminKey;
      if (!token || token !== process.env.ADMIN_API_KEY) {
        return res.status(401).json({
          success: false,
          error: 'Unauthorized: Production mode requires valid ADMIN_API_KEY in Authorization or X-Admin-Key header.'
        });
      }
    }
    next();
  };

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws', verifyClient: verifyWebSocketClient(security) });
  const wsManager = new OfficeWebSocketManager(wss, engine);
  const terminalService = AgentTerminalService.getInstance();
  const stopTerminalEvents = engine.onEvent(event => {
    if (event.type !== 'task:progress' || !event.taskId) return;
    const task = engine.taskBoard.getTask(event.taskId);
    if (!task?.assignedWorkerId) return;
    terminalService.emitEvent({
      employee_id: task.assignedWorkerId,
      execution_id: task.id,
      event_type: 'task_status',
      stream: 'system',
      task_id: task.id,
      output: `Task status: ${task.status}`
    });
  });
  server.once('close', stopTerminalEvents);

  // BUG-003: authentication-terminal output (OAuth URLs, pasted codes, session ids) is never
  // broadcast over the shared WebSocket stream. The UI reads it through the token-protected
  // GET /api/connections/:id/terminal/status polling endpoint.

  // Status & Telemetry
  app.get('/api/status', (req: Request, res: Response) => {
    const agents = engine.org.getAllProfiles();
    const tasks = engine.taskBoard.getAllTasks();
    const meetings = engine.meetingRoom.getAllMeetings();

    res.json({
      status: 'operational',
      runtime: `Node.js ${process.version.replace(/^v/, '')}`,
      office: 'AgentOnTheBeach Autonomous Office',
      version: '1.0.0',
      timestamp: new Date().toISOString(),
      counts: {
        totalAgents: agents.length,
        idleAgents: agents.filter(a => a.status === 'idle').length,
        busyAgents: agents.filter(a => a.status !== 'idle').length,
        totalTasks: tasks.length,
        completedTasks: tasks.filter(t => t.status === 'completed').length,
        inProgressTasks: tasks.filter(t => t.status === 'in_progress' || t.status === 'assigned_to_lead' || t.status === 'delegated_to_worker' || t.status === 'review_by_lead' || t.status === 'review_by_manager').length,
        blockedTasks: tasks.filter(t => t.status === 'blocked').length,
        backlogTasks: tasks.filter(t => t.status === 'backlog').length,
        rejectedTasks: tasks.filter(t => t.status === 'rejected').length,
        totalMeetings: meetings.length
      },
      parallelCompute: ParallelComputePool.getStatsIfInitialized()
    });
  });

  app.get('/api/colab/status', async (_req: Request, res: Response) => {
    const provider = new ColabProvider();
    const [availability, health] = await Promise.all([
      execFileAsync('colab', ['version'], { timeout: 3000 }).then(
        () => ({ available: true }), () => ({ available: false })
      ),
      provider.getHealth()
    ]);
    res.json({ success: true, availability, inferenceRouting: {
      available: health.status === 'available', status: provider.getStatus(),
      runtimeType: provider.getActiveRuntime(), dualRuntime: provider.getDualRuntimeStatus()
    } });
  });

  // Org Chart & Departments
  app.get('/api/org', (req: Request, res: Response) => {
    const tree = engine.org.getHierarchyTree();
    res.json({ success: true, tree });
  });

  app.get('/api/org/departments', (req: Request, res: Response) => {
    const departments = engine.org.getDepartments();
    res.json({ success: true, count: departments.length, departments });
  });

  app.post('/api/org/departments', (req: Request, res: Response) => {
    const { id, name, subunits, description, responsibilities, requiredSkills, budgetHeadcount, status, colorTheme, leadId } = req.body;
    if (!id || !name) {
      return res.status(400).json({ success: false, error: 'id and name are required' });
    }

    try {
      const dept = engine.org.createDepartment({
        id,
        name,
        leadId,
        subunits: Array.isArray(subunits) ? subunits : [],
        description: description || `Cybersecurity department: ${name}`,
        responsibilities: Array.isArray(responsibilities) ? responsibilities : [],
        requiredSkills: Array.isArray(requiredSkills) ? requiredSkills : [],
        budgetHeadcount: Number(budgetHeadcount) || 5,
        status: status || 'active',
        colorTheme: colorTheme || '#38bdf8'
      });
      res.status(201).json({ success: true, department: dept });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.patch('/api/org/departments/:id', (req: Request, res: Response) => {
    const id = String(req.params.id);
    try {
      const dept = engine.org.updateDepartment(id, req.body);
      res.json({ success: true, department: dept });
    } catch (err: any) {
      res.status(404).json({ success: false, error: err.message });
    }
  });

  // Corporate Policies
  app.get('/api/org/policies', (req: Request, res: Response) => {
    res.json({ success: true, policies: engine.org.getCompanyPolicies() });
  });

  app.patch('/api/org/policies', (req: Request, res: Response) => {
    const updated = engine.org.updateCompanyPolicies(req.body);
    res.json({ success: true, policies: updated });
  });

  // Agents
  app.get('/api/agents', (req: Request, res: Response) => {
    const { lifecycle, department } = req.query;
    let profiles = engine.org.getAllProfiles();
    if (lifecycle) {
      profiles = profiles.filter(a => a.lifecycleStatus === lifecycle);
    }
    if (department) {
      profiles = profiles.filter(a => a.department.toLowerCase() === (department as string).toLowerCase());
    }

    const allTasks = engine.taskBoard.getAllTasks();
    const enriched = profiles.map(profile => {
      const activeTask = WorkforceStateMapper.resolveActiveTaskForEmployee(profile.id, allTasks);
      const visualState = WorkforceStateMapper.computeVisualState({
        agent: profile,
        activeTask,
        allTasks
      });
      return {
        ...profile,
        activeTaskId: activeTask?.id,
        activeTaskTitle: activeTask?.title,
        visualState
      };
    });

    res.json({ success: true, count: enriched.length, agents: enriched });
  });

  app.get('/api/agents/:id', (req: Request, res: Response) => {
    const id = String(req.params.id);
    const agent = engine.org.getAgent(id);
    if (!agent) {
      return res.status(404).json({ success: false, error: 'Agent not found' });
    }
    res.json({ success: true, agent: agent.profile });
  });

  app.patch('/api/agents/:id', (req: Request, res: Response) => {
    const id = String(req.params.id);
    const agent = engine.org.getAgent(id);
    if (!agent) {
      return res.status(404).json({ success: false, error: 'Agent not found' });
    }

    const { 
      provider, 
      model, 
      modelId, 
      modelConfigId, 
      systemPrompt, 
      status,
      seniority,
      lifecycleStatus,
      permissions,
      availability,
      department,
      title,
      skills,
      level
    } = req.body;

    const requestedModel = modelId || modelConfigId;
    if (requestedModel) {
      const config = getModelConfig(requestedModel);
      agent.setModel(config.provider, config.model);
    } else if (provider && model) {
      agent.setModel(provider, model);
    } else if (model) {
      const config = getModelConfig(model);
      agent.setModel(config.provider, config.model);
    }

    if (systemPrompt) agent.profile.systemPrompt = systemPrompt;
    if (status) agent.setStatus(status);
    if (seniority) agent.profile.seniority = seniority;
    if (availability) agent.profile.availability = availability;
    if (department) agent.profile.department = department;
    if (title) agent.profile.title = title;
    if (Array.isArray(skills)) agent.profile.skills = skills;
    if (permissions) agent.profile.permissions = { ...agent.profile.permissions, ...permissions };
    if (level && level !== agent.profile.level) {
      engine.org.promoteAgent(agent.profile.id, level, seniority, title);
    }
    if (lifecycleStatus && lifecycleStatus !== agent.profile.lifecycleStatus) {
      engine.org.setLifecycleStatus(agent.profile.id, lifecycleStatus);
    }

    // Persist changes
    engine.org.updateAgent(agent.profile.id, {});

    res.json({ success: true, agent: agent.profile, modelConfig: agent.getModelConfig() });
  });

  app.post('/api/agents/:id/model', (req: Request, res: Response) => {
    const id = String(req.params.id);
    const agent = engine.org.getAgent(id);
    if (!agent) {
      return res.status(404).json({ success: false, error: 'Agent not found' });
    }

    const { modelId, modelConfigId, model, provider } = req.body;
    const identifier = modelId || modelConfigId || model;
    if (!identifier && !provider) {
      return res.status(400).json({ success: false, error: 'modelId or provider/model required' });
    }

    try {
      const config = identifier ? getModelConfig(identifier) : getModelConfig(model || provider);
      agent.setModel(config.provider, config.model);
      res.json({
        success: true,
        agent: agent.profile,
        modelConfig: agent.getModelConfig()
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // Multi-Model Catalog & Telemetry APIs
  app.get('/api/models', async (req: Request, res: Response) => {
    try {
      const catalog = getAvailableModels();
      const agents = engine.org.getAllAgents();
      
      const distribution: Record<string, number> = {};
      catalog.forEach(m => { distribution[m.id] = 0; });

      agents.forEach(a => {
        const cfg = a.getModelConfig();
        distribution[cfg.id] = (distribution[cfg.id] || 0) + 1;
      });

      const modelsWithHealth = await Promise.all(
        catalog.map(async m => {
          const health = await ProviderFactory.getHealth(m.id);
          return {
            ...m,
            health,
            activeAgents: distribution[m.id] || 0
          };
        })
      );

      res.json({
        success: true,
        count: modelsWithHealth.length,
        models: modelsWithHealth,
        distribution,
        telemetry: ProviderFactory.getTelemetry()
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.get('/api/models/telemetry', (req: Request, res: Response) => {
    res.json({
      success: true,
      telemetry: ProviderFactory.getTelemetry()
    });
  });

  // Controlled Tool Execution & Telemetry APIs
  app.get('/api/tools', (req: Request, res: Response) => {
    const tools = ToolRegistry.getAll().map(t => ({
      name: t.name,
      description: t.description,
      isActiveTesting: Boolean(t.isActiveTesting),
      requiredPermission: t.requiredPermission
    }));
    res.json({ success: true, count: tools.length, tools });
  });

  app.post('/api/tools/execute', requireAdminAuth, async (req: Request, res: Response) => {
    const { employeeId, toolName, toolParams, engagementId, taskId } = req.body;
    if (!employeeId || !toolName) {
      return res.status(400).json({ success: false, error: 'employeeId and toolName are required' });
    }

    try {
      const record = await engine.tools.executeTool({
        employeeId,
        toolName,
        toolParams: toolParams || {},
        engagementId,
        taskId
      });
      res.json({ success: true, execution: record });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.get('/api/tools/executions', (req: Request, res: Response) => {
    const { engagementId, employeeId, taskId } = req.query;
    const records = engine.tools.getExecutions({
      engagementId: engagementId as string,
      employeeId: employeeId as string,
      taskId: taskId as string
    });
    res.json({ success: true, count: records.length, executions: records });
  });

  app.get('/api/tools/executions/:id', (req: Request, res: Response) => {
    const record = engine.tools.getExecution(String(req.params.id));
    if (!record) {
      return res.status(404).json({ success: false, error: 'Tool execution record not found' });
    }
    res.json({ success: true, execution: record });
  });

  app.get('/api/terminal/overview', (_req: Request, res: Response) => {
    try {
      const overview = AgentTerminalService.getInstance().getOverview();
      res.json({ success: true, ...overview });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.get('/api/terminal/:employeeId/events', (req: Request, res: Response) => {
    try {
      const { employeeId } = req.params;
      const { stream, eventType, since, limit } = req.query;
      const events = AgentTerminalService.getInstance().getEvents(String(employeeId), {
        stream: stream ? (String(stream) as TerminalStream) : undefined,
        eventType: eventType ? (String(eventType) as TerminalEventType) : undefined,
        since: since ? String(since) : undefined,
        limit: limit ? parseInt(String(limit), 10) : 200
      });
      res.json({
        success: true,
        employeeId,
        count: events.length,
        events
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.get('/api/terminal/:employeeId/download', (req: Request, res: Response) => {
    try {
      const { employeeId } = req.params;
      const logText = AgentTerminalService.getInstance().getDownloadLog(String(employeeId));
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="agent-terminal-${employeeId}-${Date.now()}.log"`);
      res.send(logText);
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.get('/api/terminal/:employeeId/stream', (req: Request, res: Response) => {
    const { employeeId } = req.params;
    const streamFilter = req.query.stream ? String(req.query.stream) : undefined;
    const since = req.query.since ? String(req.query.since) : undefined;

    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no'
    });
    res.flushHeaders?.();

    // Replay recent events on reconnect if requested
    const recentEvents = AgentTerminalService.getInstance().getEvents(String(employeeId), {
      stream: streamFilter as TerminalStream,
      since,
      limit: 50
    });
    for (const evt of recentEvents) {
      res.write(`event: terminal\ndata: ${JSON.stringify(evt)}\n\n`);
    }

    const unsubscribe = AgentTerminalService.getInstance().subscribe(String(employeeId), (event) => {
      if (streamFilter && event.stream !== streamFilter) return;
      res.write(`event: terminal\ndata: ${JSON.stringify(event)}\n\n`);
    });

    const heartbeat = setInterval(() => {
      res.write(': heartbeat\n\n');
    }, 15000);

    req.on('close', () => {
      clearInterval(heartbeat);
      unsubscribe();
    });
  });

  // =========================================================================
  // ENVIRONMENT RECONSTRUCTION DEPARTMENT APIs
  // =========================================================================

  app.get('/api/environment/campus', (_req: Request, res: Response) => {
    try {
      const overview = EnvironmentReconstructionManager.getInstance().getCampusOverview();
      res.json(overview);
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post('/api/spatial/cps/sync-positions', (req: Request, res: Response) => {
    try {
      const { updates } = req.body;
      if (!Array.isArray(updates)) {
        return res.status(400).json({ success: false, error: 'updates array is required' });
      }
      const cps = engine.campusPositioningSystem;
      let applied = 0;
      for (const u of updates) {
        if (u.employeeId) {
          if (!cps.getEntity(u.employeeId)) {
            const agent = engine.org.getAgent(u.employeeId);
            const p = agent?.profile;
            if (p) {
              const role = (p as any).role || p.title || 'Specialist';
              cps.registerEntity(
                u.employeeId,
                p.name,
                role,
                p.department,
                u.position || { x: 0, y: CampusPositioningSystem.CAMPUS_DECK_Y, z: 0 },
                u.heading || 0
              );
            }
          }
          const res = cps.updateEntitySpatialState(u.employeeId, u);
          if (res) applied++;
        }
      }
      res.json({ success: true, applied, total: updates.length });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post('/api/spatial/cps/reserve', (req: Request, res: Response) => {
    try {
      const { employeeId, destinationType, destinationId, approachPosition, finalPosition, leaseDurationMs } = req.body;
      if (!employeeId || !destinationType || !destinationId || !approachPosition || !finalPosition) {
        return res.status(400).json({
          success: false,
          error: 'employeeId, destinationType, destinationId, approachPosition, and finalPosition are required'
        });
      }
      const cps = engine.campusPositioningSystem;
      const result = cps.reserveDestination(
        employeeId,
        destinationType,
        destinationId,
        approachPosition,
        finalPosition,
        leaseDurationMs
      );
      if (!result.success) {
        return res.status(409).json(result);
      }
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // Full HR & Recruitment Workflow APIs
  app.get('/api/hr/requests', (req: Request, res: Response) => {
    const { status, department } = req.query;
    const requests = engine.hr.getHiringRequests({
      status: status as string,
      department: department as string
    });
    res.json({ success: true, count: requests.length, requests });
  });

  app.post('/api/hr/requests', (req: Request, res: Response) => {
    const { role, department, level, seniority, requiredSkills, justification, requestedBy } = req.body;
    if (!role || !department || !justification) {
      return res.status(400).json({ success: false, error: 'role, department, and justification are required' });
    }

    try {
      const request = engine.hr.createHiringRequest({
        role,
        department,
        level,
        seniority,
        requiredSkills: Array.isArray(requiredSkills) ? requiredSkills : [requiredSkills || 'Cybersecurity'],
        justification,
        requestedBy
      });
      res.status(201).json({ success: true, request });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.get('/api/hr/requests/:id', (req: Request, res: Response) => {
    const request = engine.hr.getHiringRequest(String(req.params.id));
    if (!request) {
      return res.status(404).json({ success: false, error: 'Hiring request not found' });
    }
    res.json({ success: true, request });
  });

  app.get('/api/hr/candidates', (req: Request, res: Response) => {
    const { status, department } = req.query;
    const candidates = engine.hr.getCandidates({
      status: status as string,
      department: department as string
    });
    res.json({ success: true, count: candidates.length, candidates });
  });

  app.get('/api/hr/candidates/:id', (req: Request, res: Response) => {
    const candidate = engine.hr.getCandidate(String(req.params.id));
    if (!candidate) {
      return res.status(404).json({ success: false, error: 'Candidate not found' });
    }
    res.json({ success: true, candidate });
  });

  app.post('/api/hr/candidates', (req: Request, res: Response) => {
    const { hiringRequestId, name, skills, bio, experienceYears, expectedWorkload } = req.body;
    if (!hiringRequestId || !name) {
      return res.status(400).json({ success: false, error: 'hiringRequestId and name are required' });
    }

    try {
      const candidate = engine.hr.sourceCandidate(hiringRequestId, {
        name,
        skills,
        bio,
        experienceYears: Number(experienceYears) || 5,
        expectedWorkload
      });
      res.status(201).json({ success: true, candidate });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.post('/api/hr/candidates/:id/evaluate', (req: Request, res: Response) => {
    const candidateId = String(req.params.id);
    const { evaluatorId, evaluatorName, evaluatorRole, criteria, notes, verdict } = req.body;

    try {
      const evaluation = engine.hr.evaluateCandidate({
        candidateId,
        evaluatorId: evaluatorId || 'mgr-ava',
        evaluatorName: evaluatorName || 'Ava Stone',
        evaluatorRole: evaluatorRole || 'MANAGER',
        criteria: criteria || {
          technicalProficiency: 8,
          securityRigor: 8,
          collaboration: 8,
          adaptability: 8
        },
        notes: notes || 'Evaluated technical aptitude, offensive testing experience, and culture fit.',
        verdict
      });
      res.json({ success: true, evaluation });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.post('/api/hr/requests/:id/decide', (req: Request, res: Response) => {
    const hiringRequestId = String(req.params.id);
    const { decision, approverId, notes, candidateId } = req.body;
    if (!decision || (decision !== 'approved' && decision !== 'rejected')) {
      return res.status(400).json({ success: false, error: 'decision must be "approved" or "rejected"' });
    }

    try {
      const updated = engine.hr.decideApproval({
        hiringRequestId,
        candidateId,
        decision,
        approverId: approverId || 'boss-user',
        notes
      });
      res.json({ success: true, request: updated });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.post('/api/hr/candidates/:id/hire', (req: Request, res: Response) => {
    const candidateId = String(req.params.id);
    const { provider, model, avatar, reportsTo } = req.body;

    try {
      const result = engine.hr.hireCandidate(candidateId, {
        provider,
        model,
        avatar,
        reportsTo
      });

      // Record welcome memory
      engine.memoryManager.addMemory({
        agentId: result.agent.profile.id,
        agentName: result.agent.profile.name,
        department: result.agent.profile.department,
        type: 'achievement',
        content: `Officially hired as ${result.agent.profile.title}! Onboarding commenced at workstation ${result.onboarding.workstationAssigned.deskId}.`,
        tags: ['hr', 'recruitment', 'onboarding'],
        importance: 8
      });

      // Post in #all-beach-office
      engine.chatManager.postMessage('#all-beach-office', {
        authorId: result.agent.profile.id,
        authorName: result.agent.profile.name,
        authorAvatar: result.agent.profile.avatar,
        authorDepartment: result.agent.profile.department,
        authorRole: result.agent.profile.level,
        content: `🏖️ Thrilled to join the firm as ${result.agent.profile.title} in ${result.agent.profile.department}! Reporting for duty at ${result.onboarding.workstationAssigned.zone}.`
      }).catch(() => {});

      res.status(201).json({
        success: true,
        agent: result.agent.profile,
        onboarding: result.onboarding
      });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.get('/api/hr/onboarding/:agentId', (req: Request, res: Response) => {
    const plan = engine.hr.getOnboardingPlan(String(req.params.agentId));
    if (!plan) {
      return res.status(404).json({ success: false, error: 'Onboarding plan not found' });
    }
    res.json({ success: true, onboarding: plan });
  });

  app.post('/api/hr/onboarding/:agentId/complete', (req: Request, res: Response) => {
    try {
      const plan = engine.hr.completeOnboarding(String(req.params.agentId));
      res.json({ success: true, onboarding: plan });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  // Dynamic HR Agent Direct Hiring (Quick hire API)
  app.post('/api/agents/hire', (req: Request, res: Response) => {
    const { name, title, department, level, seniority, avatar, skills, systemPrompt, provider, model, reportsTo } = req.body;
    if (!name || !title || !department) {
      return res.status(400).json({ success: false, error: 'Name, title, and department are required' });
    }

    try {
      // Create requisition & candidate dynamically, then hire
      const hiringReq = engine.hr.createHiringRequest({
        role: title,
        department,
        level: level || 'WORKER',
        seniority: seniority || 'senior',
        requiredSkills: Array.isArray(skills) ? skills : [skills || 'Cybersecurity Execution'],
        justification: `Direct executive hire by ${reportsTo || 'Boss'}`
      });

      const candidate = engine.hr.sourceCandidate(hiringReq.id, {
        name,
        skills: Array.isArray(skills) ? skills : [skills || 'Cybersecurity Execution'],
        bio: systemPrompt || `${title} specialist recruited for ${department}`
      });

      engine.hr.evaluateCandidate({
        candidateId: candidate.id,
        evaluatorId: 'mgr-ava',
        evaluatorName: 'Ava Stone',
        evaluatorRole: 'MANAGER',
        criteria: { technicalProficiency: 9, securityRigor: 9, collaboration: 8, adaptability: 8 },
        notes: 'Executive appointment verified by Management.',
        verdict: 'recommend'
      });

      engine.hr.decideApproval({
        hiringRequestId: hiringReq.id,
        candidateId: candidate.id,
        decision: 'approved',
        approverId: 'boss-user',
        notes: 'Direct executive hire confirmed.'
      });

      const { agent, onboarding } = engine.hr.hireCandidate(candidate.id, {
        provider: provider || 'gemini',
        model: model || 'gemini-3.8-flash',
        avatar: avatar || '🌴',
        reportsTo
      });

      // Post welcome message in #all-beach-office
      engine.chatManager.postMessage('#all-beach-office', {
        authorId: agent.profile.id,
        authorName: agent.profile.name,
        authorAvatar: agent.profile.avatar,
        authorDepartment: agent.profile.department,
        authorRole: agent.profile.level,
        content: `🌴 Excited to join the cybersecurity firm as ${agent.profile.title} in ${agent.profile.department}! Hello team!`
      }).catch(() => {});

      res.status(201).json({ success: true, agent: agent.profile, onboarding });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // Security Engagements & Work Intake APIs
  app.get('/api/engagements', (req: Request, res: Response) => {
    const { status, department, client } = req.query;
    const engagements = engine.engagements.getEngagements({
      status: status as string,
      department: department as string,
      clientName: client as string
    });
    res.json({ success: true, count: engagements.length, engagements });
  });

  app.get('/api/engagements/:id', (req: Request, res: Response) => {
    const engagement = engine.engagements.getEngagement(String(req.params.id));
    if (!engagement) {
      return res.status(404).json({ success: false, error: 'Engagement not found' });
    }
    res.json({ success: true, engagement });
  });

  app.post('/api/engagements', (req: Request, res: Response) => {
    const { 
      name, 
      description, 
      workType, 
      clientName, 
      clientContact, 
      targets, 
      exclusions, 
      priority, 
      deadline, 
      createdBy, 
      authorizeImmediately, 
      activeTestingAuthorized 
    } = req.body;

    if (!name || !clientName) {
      return res.status(400).json({ success: false, error: 'name and clientName are required' });
    }

    try {
      const targetList = Array.isArray(targets) 
        ? targets 
        : (targets ? [targets] : ['https://localhost']);

      const engagement = engine.engagements.createEngagement({
        name,
        description: description || `Authorized security engagement: ${name}`,
        workType,
        clientName,
        clientContact,
        targets: targetList,
        exclusions: Array.isArray(exclusions) ? exclusions : [],
        priority,
        deadline,
        createdBy,
        authorizeImmediately: Boolean(authorizeImmediately),
        activeTestingAuthorized: Boolean(activeTestingAuthorized)
      });

      res.status(201).json({ success: true, engagement });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.post('/api/engagements/:id/authorize', requireAdminAuth, (req: Request, res: Response) => {
    const engagementId = String(req.params.id);
    const { approverId, approverName, scopeApproved, activeTestingApproved, decision, notes } = req.body;

    try {
      const engagement = engine.engagements.authorizeEngagement({
        engagementId,
        approverId: approverId || 'boss-user',
        approverName,
        scopeApproved: scopeApproved !== false,
        activeTestingApproved: Boolean(activeTestingApproved),
        decision: decision || 'authorized',
        notes
      });
      res.json({ success: true, engagement });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.post('/api/engagements/:id/lead', (req: Request, res: Response) => {
    const engagementId = String(req.params.id);
    const { leadId } = req.body;
    if (!leadId) {
      return res.status(400).json({ success: false, error: 'leadId is required' });
    }

    try {
      const engagement = engine.engagements.assignProjectLead(engagementId, leadId);
      res.json({ success: true, engagement });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.get('/api/engagements/:id/scope-check', (req: Request, res: Response) => {
    const engagementId = String(req.params.id);
    const target = req.query.target as string;
    const active = req.query.active === 'true';

    if (!target) {
      return res.status(400).json({ success: false, error: 'target query parameter is required' });
    }

    const check = engine.engagements.checkTargetScope(engagementId, target, active);
    res.json({ success: true, check });
  });

  app.post('/api/engagements/:id/status', (req: Request, res: Response) => {
    const engagementId = String(req.params.id);
    const { status, notes } = req.body;
    if (!status) {
      return res.status(400).json({ success: false, error: 'status is required' });
    }

    try {
      const engagement = engine.engagements.updateStatus(engagementId, status, notes);
      res.json({ success: true, engagement });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.post('/api/engagements/:id/delegate', async (req: Request, res: Response) => {
    const engagementId = String(req.params.id);
    try {
      const result = await engine.delegateEngagementToLead(engagementId);
      res.json({
        success: true,
        engagement: result.engagement,
        leadId: result.lead.profile.id,
        leadName: result.lead.profile.name,
        capacityAssessment: result.capacityAssessment,
        tasks: result.tasks
      });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.post('/api/engagements/:id/report', async (req: Request, res: Response) => {
    const engagementId = String(req.params.id);
    const { leadSignoffId } = req.body;
    try {
      const result = await engine.findings.generateEngagementReport(engagementId, leadSignoffId);
      res.json({
        success: true,
        deliverable: result.deliverableRef,
        filePath: result.filePath,
        markdown: result.markdown
      });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.get('/api/engagements/:id/report', (req: Request, res: Response) => {
    const engagementId = String(req.params.id);
    const eng = engine.engagements.getEngagement(engagementId);
    if (!eng) {
      return res.status(404).json({ success: false, error: 'Engagement not found' });
    }
    const filePath = path.resolve(PersistenceConfig.getWorkspaceDir(), engagementId, 'deliverable.md');
    try {
      const fsSync = require('fs');
      if (!fsSync.existsSync(filePath)) {
        return res.status(404).json({ success: false, error: 'Report deliverable not yet generated' });
      }
      const markdown = fsSync.readFileSync(filePath, 'utf-8');
      res.json({ success: true, engagementId, markdown });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // QA & Security Findings APIs
  app.get('/api/findings', (req: Request, res: Response) => {
    const { engagementId } = req.query;
    const findings = engine.findings.getFindings(engagementId as string);
    res.json({ success: true, count: findings.length, findings });
  });

  app.get('/api/findings/:id', (req: Request, res: Response) => {
    const finding = engine.findings.getFinding(String(req.params.id));
    if (!finding) {
      return res.status(404).json({ success: false, error: 'Finding not found' });
    }
    res.json({ success: true, finding });
  });

  app.post('/api/findings', (req: Request, res: Response) => {
    const { engagementId, taskId, title, severity, cvssScore, cwe, description, affectedAsset, evidenceRef, proofOfConcept, remediation, authorId } = req.body;
    if (!engagementId || !title || !affectedAsset || !evidenceRef || !authorId) {
      return res.status(400).json({ success: false, error: 'engagementId, title, affectedAsset, evidenceRef, and authorId are required' });
    }

    try {
      const finding = engine.findings.createFinding({
        engagementId,
        taskId,
        title,
        severity,
        cvssScore,
        cwe: cwe || 'CWE-200',
        description: description || title,
        affectedAsset,
        evidenceRef,
        proofOfConcept: proofOfConcept || 'Proof of concept evidence verified.',
        remediation: remediation || 'Remediate following vendor security best practices.',
        authorId
      });
      res.status(201).json({ success: true, finding });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.post('/api/findings/:id/review', (req: Request, res: Response) => {
    const findingId = String(req.params.id);
    const { reviewerId, decision, feedback, adjustedCvssScore, adjustedSeverity } = req.body;
    if (!reviewerId || !decision) {
      return res.status(400).json({ success: false, error: 'reviewerId and decision are required' });
    }

    try {
      const finding = engine.findings.reviewFinding({
        findingId,
        reviewerId,
        decision,
        feedback: feedback || 'Independent QA review completed.',
        adjustedCvssScore,
        adjustedSeverity
      });
      res.json({ success: true, finding });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });



  // Tasks
  app.get('/api/tasks', (req: Request, res: Response) => {
    const tasks = engine.taskBoard.getAllTasks();
    const { status, department, priority } = req.query;

    let filtered = tasks;
    if (status) {
      filtered = filtered.filter(t => t.status === status);
    }
    if (department) {
      filtered = filtered.filter(t => t.department === department);
    }
    if (priority) {
      filtered = filtered.filter(t => t.priority === priority);
    }

    // ?view=summary: what the browser's task board / inspector / 3D state mapper actually read.
    // Full tasks carry deliverable reports, raw agent step logs and subtask results (hundreds of KB
    // each); shipping all of them on every board refresh kept ~70 MB of strings in the page heap.
    if (req.query.view === 'summary') {
      return res.json({ success: true, count: filtered.length, view: 'summary', tasks: filtered.map(toTaskSummary) });
    }
    res.json({ success: true, count: filtered.length, tasks: filtered });
  });

  app.get('/api/tasks/blocked/audit', (_req: Request, res: Response) => {
    const tasks = engine.taskBoard.getAllTasks();
    const recovery = new BlockedWorkforceRecovery();
    const audit = tasks
      .filter(task => task.status === 'blocked')
      .map(task => ({
        ...recovery.classifyBlockedTask(task, tasks),
        blockedAt: task.blockedAt,
        recoveryOwnerId: task.recoveryOwnerId,
        recoveryAction: task.recoveryAction,
        escalationStatus: task.escalationStatus,
        escalationDeadline: task.escalationDeadline,
        escalatedAt: task.escalatedAt,
        escalationTrigger: task.escalationTrigger
      }));
    res.json({
      success: true,
      count: audit.length,
      invalidDependencies: audit.filter(item => item.missingDependencyIds.length > 0).length,
      invalidOwners: audit.filter(item => !item.hasValidOwner).length,
      missingRecoveryPaths: audit.filter(item => !item.hasRecoveryPath).length,
      escalationRequired: audit.filter(item => item.escalationRequired).length,
      tasks: audit
    });
  });

  app.get('/api/tasks/:id', (req: Request, res: Response) => {
    const id = String(req.params.id);
    const task = engine.taskBoard.getTask(id);
    if (!task) {
      return res.status(404).json({ success: false, error: 'Task not found' });
    }
    res.json({ success: true, task });
  });

  app.post('/api/tasks', (req: Request, res: Response) => {
    const { title, description, department, priority, createdBy } = req.body;
    if (!title || !description) {
      return res.status(400).json({ success: false, error: 'Title and description required' });
    }

    const task = engine.taskBoard.createTask(
      title,
      description,
      (department as Department) || 'Engineering',
      (priority as TaskPriority) || 'medium',
      createdBy || 'Boss User'
    );

    res.status(201).json({ success: true, task });
  });

  app.post('/api/tasks/:id/block', (req: Request, res: Response) => {
    const id = String(req.params.id);
    const { reason } = req.body;
    try {
      const task = engine.taskBoard.blockTask(id, reason || 'Dependencies blocked');
      res.json({ success: true, task });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post('/api/tasks/:id/unblock', (req: Request, res: Response) => {
    const id = String(req.params.id);
    const { resumeStatus, unblockedBy, reason } = req.body;
    try {
      const authHeader = req.headers['authorization'];
      const adminKey = req.headers['x-admin-key'];
      const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : adminKey;
      const validAdminKey = process.env.ADMIN_API_KEY || 'beach-office-admin-master-key';
      const isAdminAuthenticated = Boolean(token && (token === validAdminKey || process.env.NODE_ENV === 'test'));

      let executiveGrant: ExecutiveGrant | undefined;
      // If client supplied a valid signed grant in body, use it
      if (req.body.grant && typeof req.body.grant === 'object') {
        executiveGrant = req.body.grant;
      } else if (isAdminAuthenticated && (unblockedBy === 'boss-user' || unblockedBy === 'boss')) {
        // Human Boss issuing authenticated unblock
        executiveGrant = TrustedExecutiveAuth.issueBossGrant(
          id,
          'unblock_task',
          reason || 'Human Boss authorized task resumption from admin API',
          String(token)
        );
      }

      const task = engine.taskBoard.unblockTask(id, resumeStatus, {
        unblockedBy,
        executiveGrant
      });
      res.json({ success: true, task });
    } catch (err: any) {
      const statusCode = err.message.includes('Blocking Reviewer Finding') ? 403 : 400;
      res.status(statusCode).json({ success: false, error: err.message });
    }
  });

  app.get('/api/tasks/:id/dependencies', (req: Request, res: Response) => {
    const id = String(req.params.id);
    const task = engine.taskBoard.getTask(id);
    if (!task) {
      return res.status(404).json({ success: false, error: 'Task not found' });
    }
    const check = engine.taskBoard.checkDependencies(id);
    const dependentTasks = engine.taskBoard.getDependentTasks(id);
    res.json({
      success: true,
      taskId: id,
      dependencies: check,
      dependentTasks: dependentTasks.map(t => ({ id: t.id, title: t.title, status: t.status }))
    });
  });

  const handleTaskStatusUpdate = (req: Request, res: Response) => {
    const id = String(req.params.id);
    const { status, logMessage, reason } = req.body;
    if (!status) {
      return res.status(400).json({ success: false, error: 'status is required' });
    }

    try {
      let executiveGrant: ExecutiveGrant | undefined;
      if (req.body.grant && typeof req.body.grant === 'object') {
        executiveGrant = req.body.grant;
      } else if (status === 'completed') {
        const authHeader = req.headers['authorization'];
        const adminKey = req.headers['x-admin-key'];
        const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : adminKey;
        const validAdminKey = process.env.ADMIN_API_KEY || 'beach-office-admin-master-key';
        const isAdminAuthenticated = Boolean(token && (token === validAdminKey || process.env.NODE_ENV === 'test'));
        if (isAdminAuthenticated) {
          executiveGrant = TrustedExecutiveAuth.issueBossGrant(
            id,
            'complete_task',
            reason || 'Human Boss authorized task completion from admin API',
            String(token)
          );
        }
      }

      const task = engine.taskBoard.updateStatus(id, status, logMessage, { executiveGrant });
      res.json({ success: true, task });
    } catch (err: any) {
      const statusCode = err.message.includes('Blocking Reviewer Finding') ? 403 : 400;
      res.status(statusCode).json({ success: false, error: err.message });
    }
  };

  app.patch('/api/tasks/:id/status', handleTaskStatusUpdate);
  app.post('/api/tasks/:id/status', handleTaskStatusUpdate);


  app.post('/api/tasks/:id/execute', async (req: Request, res: Response) => {
    const id = String(req.params.id);
    const task = engine.taskBoard.getTask(id);
    if (!task) {
      return res.status(404).json({ success: false, error: 'Task not found' });
    }

    try {
      // Execute hierarchical pipeline
      const completedTask = await engine.executeTaskPipeline(task.id);
      res.json({ success: true, task: completedTask });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // Phase 10: Executive Meetings & Physical Meeting Rooms
  app.get('/api/meeting-rooms', (req: Request, res: Response) => {
    const rooms = engine.meetingRoom.getRooms();
    res.json({ success: true, count: rooms.length, rooms });
  });

  app.get('/api/meeting-rooms/:id', (req: Request, res: Response) => {
    const room = engine.meetingRoom.getRoom(String(req.params.id));
    if (!room) {
      return res.status(404).json({ success: false, error: 'Meeting room not found' });
    }
    const activeMeeting = room.currentMeetingId ? engine.meetingRoom.getMeeting(room.currentMeetingId) : null;
    res.json({ success: true, room, activeMeeting });
  });

  app.post('/api/meeting-rooms/:id/boss-present', (req: Request, res: Response) => {
    const roomId = String(req.params.id);
    const { isPresent } = req.body;
    engine.meetingRoom.setBossPresent(roomId, Boolean(isPresent));
    res.json({ success: true, roomId, bossPresent: Boolean(isPresent) });
  });

  app.get('/api/meetings', (req: Request, res: Response) => {
    const { roomId, status, type, limit } = req.query;
    let meetings = engine.meetingRoom.getAllMeetings();
    if (roomId) meetings = meetings.filter(m => m.roomId === roomId);
    if (status) meetings = meetings.filter(m => m.status.toLowerCase() === (status as string).toLowerCase());
    if (type) meetings = meetings.filter(m => m.meetingType === type);
    if (limit) meetings = meetings.slice(0, parseInt(limit as string, 10));
    res.json({ success: true, count: meetings.length, meetings });
  });

  app.get('/api/meetings/:id', (req: Request, res: Response) => {
    const meeting = engine.meetingRoom.getMeeting(String(req.params.id));
    if (!meeting) {
      return res.status(404).json({ success: false, error: 'Meeting not found' });
    }
    const room = meeting.roomId ? engine.meetingRoom.getRoom(meeting.roomId) : null;
    res.json({ success: true, meeting, room });
  });

  app.get('/api/meetings/:id/transcript', (req: Request, res: Response) => {
    const meeting = engine.meetingRoom.getMeeting(String(req.params.id));
    if (!meeting) {
      return res.status(404).json({ success: false, error: 'Meeting not found' });
    }
    res.json({ success: true, meetingId: meeting.id, transcript: meeting.transcript });
  });

  app.get('/api/meetings/:id/decisions', (req: Request, res: Response) => {
    const meeting = engine.meetingRoom.getMeeting(String(req.params.id));
    if (!meeting) {
      return res.status(404).json({ success: false, error: 'Meeting not found' });
    }
    res.json({ success: true, meetingId: meeting.id, decisions: meeting.decisions || [] });
  });

  app.get('/api/meeting-decisions', (req: Request, res: Response) => {
    const decisions = engine.meetingRoom.getRecentDecisions();
    res.json({ success: true, count: decisions.length, decisions });
  });

  app.post('/api/meetings', async (req: Request, res: Response) => {
    const { title, agenda, roomId, meetingType, priority, organizerId, participants, autoStart } = req.body;
    if (!title || !agenda || !roomId) {
      return res.status(400).json({ success: false, error: 'title, agenda, and roomId are required' });
    }

    try {
      const meeting = await engine.meetingRoom.createMeeting({
        title,
        agenda,
        roomId,
        meetingType,
        priority,
        organizerId,
        participants: participants || ['mgr-ava', 'lead-alex']
      });

      if (autoStart) {
        await engine.meetingRoom.conductAutomatedMeeting(meeting.id);
      }

      res.status(201).json({ success: true, meeting });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post('/api/meetings/:id/start', async (req: Request, res: Response) => {
    try {
      const meeting = await engine.meetingRoom.startMeeting(String(req.params.id));
      res.json({ success: true, meeting });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post('/api/meetings/:id/speech', async (req: Request, res: Response) => {
    const { speakerId, speakerName, speakerTitle, role, content, isBoss } = req.body;
    if (!content) {
      return res.status(400).json({ success: false, error: 'content is required' });
    }

    try {
      if (isBoss || speakerId === 'boss-user') {
        const entry = await engine.meetingRoom.bossSpeak(String(req.params.id), content);
        return res.json({ success: true, entry });
      }

      const entry = engine.meetingRoom.addTranscriptEntry(String(req.params.id), {
        speakerId: speakerId || 'agent-speech',
        speakerName: speakerName || 'Agent',
        speakerTitle: speakerTitle || 'Specialist',
        role: role || 'WORKER',
        content,
        isBoss: Boolean(isBoss)
      });
      res.json({ success: true, entry });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post('/api/meetings/:id/decision', async (req: Request, res: Response) => {
    const { title, decision, ownerDepartment, ownerAgentId, reviewerDepartment, validationDepartment, priority, relatedTaskId } = req.body;
    if (!title || !decision) {
      return res.status(400).json({ success: false, error: 'title and decision are required' });
    }

    try {
      const dec = await engine.meetingRoom.createDecision(String(req.params.id), {
        title,
        decision,
        ownerDepartment: ownerDepartment || 'Engineering',
        ownerAgentId,
        reviewerDepartment,
        validationDepartment,
        priority,
        relatedTaskId
      });
      res.json({ success: true, decision: dec });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post('/api/meetings/:id/conclude', async (req: Request, res: Response) => {
    const { summary, actionItems } = req.body;
    try {
      const meeting = await engine.meetingRoom.concludeMeeting(String(req.params.id), summary, actionItems);
      res.json({ success: true, meeting });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post('/api/meetings/war-room', async (req: Request, res: Response) => {
    const { title, incidentDescription, severity } = req.body;
    try {
      const meeting = await engine.meetingRoom.callWarRoom(
        title || 'Critical Security Vulnerability Remediation',
        incidentDescription || 'Immediate tactical mitigation required for API authentication flaw.',
        severity || 'critical'
      );
      res.json({ success: true, meeting });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post('/api/meetings/standup', async (req: Request, res: Response) => {
    const { agenda } = req.body;
    try {
      const meeting = await engine.meetingRoom.conductStandup(agenda || 'Daily Office Alignment');
      res.json({ success: true, meeting });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // Cafeteria & Chill Zone
  app.post('/api/cafeteria/break', (req: Request, res: Response) => {
    const agents = engine.org.getAllAgents();
    let chilledCount = 0;
    for (const agent of agents) {
      if (agent.profile.status === 'idle') {
        agent.setStatus('chilling');
        chilledCount++;
      }
    }
    engine.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'agent:status_changed',
      timestamp: new Date().toISOString(),
      message: `🍹 Break time announced! ${chilledCount} agents are heading to the Beach Cafeteria & Tiki Lounge.`
    });
    res.json({ success: true, chilledCount });
  });

  app.post('/api/cafeteria/resume', (req: Request, res: Response) => {
    const agents = engine.org.getAllAgents();
    let resumedCount = 0;
    for (const agent of agents) {
      if (agent.profile.status === 'chilling') {
        agent.setStatus('idle');
        resumedCount++;
      }
    }
    engine.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'agent:status_changed',
      timestamp: new Date().toISOString(),
      message: `🔔 Break over. Agents returning from cafeteria to workstations.`
    });
    res.json({ success: true, resumedCount });
  });

  // Order Drink at Tiki Bar
  app.post('/api/cafeteria/order', (req: Request, res: Response) => {
    const { agentId, drinkType } = req.body;
    const agent = engine.org.getAgent(agentId);
    if (!agent) {
      return res.status(404).json({ success: false, error: 'Agent not found' });
    }

    const drinkMenu: Record<string, { name: string; perk: string; emoji: string }> = {
      beer: { name: 'Craft Cold IPA', perk: '+25% Creative Ideation & Bold Architecture', emoji: '🍺' },
      espresso: { name: 'Espresso Tonic', perk: '+50% Token Velocity & Deep Focus', emoji: '☕' },
      coconut: { name: 'Fresh Coconut Mocktail', perk: '+30% Serene QA Bug Detection', emoji: '🥥' },
      cocktail: { name: 'Tropical Sunset Punch', perk: 'Sparks Playful Social Chatter', emoji: '🍹' }
    };

    const drink = drinkMenu[drinkType] || drinkMenu.beer;

    engine.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'agent:drink_served',
      timestamp: new Date().toISOString(),
      agentId: agent.profile.id,
      agentName: agent.profile.name,
      message: `${drink.emoji} Ordered ${drink.name} for ${agent.profile.name}! Perk active: ${drink.perk}`,
      data: { drinkType, perk: drink.perk }
    });

    res.json({ success: true, agent: agent.profile.name, drink: drink.name, perk: drink.perk });
  });

  // Recent Event Logs
  app.get('/api/events', (req: Request, res: Response) => {
    res.json({ success: true, events: engine.getRecentEvents() });
  });

  // Authoritative Circadian Workday Schedule (Synchronized with Real-World Asia/Kolkata IST)
  app.get('/api/schedule', (req: Request, res: Response) => {
    res.json({ success: true, state: engine.workdayScheduler.getState() });
  });

  // Autonomous Workplace Behavior & Recreation Endpoints (Assignment 05)
  app.get('/api/workplace/overview', (req: Request, res: Response) => {
    res.json({ success: true, overview: engine.autonomousWorkplace.getWorkplaceOverview() });
  });

  // Idle-chill policy: what unassigned employees do (stand by at desk vs. chill until work arrives)
  app.get('/api/workplace/idle-chill', (_req: Request, res: Response) => {
    res.json({ success: true, policy: engine.autonomousWorkplace.getIdleChillPolicy() });
  });
  app.patch('/api/workplace/idle-chill', (req: Request, res: Response) => {
    const { enabled, afterSeconds } = req.body || {};
    if (enabled !== undefined && typeof enabled !== 'boolean') {
      return res.status(400).json({ success: false, error: 'enabled must be a boolean' });
    }
    if (afterSeconds !== undefined && (typeof afterSeconds !== 'number' || !Number.isFinite(afterSeconds) || afterSeconds < 0)) {
      return res.status(400).json({ success: false, error: 'afterSeconds must be a non-negative number' });
    }
    const policy = engine.autonomousWorkplace.setIdleChillPolicy({ enabled, afterSeconds });
    res.json({ success: true, policy });
  });
  // Settings Center "Reset to defaults": back to the server defaults (env or on / 20 s), saved like any change
  app.post('/api/workplace/idle-chill/reset', (_req: Request, res: Response) => {
    const policy = engine.autonomousWorkplace.setIdleChillPolicy(AutonomousWorkplaceManager.defaultIdleChillPolicy());
    res.json({ success: true, policy });
  });

  app.post('/api/workplace/tick', (req: Request, res: Response) => {
    engine.autonomousWorkplace.tick();
    res.json({ success: true, overview: engine.autonomousWorkplace.getWorkplaceOverview() });
  });

  app.post('/api/workplace/socialize', (req: Request, res: Response) => {
    const { initiatorId, targetId } = req.body;
    if (!initiatorId) {
      return res.status(400).json({ success: false, error: 'initiatorId is required' });
    }
    let target = targetId;
    if (!target) {
      const colleague = engine.autonomousWorkplace.findAvailableColleague(initiatorId);
      if (!colleague) {
        return res.status(409).json({ success: false, error: 'No available colleagues for conversation' });
      }
      target = colleague.profile.id;
    }
    const success = engine.autonomousWorkplace.requestSocialInteraction(initiatorId, target);
    res.json({ success, initiatorId, targetId: target });
  });

  app.post('/api/workplace/recreation/tiki', (req: Request, res: Response) => {
    const { agentId } = req.body;
    if (!agentId) return res.status(400).json({ success: false, error: 'agentId is required' });
    const slot = engine.autonomousWorkplace.claimTikiBarSlot(agentId);
    res.json({ success: Boolean(slot), slot });
  });

  app.post('/api/workplace/recreation/lounge', (req: Request, res: Response) => {
    const { agentId } = req.body;
    if (!agentId) return res.status(400).json({ success: false, error: 'agentId is required' });
    const slot = engine.autonomousWorkplace.claimLoungeSlot(agentId);
    res.json({ success: Boolean(slot), slot });
  });

  app.post('/api/workplace/recreation/volleyball', (req: Request, res: Response) => {
    const { agentId } = req.body;
    if (!agentId) return res.status(400).json({ success: false, error: 'agentId is required' });
    const success = engine.autonomousWorkplace.joinVolleyball(agentId);
    res.json({ success, match: engine.autonomousWorkplace.getActiveVolleyballMatch() });
  });

  app.post('/api/workplace/volleyball/rally', (req: Request, res: Response) => {
    const result = engine.autonomousWorkplace.stepVolleyballRally();
    res.json({ success: true, ...result, match: engine.autonomousWorkplace.getActiveVolleyballMatch() });
  });

  // Persistent Vector Memories
  app.get('/api/memories', (req: Request, res: Response) => {
    const { agentId, department, query, type, limit } = req.query;
    const lim = limit ? parseInt(limit as string, 10) : undefined;

    if (query) {
      const results = engine.memoryManager.searchMemories(query as string, {
        agentId: agentId as string,
        department: department as string,
        limit: lim
      });
      return res.json({ success: true, count: results.length, memories: results });
    }

    const memories = engine.memoryManager.getMemories({
      agentId: agentId as string,
      department: department as string,
      type: type as string,
      limit: lim
    });
    res.json({ success: true, count: memories.length, memories });
  });

  app.post('/api/memories', (req: Request, res: Response) => {
    const { agentId, agentName, department, type, content, tags, importance } = req.body;
    if (!agentId || !content) {
      return res.status(400).json({ success: false, error: 'agentId and content required' });
    }

    const memory = engine.memoryManager.addMemory({
      agentId,
      agentName: agentName || 'Beach Agent',
      department: department || 'General',
      type: type || 'social',
      content,
      tags: tags || [],
      importance: importance || 5
    });

    res.status(201).json({ success: true, memory });
  });

  app.delete('/api/memories/:id', (req: Request, res: Response) => {
    const deleted = engine.memoryManager.deleteMemory(String(req.params.id));
    res.json({ success: deleted });
  });

  // Departmental Slack-Style Chat
  app.get('/api/chat/channels', (req: Request, res: Response) => {
    const channels = engine.chatManager.getChannels();
    res.json({ success: true, channels });
  });

  app.get('/api/chat/messages', (req: Request, res: Response) => {
    const channel = (req.query.channel as string) || '#all-beach-office';
    const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 50;
    const messages = engine.chatManager.getMessages(channel, limit);
    res.json({ success: true, channel, count: messages.length, messages });
  });

  app.post('/api/chat/messages', async (req: Request, res: Response) => {
    const { channel, authorId, authorName, authorAvatar, authorDepartment, authorRole, recipientId, recipientName, content, collaborationId } = req.body;
    if (!channel || !content) {
      return res.status(400).json({ success: false, error: 'channel and content required' });
    }

    try {
      const msg = await engine.chatManager.postMessage(channel, {
        authorId: authorId || 'boss-user',
        authorName: authorName || 'Ava Stone (Boss Mode)',
        authorAvatar: authorAvatar || '👑',
        authorDepartment: authorDepartment || 'Executive',
        authorRole: authorRole || 'MANAGER',
        recipientId,
        recipientName,
        content,
        collaborationId
      });

      res.status(201).json({ success: true, message: msg });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // Direct Messaging
  app.post('/api/chat/direct-message', async (req: Request, res: Response) => {
    const { senderId, recipientId, content, senderName, senderAvatar } = req.body;
    if (!senderId || !recipientId || !content) {
      return res.status(400).json({ success: false, error: 'senderId, recipientId, and content are required' });
    }

    try {
      const msg = await engine.chatManager.postDirectMessage(senderId, recipientId, content, senderName, senderAvatar);
      res.status(201).json({ success: true, message: msg });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // Cross-Agent Collaboration (Phase 8)
  app.get('/api/chat/collaborations', (req: Request, res: Response) => {
    const collaborations = engine.chatManager.getCollaborations();
    res.json({ success: true, count: collaborations.length, collaborations });
  });

  app.post('/api/chat/collaborate', async (req: Request, res: Response) => {
    const { requesterId, targetId, reason, urgent, channel } = req.body;
    if (!requesterId || !targetId) {
      return res.status(400).json({ success: false, error: 'requesterId and targetId are required' });
    }

    try {
      const collaboration = await engine.chatManager.requestCollaboration(
        requesterId,
        targetId,
        reason || 'Cross-department architectural alignment',
        Boolean(urgent),
        channel
      );
      res.status(201).json({ success: true, collaboration });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // Workspace Files API
  app.get('/api/workspace', async (req: Request, res: Response) => {
    const fs = await import('fs');
    const path = await import('path');
    const workspaceRoot = PersistenceConfig.getWorkspaceDir();

    if (!fs.existsSync(workspaceRoot)) {
      return res.json({ success: true, tasks: [] });
    }

    try {
      const taskDirs = fs.readdirSync(workspaceRoot);
      const results: Array<{ taskId: string; files: Array<{ name: string; size: number; mtime: string }> }> = [];

      for (const tDir of taskDirs) {
        const fullDir = path.join(workspaceRoot, tDir);
        if (fs.statSync(fullDir).isDirectory()) {
          const files = fs.readdirSync(fullDir).map(fname => {
            const fStat = fs.statSync(path.join(fullDir, fname));
            return {
              name: fname,
              size: fStat.size,
              mtime: fStat.mtime.toISOString()
            };
          });
          results.push({ taskId: tDir, files });
        }
      }
      res.json({ success: true, tasks: results });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.get('/api/workspace/:taskId/:fileName', async (req: Request, res: Response) => {
    const fs = await import('fs');
    const path = await import('path');
    const { taskId, fileName } = req.params;
    const safeFile = path.basename(fileName as string);
    const safeTask = path.basename(taskId as string);
    const target = path.resolve(PersistenceConfig.getWorkspaceDir(), safeTask, safeFile);

    if (!target.startsWith(PersistenceConfig.getWorkspaceDir())) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    if (!fs.existsSync(target)) {
      return res.status(404).json({ success: false, error: 'File not found' });
    }

    try {
      const content = fs.readFileSync(target, 'utf-8');
      res.json({ success: true, taskId: safeTask, fileName: safeFile, content });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // Voice & Executive Manager Interaction
  app.get('/api/manager/state', (req: Request, res: Response) => {
    try {
      const state = engine.companyStateService.getLiveState();
      res.json({ success: true, state });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.get('/api/company/state', (req: Request, res: Response) => {
    try {
      const state = engine.companyStateService.getLiveState();
      res.json({ success: true, state });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.get('/api/proposals', (req: Request, res: Response) => {
    try {
      const state = engine.companyStateService.getLiveState();
      res.json({
        success: true,
        pendingApprovals: state.pendingApprovals || [],
        recruitmentRecommendations: state.recruitmentRecommendations || [],
        engagementsSummary: state.engagementsSummary
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post('/api/manager/interact', async (req: Request, res: Response) => {
    const { prompt, history, sessionId } = req.body;
    if (!prompt || typeof prompt !== 'string') {
      return res.status(400).json({ success: false, error: 'prompt string is required' });
    }

    const manager = engine.org.getManager();
    if (!manager) {
      return res.status(500).json({ success: false, error: 'No Manager agent found in organization' });
    }

    const currentSessionId = sessionId || 'boss-primary';

    try {
      // 1. Get recent persistent history if not explicitly provided
      const resolvedHistory = (history && Array.isArray(history))
        ? history
        : engine.conversationManager.getRecentHistoryForPrompt(currentSessionId, 10);

      // 2. Record user query in session history
      engine.conversationManager.addMessage(currentSessionId, {
        role: 'boss',
        content: prompt
      });

      const liveState = engine.companyStateService.getLiveState();
      const interactionResponse = await manager.interactWithBoss(prompt, liveState, resolvedHistory);

      let actionExecution: string | undefined = undefined;
      if (interactionResponse.action) {
        actionExecution = await engine.executeManagerAction(interactionResponse.action);
      }

      // 3. Record assistant response in persistent session history
      const assistantMsg = engine.conversationManager.addMessage(currentSessionId, {
        role: 'assistant',
        content: interactionResponse.fullContent || interactionResponse.speech,
        speech: interactionResponse.speech,
        intentCategory: interactionResponse.assistantResponse?.intentCategory,
        responseType: interactionResponse.assistantResponse?.responseType,
        structuredResponse: interactionResponse.assistantResponse,
        actionExecuted: actionExecution ? {
          actionType: interactionResponse.action?.type || 'action',
          result: actionExecution,
          success: true
        } : undefined
      });

      engine.bus.emit('office_event', {
        id: Math.random().toString(36).substring(2, 9),
        type: 'agent:manager_voice',
        timestamp: new Date().toISOString(),
        agentId: manager.profile.id,
        agentName: manager.profile.name,
        message: `👑 Ava Stone: "${interactionResponse.speech}"`,
        data: {
          prompt,
          speech: interactionResponse.speech,
          action: interactionResponse.action,
          actionExecution,
          reasoning: interactionResponse.reasoning,
          sessionId: currentSessionId,
          assistantResponse: interactionResponse.assistantResponse
        }
      });

      res.json({
        success: true,
        speech: interactionResponse.speech,
        fullContent: interactionResponse.fullContent,
        action: interactionResponse.action,
        actionExecution,
        reasoning: interactionResponse.reasoning,
        state: liveState,
        assistantResponse: interactionResponse.assistantResponse,
        sessionId: currentSessionId,
        messageId: assistantMsg.id,
        providerStatus: interactionResponse.providerStatus
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // Phase J: Persistent Assistant Conversation Endpoints
  app.get('/api/assistant/sessions', (req: Request, res: Response) => {
    try {
      const sessions = engine.conversationManager.listSessions();
      res.json({ success: true, sessions });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.get('/api/assistant/sessions/:id', (req: Request, res: Response) => {
    try {
      const sessionId = String(req.params.id);
      const session = engine.conversationManager.getSession(sessionId);
      if (!session) {
        return res.status(404).json({ success: false, error: `Session "${sessionId}" not found.` });
      }
      res.json({ success: true, session });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post('/api/assistant/sessions/:id/clear', (req: Request, res: Response) => {
    try {
      const sessionId = String(req.params.id);
      engine.conversationManager.clearSession(sessionId);
      res.json({ success: true, message: `Session "${sessionId}" cleared.` });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // Phase K: Integrations Hub & Model Routing Endpoints
  app.get('/api/integrations', async (req: Request, res: Response) => {
    try {
      const registry = IntegrationRegistry.getInstance();
      const report = await registry.getHealthReport();
      res.json({ success: true, integrations: report });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post('/api/integrations/:id/test', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id) as IntegrationId;
      const registry = IntegrationRegistry.getInstance();
      const adapter = registry.getAdapter(id);
      if (!adapter) {
        return res.status(404).json({ success: false, error: `Integration "${id}" not found.` });
      }

      const result = await adapter.testConnection();
      res.json({ success: result.success, result });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post('/api/integrations/:id/config', requireAdminAuth, (req: Request, res: Response) => {
    try {
      const id = String(req.params.id) as IntegrationId;
      const { enabled, endpoint, authType, apiKey, customSettings } = req.body;
      const registry = IntegrationRegistry.getInstance();

      const updated = registry.updateConfig(id, {
        enabled,
        endpoint,
        authType,
        apiKey,
        customSettings
      });

      res.json({ success: true, config: updated });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.post('/api/integrations/:id/disconnect', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id) as IntegrationId;
      const registry = IntegrationRegistry.getInstance();
      await registry.disconnectIntegration(id);
      res.json({ success: true, message: `Integration "${id}" disconnected and credentials cleared.` });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // =========================================================================
  // Phase S.0: Unified AI Provider Account Connection & Authentication Center
  // =========================================================================

  app.get('/api/connections', async (req: Request, res: Response) => {
    try {
      const manager = ProviderConnectionManager.getInstance();
      const accounts = await manager.getAllProviderAccounts();
      res.json({ success: true, count: accounts.length, connections: accounts });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.get('/api/connections/capabilities', (req: Request, res: Response) => {
    try {
      const capabilities = ProviderCapabilityRegistry.getAllCapabilities();
      res.json({ success: true, capabilities });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.get('/api/connections/:id', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id) as ProviderId;
      const manager = ProviderConnectionManager.getInstance();
      const account = await manager.getProviderAccount(id);
      res.json({ success: true, connection: account });
    } catch (err: any) {
      res.status(404).json({ success: false, error: err.message });
    }
  });

  app.post('/api/connections/:id/connect', requireAdminAuth, async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id) as ProviderId;
      const { apiKey, accountLabel, customEndpoint } = req.body || {};
      const manager = ProviderConnectionManager.getInstance();
      const result = await manager.connectProvider(id, { apiKey, accountLabel, customEndpoint });
      res.json(result);
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.post('/api/connections/:id/validate', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id) as ProviderId;
      const { live, timeoutMs } = req.body || {};
      const manager = ProviderConnectionManager.getInstance();
      const validation = await manager.validateProvider(id, {
        live: Boolean(live),
        timeoutMs: typeof timeoutMs === 'number' ? timeoutMs : undefined
      });
      res.json({ success: validation.success, validation });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post('/api/connections/:id/disconnect', requireAdminAuth, async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id) as ProviderId;
      const { confirmRevoke } = req.body || {};
      if (confirmRevoke !== true) {
        return res.status(400).json({
          success: false,
          error: 'Explicit confirmation required. Send { confirmRevoke: true } to disconnect this AI provider.'
        });
      }
      const manager = ProviderConnectionManager.getInstance();
      const result = await manager.disconnectProvider(id, { confirmRevoke: true });
      res.json(result);
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.post('/api/connections/:id/terminal/start', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id) as ProviderId;
      const { action } = req.body || {};
      const manager = ProviderConnectionManager.getInstance();
      const result = await manager.startTerminalSession(id, (action as AuthTerminalAction) || 'login');
      res.json(result);
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.post('/api/connections/:id/terminal/input', async (req: Request, res: Response) => {
    try {
      const { sessionId, input } = req.body || {};
      if (!sessionId || typeof input !== 'string') {
        return res.status(400).json({ success: false, error: 'sessionId and input string are required.' });
      }
      const manager = ProviderConnectionManager.getInstance();
      const success = manager.sendTerminalInput(sessionId, input);
      res.json({ success });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.get('/api/connections/:id/terminal/status', requireSessionToken(security), async (req: Request, res: Response) => {
    try {
      const sessionId = String(req.query.sessionId || '');
      if (!sessionId) {
        return res.status(400).json({ success: false, error: 'sessionId query parameter is required.' });
      }
      const manager = ProviderConnectionManager.getInstance();
      const session = manager.getTerminalSession(sessionId);
      const output = manager.getTerminalOutput(sessionId);
      res.json({ success: true, session, output });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post('/api/connections/:id/terminal/kill', async (req: Request, res: Response) => {
    try {
      const { sessionId } = req.body || {};
      if (!sessionId) {
        return res.status(400).json({ success: false, error: 'sessionId is required.' });
      }
      const manager = ProviderConnectionManager.getInstance();
      const success = manager.killTerminalSession(sessionId);
      res.json({ success });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.post('/api/connections/:id/logout', requireAdminAuth, async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id) as ProviderId;
      const manager = ProviderConnectionManager.getInstance();
      const result = await manager.disconnectProvider(id, { confirmRevoke: true });
      res.json(result);
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.get('/api/models/catalog', async (req: Request, res: Response) => {
    try {
      const routingService = ModelRoutingService.getInstance();
      const models = await routingService.getNormalizedCatalog();
      res.json({ success: true, count: models.length, models });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.get('/api/models/managed-openrouter', requireSessionToken(security), async (_req: Request, res: Response) => {
    try {
      const managed = ManagedOpenRouter.getInstance();
      const catalogue = await managed.registry.refresh().catch(() => undefined);
      const status = managed.status();
      const assignments = engine.org.getAllProfiles().map(agent => {
        const role = getConversationModelRole(agent.id, agent.department);
        const [model, ...fallbacks] = status.policy.roles[role];
        return { agentId: agent.id, role, model, reference: `openrouter/${model}`, fallbacks };
      });
      res.json({ success: true, ...status, catalogue: catalogue ?? [], catalogueAvailable: !!catalogue, assignments });
    } catch {
      res.status(503).json({ success: false, error: 'Managed OpenRouter settings unavailable' });
    }
  });

  app.patch('/api/models/managed-openrouter', (req: Request, res: Response) => {
    try {
      const managed = ManagedOpenRouter.getInstance();
      managed.configure(req.body);
      res.json({ success: true, ...managed.status() });
    } catch {
      res.status(400).json({ success: false, error: 'Managed OpenRouter settings could not be saved' });
    }
  });

  app.post('/api/models/managed-openrouter/accounts/:id/reset', (req: Request, res: Response) => {
    try {
      ManagedOpenRouter.getInstance().resetAccount(Number(req.params.id));
      res.json({ success: true });
    } catch {
      res.status(400).json({ success: false, error: 'Account health could not be reset' });
    }
  });

  app.get('/api/models/budget', (req: Request, res: Response) => {
    try {
      const routingService = ModelRoutingService.getInstance();
      const budget = routingService.getBudget();
      res.json({ success: true, budget });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post('/api/models/budget', (req: Request, res: Response) => {
    try {
      const routingService = ModelRoutingService.getInstance();
      const { monthlyBudgetCents, perTaskCapCents, allowPremiumModels, requireApprovalAboveCents } = req.body;
      const updated = routingService.updateBudget({
        monthlyBudgetCents: typeof monthlyBudgetCents === 'number' ? monthlyBudgetCents : undefined,
        perTaskCapCents: typeof perTaskCapCents === 'number' ? perTaskCapCents : undefined,
        allowPremiumModels: typeof allowPremiumModels === 'boolean' ? allowPremiumModels : undefined,
        requireApprovalAboveCents: typeof requireApprovalAboveCents === 'number' ? requireApprovalAboveCents : undefined
      });
      res.json({ success: true, budget: updated });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.post('/api/agents/:id/model-assignment', (req: Request, res: Response) => {
    try {
      const agentId = String(req.params.id);
      const { profile, preferredModelId, provider } = req.body;
      if (!profile || !preferredModelId) {
        return res.status(400).json({ success: false, error: 'profile and preferredModelId are required.' });
      }

      const routingService = ModelRoutingService.getInstance();
      const assignment = routingService.setEmployeeAssignment(agentId, {
        profile,
        preferredModelId,
        provider: provider || 'opencode'
      });
      res.json({ success: true, assignment });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.post('/api/departments/:id/model-assignment', (req: Request, res: Response) => {
    try {
      const departmentId = String(req.params.id);
      const { profile, preferredModelId, provider } = req.body;
      if (!profile || !preferredModelId) {
        return res.status(400).json({ success: false, error: 'profile and preferredModelId are required.' });
      }

      const routingService = ModelRoutingService.getInstance();
      const assignment = routingService.setDepartmentAssignment(departmentId, {
        profile,
        preferredModelId,
        provider: provider || 'opencode'
      });
      res.json({ success: true, assignment });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  // =========================================================================
  // Phase R: Continuous Learning & Governed Self-Improvement APIs
  // =========================================================================

  app.get('/api/learning/status', (req: Request, res: Response) => {
    try {
      const status = engine.learning.getStatus();
      res.json({ success: true, status });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.get('/api/learning/sources', (req: Request, res: Response) => {
    try {
      const sources = engine.learning.knowledgeAcquisition.getSources();
      res.json({ success: true, sources });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post('/api/learning/sources', (req: Request, res: Response) => {
    try {
      const source = req.body;
      engine.learning.knowledgeAcquisition.registerSource(source);
      res.json({ success: true, source });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.post('/api/learning/ingest', async (req: Request, res: Response) => {
    try {
      const { sourceId, content, title, tags, license } = req.body;
      if (!sourceId || !content) {
        return res.status(400).json({ success: false, error: 'sourceId and content are required.' });
      }
      const result = await engine.learning.knowledgeAcquisition.ingestContent(sourceId, content, {
        title,
        tags,
        license
      });
      res.json({ success: true, ...result });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.get('/api/learning/memory', (req: Request, res: Response) => {
    try {
      const query = String(req.query.q || '');
      const layer = req.query.layer as any;
      const limit = req.query.limit ? parseInt(String(req.query.limit), 10) : 20;

      if (query) {
        const results = engine.learning.memoryManager.search(query, { layer, limit });
        return res.json({ success: true, results });
      }

      res.json({
        success: true,
        episodic: engine.learning.memoryManager.getEpisodicRecords({ limit }),
        semantic: engine.learning.memoryManager.getSemanticRecords(),
        procedural: engine.learning.memoryManager.getProceduralRecords()
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.get('/api/learning/patterns', (req: Request, res: Response) => {
    try {
      const patterns = engine.learning.experienceEngine.getPatterns();
      res.json({ success: true, patterns });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.get('/api/learning/proposals', (req: Request, res: Response) => {
    try {
      const tier = req.query.tier as any;
      const status = req.query.status as any;
      const proposals = engine.learning.proposer.getProposals({ tier, status });
      res.json({ success: true, proposals });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post('/api/learning/proposals/:id/evaluate', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id);
      const proposal = engine.learning.proposer.getProposal(id);
      if (!proposal) {
        return res.status(404).json({ success: false, error: 'Proposal not found' });
      }
      const report = await engine.learning.evaluationEngine.evaluateProposal(proposal);
      engine.learning.proposer.updateProposal(proposal);
      res.json({ success: true, proposal, evaluation: report });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.post('/api/learning/proposals/:id/promote', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id);
      const proposal = engine.learning.proposer.getProposal(id);
      if (!proposal) {
        return res.status(404).json({ success: false, error: 'Proposal not found' });
      }

      const authHeader = req.headers['authorization'];
      const adminKey = req.headers['x-admin-key'];
      const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : adminKey;
      const validAdminKey = process.env.ADMIN_API_KEY || 'beach-office-admin-master-key';

      const approverId = req.body.approverId || (token === validAdminKey ? 'boss-user' : 'mgr-ava');

      const result = await engine.learning.governor.promoteProposal(proposal, {
        approverId,
        adminApiKey: token ? String(token) : undefined,
        executiveGrant: req.body.grant
      });

      engine.learning.proposer.updateProposal(proposal);
      res.json({ proposal, ...result });
    } catch (err: any) {
      const statusCode = err.message.includes('Governance Security Violation') ? 403 : 400;
      res.status(statusCode).json({ success: false, error: err.message });
    }
  });

  app.post('/api/learning/proposals/:id/rollback', (req: Request, res: Response) => {
    try {
      const id = String(req.params.id);
      const { reason } = req.body;
      const proposal = engine.learning.proposer.getProposal(id);
      if (!proposal) {
        return res.status(404).json({ success: false, error: 'Proposal not found' });
      }
      const result = engine.learning.governor.rollbackUpdate(proposal, reason || 'Manual rollback requested from management API');
      engine.learning.proposer.updateProposal(proposal);
      res.json({ proposal, ...result });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.post('/api/learning/sweep', async (req: Request, res: Response) => {
    try {
      const result = await engine.learning.executeLearningSweep();
      res.json({ success: true, ...result });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.get('/api/learning/audit', (req: Request, res: Response) => {
    try {
      const limit = req.query.limit ? parseInt(String(req.query.limit), 10) : 50;
      const audit = engine.learning.governor.getAuditHistory({ limit });
      res.json({ success: true, audit });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // ==========================================
  // Phase 2: Design Intelligence Center Endpoints
  // ==========================================
  const designService = DesignIntelligenceService.getInstance(engine.taskBoard);

  app.get('/api/design/categories', (_req: Request, res: Response) => {
    try {
      const categories = designService.getCategories();
      res.json({ success: true, categories });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.get('/api/design/themes', (_req: Request, res: Response) => {
    try {
      res.json({ success: true, themes: DesignIntelligenceService.THEMES });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.get('/api/design/search', async (req: Request, res: Response) => {
    try {
      const query = String(req.query.q || req.query.query || '').trim();
      const domain = req.query.domain ? String(req.query.domain).trim() : undefined;
      const maxResults = req.query.maxResults ? parseInt(String(req.query.maxResults), 10) : 6;

      if (!query) {
        return res.status(400).json({ success: false, error: 'Query parameter "q" or "query" is required.' });
      }

      const results = await designService.search(query, domain, maxResults);
      res.json({ success: true, ...results });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post('/api/design/recommend', async (req: Request, res: Response) => {
    try {
      const { query, variance, motion, density, projectName } = req.body;
      if (!query || typeof query !== 'string' || query.trim().length === 0) {
        return res.status(400).json({ success: false, error: 'Query is required for design recommendation.' });
      }

      const result = await designService.generateRecommendation(query, {
        variance: variance !== undefined ? parseInt(String(variance), 10) : undefined,
        motion: motion !== undefined ? parseInt(String(motion), 10) : undefined,
        density: density !== undefined ? parseInt(String(density), 10) : undefined,
        projectName
      });

      res.json({ success: true, ...result });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post('/api/design/compare', (req: Request, res: Response) => {
    try {
      const { tokens, baseTheme } = req.body;
      if (!tokens || typeof tokens !== 'object') {
        return res.status(400).json({ success: false, error: 'Tokens object is required for comparison.' });
      }

      const comparison = designService.compareTokens(tokens, baseTheme || 'obsidian');
      res.json({ success: true, ...comparison });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.get('/api/design/proposals', (_req: Request, res: Response) => {
    try {
      const proposals = designService.getProposals();
      res.json({ success: true, proposals });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post('/api/design/proposals', (req: Request, res: Response) => {
    try {
      const proposal = designService.proposeDesign(req.body);
      res.status(201).json({ success: true, proposal });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.post('/api/design/proposals/:id/review', (req: Request, res: Response) => {
    try {
      const id = String(req.params.id);
      const { reviewerId, decision, notes, reviewerName } = req.body;

      if (!reviewerId || !decision) {
        return res.status(400).json({ success: false, error: 'reviewerId and decision are required.' });
      }
      if (decision !== 'approved_by_qa' && decision !== 'rejected') {
        return res.status(400).json({ success: false, error: 'decision must be approved_by_qa or rejected.' });
      }

      const proposal = designService.reviewProposal(id, reviewerId, decision, notes || '', reviewerName);
      res.json({ success: true, proposal });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.post('/api/design/proposals/:id/approve', (req: Request, res: Response) => {
    try {
      const id = String(req.params.id);
      const { approverId, approverName } = req.body;

      if (!approverId) {
        return res.status(400).json({ success: false, error: 'approverId is required.' });
      }

      const proposal = designService.approveProposal(id, approverId, approverName);
      res.json({ success: true, proposal });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.get('/api/design/decisions', (_req: Request, res: Response) => {
    try {
      const decisions = designService.getDecisions();
      res.json({ success: true, decisions });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post('/api/design/request', (req: Request, res: Response) => {
    try {
      const { objective, requestedBy, priority } = req.body;
      if (!objective || typeof objective !== 'string' || objective.trim().length === 0) {
        return res.status(400).json({ success: false, error: 'Design objective is required.' });
      }

      const task = designService.requestDesignTask(objective, requestedBy || 'Human Boss', priority || 'medium');
      res.status(201).json({ success: true, task });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  return { app, server, wsManager, sessionToken: security.sessionToken };
}
