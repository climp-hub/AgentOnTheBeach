/**
 * Agent Office on the Beach - Interactive Authentication Terminal Service
 * Manages secure, isolated, whitelisted PTY terminal sessions for official
 * Google Antigravity and Anthropic Claude Code CLI authentication flows.
 */

import { spawn, ChildProcess } from 'child_process';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import {
  ProviderId,
  AuthTerminalAction,
  AuthTerminalSessionInfo,
  AuthTerminalStartResult,
  CanonicalProviderStatus
} from './types';

export const ANTIGRAVITY_MANUAL_SIGN_IN_MESSAGE =
  'In-app Antigravity sign-in is disabled: the Antigravity CLI has no non-interactive login command, ' +
  'and the server does not start interactive agent sessions. Run `agy` in your own terminal to sign in ' +
  '(or sign out), then re-check the connection here.';

/** Application secrets that CLI child processes never need and must not inherit (BUG-002). */
const APP_SECRET_ENV_KEYS = ['INTEGRATION_SECRET_KEY', 'AGENT_CREDENTIAL_KEY', 'ADMIN_API_KEY', 'OFFICE_SESSION_TOKEN'];

export function buildCliChildEnv(base: NodeJS.ProcessEnv, extra: Record<string, string>): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...base, ...extra };
  for (const key of APP_SECRET_ENV_KEYS) {
    delete env[key];
  }
  return env;
}

export interface TerminalOutputListener {
  (sessionId: string, chunk: string, authUrl?: string): void;
}

export interface TerminalExitListener {
  (sessionId: string, exitCode: number | null): void;
}

interface ActiveSession {
  info: AuthTerminalSessionInfo;
  process: ChildProcess;
  outputBuffer: string;
  idleTimer: NodeJS.Timeout;
  outputListeners: Set<TerminalOutputListener>;
  exitListeners: Set<TerminalExitListener>;
}

export class AuthTerminalService {
  private static instance: AuthTerminalService;
  private sessions: Map<string, ActiveSession> = new Map();
  private anyOutputListeners: Set<(sessionId: string, chunk: string, authUrl?: string) => void> = new Set();
  private readonly maxOutputBufferSize = 100000; // 100KB circular buffer per session
  private readonly defaultIdleTimeoutMs = 5 * 60 * 1000; // 5 minutes

  private constructor() {}

  public static getInstance(): AuthTerminalService {
    if (!AuthTerminalService.instance) {
      AuthTerminalService.instance = new AuthTerminalService();
    }
    return AuthTerminalService.instance;
  }

  /**
   * Resolves the whitelisted executable path and argument array for an action.
   */
  public async getApprovedCommand(
    providerId: ProviderId,
    action: AuthTerminalAction
  ): Promise<{ execPath: string; args: string[] }> {
    if (providerId === 'antigravity') {
      const candidates = [
        process.env.AGY_BIN_PATH,
        '/home/codespace/.gemini/bin/agy',
        path.join(process.env.HOME || '', '.gemini', 'bin', 'agy'),
        '/usr/local/bin/agy',
        'agy'
      ].filter(Boolean) as string[];

      let execPath: string | null = null;
      for (const cand of candidates) {
        if (cand.startsWith('/') && fs.existsSync(cand)) {
          execPath = cand;
          break;
        }
      }
      if (!execPath) execPath = '/home/codespace/.gemini/bin/agy';

      // BUG-002: `agy` has no non-interactive login/logout subcommand. Bare `agy` is an
      // interactive agent session and `agy settings` is not a subcommand, so neither is ever
      // spawned by the server. Only the read-only `agy models` status probe remains.
      switch (action) {
        case 'status':
          return { execPath, args: ['models'] };
        case 'login':
        case 'logout':
          throw new Error(ANTIGRAVITY_MANUAL_SIGN_IN_MESSAGE);
        default:
          throw new Error(`Unauthorized Antigravity action: '${action}'`);
      }
    } else if (providerId === 'claude_code') {
      const candidates = [
        process.env.CLAUDE_BIN_PATH,
        '/home/codespace/nvm/current/bin/claude',
        '/usr/local/bin/claude',
        'claude'
      ].filter(Boolean) as string[];

      let execPath: string | null = null;
      for (const cand of candidates) {
        if (cand.startsWith('/') && fs.existsSync(cand)) {
          execPath = cand;
          break;
        }
      }
      if (!execPath) execPath = 'claude';

      switch (action) {
        case 'login':
          return { execPath, args: ['auth', 'login'] };
        case 'logout':
          return { execPath, args: ['auth', 'logout'] };
        case 'status':
          return { execPath, args: ['auth', 'status'] };
        default:
          throw new Error(`Unauthorized Claude Code action: '${action}'`);
      }
    }

    throw new Error(`Unauthorized provider for authentication terminal: '${providerId}'`);
  }

