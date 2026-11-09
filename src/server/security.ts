/**
 * HTTP and WebSocket access control for the Agent Office server (BUG-001, Batch A).
 *
 * - Loopback bind by default; a non-loopback HOST requires an explicit OFFICE_SESSION_TOKEN.
 * - A per-process random session token protects every state-changing /api request
 *   (X-Office-Token header) and every WebSocket connection (?token= query parameter).
 * - Host allow-list (DNS-rebinding protection), Origin / Sec-Fetch-Site validation (CSRF),
 *   and CORS limited to explicitly configured origins.
 * - The served UI receives the token through a same-origin <meta> tag.
 */
import crypto from 'crypto';
import type { IncomingMessage } from 'http';
import type { Request, Response, NextFunction } from 'express';

export const SESSION_TOKEN_HEADER = 'x-office-token';
export const SESSION_TOKEN_QUERY_PARAM = 'token';
export const SESSION_TOKEN_META_NAME = 'office-session-token';
export const MIN_EXPLICIT_TOKEN_LENGTH = 32;

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export interface ServerSecurityConfig {
  sessionToken: string;
  allowedHostnames: Set<string>;
  allowedHostPatterns: RegExp[];
  allowedOrigins: Set<string>;
}

export interface ServerSecurityOptions {
  sessionToken?: string;
  allowedHosts?: string[];
  allowedOrigins?: string[];
}

type Env = Record<string, string | undefined>;

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function isLoopbackHost(host: string): boolean {
  const h = host.trim().toLowerCase().replace(/^\[/, '').replace(/\]$/, '');
  return h === 'localhost' || h === '::1' || /^127(?:\.\d{1,3}){3}$/.test(h);
}

/**
 * Resolves the interface to bind. Loopback unless HOST says otherwise; exposing the server
 * beyond loopback is refused unless an explicit, sufficiently long OFFICE_SESSION_TOKEN is set.
 */
export function resolveBindHost(env: Env = process.env): { host: string; networkExposed: boolean } {
  const host = (env.HOST || '').trim() || '127.0.0.1';
  if (isLoopbackHost(host)) {
    return { host, networkExposed: false };
  }
  const token = env.OFFICE_SESSION_TOKEN || '';
  if (token.length < MIN_EXPLICIT_TOKEN_LENGTH) {
    throw new Error(
      `Refusing to bind to non-loopback HOST "${host}": network exposure requires an explicit ` +
      `OFFICE_SESSION_TOKEN of at least ${MIN_EXPLICIT_TOKEN_LENGTH} characters ` +
      `(and OFFICE_ALLOWED_HOSTS listing the host names clients will use).`
    );
  }
  return { host, networkExposed: true };
}

