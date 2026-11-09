import './helpers/testEnvironment'; // M0 WS-6: must stay the first import (live-data guard + isolated AGENT_DATA_DIR)
/**
 * Assignment 01: Claude Code model selection, executed-model reporting and usage accounting.
 *
 * Deterministic (mocked spawn) tests. Fixtures reproduce fields and values observed from
 * Claude Code 2.1.295 `--output-format json` on 2026-11-08. These are NOT live-provider
 * verification; live coverage is tests/phaseNative_auth.test.ts tests 16 and 18.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'events';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { PersistenceConfig } from '../src/core/PersistenceConfig';
import { ClaudeCodeAdapter } from '../src/integrations/ClaudeCodeAdapter';
import {
  buildClaudeCliCatalog,
  buildClaudeUsageReport,
  isRetiredClaudeModel,
  usdToWholeCentsCeil,
  RETIRED_CLAUDE_MODEL_IDS
} from '../src/integrations/ClaudeModelCatalog';
import { BillingMode } from '../src/integrations/types';

const HAIKU_SIDE = { inputTokens: 1185, outputTokens: 22, cacheReadInputTokens: 0, cacheCreationInputTokens: 0, costUSD: 0.0001295, contextWindow: 1000000, maxOutputTokens: 128000 };

const FIXTURES = {
  sonnetWarm: {
    type: 'result', subtype: 'success', is_error: false, result: 'CLAUDE_CONNECTED', total_cost_usd: 0.0513577,
    usage: { input_tokens: 2, cache_creation_input_tokens: 11775, cache_read_input_tokens: 19891, output_tokens: 15 },
    modelUsage: {
      'claude-haiku-5-5': { ...HAIKU_SIDE, outputTokens: 14, costUSD: 0.0001255 },
      'claude-sonnet-5-5': { inputTokens: 2, outputTokens: 15, cacheReadInputTokens: 19891, cacheCreationInputTokens: 11775, costUSD: 0.0512322 }
    }
  },
  opusWarm: {
    type: 'result', subtype: 'success', is_error: false, result: 'CLAUDE_CONNECTED', total_cost_usd: 0.0807043,
    usage: { input_tokens: 2, cache_creation_input_tokens: 9477, cache_read_input_tokens: 22254, output_tokens: 15 },
    modelUsage: {
      'claude-haiku-5-5': HAIKU_SIDE,
      'claude-opus-5-5': { inputTokens: 2, outputTokens: 15, cacheReadInputTokens: 22254, cacheCreationInputTokens: 9477, costUSD: 0.0805748 }
    }
  },
  // Default (no --model), cold prompt cache, stopped by --max-budget-usd 0.25 AFTER spending $0.254
  opusColdOverBudget: {
    type: 'result', subtype: 'error_max_budget_usd', is_error: true, total_cost_usd: 0.2542615,
    usage: { input_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, output_tokens: 0 },
    modelUsage: {
      'claude-haiku-5-5': HAIKU_SIDE,
      'claude-opus-5-5': { inputTokens: 2, outputTokens: 15, cacheReadInputTokens: 0, cacheCreationInputTokens: 31728, costUSD: 0.254132 }
    }
  },
  // Retired model: HTTP 404, is_error true while subtype still says "success"; Haiku side request still billed
  retired404: {
    type: 'result', subtype: 'success', is_error: true, api_error_status: 404, total_cost_usd: 0.0001255,
    result: "There's an issue with the selected model (claude-3-5-sonnet-20241022). It may not exist or you may not have access to it.",
    modelUsage: { 'claude-haiku-5-5': { ...HAIKU_SIDE, outputTokens: 14, costUSD: 0.0001255 } }
  },
  noUsageMetadata: { type: 'result', subtype: 'success', is_error: false, result: 'CLAUDE_CONNECTED' }
};

type FakeRun = { args: string[] };

/** spawn stand-in: emits the given stdout and exit code; `hang` never closes (simulates a stuck request). */
function fakeSpawn(stdout: string | null, exitCode: number, runs: FakeRun[], opts: { hang?: boolean; throwErr?: string } = {}): any {
  return (_cmd: string, args: string[]) => {
    runs.push({ args });
    if (opts.throwErr) {
      const child: any = new EventEmitter();
      child.stdout = new EventEmitter();
      child.stderr = new EventEmitter();
      child.kill = () => true;
      setImmediate(() => child.emit('error', new Error(opts.throwErr)));
      return child;
    }
    const child: any = new EventEmitter();
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    child.killed = false;
    child.kill = () => { child.killed = true; return true; };
    if (!opts.hang) {
      setImmediate(() => {
        if (stdout !== null) child.stdout.emit('data', Buffer.from(stdout));
        child.emit('close', exitCode);
      });
    }
    return child;
  };
}

