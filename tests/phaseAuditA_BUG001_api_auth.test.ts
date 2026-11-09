import './helpers/testEnvironment'; // M0 WS-6: must stay the first import (live-data guard + isolated AGENT_DATA_DIR)
/**
 * Batch A regression suite: BUG-001 (P0)
 * API and WebSocket are unauthenticated, bound to 0.0.0.0, and serve CORS '*'.
 *
 * Contract under test (D1 + D2 approved 2026-11-08):
 *  - Default bind host is loopback. A non-loopback HOST requires an explicit OFFICE_SESSION_TOKEN.
 *  - A cryptographically random per-process session token protects every state-changing /api
 *    request (X-Office-Token header) and every WebSocket connection (?token=).
 *  - Cross-origin requests are rejected (Origin validation / CSRF), CORS no longer answers '*',
 *    and unknown Host headers are rejected (DNS-rebinding protection).
 *  - The served UI receives the token same-origin, so legitimate workflows keep working.
 */
import { test } from 'node:test';
import assert from 'node:assert';
import WebSocket from 'ws';
import { OfficeEngine } from '../src/core/OfficeEngine';
import { createServer } from '../src/server/server';

const EVIL_ORIGIN = 'https://evil.example';

function wsOpen(url: string, headers: Record<string, string> = {}): Promise<{ opened: boolean; firstMessage?: any; status?: number }> {
  return new Promise((resolve) => {
    const ws = new WebSocket(url, { headers });
    const timer = setTimeout(() => { try { ws.terminate(); } catch {} resolve({ opened: false }); }, 3000);
    ws.on('unexpected-response', (_req, res) => { clearTimeout(timer); resolve({ opened: false, status: res.statusCode }); });
    ws.on('error', () => { clearTimeout(timer); resolve({ opened: false }); });
    ws.on('message', (raw) => {
      clearTimeout(timer);
      let msg: any;
      try { msg = JSON.parse(raw.toString()); } catch {}
      ws.close();
      resolve({ opened: true, firstMessage: msg });
    });
  });
}

