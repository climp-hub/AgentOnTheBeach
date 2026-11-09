# Organizational Memory

**Status:** Architecture proposal. Status legend as in [SELF_EVOLVING_AI_ORGANIZATION](SELF_EVOLVING_AI_ORGANIZATION.md).

## 1. Current state (inspected 2026-11-08)

| Store | Class | Persisted file | Live volume | Used by | Status |
|---|---|---|---|---|---|
| Social / "vector" memories | `src/core/MemoryManager.ts` | `agent_memories.json` | 61 records | ChatManager, MeetingRoom, CompanyStateService, OfficeEngine | ✅ (keyword search, no provenance) |
| Episodic | `ThreeLayerMemoryManager` | `memory_episodic.json` | **file absent** | WorkerAgent, ToolExecutionService, learning stack | 🟡 written in memory, not observed on disk |
| Semantic | `ThreeLayerMemoryManager` | `memory_semantic.json` | 51 records | learning stack, governor | 🟡 |
| Procedural | `ThreeLayerMemoryManager` | `memory_procedural.json` | 1 record | learning stack | 🟡 |
| Acquired external knowledge | `KnowledgeAcquisitionService` | `acquired_knowledge.json` | 13 items, **8.6 MB** | learning sweep | 🟡 raw content kept wholesale, no retention |
| Conversations | `ConversationManager` | `conversations.json` | 1 session | Ava | ✅ transcript only |
| Learning audit | `SelfUpdateGovernor` | `learning_history.json` | 80 entries | governance | ✅ |
| Strategic memory | — | — | — | — | 🔵 |
| Engineering memory | — | — | — | — | 🔵 (ADRs exist only as docs, e.g. `docs/DESIGN_DECISIONS.md`) |

**Observations:**
- There are two independent memory systems with different schemas and search.
- Persistence uses whole-file synchronous JSON writes, and a corrupt file can be replaced by defaults (audit BUG-012).
- The learning sweep auto-promotes externally sourced Tier 1 knowledge into semantic memory after an automated evaluation only.
- Transcripts are stored, but storing them does not by itself produce learning. Extraction and verification are what create value (§4).

## 2. Target model

```mermaid
classDiagram
  class MemoryRecord {
    id
    kind: episodic|semantic|procedural|strategic|engineering
    namespace: org|department:<id>|agent:<id>
    content (structured + text)
    status: draft|candidate|verified|deprecated|quarantined
    version
    supersedes?
    provenance: Provenance
    access: AccessPolicy
    retention: RetentionClass
    embeddingRef?
    createdAt / updatedAt
  }
  class Provenance {
    sourceType: task|tool_execution|review|human_feedback|meeting|external|agent_inference
    sourceRefs[] (taskId, executionId, url+hash, commit)
    trust: system|human|agent|external
    createdBy (principal)
    verifiedBy? (principal)
    evidence[]
  }
  class AccessPolicy { readers[]; writers[]; sensitivity: public|internal|restricted }
  MemoryRecord --> Provenance
  MemoryRecord --> AccessPolicy
```

| Kind | Holds | Examples | Write path |
|---|---|---|---|
| Episodic | What happened | Task executions, plans and replans, review outcomes, failures, meeting outcomes | Automatic from TaskBoard / tool events (`draft`, immutable once written) |
| Semantic | Verified facts | "Service X requires header Y", organization facts | Promotion only, from evidence-backed candidates |
| Procedural | How to do things | Workflows, checklists, skill bodies (linked to SkillRegistry versions) | Learning and Skill Engine |
| Strategic | Goals and decisions | OKRs, Ava's decisions with rationale and outcome, Boss directives | Executive actions and approvals |
| Engineering | Technical lessons | ADRs, code patterns, failure post-mortems, test learnings | Engineering pipeline gate outputs |

### 2.1 Authority rule (core safety property)
> Only records with `status = verified` may be presented to agents **as facts or instructions**. `draft` and `candidate` records may be retrieved only when explicitly labelled as unverified. `external` content is always wrapped as quoted data, never merged into system prompts.

Verification requires either evidence-backed confirmation by an independent reviewer principal (agent reviewer for internal knowledge; **human** for externally sourced knowledge and for anything that changes behavior), or a deterministic check (e.g. a test that passes).

## 3. Storage architecture

```mermaid
flowchart LR
  W[Writers: TaskBoard events, ToolExecutionService, reviews, governance] --> API[MemoryService API]
  API --> LOG[(Append-only event log JSONL per kind)]
  API --> IDX[(Indexed store)]
  IDX --> R[Retrieval: filters + lexical + optional vector]
  LOG -->|rebuild| IDX
```

