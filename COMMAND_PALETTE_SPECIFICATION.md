# Global Command Palette — Specification & Interaction Model

**Document Version**: 1.0.0  
**Phase**: UI/UX Modernization & Enterprise Settings Center  
**Date**: November 1, 2026  
**Author**: Antigravity Autonomous Systems Architecture Team  
**Design Influences**: Linear Command Palette (`Cmd+K`), Raycast, shadcn/ui `Command` Primitive  
**Target Application**: Agent Office on the Beach (Autonomous AI Workforce Management Platform)

---

## 1. Overview & Objectives

The Global Command Palette (`#command-palette-modal`) provides a unified, keyboard-first navigation and operational command interface across the entire Agent Office on the Beach platform.

### Objectives:
- Fast, instant search (< 10ms response) without network round-trips.
- Keyboard-only navigation (`↑`, `↓`, `Enter`, `Esc`).
- Unified indexing across:
  1. **Navigation & Workspaces** (Office, Workspace, Workforce, Intelligence)
  2. **Settings Categories** (All 12 categories in Centralized Settings Center)
  3. **Workforce Personnel** (Ava Stone, Marcus Brody, Alex Chen, Devon Vance, etc.)
  4. **Operational Actions** (Talk to Ava, Dispatch Task, Coffee Break, Standup, Tiki Bar)
  5. **Camera & Scene Presets** (Office View, Full Island, Mission Control, First-Person Boss Mode)
- Safe execution: Sensitive administrative actions trigger authorization dialogs rather than executing unvalidated mutations.

---

## 2. Keyboard Shortcuts & Triggers

| Trigger Mechanism | Key Combination / Event | Action |
|---|---|---|
| **macOS Global Shortcut** | `Cmd + K` | Opens Command Palette; focuses input; selects all text. |
| **Windows / Linux Global Shortcut**| `Ctrl + K` | Opens Command Palette; focuses input; selects all text. |
| **Quick Slash Trigger** | `/` (when not in an input/textarea) | Opens Command Palette with immediate search focus. |
| **Navbar Search Pill** | Click `#global-search-btn` | Opens Command Palette. |
| **Up Arrow** | `ArrowUp` | Moves active selection up; cycles to bottom if at top. |
| **Down Arrow** | `ArrowDown` | Moves active selection down; cycles to top if at bottom. |
| **Enter** | `Enter` | Executes or navigates to selected item; closes palette. |
| **Escape** | `Escape` | Closes palette immediately without action. |

---

## 3. Command Index Taxonomy

