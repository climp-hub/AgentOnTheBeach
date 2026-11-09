# Open-Source Adoption Plan & Candidate Register

This document establishes the controlled, evidence-based process for discovering, analyzing, and adopting open-source software within **Agent Office on the Beach**. All evaluations combine **Graphify** (internal architecture mapping), **GitHub & Maintainer Sources** (discovery), and **REA (Reverse Engineer Anything)** (static analysis, dependency inspection, and target behavior verification).

For the exhaustive repository intelligence dossiers, examined revisions, and source references, consult [`docs/REPO_LANDSCAPE.md`](./REPO_LANDSCAPE.md).

---

## 1. Governance & Adoption Principles

1. **Evidence-Based Grounding**: Popularity, GitHub stars, or download statistics do not constitute evidence of production fitness. Decisions must be backed by source inspection, license compliance verification, dependency tree evaluation, and measured runtime footprints.
2. **Preservation of Invariants**: External dependencies or patterns must never compromise existing security boundaries:
   - Server-Side Request Forgery (SSRF) and DNS rebinding protections in [`src/core/ScopeValidator.ts`](../src/core/ScopeValidator.ts).
   - Model output interception and active testing authorization barriers in [`src/core/AvaResponseValidator.ts`](../src/core/AvaResponseValidator.ts).
   - AES-256-GCM fail-closed credential isolation in [`src/integrations/CredentialStore.ts`](../src/integrations/CredentialStore.ts).
   - Independent QA peer-review constraints (author != reviewer) in [`src/core/FindingsService.ts`](../src/core/FindingsService.ts).
   - Real-world Indian Standard Time (IST) scheduler and test data sandbox isolation ([`src/core/PersistenceConfig.ts`](../src/core/PersistenceConfig.ts)).
3. **No Unbounded Runtime Bloat**: Tools required only for development (e.g., REA, Playwright) remain dev-only or external MCP servers and are never bundled into the production runtime container.
4. **Strict License Compliance**: Every candidate is evaluated against permissive vs. copyleft obligations. Reciprocal licenses (GPL, AGPL) and non-commercial or restrictive licenses (ELv2) are prohibited from production runtime linkage.
5. **No Blind Code Ingestion**: Patterns are adapted into our native TypeScript codebase; external repositories are not cloned into production source trees.

### Status Classification Taxonomy
- `ADOPT PATTERN`: Architectural pattern selected for native TypeScript adoption into our codebase.
- `ISOLATED TOOL ADAPTER`: Standalone tool wrapped within explicit scope boundaries in `src/tools/`.
- `INSPIRATION ONLY`: Architectural reference only; no direct code linkage or dependency.
- `APPROVED`: Passed architectural and license review; approved for phased implementation.
- `INTEGRATED`: Integrated and verified in the codebase with passing regression tests.
- `UNDER_REVIEW`: Architectural inspection, REA analysis, license review, and Graphify mapping in progress.
- `REJECT / DEFER`: Formally rejected or deferred due to license risks, heavy runtime footprint, or architectural mismatch.

---

## 2. REA Developer Tooling Integration Status

The official `morluto/rea` project (`rea-agents@6.5.0`, MIT License) has been integrated into the developer environment across all three active coding agents in this Codespace:

| Agent Client | Configuration File | Status | Diagnostic Verification |
|---|---|---|---|
| **Antigravity (IDE)** | `/home/codespace/.gemini/config/mcp_config.json` | `INTEGRATED` | MCP doctor passed 5/5 checks; 207 tools and 6 prompts observed. |
| **OpenCode** | `/home/codespace/.config/opencode/opencode.jsonc` | `INTEGRATED` | `opencode mcp list` reports `✓ rea connected (npx -y rea-agents@6.5.0 mcp)`. |
| **Claude Code** | `/home/codespace/.claude.json` | `INTEGRATED` | `claude mcp list` reports `rea: npx -y rea-agents@6.5.0 mcp - ✔ Connected`. |
| **Agent Skills** | `~/.gemini/config/skills/`, `~/.claude/skills/`, `~/.agents/skills/` | `INTEGRATED` | Bundled `reverse-engineer-anything` skill and references installed in all 3 roots. |

Pre-existing configurations and backup files (`*.pre_rea.bak`, `*.rea.backup`) have been created and preserved.

---

## 3. Master Candidate Register & Decision Table

