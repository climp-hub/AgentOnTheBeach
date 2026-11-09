import './helpers/testEnvironment'; // M0 WS-6: must stay the first import (live-data guard + isolated AGENT_DATA_DIR)
import { allowSandboxedNativeExecution, NATIVE_BOUNDARY } from './helpers/testEnvironment';
// M0 WS-6: explicit, minimal native-execution declaration (executables, operations, writable locations,
// network, isolation boundary). Undeclared executables stay denied; see tests/helpers/nativeExecGuard.cjs.
allowSandboxedNativeExecution({
  suite: "phaseAuditA_BUG003_terminal_broadcast",
  executables: ["python3"],
  operations: "PTY bridge (src/connection/pty_bridge.py) launching only this suite's temporary stub CLI script (CLAUDE_BIN_PATH in the suite root); no real provider CLI is invoked.",
  writable: ["suite"],
  network: false,
  boundary: NATIVE_BOUNDARY
});
/**
 * Batch A regression suite: BUG-003 (P0)
 * Terminal output and session IDs were broadcast to every WebSocket client.
 *
 * Contract:
 *  - Authentication-terminal output is never pushed over the shared WebSocket stream.
 *  - Output (which can contain OAuth URLs and pasted authorization codes) is readable only
 *    through GET /api/connections/:id/terminal/status with the session token AND the session id.
 *  - The UI's existing polling path keeps working.
 *
 * Real CLIs are never launched: CLAUDE_BIN_PATH points at a stub that prints a marker.
 */
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'fs';
import os from 'os';
import path from 'path';
import WebSocket from 'ws';
import { OfficeEngine } from '../src/core/OfficeEngine';
import { createServer } from '../src/server/server';
import { AuthTerminalService } from '../src/connection/AuthTerminalService';

const MARKER = 'BUG003-SECRET-AUTH-CODE-4242';
const stubDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bug003-stub-'));
const stub = path.join(stubDir, 'cli-stub');
fs.writeFileSync(stub, `#!/bin/sh\necho "${MARKER} https://claude.com/oauth/authorize?code=${MARKER}"\nexec cat\n`, { mode: 0o755 });
process.env.CLAUDE_BIN_PATH = stub;

test('Batch A — BUG-003: terminal output is not broadcast and requires the session token', async (t) => {
  const service = AuthTerminalService.getInstance();
  const engine = new OfficeEngine();
  const { server, sessionToken } = createServer(engine);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const port = (server.address() as any).port;
  const base = `http://127.0.0.1:${port}`;

  // A second, fully authenticated WebSocket client (e.g. another tab) that did not start the session.
  const received: string[] = [];
  const observer = new WebSocket(`ws://127.0.0.1:${port}/ws?token=${encodeURIComponent(sessionToken)}`, { headers: { Origin: base } });
  await new Promise<void>((resolve, reject) => { observer.on('open', () => resolve()); observer.on('error', reject); });
  observer.on('message', (raw) => received.push(raw.toString()));

  let sessionId = '';
  try {
    await t.test('1. Starting a session and producing output pushes nothing to other WebSocket clients', async () => {
      const res = await fetch(`${base}/api/connections/claude_code/terminal/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Office-Token': sessionToken },
        body: JSON.stringify({ action: 'status' })
      });
      const body = await res.json();
      assert.strictEqual(body.success, true);
      sessionId = body.sessionId;
      for (let i = 0; i < 30 && !service.getOutput(sessionId).includes(MARKER); i++) {
        await new Promise(r => setTimeout(r, 100));
      }
      assert.ok(service.getOutput(sessionId).includes(MARKER), 'stub output must have been produced');
      await new Promise(r => setTimeout(r, 300));

      const leaked = received.filter(m => m.includes('auth_terminal_output') || m.includes(MARKER) || m.includes(sessionId));
      assert.deepStrictEqual(leaked, [], 'no terminal output, auth code or session id may reach other WebSocket clients');
    });

    await t.test('2. Terminal status (buffered output) requires the session token', async () => {
      const res = await fetch(`${base}/api/connections/claude_code/terminal/status?sessionId=${sessionId}`);
      assert.strictEqual(res.status, 401);
      const text = await res.text();
      assert.ok(!text.includes(MARKER), 'unauthenticated response must not contain terminal output');
    });

    await t.test('3. The legitimate UI polling path still returns the output with the token', async () => {
      const res = await fetch(`${base}/api/connections/claude_code/terminal/status?sessionId=${sessionId}`, {
        headers: { 'X-Office-Token': sessionToken }
      });
      assert.strictEqual(res.status, 200);
      const body = await res.json();
      assert.strictEqual(body.success, true);
      assert.ok(String(body.output).includes(MARKER));
      assert.ok(String(body.session?.authUrl || '').startsWith('https://claude.com/'), 'auth URL extraction must keep working');
    });
  } finally {
    observer.close();
    service.cleanupAll();
    engine.stop();
    server.close();
    fs.rmSync(stubDir, { recursive: true, force: true });
  }
});
