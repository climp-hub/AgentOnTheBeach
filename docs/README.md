# Agent Office on the Beach — Engineering Documentation

Welcome to the technical documentation for **Agent Office on the Beach**, an autonomous cybersecurity firm running inside a persistent 3D tropical beach office powered by Three.js and Node.js/TypeScript.

## Documentation Index

1. **[Architecture](ARCHITECTURE.md)**
   - High-level system structure, components, layer boundaries, and responsibilities.
   - Includes detailed Mermaid sequence and state diagrams for Ava's request lifecycle and the task/tool execution lifecycle.

2. **[Data Flow](DATA_FLOW.md)**
   - End-to-end data flow: Conversation intake -> Natural language understanding -> Policy validation -> Task decomposition -> Delegation -> Tool execution -> Scope verification -> Independent QA -> Deliverable generation.

3. **[API Reference](API_REFERENCE.md)**
   - Verified REST endpoints (Intake, Tasks, Tools, HR, Engagements, Findings, Meetings, Assistant, Telemetry).
   - WebSocket real-time events and streaming protocol.
   - Error handling, status codes, and security responses.

4. **[Development Setup](DEVELOPMENT_SETUP.md)**
   - GitHub Codespace prerequisites, runtime dependencies, environment variables, startup scripts, and port mappings.

5. **[Testing & Test Isolation](TESTING.md)**
   - Test suites (Phase A through Phase J), test runners, mocking strategies, and strict test data isolation using temporary storage directories.

6. **[Security Model](SECURITY_MODEL.md)**
   - Strict scope authorization, Defense-in-Depth against SSRF (DNS rebinding, loopback, cloud metadata, CIDR checks, manual redirect validation), role-based permissions, secret redaction, and threat mitigations.

7. **[Project Status & Verification Matrix](PROJECT_STATUS.md)**
   - Audit matrix distinguishing automated test-verified capabilities, manually verified behaviors, real provider requirements, and known architectural limitations.

8. **[Next Task Context (Engineering Handoff)](NEXT_TASK_CONTEXT.md)**
   - Handoff notes for future sessions, including commit baselines, preflight checklists, and architectural guidance.

---

## High-Level System Overview

```
                      +-----------------------------+
                      |         Boss (User)         |
                      +--------------+--------------+
                                     |
               REST / WebSocket / 3D Hologram Interface
                                     |
                                     v
+-------------------------------------------------------------------------+
|                              Backend Core                               |
|                                                                         |
|   +--------------------+     +-------------------+    +--------------+  |
|   |    Manager Ava     |---->|  AvaResponse      |--->| OfficeEngine |  |
|   |  (ManagerAgent)    |     |    Validator      |    +-------+------+  |
|   +---------+----------+     +-------------------+            |         |
|             |                                                 |         |
|     +-------v--------+                              +---------v------+  |
|     | ProviderFactory|                              |   TaskBoard    |  |
|     |  (LLM Engine)  |                              +----+------+----+  |
|     +----------------+                                   |      |       |
|                                             +------------+      +----+  |
|                                             v                        v  |
|                                    +-----------------+    +----------+  |
|                                    |  TeamLeadAgent  |    |WorkerAgent| |
|                                    +--------+--------+    +----+-----+  |
|                                             |                  |        |
|                                             v                  v        |
|                                    +---------------------------------+  |
|                                    |      ToolExecutionService       |  |
|                                    |   (Permissions & Scope Gate)    |  |
|                                    +----------------+----------------+  |
|                                                     |                   |
|                                                     v                   |
|                                    +---------------------------------+  |
|                                    | ToolRegistry & ScopeValidator   |  |
|                                    +---------------------------------+  |
+-------------------------------------------------------------------------+
```

