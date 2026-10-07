import chalk from 'chalk';

export const BANNER = `
${chalk.cyan('╔═══════════════════════════════════════════════════════════════════╗')}
${chalk.cyan('║')}  ${chalk.bold.yellow('🏢  A G E N T   O F F I C E  :  A U T O N O M O U S   H Q')}       ${chalk.cyan('║')}
${chalk.cyan('║')}  ${chalk.gray('Multi-Tiered Open-Source Agent Ecosystem (Manager → Leads → ICs)')} ${chalk.cyan('║')}
${chalk.cyan('╚═══════════════════════════════════════════════════════════════════╝')}
`;

export function formatBadge(role: string): string {
  switch (role) {
    case 'EXECUTIVE':
    case 'MANAGER':
      return chalk.bgBlue.white.bold(' MANAGER ');
    case 'TEAM_LEAD':
      return chalk.bgMagenta.white.bold(' TEAM LEAD ');
    case 'WORKER':
      return chalk.bgGreen.black.bold(' SPECIALIST ');
    default:
      return chalk.bgGray.white(` ${role} `);
  }
}

export function formatStatus(status: string): string {
  switch (status) {
    case 'idle':
      return chalk.green('● IDLE');
    case 'busy':
      return chalk.yellow('▲ BUSY');
    case 'reviewing':
      return chalk.cyan('🔍 REVIEWING');
    case 'in_meeting':
      return chalk.magenta('💬 IN MEETING');
    case 'waiting_approval':
      return chalk.blue('⏳ WAITING');
    case 'chilling':
      return chalk.cyan('🍹 CHILLING');
    default:
      return chalk.gray(status);
  }
}

