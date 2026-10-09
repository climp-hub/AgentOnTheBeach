---
trigger: always_on
description: Consult the graphify knowledge graph at graphify-out/ and project documentation for codebase architecture and workflows.
---

## Graphify & Architectural Navigation Rules

This project maintains a Graphify knowledge graph at `graphify-out/` and living system documentation in `docs/`.

Mandatory rules for all coding sessions:
1. **Consult Documentation First**: Always read the repository agent rules and [docs/README.md](file:///workspaces/AgentOnTheBeach/docs/README.md).
2. **Review Status & Context**: Consult [docs/PROJECT_STATUS.md](file:///workspaces/AgentOnTheBeach/docs/PROJECT_STATUS.md) and [docs/NEXT_TASK_CONTEXT.md](file:///workspaces/AgentOnTheBeach/docs/NEXT_TASK_CONTEXT.md) before starting any new task.
3. **Query Graphify for Unfamiliar Modules**: When investigating unfamiliar components or cross-module dependencies, run:
   - `graphify query "<question>"` for topological BFS traversals.
   - `graphify path "<ComponentA>" "<ComponentB>"` for shortest dependency paths.
   - `graphify explain "<Concept>"` for localized node analysis.
4. **Inspect Source & Tests**: Always read the underlying implementation files and regression test suites before modifying code. Never assume or guess behavior without reading the code.
5. **Keep Graph & Docs Current**: Update documentation in `docs/` and run `graphify update .` (deterministic AST-only, zero token cost) after meaningful architectural or code changes.
6. **Source Code is Ground Truth**: Never trust an outdated knowledge graph over the actual source code. If discrepancies arise, verify against source files.
7. **Preserve User Changes & Invariants**: Preserve existing user edits, persistent database records in `data/`, test data isolation, and security controls (`ScopeValidator`, `AvaResponseValidator`, independent QA constraints).
