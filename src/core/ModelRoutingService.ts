import fs from 'fs';
import { DiscoveredModel, ModelTier, BudgetConfig, BillingMode, ProviderUsageReport } from '../integrations/types';
import { IntegrationRegistry } from '../integrations/IntegrationRegistry';
import { PersistenceConfig } from './PersistenceConfig';
import { MODEL_CATALOG } from './models';
import { isRetiredClaudeModel, usdToWholeCentsCeil } from '../integrations/ClaudeModelCatalog';

/**
 * Internal budget accounting (never Anthropic billing).
 *
 * Lifecycle: evaluateModelExecutionAuthorization -> reserveBudget (preflight; rejects when the
 * remaining budget cannot cover the reservation) -> provider request -> settleReservation.
 *
 * Commit policy (settleReservation):
 *  - provider reported an estimate  -> commit that estimate, rounded up to whole cents;
 *  - request never started          -> commit 0 and release;
 *  - usage unknown (interrupted / no metadata) -> commit the full reservation (conservative
 *    internal allocation, labelled as such; no cost is fabricated).
 * A single request can exceed its reservation because Claude Code only reports usage after
 * completion and its --max-budget-usd is checked after a turn; the excess is recorded as overrunCents.
 */
export type CommitBasis =
  | 'provider_reported_estimate'
  | 'reservation_fallback_usage_unknown'
  | 'released_not_started'
  | 'internal_flat_allocation';

export interface BudgetLedgerEntry {
  id: string;
  at: string;
  reservationId?: string;
  taskId?: string;
  providerId?: string;
  requestedModel?: string;
  executedModel?: string;
  outcome: 'completed' | 'failed' | 'interrupted' | 'not_started' | 'allocated';
  reservedCents: number;
  committedCents: number;
  commitBasis: CommitBasis;
  /** Provider-reported estimate (Claude Code total_cost_usd); list-price equivalent, not a charge. */
  estimatedCostUsd?: number;
  billingMode?: BillingMode;
  /** Actual provider invoice amounts are never observable here. */
  isActualProviderCharge: false;
  overrunCents: number;
  note: string;
}

/**
 * Documented internal allocation for OfficeEngine premium pipeline tasks. That pipeline does not
 * measure provider usage, so it commits this flat internal amount (labelled internal_flat_allocation).
 */
export const INTERNAL_PREMIUM_TASK_ALLOCATION_CENTS = 15;

export type ModelProfileType = 'free_economy' | 'premium';

export interface ModelAssignment {
  agentId?: string;
  departmentId?: string;
  profile: ModelProfileType;
  preferredModelId: string;
  provider: string;
  updatedAt: string;
}

export interface RoutingPolicy {
  budget: BudgetConfig;
  defaultProfile: ModelProfileType;
  departmentAssignments: Record<string, ModelAssignment>;
  employeeAssignments: Record<string, ModelAssignment>;
  usageLedger?: BudgetLedgerEntry[];
}

export class ModelRoutingService {
  private static instance: ModelRoutingService;
  private policy: RoutingPolicy;

  private constructor() {
    this.policy = this.loadPolicy();
  }

  public static getInstance(): ModelRoutingService {
    if (!ModelRoutingService.instance) {
      ModelRoutingService.instance = new ModelRoutingService();
    }
    return ModelRoutingService.instance;
  }

  private getStoragePath(): string {
    return PersistenceConfig.getFilePath('model_routing.json');
  }

  private loadPolicy(): RoutingPolicy {
    const filePath = this.getStoragePath();
    if (fs.existsSync(filePath)) {
      try {
        const raw = fs.readFileSync(filePath, 'utf-8');
        return JSON.parse(raw);
      } catch {}
    }

    const defaultPolicy: RoutingPolicy = {
      budget: {
        monthlyBudgetCents: 2500, // $25.00
        spentMonthToDateCents: 0,
        perTaskCapCents: 50,      // $0.50
        allowPremiumModels: false,
        requireApprovalAboveCents: 25
      },
      defaultProfile: 'free_economy',
      departmentAssignments: {},
      employeeAssignments: {}
    };
    return defaultPolicy;
  }

