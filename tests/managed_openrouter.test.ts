import './helpers/testEnvironment';
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { TEST_DATA_DIR } from './helpers/testEnvironment';
import { ManagedOpenRouter } from '../src/core/ManagedOpenRouter';
import { APPROVED_MODELS, OpenRouterModelRegistry, ROLE_MODELS } from '../src/core/OpenRouterModelRegistry';
import type { StandaloneRequest, StandaloneResult } from '../src/integrations/StandaloneOpenCode';
import { OfficeEngine } from '../src/core/OfficeEngine';
import { createServer } from '../src/server/server';
import { ColabProvider } from '../src/providers/ColabProvider';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';

const keys = ['synthetic-managed-account-1', 'synthetic-managed-account-2',
  'synthetic-managed-account-3', 'synthetic-managed-account-4'];
const success = { status: 200, responseStarted: true, text: 'ok', costUsd: 0.001 };
const reply = (status: number, errorCode?: string, retryAt?: number): StandaloneResult =>
  ({ status, errorCode, retryAt, responseStarted: false });
const request = { employeeId: 'dev-devon', role: 'engineering' as const, taskId: 'fixture-task', prompt: 'Draft meeting notes.' };

function configureKeys(indices: number[]) {
  keys.forEach((key, index) => {
    const name = 'OPENROUTER_API_KEY_' + (index + 1);
    if (indices.includes(index + 1)) process.env[name] = key;
    else delete process.env[name];
  });
}

beforeEach(() => configureKeys([1, 2, 3, 4]));

function makePool(run: (input: StandaloneRequest) => Promise<StandaloneResult>) {
  const file = path.join(TEST_DATA_DIR, 'managed-openrouter-' + randomUUID() + '.json');
  const registry = new OpenRouterModelRegistry(async () => Response.json({
    data: APPROVED_MODELS.map(id => ({ id, context_length: 100_000, top_provider: { max_completion_tokens: 20_000 },
      supported_parameters: ['tools', 'structured_outputs'], pricing: { prompt: '0.000001', completion: '0.000002' } })),
  }));
  const pool = new ManagedOpenRouter(registry, run, file);
  pool.configure({ enabled: true });
  return { pool, file, registry };
}

test('reports four, partial, or zero configured slots and dispatches only configured slots', async () => {
  const calls: StandaloneRequest[] = [];
  const { pool } = makePool(async input => { calls.push(input); return success; });
  assert.equal(pool.status().slots.filter(slot => slot.configured).length, 4);
  configureKeys([3]);
  assert.equal(pool.status().slots.filter(slot => slot.configured).length, 1);
  assert.equal((await pool.execute(request)).attempts[0].account, 3);
  configureKeys([]);
  assert.equal(pool.status().slots.filter(slot => slot.configured).length, 0);
  await assert.rejects(pool.execute(request), /no-eligible-account/);
  assert.equal(calls.length, 1);
});

test('credit and invalid-key failover preserve model and prompt and report only slot IDs', async () => {
  const calls: StandaloneRequest[] = [];
  const { pool, file } = makePool(async input => {
    calls.push(input);
    if (calls.length === 1) return reply(402, 'credit_limit_exceeded');
    if (calls.length === 2) return reply(401);
    return { ...success, text: 'redact ' + keys[0] };
  });
  const result = await pool.execute(request);
  assert.deepEqual(calls.map(input => keys.indexOf(input.credential)), [0, 1, 2]);
  assert.ok(calls.every(input => input.model.id === ROLE_MODELS.engineering[0] && input.prompt === request.prompt));
  assert.deepEqual(result.attempts.map(attempt => attempt.classification), ['credit', 'credential', 'success']);
  for (const value of [JSON.stringify(result), JSON.stringify(pool.status()), fs.readFileSync(file, 'utf8')]) {
    assert.ok(keys.every(key => !value.includes(key)));
  }
});

test('exhausted slots stop at four and retain health across reload', async () => {
  const run = async () => reply(402, 'insufficient_credits');
  const { pool, registry, file } = makePool(run);
  await assert.rejects(pool.execute({ ...request, taskId: undefined }), /credit/);
  assert.equal(pool.status().slots.filter(slot => slot.health === 'exhausted').length, 4);
  assert.equal(new ManagedOpenRouter(registry, run, file).status().slots.filter(slot => slot.health === 'exhausted').length, 4);
});

test('market-wide 429 suppresses all slots until Retry-After and survives restart', async () => {
  let calls = 0;
  const retryAt = Date.now() + 120_000;
  const run = async () => { calls++; return reply(429, undefined, retryAt); };
  const { pool, file, registry } = makePool(run);
  await assert.rejects(pool.execute(request), /rate/);
  assert.equal(pool.status().globalRetryAt, retryAt);
  await assert.rejects(new ManagedOpenRouter(registry, run, file).execute(request), /rate limited/);
  assert.equal(calls, 1);
});

test('only confirmed model unavailability changes model, retaining the selected account', async () => {
  const calls: StandaloneRequest[] = [];
  const { pool } = makePool(async input => {
    calls.push(input);
    return calls.length === 1 ? reply(404, 'model_unavailable') : success;
  });
  await pool.execute(request);
  assert.deepEqual(calls.map(input => input.model.id), ROLE_MODELS.engineering.slice(0, 2));
  assert.equal(calls[0].credential, calls[1].credential);
});

test('malformed requests, policy refusals, ambiguous 402 and partial stream never replay', async () => {
  for (const outcome of [reply(400), reply(403), reply(402), { status: 200, responseStarted: true }]) {
    let calls = 0;
    const { pool } = makePool(async () => { calls++; return outcome; });
    await assert.rejects(pool.execute(request), /execution blocked/);
    assert.equal(calls, 1);
  }
});

