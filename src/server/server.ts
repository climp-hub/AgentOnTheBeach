import express, { Request, Response } from 'express';
import http from 'http';
import cors from 'cors';
import { WebSocketServer } from 'ws';
import { OfficeEngine } from '../core/OfficeEngine';
import { OfficeWebSocketManager } from './ws';
import { Department, TaskPriority } from '../core/types';

import path from 'path';

export function createServer(engine: OfficeEngine) {
  const app = express();
  app.use(cors());
  app.use(express.json());
  app.use(express.static(path.join(process.cwd(), 'public')));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });
  const wsManager = new OfficeWebSocketManager(wss, engine);

  // Status & Telemetry
  app.get('/api/status', (req: Request, res: Response) => {
    const agents = engine.org.getAllProfiles();
    const tasks = engine.taskBoard.getAllTasks();
    const meetings = engine.meetingRoom.getAllMeetings();

    res.json({
      status: 'operational',
      office: 'AgentOnTheBeach Autonomous Office',
      version: '1.0.0',
      timestamp: new Date().toISOString(),
      counts: {
        totalAgents: agents.length,
        idleAgents: agents.filter(a => a.status === 'idle').length,
        busyAgents: agents.filter(a => a.status !== 'idle').length,
        totalTasks: tasks.length,
        completedTasks: tasks.filter(t => t.status === 'completed').length,
        totalMeetings: meetings.length
      }
    });
  });

  // Org Chart
  app.get('/api/org', (req: Request, res: Response) => {
    const tree = engine.org.getHierarchyTree();
    res.json({ success: true, tree });
  });

  // Agents
  app.get('/api/agents', (req: Request, res: Response) => {
    const agents = engine.org.getAllProfiles();
    res.json({ success: true, count: agents.length, agents });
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

    const { provider, model, systemPrompt, status } = req.body;
    if (provider && model) {
      agent.setModel(provider, model);
    }
    if (systemPrompt) {
      agent.profile.systemPrompt = systemPrompt;
    }
    if (status) {
      agent.setStatus(status);
    }

    res.json({ success: true, agent: agent.profile });
  });

  // Tasks
  app.get('/api/tasks', (req: Request, res: Response) => {
    const tasks = engine.taskBoard.getAllTasks();
    const { status, department } = req.query;

    let filtered = tasks;
    if (status) {
      filtered = filtered.filter(t => t.status === status);
    }
    if (department) {
      filtered = filtered.filter(t => t.department === department);
    }

    res.json({ success: true, count: filtered.length, tasks: filtered });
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
    const { title, description, department, priority } = req.body;
    if (!title || !description) {
      return res.status(400).json({ success: false, error: 'Title and description required' });
    }

    const task = engine.taskBoard.createTask(
      title,
      description,
      department as Department || 'Engineering',
      priority as TaskPriority || 'medium'
    );

    res.status(201).json({ success: true, task });
  });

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

  // Meetings
  app.get('/api/meetings', (req: Request, res: Response) => {
    const meetings = engine.meetingRoom.getAllMeetings();
    res.json({ success: true, count: meetings.length, meetings });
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

  // Recent Event Logs
  app.get('/api/events', (req: Request, res: Response) => {
    res.json({ success: true, events: engine.getRecentEvents() });
  });

  return { app, server, wsManager };
}
