import crypto from 'crypto';

export type ExecutiveIdentityType = 'HUMAN_BOSS' | 'AI_EXECUTIVE_MANAGER';

export interface ExecutiveGrant {
  grantId: string;
  identityType: ExecutiveIdentityType;
  principalId: string; // 'boss-user' or 'mgr-ava'
  principalName: string;
  taskId: string;
  action: 'complete_task' | 'unblock_task';
  reason: string;
  timestamp: string;
  expiresAt: string;
  signature: string;
}

export interface GrantVerificationResult {
  valid: boolean;
  grant?: ExecutiveGrant;
  principalId?: string;
  identityType?: ExecutiveIdentityType;
  error?: string;
}

export class TrustedExecutiveAuth {
  private static masterSecret: string =
    process.env.INTEGRATION_SECRET_KEY ||
    process.env.ADMIN_API_KEY ||
    'beach-office-internal-master-key-2026';

  // In-memory cache of consumed grants to prevent replay attacks
  private static consumedGrants: Map<string, number> = new Map();

  // Bounded validity window for executive grants (5 minutes)
  private static grantTtlMs: number = 5 * 60 * 1000;

  /**
   * Sets or overrides the master secret (used primarily for test isolation).
   */
  public static setMasterSecret(secret: string): void {
    this.masterSecret = secret;
  }

  /**
   * Resets consumed grant cache (used in test isolation).
   */
  public static resetCache(): void {
    this.consumedGrants.clear();
  }

  /**
   * Computes deterministic cryptographic HMAC signature for an executive grant.
   */
  private static computeSignature(grant: Omit<ExecutiveGrant, 'signature'>): string {
    const payload = `${grant.grantId}:${grant.identityType}:${grant.principalId}:${grant.taskId}:${grant.action}:${grant.reason}:${grant.timestamp}:${grant.expiresAt}`;
    return crypto.createHmac('sha256', this.masterSecret).update(payload).digest('hex');
  }

  /**
   * Issues an authenticated grant for the Human Boss (`boss-user`).
   * Requires verified admin/boss credentials.
   */
  public static issueBossGrant(
    taskId: string,
    action: 'complete_task' | 'unblock_task',
    reason: string,
    adminApiKey?: string
  ): ExecutiveGrant {
    const validKey = process.env.ADMIN_API_KEY || 'beach-office-admin-master-key';
    const isKeyValid = Boolean(adminApiKey && (adminApiKey === validKey || adminApiKey === this.masterSecret));

    if (!isKeyValid) {
      throw new Error('Executive Authorization Failed: Invalid admin credentials; cannot issue Human Boss grant.');
    }

    if (!taskId || typeof taskId !== 'string') {
      throw new Error('Executive Grant Error: Valid taskId is required.');
    }

    if (!reason || typeof reason !== 'string' || reason.trim().length < 10) {
      throw new Error('Executive Grant Error: A substantive reason (min 10 chars) is required for executive risk acceptance.');
    }

    const now = Date.now();
    const grantId = `grant-boss-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`;
    const timestamp = new Date(now).toISOString();
    const expiresAt = new Date(now + this.grantTtlMs).toISOString();

    const unsigned: Omit<ExecutiveGrant, 'signature'> = {
      grantId,
      identityType: 'HUMAN_BOSS',
      principalId: 'boss-user',
      principalName: 'Authenticated Boss',
      taskId,
      action,
      reason: reason.trim(),
      timestamp,
      expiresAt
    };

    const signature = this.computeSignature(unsigned);
    return { ...unsigned, signature };
  }

  /**
   * Issues an authenticated grant for AI Executive Manager Ava Stone (`mgr-ava`).
   * Used internally by OfficeEngine and ManagerAgent during autonomous workflows.
   */
  public static issueAvaGrant(
    taskId: string,
    action: 'complete_task' | 'unblock_task',
    reason: string
  ): ExecutiveGrant {
    if (!taskId || typeof taskId !== 'string') {
      throw new Error('Executive Grant Error: Valid taskId is required.');
    }

    if (!reason || typeof reason !== 'string' || reason.trim().length < 10) {
      throw new Error('Executive Grant Error: A substantive reason (min 10 chars) is required for executive risk acceptance.');
    }

    const now = Date.now();
    const grantId = `grant-ava-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`;
    const timestamp = new Date(now).toISOString();
    const expiresAt = new Date(now + this.grantTtlMs).toISOString();

    const unsigned: Omit<ExecutiveGrant, 'signature'> = {
      grantId,
      identityType: 'AI_EXECUTIVE_MANAGER',
      principalId: 'mgr-ava',
      principalName: 'Ava Stone (Office Manager)',
      taskId,
      action,
      reason: reason.trim(),
      timestamp,
      expiresAt
    };

    const signature = this.computeSignature(unsigned);
    return { ...unsigned, signature };
  }

  /**
   * Verifies an executive grant against target task, required action, expiration, signature, and replay cache.
   * If valid, consumes the grant nonce so it cannot be replayed.
   */
  public static verifyAndConsumeGrant(
    grant: ExecutiveGrant | undefined | null,
    targetTaskId: string,
    requiredAction: 'complete_task' | 'unblock_task'
  ): GrantVerificationResult {
    if (!grant || typeof grant !== 'object') {
      return { valid: false, error: 'No executive grant provided.' };
    }

    // 1. Task Bounding Check
    if (grant.taskId !== targetTaskId) {
      return {
        valid: false,
        error: `Executive Grant Task Mismatch: Grant is bounded to task "${grant.taskId}", not "${targetTaskId}".`
      };
    }

    // 2. Action Bounding Check
    if (grant.action !== requiredAction) {
      return {
        valid: false,
        error: `Executive Grant Action Mismatch: Grant authorizes "${grant.action}", not "${requiredAction}".`
      };
    }

    // 3. Principal Sanity Check
    if (grant.principalId !== 'boss-user' && grant.principalId !== 'mgr-ava') {
      return {
        valid: false,
        error: `Executive Grant Principal Violation: Unknown principal "${grant.principalId}". Only "boss-user" or "mgr-ava" hold executive authority.`
      };
    }

    // 4. Expiration Check
    const expiresTime = new Date(grant.expiresAt).getTime();
    if (isNaN(expiresTime) || expiresTime <= Date.now()) {
      return {
        valid: false,
        error: `Executive Grant Expired: Grant expired at ${grant.expiresAt}.`
      };
    }

    // 5. Anti-Replay Check
    if (this.consumedGrants.has(grant.grantId)) {
      return {
        valid: false,
        error: `Executive Grant Replay Violation: Grant "${grant.grantId}" has already been consumed and cannot be reused.`
      };
    }

    // 6. Cryptographic Signature Verification
    const expectedSig = this.computeSignature(grant);
    const expectedBuf = Buffer.from(expectedSig, 'hex');
    const actualBuf = Buffer.from(grant.signature || '', 'hex');

    if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
      return {
        valid: false,
        error: 'Executive Grant Cryptographic Violation: Invalid signature or grant payload tampered.'
      };
    }

    // 7. Consume Grant Nonce
    this.consumedGrants.set(grant.grantId, Date.now());

    return {
      valid: true,
      grant,
      principalId: grant.principalId,
      identityType: grant.identityType
    };
  }
}
