# Vendor Reference Repositories

This directory contains version-controlled upstream open-source references pinned as Git submodules or selective vendor snapshots for **Agent Office on the Beach**.

---

## 1. Pinned Reference Index

### 1.1 `minecraft-agent-harness`
- **Upstream Repository**: `https://github.com/yc-software/minecraft-agent-harness`
- **Pinned Commit SHA**: `775d558689f5e4eaa0f1d0d7a320035190b1fce6`
- **License**: MIT License (Copyright (c) 2025 yc-software)
- **Third-Party Notices**: Upstream references Mineflayer, Protodef, and Prismarine packages documented in [`vendor/references/minecraft-agent-harness/THIRD_PARTY_NOTICES.md`](./minecraft-agent-harness/THIRD_PARTY_NOTICES.md).
- **Integration Boundary**: Architectural and pattern reference ONLY. Do NOT import Mineflayer, Paper server, Minecraft physics, or Minecraft voxelization into our Three.js beach simulation.
- **Key Reference Implementations**:
  - `src/model/session.js`: Continuous execution loop, `arm(at)`, `runCycle()`, event queue and deduplication, `SessionManager.continueRecent()`.
  - `src/comms/mailbox-store.js`: SQLite WAL mailbox for direct messaging.
  - `src/comms/plan.js`: Shared plan renderer with character budget caps and search.
  - `src/sandbox/shell-sandbox.js`: Sandboxed execution with tool relay.
  - `src/tools/game/runtime.js`: Sequential action runner, AbortSignal propagation, settle deadlines.
  - `src/model/session-history.js`: Queryable transcript history surviving turn compaction.

---

## 2. Safe Update Procedure

To update a reference repository to a newer upstream revision without disrupting local architecture:

```bash
# 1. Fetch upstream changes inside the reference directory
cd vendor/references/minecraft-agent-harness
git fetch origin

# 2. Inspect log of new commits
git log HEAD..origin/main --oneline

# 3. Check out the specific verified commit SHA (never blindly track HEAD)
git checkout <VERIFIED_COMMIT_SHA>

# 4. Verify that upstream tests pass
npm test

# 5. Return to workspace root and run Agent Office regression tests
cd /workspaces/AgentOnTheBeach
npm test
npm run build

# 6. Update documentation with new commit SHA and architectural diff
```

---

## 3. Reference Policy & Invariants

1. **NO In-Place Modifications**: Never edit files inside `vendor/references/*` directly. Upstream code must remain unmodified.
2. **NO Production Runtime Linkage**: Reference repositories are used for architectural study and pattern extraction. Core services in `src/` implement native TypeScript adapters rather than importing vendor code directly.
3. **Preserve Upstream Attribution**: Retain original LICENSE, README.md, and author credits in every submodule.