- **Phase 1a (no new dependency) 🔵:**
  - Keep JSON files, but behind one `MemoryService` facade extending `ThreeLayerMemoryManager`.
  - Use atomic writes (temp file, then rename).
  - Add an append-only JSONL event log per kind, so the index can be rebuilt and no data is lost on corruption.
  - Migrate `MemoryManager` records into `episodic` (namespace `social`) through an adapter that keeps its public API, so chat and meetings keep working.
- **Phase 1b (decision D-3) 🔵:** an embedded database for indexed queries once volume or query needs justify it. The candidate is the Node built-in `node:sqlite`, which avoids a new dependency; confirm it's stable on the deployed Node version first. Alternatively an approved dependency. The JSONL log remains the source of truth for migration and rollback.
- **Vector retrieval 🟣:** optional embeddings via an approved provider, stored by reference (`embeddingRef`). Lexical and filtered retrieval must work without them.
- **Large external content:** store a normalized extract plus a content hash and source URL, not the full raw page (today's 8.6 MB for 13 items). Raw content can be kept in a size-capped cache with a TTL.

## 4. Learning from experience: extraction, not hoarding
1. Episodic records are created automatically, with links to the task, executions, reviews and costs.
2. A **consolidation job** (exists as `consolidateExperiences`, to be extended) clusters similar episodes and proposes `candidate` semantic or procedural records with the episodes as evidence.
3. Candidates enter the Learning and Skill Engine for evaluation and approval.
4. Usage telemetry tracks which verified records were retrieved, and whether the tasks using them succeeded. That feeds the quality score; low-value records are deprecated.

## 5. Retrieval
- Interface: `retrieve({ kinds, namespace, query, statusAtLeast: 'verified', limit, purpose })` returns records with provenance.
- Retrieval is **purpose-scoped**: planning reads strategic and procedural records, implementation reads engineering and procedural records, and Ava reads strategic and semantic records.
- Prompt assembly marks every injected record with its trust and status. External content is fenced as data.

## 6. Access control
- Namespaces: `org` (all agents may read), `department:<id>` (department members), `agent:<id>` (owner plus reviewers). The `restricted` sensitivity level is never injected into prompts of agents without a matching role. Credentials and secrets are **never** stored in memory: the SecretRedactor runs on write.
- The existing `isAccessAllowed` is extended into a policy check bound to the identity model in GOVERNANCE_AND_TRUST_BOUNDARIES.

## 7. Retention and versioning
| Kind | Retention | Versioning |
|---|---|---|
| Episodic | Detail kept for 90 days, then summarized; summaries kept indefinitely | Immutable |
| Semantic / procedural / engineering | Until deprecated | Versioned; `supersedes` chain; rollback restores the previous version |
| Strategic | Indefinite | Versioned decisions with outcomes |
| External raw cache | TTL (for example 30 days), size cap | Hash-addressed |
| Quarantined | 30 days for review, then purged | — |

## 8. Correction and failure handling
- Correction requests from humans or reviewers create a new version, deprecate the old one, and notify the consumers that retrieved it recently.
- **Poisoning response:** quarantine every record derived from a source, by provenance query, in one action.
- **Corrupt store:** rebuild from the JSONL log. Never silently reset (this fixes the BUG-012 class).
- **Retrieval failure:** agents proceed without memory and flag "memory unavailable" in the task log. They never fall back to unverified records.

## 9. Evaluation criteria
- Precision of retrieved verified records (from human sampling).
- Success-rate uplift for tasks that used retrieved procedural knowledge vs matched tasks without it.
- Share of candidates promoted vs rejected.
- Contradiction rate between records.
- Storage growth per week.

## 10. Migration
1. Add the facade and atomic writes (no schema change).
2. Introduce the `MemoryRecord` schema. Existing records, including today's 51 semantic records, are imported as `candidate` with `trust: legacy`, not as `verified`. A human bulk review promotes them, which keeps the authority rule honest.
3. Migrate `MemoryManager` through the adapter.
4. Switch readers to `retrieve()`.
5. Optional embedded database.

## 11. Risks
Prompt-size growth (enforce budgets per purpose). Stale knowledge (TTL plus usage-based deprecation). Over-strict verification starving learning (reviewer-agent verification is allowed for internal, low-tier knowledge). Migration mislabeling (legacy records start as candidates).