test('concurrency isolates slots, credentials and task ownership', async () => {
  const calls: StandaloneRequest[] = [];
  let release!: () => void;
  let secondStarted!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  const ready = new Promise<void>(resolve => { secondStarted = resolve; });
  const { pool } = makePool(async input => {
    calls.push(input);
    if (calls.length === 2) secondStarted();
    await pending;
    return success;
  });
  const a = pool.execute(request);
  const b = pool.execute({ ...request, taskId: 'other', employeeId: 'res-zara' });
  await ready;
  try {
    assert.equal(new Set(calls.map(input => input.credential)).size, 2);
    assert.equal(pool.status().slots.filter(slot => slot.concurrency).length, 2);
    await assert.rejects(pool.execute({ ...request, employeeId: 'third' }), /capacity/);
  } finally {
    release();
    await Promise.all([a, b]);
  }
});

test('reload preserves assignments and review excludes the implementing family', async () => {
  const calls: StandaloneRequest[] = [];
  const run = async (input: StandaloneRequest) => { calls.push(input); return success; };
  const { pool, registry, file } = makePool(run);
  pool.configure({ roles: { engineering: [ROLE_MODELS.workforce[0]] }, slots: [4] });
  const reloaded = new ManagedOpenRouter(registry, run, file);
  await reloaded.execute(request);
  await reloaded.execute({ ...request, taskId: undefined, role: 'review', implementingModel: ROLE_MODELS.review[0] });
  assert.deepEqual(calls.map(input => input.model.id), [ROLE_MODELS.workforce[0], ROLE_MODELS.review[1]]);
  assert.ok(calls.every(input => input.credential === keys[3]));
});

test('provider overload stays with OpenRouter and organization outage retries on one credential', async () => {
  let providerCalls = 0;
  const { pool: providerPool } = makePool(async () => {
    providerCalls++;
    return reply(503, 'upstream_provider');
  });
  await assert.rejects(providerPool.execute(request), /blocked/);
  assert.equal(providerCalls, 1);
  const accounts: string[] = [];
  const { pool: globalPool } = makePool(async input => {
    accounts.push(input.credential);
    return accounts.length === 1 ? reply(503) : success;
  });
  await globalPool.execute(request);
  assert.deepEqual(accounts, [keys[0], keys[0]]);
});

test('agent request limits and task token limits stop requests before launch', async () => {
  let calls = 0;
  const { pool } = makePool(async () => { calls++; return success; });
  pool.configure({ limits: { agentRequestsPerDay: 1, taskTokens: 18_000 } });
  await pool.execute(request);
  await assert.rejects(pool.execute({ ...request, taskId: 'another-task' }), /budget reached/);
  await assert.rejects(pool.execute({ ...request, employeeId: 'res-zara' }), /budget reached/);
  assert.equal(calls, 1);
});

test('Settings API affects Ava’s next meeting response and protects account status', async t => {
  const calls: StandaloneRequest[] = [];
  const { pool } = makePool(async input => { calls.push(input); return { ...success, text: 'Standup update.' }; });
  t.mock.method(ManagedOpenRouter, 'getInstance', () => pool);
  t.mock.method(ColabProvider.prototype, 'getHealth', async () => ({
    status: 'available', checkedAt: new Date().toISOString()
  }));
  const engine = new OfficeEngine();
  engine.stop();
  const { server, sessionToken } = createServer(engine);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/models/managed-openrouter`;
    assert.equal((await fetch(url)).status, 401);
    const headers = { 'x-office-token': sessionToken, 'Content-Type': 'application/json' };
    const model = ROLE_MODELS.executive[1];
    const updated = await fetch(url, { method: 'PATCH', headers,
      body: JSON.stringify({ roles: { executive: [model] }, slots: [4] }) });
    assert.equal(updated.status, 200);
    const serialized = await updated.text();
    assert.ok(keys.every(key => !serialized.includes(key)));
    const { policy } = await (await fetch(url, { headers })).json() as { policy: { slots: number[] } };
    assert.deepEqual(policy.slots, [4]);
    assert.equal(await engine.org.getAgent('mgr-ava')!.speakInMeeting('Report status.'), 'Standup update.');
    assert.equal(calls[0].model.id, model);
    assert.ok(calls[0].credential === keys[3]);

    const task = engine.taskBoard.createTask(
      'Workplace status probe', 'Verify dashboard status', 'Engineering & Automation',
      'medium', 'mgr-ava', { assignedWorkerId: 'dev-devon', assignedLeadId: 'lead-alex' }
    );
    engine.taskBoard.updateStatus(task.id, 'blocked', 'Provider unavailable');
    const origin = new URL(url).origin;
    const terminal = await fetch(origin + '/api/terminal/dev-devon/events', { headers });
    assert.equal(terminal.status, 200);
    const terminalBody = await terminal.json() as { events: Array<{ task_id?: string; output: string }> };
    assert.ok(terminalBody.events.some(event => event.task_id === task.id && event.output === 'Task status: blocked'));
    const audit = await fetch(origin + '/api/tasks/blocked/audit', { headers });
    assert.equal(audit.status, 200);
    const auditBody = await audit.json() as { tasks: Array<{ taskId: string }> };
    assert.ok(auditBody.tasks.some(entry => entry.taskId === task.id));
    assert.equal((await fetch(origin + '/api/environment/campus', { headers })).status, 200);
    const colab = await fetch(origin + '/api/colab/status', { headers });
    assert.equal(colab.status, 200);
    const colabBody = await colab.json() as { inferenceRouting: { available: boolean } };
    assert.equal(colabBody.inferenceRouting.available, true);
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});