function adapterWith(fixture: object | string | null, exitCode: number, runs: FakeRun[], billing: BillingMode = 'claude_subscription', opts = {}) {
  const out = fixture === null ? null : typeof fixture === 'string' ? fixture : JSON.stringify(fixture);
  return new ClaudeCodeAdapter({ spawnFn: fakeSpawn(out, exitCode, runs, opts), resolveBillingMode: async () => billing });
}

const modelArg = (run: FakeRun) => {
  const i = run.args.indexOf('--model');
  return i >= 0 ? run.args[i + 1] : undefined;
};

test('Assignment 01: Claude Code model routing & usage accounting (mocked CLI)', async (t) => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'beach-claude-accounting-'));
  PersistenceConfig.setDataDir(tempDir);
  const workspaceDir = fs.mkdtempSync(path.join(os.tmpdir(), 'beach-claude-ws-'));
  // Imported after setDataDir so the singleton loads its policy from the isolated directory
  const { ModelRoutingService, INTERNAL_PREMIUM_TASK_ALLOCATION_CENTS } = await import('../src/core/ModelRoutingService');
  const router = ModelRoutingService.getInstance();
  router.updateBudget({ allowPremiumModels: true, monthlyBudgetCents: 5000, spentMonthToDateCents: 0, perTaskCapCents: 300 });

  t.after(() => {
    PersistenceConfig.resetDataDir();
    fs.rmSync(tempDir, { recursive: true, force: true });
    fs.rmSync(workspaceDir, { recursive: true, force: true });
  });

  await t.test('1. Sonnet selection forwards --model sonnet and reports the executed Sonnet model', async () => {
    const runs: FakeRun[] = [];
    const res = await adapterWith(FIXTURES.sonnetWarm, 0, runs).executeTask('hi', { workspaceDir, modelId: 'sonnet' });
    assert.equal(modelArg(runs[0]), 'sonnet');
    assert.equal(res.success, true);
    assert.equal(res.outcome, 'completed');
    assert.equal(res.requestedModel, 'sonnet');
    assert.equal(res.modelUsed, 'claude-sonnet-5-5');
    assert.equal(res.usage?.modelMismatch, false);
  });

  await t.test('2. Opus selection forwards --model opus and reports the executed Opus model', async () => {
    const runs: FakeRun[] = [];
    const res = await adapterWith(FIXTURES.opusWarm, 0, runs).executeTask('hi', { workspaceDir, modelId: 'opus' });
    assert.equal(modelArg(runs[0]), 'opus');
    assert.equal(res.modelUsed, 'claude-opus-5-5');
  });

  await t.test('3. Default behaviour passes no --model flag and reports what the CLI actually ran', async () => {
    const runs: FakeRun[] = [];
    const res = await adapterWith(FIXTURES.opusWarm, 0, runs).executeTask('hi', { workspaceDir });
    assert.equal(runs[0].args.includes('--model'), false, 'CLI default must not be overridden');
    assert.equal(res.requestedModel, undefined);
    assert.equal(res.modelUsed, 'claude-opus-5-5', 'Executed model comes from modelUsage, not a constant');
  });

  await t.test('4. Full model names are forwarded verbatim', async () => {
    const runs: FakeRun[] = [];
    await adapterWith(FIXTURES.sonnetWarm, 0, runs).executeTask('hi', { workspaceDir, modelId: 'claude-sonnet-5-5' });
    assert.equal(modelArg(runs[0]), 'claude-sonnet-5-5');
  });

  await t.test('5. Requested and executed models are not assumed identical (mismatch is surfaced)', async () => {
    const runs: FakeRun[] = [];
    const res = await adapterWith(FIXTURES.opusWarm, 0, runs).executeTask('hi', { workspaceDir, modelId: 'sonnet' });
    assert.equal(res.requestedModel, 'sonnet');
    assert.equal(res.modelUsed, 'claude-opus-5-5', 'Must report the model that ran, not the one requested');
    assert.equal(res.usage?.modelMismatch, true);
  });

  await t.test('6. Auxiliary Haiku side request is accounted separately from the primary model', async () => {
    const runs: FakeRun[] = [];
    const res = await adapterWith(FIXTURES.sonnetWarm, 0, runs).executeTask('hi', { workspaceDir, modelId: 'sonnet' });
    const byId = Object.fromEntries((res.usage?.models || []).map(m => [m.modelId, m]));
    assert.equal(byId['claude-sonnet-5-5'].role, 'primary');
    assert.equal(byId['claude-haiku-5-5'].role, 'auxiliary');
    assert.equal(byId['claude-haiku-5-5'].inputTokens, 1185);
    assert.equal(byId['claude-haiku-5-5'].reportedCostUsd, 0.0001255);
    assert.equal(res.usage?.estimate.totalCostUsd, 0.0513577, 'Total includes auxiliary usage as reported');
  });

  await t.test('7. Retired Claude 3.x IDs are rejected before the CLI is spawned', async () => {
    for (const id of RETIRED_CLAUDE_MODEL_IDS) assert.equal(isRetiredClaudeModel(id), true);
    assert.equal(isRetiredClaudeModel('claude-sonnet-5-5'), false);
    const runs: FakeRun[] = [];
    const res = await adapterWith(FIXTURES.sonnetWarm, 0, runs).executeTask('hi', { workspaceDir, modelId: 'claude-3-5-sonnet-20241022' });
    assert.equal(runs.length, 0, 'CLI must not be invoked for a retired model');
    assert.equal(res.success, false);
    assert.equal(res.outcome, 'not_started');
    assert.match(res.error || '', /retired/);
    const catalog = buildClaudeCliCatalog('claude_code', true);
    assert.deepEqual(catalog.map(m => m.modelId), ['claude-sonnet-5-5', 'claude-opus-5-5']);
    assert.ok(catalog.every(m => !isRetiredClaudeModel(m.modelId) && m.available && m.availabilityEvidence));
    assert.ok(buildClaudeCliCatalog('claude_code', false).every(m => m.available === false));
  });

  await t.test('8. A 404 from the CLI is a failure even though subtype says "success"', async () => {
    // Bypass the pre-spawn guard to exercise parsing of the CLI's real 404 result
    const report = buildClaudeUsageReport(FIXTURES.retired404, 'claude-3-5-sonnet-20241022', 'claude_subscription');
    assert.equal(report.executedModel, undefined, 'Primary request never ran; Haiku is not promoted to primary');
    assert.equal(report.models[0].role, 'auxiliary');
    assert.equal(report.estimate.totalCostUsd, 0.0001255);
    const runs: FakeRun[] = [];
    const res = await adapterWith(FIXTURES.retired404, 1, runs).executeTask('hi', { workspaceDir, modelId: 'sonnet' });
    assert.equal(res.success, false);
    assert.equal(res.outcome, 'failed');
    assert.match(res.error || '', /issue with the selected model/);
  });

  await t.test('9. Missing usage metadata is never fabricated', async () => {
    const runs: FakeRun[] = [];
    const res = await adapterWith(FIXTURES.noUsageMetadata, 0, runs).executeTask('hi', { workspaceDir, modelId: 'sonnet' });
    assert.equal(res.success, true);
    assert.equal(res.modelUsed, undefined, 'No executed model without metadata');
    assert.equal(res.usage?.usageMetadataComplete, false);
    assert.equal(res.usage?.estimate.totalCostUsd, undefined);
    assert.equal(res.estimatedCostCents, undefined);
    const plain = await adapterWith('plain text, no JSON', 0, []).executeTask('hi', { workspaceDir });
    assert.equal(plain.usage, undefined);
    assert.equal(plain.modelUsed, undefined);
  });

  await t.test('10. Cached and uncached usage keep their prompt-cache split and estimates', () => {
    const cold = buildClaudeUsageReport(FIXTURES.opusColdOverBudget, undefined, 'claude_subscription');
    const warm = buildClaudeUsageReport(FIXTURES.opusWarm, 'opus', 'claude_subscription');
    const coldOpus = cold.models.find(m => m.role === 'primary')!;
    const warmOpus = warm.models.find(m => m.role === 'primary')!;
    assert.equal(coldOpus.cacheCreationInputTokens, 31728);
    assert.equal(coldOpus.cacheReadInputTokens, 0);
    assert.equal(warmOpus.cacheReadInputTokens, 22254);
    assert.equal(warmOpus.cacheCreationInputTokens, 9477);
    assert.equal(usdToWholeCentsCeil(cold.estimate.totalCostUsd!), 26);
    assert.equal(usdToWholeCentsCeil(warm.estimate.totalCostUsd!), 9);
    assert.equal(usdToWholeCentsCeil(0.0043298), 1, 'Sub-cent estimates round up to one cent');
    assert.equal(usdToWholeCentsCeil(0.07), 7, 'No float-noise extra cent');
  });

  await t.test('11. Reservation -> settlement commits the provider estimate and cannot be settled twice', async () => {
    const before = router.getBudget().spentMonthToDateCents;
    assert.equal(router.reserveBudget('res-lifecycle', 30).allowed, true);
    assert.equal(router.getActiveReservedCents() >= 30, true);
    const res = await adapterWith(FIXTURES.sonnetWarm, 0, []).executeTask('hi', { workspaceDir, modelId: 'sonnet' });
    const entry = router.settleReservation('res-lifecycle', { outcome: res.outcome!, usage: res.usage, providerId: 'claude_code' });
    assert.equal(entry.commitBasis, 'provider_reported_estimate');
    assert.equal(entry.reservedCents, 30);
    assert.equal(entry.committedCents, 6);
    assert.equal(entry.overrunCents, 0);
    assert.equal(entry.executedModel, 'claude-sonnet-5-5');
    assert.equal(router.getBudget().spentMonthToDateCents, before + 6);
    assert.equal(router.getActiveReservedCents(), 0, 'Reservation released on settlement');
    assert.throws(() => router.settleReservation('res-lifecycle', { outcome: 'completed', usage: res.usage }), /already been settled/);
  });

  await t.test('12. Failed requests still commit the usage they consumed', async () => {
    router.reserveBudget('res-failed', 30);
    const res = await adapterWith(FIXTURES.retired404, 1, []).executeTask('hi', { workspaceDir, modelId: 'sonnet' });
    const entry = router.settleReservation('res-failed', { outcome: res.outcome!, usage: res.usage });
    assert.equal(entry.outcome, 'failed');
    assert.equal(entry.commitBasis, 'provider_reported_estimate');
    assert.equal(entry.committedCents, 1, 'Haiku side request cost ($0.0001255) is committed, not dropped');
  });

  await t.test('13. Interrupted requests with unknown usage commit the reservation, labelled as a fallback', async () => {
    router.reserveBudget('res-interrupted', 30);
    const runs: FakeRun[] = [];
    const res = await adapterWith(null, 0, runs, 'claude_subscription', { hang: true }).executeTask('hi', { workspaceDir, modelId: 'opus', timeoutMs: 50 });
    assert.equal(res.success, false);
    assert.equal(res.outcome, 'interrupted');
    assert.equal(res.usage, undefined);
    const entry = router.settleReservation('res-interrupted', { outcome: res.outcome!, usage: res.usage });
    assert.equal(entry.commitBasis, 'reservation_fallback_usage_unknown');
    assert.equal(entry.committedCents, 30);
    assert.equal(entry.estimatedCostUsd, undefined, 'No cost is invented');
    assert.match(entry.note, /not a provider cost/);
  });

  await t.test('14. Requests that never start release the reservation', async () => {
    router.reserveBudget('res-notstarted', 30);
    const res = await adapterWith(null, 0, [], 'claude_subscription', { throwErr: 'spawn claude ENOENT' }).executeTask('hi', { workspaceDir });
    assert.equal(res.outcome, 'not_started');
    const entry = router.settleReservation('res-notstarted', { outcome: res.outcome!, usage: res.usage });
    assert.equal(entry.commitBasis, 'released_not_started');
    assert.equal(entry.committedCents, 0);
  });

  await t.test('15. Partially completed over-budget request: --max-budget-usd forwarded, overrun reported', async () => {
    router.reserveBudget('res-overrun', 25);
    const runs: FakeRun[] = [];
    const res = await adapterWith(FIXTURES.opusColdOverBudget, 1, runs).executeTask('hi', { workspaceDir, maxBudgetUsd: 0.25 });
    const i = runs[0].args.indexOf('--max-budget-usd');
    assert.equal(runs[0].args[i + 1], '0.2500', 'Soft budget stop is forwarded to the CLI');
    assert.equal(res.success, false);
    assert.equal(res.outcome, 'failed');
    assert.match(res.error || '', /error_max_budget_usd/);
    assert.equal(res.modelUsed, 'claude-opus-5-5');
    const entry = router.settleReservation('res-overrun', { outcome: res.outcome!, usage: res.usage });
    assert.equal(entry.committedCents, 26);
    assert.equal(entry.overrunCents, 1, 'CLI cap is checked after the turn, so the overrun is recorded');
    assert.match(entry.note, /Exceeded reservation/);
  });

  await t.test('16. Budget rejection happens before execution when remaining budget is insufficient', () => {
    router.updateBudget({ monthlyBudgetCents: 100, spentMonthToDateCents: 90 });
    const denied = router.reserveBudget('res-denied', 30);
    assert.equal(denied.allowed, false);
    assert.match(denied.reason || '', /Monthly budget exceeded/);
    const auth = router.evaluateModelExecutionAuthorization('sonnet', 'premium', 30);
    assert.equal(auth.allowed, false);
    const retired = router.evaluateModelExecutionAuthorization('claude-3-opus-20240229', 'premium', 1);
    assert.equal(retired.allowed, false);
    assert.equal(retired.requiresBossApproval, false, 'Approval cannot make a retired model work');
    router.updateBudget({ monthlyBudgetCents: 5000, spentMonthToDateCents: 0 });
  });

  await t.test('17. Claude Pro subscription usage is never represented as an Anthropic invoice', async () => {
    const res = await adapterWith(FIXTURES.sonnetWarm, 0, [], 'claude_subscription').executeTask('hi', { workspaceDir, modelId: 'sonnet' });
    assert.equal(res.usage?.billing.mode, 'claude_subscription');
    assert.equal(res.usage?.billing.isActualProviderCharge, false);
    assert.equal(res.usage?.billing.actualChargeUsd, null);
    assert.equal(res.usage?.estimate.basis, 'api_list_price_equivalent');
    assert.match(res.usage?.billing.note || '', /no per-request Anthropic invoice/);
    const apiKey = buildClaudeUsageReport(FIXTURES.sonnetWarm, 'sonnet', 'anthropic_api_key');
    assert.equal(apiKey.billing.isActualProviderCharge, false, 'Even API-key estimates are not invoice amounts');
    assert.ok(router.getUsageLedger().every(e => e.isActualProviderCharge === false));
  });

  await t.test('18. OfficeEngine flat allocation is recorded as a documented internal allocation', () => {
    const entry = router.recordInternalAllocation({ taskId: 'task-x', model: 'sonnet', cents: INTERNAL_PREMIUM_TASK_ALLOCATION_CENTS });
    assert.equal(entry.commitBasis, 'internal_flat_allocation');
    assert.equal(entry.committedCents, INTERNAL_PREMIUM_TASK_ALLOCATION_CENTS);
    assert.equal(entry.estimatedCostUsd, undefined);
    const persisted = JSON.parse(fs.readFileSync(PersistenceConfig.getFilePath('model_routing.json'), 'utf-8'));
    assert.ok(Array.isArray(persisted.usageLedger) && persisted.usageLedger.length >= 6, 'Ledger is persisted');
  });
});
