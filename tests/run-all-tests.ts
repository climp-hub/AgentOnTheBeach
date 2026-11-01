import { spawnSync } from 'child_process';
import os from 'os';
import path from 'path';
import fs from 'fs';

const testSuites = [
  'tests/phaseA_org.test.ts',
  'tests/phaseB_hr.test.ts',
  'tests/phaseC_intake.test.ts',
  'tests/phaseD_delegation.test.ts',
  'tests/phaseE_execution.test.ts',
  'tests/phaseF_reporting.test.ts',
  'tests/phaseG_operations.test.ts',
  'tests/phaseH_frontend.test.ts',
  'tests/phaseI_production_readiness.test.ts',
  'tests/phaseJ_conversational_assistant.test.ts',
  'tests/phaseK_command_center_integrations.test.ts',
  'tests/phaseL_integration_lifecycle.test.ts',
  'tests/phaseL1_voxel_characters.test.ts',
  'tests/phaseL2_first_person_boss.test.ts',
  'tests/phaseL2_1_visual_qa.test.ts',
  'tests/phaseM_workforce_operations.test.ts',
  'tests/phaseM1_live_verification.test.ts',
  'tests/phaseN_visual_refinement.test.ts',
  'tests/phaseP_workflow_intelligence.test.ts',
  'tests/phaseQ_headcount_skills.test.ts',
  'tests/phaseQ1_security_governance.test.ts',
  'tests/phaseQ2_secure_runtime_auth.test.ts',
  'tests/phaseR_continuous_learning.test.ts',
  'tests/phaseR1_learning_verification.test.ts',
  'tests/phaseS0_provider_connection.test.ts',
  'tests/phaseUI_settings_center.test.ts',
  'tests/phaseE_environment_physics.test.ts',
  'tests/phaseF_workplace_behaviour.test.ts'
];

console.log('🏖️  Running Agent Office on the Beach Full Test & Readiness Suite...');

// Create isolated temporary directory so production data/*.json is never mutated or contaminated
const testDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'beach-office-data-'));
const repoDataDir = path.resolve(process.cwd(), 'data');

if (fs.existsSync(repoDataDir)) {
  const files = fs.readdirSync(repoDataDir);
  for (const f of files) {
    if (f.endsWith('.json')) {
      fs.copyFileSync(path.join(repoDataDir, f), path.join(testDataDir, f));
    }
  }
}

let failed = false;

try {
  for (const suite of testSuites) {
    console.log(`\n▶ Executing ${suite}...`);
    const result = spawnSync('npx', ['tsx', suite], {
      stdio: 'inherit',
      env: {
        ...process.env,
        AGENT_DATA_DIR: testDataDir,
        INTEGRATION_SECRET_KEY: process.env.INTEGRATION_SECRET_KEY || 'synthetic-test-sandbox-key-2026-isolated',
        NODE_ENV: 'test'
      }
    });

    if (result.status !== 0) {
      console.error(`❌ Suite ${suite} failed with exit code ${result.status}`);
      failed = true;
      break;
    }
  }
} finally {
  try {
    fs.rmSync(testDataDir, { recursive: true, force: true });
  } catch {}
}

if (failed) {
  process.exit(1);
} else {
  console.log(`\n✅ All ${testSuites.length} test suites passed successfully with complete test data isolation!`);
  process.exit(0);
}
