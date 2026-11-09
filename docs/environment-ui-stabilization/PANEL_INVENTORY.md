# Agent Office on the Beach — UI Panel Inventory & Interaction Audit

**Document Version:** 1.0.0  
**Status:** Living Engineering Specification  
**Branch:** `feature/agent-office-workplace-overhaul`  
**Reference Assignment:** Assignment 04 UI & Environment Stabilization  

---

## 1. Executive Summary & Architecture Overview

Agent Office on the Beach features a rich multi-surface interface combining a live 3D Three.js beach simulation with traditional 2D dashboard panels, drawers, modals, HUD overlays, and dropdowns. 

A comprehensive static and runtime analysis of `public/index.html` identified exactly **27 distinct overlay/drawer/modal/dropdown surfaces**.

### Global Architectural Observations

1. **Modal Visibility Mechanism**: Most dialogs use class `.modal` with fixed positioning (`position: fixed; inset: 0; background: rgba(15, 23, 42, 0.75); display: none; align-items: center; justify-content: center;`). Visibility is toggled via `style.display = 'flex'` or `'none'`.
2. **Drawer Mechanism**: Drawers (`#agent-drawer`, `#telemetry-drawer`, `#slack-drawer`) dock to the left or right screen borders, using CSS transform translations (`transform: translateX(...)`) with class `.open`.
3. **Z-Index Layering Hierarchy**:
   - `z-index: 10` - 3D Three.js canvas & base overlay HUD
   - `z-index: 50` - Fixed top navigation header (`.top-nav`)
   - `z-index: 90` - Side drawers (`#agent-drawer`, `#telemetry-drawer`, `#slack-drawer`)
   - `z-index: 100` - Base modal layer (`.modal`: Settings, Command Center, Dossier, Task Board)
   - `z-index: 105` - Secondary provider configuration modal (`#connect-provider-modal`)
   - `z-index: 115` - Official CLI Authentication Terminal (`#auth-terminal-modal`)
   - `z-index: 120` - Hire confirmation sub-dialog (`#confirm-hire-modal`)
   - `z-index: 130` - Design intelligence sub-modals (`#modal-request-design`, `#modal-review-design`)
   - `z-index: 1000` - Header dropdowns (`#more-menu-dropdown`)
   - `z-index: 2000` - Full-screen Manager Voice overlay (`#manager-voice-overlay`)
   - `z-index: 2500` - Global Command Palette (`#command-palette-modal`)
4. **Escape Key Handling**: Handled globally in `public/index.html` (lines 12291-12314). Currently, Escape closes `#confirm-hire-modal` or `#manager-voice-overlay` first, but for all other modals, it executes `document.querySelectorAll('.modal').forEach(m => m.style.display = 'none')`, closing all stacked modals simultaneously rather than popping the topmost one.
5. **Backdrop Click Handling**: Only `#more-menu-dropdown` and `#command-palette-modal` properly handle outside / backdrop clicks. The majority of `.modal` elements do not dismiss when clicking the dimmed backdrop.
6. **Focus Trapping**: Currently, none of the modals implement focus trapping; pressing `Tab` cycles through elements behind the modal.
7. **Canvas Event Isolation**: When modals are open, `isAnyModalOpen()` disables first-person keyboard input (`fpController.resetInputKeys()`), but mouse drag events can still trigger Three.js OrbitControls if the click bypasses the modal box onto the backdrop.

---

## 2. Complete Panel Master Inventory

