/**
 * Claude Code CLI model catalog, selection and usage parsing.
 *
 * Every identifier and metadata field below was observed from the installed CLI
 * (Claude Code 2.1.295, `claude -p ... --output-format json`) on 2026-11-08:
 *   --model sonnet            -> modelUsage key claude-sonnet-5-5
 *   --model opus              -> modelUsage key claude-opus-5-5
 *   (no --model)              -> modelUsage key claude-opus-5-5   (account default; may change)
 *   --model claude-sonnet-5-5 -> modelUsage key claude-sonnet-5-5 (full names accepted)
 *   --model claude-3-5-sonnet-20241022 -> api_error_status 404, is_error true
 * Every request additionally produced a small claude-haiku-5-5 entry in modelUsage
 * (a Claude Code side request), including the failed 404 request.
 *
 * Alias resolution is performed by the CLI, not by this module. The mapping below is
 * only the last observed resolution and is used to detect drift, never to rewrite
 * the user's selection.
 */

import { BillingMode, DiscoveredModel, ModelUsageEntry, ProviderUsageReport } from './types';

export const CLAUDE_CLI_VERIFIED_VERSION = '2.1.295';
export const CLAUDE_CLI_VERIFIED_AT = '2026-11-08';

/** Last observed alias -> canonical resolution (CLI-owned; may drift). */
export const CLAUDE_CLI_OBSERVED_ALIASES: Record<string, string> = {
  sonnet: 'claude-sonnet-5-5',
  opus: 'claude-opus-5-5'
};

/** Model observed when no --model flag is passed (account/CLI default; may change). */
export const CLAUDE_CLI_OBSERVED_DEFAULT = 'claude-opus-5-5';

/** Models observed only as Claude Code side requests, never as the selected model. */
export const CLAUDE_CLI_AUXILIARY_MODELS = new Set(['claude-haiku-5-5']);

/** Claude 3.x identifiers previously hardcoded in this project. The CLI returns 404 for them. */
export const RETIRED_CLAUDE_MODEL_IDS = [
  'claude-3-opus-20240229',
  'claude-3-5-sonnet-20241022',
  'claude-3-5-haiku-20241022',
  'claude-3-7-sonnet-20250219'
];

export function isRetiredClaudeModel(modelId: string | undefined): boolean {
  if (!modelId) return false;
  const id = modelId.trim().toLowerCase();
  return RETIRED_CLAUDE_MODEL_IDS.includes(id) || /^claude-3([.-]|$)/.test(id);
}

/** Validates a --model selection: alias or full name, rejects retired IDs and unsafe characters. */
export function validateClaudeModelSelection(selection: string | undefined): string | undefined {
  if (selection === undefined || selection === null || String(selection).trim() === '') return undefined;
  const sel = String(selection).trim();
  if (!/^[a-z0-9][a-z0-9.-]{0,63}$/i.test(sel)) {
    throw new Error(`Invalid Claude model selection "${sel}".`);
  }
  if (isRetiredClaudeModel(sel)) {
    throw new Error(`Claude model "${sel}" is retired and rejected by the Claude Code CLI (HTTP 404). Select "sonnet", "opus" or a current full model name.`);
  }
  return sel;
}

/** The selectable catalog: only models whose selection was verified against the installed CLI. */
export function buildClaudeCliCatalog(providerId: string, authenticated: boolean): DiscoveredModel[] {
  const now = new Date().toISOString();
  const entry = (modelId: string, alias: string, displayName: string): DiscoveredModel => ({
    providerId,
    modelId,
    cliSelector: alias,
    aliases: [alias],
    displayName,
    tier: 'premium',
    // contextWindow as reported in the CLI's modelUsage metadata
    contextWindow: 1000000,
    capabilities: { coding: true, reasoning: true, toolCalling: true, vision: false },
    pricing: {
      isFree: false,
      pricingSource: 'No static price: Claude Code reports a per-request API-list-price-equivalent estimate (total_cost_usd).'
    },
    available: authenticated,
    availabilityEvidence: `Selection via --model ${alias} verified against Claude Code ${CLAUDE_CLI_VERIFIED_VERSION} on ${CLAUDE_CLI_VERIFIED_AT}; availability requires an authenticated CLI session.`,
    lastDiscoveredAt: now
  });
  return [
    entry('claude-sonnet-5-5', 'sonnet', 'Claude Sonnet 5.5 (alias: sonnet)'),
    entry('claude-opus-5-5', 'opus', 'Claude Opus 5.5 (alias: opus; observed CLI default)')
  ];
}

