import inquirer from 'inquirer';
import chalk from 'chalk';
import Table from 'cli-table3';
import { OfficeEngine } from '../core/OfficeEngine';
import { resolveBindHost } from '../server/security';
import { BANNER, formatBadge, formatStatus } from './ascii';
import { Department, TaskPriority } from '../core/types';

export class InteractiveCLI {
  private engine: OfficeEngine;

  constructor(engine: OfficeEngine) {
    this.engine = engine;
  }

  public async start(): Promise<void> {
    console.clear();
    console.log(BANNER);

    let running = true;
    while (running) {
      const { action } = await inquirer.prompt([
        {
          type: 'list',
          name: 'action',
          message: chalk.cyan.bold('Office Management Console - Select an operation:'),
          choices: [
            { name: '🏢 View Office Org Chart & Department Roster', value: 'org' },
            { name: '🚀 Dispatch New Corporate Initiative (Autonomous Pipeline)', value: 'dispatch' },
            { name: '📋 View Office Task Board & Deliverables', value: 'tasks' },
            { name: '☕ Convene All-Hands Morning Standup Meeting', value: 'standup' },
            { name: '👥 Inspect Agent Dossier & Configure Models (Ollama/OpenAI)', value: 'agent' },
            { name: '🌐 Launch REST & WebSocket API Server', value: 'server' },
            { name: '❌ Exit Office Console', value: 'exit' }
          ]
        }
      ]);

      switch (action) {
        case 'org':
          this.displayOrgChart();
          break;
        case 'dispatch':
          await this.handleDispatchTask();
          break;
        case 'tasks':
          this.displayTaskBoard();
          break;
        case 'standup':
          await this.handleStandup();
          break;
        case 'agent':
          await this.handleAgentConfig();
          break;
        case 'server':
          await this.handleStartServer();
          break;
        case 'exit':
          running = false;
          console.log(chalk.yellow('\nLeaving the Agent Office. Have a productive day!\n'));
          process.exit(0);
      }

      if (running && action !== 'server') {
        await inquirer.prompt([{ type: 'input', name: 'continue', message: chalk.gray('Press Enter to return to main menu...') }]);
        console.clear();
        console.log(BANNER);
      }
    }
  }

  public displayOrgChart(): void {
    console.log(chalk.bold.yellow('\n=================== 🏢 AGENT OFFICE ORG CHART ===================\n'));
    
    const manager = this.engine.org.getManager();
    const leads = this.engine.org.getTeamLeads();

    if (manager) {
      console.log(` ${manager.profile.avatar}  ${chalk.bold.white(manager.profile.name)} ` +
        `[${formatBadge(manager.profile.level)}] - ${chalk.cyan(manager.profile.title)} ` +
        `(${formatStatus(manager.profile.status)}) [Model: ${chalk.magenta(manager.profile.provider)}/${chalk.gray(manager.profile.model)}]`);
    }

    leads.forEach((lead, leadIdx) => {
      const isLastLead = leadIdx === leads.length - 1;
      const leadBranch = isLastLead ? '└── ' : '├── ';
      const subIndent = isLastLead ? '    ' : '│   ';

      console.log(`${leadBranch}${lead.profile.avatar}  ${chalk.bold.white(lead.profile.name)} ` +
        `[${formatBadge(lead.profile.level)}] - ${chalk.yellow(lead.profile.title)} [${lead.profile.department}] ` +
        `(${formatStatus(lead.profile.status)}) [Model: ${chalk.magenta(lead.profile.provider)}]`);

      const workers = this.engine.org.getWorkersForLead(lead.profile.id);
      workers.forEach((worker, workerIdx) => {
        const isLastWorker = workerIdx === workers.length - 1;
        const workerBranch = isLastWorker ? '└── ' : '├── ';
        console.log(`${subIndent}${workerBranch}${worker.profile.avatar}  ${worker.profile.name} ` +
          `[${formatBadge(worker.profile.level)}] - ${chalk.gray(worker.profile.title)} ` +
          `(${formatStatus(worker.profile.status)})`);
      });
    });

    console.log(chalk.gray('\nTotal Active Personnel: ' + this.engine.org.getAllProfiles().length + ' autonomous agents'));
    console.log(chalk.bold.yellow('=================================================================\n'));
  }

