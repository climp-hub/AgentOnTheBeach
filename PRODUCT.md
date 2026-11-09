# PRODUCT.md — Agent Office on the Beach

> **Autonomous Cybersecurity Enterprise Simulation & Collaborative 3D Workplace**

---

## 1. Executive Summary & Vision

**Agent Office on the Beach** is a production-grade, local-first autonomous cybersecurity firm operating in a persistent, interactive 3D tropical beach environment. The system models an executive leadership hierarchy (led by CEO Ava Stone), departmental leads, and specialized worker agents executing real cybersecurity assessments, code reviews, and technical investigations.

Human leadership ("The Boss") directs the company through natural language directives, structured proposals, first-person visual presence, or real-time voice discussions. The firm operates with strict data isolation, zero-leak credential vaulting, deterministic routine scheduling (aligned with Indian Standard Time), and defensible evidence attribution.

---

## 2. Target Users & Personas

| Persona | Role & Objectives | Interaction Surfaces |
|---|---|---|
| **Human Boss (`boss-user`)** | Executive sponsor, strategic director, ultimate authorization authority. Issues engagements, approves hires, authorizes active penetration testing, and walks the office floor. | First-Person Boss Mode, Executive HUD, Command Palette (`⌘K`), `#proposals-modal`, Ava 3D Dialogue. |
| **Ava Stone (`mgr-ava`)** | Autonomous CEO & General Manager. Triages Boss requests, synthesizes operational telemetry, coordinates department leads, and safeguards company invariants. | Three.js Executive Deck, `#manager-voice-overlay`, Daily Telemetry Stream, REST `/api/assistant`. |
| **Department Leads** | Operational planners (Engineering Lead, SecOps Lead, Research Lead, QA Lead). Decompose engagements into dependency DAGs and assign specialists. | 3D Department Zones, Meeting Rooms (`War Room`, `Boardroom`), `#tasks-modal`. |
| **Specialist Workers** | Autonomous executing agents (VAPT Specialist, Backend Systems Specialist, Forensic Analyst, AI Evaluator, Reviewer). | Dedicated hardwood workstations, CLI tool execution sandboxes, live code reviews. |

---

## 3. Core Functional Pillars

### 3.1 Autonomous Company Operations & Governance
- **Data-Driven OrgChart**: Hierarchical department structuring (`Executive`, `SecOps`, `Engineering`, `Research`, `QA`, `ITOps`) with persistent vital signs (energy, stress, routine state).
- **Two-Step Authorization Gate**: Sensitive operations (active penetration testing against CIDR blocks, hiring new headcount, Tier-4 autonomous self-updates) strictly require signed executive grants or Human Boss confirmation.
- **Independent QA Constraint**: Finding authors can never peer-review or approve their own deliverables (`author !== reviewer`), guaranteeing objective audit integrity.

### 3.2 Real Tool Execution & Evidence Attribution
- **Hermetic Tool Execution**: Specialized cybersecurity and engineering tools execute within isolated, capability-dropped sandboxes with network controls.
- **Evidence Verification Model**: Tasks require substantive deliverables (real artifacts, verified finding IDs, or tool execution digests) transitioning through `open` -> `unproven` -> `proven`.
- **SSRF & DNS Rebinding Defenses**: Rigid loopback, cloud metadata (`169.254.169.254`), private CIDR blocking, and manual redirect validation in `ScopeValidator`.

### 3.3 3D Spatial Workplace & First-Person Experience
- **Interactive Three.js Beach Office**: Hardwood main deck, sandy shores, tiki bar, volleyball court, and 6 dedicated meeting rooms.
- **Kinematic Voxel Characters**: Procedurally generated block avatars with explicit joint pivots, dynamic walk frequencies matching horizontal velocity (zero foot-sliding), and natural office postures.
- **Physical Seating Invariant**: Seated agents have hips physically aligned to chair cushions ($y = 0.52\text{m}$ relative to base) facing their monitors, remaining stationary while working.
- **Boss First-Person Controller**: WASD and mouse-look navigation with spatial collision bounds, eye height ($1.55\text{m}$), and head-mesh clipping suppression.

### 3.4 Multi-Provider AI Connectivity & Privacy
- **Local & Cloud Intelligence**: Native support for Google Antigravity (`agy`), Anthropic Claude Code, OpenCode CLI, and local loopback routers.
- **Privacy-First Credentials**: AES-256-GCM encrypted credential vault with zero plaintext storage in git-tracked databases and automated secret redaction.

---

## 4. Product Boundaries & Non-Goals

1. **Not a Generic Chatbot**: Agents do not provide conversational small-talk without grounded operational context. All responses link directly to verifiable tasks, findings, or company state.
2. **Not a Minecraft Clone**: While drawing architectural inspiration from spatial agent harnesses, the visual environment is a tailored Three.js beach office and is never replaced by voxel voxelization engines or external game clients.
3. **No Unbounded Internet Access**: Agent tool execution is gated by explicit engagement scopes. Unauthorized outbound network scans or port probing are blocked by fail-closed security validators.
4. **No Destructive Autonomous Modifications**: Self-improvement proposals and learning engines cannot overwrite core security boundaries or bypass independent review constraints.

---

## 5. Success Metrics & Quality Standards

- **Task Defensibility**: 100% of tasks marked `completed` must contain verifiable deliverables verified by an independent reviewer.
- **Rendering & Interaction Performance**: Stable 60 FPS Three.js rendering loop with frame-rate-independent physics accumulator ($60\text{Hz}$) across desktop and laptop viewports.
- **Test Integrity**: 100% test pass rate across all regression suites with hermetic test data isolation.
- **Zero Secret Leaks**: Zero plaintext API keys or OAuth tokens stored in `data/` or emitted in client telemetry.

