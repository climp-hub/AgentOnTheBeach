import { RoleLevel, Department } from './types';

export type ProviderType = 'gemini' | 'anthropic' | 'opencode' | 'openai' | 'ollama' | 'mock';

export interface ModelCapabilities {
  text: boolean;
  toolCalling: boolean;
  vision?: boolean;
  streaming?: boolean;
}

export interface AgentModelConfig {
  id: string; // Identifier key, e.g. 'gemini-3.8-flash', 'claude-opus'
  provider: ProviderType;
  model: string; // Exact provider model identifier
  displayName: string; // Human-friendly display label
  description?: string;
  badge?: string; // UI badge with icon
  color?: string; // Brand accent color
  capabilities: ModelCapabilities;
  isTestOnly?: boolean;
}

export const MODEL_CATALOG: Record<string, AgentModelConfig> = {
  'gemini-3.8-flash': {
    id: 'gemini-3.8-flash',
    provider: 'gemini',
    model: process.env.GEMINI_MODEL || 'gemini-3.8-flash',
    displayName: 'Gemini 3.8 Flash',
    description: 'High-speed daily workhorse model optimized for agentic development workflows',
    badge: '⚡ Gemini 3.8 Flash',
    color: '#38bdf8',
    capabilities: {
      text: true,
      toolCalling: true,
      vision: true,
      streaming: true
    }
  },
  'claude-opus': {
    id: 'claude-opus',
    provider: 'anthropic',
    model: process.env.ANTHROPIC_MODEL || 'claude-3-opus-20240229',
    displayName: 'Claude Opus',
    description: 'Deep reasoning, architecture analysis, and mission-critical verification',
    badge: '🧠 Claude Opus',
    color: '#d97706',
    capabilities: {
      text: true,
      toolCalling: true,
      vision: true,
      streaming: false
    }
  },
  'opencode-free': {
    id: 'opencode-free',
    provider: 'opencode',
    model: process.env.OPENCODE_MODEL || 'muse-spark-1.3-contributor-free',
    displayName: 'OpenCode Free',
    description: 'Local free open-source model through OpenCode CLI runtime',
    badge: '⚡ OpenCode',
    color: '#a855f7',
    capabilities: {
      text: true,
      toolCalling: false,
      vision: false,
      streaming: false
    }
  },
  'mock-test': {
    id: 'mock-test',
    provider: 'mock',
    model: 'mock-evaluator',
    displayName: 'Mock Test Provider',
    description: 'Deterministic in-memory evaluation for automated testing and CI harnesses',
    badge: '🧪 Mock Test',
    color: '#10b981',
    isTestOnly: true,
    capabilities: {
      text: true,
      toolCalling: true,
      vision: false,
      streaming: false
    }
  }
};

/**
 * Resolves a model configuration by config id, provider model string, or display name.
 */
export function getModelConfig(identifier: string): AgentModelConfig {
  if (MODEL_CATALOG[identifier]) {
    return MODEL_CATALOG[identifier];
  }

  // Look up by provider model ID or display name
  const match = Object.values(MODEL_CATALOG).find(
    c => c.model === identifier || c.displayName.toLowerCase() === identifier.toLowerCase()
  );
  if (match) return match;

  // Partial match for claude or opus
  if (identifier.toLowerCase().includes('opus') || identifier.toLowerCase().includes('claude')) {
    return MODEL_CATALOG['claude-opus'];
  }
  // Partial match for gemini or flash
  if (identifier.toLowerCase().includes('gemini') || identifier.toLowerCase().includes('flash')) {
    return MODEL_CATALOG['gemini-3.8-flash'];
  }

  // Fallback to Gemini 3.8 Flash
  return MODEL_CATALOG['gemini-3.8-flash'];
}

/**
 * Returns all active models for UI selectors.
 */
export function getAvailableModels(includeTestOnly: boolean = true): AgentModelConfig[] {
  return Object.values(MODEL_CATALOG).filter(m => includeTestOnly || !m.isTestOnly);
}

/**
 * Role-Based Starting Defaults (Section 6 of Multi-Model Specification):
 * - Manager / Executive -> Gemini 3.8 Flash
 * - CTO / Technical Lead -> Claude Opus
 * - Security Lead / QA Pentester -> Claude Opus
 * - Research -> Claude Opus
 * - General Workers / QA / Ops -> Gemini 3.8 Flash
 */
export function getDefaultModelForRole(level: RoleLevel, department: Department, skills?: string[]): AgentModelConfig {
  if (level === 'MANAGER' || level === 'EXECUTIVE') {
    return MODEL_CATALOG['gemini-3.8-flash'];
  }
  if (department === 'Engineering' && level === 'TEAM_LEAD') {
    return MODEL_CATALOG['claude-opus'];
  }
  if (department === 'Research & Strategy') {
    return MODEL_CATALOG['claude-opus'];
  }
  if (department === 'Quality & Testing' && skills?.some(s => s.toLowerCase().includes('security') || s.toLowerCase().includes('pentest'))) {
    return MODEL_CATALOG['claude-opus'];
  }
  return MODEL_CATALOG['gemini-3.8-flash'];
}
