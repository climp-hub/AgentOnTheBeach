# Engineering Handoff — Next Task Context

This document provides a concise engineering handoff and preflight checklist for future coding sessions continuing development on Agent Office on the Beach.

---

## 1. Verified Baseline State

- **Branch**: `main`
- **Baseline**: Phase N completed — Command Center Visual Refinement and 3D Workspace Readability.
- **Automated Tests**: 18 suites, **157 passed**, 0 failed, 0 skipped.
- **Build**: TypeScript `tsc` compiles with 0 errors.
- **Command Center & 3D Workspace Readability** ([`public/index.html`](../public/index.html)):
  - Closer, immersive office default camera `(22, 16, 26)` targeting `(0, 3.5, 0)` providing ~2x closer framing of voxel workers and deck desks.
  - Full Island View (`overview` at `(40, 28, 48)` targeting `(0, 4, 0)`) preserved as dedicated preset, with all existing departmental camera presets fully intact.
  - Crisp nocturnal lighting contrast in `EnvironmentManager.keyframes` (`hemiSky: 0x243552`, `officeInt: 1.20`) illuminating character silhouettes and desks without blowing out tropical night aesthetics.
  - High-frequency clock tick noise (`schedule:tick`) excluded from `recentEvents` in [`src/core/OfficeEngine.ts`](../src/core/OfficeEngine.ts) and early-returned in browser WebSocket handler, preserving the real-time IST clock while protecting the live feed from 1-second spam.
  - Telemetry event categorization (`All`, `Tasks`, `Approvals`, `Alerts`, `Chatter`) with interactive filter pills, consecutive deduplication, and 100-event bounded history.
  - Two-level personnel hierarchy: compact roster cards in `#agent-drawer` (avatar, name, level badge, department, title, truthful status pill) delegating deep employee inspection (physiological vitals, mood/pace, routine, persona quirks, 3D focus) to `#employee-inspector-modal`.
  - Responsive top navigation bar organizing primary actions (`👑 Talk to Ava`, `📋 Tasks`, `🛡️ Engagements`, `⚖️ Proposals`, `👥 Roster`, `⚡ Stream`, `🚀 Dispatch`) directly and moving secondary utilities into a styled `⋯ More ▾` glass dropdown menu, eliminating badge crowding.
  - First-Person Boss Mode cleanliness: auto-collapses side drawers and hides camera bar on enter, cleanly restoring previous layout on exit.
  - Persistent drawer preference memory (`localStorage.getItem('beach_roster_collapsed')` and `'beach_telemetry_collapsed'`).
- **Workforce State Mapper & In-World Operations** ([`src/character/WorkforceStateMapper.ts`](../src/character/WorkforceStateMapper.ts)):
  - Authoritative `WorkforceStateMapper.computeVisualState()` maps real backend tasks and employee states into 7 visual representations with halo rings and status badges.
  - Real-time WebSocket (`/ws`) event sync for task assignments, completions, and blockers without tearing down character models.
  - In-world Employee Inspector modal (`#employee-inspector-modal`) accessible via 3D overview/third-person clicks or first-person `[E]` desk interactables.
  - Manager Ava operational query engine (`ManagerAgent.computeGroundedResponse`) answers live questions on workload, blockers, availability, and specific deliverables with truthful 404s.
- **Voxel Character System & First-Person Boss Controller** ([`src/character/`](../src/character/)):
  - Proportionate block characters with explicit joint pivots (head, neck, torso, separate upper/lower arms, separate upper/lower legs, shoes, hair, face features, accessories).
  - Deterministic appearance configuration mapped to stable employee IDs and profiles.
  - 9-state animation machine (`idle`, `walking`, `sitting`, `typing`, `talking`, `collaborating`, `meeting`, `waiting`, `interacting`).
  - True First-Person Boss Controller (`FirstPersonBossController`) with WASD, sprinting (4.5 to 7.5 m/s), mouse-look with pointer lock, ground bounds, obstacle collision, and head-clipping prevention.
  - Typed Interaction Registry (`InteractionRegistry`) for agents, seating, tiki bar, and designated smoking area with contextual HUD prompts (`[E]`) and hysteresis to prevent prompt flickering.
  - Face-to-face Manager Ava dialogue integration with persistent session (`boss-primary`), non-teleporting coordinates, and continuous face-to-face target orientation.
  - Pointer lock safety: automatic pointer lock release and input key reset whenever modals or drawers open, with universal Escape key dismissal.
  - Seating and leisure interactions (loungers, bar stools, non-branded beer prop, smoke particles) strictly decoupled from business tasks.
  - Seamless camera return: `controls.update()` synchronization eliminates OrbitControls snapping when exiting first-person mode or switching presets.
  - Zero per-frame allocations, single Three.js render loop.
- **CLI Tooling Installed & Verified**:
  - `opencode-ai` (`v1.18.35`): global binary `opencode`, live execution verified with token accounting.
  - `@anthropic-ai/claude-code` (`v2.1.295`): global binary `claude`, structured output, truthful unauthenticated detection.
  - `graphify` (`v0.9.82`): AST analysis and clustering CLI.
- **Test Isolation**: Verified zero data mutation in `data/*.json` during test runs via `PersistenceConfig` tmpdir sandboxing.
- **Pre-existing Working Tree Changes**:
  - Trailing newline additions in files (`data/conversations.json`, `src/core/AvaResponseValidator.ts`, `src/core/ConversationManager.ts`, `src/core/ConversationPersistence.ts`, `src/core/SecretRedactor.ts`, `src/character/interaction.ts`, `.antigravity/instructions.md`) preserved.

