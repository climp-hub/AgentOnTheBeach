import fs from 'node:fs';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { PersistenceConfig } from './PersistenceConfig';
import {
  APPROVED_MODELS, ROLE_MODELS, ApprovedModel, ModelRole, OpenRouterModelRegistry
} from './OpenRouterModelRegistry';
import { runStandaloneOpenCode, StandaloneResult } from '../integrations/StandaloneOpenCode';

const SLOT_IDS = [1, 2, 3, 4];
const LIMITS = {
  agentRequestsPerDay: 30, taskTokens: 72_000, inputTokens: 16_000, outputTokens: 1_024,
  dailyUsd: 2, organizationUsdPerMonth: 25, retries: 3, concurrentJobs: 2,
};
type Policy = {
  enabled: boolean;
  slots: number[];
  roles: Record<ModelRole, ApprovedModel[]>;
  limits: typeof LIMITS;
};
type Classification = 'in_flight' | 'success' | 'credential' | 'credit' | 'rate' | 'model' | 'unavailable'
  | 'invalid' | 'policy' | 'partial' | 'cancelled' | 'unconfirmed';
type Attempt = {
  timestamp: string; employeeId: string; taskId?: string; model: ApprovedModel; account: number;
  attempt: number; classification: Classification; durationMs: number;
  tokens?: StandaloneResult['tokens']; reservedTokens: number; costUsd: number;
  costSource: 'actual' | 'estimate' | 'reservation' | 'none';
  retryAt?: number;
};
type Slot = {
  id: number; health: 'unknown' | 'healthy' | 'invalid' | 'exhausted';
  busy: boolean; retryAt?: number; lastSuccess?: string;
};
type Request = {
  employeeId: string; role: ModelRole; taskId?: string; prompt: string; signal?: AbortSignal;
  timeoutMs?: number; implementingModel?: ApprovedModel;
};

function defaults(): Policy {
  return { enabled: false, slots: [...SLOT_IDS],
    roles: Object.fromEntries(Object.entries(ROLE_MODELS).map(([role, models]) => [role, [...models]])) as Policy['roles'],
    limits: { ...LIMITS } };
}

export class ManagedOpenRouter {
  private static instance?: ManagedOpenRouter;
  private policy = defaults();
  private attempts: Attempt[] = [];
  private globalRetryAt = 0;
  private activeJobs = 0;
  private activeAgents = new Set<string>();
  private activeTasks = new Set<string>();
  private activeCredentials = new Set<string>();
  private cursor = 0;
  private slots: Slot[] = SLOT_IDS.map(id => ({ id, health: 'unknown', busy: false }));

  constructor(
    public readonly registry = new OpenRouterModelRegistry(),
    private readonly run = runStandaloneOpenCode,
    private readonly file = PersistenceConfig.getFilePath('managed_openrouter.json'),
  ) {
    if (fs.existsSync(file)) {
      const stored = JSON.parse(fs.readFileSync(file, 'utf8'));
      this.policy = stored.policy;
      this.attempts = stored.attempts;
      this.globalRetryAt = stored.globalRetryAt || 0;
      this.slots = this.slots.map(slot => ({
        ...slot, ...stored.slots?.find((entry: Slot) => entry.id === slot.id), busy: false
      }));
    }
  }

  static getInstance(): ManagedOpenRouter {
    return this.instance ??= new ManagedOpenRouter();
  }

  private persist(): void {
    const month = new Date().toISOString().slice(0, 7);
    this.attempts = this.attempts.filter(attempt => attempt.timestamp.startsWith(month));
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const temp = this.file + '.tmp';
    const slots = this.slots.map(({ id, health, retryAt, lastSuccess }) => ({ id, health, retryAt, lastSuccess }));
    fs.writeFileSync(temp, JSON.stringify({ policy: this.policy, attempts: this.attempts, globalRetryAt: this.globalRetryAt, slots }), { mode: 0o600 });
    fs.renameSync(temp, this.file);
  }

  private credential(id: number): string | undefined {
    return process.env[`OPENROUTER_API_KEY_${id}`]?.trim() || undefined;
  }

  get enabled(): boolean { return this.policy.enabled; }

  status() {
    const last = this.attempts.at(-1);
    return {
      policy: structuredClone(this.policy),
      slots: this.slots.map(({ busy, ...slot }) => ({
        ...slot, enabled: this.policy.slots.includes(slot.id), configured: Boolean(this.credential(slot.id)),
        concurrency: Number(busy), remainingUsd: slot.health === 'exhausted' ? 0 : null,
      })),
      globalRetryAt: this.globalRetryAt || undefined,
      lastAttempt: last && { account: last.account, model: last.model, timestamp: last.timestamp, classification: last.classification },
      lastFailoverReason: this.attempts.filter(entry => ['credential', 'credit', 'model'].includes(entry.classification)).at(-1)?.classification,
    };
  }