| # | DOM ID | Surface Type | Primary Trigger | Default `z-index` | Escape Dismiss | Backdrop Dismiss | Current Concurrency Bug |
|---|---|---|---|---|---|---|---|
| 1 | `more-menu-dropdown` | Dropdown | Header "⋯ More" button | 1000 | Yes | Yes | Hidden when `.nav-controls` width is 0 |
| 2 | `agent-drawer` | Left Drawer | Header "Agents" button | 90 | Yes | No | Coexists with canvas; covers view on mobile |
| 3 | `telemetry-drawer` | Right Drawer | Header "Telemetry" button | 90 | Yes | No | Competes with `#slack-drawer` for right screen edge |
| 4 | `dispatch-modal` | Modal Dialog | Header "Dispatch" button | 100 | Yes (all) | No | None |
| 5 | `intake-modal` | Modal Dialog | Header "Intake" button | 100 | Yes (all) | No | None |
| 6 | `engagements-modal` | Modal Dialog | Header "Engagements" button | 100 | Yes (all) | No | None |
| 7 | `proposals-modal` | Modal Dialog | Header "Proposals" button | 100 | Yes (all) | No | Closes under `#confirm-hire-modal` on Escape |
| 8 | `confirm-hire-modal` | Sub-Modal | Requisition "Hire" action | 120 | Yes (single) | No | Stacked cleanly above `#proposals-modal` |
| 9 | `deliverable-modal` | Modal Dialog | "View Report" button | 100 | Yes (all) | No | None |
| 10 | `workspace-modal` | Modal Dialog | "Workspace" button | 100 | Yes (all) | No | None |
| 11 | `drink-modal` | Modal Dialog | "Tiki Drink" action | 100 | Yes (all) | No | None |
| 12 | `slack-drawer` | Right Drawer | Header "Comms" button | 90 | Yes | No | Overlaps `#telemetry-drawer` without mutual exclusion |
| 13 | `collab-modal` | Modal Dialog | Collab Table click | 100 | Yes (all) | No | None |
| 14 | `employee-inspector-modal` | Modal Dialog | 3D Agent click / Roster click | 100 | Yes (all) | No | None |
| 15 | `task-inspector-modal` | Modal Dialog | Task card click | 100 | Yes (all) | No | None |
| 16 | `meeting-inspector-modal` | Modal Dialog | Meeting Room proximity hint | 100 | Yes (all) | No | None |
| 17 | `hire-modal` | Modal Dialog | "Hire Employee" button | 100 | Yes (all) | No | None |
| 18 | `memory-modal` | Modal Dialog | "Memories" button | 100 | Yes (all) | No | None |
| 19 | `integrations-modal` | Modal Dialog | Header "Command Center" / badges | 100 | Yes (all) | No | Overridden by `#connect-provider-modal` |
| 20 | `connect-provider-modal` | Sub-Modal | "Configure" on provider card | 105 | Yes (all) | No | Escape closes both this and parent modal |
| 21 | `auth-terminal-modal` | Sub-Modal | "Sign in with Antigravity" / Claude | 115 | Yes (all) | No | Escape terminates session and closes parent |
| 22 | `budgets-modal` | Modal Dialog | Header Budget Widget click | 100 | Yes (all) | No | None |
| 23 | `manager-voice-overlay` | Full Overlay | Proximity 'V' / hint click | 2000 | Yes (single) | No | Blocks all interactions cleanly |
| 24 | `settings-center-modal` | Modal Dialog | Header "Settings" button | 100 | Yes (all) | No | Parent for design sub-modals |
| 25 | `modal-request-design` | Sub-Modal | "Request Design Work" button | 130 | Yes (all) | No | Escape closes both this and Settings Center |
| 26 | `modal-review-design` | Sub-Modal | "Review Proposal" button | 130 | Yes (all) | No | Escape closes both this and Settings Center |
| 27 | `command-palette-modal` | Global Overlay | `Cmd+K` / `Ctrl+K` shortcut | 2500 | Yes (single) | Yes | None |

---

## 3. Detailed Per-Panel Technical Specifications

### Panel 1: `#more-menu-dropdown`
- **Canonical Name**: Navigation More Dropdown Menu
- **DOM ID**: `more-menu-dropdown`
- **Purpose**: Secondary action menu housing links that overflow the top bar (Hires, Tasks, Workspaces, Collab Table, Drink Bar, Fullscreen toggle, Sound mute/unmute).
- **Open Trigger**: Clicking `#more-menu-btn` (`toggleMoreMenu()`).
- **Close Trigger**: Clicking outside dropdown, clicking any internal navigation item, or Escape key.
- **Escape Key**: Closes correctly via document keydown listener.
- **Click Outside**: Correctly closes via `window.addEventListener('click')`.
- **Concurrency**: Independent popup element attached to `.nav-controls`.
- **Focus Trapping**: Not constrained.
- **Canvas Interaction**: 3D orbit controls remain interactive if dragged outside dropdown boundary.
- **Responsive Behavior**: Anchored to right edge. If `.nav-controls` is crushed to 0px (as on viewports <= 1920px), `#more-menu-btn` is completely clipped and inaccessible.
- **Identified Bug**: Header overflow prevents user from opening this menu on desktop viewports.

---

