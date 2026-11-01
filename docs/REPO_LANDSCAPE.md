# Open-Source Repository Landscape & Intelligence Dossier

**Research Date**: October 17, 2026  
**Investigator**: Antigravity Assistant & Engineering Team  
**Methodology**: Direct source code inspection, dependency audit, license verification, Git Smart HTTP SHA resolution, and REA (Reverse Engineer Anything) static tool integration.

---

## 1. Executive Summary & Repository Index

This dossier documents the architectural patterns, runtime lifecycles, and security controls across 13 open-source repositories evaluated for **Agent Office on the Beach**.

| # | Repository | Category | Examined Revision | Root License | Compatibility Classification |
|---|---|---|---|---|---|
| 1 | [`JuniorXcoder/hermes-virtual-office`](https://github.com/JuniorXcoder/hermes-virtual-office) | 3D Agent Office & Meeting Simulator | `1d23350d7df734b551bea52167d02aeaf23158e2` | MIT | **ADOPT PATTERN** |
| 2 | [`staffroom-ai/staffroom`](https://github.com/staffroom-ai/staffroom) | Autonomous AI Staff Office & HUD | `ed8beedec9f95157cc25b159de9d7ff7ad1dfd50` | Apache-2.0 | **ADOPT PATTERN** |
| 3 | [`OpenHands/OpenHands`](https://github.com/OpenHands/OpenHands) | Autonomous Software Developer Agent | `045290739f0af2ae4cc89d2a209c6bd930bb81ee` | MIT | **ADOPT PATTERN** |
| 4 | [`browserbase/stagehand`](https://github.com/browserbase/stagehand) | AI Web Browsing Framework on Playwright | `10418f98831285b3cddca5328c8013a94f22672a` | MIT | **ISOLATED TOOL ADAPTER** |
| 5 | [`arize-ai/phoenix`](https://github.com/arize-ai/phoenix) | AI Observability & Evaluation Platform | `c9a3087027fedff23c32b083534d0a16bcce1a25` | Elastic License 2.0 (ELv2) | **INSPIRATION ONLY / REJECT AS DEPENDENCY** |
| 6 | [`Fennec-AI/Fennec`](https://github.com/Fennec-AI/Fennec) | Autonomous AI Penetration Testing Fleet | `e56c8c1c5cbeea93b719f8001ea136c6b15c7055` | Apache-2.0 | **ADOPT PATTERN** |
| 7 | [`a16z-infra/ai-town`](https://github.com/a16z-infra/ai-town) | Multi-Agent 2D Virtual Simulation | `8e05997f2409275669c8344b84a51692e83f3f33` | MIT | **INSPIRATION ONLY** |
| 8 | [`openai/openai-agents-python`](https://github.com/openai/openai-agents-python) | Multi-Agent Orchestration & Handoffs | `9abc9182d06dbd28330af888306031269d57a175` | MIT | **INSPIRATION ONLY** |
| 9 | [`pydantic/pydantic-ai`](https://github.com/pydantic/pydantic-ai) | Type-Safe Model Framework | `ad50b9da212dd2e05b1cb4e5a53cfdde1f5e382b` | MIT | **INSPIRATION ONLY** |
| 10 | [`temporalio/temporal`](https://github.com/temporalio/temporal) | Durable Workflow Execution Engine | `48a1e5ff025e55b3d4d0f44247423d4c279ff636` | MIT | **INSPIRATION ONLY** |
| 11 | [`zeek/zeek`](https://github.com/zeek/zeek) | Network Security Monitor & Traffic Analyzer | `63f863c6a4d5cc95a724863ab31237c02eda0eac` | BSD-3-Clause | **INSPIRATION ONLY** |
| 12 | [`six2dez/reconftw`](https://github.com/six2dez/reconftw) | Automated Reconnaissance Suite | `b9807ab787880700e08f435df5c84023d16b0b6c` | GPL-3.0 (Copyleft) | **REJECT AS DEPENDENCY** |
| 13 | [`browser-use/browser-use`](https://github.com/browser-use/browser-use) | Vision & DOM Browser Agent | `ccd22fef47a1a36e0c4596fef5db73a5117b9d06` | MIT | **INSPIRATION ONLY** |

---

## 2. High-Priority Repository Dossiers

### 1. Hermes Virtual Office (`JuniorXcoder/hermes-virtual-office`)
- **Repository URL**: `https://github.com/JuniorXcoder/hermes-virtual-office`
- **Examined Revision**: `1d23350d7df734b551bea52167d02aeaf23158e2` (HEAD)
- **License**: MIT (Permissive). Verified via `LICENSE` in repository root.
- **Stack & Footprint**: Next.js 15, React 19, Three.js `^0.171.0`, Zustand `^5.0.2`, Tailwind CSS 4. Zero native C++ bindings; lightweight footprint.
- **Problem Solved**: Provides a synchronized 3D and 2D virtual office for autonomous agents, bridging task execution, agent-to-agent (A2A) dialogues, and physical avatar presentation with verification-backed evidence.
- **Key Implementation Patterns & Source References**:
  1. **Claimed vs. Proven Evidence Verdicts** ([`src/lib/hermes/evidence.ts`](file:///tmp/research/hermes-virtual-office/src/lib/hermes/evidence.ts#L1-L46)):
     - Status `done` on a board only represents a worker's unverified claim. Hermes defines `EvidenceVerdict = 'proven' | 'unproven' | 'open'`. Proof requires human-accessible evidence: execution run metadata (commit/branch/selftest), raw worker logs, or attachments.
     - Implements batch evidence evaluation (`splitEvidenceBatch`) with capped inspection batches to prevent UI stalls.
  2. **Anatomical Avatar Rigging with Waist Joint** ([`src/lib/office/avatar.ts`](file:///tmp/research/hermes-virtual-office/src/lib/office/avatar.ts#L22-L60)):
     - Features an explicit `waist` joint parented to `hips` holding the torso, chest, and arms. Rotating the waist allows an avatar to lie down or recline flat (e.g. on beach loungers) while legs remain seated, preventing the "standing torso tilted back" visual bug.
     - Held props (`held: { barbell, dumbbells, ... }`) are parented to the avatar group and dynamically anchored to hand knuckles.
  3. **Verification Markers & UI Feedback** ([`src/components/useVerificationMarks.ts`](file:///tmp/research/hermes-virtual-office/src/components/useVerificationMarks.ts)):
     - Renders visual verification badges (`proven` = green checkmark, `unproven` = warning indicator, `unchecked` = neutral) over active office workstations.
- **Security Observations**: All file and evidence parsing in `src/lib/hermes/evidence.ts` is pure and isolated from direct filesystem writes.
- **Relevance & Integration Fit**: Direct match for `Agent Office on the Beach`. Adopting the `EvidenceVerdict` pattern in [`src/core/TaskBoard.ts`](../src/core/TaskBoard.ts) and [`src/character/WorkforceStateMapper.ts`](../src/character/WorkforceStateMapper.ts) will ensure employees only display green completed halos when real output artifacts exist.

---

### 2. Staffroom (`staffroom-ai/staffroom`)
- **Repository URL**: `https://github.com/staffroom-ai/staffroom`
- **Examined Revision**: `ed8beedec9f95157cc25b159de9d7ff7ad1dfd50` (HEAD)
- **License**: Apache-2.0 (Permissive with patent grant). Verified via `LICENSE` and `NOTICE`.
- **Stack & Footprint**: TypeScript monorepo managed with Turborepo and pnpm. Server: Node.js (>=22), Better-SQLite3, WebSocket. Client: Vite, React, Playwright E2E/perf.
- **Problem Solved**: Desktop AI office runtime where named employees execute tasks, write markdown deliverables into a local `brain/` directory, and communicate over resilient WebSockets with explicit human approval gates.
- **Key Implementation Patterns & Source References**:
  1. **Resilient WebSocket Protocol with Sequence Resumption** ([`packages/web/src/protocol.ts`](file:///tmp/research/staffroom/packages/web/src/protocol.ts#L17-L140)):
     - Client `hello` message includes `protocol: 1`, `token`, and `resumeFrom: number`.
     - Every server message carries a monotonically increasing `seq: number`. When a client reconnects after network interruption, the server replays missed events from `resumeFrom`, ensuring zero loss of telemetry or task state.
  2. **Approval Decisions with Scope Matches** ([`packages/web/src/protocol.ts#L38-L45`](file:///tmp/research/staffroom/packages/web/src/protocol.ts#L38-L45)):
     - Human approvals support three states: `"approve"`, `"deny"`, and `"approve_always"` with a structured `match: Record<string, string>` criteria (e.g., matching a domain pattern or recipient).
  3. **Scope-Stamped Tool Permissions & Whitelist** ([`packages/core/src/tools/whitelist.ts`](file:///tmp/research/staffroom/packages/core/src/tools/whitelist.ts), [`scope-stamp.ts`](file:///tmp/research/staffroom/packages/core/src/tools/scope-stamp.ts)):
     - External tools must be explicitly assigned to specific agent profiles. Unassigned tools default to fail-closed, and calls without explicit scope trigger interactive approval prompts.
  4. **Brain Directory & Graph** ([`packages/core/src/brain/graph.ts`](file:///tmp/research/staffroom/packages/core/src/brain/graph.ts)):
     - All agent deliverables are plain markdown files stored in user-owned storage, with bi-directional wikilinks parsed into an in-memory knowledge graph.
- **Security Observations**: Implements strict lint checks preventing forbidden SDK imports, unredacted secrets in fixtures, and dependency cycles (`scripts/lint/`).
- **Relevance & Integration Fit**: The monotonic sequence number (`seq`) and `resumeFrom` protocol solve our client reconnection resynchronization requirement in [`src/server/ws.ts`](../src/server/ws.ts). The `approve_always` match pattern fits our [`src/core/ScopeValidator.ts`](../src/core/ScopeValidator.ts) and Boss authorization modal.

---

### 3. OpenHands (`OpenHands/OpenHands`)
- **Repository URL**: `https://github.com/OpenHands/OpenHands`
- **Examined Revision**: `045290739f0af2ae4cc89d2a209c6bd930bb81ee` (HEAD)
- **License**: MIT (Permissive). Verified via `LICENSE`.
- **Stack & Footprint**: TypeScript/Node.js frontend & ingress proxy, Python backend agent runner, Docker container sandbox, Playwright E2E suite.
- **Problem Solved**: Autonomous software engineering agent capable of cloning repositories, editing code, running builds/tests in Docker sandboxes, and interacting via web interface.
- **Key Implementation Patterns & Source References**:
  1. **Hermetic Mock-LLM Browser Test Harness** ([`playwright.mock-llm.config.ts`](file:///tmp/research/openhands/playwright.mock-llm.config.ts#L1-L60)):
     - Starts a local mock LLM server on an isolated port (`MOCK_LLM_PORT`), an ingress proxy (`INGRESS_PORT`), and serves the pre-built frontend with isolated state directories (`resolve(".tmp/mock-llm-state")`).
     - Avoids hitting paid external APIs during browser tests, ensuring 100% deterministic CI runs without exposing secrets or incurring financial cost.
  2. **Security Bind Policy Enforcement**:
     - Dedicated Playwright config ([`playwright.bind-policy.config.ts`](file:///tmp/research/openhands/playwright.bind-policy.config.ts)) validates network interface bindings, preventing unintended exposure on public IPs.
- **Security Observations**: Strict separation between the web UI ingress and containerized tool execution. State directories are aggressively purged between test runs.
- **Relevance & Integration Fit**: Directly addresses our testing and verification requirements. We can adopt this hermetic test harness architecture for our Playwright visual QA suite (`scratch/run_visual_qa.js` and `tests/phaseN_visual_refinement.test.ts`), separating mock test ports from development ports.

---

### 4. Stagehand (`browserbase/stagehand`)
- **Repository URL**: `https://github.com/browserbase/stagehand`
- **Examined Revision**: `10418f98831285b3cddca5328c8013a94f22672a` (v4.0.0)
- **License**: MIT (Permissive). Verified via `LICENSE`.
- **Stack & Footprint**: TypeScript monorepo, Playwright, Chrome DevTools Protocol (CDP), OpenTelemetry web tracing.
- **Problem Solved**: Natural language web automation for AI agents, replacing fragile CSS selectors with high-level primitives: `act()`, `extract()`, and `observe()`.
- **Key Implementation Patterns & Source References**:
  1. **Three-Primitive Automation Abstraction** ([`packages/sdk-ts/src/stagehand.ts`](file:///tmp/research/stagehand/packages/sdk-ts/src/stagehand.ts)):
     - `stagehand.observe()`: Analyzes the page DOM and visual tree, returning executable actions without mutating page state.
     - `stagehand.act()`: Executes a specific, grounded action (click, type, navigate) with automatic retry and error localization.
     - `stagehand.extract()`: Extracts structured data mapped against a Zod schema.
  2. **WebMCP Bridge** ([`packages/sdk-ts/src/webmcp.ts`](file:///tmp/research/stagehand/packages/sdk-ts/src/webmcp.ts)):
     - Translates browser page sessions into standard Model Context Protocol (MCP) tool registrations.
- **Security Observations**: Relies on external LLMs or remote Browserbase endpoints for inference. Must be constrained within approved CIDR and hostname boundaries to prevent SSRF against internal corporate services.
- **Relevance & Integration Fit**: Classified as **ISOLATED TOOL ADAPTER**. Ideal for our Security Operations specialists (`lead-marcus`, `worker-elena`) in [`src/tools/`](../src/tools/) when assigned web application reconnaissance tasks under explicit engagement scopes.

---

### 5. Phoenix (`arize-ai/phoenix`)
- **Repository URL**: `https://github.com/arize-ai/phoenix`
- **Examined Revision**: `c9a3087027fedff23c32b083534d0a16bcce1a25` (HEAD)
- **License**: **Elastic License 2.0 (ELv2)** (Non-OSI, Source-Available with commercial restrictions). Verified via `LICENSE` in repository root.
- **Stack & Footprint**: Python backend (FastAPI/SQLAlchemy), React/TypeScript frontend, OpenTelemetry trace ingestion.
- **Problem Solved**: Observability, evaluation, and latency/token tracing for LLM pipelines and multi-agent workflows.
- **Key Implementation Patterns & Source References**:
  1. **OpenTelemetry GenAI Semantic Conventions**:
     - Standardizes trace spans for model invocations (`gen_ai.system`, `gen_ai.request.model`, `gen_ai.usage.prompt_tokens`, `gen_ai.usage.completion_tokens`).
  2. **Evaluation Hallmarks & Feedback Loops**:
     - Evaluates agent outputs against grounded telemetry and context relevance.
- **Security & License Observations**:
  > [!WARNING]
  > **ELv2 License Restriction**: ELv2 explicitly forbids providing the software to third parties as a hosted or managed service. Bundling Phoenix into our application or hosting it as part of our cloud deployment is legally incompatible with commercial SaaS distribution.
- **Relevance & Integration Fit**: Classified as **INSPIRATION ONLY / REJECT AS DEPENDENCY**. We will adopt the OpenTelemetry GenAI semantic conventions internally within our [`src/core/ModelRoutingService.ts`](../src/core/ModelRoutingService.ts) and [`src/core/OfficeEngine.ts`](../src/core/OfficeEngine.ts) without taking an ELv2 runtime dependency.

---

### 6. Fennec (`Fennec-AI/Fennec`)
- **Repository URL**: `https://github.com/Fennec-AI/Fennec`
- **Examined Revision**: `e56c8c1c5cbeea93b719f8001ea136c6b15c7055` (HEAD)
- **License**: Apache-2.0 (Permissive with patent grant). Verified via `LICENSE`.
- **Stack & Footprint**: Python 3.11+, Pydantic v2, LangGraph state machine, Docker Kali execution environment, React frontend.
- **Problem Solved**: Autonomous, AI-driven penetration testing fleet that formulates attack hypotheses, runs attributable tools, and produces verified exploit deliverables.
- **Key Implementation Patterns & Source References**:
  1. **Hypothesis-Driven Pentesting State Machine** ([`src/schemas/pentester_result.py`](file:///tmp/research/Fennec/src/schemas/pentester_result.py#L28-L60)):
     - Replaces generic signature scanning with targeted hypotheses. Recon maps attack surfaces; the analyst proposes specific hypotheses; the pentester executes targeted checks.
     - Structured outcomes: `status: Literal["completed", "needs_info", "dead_end"]`.
     - Security verdicts: `verdict: Literal["critical", "high", "medium", "low", "info", "safe", "inconclusive"]`.
  2. **Reproducible Proof-of-Concept Evidence Requirement**:
     - Invariants: A finding is never shipped based on version banner guesswork. It requires verifiable proof (request payload, response snippet, or execution transcript). If a vulnerability cannot be proven, it is marked `safe` or `inconclusive`.
  3. **Attributable Tool Execution Chain** ([`src/tools/execution.py`](file:///tmp/research/Fennec/src/tools/execution.py)):
     - Logs every tool command, exit code, execution duration, and sanitized output, linking each action directly to the originating hypothesis.
- **Security Observations**: Strictly requires authorized testing against client-owned targets. Runs in local Kali container environments to isolate destructive tools from the host system.
- **Relevance & Integration Fit**: Outstanding architectural match for our cybersecurity operations. Adopting Fennec's `needs_info` (prerequisite blocked) and `verdict` taxonomy directly enhances our [`src/core/FindingsService.ts`](../src/core/FindingsService.ts) and [`src/core/EngagementService.ts`](../src/core/EngagementService.ts).

---

## 3. Secondary Reference Summaries

| Repository | License | Key Architectural Insight | Fit for Agent Office on the Beach |
|---|---|---|---|
| **AI Town** (`a16z-infra/ai-town`) | MIT | Spatial proximity conversation triggers, sprite character rendering, shared virtual world state via Convex. | **Inspiration Only**: Our 3D Three.js voxel characters and `FirstPersonBossController` already implement proximity hysteresis without requiring a Convex cloud backend. |
| **OpenAI Agents SDK** (`openai/openai-agents-python`) | MIT | Explicit agent handoffs (`transfer_to_agent`), function-calling schemas, and guardrail input/output filters. | **Inspiration Only**: Python-based. Inspires structured handoff parameters between Ava and Lead Agents in `src/agents/`. |
| **Pydantic AI** (`pydantic/pydantic-ai`) | MIT | Type-safe dependency injection, model-agnostic structured outputs, and runtime schema validation. | **Inspiration Only**: Validates our Zod/TypeScript schema approaches in `AvaResponseValidator.ts`. |
| **Temporal** (`temporalio/temporal`) | MIT | Fault-tolerant workflow orchestration with deterministic replay, durable timers, and state recovery. | **Inspiration Only**: Illustrates distributed event sourcing. Too heavy for our single-server Codespace architecture. |
| **Zeek** (`zeek/zeek`) | BSD-3-Clause | Passive network protocol parsing, session reconstruction, connection log formatting (`conn.log`, `http.log`). | **Inspiration Only**: Provides reference log schemas for our Security Operations forensics. |
| **reconFTW** (`six2dez/reconftw`) | **GPL-3.0** | Comprehensive reconnaissance pipeline chaining subfinder, amass, nmap, and httpx. | **REJECT AS DEPENDENCY**: Copyleft GPL-3.0 prohibits linking into permissive TypeScript code. Tool chaining concepts can be referenced conceptually. |
| **Browser-Use** (`browser-use/browser-use`) | MIT | Vision-guided DOM tree pruning and high-density interaction tokens for web automation. | **Inspiration Only**: Python-based Playwright wrapper. Stagehand or direct Playwright is superior for our TypeScript stack. |

---

## 4. Implementation Fit & Seam Analysis

### Seam 1: Task State Machine & Evidence Attribution
- **Current State**: [`src/core/TaskBoard.ts`](../src/core/TaskBoard.ts) tracks status transitions (`created` -> `assigned` -> `in_progress` -> `completed` / `blocked`). However, a task in `'completed'` status only indicates an agent marked it done, without requiring verifiable evidence.
- **Target Pattern (Hermes & Fennec)**:
  - Introduce `EvidenceVerdict = 'proven' | 'unproven' | 'open'` in `src/core/types.ts`.
  - A task cannot receive a `proven` verdict unless an attributable artifact, finding ID, or test execution log is linked in its `deliverable` metadata.
  - [`src/character/WorkforceStateMapper.ts`](../src/character/WorkforceStateMapper.ts) reflects this visually: green halo (`✓ COMPLETED (PROVEN)`) vs amber badge (`⚠️ COMPLETED (UNVERIFIED)`).

### Seam 2: WebSocket Streaming & Reconnection Resilience
- **Current State**: [`src/server/ws.ts`](../src/server/ws.ts) broadcasts raw event payloads over `/ws`. If a network interruption occurs, the client falls back to periodic HTTP polling (`/api/company/state`), but loses the sequential history of events that fired during disconnection.
- **Target Pattern (Staffroom)**:
  - Add monotonic sequence number (`seq: number`) to every server broadcast.
  - Implement client handshake `{ type: "hello", resumeFrom: seq }`.
  - Server maintains a circular replay buffer (last 200 events) and replays missed events upon reconnection before resuming live streams.

### Seam 3: Hermetic Test Sandboxing
- **Current State**: Tests use `AGENT_DATA_DIR` tmpdir isolation. Playwright visual tests run against the main dev server on port 3000.
- **Target Pattern (OpenHands)**:
  - Configure isolated mock server ports for CI browser tests (`MOCK_LLM_PORT`), decoupling automated visual test runs from live developer servers.

