import fs from 'fs';
import { DiscoveredModel, ModelTier, BudgetConfig } from '../integrations/types';
import { IntegrationRegistry } from '../integrations/IntegrationRegistry';
import { PersistenceConfig } from './PersistenceConfig';
import { MODEL_CATALOG } from './models';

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
