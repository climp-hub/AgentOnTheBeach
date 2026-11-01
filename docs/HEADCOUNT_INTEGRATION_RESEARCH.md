# Headcount Integration Research & Architectural Assessment

## 1. Executive Summary & Provenance

This research report documents the architectural, organizational, and skill-management analysis of the **Headcount** open-source repository ([cbrock84/headcount](https://github.com/cbrock84/headcount)) conducted for **Agent Office on the Beach** under Phase Q.

| Dimension | Inspected Value |
|---|---|
| **Repository URL** | `https://github.com/cbrock84/headcount` |
| **Inspected Commit SHA** | `7d3ddf170a85a67565cbbdcda4e9539d32e5a2c4` (Merge PR #49) |
| **Repository License** | **MIT License** (Copyright © 2026 Chris Brock) |
| **Catalog Scope** | 16 departments, 172 skills, 2 reviewer-class agents, 2 marketplaces |
| **REA Static Target Analysis** | Content-Addressed Evidence `ev_fe5f0156e59f1b3a9f299aa9f95a3fc8817e15e63f8f32ceb0dd0ec4bbc5b8bc` |
| **Attribution & Third-Party Policy** | Prose is original; authoritative standards (MITRE, OWASP, NIST, ISO) are referenced, never copied |

The goal of this analysis is **not** to blindly import 172 external skills or replace our existing Three.js client, task lifecycle, evidence verification, or credentials engine. Instead, we extract and adapt Headcount's proven organizational patterns:
1. **Write-Surface Splitting vs. Topic Splitting** (machine-checked boundary enforcement).
2. **Three-Tier Agent Classification**: `builder` (exclusive write surface), `reviewer` (zero write surface, read-only, non-overrulable blocking findings), and `orchestrator` (sole committer).
3. **Tri-State Authority Model**: `autonomous`, `proposes`, and `escalates`.
4. **Structured Skill Definition & Validation**: YAML frontmatter, rich intent description (>80 chars), inquiry ordering, external source citations, and explicit "Never" rules.
5. **Cross-Department Workflow Coordination**: Multi-agent situational response with explicit stop conditions and reviewer gates.

---

## 2. Core Architectural Patterns in Headcount

### 2.1 The Write-Surface Model (`docs/AGENT-SURFACES.md`)

Headcount replaces traditional "topic-based" agent division (e.g. "one agent for UI, one agent for SEO") with an **exclusive write-surface model**.

- **Why Topic Splits Fail**: In topic splits, two agents working on different goals inevitably modify the same file (e.g., `tokens.css` or `routes.ts`). When changes collide or fail, neither agent is at fault and neither can be held accountable.
- **Surface Boundary**: Each agent's domain is defined by an exact set of glob patterns. No two builder agents may claim the same path, and no tracked path may remain unowned.
- **Machine Verification**: Verified by `agent-guard.mjs`:
  - `agent-guard.mjs check`: Validates that `docs/AGENT-SURFACES.md` is internally coherent (no collisions, no unowned files, reviewers hold no write surface).
  - `agent-guard.mjs diff <agent>`: Verifies that a specific git diff touched only the files within that agent's exclusive surface.

### 2.2 Agent Classes & Authority Levels

Headcount strictly categorizes agents into three distinct classes:

```mermaid
flowchart TD
    O["Orchestrator<br/>(Sole Committer / Manager Ava)"] --> B1["Builder Agent A<br/>(Exclusive Write Surface)"]
    O --> B2["Builder Agent B<br/>(Exclusive Write Surface)"]
    O --> R1["Reviewer Agent<br/>(Permanently Read-Only)"]
    
    B1 -.->|"Proposes Deliverable"| O
    B2 -.->|"Proposes Deliverable"| O
    R1 ==>|"Non-overrulable Finding"| O
    
    style R1 stroke:#ef4444,stroke-width:2px;
    style O stroke:#3b82f6,stroke-width:2px;
```

1. **Builder**: Edits inside exactly one exclusive surface. Never commits.
2. **Reviewer**: Permanently read-only. Declares no write surface. Runs in parallel across any deliverable or evidence.
3. **Orchestrator**: Neither builder nor reviewer. Holds no exclusive surface. Acts as the sole committer and escalations arbiter.

**Authority Axis**:
- `autonomous`: May execute and complete within its exclusive surface without human sign-off.
- `proposes`: May execute, but the orchestrator surfaces the diff/deliverable before landing.
- `escalates`: Requires explicit human/executive authorization before dispatch; the work itself is a consequential decision.

### 2.3 Reviewer Independence & Non-Overrulable Findings

A core tenet of Headcount is that **a producer that audits its own output approves it**. 
To counter delivery pressure:
- Reviewer agents (`security-review`, `legal-risk-review`) report directly to the Chief Executive, completely independent of the engineering or revenue departments they inspect.
- **Non-Overrulable Blocking Findings**: The department under review *cannot* dismiss or downgrade a blocking security or legal finding.
- **Escalation**: Disagreements escalate directly to executive governance (Ava / Boss), where risk acceptance must be formally recorded with a name, rationale, and expiry date.

### 2.4 Skill Structure & Quality Constraints

Every skill in Headcount is structured under `plugins/<dept>/skills/<skill-name>/SKILL.md`:
- **Directory-Name Matching**: Skill name in frontmatter must match the parent directory name in lowercase-hyphenated format.
- **Trigger Description**: The `description` field must be substantive (minimum 80 characters) detailing both the capability and the exact triggering conditions.
- **Inquiry Order**: Structured as sequential inquiries (e.g., *1. What are we building? 2. What can go wrong? 3. What are we going to do about it? 4. Did we do a good job?*).
- **Explicit "Never" Invariants**: Highlighting failure modes and anti-patterns that must never be accepted (e.g. *Never accept "the framework handles that" without checking configuration*).
- **External Authority Citations**: Referenced in `references/sources.md` without vendoring copyrighted texts.

---

## 3. REA Static Target Analysis

Using REA (`morluto/rea`) MCP tool `analyze_javascript_application`, we performed an in-depth static analysis of Headcount's enforcement script:
- **Target**: `/tmp/headcount/plugins/executive/skills/agent-hierarchy/scripts/agent-guard.mjs`
- **REA Evidence ID**: `ev_fe5f0156e59f1b3a9f299aa9f95a3fc8817e15e63f8f32ceb0dd0ec4bbc5b8bc`
- **AST Node Count**: 1,993 nodes
- **Key Relationships Extracted**:
  - Zero external dependencies: Uses native `node:child_process`, `node:fs`, `node:path`.
  - Custom `globToRegExp` compiler mapping `**/`, `/**`, `*`, `?` to deterministic regular expressions without third-party regex dependencies.
  - Bidirectional verification: parses markdown code fences (` ```roster ` and ` ```surface:<id> `) to cross-reference `git ls-files` against declared ownership.
  - Immutable reviewer invariants: fails if any reviewer row declares a surface pattern.

---

## 4. License Compatibility & Attribution Review

Headcount is distributed under the **MIT License**:
```
MIT License
Copyright (c) 2026 Chris Brock
```
- **Compatibility**: Permissive, fully compatible with our project.
- **Attribution Obligation**: Requires retaining the copyright notice and permission notice in derived works.
- **Source Hygiene**: Headcount enforces a strict provenance checker (`scripts/check-provenance.py`) ensuring no third-party licensed text is inadvertently copied. In our adaptation, all skill implementations, schemas, and engines are **native, clean-room TypeScript implementations** adhering to our existing architectural invariants while incorporating Headcount's proven structural patterns.

