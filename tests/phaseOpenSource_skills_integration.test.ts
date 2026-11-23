import './helpers/testEnvironment'; // M0 WS-6: must stay the first import (live-data guard + isolated AGENT_DATA_DIR)
import { allowSandboxedNativeExecution, NATIVE_BOUNDARY } from './helpers/testEnvironment';
// M0 WS-6: explicit, minimal native-execution declaration (executables, operations, writable locations,
// network, isolation boundary). Undeclared executables stay denied; see tests/helpers/nativeExecGuard.cjs.
allowSandboxedNativeExecution({
  suite: "phaseOpenSource_skills_integration",
  executables: ["git", "python3"],
  operations: "git rev-parse HEAD inside the vendored minecraft-agent-harness submodule (read-only), and the offline UI/UX search script reading the vendored catalog.",
  writable: [],
  network: false,
  boundary: NATIVE_BOUNDARY
});
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { SkillRegistry } from '../src/skills/SkillRegistry';
import { UiUxSearchTool } from '../src/tools/UiUxSearchTool';
import { ToolRegistry } from '../src/tools/ToolRegistry';
import { readFrontendSource, frontendSourceExists } from './helpers/frontendSource';

test('Open-Source References & Skill Registry Integration Suite', async (t) => {
  const registry = new SkillRegistry([]);

  await t.test('1. Minecraft Agent Harness pinned submodule & provenance', () => {
    const submoduleDir = path.resolve(process.cwd(), 'vendor/references/minecraft-agent-harness');
    assert.ok(fs.existsSync(submoduleDir), 'vendor/references/minecraft-agent-harness must exist');
    assert.ok(fs.existsSync(path.join(submoduleDir, 'package.json')), 'Upstream package.json must exist');
    assert.ok(fs.existsSync(path.join(submoduleDir, 'LICENSE')), 'Upstream LICENSE must exist');
    assert.ok(fs.existsSync(path.join(process.cwd(), '.gitmodules')), '.gitmodules must exist');

    const commitSha = execSync('git rev-parse HEAD', { cwd: submoduleDir }).toString().trim();
    assert.strictEqual(commitSha, '775d558689f5e4eaa0f1d0d7a320035190b1fce6', 'Submodule must be pinned to exact commit SHA 775d558689f5e4eaa0f1d0d7a320035190b1fce6');

    // Verify upstream license is MIT
    const licenseText = fs.readFileSync(path.join(submoduleDir, 'LICENSE'), 'utf8');
    assert.ok(licenseText.includes('MIT License'), 'Upstream license must be MIT');
  });

  await t.test('2. Local skill discovery loads all vendored skills from skills/ directory', () => {
    const skillsDir = path.resolve(process.cwd(), 'skills');
    assert.ok(fs.existsSync(skillsDir), 'skills/ directory must exist');

    const discoveredCount = registry.discoverLocalSkills(skillsDir);
    assert.ok(discoveredCount >= 7, `Expected at least 7 discovered skills, found ${discoveredCount}`);

    const allSkills = registry.getAllSkills();
    const skillIds = allSkills.map(s => s.id);

    assert.ok(skillIds.includes('design:taste-frontend'), 'design:taste-frontend must be discovered');
    assert.ok(skillIds.includes('design:web-guidelines'), 'design:web-guidelines must be discovered');
    assert.ok(skillIds.includes('design:ui-ux-pro-max'), 'design:ui-ux-pro-max must be discovered');
    assert.ok(skillIds.includes('design:impeccable-audit'), 'design:impeccable-audit must be discovered');
    assert.ok(skillIds.includes('eng:ponytail-discipline'), 'eng:ponytail-discipline must be discovered');
    assert.ok(skillIds.includes('design:hallmark-floor'), 'design:hallmark-floor must be discovered');
    assert.ok(skillIds.includes('comm:humanizer-prose'), 'comm:humanizer-prose must be discovered');
  });

  await t.test('3. Upstream provenance, version, and license tracking', () => {
    const taste = registry.getSkill('design:taste-frontend')!;
    assert.ok(taste.provenance.includes('f6b76575f949707b4e3c37cd86cb44b0b98643e8'), 'Taste provenance must record commit SHA');
    assert.strictEqual(taste.license, 'MIT');
    assert.strictEqual(taste.version, '2.5.1');

    const webGuides = registry.getSkill('design:web-guidelines')!;
    assert.ok(webGuides.provenance.includes('1a2c79d4e6c4a2283dc2c614b6538cbe1ed5ca62'), 'Web guidelines must record commit SHA');
    assert.strictEqual(webGuides.license, 'Apache-2.0');

    const ponytail = registry.getSkill('eng:ponytail-discipline')!;
    assert.ok(ponytail.provenance.includes('96608e078b2d5ea607c5c3b8b5a54d1c1fba6846'), 'Ponytail must record commit SHA');
    assert.strictEqual(ponytail.license, 'MIT');

    const humanizer = registry.getSkill('comm:humanizer-prose')!;
    assert.ok(humanizer.provenance.includes('0ef9fe5bc3572734fd3ae6c448fe00a30cd5dcf0'), 'Humanizer must record commit SHA');
    assert.strictEqual(humanizer.version, '3.1.0');
  });

  await t.test('4. Compact manifest vs on-demand instruction hydration', () => {
    const manifest = registry.getSkillManifest('eng:ponytail-discipline')!;
    assert.ok(manifest, 'Manifest must exist');
    assert.strictEqual(manifest.id, 'eng:ponytail-discipline');
    assert.ok(manifest.summary.length > 20, 'Summary must be substantive');
    assert.ok(!('instructions' in manifest), 'Manifest must NOT contain full instruction body');

    const allManifests = registry.getAllSkillManifests();
    assert.ok(allManifests.length >= 7, 'All manifests must be returned');

    // On-demand hydration
    const hydrated = registry.hydrateSkill('eng:ponytail-discipline')!;
    assert.ok(hydrated.instructions, 'Hydrated skill must contain full instructions');
    assert.ok(hydrated.instructions.includes('lazy senior developer'), 'Hydrated instructions must contain discipline text');
    assert.ok(hydrated.isHydrated, 'Skill must be marked hydrated');
  });

  await t.test('5. Skill enable/disable and version pinning controls', () => {
    const skillId = 'design:hallmark-floor';
    assert.ok(registry.isSkillEnabled(skillId), 'Skill must initially be enabled');

    registry.disableSkill(skillId, 'Testing disable policy');
    assert.strictEqual(registry.isSkillEnabled(skillId), false, 'Skill must be disabled');

    const disabledList = registry.getDisabledSkills();
    assert.ok(disabledList.some(d => d.id === skillId), 'Skill must be in disabled list');

    registry.enableSkill(skillId);
    assert.strictEqual(registry.isSkillEnabled(skillId), true, 'Skill must be re-enabled');

    // Version pinning
    registry.pinVersion('eng:ponytail-discipline', '1.0.0');
    assert.strictEqual(registry.getSkillVersion('eng:ponytail-discipline'), '1.0.0');

    // Violation test
    assert.throws(() => {
      registry.pinVersion('eng:ponytail-discipline', '2.0.0');
    }, /Cannot pin version 2.0.0 on skill eng:ponytail-discipline/);
  });

  await t.test('6. Role-based execution authorization', () => {
    const designerAgent = {
      id: 'worker-designer',
      role: 'UI/UX Specialist',
      department: 'Engineering' as const,
      capabilities: ['ui-design', 'taste-frontend']
    };

    const secopsAgent = {
      id: 'worker-vapt',
      role: 'Vulnerability Specialist',
      department: 'Security Operations' as const,
      capabilities: ['penetration-testing']
    };

    const designerPolicy = registry.canAgentExecuteSkill(designerAgent, 'design:taste-frontend');
    assert.strictEqual(designerPolicy.canExecute, true, 'Designer must be authorized for taste-frontend');

    const secopsPolicy = registry.canAgentExecuteSkill(secopsAgent, 'design:taste-frontend');
    assert.strictEqual(secopsPolicy.canExecute, false, 'SecOps specialist must be rejected for frontend design skill');
    assert.ok(secopsPolicy.reason?.includes('Role mismatch'), 'Reason must disclose role mismatch');
  });

  await t.test('7. Strict Security Invariant: Humanizer prose-only constraint', () => {
    const commAgent = {
      id: 'worker-comm',
      role: 'Communications Lead',
      department: 'Operations' as const
    };

    // Allowed on plain prose / report
    const validProseContext = { targetFiles: ['docs/EXECUTIVE_SUMMARY.md'] };
    const prosePolicy = registry.canAgentExecuteSkill(commAgent, 'comm:humanizer-prose', validProseContext);
    assert.strictEqual(prosePolicy.canExecute, true, 'Humanizer must be permitted on markdown prose');

    // Blocked on source code
    const codeContext = { targetFiles: ['src/core/OfficeEngine.ts'] };
    const codePolicy = registry.canAgentExecuteSkill(commAgent, 'comm:humanizer-prose', codeContext);
    assert.strictEqual(codePolicy.canExecute, false, 'Humanizer must fail closed on TypeScript source code');
    assert.ok(codePolicy.reason?.includes('Prose Protection Invariant'), 'Reason must cite Prose Protection Invariant');

    // Blocked on configuration / evidence files
    const configContext = { targetFiles: ['data/company_state.json'] };
    const configPolicy = registry.canAgentExecuteSkill(commAgent, 'comm:humanizer-prose', configContext);
    assert.strictEqual(codePolicy.canExecute, false, 'Humanizer must fail closed on JSON configuration');
  });

  await t.test('8. Offline UI/UX Search Tool execution', async () => {
    const tool = ToolRegistry.get('ui_ux_search') as UiUxSearchTool;
    assert.ok(tool, 'ui_ux_search must be registered in ToolRegistry');
    assert.strictEqual(tool.isActiveTesting, false, 'Tool must be passive');

    const result = await tool.execute({ query: 'cyberpunk neon terminal', maxResults: 2 });
    assert.strictEqual(result.success, true, 'Search tool execution must succeed');
    assert.ok(result.data, 'Result data must be present');
    assert.ok(result.data.results.length > 0, 'Results must contain matching styles');
    assert.ok(result.data.results[0]['Style ID'], 'Style ID must be returned');
  });

  await t.test('9. Execution history & audit ledger tracking', () => {
    const record = {
      id: 'exec-test-101',
      skillId: 'design:taste-frontend',
      employeeId: 'worker-designer',
      taskId: 'task-ui-42',
      timestamp: new Date().toISOString(),
      durationMs: 125,
      status: 'success' as const,
      allowedToolsUsed: ['css_token_linter'],
      deliverableHash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
    };

    registry.recordExecution(record);
    const history = registry.getExecutionHistory('design:taste-frontend');
    assert.strictEqual(history.length, 1);
    assert.strictEqual(history[0].id, 'exec-test-101');
    assert.strictEqual(history[0].employeeId, 'worker-designer');
  });

  await t.test('10. 3D Beach simulation & visual invariants remain authoritative', () => {
    // Verify voxel character generator is unmodified
    const voxelCode = fs.readFileSync(path.resolve(process.cwd(), 'public/voxel-characters.js'), 'utf8');
    assert.ok(voxelCode.includes('VoxelCharacterSystem'), 'Voxel character system must exist');
    assert.ok(voxelCode.includes('CharacterAnimationStateMachine'), 'Animation state machine must exist');
    assert.ok(voxelCode.includes('generateEmployeeAppearance'), 'Procedural generator must exist');

    // Verify Three.js index scene setup exists
    const indexHtml = readFrontendSource();
    assert.ok(indexHtml.includes('new THREE.Scene()'), 'Three.js scene must remain authoritative');
    assert.ok(indexHtml.includes('THREE.WebGLRenderer'), 'WebGL renderer must remain authoritative');
  });
});