  configure(patch: unknown): void {
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw new Error('Invalid policy');
    const { enabled, slots, roles, limits } = patch as Partial<Policy>;
    const next = structuredClone(this.policy);
    if (enabled !== undefined) {
      if (typeof enabled !== 'boolean') throw new Error('Invalid enabled setting');
      next.enabled = enabled;
    }
    if (slots !== undefined) {
      if (!Array.isArray(slots) || !slots.every(id => SLOT_IDS.includes(id))) throw new Error('Invalid account slots');
      next.slots = [...new Set(slots)];
    }
    for (const [role, models] of Object.entries(roles ?? {})) {
      if (!Object.hasOwn(ROLE_MODELS, role) || !Array.isArray(models) || !models.length ||
          !models.every(model => APPROVED_MODELS.includes(model)) || new Set(models).size !== models.length) {
        throw new Error('Invalid model assignment or fallback chain');
      }
      next.roles[role as ModelRole] = models;
    }
    for (const [limit, value] of Object.entries(limits ?? {})) {
      const monetary = limit === 'dailyUsd' || limit === 'organizationUsdPerMonth';
      if (!Object.hasOwn(LIMITS, limit) || !Number.isFinite(value)
          || (!monetary && !Number.isInteger(value)) || value < (limit === 'retries' ? 0 : 1)
          || (limit === 'concurrentJobs' && value > 4) || (limit === 'retries' && value > 4)
          || (limit === 'inputTokens' && value > 48_000) || (limit === 'outputTokens' && value > 16_000)) {
        throw new Error('Invalid execution limit');
      }
      next.limits[limit as keyof typeof LIMITS] = value;
    }
    const previous = this.policy;
    this.policy = next;
    try { this.persist(); } catch (error) { this.policy = previous; throw error; }
  }

  resetAccount(id: number): void {
    const slot = this.slots.find(account => account.id === id);
    if (!slot || slot.busy) throw new Error('Account cannot be reset');
    const previous = { ...slot };
    slot.health = 'unknown';
    slot.retryAt = undefined;
    try { this.persist(); } catch (error) { Object.assign(slot, previous); throw error; }
  }