---

## 2. Architecture & Subsystem Highlights

- **Command Center UX** ([`public/index.html`](../public/index.html)):
  - Top status bar with live provider badges (Gemini, Claude, OpenCode, OmniRouter), real IST clock, and live budget status pill (`$0.00 / $25.00`).
  - Integrations Modal (`#integrations-modal`) for connection tests, credential entry, endpoint configuration, and live model catalog inspection.
  - Budgets Modal (`#budgets-modal`) for monthly and per-task spend caps, premium toggle, and employee reasoning engine assignments.
  - 3D Meeting Rooms: `room-premium-review` (💎 Premium Review Room, budget-controlled) with dedicated camera preset.
- **Integration Adapters** ([`src/integrations/`](../src/integrations/)):
  - [`OpenCodeAdapter`](../src/integrations/OpenCodeAdapter.ts): CLI health check, `opencode models` discovery, bounded workspace execution, output capping, and abort signals.
  - [`ClaudeCodeAdapter`](../src/integrations/ClaudeCodeAdapter.ts): `claude doctor` parsing, Sonnet/Opus model discovery, print mode non-interactive execution (`claude -p`).
  - [`OmniRouterGatewayAdapter`](../src/integrations/OmniRouterGatewayAdapter.ts): OpenAI-compatible HTTP connector (default `http://127.0.0.1:20128/v1`), honest `unavailable` reporting when offline.
  - [`CredentialStore`](../src/integrations/CredentialStore.ts): AES-256-GCM encryption with IV/tag saved to `data/credentials.enc.json`, secret masking (`sk-a...2345`), and memory decryption.
  - [`IntegrationRegistry`](../src/integrations/IntegrationRegistry.ts): Singleton coordinating adapter lifecycles, health reporting, and config persistence (`data/integration_settings.json`).
- **Model Routing & Budget Gating** ([`src/core/ModelRoutingService.ts`](../src/core/ModelRoutingService.ts)):
  - Normalized model catalog across providers with Free vs. Premium tiers.
  - Pre-execution authorization (`evaluateModelExecutionAuthorization`) enforced directly in [`OfficeEngine`](../src/core/OfficeEngine.ts).
  - Tasks never silently fall back to paid inference when caps are reached or premium models are disabled; tasks transition to `awaiting_approval` or `blocked`.
  - Employee and department model assignment overrides with live profile preservation.
- **Executive Assistant**: [`ManagerAgent`](../src/agents/ManagerAgent.ts) handles multi-turn conversation and executive commands.
- **Response Validation**: [`AvaResponseValidator`](../src/core/AvaResponseValidator.ts) sanitizes model output and blocks unauthorized active scans or private/SSRF targets.
- **Session Management**: [`ConversationManager`](../src/core/ConversationManager.ts) & [`ConversationPersistence`](../src/core/ConversationPersistence.ts) manage multi-turn history stored in `data/conversations.json`.
- **Secret Redaction**: [`SecretRedactor`](../src/core/SecretRedactor.ts) removes API keys, bearer tokens, and private keys from prompts, UI, and logs.
- **Tool Execution & Scope**: [`ToolExecutionService`](../src/core/ToolExecutionService.ts) enforces employee role permissions and checks targets against [`ScopeValidator`](../src/core/ScopeValidator.ts).
- **Quality Assurance**: [`FindingsService`](../src/core/FindingsService.ts) enforces the rule that the author cannot peer-review their own finding.

---

## 3. Graphify Knowledge Graph Integration

The repository is indexed using Graphify (v0.9.82).

- **Graph Storage**: `graphify-out/graph.json`, `graphify-out/GRAPH_REPORT.md`, `graphify-out/graph.html`.
- **Exclusions**: Defined in [`.graphifyignore`](../.graphifyignore). Strictly excludes `data/`, `workspace/`, `scratch/`, `node_modules/`, `dist/`, `.env*`.
- **Query Workflow**:
  ```bash
  # Broad question traversal
  graphify query "<question>"

  # Shortest path between components
  graphify path "<ComponentA>" "<ComponentB>"

  # Deep dive into a specific node
  graphify explain "<NodeName>"

  # Update graph after AST code edits (zero API cost)
  graphify update .
  ```

---

## 4. Preflight Checklist for Next Coding Task

Before initiating new features:
1. [ ] **Verify Clean Baseline**: Run `npm test` and `npm run build` to confirm 149 passing tests and zero TypeScript errors.
2. [ ] **Preserve User Changes**: Verify `git status` to ensure preserved user edits remain intact.
3. [ ] **Consult Graphify First**: Use `graphify query` or `graphify path` to understand cross-module relationships before modifying unfamiliar code.
4. [ ] **Read Source Code**: Do not assume the graph replaces reading source files; always inspect implementation files directly.
5. [ ] **Maintain Security Invariants**:
   - Never bypass `ScopeValidator` or `AvaResponseValidator`.
   - Never permit active security testing without explicit Boss authorization.
   - Never allow a finding author to peer-review their own finding.
   - Maintain secret redaction across all new prompts and conversation endpoints.
   - Never leak plaintext API keys from `CredentialStore`.
   - Never silently fall back to paid inference when free inference hits rate limits.
6. [ ] **Maintain Test Isolation**: Always ensure new test suites respect `PersistenceConfig` and do not mutate `data/`.
7. [ ] **Update Knowledge Graph**: After making code changes, run `graphify update .` to keep graph nodes and edges synchronized.
