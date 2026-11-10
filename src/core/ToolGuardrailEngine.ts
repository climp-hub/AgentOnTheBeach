import crypto from 'crypto';
import { SecretRedactor } from './SecretRedactor';

export type GuardrailStatusCode =
  | 'ALLOWED'
  | 'CYCLE_DETECTED'
  | 'STALL_REPETITION_DETECTED'
  | 'RECURSION_DEPTH_EXCEEDED'
  | 'TOOL_STALLED'
  | 'CANCELLED'
  | 'UNAUTHORIZED_RETRY';

export interface ToolInvocationContext {
  toolName: string;
  params: Record<string, any>;
  employeeId?: string;
  taskId?: string;
  engagementId?: string;
  parentExecutionId?: string;
  recursionDepth?: number;
  abortSignal?: AbortSignal;
  isRetry?: boolean;
  timeoutMs?: number;
  isActiveTesting?: boolean;
  idempotencyKey?: string;
}

export interface GuardrailDecision {
  allowed: boolean;
  code: GuardrailStatusCode;
  reason?: string;
  fingerprint: string;
  action: 'allow' | 'abort' | 'cancel';
}

export interface InvocationRecord {
  fingerprint: string;
  toolName: string;
  timestamp: number;
  isMutating: boolean;
  success?: boolean;
  error?: string;
}

export class ToolGuardrailEngine {
  private static instance: ToolGuardrailEngine;

  // Context key -> recent invocation records (ring buffer, max 20)
  private contextHistories: Map<string, InvocationRecord[]> = new Map();
  // Context key -> timestamp of last activity
  private contextLastActive: Map<string, number> = new Map();
  // Global invocation history (ring buffer, max 100)
  private globalHistory: InvocationRecord[] = [];
  // Idempotency keys cache: key -> record with timestamp
  private idempotencyCache: Map<string, { fingerprint: string; timestamp: number; outcome?: any }> = new Map();

  // Max entries per context
  private readonly maxContextHistory = 20;
  // Max global entries
  private readonly maxGlobalHistory = 100;
  // Max contexts tracked before LRU eviction
  private readonly maxContexts = 50;
  // Hard cap on total contexts under heavy burst
  private readonly hardMaxContexts = 100;
  // Context protection window: 60 seconds
  private readonly contextProtectionWindowMs = 60000;
  // Idempotency TTL: 5 minutes
  private readonly idempotencyTtlMs = 300000;

  // Managed cryptographic HMAC secret for credential fingerprinting
  private readonly hmacSecret: string =
    process.env.INTEGRATION_SECRET_KEY ||
    process.env.ADMIN_API_KEY ||
    'beach-office-guardrail-hmac-salt-2026';

  private static strictRedaction: boolean = false;

  // Configuration thresholds
  private readonly maxConsecutiveIdentical = 3; // 4th identical call blocked
  private readonly maxConsecutivePolling = 5;   // 6th polling call blocked
  private readonly maxRecursionDepth = 3;       // max nesting depth <= 3

  private static readonly TRUSTED_POLLING_TOOLS = new Set(['http_probe', 'git_ops', 'file_system']);

  public static getInstance(): ToolGuardrailEngine {
    if (!ToolGuardrailEngine.instance) {
      ToolGuardrailEngine.instance = new ToolGuardrailEngine();
    }
    return ToolGuardrailEngine.instance;
  }

  public static resetInstance(): void {
    ToolGuardrailEngine.instance = new ToolGuardrailEngine();
  }

  public static setStrictRedaction(enabled: boolean): void {
    ToolGuardrailEngine.strictRedaction = enabled;
  }

  public static isStrictRedaction(): boolean {
    return ToolGuardrailEngine.strictRedaction;
  }

  /**
   * Masks sensitive credentials with a deterministic HMAC-SHA256 keyed hash
   * (e.g. [REDACTED_3f5e12a4]) using the managed internal secret.
   * If strict redaction is enabled, returns plain [REDACTED] without storing hashes.
   */
  public maskSecretWithKeyedHash(val: any, overrideSecret?: string): string {
    if (val === null || val === undefined) return '[REDACTED]';
    const str = String(val).trim();
    if (str.startsWith('[REDACTED_') || str === '[REDACTED]') {
      return str;
    }
    if (ToolGuardrailEngine.strictRedaction) {
      return '[REDACTED]';
    }
    const secret = overrideSecret || this.hmacSecret;
    const hmac = crypto.createHmac('sha256', secret).update(str).digest('hex').slice(0, 8);
    return `[REDACTED_${hmac}]`;
  }