  public savePolicy(): void {
    const filePath = this.getStoragePath();
    const dir = PersistenceConfig.getDataDir();
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(this.policy, null, 2), 'utf-8');
  }

  public getBudget(): BudgetConfig {
    return { ...this.policy.budget };
  }

  public updateBudget(patch: Partial<BudgetConfig>): BudgetConfig {
    this.policy.budget = {
      ...this.policy.budget,
      ...patch
    };
    this.savePolicy();
    return this.getBudget();
  }

  public recordSpend(cents: number): void {
    if (cents > 0) {
      this.policy.budget.spentMonthToDateCents += cents;
      this.savePolicy();
    }
  }

  public async getNormalizedCatalog(): Promise<DiscoveredModel[]> {
    const registry = IntegrationRegistry.getInstance();
    const discovered = await registry.getAllDiscoveredModels();

    // Map existing models from models.ts into normalized format
    const catalogModels: DiscoveredModel[] = Object.values(MODEL_CATALOG).map(m => {
      const isFree = m.provider === 'mock' || m.provider === 'ollama' || m.id.includes('free');
      const tier: ModelTier = isFree ? 'free' : (m.provider === 'anthropic' || m.provider === 'gemini' ? 'premium' : 'unknown');

      return {
        providerId: m.provider,
        modelId: m.id,
        displayName: m.displayName,
        tier,
        contextWindow: 128000,
        capabilities: {
          coding: true,
          reasoning: m.id.includes('opus') || m.id.includes('flash'),
          toolCalling: m.capabilities.toolCalling,
          vision: Boolean(m.capabilities.vision)
        },
        pricing: {
          isFree,
          pricingSource: isFree ? 'No cost local/mock runtime' : 'Provider official pricing'
        },
        available: true,
        lastDiscoveredAt: new Date().toISOString()
      };
    });

    // Merge and deduplicate by modelId
    const mergedMap = new Map<string, DiscoveredModel>();
    for (const m of catalogModels) mergedMap.set(m.modelId, m);
    for (const m of discovered) mergedMap.set(m.modelId, m);

    // Propagate authentic provider connection status to ensure only available models are selectable
    try {
      const { ProviderConnectionManager } = await import('../connection/ProviderConnectionManager');
      const connectionAccounts = await ProviderConnectionManager.getInstance().getAllProviderAccounts();
      const authByProvider = new Map<string, boolean>();
      for (const acc of connectionAccounts) {
        authByProvider.set(acc.providerId.toLowerCase(), acc.authenticated);
        if (acc.providerId === 'antigravity') authByProvider.set('gemini', acc.authenticated);
        // The direct Anthropic API provider needs an API key; a claude.ai subscription session does not grant it.
        if (acc.providerId === 'claude_code') authByProvider.set('anthropic', acc.authenticated && acc.authMethod === 'anthropic_api_key');
      }

      for (const [_, model] of mergedMap.entries()) {
        const prov = model.providerId.toLowerCase();
        if (isRetiredClaudeModel(model.modelId)) {
          model.available = false;
        } else if (prov === 'mock' || prov === 'ollama' || model.modelId.includes('free') || model.modelId.includes('mimo')) {
          model.available = true;
        } else if (authByProvider.has(prov)) {
          model.available = authByProvider.get(prov) === true;
        }
      }
    } catch {}

    return Array.from(mergedMap.values());
  }

  public getModelAssignment(agentId?: string, departmentId?: string): ModelAssignment {
    if (agentId && this.policy.employeeAssignments[agentId]) {
      return this.policy.employeeAssignments[agentId];
    }
    if (departmentId && this.policy.departmentAssignments[departmentId]) {
      return this.policy.departmentAssignments[departmentId];
    }

    return {
      profile: this.policy.defaultProfile,
      preferredModelId: 'opencode/mimo-v2.6-flash-free',
      provider: 'opencode',
      updatedAt: new Date().toISOString()
    };
  }

  public setEmployeeAssignment(agentId: string, assignment: { profile: ModelProfileType; preferredModelId: string; provider: string }): ModelAssignment {
    const fullAssignment: ModelAssignment = {
      agentId,
      profile: assignment.profile,
      preferredModelId: assignment.preferredModelId,
      provider: assignment.provider,
      updatedAt: new Date().toISOString()
    };
    this.policy.employeeAssignments[agentId] = fullAssignment;
    this.savePolicy();
    return fullAssignment;
  }

  public setDepartmentAssignment(departmentId: string, assignment: { profile: ModelProfileType; preferredModelId: string; provider: string }): ModelAssignment {
    const fullAssignment: ModelAssignment = {
      departmentId,
      profile: assignment.profile,
      preferredModelId: assignment.preferredModelId,
      provider: assignment.provider,
      updatedAt: new Date().toISOString()
    };
    this.policy.departmentAssignments[departmentId] = fullAssignment;
    this.savePolicy();
    return fullAssignment;
  }

  // Active reservations tracking to prevent concurrent race-condition budget overruns
  private activeReservations: Map<string, { cents: number; reservedAt: number }> = new Map();

  public getActiveReservedCents(): number {
    const now = Date.now();
    let total = 0;
    for (const [id, res] of this.activeReservations.entries()) {
      if (now - res.reservedAt > 300000) {
        // Auto-expire stale reservation after 5 minutes
        this.activeReservations.delete(id);
      } else {
        total += res.cents;
      }
    }
    return total;
  }

  public reserveBudget(reservationId: string, estimatedCents: number): { allowed: boolean; reason?: string } {
    if (estimatedCents <= 0) return { allowed: true };

    if (!this.policy.budget.allowPremiumModels) {
      return {
        allowed: false,
        reason: 'Premium/paid execution is disabled in Model Routing settings.'
      };
    }

    const currentSpent = this.policy.budget.spentMonthToDateCents;
    const currentReserved = this.getActiveReservedCents();
    const monthlyLimit = this.policy.budget.monthlyBudgetCents;

    if (currentSpent + currentReserved + estimatedCents > monthlyLimit) {
      return {
        allowed: false,
        reason: `Monthly budget exceeded ($${(monthlyLimit / 100).toFixed(2)} limit) including active concurrent tasks.`
      };
    }

    if (estimatedCents > this.policy.budget.perTaskCapCents) {
      return {
        allowed: false,
        reason: `Task estimate ($${(estimatedCents / 100).toFixed(2)}) exceeds per-task cap ($${(this.policy.budget.perTaskCapCents / 100).toFixed(2)}).`
      };
    }

    this.activeReservations.set(reservationId, { cents: estimatedCents, reservedAt: Date.now() });
    return { allowed: true };
  }

  public commitReservation(reservationId: string, actualCents: number): void {
    this.activeReservations.delete(reservationId);
    if (actualCents > 0) {
      this.recordSpend(actualCents);
    }
  }

  public releaseReservation(reservationId: string): void {
    this.activeReservations.delete(reservationId);
  }

  public getUsageLedger(): BudgetLedgerEntry[] {
    return [...(this.policy.usageLedger || [])];
  }

  private appendLedger(entry: Omit<BudgetLedgerEntry, 'id' | 'at' | 'isActualProviderCharge'>): BudgetLedgerEntry {
    const full: BudgetLedgerEntry = {
      id: `ledger-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      at: new Date().toISOString(),
      isActualProviderCharge: false,
      ...entry
    };
    const ledger = this.policy.usageLedger || (this.policy.usageLedger = []);
    ledger.push(full);
    if (ledger.length > 500) ledger.splice(0, ledger.length - 500);
    return full;
  }

  /**
   * Settles a reservation from provider usage metadata (see commit policy above).
   * Throws if the reservation was already settled, preventing double commits.
   */
  public settleReservation(
    reservationId: string,
    params: {
      outcome: 'completed' | 'failed' | 'interrupted' | 'not_started';
      usage?: ProviderUsageReport;
      providerId?: string;
      taskId?: string;
    }
  ): BudgetLedgerEntry {
    if ((this.policy.usageLedger || []).some(e => e.reservationId === reservationId)) {
      throw new Error(`Reservation "${reservationId}" has already been settled.`);
    }
    const reservedCents = this.activeReservations.get(reservationId)?.cents ?? 0;
    this.activeReservations.delete(reservationId);

    const estimatedCostUsd = params.usage?.estimate.totalCostUsd;
    let committedCents: number;
    let commitBasis: CommitBasis;
    let note: string;
    if (estimatedCostUsd !== undefined) {
      committedCents = usdToWholeCentsCeil(estimatedCostUsd);
      commitBasis = 'provider_reported_estimate';
      note = `Committed provider-reported estimate $${estimatedCostUsd} rounded up to whole cents.`;
    } else if (params.outcome === 'not_started') {
      committedCents = 0;
      commitBasis = 'released_not_started';
      note = 'Request never reached the provider; reservation released.';
    } else {
      committedCents = reservedCents;
      commitBasis = 'reservation_fallback_usage_unknown';
      note = 'Provider usage unknown; full reservation committed as a conservative internal allocation (not a provider cost).';
    }
    if (reservedCents === 0 && commitBasis !== 'released_not_started') {
      note += ' No active reservation existed for this request.';
    }
    const overrunCents = Math.max(0, committedCents - reservedCents);
    if (overrunCents > 0) {
      note += ` Exceeded reservation by ${overrunCents} cent(s): usage is only known after completion.`;
    }

    if (committedCents > 0) this.policy.budget.spentMonthToDateCents += committedCents;
    const entry = this.appendLedger({
      reservationId,
      taskId: params.taskId,
      providerId: params.providerId,
      requestedModel: params.usage?.requestedModel,
      executedModel: params.usage?.executedModel,
      outcome: params.outcome,
      reservedCents,
      committedCents,
      commitBasis,
      estimatedCostUsd,
      billingMode: params.usage?.billing.mode,
      overrunCents,
      note
    });
    this.savePolicy();
    return entry;
  }

  /** Records the documented flat internal allocation for pipelines that do not measure provider usage. */
  public recordInternalAllocation(params: { taskId: string; model?: string; cents: number }): BudgetLedgerEntry {
    const cents = Math.max(0, Math.round(params.cents));
    this.policy.budget.spentMonthToDateCents += cents;
    const entry = this.appendLedger({
      taskId: params.taskId,
      requestedModel: params.model,
      outcome: 'allocated',
      reservedCents: 0,
      committedCents: cents,
      commitBasis: 'internal_flat_allocation',
      overrunCents: 0,
      note: 'Flat internal allocation per documented policy; provider usage was not measured for this pipeline.'
    });
    this.savePolicy();
    return entry;
  }

  /**
   * Pre-execution budget and tier safety evaluation.
   * Strictly enforces:
   * 1. Free/Economy NEVER falls back silently to paid models.
   * 2. Premium models require allowPremiumModels === true.
   * 3. Monthly and per-task budget limits accounting for concurrent reservations.
   */
  public evaluateModelExecutionAuthorization(
    modelId: string,
    tier: ModelTier,
    estimatedCostCents: number = 0
  ): { allowed: boolean; reason?: string; requiresBossApproval?: boolean } {
    if (tier === 'free') {
      return { allowed: true };
    }

    // Model is paid or unknown
    if (!this.policy.budget.allowPremiumModels) {
      return {
        allowed: false,
        requiresBossApproval: true,
        reason: `Premium/paid model (${modelId}) requested but premium tier is disabled in Model Routing settings.`
      };
    }

    if (isRetiredClaudeModel(modelId)) {
      return {
        allowed: false,
        requiresBossApproval: false,
        reason: `Claude model "${modelId}" is retired and rejected by the Claude Code CLI. Reassign to a current model (e.g. "sonnet" or "opus").`
      };
    }

    if (estimatedCostCents > this.policy.budget.perTaskCapCents) {
      return {
        allowed: false,
        requiresBossApproval: true,
        reason: `Task estimate ($${(estimatedCostCents / 100).toFixed(2)}) exceeds per-task cap ($${(this.policy.budget.perTaskCapCents / 100).toFixed(2)}).`
      };
    }

    const currentReserved = this.getActiveReservedCents();
    if (this.policy.budget.spentMonthToDateCents + currentReserved + estimatedCostCents > this.policy.budget.monthlyBudgetCents) {
      return {
        allowed: false,
        requiresBossApproval: true,
        reason: `Monthly budget exceeded ($${(this.policy.budget.monthlyBudgetCents / 100).toFixed(2)} limit) with active reservations.`
      };
    }

    return { allowed: true };
  }
}