### Panel 2: `#agent-drawer`
- **Canonical Name**: Agent Workforce Roster Drawer
- **DOM ID**: `agent-drawer`
- **Purpose**: Left-hand sliding sidebar listing all active company employees, their current status (Working, Idle, Meeting, Break), stamina, and focus.
- **Open Trigger**: Clicking `#btn-agents` (`toggleAgentDrawer()`).
- **Close Trigger**: Clicking close button `#btn-close-agents`, re-clicking `#btn-agents`, or Escape key.
- **Escape Key**: Closes via `.drawer.open` class removal.
- **Click Outside**: Does not close on outside click (by design as a persistent workspace framing the 3D scene).
- **Concurrency**: Operates alongside 3D canvas and right drawer. On narrow viewports (< 768px), it takes 90vw.
- **Focus Trapping**: None.
- **Canvas Interaction**: Visible 3D canvas remains interactive.
- **Responsive Behavior**: Max width `340px`, responsive at `90vw`.

---

### Panel 3: `#telemetry-drawer`
- **Canonical Name**: System Telemetry & Tool Execution Stream
- **DOM ID**: `telemetry-drawer`
- **Purpose**: Right-hand sliding sidebar displaying live event log, tool executions, token spend, and agent state transitions.
- **Open Trigger**: Clicking `#btn-telemetry` (`toggleTelemetryDrawer()`).
- **Close Trigger**: Close button `#btn-close-telemetry`, re-clicking `#btn-telemetry`, or Escape.
- **Escape Key**: Closes via `.drawer.open` class removal.
- **Click Outside**: Persistent drawer, does not close on outside click.
- **Concurrency**: Clashes visually if `#slack-drawer` is also opened.
- **Focus Trapping**: None.
- **Canvas Interaction**: 3D canvas remains interactive in uncovered area.
- **Responsive Behavior**: Max width `380px`, responsive at `90vw`.

---

### Panel 4: `#dispatch-modal`
- **Canonical Name**: Task Dispatch Modal
- **DOM ID**: `dispatch-modal`
- **Purpose**: Allows Human Boss to directly assign urgent tasks, select target employee, set priority (low, medium, high, critical), and define deliverables.
- **Open Trigger**: Clicking `#btn-dispatch` in top navigation.
- **Close Trigger**: Modal header close button (`closeModal('dispatch-modal')`), form submission, or Escape.
- **Escape Key**: Closes via generic `.modal` loop.
- **Click Outside**: Ignored (clicking backdrop does nothing).
- **Concurrency**: Base modal (`z-index: 100`).
- **Focus Trapping**: None.
- **Canvas Interaction**: Backdrop blocks canvas clicks; keyboard inputs suppressed by `isAnyModalOpen()`.
- **Responsive Behavior**: Width `520px; max-width: 94vw`.

---

### Panel 5: `#intake-modal`
- **Canonical Name**: Formal Cybersecurity Work Intake Dialog
- **DOM ID**: `intake-modal`
- **Purpose**: Ingestion of customer security engagements: target domain, in-scope hosts, out-of-scope assets, passive/active testing authorization, and lead assignment.
- **Open Trigger**: Clicking `#btn-intake` (`openIntakeModal()`).
- **Close Trigger**: Close button (`closeModal('intake-modal')`), submit button, or Escape.
- **Escape Key**: Closes via generic `.modal` loop.
- **Click Outside**: Ignored.
- **Concurrency**: Base modal (`z-index: 100`).
- **Focus Trapping**: None.
- **Responsive Behavior**: Width `760px; max-width: 94vw; max-height: 82vh`.

---

### Panel 6: `#engagements-modal`
- **Canonical Name**: Active Engagements Dashboard
- **DOM ID**: `engagements-modal`
- **Purpose**: Overview of all client engagements, active authorization certificates, assigned department project leads, and deliverable statuses.
- **Open Trigger**: Clicking `#btn-engagements` (`openEngagementsModal()`).
- **Close Trigger**: Close button (`closeEngagementsModal()`), Escape.
- **Escape Key**: Closes via generic `.modal` loop.
- **Click Outside**: Ignored.
- **Concurrency**: Base modal (`z-index: 100`).
- **Responsive Behavior**: Width `860px; max-width: 96vw; max-height: 88vh`.

---