  /**
   * Starts a new isolated interactive terminal session.
   */
  public async startSession(
    providerId: ProviderId,
    action: AuthTerminalAction = 'login'
  ): Promise<AuthTerminalStartResult> {
    const { execPath, args } = await this.getApprovedCommand(providerId, action);

    // Verify binary exists
    if (!fs.existsSync(execPath)) {
      return {
        success: false,
        providerId,
        action,
        status: 'NOT_INSTALLED',
        error: `Executable '${execPath}' is not installed on this system.`
      };
    }

    const sessionId = crypto.randomUUID();
    const bridgeScript = path.join(__dirname, 'pty_bridge.py');
    const usePtyBridge = fs.existsSync(bridgeScript) && process.platform !== 'win32';

    let child: ChildProcess;
    if (usePtyBridge) {
      // Launch via Python PTY bridge with direct argument array
      child = spawn('python3', ['-u', bridgeScript, execPath, ...args], {
        stdio: ['pipe', 'pipe', 'pipe'],
        env: buildCliChildEnv(process.env, {
          TERM: 'xterm-256color',
          COLORTERM: 'truecolor',
          FORCE_COLOR: '1'
        })
      });
    } else {
      // Direct process spawn fallback
      child = spawn(execPath, args, {
        stdio: ['pipe', 'pipe', 'pipe'],
        env: buildCliChildEnv(process.env, {
          TERM: 'xterm-256color',
          FORCE_COLOR: '1'
        })
      });
    }

    const sessionInfo: AuthTerminalSessionInfo = {
      sessionId,
      providerId,
      action,
      isRunning: true,
      createdAt: new Date().toISOString(),
      lastActivityAt: Date.now(),
      recentOutput: ''
    };

    const session: ActiveSession = {
      info: sessionInfo,
      process: child,
      outputBuffer: '',
      idleTimer: setTimeout(() => this.handleTimeout(sessionId), this.defaultIdleTimeoutMs),
      outputListeners: new Set(),
      exitListeners: new Set()
    };

    this.sessions.set(sessionId, session);

    // Stream handlers
    const onData = (data: Buffer) => {
      const chunk = data.toString('utf-8');
      session.info.lastActivityAt = Date.now();
      session.outputBuffer += chunk;
      if (session.outputBuffer.length > this.maxOutputBufferSize) {
        session.outputBuffer = session.outputBuffer.slice(-this.maxOutputBufferSize);
      }
      session.info.recentOutput = session.outputBuffer.slice(-4000);

      // Detect OAuth authorization URLs in recent buffer (stop at control characters like \x00-\x1f to exclude BEL / OSC 8 terminal hyperlink sequences)
      const targetText = session.outputBuffer.slice(-2000);
      const authUrlMatch = targetText.match(/https?:\/\/(?:accounts\.google\.com|claude\.com|platform\.claude\.com)[^\x00-\x1f\s"'>\)]+/);
      if (authUrlMatch && authUrlMatch[0]) {
        // Strip trailing terminal punctuation if matched
        session.info.authUrl = authUrlMatch[0].replace(/[\.,;]+$/, '');
      }

      // Notify listeners
      for (const listener of session.outputListeners) {
        try {
          listener(sessionId, chunk, session.info.authUrl);
        } catch {}
      }

      for (const globalListener of this.anyOutputListeners) {
        try {
          globalListener(sessionId, chunk, session.info.authUrl);
        } catch {}
      }

      // Reset idle timer
      clearTimeout(session.idleTimer);
      session.idleTimer = setTimeout(() => this.handleTimeout(sessionId), this.defaultIdleTimeoutMs);
    };

    child.stdout?.on('data', onData);
    child.stderr?.on('data', onData);

    child.on('close', (code) => {
      session.info.isRunning = false;
      session.info.exitCode = code;
      clearTimeout(session.idleTimer);

      for (const listener of session.exitListeners) {
        try {
          listener(sessionId, code);
        } catch {}
      }
    });

    child.on('error', (err) => {
      session.info.isRunning = false;
      session.outputBuffer += `\n[Terminal Error: ${err.message}]\n`;
    });

    // For Antigravity 'login', agy starts with an interactive TUI choice:
    // > 1. Google OAuth
    //   2. Use a Google Cloud project
    // Auto-submitting carriage return (\r) selects option 1 (Google OAuth) immediately so the user sees the auth URL
    if (providerId === 'antigravity' && action === 'login') {
      setTimeout(() => {
        if (session.info.isRunning && session.process.stdin) {
          try {
            session.process.stdin.write('\r');
          } catch {}
        }
      }, 700);
    }

    // Determine initial status
    const status: CanonicalProviderStatus = 'AUTHENTICATING';

    return {
      success: true,
      sessionId,
      providerId,
      action,
      status,
      initialOutput: `[Starting ${providerId} authentication session via official CLI...]\n`,
      authUrl: undefined
    };
  }

  /**
   * Sends user terminal input (keystroke, authorization code, or command) to stdin.
   * Temporary authorization codes are written directly to stdin and never logged.
   */
  public sendInput(sessionId: string, input: string): boolean {
    const session = this.sessions.get(sessionId);
    if (!session || !session.info.isRunning || !session.process.stdin) {
      return false;
    }

    session.info.lastActivityAt = Date.now();
    // Normalize newlines: raw pseudo-terminals require \r (carriage return) for Enter
    const normalized = input.includes('\r') ? input : input.replace(/\n/g, '\r');
    session.process.stdin.write(normalized);
    return true;
  }

  /**
   * Retrieves active session information.
   */
  public getSession(sessionId: string): AuthTerminalSessionInfo | null {
    const session = this.sessions.get(sessionId);
    if (!session) return null;
    return { ...session.info };
  }

  /**
   * Retrieves current buffered output for a session.
   */
  public getOutput(sessionId: string): string {
    const session = this.sessions.get(sessionId);
    return session ? session.outputBuffer : '';
  }

  /**
   * Registers a listener for real-time output chunks.
   */
  public onOutput(sessionId: string, listener: TerminalOutputListener): () => void {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.outputListeners.add(listener);
    }
    return () => {
      session?.outputListeners.delete(listener);
    };
  }

  /**
   * Registers a global listener for output from any active session.
   */
  public onAnyOutput(listener: (sessionId: string, chunk: string, authUrl?: string) => void): () => void {
    this.anyOutputListeners.add(listener);
    return () => {
      this.anyOutputListeners.delete(listener);
    };
  }

  /**
   * Returns the currently running session for a given provider, if one exists.
   */
  public getActiveSessionForProvider(providerId: ProviderId): AuthTerminalSessionInfo | null {
    for (const session of this.sessions.values()) {
      if (session.info.providerId === providerId && session.info.isRunning) {
        return { ...session.info };
      }
    }
    return null;
  }

  /**
   * Registers a listener for session termination.
   */
  public onExit(sessionId: string, listener: TerminalExitListener): () => void {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.exitListeners.add(listener);
    }
    return () => {
      session?.exitListeners.delete(listener);
    };
  }

  /**
   * Forcefully kills a terminal session and frees resources.
   */
  public killSession(sessionId: string): boolean {
    const session = this.sessions.get(sessionId);
    if (!session) return false;

    clearTimeout(session.idleTimer);
    if (session.info.isRunning) {
      try {
        session.process.kill('SIGTERM');
        setTimeout(() => {
          try {
            if (session.info.isRunning) session.process.kill('SIGKILL');
          } catch {}
        }, 1500);
      } catch {}
      session.info.isRunning = false;
    }

    this.sessions.delete(sessionId);
    return true;
  }

  private handleTimeout(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (session && session.info.isRunning) {
      session.outputBuffer += '\n[Session timed out due to 5 minutes of inactivity. Terminated.]\n';
      this.killSession(sessionId);
    }
  }

  /**
   * Disposes all active sessions (e.g. on server shutdown or test cleanup).
   */
  public cleanupAll(): void {
    for (const sessionId of Array.from(this.sessions.keys())) {
      this.killSession(sessionId);
    }
  }
}