  /**
   * Strips purely volatile tracing IDs while preserving semantic execution flags
   * (such as activeProbe, allowPrivateDestinations, action, method, and targets).
   * Masks secrets with keyed one-way hashes.
   */
  private canonicalizeParams(val: any): any {
    if (val === null || val === undefined) return null;
    if (typeof val === 'string') {
      return SecretRedactor.redact(val.trim());
    }
    if (typeof val === 'number' || typeof val === 'boolean') {
      return val;
    }
    if (Array.isArray(val)) {
      return val.map(item => this.canonicalizeParams(item));
    }
    if (typeof val === 'object') {
      const sortedKeys = Object.keys(val).sort();
      const result: Record<string, any> = {};
      // Volatile keys that change between runs without altering execution semantics
      const volatileKeys = new Set([
        'taskid', 'engagementid', 'employeeid', 'hypothesisid', 'requestid',
        'timestamp', 'startedat', 'time', 'nonce', 'correlationid', 'traceid',
        'executionid', 'sessionid', 'timeoutms', 'isauthorizedactivetesting',
        'allowprivatedestinations', 'scope', 'abortsignal'
      ]);

      for (const key of sortedKeys) {
        const lowerKey = key.toLowerCase();
        // Skip purely volatile execution metadata
        if (volatileKeys.has(lowerKey)) {
          continue;
        }
        // Mask credentials and secrets with keyed hash to preserve distinction without leaking plaintext
        if (/(?:key|secret|token|password|auth|credential|apikey)/i.test(key)) {
          result[key] = this.maskSecretWithKeyedHash(val[key]);
          continue;
        }
        result[key] = this.canonicalizeParams(val[key]);
      }
      return result;
    }
    return String(val);
  }

  /**
   * Generates a stable deterministic fingerprint for a tool invocation.
   */
  public computeFingerprint(toolName: string, params: Record<string, any>): string {
    const normalizedName = (toolName || '').trim().toLowerCase();
    const canon = this.canonicalizeParams(params || {});
    return `${normalizedName}:${JSON.stringify(canon)}`;
  }

  /**
   * Checks whether a tool operation is mutating (advances environment state).
   */
  public isMutatingTool(toolName: string, params: Record<string, any>): boolean {
    const name = (toolName || '').trim().toLowerCase();
    if (name === 'command_runner') return true;
    if (name === 'file_system') {
      const action = String(params?.action || '').toLowerCase();
      return action === 'write' || action === 'delete' || action === 'append';
    }
    if (name === 'git_ops') {
      const action = String(params?.action || '').toLowerCase();
      return action === 'create_branch' || action === 'commit' || action === 'push' || action === 'merge';
    }
    return false;
  }

  /**
   * Checks whether a tool operation is privileged or non-idempotent.
   */
  public isPrivilegedOrNonIdempotent(toolName: string, params: Record<string, any>, isActiveTesting?: boolean): boolean {
    const name = (toolName || '').trim().toLowerCase();
    if (name === 'command_runner') return true;
    if (this.isMutatingTool(name, params)) return true;
    if (name === 'port_scan') return true;
    if (isActiveTesting || params?.activeProbe || params?.activeTesting || params?.isAuthorizedActiveTesting) return true;
    return false;
  }

