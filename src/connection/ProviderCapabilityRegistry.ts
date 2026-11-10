/**
 * Phase S.0: Provider Capability Registry
 * Central repository for AI provider capability profiles and requirement matching.
 */

import { ProviderId, ProviderCapabilities } from './types';

export class ProviderCapabilityRegistry {
  private static readonly capabilities: Record<ProviderId, ProviderCapabilities> = {
    antigravity: {
      coding: true,
      reasoning: true,
      toolCalling: true,
      subagentExecution: true, // Native subagents support in Antigravity
      vision: true,
      streaming: true,
      structuredOutput: true,
      costAccounting: false // Google Antigravity local CLI does not report per-turn USD costs
    },
    claude_code: {
      coding: true,
      reasoning: true,
      toolCalling: true,
      subagentExecution: true, // Headless subagent spawning supported via Claude CLI
      vision: false, // CLI terminal mode is text/code focused
      streaming: true,
      structuredOutput: true,
      costAccounting: true // Reports tokens and USD cost in structured telemetry
    },
    opencode: {
      coding: true,
      reasoning: true,
      toolCalling: true,
      subagentExecution: false, // Single agent prompt/run model in OpenCode CLI
      vision: true, // Supported with vision-enabled models like gemini / gpt-5
      streaming: true,
      structuredOutput: true,
      costAccounting: true // Emits token count and estimated costs in JSON mode
    },
    hermes: {
      coding: true,
      reasoning: true,
      toolCalling: true,
      subagentExecution: true, // Native delegated subagents and task trees
      vision: true, // Multi-modal / vision-capable
      streaming: true, // Real-time ACP event streaming
      structuredOutput: true,
      costAccounting: true // Reports tokens and session pricing
    }
  };

  public static getCapabilities(providerId: ProviderId): ProviderCapabilities {
    const caps = this.capabilities[providerId];
    if (!caps) {
      return {
        coding: false,
        reasoning: false,
        toolCalling: false,
        subagentExecution: false,
        vision: false,
        streaming: false,
        structuredOutput: false,
        costAccounting: false
      };
    }
    return { ...caps };
  }

  public static getAllCapabilities(): Record<ProviderId, ProviderCapabilities> {
    return {
      antigravity: { ...this.capabilities.antigravity },
      claude_code: { ...this.capabilities.claude_code },
      opencode: { ...this.capabilities.opencode },
      hermes: { ...this.capabilities.hermes }
    };
  }

  public static satisfiesRequirements(
    providerId: ProviderId,
    requirements: Partial<ProviderCapabilities>
  ): { satisfied: boolean; missing: (keyof ProviderCapabilities)[] } {
    const providerCaps = this.getCapabilities(providerId);
    const missing: (keyof ProviderCapabilities)[] = [];

    for (const [key, req] of Object.entries(requirements) as [keyof ProviderCapabilities, boolean][]) {
      if (req && !providerCaps[key]) {
        missing.push(key);
      }
    }

    return {
      satisfied: missing.length === 0,
      missing
    };
  }
}

