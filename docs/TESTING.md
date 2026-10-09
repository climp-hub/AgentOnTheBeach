# Testing Strategy & Test Suite Reference

This document outlines the testing architecture, regression verification suites, test runner mechanics, and strict data isolation guarantees implemented across the codebase.

---

## 1. Test Execution Commands

```bash
# Run the complete test suite (all 12 phases, 98 automated tests)
npm test

# Run a specific phase test directly using tsx
npx tsx tests/phaseJ_conversational_assistant.test.ts

# Run with custom data directory
AGENT_DATA_DIR=/tmp/custom-test-data npx tsx tests/phaseI_production_readiness.test.ts
```

---

## 2. Test Suite Breakdown

| Suite File | Coverage Domain | Key Behaviors Verified | Tests Passed |
|---|---|---|---|
| [`tests/phaseA_org.test.ts`](../tests/phaseA_org.test.ts) | Organization Hierarchy | Department hierarchy, reporting chains, workstation allocation, agent vitals & energy. | 5 |
| [`tests/phaseB_hr.test.ts`](../tests/phaseB_hr.test.ts) | Dynamic Recruitment | Job requisitions, candidate evaluation, Boss hiring sign-off, onboarding lifecycle. | 7 |
| [`tests/phaseC_intake.test.ts`](../tests/phaseC_intake.test.ts) | Intake & Scope | Formal engagement intake, CIDR/target boundaries, passive vs. active mode flags. | 7 |
| [`tests/phaseD_delegation.test.ts`](../tests/phaseD_delegation.test.ts) | Task Delegation | Lead capacity calculation, DAG task breakdown, dependency blockers, DAG unblocking. | 6 |
| [`tests/phaseE_execution.test.ts`](../tests/phaseE_execution.test.ts) | Tool Execution | Role permissions, tool registry security flags, attributable execution logs. | 7 |
| [`tests/phaseF_reporting.test.ts`](../tests/phaseF_reporting.test.ts) | QA & Reporting | CVSS/CWE metadata, independent peer review (author !== reviewer), deliverable creation. | 5 |
| [`tests/phaseG_operations.test.ts`](../tests/phaseG_operations.test.ts) | Executive Operations | Telemetry synthesis, Ava grounded executive responses, proposal dispatch. | 5 |
| [`tests/phaseH_frontend.test.ts`](../tests/phaseH_frontend.test.ts) | UI Integration | Cybersecurity modals in HTML, Task Inspector linkages, client REST hooks. | 7 |
| [`tests/phaseI_production_readiness.test.ts`](../tests/phaseI_production_readiness.test.ts)| End-to-End Workflows | Full intake-to-report lifecycle, SSRF redirect defense, failure propagation, restart recovery. | 7 |
| [`tests/phaseJ_conversational_assistant.test.ts`](../tests/phaseJ_conversational_assistant.test.ts)| Conversational AI | Assistant intent categories, structured response validation, prompt injection defense, DNS rebinding, secret redaction, session restart persistence. | 13 |
| [`tests/phaseK_command_center_integrations.test.ts`](../tests/phaseK_command_center_integrations.test.ts)| Command Center & Integrations | OpenCode discovery, Claude Code doctor, loopback gateway honest state, AES-256-GCM encryption & secret masking, budget caps & spend authorization, timeout cancellation, REST contracts, ScopeValidator preservation. | 13 |
| [`tests/phaseL_integration_lifecycle.test.ts`](../tests/phaseL_integration_lifecycle.test.ts)| Operational Lifecycle & Readiness | Live OpenCode execution with JSON token accounting, Claude Code unauthenticated enforcement & auth check, OmniRoute gateway truthful state, credential rotation, concurrent budget reservations, workspace boundary restrictions. | 13 |
| **Total** | | **All 12 suites passing** | **98** |

---

## 3. Strict Test Data Isolation

To prevent test fixtures or test mutations from contaminating production records in `data/`, the test runner [`tests/run-all-tests.ts`](../tests/run-all-tests.ts) implements an isolated ephemeral sandbox pattern:

1. **Temporary Sandbox Creation**:
   ```typescript
   const testDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'beach-office-data-'));
   ```
2. **Snapshot Copy**: Existing schema definitions and baseline JSON records from `data/` are copied to `testDataDir`.
3. **Environment Injection**: The test process spawns each suite with `AGENT_DATA_DIR=testDataDir` and `NODE_ENV=test`.
4. **Directory Resolution**: [`src/core/PersistenceConfig.ts`](../src/core/PersistenceConfig.ts) reads `process.env.AGENT_DATA_DIR` and directs all file I/O to the sandbox.
5. **Deterministic Cleanup**: The runner deletes `testDataDir` inside a `finally` block upon completion of all suites.

---

## 4. Mocking vs. Live Verification

- **Mock Providers**: The automated test suite utilizes `MockProvider` by default for deterministic, fast (sub-second per suite), and zero-cost CI execution.
- **Provider Abstraction**: Tests verify that JSON schemas, intent categorization, error fallbacks, and validator gates function identically regardless of the underlying LLM backend.
- **Distinction**:
  - *Automated test-verified*: Schema enforcement, validator sanitization, SSRF blocking, DAG dependency checks, and session persistence.
  - *Requires live credentials*: Live cloud latency, multi-turn conversational nuance with Anthropic/Gemini, and model-specific reasoning drift.