const BILLING_NOTES: Record<BillingMode, string> = {
  claude_subscription: 'Authenticated via claude.ai subscription: usage counts toward plan limits and produces no per-request Anthropic invoice. total_cost_usd is Claude Code\'s API-list-price-equivalent estimate, not a charge.',
  anthropic_api_key: 'Authenticated via Anthropic API key: usage is metered by Anthropic and the actual invoice amount is only available from the Anthropic Console. total_cost_usd is Claude Code\'s client-side estimate.',
  unknown: 'Billing mode could not be determined; total_cost_usd is an estimate only, not a charge.'
};

function num(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
}

/**
 * Builds a usage report from the CLI's JSON result. Never fills in values the CLI did not report:
 * when modelUsage is missing, executedModel and costs stay undefined.
 */
export function buildClaudeUsageReport(parsed: any, requestedModel: string | undefined, billingMode: BillingMode): ProviderUsageReport {
  const rawUsage = parsed && typeof parsed.modelUsage === 'object' && parsed.modelUsage ? parsed.modelUsage : undefined;
  const models: ModelUsageEntry[] = rawUsage
    ? Object.entries(rawUsage).map(([modelId, v]: [string, any]) => ({
        modelId,
        role: 'auxiliary' as const,
        inputTokens: num(v?.inputTokens),
        outputTokens: num(v?.outputTokens),
        cacheReadInputTokens: num(v?.cacheReadInputTokens),
        cacheCreationInputTokens: num(v?.cacheCreationInputTokens),
        reportedCostUsd: num(v?.costUSD)
      }))
    : [];

  const expected = requestedModel ? (CLAUDE_CLI_OBSERVED_ALIASES[requestedModel.toLowerCase()] || requestedModel) : undefined;
  let primary = expected ? models.find(m => m.modelId === expected) : undefined;
  if (!primary) {
    const candidates = models.filter(m => !CLAUDE_CLI_AUXILIARY_MODELS.has(m.modelId));
    primary = candidates.sort((a, b) => (b.reportedCostUsd ?? 0) - (a.reportedCostUsd ?? 0))[0];
  }
  if (primary) primary.role = 'primary';

  const totalCostUsd = num(parsed?.total_cost_usd);
  return {
    source: 'claude_code_cli_json',
    requestedModel,
    executedModel: primary?.modelId,
    modelMismatch: Boolean(expected && primary && primary.modelId !== expected),
    models,
    usageMetadataComplete: Boolean(rawUsage && models.length > 0 && totalCostUsd !== undefined),
    estimate: { totalCostUsd, basis: 'api_list_price_equivalent', reportedBy: 'claude_code_total_cost_usd' },
    billing: { mode: billingMode, isActualProviderCharge: false, actualChargeUsd: null, note: BILLING_NOTES[billingMode] }
  };
}

/**
 * Internal budget rounding policy: a provider estimate is committed rounded UP to whole cents
 * (budgets are tracked in cents). Rounds to micro-dollars first so float noise (0.07*100 = 7.000000000000001)
 * does not add a cent. Example: $0.0043298 -> 1 cent; $0.0807043 -> 9 cents.
 */
export function usdToWholeCentsCeil(usd: number): number {
  if (!Number.isFinite(usd) || usd <= 0) return 0;
  return Math.ceil(Math.round(usd * 1e6) / 1e4);
}

/** Parses `--output-format json` stdout. Success is decided by is_error (subtype stays "success" on 404s). */
export function parseClaudeCliJson(stdout: string): any | undefined {
  const trimmed = (stdout || '').trim();
  if (!trimmed) return undefined;
  try {
    return JSON.parse(trimmed);
  } catch {
    const match = trimmed.match(/\{[\s\S]*\}/);
    if (!match) return undefined;
    try { return JSON.parse(match[0]); } catch { return undefined; }
  }
}