  public async handleDispatchTask(): Promise<void> {
    const answers = await inquirer.prompt([
      {
        type: 'input',
        name: 'title',
        message: 'Initiative Title:',
        default: 'Build Decentralized Memory Cache for Multi-Agent Workflows'
      },
      {
        type: 'input',
        name: 'description',
        message: 'Initiative Scope & Objectives:',
        default: 'Architect, implement, and benchmark a high-throughput memory storage layer for inter-agent communication.'
      },
      {
        type: 'list',
        name: 'department',
        message: 'Primary Department:',
        choices: ['Engineering', 'Research & Strategy', 'Quality & Testing']
      },
      {
        type: 'list',
        name: 'priority',
        message: 'Priority Level:',
        choices: ['medium', 'high', 'urgent', 'low']
      }
    ]);

    console.log(chalk.blue('\n[1/5] Registering initiative on the Office Task Board...'));
    const task = this.engine.taskBoard.createTask(
      answers.title,
      answers.description,
      answers.department as Department,
      answers.priority as TaskPriority
    );

    console.log(chalk.yellow(`[2/5] Dispatching to Office Manager Ava Stone for routing & leadership delegation...`));
    
    // Subscribe to events during execution
    const unsubscribe = this.engine.onEvent(event => {
      if (event.taskId === task.id) {
        if (event.type === 'task:delegated') {
          console.log(chalk.magenta(`   ↪ ${event.message}`));
        } else if (event.type === 'task:progress') {
          console.log(chalk.cyan(`   ⚡ ${event.message}`));
        } else if (event.type === 'task:approved') {
          console.log(chalk.green(`   ✔ ${event.message}`));
        } else if (event.type === 'task:completed') {
          console.log(chalk.bold.green(`   🎉 ${event.message}`));
        }
      }
    });

    try {
      const completed = await this.engine.executeTaskPipeline(task.id);
      unsubscribe();

      console.log(chalk.bold.green('\n=================== 🏆 INITIATIVE COMPLETED ==================='));
      console.log(chalk.bold('Task ID: ') + completed.id);
      console.log(chalk.bold('Title: ') + completed.title);
      console.log(chalk.bold('Status: ') + chalk.green(completed.status.toUpperCase()));
      console.log(chalk.bold('Delegation Chain: ') + completed.delegationPath.map(id => this.engine.org.getAgent(id)?.profile.name || id).join(' ➔ '));

      console.log(chalk.bold.yellow('\n--- Executive Sign-off Reviews ---'));
      completed.reviews.forEach(r => {
        console.log(`\n[${r.reviewerRole}] ${chalk.cyan(r.reviewerName)}:`);
        console.log(chalk.gray(r.feedback));
      });

      console.log(chalk.bold.yellow('\n--- Final Deliverable Preview ---'));
      console.log(completed.deliverable ? completed.deliverable.slice(0, 800) + '\n\n[... full deliverable stored in task memory]' : 'No deliverable content');
      console.log(chalk.bold.green('=================================================================\n'));
    } catch (err: any) {
      unsubscribe();
      console.log(chalk.red(`\nPipeline execution failed: ${err.message}`));
    }
  }

  public displayTaskBoard(): void {
    const tasks = this.engine.taskBoard.getAllTasks();
    if (tasks.length === 0) {
      console.log(chalk.yellow('\nTask board is currently empty. Dispatch an initiative from the menu!\n'));
      return;
    }

    const table = new Table({
      head: [
        chalk.cyan('Task ID'),
        chalk.cyan('Title'),
        chalk.cyan('Dept'),
        chalk.cyan('Priority'),
        chalk.cyan('Status'),
        chalk.cyan('Subtasks')
      ],
      colWidths: [14, 30, 18, 12, 18, 12]
    });

    tasks.forEach(t => {
      table.push([
        t.id,
        t.title.slice(0, 26),
        t.department,
        t.priority,
        chalk.bold(t.status),
        `${t.subtasks.filter(s => s.status === 'completed').length}/${t.subtasks.length}`
      ]);
    });

    console.log(chalk.bold.yellow('\n=================== 📋 OFFICE TASK BOARD ===================\n'));
    console.log(table.toString());
    console.log(chalk.bold.yellow('=============================================================\n'));
  }