  async execute(request: Request): Promise<{ text: string; attempts: Attempt[] }> {
    const policy = this.policy;
    if (!policy.enabled) throw new Error('Managed OpenRouter is disabled');
    if (this.activeJobs >= policy.limits.concurrentJobs || this.activeAgents.has(request.employeeId)
        || (request.taskId && this.activeTasks.has(request.taskId))) throw new Error('Managed OpenRouter capacity reached');
    if (request.role === 'review' && !request.implementingModel) throw new Error('Review requires the implementing model');
    const inputLimit = policy.limits.inputTokens;
    const outputLimit = policy.limits.outputTokens;
    if (Buffer.byteLength(request.prompt) + 512 > inputLimit) throw new Error('Managed OpenRouter input limit exceeded');
    this.activeJobs++;
    this.activeAgents.add(request.employeeId);
    if (request.taskId) this.activeTasks.add(request.taskId);
    const trace: Attempt[] = [];
    try {
      const available = await this.registry.refresh();
      const excludedFamily = request.role === 'review' ? request.implementingModel?.split('/')[0] : undefined;
      const models = policy.roles[request.role].flatMap(id => {
        const meta = available.find(model => model.id === id && model.enabled);
        return meta && id.split('/')[0] !== excludedFamily ? [meta] : [];
      });
      let modelIndex = 0;
      let retrySlot: Slot | undefined;
      const triedCredentials = new Set<string>();
      const timeout = AbortSignal.timeout(Math.max(1, Math.min(request.timeoutMs ?? 45_000, 120_000)));
      const signal = request.signal ? AbortSignal.any([request.signal, timeout]) : timeout;
      let last: Classification | 'no-eligible-account' | 'no-eligible-model' = 'no-eligible-model';
      for (let attempt = 1; attempt <= policy.limits.retries + 1; attempt++) {
        const model = models[modelIndex];
        if (!model) break;
        if (signal.aborted) throw new Error('Managed OpenRouter cancelled or timed out');
        if (this.globalRetryAt > Date.now()) throw new Error(`Managed OpenRouter rate limited until ${new Date(this.globalRetryAt).toISOString()}`);
        const eligible = (slot: Slot) => {
          const credential = this.credential(slot.id);
          return Boolean(credential && !triedCredentials.has(credential) && !this.activeCredentials.has(credential) &&
            policy.slots.includes(slot.id) && !slot.busy &&
            slot.health !== 'invalid' && (slot.health !== 'exhausted' || (slot.retryAt && slot.retryAt <= Date.now())));
        };
        const ordered = this.slots.map((_, index) => this.slots[(index + this.cursor) % this.slots.length]);
        const slot = retrySlot ? (eligible(retrySlot) ? retrySlot : undefined) : ordered.find(eligible);
        const credential = slot && this.credential(slot.id);
        if (!slot || !credential) { last = 'no-eligible-account'; break; }
        const tokens = inputLimit + outputLimit;
        if (tokens > model.contextTokens || outputLimit > model.completionTokens) throw new Error('Configured token limit exceeds model limits');
        const reserve = inputLimit * model.inputUsdPerToken + outputLimit * model.outputUsdPerToken;
        const started = Date.now();
        const timestamp = new Date(started).toISOString();
        const month = this.attempts.filter(entry => entry.timestamp.startsWith(timestamp.slice(0, 7)));
        const today = month.filter(entry => entry.timestamp.startsWith(timestamp.slice(0, 10)));
        const sum = (rows: Attempt[]) => rows.reduce((total, row) => total + row.costUsd, 0);
        if (sum(today) + reserve > policy.limits.dailyUsd || sum(month) + reserve > policy.limits.organizationUsdPerMonth
            || today.filter(entry => entry.employeeId === request.employeeId).length >= policy.limits.agentRequestsPerDay
            || (request.taskId && month.filter(entry => entry.taskId === request.taskId)
              .reduce((total, row) => total + row.reservedTokens, tokens) > policy.limits.taskTokens)) {
          throw new Error('Managed OpenRouter budget reached');
        }
        const record: Attempt = { timestamp, employeeId: request.employeeId, taskId: request.taskId,
          model: model.id, account: slot.id, attempt, classification: 'in_flight', durationMs: 0,
          reservedTokens: tokens, costUsd: reserve, costSource: 'reservation' };
        this.attempts.push(record);
        try { this.persist(); } catch (error) {
          this.attempts = this.attempts.filter(entry => entry !== record);
          throw error;
        }
        slot.busy = true;
        this.activeCredentials.add(credential);
        this.cursor = slot.id % this.slots.length;
        let result: StandaloneResult;
        try {
          const prompt = SLOT_IDS.reduce((output, id) => {
            const secret = this.credential(id);
            return secret ? output.split(secret).join('[redacted]') : output;
          }, request.prompt);
          result = await this.run({ credential, model, prompt,
            inputTokens: inputLimit, outputTokens: outputLimit,
            timeoutMs: Math.max(1, Math.min(request.timeoutMs ?? 45_000, 120_000)), signal });
        } catch {
          result = { responseStarted: false };
        } finally {
          this.activeCredentials.delete(credential);
          slot.busy = false;
        }
        const classification = request.signal?.aborted ? 'cancelled' : classify(result);
        const mayHaveCost = result.responseStarted || result.status === undefined;
        Object.assign(record, {
          classification, durationMs: Date.now() - started, tokens: result.tokens, retryAt: result.retryAt,
          costUsd: mayHaveCost ? Math.max(0, result.costUsd ?? reserve) : 0,
          costSource: !mayHaveCost ? 'none' : result.costIsActual ? 'actual'
            : result.costUsd === undefined ? 'reservation' : 'estimate',
        });
        trace.push(record);
        if (classification === 'credential') slot.health = 'invalid';
        if (classification === 'credit') { slot.health = 'exhausted'; slot.retryAt = result.retryAt; }
        if (classification === 'rate') this.globalRetryAt = Math.max(this.globalRetryAt, result.retryAt || Date.now() + 60_000);
        if (classification === 'success') { slot.health = 'healthy'; slot.lastSuccess = timestamp; }
        this.persist();
        if (classification === 'success') {
          const text = SLOT_IDS.reduce((output, id) => {
            const secret = this.credential(id);
            return secret ? output.split(secret).join('[redacted]') : output;
          }, result.text!);
          return { text, attempts: trace };
        }
        last = classification;
        if (classification === 'credential' || classification === 'credit') {
          triedCredentials.add(credential);
          retrySlot = undefined;
          continue;
        }
        if (classification === 'model') { modelIndex++; retrySlot = slot; continue; }
        if (classification === 'unavailable' && attempt <= policy.limits.retries) {
          retrySlot = slot;
          await delay(Math.min(4000, 250 * 2 ** (attempt - 1)), undefined, { signal });
          continue;
        }
        break;
      }
      throw new Error(`Managed OpenRouter execution blocked (${last})`);
    } finally {
      this.activeJobs--;
      this.activeAgents.delete(request.employeeId);
      if (request.taskId) this.activeTasks.delete(request.taskId);
    }
  }
}

function classify(result: StandaloneResult): Classification {
  if (result.text) return 'success';
  if (result.responseStarted) return 'partial';
  if (result.status === 429 || result.errorCode === 'in_flight_budget') return 'rate';
  if (result.status === 403 || result.errorCode === 'content_policy_violation') return 'policy';
  if (result.status === 401) return 'credential';
  if (result.status === 402 && ['insufficient_credits', 'credit_limit_exceeded'].includes(result.errorCode ?? '')) return 'credit';
  if (result.errorCode === 'model_unavailable' || result.errorCode === 'model_not_found') return 'model';
  if (result.errorCode !== 'upstream_provider' && (result.status === 502 || result.status === 503 || result.status === 504)) return 'unavailable';
  return result.status === undefined ? 'unconfirmed' : 'invalid';
}
