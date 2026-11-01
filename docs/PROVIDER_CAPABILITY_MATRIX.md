# Provider Capability Matrix & Operational Routing Register

**Agent Office on the Beach — AI Runtime Capability Comparison & Workforce Allocation**  
*Phase S.0 Architectural Register*  
*Date: November 1, 2026*  
*Status: Verified & Operational*

---

## 1. AI Provider Capability Matrix

The table below details the formal capability matrix implemented in [`ProviderCapabilityRegistry`](../src/connection/ProviderCapabilityRegistry.ts) for the three unified runtimes:

| Capability Dimension | Google Antigravity | Anthropic Claude Code | SST OpenCode | Notes |
| :--- | :---: | :---: | :---: | :--- |
| **Codebase Modification (`coding`)** | ✅ Supported | ✅ Supported | ✅ Supported | All 3 runtimes perform AST and file modifications. |
| **Deep Reasoning (`reasoning`)** | ✅ Supported (Gemini 2.5 Pro) | ✅ Supported (Claude 3.5 Sonnet) | ✅ Supported (Flint/Beam models) | Multi-step hypothesis formulation and logic. |
| **Tool Calling (`toolCalling`)** | ✅ Supported | ✅ Supported | ✅ Supported | Native structured JSON function execution. |
| **Subagent Execution (`subagentExecution`)** | ✅ Supported | ✅ Supported | ❌ Not Supported | Antigravity (`--agent`) & Claude support child agents; OpenCode CLI runs single tasks. |
| **Vision & Image QA (`vision`)** | ✅ Supported | ❌ Text/CLI Focused | ✅ Supported (Gemini/VL models) | Multimodal screenshot inspection and visual verification. |
| **Token Streaming (`streaming`)** | ✅ Supported | ✅ Supported | ✅ Supported | Real-time token streaming to WebSocket telemetry. |
| **Structured Output (`structuredOutput`)** | ✅ Supported (`--json-schema`) | ✅ Supported | ✅ Supported (`--format json`) | Strict schema enforcement on deliverable outputs. |
| **Cost Accounting (`costAccounting`)** | ❌ Unmetered in CLI | ✅ Supported (Tokens & USD) | ✅ Supported (Tokens reported) | Claude reports exact per-turn USD expenses. |

---

## 2. Runtime Specifications & Environment Integration

### 2.1 Google Antigravity
- **Executable**: `/home/codespace/.gemini/bin/agy` (v`1.4.12`)
- **Supported Auth Types**: `oauth_cli` (terminal browser redirect), `api_key` (`GEMINI_API_KEY`), `environment`
- **Execution Modes**: `accept-edits`, `auto`, `plan`
- **Reasoning Effort Levels**: `low`, `medium`, `high`, `xhigh`, `max`
- **Discovered Model Portfolio**:
  - `gemini-3.8-flash`: Free Tier, 1,048,576 context window, high speed.
  - `gemini-2.5-pro`: Premium Tier, 2,097,152 context window, deep architectural synthesis.
  - `gemini-2.5-flash`: Free Tier, 1,048,576 context window, multimodal vision support.

### 2.2 Anthropic Claude Code
- **Executable**: `/home/codespace/nvm/current/bin/claude` (v`2.1.295`)
- **Supported Auth Types**: `oauth_cli` (`claude auth login`), `api_key` (`ANTHROPIC_API_KEY`), `environment`
- **Execution Flags**: `-p <prompt>`, `--permission-prompts none`, `--output-format json`
- **Discovered Model Portfolio**:
  - `claude-3-5-sonnet-20241022`: Premium Tier, 200,000 context window, state-of-the-art coding and tool execution ($0.003/1k in, $0.015/1k out).
  - `claude-3-5-haiku-20241022`: Premium Tier, 200,000 context window, fast lightweight agent ($0.001/1k in, $0.005/1k out).
  - `claude-3-opus-20240229`: Premium Tier, 200,000 context window, complex verification ($0.015/1k in, $0.075/1k out).

### 2.3 SST OpenCode
- **Executable**: `/home/codespace/nvm/current/bin/opencode` (v`1.18.35`)
- **Supported Auth Types**: `local_runtime` (built-in free models), `api_key` (custom provider keys), `environment`
- **Execution Flags**: `run --model <id> --format json <prompt>`
- **Discovered Model Portfolio** (48 models discovered):
  - `opencode/mimo-v2.6-flash-free`: Free Tier, default local execution model.
  - `opencode/flint-40b-free`: Free Tier, high-throughput coding model.
  - `opencode/beam-free`: Free Tier, lightweight task model.
  - `github-copilot/*`: Premium Tier, requires linked GitHub Copilot account.

---

## 3. Departmental Routing Suitability

Based on verified capabilities and cost trade-offs, Agent Office routes tasks according to the following matrix:

```
┌─────────────────────────────────┬───────────────────────┬──────────────────────────────────────────┐
│ Department / Functional Role    │ Recommended Provider  │ Justification                            │
├─────────────────────────────────┼───────────────────────┼──────────────────────────────────────────┤
│ Executive Office (Ava Stone)    │ Google Antigravity    │ Subagent leasing, massive 2M context     │
│ Architecture & SecOps Leads     │ Claude Code (Sonnet)  │ Deep reasoning, rigorous tool calling    │
│ Automated QA & Regression Tests │ OpenCode (Free Tier)  │ Zero-cost CI/CD execution, fast turnaround│
│ Visual QA & Frontend Inspection │ Antigravity (Gemini)  │ Multimodal image & screenshot parsing    │
│ Budget-Constrained Subtasks     │ OpenCode (Mimo Free)  │ No quota consumption, completely local   │
└─────────────────────────────────┴───────────────────────┴──────────────────────────────────────────┘
```