function splitList(value: string | undefined): string[] {
  return (value || '').split(',').map(s => s.trim()).filter(Boolean);
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function buildSecurityConfig(options: ServerSecurityOptions = {}, env: Env = process.env): ServerSecurityConfig {
  const explicitToken = options.sessionToken || env.OFFICE_SESSION_TOKEN;
  const sessionToken = explicitToken && explicitToken.length > 0 ? explicitToken : generateSessionToken();

  const allowedHostnames = new Set<string>(['localhost', '127.0.0.1', '::1']);
  for (const h of [...splitList(env.OFFICE_ALLOWED_HOSTS), ...(options.allowedHosts || [])]) {
    allowedHostnames.add(h.toLowerCase());
  }
  const bindHost = (env.HOST || '').trim().toLowerCase();
  if (bindHost && bindHost !== '0.0.0.0' && bindHost !== '::') {
    allowedHostnames.add(bindHost);
  }

  // GitHub Codespaces port forwarding: <codespace-name>-<port>.<forwarding domain>
  const allowedHostPatterns: RegExp[] = [];
  if (env.CODESPACE_NAME && env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN) {
    allowedHostPatterns.push(new RegExp(
      `^${escapeRegExp(env.CODESPACE_NAME.toLowerCase())}-\\d+\\.${escapeRegExp(env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN.toLowerCase())}$`
    ));
  }

  const allowedOrigins = new Set<string>([...splitList(env.OFFICE_ALLOWED_ORIGINS), ...(options.allowedOrigins || [])]);

  return { sessionToken, allowedHostnames, allowedHostPatterns, allowedOrigins };
}

/** Host header without port; handles bracketed IPv6 literals. */
export function hostnameFromHostHeader(hostHeader: string | undefined): string | null {
  if (!hostHeader) return null;
  const value = hostHeader.trim().toLowerCase();
  if (value.startsWith('[')) {
    const end = value.indexOf(']');
    return end > 0 ? value.slice(1, end) : null;
  }
  const colon = value.lastIndexOf(':');
  return colon >= 0 ? value.slice(0, colon) : value;
}

export function isHostAllowed(hostHeader: string | undefined, config: ServerSecurityConfig): boolean {
  const hostname = hostnameFromHostHeader(hostHeader);
  if (!hostname) return false;
  if (config.allowedHostnames.has(hostname)) return true;
  return config.allowedHostPatterns.some(re => re.test(hostname));
}

/** An Origin is acceptable when it is absent, same-origin with the Host header, or explicitly allowed. */
export function isOriginAllowed(origin: string | undefined, hostHeader: string | undefined, config: ServerSecurityConfig): boolean {
  if (origin === undefined) return true;
  if (config.allowedOrigins.has(origin)) return true;
  try {
    const parsed = new URL(origin);
    return Boolean(hostHeader) && parsed.host.toLowerCase() === String(hostHeader).trim().toLowerCase();
  } catch {
    return false;
  }
}

export function tokensMatch(provided: unknown, expected: string): boolean {
  if (typeof provided !== 'string' || provided.length === 0 || !expected) return false;
  const a = crypto.createHash('sha256').update(provided).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

/**
 * Express middleware: Host allow-list for every request; Origin, fetch-metadata and token
 * checks for state-changing /api requests.
 */
export function createHttpAccessControl(config: ServerSecurityConfig) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!isHostAllowed(req.headers.host, config)) {
      return res.status(403).json({ success: false, error: 'Forbidden: Host header not allowed.' });
    }

    if (SAFE_METHODS.has(req.method.toUpperCase()) || !req.path.startsWith('/api/')) {
      return next();
    }

    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
    if (!isOriginAllowed(origin, req.headers.host, config)) {
      return res.status(403).json({ success: false, error: 'Forbidden: cross-origin request rejected.' });
    }
    const fetchSite = req.headers['sec-fetch-site'];
    if (fetchSite === 'cross-site' && !(origin && config.allowedOrigins.has(origin))) {
      return res.status(403).json({ success: false, error: 'Forbidden: cross-site request rejected.' });
    }

    if (!tokensMatch(req.headers[SESSION_TOKEN_HEADER], config.sessionToken)) {
      return res.status(401).json({
        success: false,
        error: 'Unauthorized: a valid X-Office-Token session token is required for this request.'
      });
    }
    next();
  };
}

/**
 * Route-level guard for sensitive reads (BUG-003): requires the session token even on GET.
 * The UI's same-origin fetch wrapper attaches the token to every request.
 */
export function requireSessionToken(config: ServerSecurityConfig) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!tokensMatch(req.headers[SESSION_TOKEN_HEADER], config.sessionToken)) {
      return res.status(401).json({
        success: false,
        error: 'Unauthorized: a valid X-Office-Token session token is required for this request.'
      });
    }
    next();
  };
}

/** CORS: only explicitly configured origins are granted; nothing is granted by default. */
export function corsOriginCallback(config: ServerSecurityConfig) {
  return (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
    callback(null, Boolean(origin && config.allowedOrigins.has(origin)));
  };
}

/** ws `verifyClient`: Host allow-list, Origin validation and session token. */
export function verifyWebSocketClient(config: ServerSecurityConfig) {
  return (
    info: { origin: string; secure: boolean; req: IncomingMessage },
    callback: (result: boolean, code?: number, message?: string) => void
  ) => {
    const req = info.req;
    if (!isHostAllowed(req.headers.host, config)) {
      return callback(false, 403, 'Host not allowed');
    }
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
    if (!isOriginAllowed(origin, req.headers.host, config)) {
      return callback(false, 403, 'Origin not allowed');
    }
    let provided: string | null = null;
    try {
      provided = new URL(req.url || '/', 'http://localhost').searchParams.get(SESSION_TOKEN_QUERY_PARAM);
    } catch {}
    if (!tokensMatch(provided, config.sessionToken)) {
      return callback(false, 401, 'Unauthorized');
    }
    callback(true);
  };
}

/** Inserts the session token meta tag directly after the opening <head> tag. */
export function injectSessionTokenMeta(html: string, token: string): string {
  const safeToken = token.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const meta = `<meta name="${SESSION_TOKEN_META_NAME}" content="${safeToken}">`;
  const match = /<head[^>]*>/i.exec(html);
  if (!match) return meta + html;
  const at = match.index + match[0].length;
  return `${html.slice(0, at)}\n  ${meta}${html.slice(at)}`;
}