### Panel 7: `#proposals-modal`
- **Canonical Name**: Executive Proposals & Governance Center
- **DOM ID**: `proposals-modal`
- **Purpose**: Lists Ava's hiring requisitions and active testing authorization proposals requiring Human Boss sign-off.
- **Open Trigger**: Clicking `#btn-proposals` (`openProposalsModal()`).
- **Close Trigger**: Close button (`closeProposalsModal()`), Escape.
- **Escape Key**: Closes via generic `.modal` loop.
- **Click Outside**: Ignored.
- **Concurrency**: Base modal (`z-index: 100`). Can launch `#confirm-hire-modal` on top.
- **Identified Bug**: If `#confirm-hire-modal` is active and user hits Escape, both modals previously closed; now patched with explicit `confirm-hire-modal` check.

---

### Panel 8: `#confirm-hire-modal`
- **Canonical Name**: Candidate Hire Confirmation Dialog
- **DOM ID**: `confirm-hire-modal`
- **Purpose**: Final confirmation dialog displaying candidate compensation, department, role, and skills before executing recruitment.
- **Open Trigger**: Clicking "Hire" in `#proposals-modal` or `#hire-modal`.
- **Close Trigger**: "Cancel" button, "Confirm Hire" action, or Escape.
- **Escape Key**: Specifically handled in `keydown` listener to close ONLY this dialog without dismissing parent `#proposals-modal`.
- **Click Outside**: Ignored.
- **Concurrency**: Sub-modal (`z-index: 120`). Properly layers above parent.
- **Responsive Behavior**: Width `500px; max-width: 92vw`.

---

### Panel 9: `#deliverable-modal`
- **Canonical Name**: Security Deliverable & Audit Report Viewer
- **DOM ID**: `deliverable-modal`
- **Purpose**: Displays rendered client security audit reports, vulnerability findings, CVSS ratings, evidence links, and QA lead approval signatures.
- **Open Trigger**: Clicking "View Deliverable" on engagement cards.
- **Close Trigger**: Close button (`closeDeliverableModal()`), Escape.
- **Escape Key**: Closes via generic `.modal` loop.
- **Click Outside**: Ignored.
- **Responsive Behavior**: Width `880px; max-width: 96vw; max-height: 88vh`.

---

### Panel 10: `#workspace-modal`
- **Canonical Name**: Agent Sandbox File & Artifact Viewer
- **DOM ID**: `workspace-modal`
- **Purpose**: File tree and code viewer inspecting generated scripts, logs, and artifacts created by agents in their isolated workspace.
- **Open Trigger**: Clicking "Workspace" in more menu or dossier.
- **Close Trigger**: Close button (`closeWorkspaceModal()`), Escape.
- **Escape Key**: Closes via generic loop.
- **Click Outside**: Ignored.
- **Responsive Behavior**: Width `820px; max-width: 96vw; max-height: 88vh`.

---

### Panel 11: `#drink-modal`
- **Canonical Name**: Beach Tiki Bar Leisure Menu
- **DOM ID**: `drink-modal`
- **Purpose**: Interactive leisure ordering dialog (Piña Colada, Cold Coconut, Iced Matcha, Beach Brew) for character stamina recovery.
- **Open Trigger**: Clicking "Tiki Drinks" in more menu or physical Tiki bar proximity.
- **Close Trigger**: Close button (`closeDrinkModal()`), drink order selection, Escape.
- **Escape Key**: Closes via generic loop.
- **Click Outside**: Ignored.
- **Responsive Behavior**: Width `500px; max-width: 92vw`.

---