test('Batch A — BUG-001: authenticated, same-origin, loopback-by-default API and WebSocket', async (t) => {
  const engine = new OfficeEngine();
  const created: any = createServer(engine);
  const { server } = created;
  const token: string = created.sessionToken;
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const port = (server.address() as any).port;
  const base = `http://127.0.0.1:${port}`;
  const rawFetch = globalThis.fetch;

  try {
    await t.test('1. createServer issues a cryptographically random per-process session token', () => {
      assert.strictEqual(typeof token, 'string', 'createServer must return sessionToken');
      assert.ok(token.length >= 32, 'session token must carry at least 32 characters of entropy encoding');
      const otherEngine = new OfficeEngine();
      const other: any = createServer(otherEngine);
      try {
        assert.notStrictEqual(other.sessionToken, token, 'each server instance must get a fresh token');
      } finally {
        otherEngine.stop();
        other.server.close();
      }
    });

    await t.test('2. Foreign-origin CORS preflight is not granted', async () => {
      const res = await rawFetch(`${base}/api/engagements`, {
        method: 'OPTIONS',
        headers: { Origin: EVIL_ORIGIN, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type,x-office-token' }
      });
      const acao = res.headers.get('access-control-allow-origin');
      assert.ok(acao !== '*' && acao !== EVIL_ORIGIN, `preflight must not allow foreign origin (got ACAO=${acao})`);
    });

    await t.test('3. State-changing request without a token is rejected with 401 and has no effect', async () => {
      const before = await (await rawFetch(`${base}/api/engagements`)).json();
      const res = await rawFetch(`${base}/api/engagements`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'bug001-no-token', clientName: 'audit' })
      });
      assert.strictEqual(res.status, 401);
      const after = await (await rawFetch(`${base}/api/engagements`)).json();
      assert.strictEqual(after.engagements.length, before.engagements.length, 'rejected request must not create data');
    });

    await t.test('4. A wrong token is rejected with 401', async () => {
      const res = await rawFetch(`${base}/api/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Office-Token': 'wrong-token-value-wrong-token-value-00' },
        body: JSON.stringify({ title: 'bug001-wrong-token', department: 'Engineering & Automation' })
      });
      assert.strictEqual(res.status, 401);
    });

    await t.test('5. Correct token from the same origin is accepted (legitimate workflow preserved)', async () => {
      const res = await rawFetch(`${base}/api/engagements`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Office-Token': token, Origin: base },
        body: JSON.stringify({ name: 'bug001-authorized', clientName: 'audit' })
      });
      assert.strictEqual(res.status, 201);
    });

    await t.test('6. Correct token but foreign Origin is rejected with 403 (CSRF / Origin validation)', async () => {
      const res = await rawFetch(`${base}/api/engagements`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Office-Token': String(token), Origin: EVIL_ORIGIN },
        body: JSON.stringify({ name: 'bug001-cross-origin', clientName: 'audit' })
      });
      assert.strictEqual(res.status, 403);
    });

    await t.test('7. Cross-site fetch metadata is rejected with 403', async () => {
      const res = await rawFetch(`${base}/api/engagements`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Office-Token': String(token), 'Sec-Fetch-Site': 'cross-site' },
        body: JSON.stringify({ name: 'bug001-cross-site', clientName: 'audit' })
      });
      assert.strictEqual(res.status, 403);
    });

    await t.test('8. Unknown Host header is rejected (DNS-rebinding protection) and leaks no token', async () => {
      const http = await import('http');
      const result = await new Promise<{ status: number; body: string }>((resolve, reject) => {
        const req = http.request({ host: '127.0.0.1', port, path: '/', method: 'GET', headers: { Host: `rebind.evil.example:${port}` } }, (res) => {
          let body = '';
          res.on('data', (c) => (body += c));
          res.on('end', () => resolve({ status: res.statusCode || 0, body }));
        });
        req.on('error', reject);
        req.end();
      });
      assert.ok(result.status === 403 || result.status === 421, `unknown Host must be rejected (got ${result.status})`);
      assert.ok(!token || !result.body.includes(token), 'rejected response must not contain the session token');
    });

    await t.test('9. The served UI (same origin) receives the token; the response is not cacheable', async () => {
      const res = await rawFetch(`${base}/`);
      assert.strictEqual(res.status, 200);
      const html = await res.text();
      assert.ok(html.includes(`<meta name="office-session-token" content="${token}">`), 'index must embed the session token meta tag');
      assert.match(String(res.headers.get('cache-control')), /no-store/);
      const direct = await rawFetch(`${base}/index.html`);
      assert.ok((await direct.text()).includes('name="office-session-token"'), '/index.html must not bypass token injection');
    });

    await t.test('10. Every state-changing /api route rejects requests without a token', async () => {
      const app = created.app;
      const stack: any[] = (app.router && app.router.stack) || (app._router && app._router.stack) || [];
      const routes: Array<{ method: string; path: string }> = [];
      for (const layer of stack) {
        const r = layer.route;
        if (!r || typeof r.path !== 'string' || !r.path.startsWith('/api/')) continue;
        for (const m of Object.keys(r.methods || {})) {
          const method = m.toUpperCase();
          if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS' || method === '_ALL') continue;
          routes.push({ method, path: r.path.replace(/:[A-Za-z_]+/g, 'audit-x') });
        }
      }
      assert.ok(routes.length >= 50, `expected the full mutating route table, found ${routes.length}`);
      const unprotected: string[] = [];
      for (const r of routes) {
        const res = await rawFetch(`${base}${r.path}`, {
          method: r.method,
          headers: { 'Content-Type': 'application/json' },
          body: '{}',
          signal: AbortSignal.timeout(5000)
        }).catch(() => null);
        if (!res || res.status !== 401) unprotected.push(`${r.method} ${r.path} -> ${res ? res.status : 'timeout'}`);
      }
      assert.deepStrictEqual(unprotected, [], `routes reachable without a token:\n${unprotected.join('\n')}`);
    });

    await t.test('11. WebSocket requires the token and a same-origin (or absent) Origin', async () => {
      const wsBase = `ws://127.0.0.1:${port}/ws`;
      const noToken = await wsOpen(wsBase);
      assert.strictEqual(noToken.opened, false, 'WS without token must be refused');
      const badToken = await wsOpen(`${wsBase}?token=wrong-token-value-wrong-token-value-00`);
      assert.strictEqual(badToken.opened, false, 'WS with a wrong token must be refused');
      const foreign = await wsOpen(`${wsBase}?token=${encodeURIComponent(String(token))}`, { Origin: EVIL_ORIGIN });
      assert.strictEqual(foreign.opened, false, 'WS from a foreign Origin must be refused even with the token');
      const ok = await wsOpen(`${wsBase}?token=${encodeURIComponent(String(token))}`, { Origin: base });
      assert.strictEqual(ok.opened, true, 'same-origin WS with the token must connect');
      assert.strictEqual(ok.firstMessage?.type, 'connected');
    });

    await t.test('12. Default bind host is loopback; network exposure requires an explicit token', async () => {
      const security: any = await import('../src/server/security');
      assert.strictEqual(security.resolveBindHost({}).host, '127.0.0.1');
      assert.strictEqual(security.resolveBindHost({ HOST: 'localhost' }).host, 'localhost');
      assert.throws(() => security.resolveBindHost({ HOST: '0.0.0.0' }), /OFFICE_SESSION_TOKEN/);
      assert.throws(() => security.resolveBindHost({ HOST: '0.0.0.0', OFFICE_SESSION_TOKEN: 'too-short' }), /OFFICE_SESSION_TOKEN/);
      const exposed = security.resolveBindHost({ HOST: '0.0.0.0', OFFICE_SESSION_TOKEN: 'x'.repeat(40) });
      assert.strictEqual(exposed.host, '0.0.0.0');
      assert.strictEqual(exposed.networkExposed, true);
    });
  } finally {
    engine.stop();
    server.close();
  }
});
