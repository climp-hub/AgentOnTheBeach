import dotenv from 'dotenv';
const managedSlotVariables = [1, 2, 3, 4].map(id => `OPENROUTER_API_KEY_${id}`);
const missingManagedSlots = managedSlotVariables.filter(name => !Object.hasOwn(process.env, name));
dotenv.config();
// Managed slots must be injected by the runtime, rather than loaded from the project dotenv file.
for (const name of missingManagedSlots) delete process.env[name];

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

