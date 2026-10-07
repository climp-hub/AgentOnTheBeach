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

  // Workspace Files API
  app.get('/api/workspace', async (req: Request, res: Response) => {
    const fs = await import('fs');
    const path = await import('path');
    const workspaceRoot = path.resolve(process.cwd(), 'workspace');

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
    const target = path.resolve(process.cwd(), 'workspace', safeTask, safeFile);

    if (!target.startsWith(path.resolve(process.cwd(), 'workspace'))) {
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

  return { app, server, wsManager };
}