  /**
   * Evaluates an intended tool invocation against cycle and stall guardrails.
   */
  public evaluateInvocation(context: ToolInvocationContext): GuardrailDecision {
    const fingerprint = this.computeFingerprint(context.toolName, context.params);
    const contextKey = context.employeeId || context.taskId || 'global';

    // Touch context activity timestamp
    this.contextLastActive.set(contextKey, Date.now());

    // 1. Check explicit cancellation
    if (context.abortSignal?.aborted) {
      return {
        allowed: false,
        code: 'CANCELLED',
        reason: 'Operation was cancelled prior to execution.',
        fingerprint,
        action: 'cancel'
      };
    }

    // 2. Check recursion depth
    const depth = context.recursionDepth || 0;
    if (depth > this.maxRecursionDepth) {
      return {
        allowed: false,
        code: 'RECURSION_DEPTH_EXCEEDED',
        reason: `Tool recursion depth limit exceeded (current depth: ${depth}, max allowed: ${this.maxRecursionDepth}).`,
        fingerprint,
        action: 'abort'
      };
    }

    // 3. Check idempotency key deduplication
    if (context.idempotencyKey) {
      const cached = this.idempotencyCache.get(context.idempotencyKey);
      if (cached && (Date.now() - cached.timestamp < this.idempotencyTtlMs)) {
        return {
          allowed: false,
          code: 'UNAUTHORIZED_RETRY',
          reason: `Duplicate execution blocked for idempotency key "${context.idempotencyKey}".`,
          fingerprint,
          action: 'abort'
        };
      }
    }

    // 4. Check automatic retries on privileged/non-idempotent actions
    const isPrivileged = this.isPrivilegedOrNonIdempotent(context.toolName, context.params, context.isActiveTesting);
    if (context.isRetry && isPrivileged) {
      return {
        allowed: false,
        code: 'UNAUTHORIZED_RETRY',
        reason: `Privileged or non-idempotent action "${context.toolName}" cannot be automatically retried.`,
        fingerprint,
        action: 'abort'
      };
    }

    // Retrieve context history
    const history = this.contextHistories.get(contextKey) || [];

    // Implicit retry guard: even without explicit isRetry, block immediately repeated failed non-idempotent actions
    if (!context.isRetry && history.length > 0 && isPrivileged) {
      const last = history[history.length - 1];
      if (last.fingerprint === fingerprint && last.success === false) {
        return {
          allowed: false,
          code: 'UNAUTHORIZED_RETRY',
          reason: `Automated retry of failed non-idempotent action "${context.toolName}" is prohibited without explicit authorization.`,
          fingerprint,
          action: 'abort'
        };
      }
    }

    // 5. Check consecutive identical invocations (Stall / Loop detection)
    let consecutiveIdentical = 0;
    for (let i = history.length - 1; i >= 0; i--) {
      if (history[i].fingerprint === fingerprint) {
        consecutiveIdentical++;
      } else {
        break;
      }
    }

    // Trusted polling tools check: only inherently read/status tools with explicit polling flags receive extended bounds
    const normalizedName = (context.toolName || '').trim().toLowerCase();
    const isMutating = this.isMutatingTool(context.toolName, context.params);
    const isTrustedPollingTool = ToolGuardrailEngine.TRUSTED_POLLING_TOOLS.has(normalizedName) && !isMutating;
    const isExplicitPolling = Boolean(
      context.params?.poll === true ||
      context.params?.isPolling === true ||
      context.params?.checkStatus === true ||
      context.params?.pollAttempts !== undefined
    );
    const isPolling = isTrustedPollingTool && isExplicitPolling;

    const maxAllowedConsecutive = isPolling ? this.maxConsecutivePolling : this.maxConsecutiveIdentical;
    if (consecutiveIdentical >= maxAllowedConsecutive) {
      return {
        allowed: false,
        code: 'STALL_REPETITION_DETECTED',
        reason: isPolling
          ? `Polling limit exceeded (${consecutiveIdentical} consecutive attempts without state change, max ${this.maxConsecutivePolling}).`
          : `Stall repetition detected: identical tool call repeated ${consecutiveIdentical} times without meaningful progress.`,
        fingerprint,
        action: 'abort'
      };
    }

    // 6. Periodic Cycle Detection (period 2, 3, 4)
    const candidateSequence = [...history.map(h => h.fingerprint), fingerprint];

    for (let period = 2; period <= 4; period++) {
      const cycleLength = period * 2;
      if (candidateSequence.length >= cycleLength) {
        const tail = candidateSequence.slice(-cycleLength);
        const cycle1 = tail.slice(0, period);
        const cycle2 = tail.slice(period);

        let isIdenticalCycle = true;
        for (let i = 0; i < period; i++) {
          if (cycle1[i] !== cycle2[i]) {
            isIdenticalCycle = false;
            break;
          }
        }

        const allElementsSame = cycle1.every(fp => fp === cycle1[0]);

        if (isIdenticalCycle && !allElementsSame) {
          return {
            allowed: false,
            code: 'CYCLE_DETECTED',
            reason: `Invocation cycle detected: periodic pattern of period ${period} repeated 2 times without state transition.`,
            fingerprint,
            action: 'abort'
          };
        }
      }
    }

    return {
      allowed: true,
      code: 'ALLOWED',
      fingerprint,
      action: 'allow'
    };
  }

