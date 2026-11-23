import './helpers/testEnvironment'; // M0 WS-6: must stay the first import (live-data guard + isolated AGENT_DATA_DIR)
import { allowSandboxedNativeExecution, NATIVE_BOUNDARY } from './helpers/testEnvironment';
// M0 WS-6: explicit, minimal native-execution declaration (executables, operations, writable locations,
// network, isolation boundary). Undeclared executables stay denied; see tests/helpers/nativeExecGuard.cjs.
allowSandboxedNativeExecution({
  suite: "phaseAuditA_BUG002_terminal_action",
  executables: ["python3"],
  operations: "PTY bridge (src/connection/pty_bridge.py) launching only this suite's temporary stub CLI script (CLAUDE_BIN_PATH/AGY_BIN_PATH in the suite root); no real provider CLI is invoked.",
  writable: ["suite"],
  network: false,
  boundary: NATIVE_BOUNDARY
});
/**
 * Batch A regression suite: BUG-002 (P0)
 * Unauthenticated interactive CLI terminal (`claude` / `agy`) via HTTP.
 *
 * Approved contract (D3 + owner decision 2026-11-08 "Disable over HTTP"):
 *  - The `terminal` action no longer exists for any provider.
 *  - Antigravity has no non-interactive login/logout subcommand (bare `agy` is an interactive
 *    agent; `agy settings` is not a subcommand), so the server never spawns them. Only
 *    `status` (`agy models`) remains.
 *  - Claude Code keeps the official non-interactive `claude auth login|status|logout`.
 *  - Spawned CLIs do not inherit the application's own secrets.
 *
 * Real CLIs are never launched here: CLAUDE_BIN_PATH / AGY_BIN_PATH point at a stub that
 * prints its arguments and selected environment variables, then echoes stdin.
 */
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { OfficeEngine } from '../src/core/OfficeEngine';
import { createServer } from '../src/server/server';
import { AuthTerminalService } from '../src/connection/AuthTerminalService';
import { readFrontendSource, frontendSourceExists } from './helpers/frontendSource';

const stubDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bug002-stub-'));
const stub = path.join(stubDir, 'cli-stub');
fs.writeFileSync(
  stub,
  '#!/bin/sh\n' +
  'echo "STUB-ARGS:[$*]"\n' +
  'for v in INTEGRATION_SECRET_KEY AGENT_CREDENTIAL_KEY ADMIN_API_KEY OFFICE_SESSION_TOKEN; do\n' +
  '  eval "val=\\${$v}"; if [ -n "$val" ]; then echo "STUB-LEAK:$v"; fi\n' +
  'done\n' +
  'echo "STUB-ENV-DONE"\n' +
  'exec cat\n',
  { mode: 0o755 }
);
process.env.CLAUDE_BIN_PATH = stub;
process.env.AGY_BIN_PATH = stub;
process.env.ADMIN_API_KEY = process.env.ADMIN_API_KEY || 'bug002-admin-key-should-not-leak';
process.env.INTEGRATION_SECRET_KEY = process.env.INTEGRATION_SECRET_KEY || 'bug002-integration-key-should-not-leak';
process.env.AGENT_CREDENTIAL_KEY = process.env.AGENT_CREDENTIAL_KEY || 'bug002-credential-key-should-not-leak';

async function waitForOutput(service: AuthTerminalService, sessionId: string, marker: string): Promise<string> {
  let out = '';
  for (let i = 0; i < 40; i++) {
    out = service.getOutput(sessionId);
    if (out.includes(marker)) break;
    await new Promise(r => setTimeout(r, 100));
  }
  return out;
}

test('Batch A — BUG-002: no interactive CLI shell is reachable over HTTP', async (t) => {
  const service = AuthTerminalService.getInstance();
  const engine = new OfficeEngine();
  const { server, sessionToken } = createServer(engine);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const base = `http://127.0.0.1:${(server.address() as any).port}`;
  const start = (provider: string, action: string) =>
    fetch(`${base}/api/connections/${provider}/terminal/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Office-Token': sessionToken },
      body: JSON.stringify({ action })
    });

  try {
    await t.test('1. The `terminal` action is refused for every provider and starts no process', async () => {
      for (const provider of ['claude_code', 'antigravity']) {
        const res = await start(provider, 'terminal');
        const body = await res.json();
        assert.strictEqual(res.status, 400, `${provider} terminal must be refused`);
        assert.strictEqual(body.success, false);
        assert.strictEqual(service.getActiveSessionForProvider(provider as any), null, `${provider}: no session may be started`);
      }
    });

    await t.test('2. Antigravity login/logout (bare `agy` / `agy settings`) are refused with sign-in instructions', async () => {
      for (const action of ['login', 'logout']) {
        const res = await start('antigravity', action);
        const body = await res.json();
        assert.strictEqual(res.status, 400, `antigravity ${action} must be refused`);
        assert.match(String(body.error), /run `agy` in your own terminal/i);
        assert.strictEqual(service.getActiveSessionForProvider('antigravity'), null);
      }
    });

    await t.test('3. The service itself refuses the removed commands (no bypass via other callers)', async () => {
      await assert.rejects(service.getApprovedCommand('claude_code', 'terminal' as any), /Unauthorized/);
      await assert.rejects(service.getApprovedCommand('antigravity', 'terminal' as any), /Unauthorized/);
      await assert.rejects(service.getApprovedCommand('antigravity', 'login'), /agy/);
      await assert.rejects(service.getApprovedCommand('antigravity', 'logout'), /agy/);
    });

    await t.test('4. Legitimate non-interactive commands keep working with exact arguments', async () => {
      assert.deepStrictEqual((await service.getApprovedCommand('claude_code', 'login')).args, ['auth', 'login']);
      assert.deepStrictEqual((await service.getApprovedCommand('claude_code', 'status')).args, ['auth', 'status']);
      assert.deepStrictEqual((await service.getApprovedCommand('claude_code', 'logout')).args, ['auth', 'logout']);
      assert.deepStrictEqual((await service.getApprovedCommand('antigravity', 'status')).args, ['models']);

      const res = await start('claude_code', 'login');
      const body = await res.json();
      assert.strictEqual(body.success, true, 'claude auth login must still start');
      const out = await waitForOutput(service, body.sessionId, 'STUB-ENV-DONE');
      assert.ok(out.includes('STUB-ARGS:[auth login]'), `expected "auth login" args, got ${JSON.stringify(out.slice(0, 200))}`);
      service.killSession(body.sessionId);
    });

    await t.test('5. Spawned CLIs do not inherit application secrets', async () => {
      const res = await start('antigravity', 'status');
      const body = await res.json();
      assert.strictEqual(body.success, true);
      const out = await waitForOutput(service, body.sessionId, 'STUB-ENV-DONE');
      assert.ok(out.includes('STUB-ENV-DONE'), 'stub must have reported its environment');
      assert.ok(!out.includes('STUB-LEAK:'), `secrets leaked into CLI environment: ${out.match(/STUB-LEAK:\w+/g)}`);
      service.killSession(body.sessionId);
    });

    await t.test('6. The UI no longer offers an interactive CLI terminal button', () => {
      const html = readFrontendSource();
      assert.ok(!/startProviderTerminal\(\s*'[a-z_]+'\s*,\s*'terminal'\s*\)/.test(html), 'no UI control may request the terminal action');
    });
  } finally {
    service.cleanupAll();
    engine.stop();
    server.close();
    fs.rmSync(stubDir, { recursive: true, force: true });
  }
});