```javascript
const COMMAND_REGISTRY = [
  // --- Workspaces & Views ---
  { id: 'view-office', title: 'Office View', category: 'Navigation', shortcut: '1', action: () => setCameraView('office') },
  { id: 'view-overview', title: 'Full Island Overview', category: 'Navigation', shortcut: '2', action: () => setCameraView('overview') },
  { id: 'view-mission-control', title: 'Mission Control', category: 'Navigation', action: () => setCameraView('mission_control') },
  { id: 'view-first-person', title: 'Boss First-Person Mode', category: 'Navigation', shortcut: 'FP', action: () => enterFirstPersonMode() },
  { id: 'view-tasks', title: 'Task Inspector & Mission Board', category: 'Navigation', shortcut: 'T', action: () => openTaskInspectorModal() },
  { id: 'view-engagements', title: 'Cybersecurity Engagements', category: 'Navigation', action: () => openEngagementsModal() },
  { id: 'view-proposals', title: 'Executive Proposals & Approvals', category: 'Navigation', action: () => openProposalsModal() },

  // --- Settings Center Categories ---
  { id: 'set-general', title: 'Settings: General Preferences', category: 'Settings', action: () => openSettingsCategory('general') },
  { id: 'set-appearance', title: 'Settings: Appearance & Theme', category: 'Settings', action: () => openSettingsCategory('appearance') },
  { id: 'set-workspace', title: 'Settings: Workspace & Audio', category: 'Settings', action: () => openSettingsCategory('workspace') },
  { id: 'set-providers', title: 'Settings: AI Provider Connections', category: 'Settings', action: () => openSettingsCategory('providers') },
  { id: 'set-routing', title: 'Settings: Model Routing Policies', category: 'Settings', action: () => openSettingsCategory('routing') },
  { id: 'set-workforce', title: 'Settings: Agents & Workforce', category: 'Settings', action: () => openSettingsCategory('workforce') },
  { id: 'set-voice', title: 'Settings: Voice Interface', category: 'Settings', action: () => openSettingsCategory('voice') },
  { id: 'set-security', title: 'Settings: Security & Execution Sandbox', category: 'Settings', action: () => openSettingsCategory('security') },
  { id: 'set-integrations', title: 'Settings: Integrations Hub', category: 'Settings', action: () => openSettingsCategory('integrations') },
  { id: 'set-learning', title: 'Settings: Continuous Learning Engine', category: 'Settings', action: () => openSettingsCategory('learning') },
  { id: 'set-budgets', title: 'Settings: Usage & Budget Caps', category: 'Settings', action: () => openSettingsCategory('budgets') },
  { id: 'set-diagnostics', title: 'Settings: Developer & Diagnostics', category: 'Settings', action: () => openSettingsCategory('diagnostics') },

  // --- Operational Actions ---
  { id: 'act-ava', title: 'Talk to Ava Stone (Executive Dialogue)', category: 'Actions', shortcut: 'E', action: () => openManagerVoice() },
  { id: 'act-dispatch', title: 'Dispatch New Initiative', category: 'Actions', action: () => openDispatchModal() },
  { id: 'act-intake', title: 'New Scope Intake (CIDR/URL)', category: 'Actions', action: () => openEngagementIntakeModal() },
  { id: 'act-hire', title: 'Hire Specialist Agent', category: 'Actions', action: () => openHireModal() },
  { id: 'act-break', title: 'Toggle Coffee Break / Beach Chill', category: 'Actions', action: () => toggleCoffeeBreak() },
  { id: 'act-standup', title: 'Call Morning Pier Standup', category: 'Actions', action: () => callMorningStandup() },
  { id: 'act-sound', title: 'Toggle Ocean Ambient Sound', category: 'Actions', action: () => toggleOceanSound() },
  { id: 'act-fullscreen', title: 'Toggle Fullscreen Mode', category: 'Actions', action: () => toggleFullscreen() },

  // --- Workforce Agents ---
  { id: 'agent-ava', title: 'Ava Stone (General Manager & Executive)', category: 'Workforce', action: () => focusAgent('mgr-ava') },
  { id: 'agent-marcus', title: 'Marcus Brody (Director of Security Ops)', category: 'Workforce', action: () => focusAgent('sec-lead-marcus') },
  { id: 'agent-alex', title: 'Alex Chen (Principal Engineering Lead)', category: 'Workforce', action: () => focusAgent('eng-lead-alex') },
  { id: 'agent-devon', title: 'Devon Vance (Senior Software Engineer)', category: 'Workforce', action: () => focusAgent('eng-devon') },
  { id: 'agent-mira', title: 'Mira Lin (IT & Infrastructure Ops)', category: 'Workforce', action: () => focusAgent('it-mira') },
  { id: 'agent-elena', title: 'Dr. Elena Rostova (Head of Threat Intelligence)', category: 'Workforce', action: () => focusAgent('res-lead-elena') }
];
```

---

## 4. UI Layout & Accessibility (WCAG 2.2 AA)

1. **Dialog Dimensions**: `width: 620px; max-width: 94vw; max-height: 480px;`.
2. **Search Input**:
   - High contrast input (`#18181b` surface, `#f4f4f5` text).
   - Clear icon button (`✕`) when input is populated.
   - Placeholder: `Type a command, setting, agent, or project... (Press ESC to close)`
3. **Results List**:
   - Virtual or clean DOM list grouped by category header (`Navigation`, `Settings`, `Actions`, `Workforce`).
   - Active item highlighted with `background: rgba(56, 189, 248, 0.15); border-left: 3px solid #38bdf8;`.
   - Scroll follows active element smoothly (`scrollIntoView({ block: 'nearest' })`).
4. **Footer Keyboard Legend**:
   - `[↑↓] Navigate` • `[↵] Select` • `[ESC] Dismiss`