### Panel 12: `#slack-drawer`
- **Canonical Name**: Beach Comms / Agent Slack Drawer
- **DOM ID**: `slack-drawer`
- **Purpose**: Real-time team chat channels (#general, #security, #design, #incident-response) showing agent chatter and boss communications.
- **Open Trigger**: Clicking `#btn-slack` (`toggleSlackDrawer()`).
- **Close Trigger**: Close button, re-clicking `#btn-slack`, or Escape.
- **Escape Key**: Closes via `.drawer.open` removal.
- **Click Outside**: Persistent drawer, does not close on outside click.
- **Concurrency**: Docks on right side (`z-index: 90`), sharing coordinates with `#telemetry-drawer`.
- **Identified Bug**: Opening `#slack-drawer` while `#telemetry-drawer` is open creates awkward visual overlap. Should auto-close alternate right drawer on open.

---

### Panel 13: `#collab-modal`
- **Canonical Name**: Beach Whiteboard & Collaboration Table
- **DOM ID**: `collab-modal`
- **Purpose**: Displays collaborative brainstorming notes, active agents assembled at the collaboration table, and joint architectural specs.
- **Open Trigger**: Proximity interaction with physical Collab Table in 3D world or dropdown link.
- **Close Trigger**: Close button (`closeCollabModal()`), Escape.
- **Escape Key**: Closes via generic loop.
- **Click Outside**: Ignored.
- **Responsive Behavior**: Width `640px; max-width: 95vw`.

---

### Panel 14: `#employee-inspector-modal`
- **Canonical Name**: Agent Dossier & Live Inspector
- **DOM ID**: `employee-inspector-modal`
- **Purpose**: Deep agent inspection: active LLM provider/model, persona background, energy/focus/stress vitals, current task status, workstation location, and action buttons.
- **Open Trigger**: Clicking any agent mesh in 3D canvas (Three.js raycaster) or clicking agent card in `#agent-drawer`.
- **Close Trigger**: Close button (`closeEmployeeInspector()`), Escape.
- **Escape Key**: Closes via generic loop.
- **Click Outside**: Ignored.
- **Responsive Behavior**: Width `780px; max-width: 95%; max-height: 85vh`.

---

### Panel 15: `#task-inspector-modal`
- **Canonical Name**: Task Detail & Blocker Inspector
- **DOM ID**: `task-inspector-modal`
- **Purpose**: Granular task inspector: description, dependency chain, prerequisite tasks, attributable tool evidence, and status overrides.
- **Open Trigger**: Clicking task entry in Agent Dossier or TaskBoard.
- **Close Trigger**: Close button (`closeTaskInspector()`), Escape.
- **Escape Key**: Closes via generic loop.
- **Click Outside**: Ignored.
- **Responsive Behavior**: Width `740px; max-width: 95%; max-height: 85vh`.

---

### Panel 16: `#meeting-inspector-modal`
- **Canonical Name**: Physical Standup & Meeting Room Inspector
- **DOM ID**: `meeting-inspector-modal`
- **Purpose**: Displays physical meeting room status: active agenda, attending agents seated at table, live transcript stream, and meeting action items.
- **Open Trigger**: Proximity hint click or entering meeting terrace zone in first-person mode.
- **Close Trigger**: Close button (`closeMeetingModal()`), Escape.
- **Escape Key**: Closes via generic loop.
- **Click Outside**: Ignored.
- **Responsive Behavior**: Width `780px; max-width: 96vw; max-height: 90vh`.

---

### Panel 17: `#hire-modal`
- **Canonical Name**: Recruitment Center Modal
- **DOM ID**: `hire-modal`
- **Purpose**: Manual hiring interface allowing Boss to specify candidate role, department, salary budget, and required technical skills.
- **Open Trigger**: Clicking "Hire Employee" in Roster drawer.
- **Close Trigger**: Close button (`closeHireModal()`), submit button, Escape.
- **Escape Key**: Closes via generic loop.
- **Click Outside**: Ignored.
- **Responsive Behavior**: Width `620px; width: 95%`.

---

### Panel 18: `#memory-modal`
- **Canonical Name**: Corporate Vector Memory Bank
- **DOM ID**: `memory-modal`
- **Purpose**: Searchable index of company memory embeddings, post-mortems, security advisories, and historical decisions.
- **Open Trigger**: Clicking "Memories" in navigation more menu.
- **Close Trigger**: Close button (`closeMemoryModal()`), Escape.
- **Escape Key**: Closes via generic loop.
- **Click Outside**: Ignored.
- **Responsive Behavior**: Width `780px; max-width: 95%; max-height: 85vh`.

---

### Panel 19: `#integrations-modal`
- **Canonical Name**: Command Center / AI Provider Integrations Hub
- **DOM ID**: `integrations-modal`
- **Purpose**: Primary AI model provider control center: displays provider cards (Google Antigravity, Anthropic Claude Code, OpenCode, Gemini), connection health, model test actions, and CLI versions.
- **Open Trigger**: Clicking `#btn-command-center` or header provider status badges.
- **Close Trigger**: Close button (`closeIntegrationsModal()`), Escape.
- **Escape Key**: Closes via generic loop.
- **Click Outside**: Ignored.
- **Concurrency**: Base modal (`z-index: 100`). Serves as parent for `#connect-provider-modal` and `#auth-terminal-modal`.
- **Responsive Behavior**: Width `880px; max-width: 96vw; max-height: 88vh`.

---

### Panel 20: `#connect-provider-modal`
- **Canonical Name**: Custom AI Provider & Gateway Setup
- **DOM ID**: `connect-provider-modal`
- **Purpose**: Secondary configuration dialog for entering custom API base URLs, API keys, and endpoint configurations for AI providers.
- **Open Trigger**: Clicking "Configure" on a provider card.
- **Close Trigger**: Close button (`closeConnectProviderModal()`), save button, Escape.
- **Escape Key**: Closes via generic loop.
- **Click Outside**: Ignored.
- **Concurrency**: Elevated sub-modal (`z-index: 105`).
- **Identified Bug**: Pressing Escape closes both this configuration dialog AND the parent Command Center modal underneath.

---

### Panel 21: `#auth-terminal-modal`
- **Canonical Name**: Official Native CLI OAuth Authentication Terminal
- **DOM ID**: `auth-terminal-modal`
- **Purpose**: Official interactive authentication terminal with embedded xterm.js terminal emulator, 5-step visual stepper, OAuth link copy/launch, and authorization code submission.
- **Open Trigger**: Clicking "Sign in to Antigravity" or "Connect with Claude".
- **Close Trigger**: Close button (`closeAuthTerminal()`), "Cancel Login" button, Escape.
- **Escape Key**: Closes dialog AND tears down active PTY bridge session.
- **Click Outside**: Deliberately disabled to prevent accidental cancellation of an in-flight OAuth flow.
- **Concurrency**: Elevated sub-modal (`z-index: 115`).
- **Identified Bug**: Pressing Escape terminates the terminal AND closes the parent Command Center or Settings Center behind it.

---

### Panel 22: `#budgets-modal`
- **Canonical Name**: Model Routing, Spend Policy & Budget Management
- **DOM ID**: `budgets-modal`
- **Purpose**: Monthly spending limit configuration ($25.00 default), per-department budget caps, paid model execution toggles, and fallback provider routing rules.
- **Open Trigger**: Clicking `#budget-widget` in top navigation bar or settings link.
- **Close Trigger**: Close button (`closeBudgetModal()`), save button, Escape.
- **Escape Key**: Closes via generic loop.
- **Click Outside**: Ignored.
- **Responsive Behavior**: Width `860px; max-width: 96vw; max-height: 88vh`.

---

### Panel 23: `#manager-voice-overlay`
- **Canonical Name**: Manager Ava Voice & Conversational HUD Overlay
- **DOM ID**: `manager-voice-overlay`
- **Purpose**: Immersive full-screen executive interface: voice communication with Manager Ava, live speech recognition transcript, speech synthesis audio waveform, and quick delegation commands.
- **Open Trigger**: Proximity to Ava in first-person mode, pressing shortcut 'V', or clicking proximity HUD hint.
- **Close Trigger**: Close button (`closeManagerVoice()`), Escape key.
- **Escape Key**: Handled with dedicated priority block before generic modal loop.
- **Click Outside**: Ignored (covers entire viewport).
- **Concurrency**: Top-tier fullscreen overlay (`z-index: 2000`).
- **Responsive Behavior**: Full viewport overlay (`inset: 0`).

---

### Panel 24: `#settings-center-modal`
- **Canonical Name**: Unified Enterprise Settings Center
- **DOM ID**: `settings-center-modal`
- **Purpose**: Comprehensive configuration suite with sidebar tabs: AI Providers, Model Routing & Budgets, Design Intelligence Center, Graphics & Performance, Audio & Haptics, Account & Firm.
- **Open Trigger**: Clicking `#btn-settings` in top navigation or more menu.
- **Close Trigger**: Close button (`closeSettingsCenter()`), Escape.
- **Escape Key**: Closes via generic loop.
- **Click Outside**: Ignored.
- **Concurrency**: Base modal (`z-index: 100`). Serves as parent for design request/review sub-modals.
- **Responsive Behavior**: Width `880px; max-width: 96vw; max-height: 88vh`.

---

### Panel 25: `#modal-request-design`
- **Canonical Name**: Request Design System Intelligence Sub-Modal
- **DOM ID**: `modal-request-design`
- **Purpose**: Modal form allowing Boss to commission design research from `worker-designer` (e.g. Neo-Brutalism, Cyberpunk, Bauhaus palette generation).
- **Open Trigger**: Clicking "Request Design Work" button inside Design Intelligence Center tab.
- **Close Trigger**: Close button (`closeModal('modal-request-design')`), submit button, Escape.
- **Escape Key**: Closes via generic loop.
- **Click Outside**: Ignored.
- **Concurrency**: Layered sub-modal (`z-index: 130`).
- **Identified Bug**: Pressing Escape closes both this form and Settings Center simultaneously.

---

### Panel 26: `#modal-review-design`
- **Canonical Name**: Design Proposal Review & Governance Sub-Modal
- **DOM ID**: `modal-review-design`
- **Purpose**: Formal review dialog for Boss & QA Lead to inspect proposed color palettes, typography tokens, preview CSS variables, and approve/reject design systems.
- **Open Trigger**: Clicking "Review Proposal" in Design Intelligence Center.
- **Close Trigger**: Close button (`closeModal('modal-review-design')`), Approve/Reject action, Escape.
- **Escape Key**: Closes via generic loop.
- **Click Outside**: Ignored.
- **Concurrency**: Layered sub-modal (`z-index: 130`).
- **Identified Bug**: Pressing Escape closes both review dialog and Settings Center simultaneously.

---

### Panel 27: `#command-palette-modal`
- **Canonical Name**: Global Command Palette & Spotlight Search
- **DOM ID**: `command-palette-modal`
- **Purpose**: Keyboard-driven universal launcher (`Cmd+K` / `Ctrl+K`) for fuzzy-searching actions, design tokens, agents, navigation waypoints, and executing quick actions.
- **Open Trigger**: `Cmd+K` / `Ctrl+K` keyboard shortcut or clicking search icon.
- **Close Trigger**: Close button, clicking dimmed backdrop, pressing Escape.
- **Escape Key**: Handled with dedicated cleanup: closes palette and restores previous DOM focus.
- **Click Outside**: Handled properly via backdrop click listener.
- **Concurrency**: Top global utility overlay (`z-index: 2500`).
- **Responsive Behavior**: Width `640px; max-width: 92vw`.

---

## 4. Systemic Findings & Implementation Recommendations

### Issue A: Layered Modal Escape Dismissal (Stack Popping)
- **Current Behavior**: Pressing Escape triggers:
  ```javascript
  document.querySelectorAll('.modal').forEach(m => {
    if (m.style.display === 'flex') m.style.display = 'none';
  });
  ```
  If `#modal-request-design` (z-index 130) or `#auth-terminal-modal` (z-index 115) is open on top of `#settings-center-modal` (z-index 100), pressing Escape dismisses BOTH the sub-modal and the underlying parent modal at once.
- **Fix**: Implement a modal stack manager (`modalStack.pop()`). When Escape is pressed, dismiss ONLY the modal with the highest active `z-index`.

### Issue B: Backdrop / Outside-Click Dismissal
- **Current Behavior**: Clicking outside of modal boxes does nothing; users are forced to hunt for the tiny `✕` button in the top-right corner or hit Escape.
- **Fix**: Add a safe backdrop click handler for standard modals (`if (e.target === modal) closeModal(modal.id);`). Note: Intentionally exempt `#auth-terminal-modal` during active CLI login to prevent accidental session loss.

### Issue C: Mutual Exclusion for Right Drawers
- **Current Behavior**: `#telemetry-drawer` and `#slack-drawer` can both be marked `.open`, causing overlapping panels and broken horizontal scroll.
- **Fix**: When opening `#telemetry-drawer`, automatically remove `.open` from `#slack-drawer` (and vice versa).

### Issue D: Focus Trapping
- **Current Behavior**: When any modal is opened, keyboard focus remains in the main document. Pressing `Tab` moves focus to elements hidden behind the backdrop.
- **Fix**: Trap `Tab` navigation within the topmost modal box and return focus to the triggering element upon closure.

### Issue E: Header Overflow Impact on Navigation
- **Current Behavior**: On viewports <= 1920px without multi-row wrapping, `.nav-controls` is compressed to 0px width, rendering `#more-menu-btn`, `#btn-command-center`, and `#btn-settings` completely inaccessible from the header bar.
- **Fix**: Restructure `.top-nav` with responsive CSS flex rules, priority collapsing for telemetry pills, and two-tier wrapping under 1920px.