| Candidate ID | Repository / Package | Examined Revision / Version | License | Domain / Role | Status / Classification | Recommendation & Action Plan |
|---|---|---|---|---|---|---|
| **R-1** | [`JuniorXcoder/hermes-virtual-office`](https://github.com/JuniorXcoder/hermes-virtual-office) | `1d23350d7df734b551bea52167d02aeaf23158e2` | MIT | 3D Office & Task Evidence | `INTEGRATED` | Adopted `EvidenceVerdict` ('proven', 'unproven', 'open') and substantive evidence verification in Phase P. |
| **R-2** | [`staffroom-ai/staffroom`](https://github.com/staffroom-ai/staffroom) | `ed8beedec9f95157cc25b159de9d7ff7ad1dfd50` | Apache-2.0 | Staff HUD & Resilient WS | `INTEGRATED` | Adopted monotonic `seq`, server `epoch`, and `resumeFrom` reconnection handshake for `/ws` in Phase P. |
| **R-3** | [`OpenHands/OpenHands`](https://github.com/OpenHands/OpenHands) | `045290739f0af2ae4cc89d2a209c6bd930bb81ee` | MIT | Autonomous Developer Agent | `ADOPT PATTERN` | Adopt hermetic mock-LLM server test harness for browser QA and CI tests. |
| **R-4** | [`browserbase/stagehand`](https://github.com/browserbase/stagehand) | `10418f98831285b3cddca5328c8013a94f22672a` | MIT | Web Automation Primitives | `ISOLATED TOOL ADAPTER` | Adopt `act`/`extract`/`observe` pattern for SecOps web recon tool adapter. |
| **R-5** | [`arize-ai/phoenix`](https://github.com/arize-ai/phoenix) | `c9a3087027fedff23c32b083534d0a16bcce1a25` | ELv2 (Non-OSI) | Observability & Tracing | `REJECT AS DEPENDENCY` | Reject ELv2 dependency; adopt OpenTelemetry GenAI semantic conventions in native code. |
| **R-6** | [`Fennec-AI/Fennec`](https://github.com/Fennec-AI/Fennec) | `e56c8c1c5cbeea93b719f8001ea136c6b15c7055` | Apache-2.0 | Autonomous Pentest Fleet | `INTEGRATED` | Adopted hypothesis lifecycle (`formulated`, `testing`, `needs_info`, `safe`, `confirmed`) in Phase P. |
| **R-7** | [`a16z-infra/ai-town`](https://github.com/a16z-infra/ai-town) | `8e05997f2409275669c8344b84a51692e83f3f33` | MIT | 2D Multi-Agent Simulation | `INSPIRATION ONLY` | Reference for proximity triggers; our 3D Three.js system is already operational. |
| **R-8** | [`openai/openai-agents-python`](https://github.com/openai/openai-agents-python) | `9abc9182d06dbd28330af888306031269d57a175` | MIT | Multi-Agent Orchestration | `INSPIRATION ONLY` | Reference for handoff schemas; our Lead-Agent DAG is already operational in TypeScript. |
| **R-9** | [`pydantic/pydantic-ai`](https://github.com/pydantic/pydantic-ai) | `ad50b9da212dd2e05b1cb4e5a53cfdde1f5e382b` | MIT | Type-Safe Model Framework | `INSPIRATION ONLY` | Reference for structured output schemas; our `AvaResponseValidator` uses Zod/TS. |
| **R-10** | [`temporalio/temporal`](https://github.com/temporalio/temporal) | `48a1e5ff025e55b3d4d0f44247423d4c279ff636` | MIT | Durable Workflow Orchestration | `INSPIRATION ONLY` | Reference for replay log architecture; too heavy for single-process Codespace deployment. |
| **R-11** | [`zeek/zeek`](https://github.com/zeek/zeek) | `63f863c6a4d5cc95a724863ab31237c02eda0eac` | BSD-3-Clause | Network Security Monitor | `INSPIRATION ONLY` | Reference log format schema (`conn.log`, `http.log`) for SecOps telemetry. |
| **R-12** | [`six2dez/reconftw`](https://github.com/six2dez/reconftw) | `b9807ab787880700e08f435df5c84023d16b0b6c` | GPL-3.0 (Copyleft) | Automated Recon Suite | `REJECT AS DEPENDENCY` | Reject due to reciprocal GPL-3.0; reference tool orchestration concept only. |
| **R-13** | [`browser-use/browser-use`](https://github.com/browser-use/browser-use) | `ccd22fef47a1a36e0c4596fef5db73a5117b9d06` | MIT | Vision/DOM Browser Agent | `INSPIRATION ONLY` | Reference for DOM pruning; Stagehand/Playwright matches our TypeScript stack better. |
| **A-1** | [`three-mesh-bvh`](https://github.com/gkjohnson/three-mesh-bvh) | `0.9.16` | MIT | Spatial BVH Acceleration | `APPROVED` | Adopt for accurate mesh collisions and Raycasting performance in Boss Mode. |
| **A-2** | [`three-pathfinding`](https://github.com/donmccurdy/three-pathfinding) | `1.3.0` | MIT | NavMesh A* Pathfinding | `UNDER_REVIEW` | Defer until complex boardwalk obstacles require NavMesh graph generation. |
| **B-1** | [`@ricky0123/vad-web`](https://github.com/ricky0123/vad) | `0.0.31` | ISC / MIT | Client-Side WebAssembly VAD | `APPROVED` | Adopt for local speech boundary detection in `#manager-voice-overlay`. |
| **B-2** | [`recordrtc`](https://github.com/muaz-khan/RecordRTC) | `5.6.2` | MIT | Cross-Browser Audio Capture | `UNDER_REVIEW` | Defer until raw audio streaming or Whisper endpoints are introduced. |
| **C-1** | [`pixelmatch`](https://github.com/mapbox/pixelmatch) | `8.0.0` | ISC | 0-Dependency Image Diffing | `APPROVED` | Adopt for automated visual regression assertions in headless Playwright tests. |
| **C-2** | [`playwright`](https://github.com/microsoft/playwright) | `1.64.1` | Apache-2.0 | Headless Browser Automation | `INTEGRATED` (Dev) | Retained as developer verification harness for visual acceptance. |
| **D-1** | [`lowdb`](https://github.com/typicode/lowdb) | `7.0.1` | MIT | Atomic JSON Database | `UNDER_REVIEW` | Candidate for atomic file writes in `src/core/` persistence classes. |
| **D-2** | [`better-sqlite3`](https://github.com/WiseLibs/better-sqlite3) | `13.0.3` | MIT | Native C++ SQLite Binding | `REJECTED` (Cloud Run) | Native C++ compilation and file locking incompatible with serverless Cloud Run. |
| **E-1** | [`rea-agents`](https://github.com/morluto/rea) | `6.5.0` | MIT | MCP Reverse-Engineering | `INTEGRATED` (Dev) | Integrated across Antigravity, OpenCode, and Claude Code environments. |
| **E-2** | [`pcap-parser`](https://github.com/nearinfinity/node-pcap-parser) | `0.2.1` | MIT | Pure JS Streaming PCAP Parser | `UNDER_REVIEW` | Candidate for SecOps offline packet capture analysis tool. |
| **S-1** | [`yc-software/minecraft-agent-harness`](https://github.com/yc-software/minecraft-agent-harness) | `775d558689f5e4eaa0f1d0d7a320035190b1fce6` | MIT | Agent Runtime & Harness | `ADOPT PATTERN` | Adopt persistent agent session directories, continuous execution loop, per-agent Docker sandboxes, and shared work plans. |
| **S-2** | [`Leonxlnx/taste-skill`](https://github.com/Leonxlnx/taste-skill) | `HEAD` | MIT | Frontend Design Intelligence | `APPROVED` | Adopt anti-slop frontend art direction, real product assets, and token discipline for UI/UX Designer role. |
| **S-3** | [`vercel-labs/agent-skills`](https://github.com/vercel-labs/agent-skills) | `HEAD` | Apache-2.0 | Web Design & A11y Guidelines | `APPROVED` | Adopt automated web interface & accessibility evaluation with terse `file:line` reporting for QA Lead. |
| **S-4** | [`VoltAgent/awesome-design-md`](https://github.com/VoltAgent/awesome-design-md) | `HEAD` | MIT | Design System Declarations | `INTEGRATED` | Established project-owned root `DESIGN.md` defining our 4 themes, tokens, spacing, and 3D visual invariants. |
| **S-5** | [`nextlevelbuilder/ui-ux-pro-max-skill`](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) | `HEAD` | MIT | Offline Design Search Engine | `APPROVED` | Adopt local offline BM25 search (`search.py`) over 79+ UI styles and 119+ UX rules without external API calls. |
| **S-6** | [`morluto/rea`](https://github.com/morluto/rea) | `6.5.0` | MIT | Reverse-Engineering MCP | `INTEGRATED` (Specialist) | Retained as isolated research capability for Research Lead; decoupled from core enterprise runtime. |
| **S-7** | [`pbakaus/impeccable`](https://github.com/pbakaus/impeccable) | `HEAD` | MIT | Design Heuristics & System | `INTEGRATED` | Established project-owned root `PRODUCT.md` and P0-P3 design critique rules for code reviews. |
| **S-8** | [`dietrichgebert/ponytail`](https://github.com/dietrichgebert/ponytail) | `HEAD` | MIT | Engineering Discipline & YAGNI | `APPROVED` | Codified "lazy senior dev" standard: minimal-diff implementation, utility reuse, test coupling, and risk disclosures. |
| **S-9** | [`nutlope/hallmark`](https://github.com/nutlope/hallmark) | `HEAD` | MIT | Visual Floor & Redesign Audit | `APPROVED` | Adopt "The Floor" constraints (CSS safety, design tokens) and behavior-preserving redesign audits for QA Lead. |
| **S-10** | [`blader/humanizer`](https://github.com/blader/humanizer) | `HEAD` | MIT | Natural Report Prose | `APPROVED (CONSTRAINED)` | Adopt for executive summaries and public reports; strictly prohibited from modifying code, logs, or forensic evidence. |

---

## 4. Key Architectural Insights & Integration Seams

### Seam 1: Task State Machine & Evidence Attribution (Hermes & Fennec)
- **Current State**: [`src/core/TaskBoard.ts`](../src/core/TaskBoard.ts) transitions tasks through `created` -> `assigned` -> `in_progress` -> `completed` / `blocked`. A task marked `completed` currently reflects only an agent's unverified assertion without requiring attributable deliverables.
- **Pattern Adapted**: From Hermes Virtual Office (`src/lib/hermes/evidence.ts`) and Fennec (`src/schemas/pentester_result.py`).
  - Introduce `EvidenceVerdict = 'proven' | 'unproven' | 'open'`.
  - A task cannot receive a `proven` verdict unless an attributable artifact, finding ID, or test execution log is linked in its `deliverable` metadata.
  - [`src/character/WorkforceStateMapper.ts`](../src/character/WorkforceStateMapper.ts) reflects this visually: green halo (`✓ COMPLETED (PROVEN)`) vs amber badge (`⚠️ COMPLETED (UNVERIFIED)`).

### Seam 2: WebSocket Streaming & Reconnection Resilience (Staffroom)
- **Current State**: [`src/server/ws.ts`](../src/server/ws.ts) broadcasts raw event payloads over `/ws`. If a network interruption occurs, the client falls back to periodic HTTP polling (`/api/company/state`), but misses intermediate transient events that occurred during disconnection.
- **Pattern Adapted**: From Staffroom (`packages/web/src/protocol.ts`).
  - Add monotonic sequence number (`seq: number`) to every server broadcast.
  - Implement client handshake `{ type: "hello", resumeFrom: seq }`.
  - Server maintains a circular replay buffer (last 200 events) and replays missed events upon reconnection before resuming live streams.

### Seam 3: Hermetic Test Sandboxing (OpenHands)
- **Current State**: Automated visual acceptance tests run against the primary server port.
- **Pattern Adapted**: From OpenHands (`playwright.mock-llm.config.ts`).
  - Configure isolated mock server ports for CI browser tests (`MOCK_LLM_PORT`), decoupling automated visual test runs from live developer servers.

---

## 5. Selected Implementation-Spike Proposals (Phase P Candidate Spikes)

To ensure controlled engineering progress without architectural disruption, we have selected **two high-impact implementation spikes** for the next development phase (Phase P).

```mermaid
flowchart TD
    subgraph Current_Phase["Phase O.1 (Verified Baseline)"]
        O1["Repository Intelligence Dossier (13 Repos)"]
        O2["Master Candidate Register"]
        O3["Spike Specifications 1 & 2"]
    end

    subgraph Spike_1["Spike 1: Proven Evidence & WS Resumption"]
        S1A["EvidenceVerdict ('proven' | 'unproven')<br/>Hermes Virtual Office Pattern"]
        S1B["Monotonic Seq & Reconnect Replay<br/>Staffroom Protocol Pattern"]
        S1C["Workforce Visual Indicator<br/>(Emerald Halo vs Amber Badge)"]
    end

    subgraph Spike_2["Spike 2: Hypothesis-Driven SecOps Pipeline"]
        S2A["Hypothesis State Machine<br/>(formulated -> testing -> needs_info)<br/>Fennec Fleet Pattern"]
        S2B["Attributable Finding Verdicts<br/>(critical, high, ..., safe, inconclusive)"]
        S2C["Independent QA Verification<br/>(Author != Reviewer Invariant)"]
    end

    Current_Phase --> Spike_1
    Current_Phase --> Spike_2
```

---

### Implementation Spike 1: Proven Evidence Verification & Reconnection Sequence Telemetry

#### 1. Context & Motivating Gap
- In the current office workflow, an agent claiming a task is done marks it `'completed'`. However, in enterprise and security environments, self-reported task completion is insufficient: deliverables must be backed by verifiable evidence (execution logs, finding records, or generated files).
- When clients disconnect from the `/ws` stream (due to sleep, network switch, or browser tab suspension), intermediate telemetry events are dropped. Although the client can poll `/api/company/state`, the temporal sequence of events is lost.

#### 2. Adapted Open-Source Patterns
- **Evidence Verification Model**: Adapted from [`JuniorXcoder/hermes-virtual-office`](https://github.com/JuniorXcoder/hermes-virtual-office) (`src/lib/hermes/evidence.ts`). Defines three explicit evidence states: `'proven'`, `'unproven'`, and `'open'`.
- **Monotonic Resumption Protocol**: Adapted from [`staffroom-ai/staffroom`](https://github.com/staffroom-ai/staffroom) (`packages/web/src/protocol.ts`). Client sends `{ type: 'hello', resumeFrom: number }`; server tracks monotonically increasing `seq` on all broadcasts and replays unacknowledged events from an in-memory ring buffer.

#### 3. Touchpoints & Target Files
- [`src/core/types.ts`](../src/core/types.ts):
  - Add `EvidenceVerdict = 'proven' | 'unproven' | 'open'`.
  - Extend `Task` interface with optional `evidence?: { verdict: EvidenceVerdict; proofSummary?: string; artifactPath?: string; verifiedAt?: string }`.
  - Extend `TelemetryEvent` interface with `seq: number`.
- [`src/core/TaskBoard.ts`](../src/core/TaskBoard.ts):
  - Update `completeTask(taskId, deliverable, options)`: Inspect `deliverable`. If deliverable is absent or lacks verifiable payload/artifact, default `verdict` to `'unproven'`. Only set `'proven'` when verified evidence is supplied.
- [`src/character/WorkforceStateMapper.ts`](../src/character/WorkforceStateMapper.ts):
  - Differentiate completed states: render emerald halo (`✓ PROVEN`) for proven deliverables, and amber warning badge (`⚠️ UNVERIFIED CLAIM`) for tasks completed without proof.
- [`src/server/ws.ts`](../src/server/ws.ts):
  - Maintain atomic `globalSeq: number` counter.
  - Maintain circular buffer of the last 200 events (`eventReplayBuffer: TelemetryEvent[]`).
  - On incoming `{ type: 'hello', resumeFrom: seq }`, replay events where `event.seq > resumeFrom`.
- [`public/index.html`](../public/index.html):
  - Store `lastProcessedSeq: number`. Send `resumeFrom: lastProcessedSeq` on WebSocket reconnection.

#### 4. Concrete Schema Changes (Draft)
```typescript
// Proposed addition to src/core/types.ts
export type EvidenceVerdict = 'proven' | 'unproven' | 'open';

export interface TaskEvidence {
  verdict: EvidenceVerdict;
  proofSummary?: string;
  artifactPath?: string;
  findingIds?: string[];
  executionId?: string;
  verifiedAt: string;
}

export interface Task {
  // ... existing fields ...
  evidence?: TaskEvidence;
}

export interface TelemetryEvent {
  // ... existing fields ...
  seq: number;
}
```

#### 5. Acceptance Criteria
1. Submitting a task deliverable with valid metadata sets `evidence.verdict = 'proven'` in `data/tasks.json`.
2. Completing a task without deliverables or proof defaults to `evidence.verdict = 'unproven'`.
3. `WorkforceStateMapper.computeVisualState()` emits distinct visual status indicators for `'proven'` vs `'unproven'`.
4. WebSocket broadcasts carry strictly incrementing integer `seq` values.
5. Simulating a 5-second disconnect and sending `{ type: 'hello', resumeFrom: N }` causes the server to replay missed events in exact sequential order.
6. Existing 18 test suites continue to pass with 0 regressions.

#### 6. Regression Testing & Rollback Strategy
- **Regression Suite**: Add `tests/spike1_evidence_resumption.test.ts` testing task evidence assignment and sequence number replay.
- **Rollback Safety**: The `evidence` field is optional on `Task`; if rolled back, existing task loading ignores the field with zero schema corruption. The `seq` property on WebSocket messages is additive and backwards-compatible with clients ignoring it.

#### 7. Security Invariant Review
- **Scope & Model Gating**: Unchanged. `ScopeValidator` and `AvaResponseValidator` remain strictly authoritative.
- **Data Protection**: Replay buffer holds sanitized telemetry only; secret redaction via `SecretRedactor` continues to scrub all payloads before broadcast.

---

### Implementation Spike 2: Hypothesis-Driven Security Assessment Pipeline

#### 1. Context & Motivating Gap
- In the current security operations workflow (`EngagementService`, `FindingsService`, `ToolExecutionService`), agents execute tools directly and record findings. However, real-world penetration testing is hypothesis-driven: an analyst develops an attack hypothesis (e.g. "CVE-2024-XXXX on target admin interface"), attempts validation, and either proves it, encounters a prerequisite blocker (`needs_info`), or disproves it (`dead_end`).
- Without this lifecycle, negative results (e.g. "target is not vulnerable") are discarded rather than preserved as valuable audit evidence.

#### 2. Adapted Open-Source Patterns
- **Hypothesis State Machine & Verdicts**: Adapted from [`Fennec-AI/Fennec`](https://github.com/Fennec-AI/Fennec) (`src/schemas/pentester_result.py`).
  - Structured hypothesis states: `'formulated' | 'testing' | 'completed' | 'needs_info' | 'dead_end'`.
  - Rigorous vulnerability verdicts: `'critical' | 'high' | 'medium' | 'low' | 'info' | 'safe' | 'inconclusive'`.
- **Proof-of-Concept Attributable Linkage**: Adapted from Fennec's `src/tools/execution.py`. Every tool invocation record (`ToolExecutionResult`) links back to the originating hypothesis ID, ensuring 100% attributable evidence chains.

#### 3. Touchpoints & Target Files
- [`src/core/types.ts`](../src/core/types.ts):
  - Add `HypothesisState = 'formulated' | 'testing' | 'completed' | 'needs_info' | 'dead_end'`.
  - Add `FindingVerdict = 'critical' | 'high' | 'medium' | 'low' | 'info' | 'safe' | 'inconclusive'`.
  - Define `SecurityHypothesis` interface.
- [`src/core/EngagementService.ts`](../src/core/EngagementService.ts):
  - Add methods `createHypothesis(engagementId, hypothesis)` and `updateHypothesis(hypothesisId, update)`.
  - Track hypotheses within engagement persistence.
- [`src/core/FindingsService.ts`](../src/core/FindingsService.ts):
  - Link findings to a valid `hypothesisId`.
  - Enforce reproducible proof payload requirement for verdicts above `'info'`.
  - Preserve the non-negotiable invariant: `finding.author !== reviewer` (author cannot peer-review their own finding).
- [`src/core/ToolExecutionService.ts`](../src/core/ToolExecutionService.ts):
  - Accept optional `hypothesisId` in execution parameters; include `hypothesisId` in the generated `ToolExecutionResult`.

#### 4. Concrete Schema Changes (Draft)
```typescript
// Proposed addition to src/core/types.ts
export type HypothesisState = 'formulated' | 'testing' | 'completed' | 'needs_info' | 'dead_end';
export type FindingVerdict = 'critical' | 'high' | 'medium' | 'low' | 'info' | 'safe' | 'inconclusive';

export interface SecurityHypothesis {
  id: string;
  engagementId: string;
  title: string;
  description: string;
  target: string;
  state: HypothesisState;
  blockerReason?: string; // populates when state === 'needs_info'
  verdict?: FindingVerdict;
  executionIds: string[];
  findingId?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}
```

#### 5. Acceptance Criteria
1. Creating an engagement hypothesis records state as `'formulated'`.
2. When a tool run encounters a missing prerequisite (e.g. unauthenticated API endpoint), status transitions to `'needs_info'` with documented `blockerReason`.
3. When a security finding is submitted, `FindingsService` verifies that the referenced `hypothesisId` exists and includes reproducible proof.
4. Independent QA invariant remains strictly enforced: an author cannot approve or peer-review their own finding.
5. If testing confirms the absence of a vulnerability, the hypothesis cleanly transitions to `'completed'` with `verdict: 'safe'` and no alert findings generated.
6. Existing 18 test suites continue to pass with 0 regressions.

#### 6. Regression Testing & Rollback Strategy
- **Regression Suite**: Add `tests/spike2_security_hypotheses.test.ts` testing hypothesis creation, state transitions, tool attribution, and finding linking.
- **Rollback Safety**: Hypotheses are isolated records in engagement metadata. Existing `Finding` and `ToolExecutionResult` interfaces treat `hypothesisId` as optional, ensuring complete backwards compatibility if disabled.

#### 7. Security Invariant Review
- **Scope Validation**: Target addresses in hypotheses must still pass `ScopeValidator.validateScope()` before any tool execution is triggered.
- **Active Testing Approvals**: Active mode hypotheses require Boss authorization as enforced in Phase C.
- **Fail-Closed Integrity**: A finding cannot be marked accepted or verified without independent peer-review sign-off.

---

## 6. Phased Adoption Roadmap

```mermaid
flowchart TD
    subgraph Phase_O["Phase O & O.1 (Repository Intelligence & Planning)"]
        O1["REA v6.5.0 Integration & Diagnostics<br/>(Antigravity, OpenCode, Claude Code)"]
        O2["13 Repositories Evaluated with Exact SHAs"]
        O3["Detailed Dossier (docs/REPO_LANDSCAPE.md)"]
        O4["Standardized Adoption Workflow in Rules"]
    end

    subgraph Phase_P["Phase P (Completed — Workflow Intelligence)"]
        P1["Spike 1: Proven Evidence & WS Resumption<br/>(Hermes & Staffroom Patterns) ✅"]
        P2["Spike 2: Hypothesis-Driven SecOps Pipeline<br/>(Fennec Pattern) ✅"]
        P3["19 Test Suites Passing (172 Tests) ✅"]
        P4["Strict Design Freeze Maintained ✅"]
    end

    subgraph Future_Phases["Future Architectural Milestones"]
        F1["three-mesh-bvh (A-1)<br/>Accurate Voxel Mesh Collisions"]
        F2["@ricky0123/vad-web (B-1)<br/>Client-Side WebAssembly VAD"]
        F3["pixelmatch (C-1)<br/>Automated Visual Regression Testing"]
        F4["pcap-parser (E-2)<br/>Forensic Packet Capture Tool"]
        F5["Stagehand WebMCP Tool Adapter (R-4)"]
        F6["Cloud Persistence Layer<br/>(PostgreSQL / Cloud Run Mounts)"]
    end

    Phase_O --> Phase_P
    Phase_P --> Future_Phases
```

### Completed Engineering Milestones (Phase P)
1. **Executed Spike 1 (Proven Evidence & WS Resumption)**: Implemented `EvidenceVerdict` in `TaskBoard`, substantive proof validation, on-disk artifact check, reviewer independence, and monotonic sequence recovery with circular buffer in `/ws`.
2. **Executed Spike 2 (Hypothesis-Driven SecOps Pipeline)**: Implemented `SecurityHypothesis` and evidence attribution in `EngagementService` and `FindingsService` with PoC enforcement and scope verification.
3. **Preserved Strict Design Freeze**: Kept Three.js scene, beach environment, voxel models, lighting, camera defaults, and layout intact while cleanly reflecting evidence status on the 3D taskboard and employee inspector.

### Next Immediate Engineering Priorities
1. **Accurate Mesh Collisions (`three-mesh-bvh`)**: Replace flat-box obstacle collision checks with BVH accelerated raycasting in `FirstPersonBossController` to allow stair climbing and organic beach terrain walking.
2. **Client-Side VAD (`@ricky0123/vad-web`)**: Implement WebAssembly voice activity detection in `#manager-voice-overlay` to make Ava voice conversations seamless without browser-specific SpeechRecognition stalls.
3. **Automated Visual Regression (`pixelmatch`)**: Wire `pixelmatch` into the test suite to continuously compare newly rendered screenshots against verified Phase N.1 baseline images.
