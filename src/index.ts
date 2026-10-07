import dotenv from 'dotenv';
dotenv.config();

import { OfficeEngine } from './core/OfficeEngine';
import { setupCommands } from './cli/commands';

async function main() {
  const engine = new OfficeEngine();
  const program = setupCommands(engine);
  await program.parseAsync(process.argv);
}

main().catch(err => {
  console.error('Fatal error in Agent Office:', err);
  process.exit(1);
});

