# 🛠️ Phase 1: Real Tool & Execution Expansion

## Objective
Upgrade the agent workspace from simple file writing into a robust, multi-tool software engineering and research environment where agents autonomously write code, run tests, pull online documentation, and manage Git branches.

---

## 1. Tool Suite Capabilities

### 1.1 Web Search & Live Scraper Tool
- **Concept**: Empower research specialists (`res-leo`, `res-zara`) and engineering leads (`lead-alex`) to fetch real web documentation, npm package specs, and GitHub examples.
- **Implementation**:
  - Implement `WebSearchTool` (`src/tools/WebSearchTool.ts`).
  - Supports DuckDuckGo HTML scraping or free API search.
  - Returns top search snippets and clean parsed markdown text directly to the agent's LLM context.

### 1.2 Automated Git Branching & Pull Request Flow
- **Concept**: Rather than generating static scripts, agents work on real Git feature branches.
- **Workflow**:
  1. Worker agent (`dev-devon`) creates a new branch: `feature/<task-id>-<slug>`.
  2. Worker commits source files and automated test scripts to the branch.
  3. Lead (`lead-alex`) inspects `git diff` against `main` and leaves review comments.
  4. QA Specialist (`qa-chloe`) executes the test runner suite.
  5. If tests pass and lead approves, branch is merged or presented as a PR ready for the user.

### 1.3 In-World 3D Holographic Code Inspector
- **Concept**: Physical visual feedback when an agent is compiling code or passing tests.
- **Implementation**:
  - Add a subtle holographic floating billboard above each desk that shows current file being edited (`index.ts`, `tests.js`).
  - Screen flashes emerald green on test pass or ruby red on syntax error.
  - Clicking on an agent's workstation directly brings up the code file in the Workspace Code Viewer.

---

## 2. Deliverables Checklist
- [x] Sandboxed FileSystem tool targeting `workspace/<taskId>/`
- [x] Node command runner tool for test execution
- [x] Web dashboard workspace code viewer modal
- [x] Web search tool for live documentation lookup (`WebSearchTool.ts`)
- [x] Automated Git branch creation per task (`GitTool.ts`)
- [x] 3D holographic desk status displays (active file and test pass indicator in Three.js)

