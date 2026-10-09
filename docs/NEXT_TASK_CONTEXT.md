# Engineering Handoff — Next Task Context

This document provides a concise engineering handoff and preflight checklist for future coding sessions continuing development on Agent Office on the Beach.

---

## 1. Verified Baseline State

- **Branch**: `main`
- **Baseline Commit**: `958dff1` (*docs: add comprehensive living documentation and Graphify knowledge graph*; following `6805dfa` Phase J)
- **Automated Tests**: 10 suites, **72 passed**, 0 failed, 0 skipped.
- **Build**: TypeScript `tsc` compiles with 0 errors.
- **Test Isolation**: Verified zero data mutation in `data/*.json` during test runs via `PersistenceConfig` tmpdir sandboxing.
- **Pre-existing Working Tree Changes**:
  - Trailing newline additions in 5 files (`data/conversations.json`, `src/core/AvaResponseValidator.ts`, `src/core/ConversationManager.ts`, `src/core/ConversationPersistence.ts`, `src/core/SecretRedactor.ts`) must be preserved.

---

## 2. Architecture & Subsystem Highlights

- **Executive Assistant**: [`ManagerAgent`](../src/agents/ManagerAgent.ts) handles multi-turn conversation and executive commands.
- **Response Validation**: [`AvaResponseValidator`](../src/core/AvaResponseValidator.ts) sanitizes model output and blocks unauthorized active scans or private/SSRF targets.
- **Session Management**: [`ConversationManager`](../src/core/ConversationManager.ts) & [`ConversationPersistence`](../src/core/ConversationPersistence.ts) manage multi-turn history stored in `data/conversations.json`.
- **Secret Redaction**: [`SecretRedactor`](../src/core/SecretRedactor.ts) removes API keys, bearer tokens, and private keys from prompts and logs.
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

Before initiating new features (e.g., Phase K):
1. [ ] **Verify Clean Baseline**: Run `npm test` and `npm run build` to confirm 72 passing tests and zero TypeScript errors.
2. [ ] **Preserve User Changes**: Verify `git status` to ensure preserved user edits remain intact.
3. [ ] **Consult Graphify First**: Use `graphify query` or `graphify path` to understand cross-module relationships before modifying unfamiliar code.
4. [ ] **Read Source Code**: Do not assume the graph replaces reading source files; always inspect implementation files directly.
5. [ ] **Maintain Security Invariants**:
   - Never bypass `ScopeValidator` or `AvaResponseValidator`.
   - Never permit active security testing without explicit Boss authorization.
   - Never allow a finding author to peer-review their own finding.
   - Maintain secret redaction across all new prompts and conversation endpoints.
6. [ ] **Maintain Test Isolation**: Always ensure new test suites respect `PersistenceConfig` and do not mutate `data/`.
7. [ ] **Update Knowledge Graph**: After making code changes, run `graphify update .` to keep graph nodes and edges synchronized.
