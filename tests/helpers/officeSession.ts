/**
 * Test helper for BUG-001 (Batch A): the server now requires the per-process session token
 * (X-Office-Token) on state-changing /api requests. Suites that exercise the REST API as the
 * legitimate UI would attach the token returned by createServer().
 *
 * Only requests addressed to the given test server (loopback host + its port) receive the
 * header; every other request is sent unchanged. Assertions are not affected.
 */
import type { Server } from 'http';

export function installOfficeSession(server: Server, sessionToken: string): () => void {
  const originalFetch = globalThis.fetch;
  const loopback = new Set(['127.0.0.1', 'localhost', '[::1]', '::1']);

  globalThis.fetch = ((input: any, init?: any) => {
    try {
      const address = server.address();
      const port = address && typeof address === 'object' ? String(address.port) : '';
      const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
      if (port && loopback.has(url.hostname) && url.port === port) {
        const headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
        headers.set('X-Office-Token', sessionToken);
        init = { ...(init || {}), headers };
      }
    } catch {
      // Unparseable input: pass through unchanged.
    }
    return originalFetch(input, init);
  }) as typeof fetch;

  return () => {
    globalThis.fetch = originalFetch;
  };
}
