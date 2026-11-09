import { Command } from 'commander';
import chalk from 'chalk';
import { OfficeEngine } from '../core/OfficeEngine';
import { InteractiveCLI } from './interactive';
import { createServer } from '../server/server';
import { resolveBindHost } from '../server/security';
import { Department } from '../core/types';

export function setupCommands(engine: OfficeEngine): Command {
  const program = new Command();

  program
    .name('agent-office')
    .description('Autonomous Agent Office Orchestrator: Multi-tiered Manager, Leads & Workers')
    .version('1.0.0');

  // Default action: Interactive CLI when interactive TTY, server when PORT or non-interactive
  program
    .action(async () => {
      if (process.env.PORT || process.env.NODE_ENV === 'production' || !process.stdin.isTTY) {
        const port = parseInt(process.env.PORT || '3000', 10);
        const { host } = resolveBindHost(process.env);
        const { server } = createServer(engine);
        server.listen(port, host, () => {
          console.log(chalk.bold.green(`\n🚀 Agent Office API & WebSocket Server active on http://${host}:${port}`));
          console.log(chalk.cyan(`   REST API:      http://${host}:${port}/api/status`));
          console.log(chalk.cyan(`   WebSocket:     ws://${host}:${port}/ws\n`));
        });
        return;
      }
      const cli = new InteractiveCLI(engine);
      await cli.start();
    });

  // Direct org command
  program
    .command('org')
    .description('Display the Agent Office organizational structure')
    .action(() => {
      const cli = new InteractiveCLI(engine);
      cli.displayOrgChart();
      process.exit(0);
    });

  // Direct standup command
  program
    .command('standup')
    .description('Convene a company-wide morning standup meeting')
    .action(async () => {
      const cli = new InteractiveCLI(engine);
      await cli.handleStandup();
      process.exit(0);
    });

  // Direct task dispatch command
  program
    .command('dispatch <title>')
    .description('Dispatch a new task into the autonomous office pipeline')
    .option('-d, --department <department>', 'Department to route task to', 'Engineering')
    .option('-p, --priority <priority>', 'Priority level (low, medium, high, urgent)', 'medium')
    .option('--desc <description>', 'Detailed task instructions', 'Execute initiative based on title')
    .action(async (title, options) => {
      console.log(chalk.bold.yellow(`\n🚀 Dispatching task: "${title}" [${options.department}]`));
      const task = engine.taskBoard.createTask(
        title,
        options.desc,
        options.department as Department,
        options.priority as any
      );

      console.log(chalk.gray(`Initiating autonomous pipeline...`));
      const completed = await engine.executeTaskPipeline(task.id);

      console.log(chalk.bold.green(`\n✔ Task Completed with status: ${completed.status.toUpperCase()}`));
      console.log(chalk.cyan(`Deliverable summary:\n${completed.deliverable?.slice(0, 500)}...`));
      process.exit(0);
    });

  // Direct server start command
  program
    .command('server')
    .description('Start the REST & WebSocket API Server')
    .option('-p, --port <port>', 'Port number', process.env.PORT || '3000')
    .action((options) => {
      const port = parseInt(options.port, 10) || parseInt(process.env.PORT || '3000', 10);
      const { host } = resolveBindHost(process.env);
      const { server } = createServer(engine);
      server.listen(port, host, () => {
        console.log(chalk.bold.green(`\n🚀 Agent Office API & WebSocket Server active on http://${host}:${port}`));
        console.log(chalk.cyan(`   REST API:      http://${host}:${port}/api/status`));
        console.log(chalk.cyan(`   Org Hierarchy: http://${host}:${port}/api/org`));
        console.log(chalk.cyan(`   Task Board:    http://${host}:${port}/api/tasks`));
        console.log(chalk.cyan(`   WebSocket:     ws://${host}:${port}/ws\n`));
      });
    });

  return program;
}