  public async handleStandup(): Promise<void> {
    console.log(chalk.bold.magenta('\n=================== ☕ OFFICE MORNING STANDUP ===================\n'));
    console.log(chalk.yellow('Convening all department leads and office manager in the executive conference room...\n'));

    const meeting = await this.engine.meetingRoom.conductStandup();

    meeting.transcript.forEach(entry => {
      console.log(`\n${chalk.bold.white(entry.speakerName)} [${formatBadge(entry.role)}] (${chalk.gray(entry.speakerTitle)}):`);
      console.log(chalk.cyan(`"${entry.content}"`));
    });

    console.log(chalk.bold.yellow('\n--- Action Items Assigned ---'));
    meeting.actionItems?.forEach(item => {
      console.log(` • ${item}`);
    });

    console.log(chalk.bold.magenta('\n=================================================================\n'));
  }

  public async handleAgentConfig(): Promise<void> {
    const agents = this.engine.org.getAllProfiles();
    const { agentId } = await inquirer.prompt([
      {
        type: 'list',
        name: 'agentId',
        message: 'Select an agent to inspect / configure:',
        choices: agents.map(a => ({
          name: `${a.avatar} ${a.name} - ${a.title} (${a.department}) [${a.provider}]`,
          value: a.id
        }))
      }
    ]);

    const agent = this.engine.org.getAgent(agentId);
    if (!agent) return;

    console.log(chalk.cyan('\nAgent Profile:'));
    console.log(`Name: ${chalk.bold.white(agent.profile.name)}`);
    console.log(`Title: ${agent.profile.title}`);
    console.log(`Department: ${agent.profile.department}`);
    console.log(`Level: ${agent.profile.level}`);
    console.log(`Skills: ${agent.profile.skills.join(', ')}`);
    console.log(`Current Provider: ${chalk.magenta(agent.profile.provider)}`);
    console.log(`Current Model: ${chalk.yellow(agent.profile.model)}`);
    console.log(chalk.gray(`System Prompt: ${agent.profile.systemPrompt}\n`));

    const { action } = await inquirer.prompt([
      {
        type: 'list',
        name: 'action',
        message: 'Configuration Action:',
        choices: [
          { name: '🔄 Switch LLM Provider & Model (OpenCode / Ollama / OpenAI / Mock)', value: 'change_model' },
          { name: '↩ Return to Menu', value: 'back' }
        ]
      }
    ]);

    if (action === 'change_model') {
      const cfg = await inquirer.prompt([
        {
          type: 'list',
          name: 'provider',
          message: 'Choose Provider:',
          choices: [
            { name: 'OpenCode (Local installed OpenCode - Free Models)', value: 'opencode' },
            { name: 'Ollama (Local Open-Source LLMs: llama3, mistral, deepseek, qwen)', value: 'ollama' },
            { name: 'OpenAI / Compatible (GPT-4o, LM Studio, vLLM, Groq)', value: 'openai' },
            { name: 'Mock Engine (Fast local simulation, zero keys required)', value: 'mock' }
          ]
        },
        {
          type: 'input',
          name: 'model',
          message: 'Model Name / Tag:',
          default: (answers: any) => {
            if (answers.provider === 'opencode') return 'muse-spark-1.3-contributor-free';
            if (answers.provider === 'ollama') return 'llama3';
            if (answers.provider === 'openai') return 'gpt-4o-mini';
            return 'default';
          }
        }
      ]);

      agent.setModel(cfg.provider, cfg.model);
      console.log(chalk.green(`\nAgent ${agent.profile.name} updated to use ${cfg.provider} (${cfg.model})!\n`));
    }
  }

  public async handleStartServer(): Promise<void> {
    const { createServer } = await import('../server/server');
    const { port } = await inquirer.prompt([
      {
        type: 'input',
        name: 'port',
        message: 'Enter HTTP & WebSocket Port:',
        default: '3000'
      }
    ]);

    const { server } = createServer(this.engine);
    const p = parseInt(port, 10) || 3000;
    const { host } = resolveBindHost(process.env);

    server.listen(p, host, () => {
      console.log(chalk.bold.green(`\n🚀 Agent Office API & WebSocket Server active on http://localhost:${p}`));
      console.log(chalk.cyan(`   REST API:      http://localhost:${p}/api/status`));
      console.log(chalk.cyan(`   Org Hierarchy: http://localhost:${p}/api/org`));
      console.log(chalk.cyan(`   Task Board:    http://localhost:${p}/api/tasks`));
      console.log(chalk.cyan(`   WebSocket WS:  ws://localhost:${p}/ws`));
      console.log(chalk.yellow(`\nPress Ctrl+C to terminate server.\n`));
    });

    // Keep process alive
    await new Promise(() => {});
  }
}