  /**
   * Records execution outcome and updates progress history.
   * Hardened: Successful mutating operations clear only preceding read-cycle entries,
   * while preserving identical consecutive mutation history to prevent infinite mutation loops.
   * Eviction is LRU-hardened to protect active execution contexts within the last 60 seconds.
   */
  public recordExecutionOutcome(
    context: ToolInvocationContext,
    result: { success: boolean; output?: string; error?: string }
  ): void {
    const fingerprint = this.computeFingerprint(context.toolName, context.params);
    const contextKey = context.employeeId || context.taskId || 'global';
    const isMutating = this.isMutatingTool(context.toolName, context.params);
    const now = Date.now();

    this.contextLastActive.set(contextKey, now);

    const record: InvocationRecord = {
      fingerprint,
      toolName: context.toolName,
      timestamp: now,
      isMutating,
      success: result.success,
      error: result.error
    };

    // If an idempotencyKey was provided, record outcome in cache
    if (context.idempotencyKey) {
      this.idempotencyCache.set(context.idempotencyKey, {
        fingerprint,
        timestamp: now,
        outcome: result
      });
    }

    let history = this.contextHistories.get(contextKey);

    if (isMutating && result.success) {
      // Hardened mutation reset:
      // Clear preceding non-mutating (read) entries so new reads start a clean slate,
      // BUT retain consecutive identical mutations to enforce stall repetition limits on repeated mutations.
      const existingConsecutiveMutations: InvocationRecord[] = [];
      if (history) {
        for (let i = history.length - 1; i >= 0; i--) {
          if (history[i].isMutating && history[i].fingerprint === record.fingerprint) {
            existingConsecutiveMutations.unshift(history[i]);
          } else {
            break;
          }
        }
      }

      history = [...existingConsecutiveMutations, record];
      this.contextHistories.set(contextKey, history);

      this.globalHistory.push(record);
      if (this.globalHistory.length > this.maxGlobalHistory) {
        this.globalHistory.shift();
      }
      return;
    }

    // Append to context history
    if (!history) {
      if (this.contextHistories.size >= this.maxContexts) {
        // LRU Eviction with Active Context Protection (protect contexts active within 60s)
        let evictKey: string | undefined;
        let oldestInactiveTime = Infinity;

        for (const [key, lastActive] of this.contextLastActive.entries()) {
          if (now - lastActive > this.contextProtectionWindowMs && lastActive < oldestInactiveTime) {
            oldestInactiveTime = lastActive;
            evictKey = key;
          }
        }

        // If no context is older than 60s, only evict if exceeding hardMaxContexts (100)
        if (!evictKey && this.contextHistories.size >= this.hardMaxContexts) {
          let oldestActiveTime = Infinity;
          for (const [key, lastActive] of this.contextLastActive.entries()) {
            if (lastActive < oldestActiveTime) {
              oldestActiveTime = lastActive;
              evictKey = key;
            }
          }
        }

        if (evictKey) {
          this.contextHistories.delete(evictKey);
          this.contextLastActive.delete(evictKey);
        }
      }
      history = [];
      this.contextHistories.set(contextKey, history);
    }

    history.push(record);
    if (history.length > this.maxContextHistory) {
      history.shift();
    }

    // Append to global history
    this.globalHistory.push(record);
    if (this.globalHistory.length > this.maxGlobalHistory) {
      this.globalHistory.shift();
    }
  }

  /**
   * Resets history for testing.
   */
  public clearHistory(): void {
    this.contextHistories.clear();
    this.contextLastActive.clear();
    this.globalHistory = [];
    this.idempotencyCache.clear();
  }

  public getRecentHistory(contextKey: string = 'global'): InvocationRecord[] {
    return this.contextHistories.get(contextKey) || [];
  }
}
