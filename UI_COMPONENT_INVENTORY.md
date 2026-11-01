# Enterprise UI Component Inventory & Implementation Catalog

**Document Version**: 1.0.0  
**Phase**: UI Modernization & Enterprise Design System Refactoring  
**Date**: November 1, 2026  
**Target Application**: Agent Office on the Beach (Command Center HUD)  
**Primary References**: [shadcn-ui](https://ui.shadcn.com), [tremor](https://tremor.so)

---

## 1. Overview & Architectural Alignment

This document catalogs the standardized enterprise components implemented for Agent Office on the Beach. All components conform to the design tokens specified in [`UI_DESIGN_SYSTEM.md`](UI_DESIGN_SYSTEM.md) and eliminate the ad-hoc styles documented in [`UI_DESIGN_SYSTEM_AUDIT.md`](UI_DESIGN_SYSTEM_AUDIT.md).

The component inventory is structured for high operational density, robust accessibility (WCAG 2.2 AA), and complete compatibility with the underlying Three.js runtime.

---

## 2. Standardized Component Catalog

### 2.1 Buttons (`.btn-enterprise`)

Buttons are standardized into 5 semantic variants and 3 size scales. All buttons include `focus-visible` ring indicators, active state depression, and disabled state styling.

```css
/* Core Button Base */
.btn-enterprise {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-family: inherit;
  font-size: 12px;
  font-weight: 500;
  line-height: 1;
  border-radius: var(--radius-md);
  border: 1px solid transparent;
  cursor: pointer;
  transition: all 0.15s ease-in-out;
  white-space: nowrap;
  user-select: none;
  text-decoration: none;
}

.btn-enterprise:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px var(--bg-deep), 0 0 0 4px var(--color-ring);
}

.btn-enterprise:disabled {
  opacity: 0.5;
  cursor: not-allowed;
  pointer-events: none;
}
```

#### Variants:
1. **Primary (`.btn-primary`)**:
   - Background: `var(--color-primary)` (`#38bdf8`)
   - Text: `#09090b` (zinc-950, high contrast 11:1)
   - Border: `rgba(255, 255, 255, 0.2)`
   - Usage: Main executive actions (`Approve Hire & Provision Workstation`, `Authorize Scope`).
2. **Secondary (`.btn-secondary`)**:
   - Background: `var(--bg-muted)` (`rgba(39, 39, 42, 0.9)`)
   - Text: `var(--text-primary)` (`#f4f4f5`)
   - Border: `var(--border-default)` (`rgba(255, 255, 255, 0.14)`)
   - Usage: Defer actions, cancel buttons, modal close.
3. **Outline (`.btn-outline`)**:
   - Background: `transparent`
   - Text: `var(--text-secondary)` (`#a1a1aa`)
   - Border: `var(--border-default)`
   - Hover: Background `var(--bg-muted)`, Text `var(--text-primary)`
   - Usage: Secondary filters, refresh buttons, inspector triggers.
4. **Destructive (`.btn-destructive`)**:
   - Background: `rgba(239, 68, 68, 0.15)`
   - Text: `#f87171`
   - Border: `rgba(239, 68, 68, 0.35)`
   - Usage: Disconnect provider, reject requisition, emergency war room.
5. **Ghost (`.btn-ghost`)**:
   - Background: `transparent`
   - Text: `var(--text-secondary)`
   - Border: `transparent`
   - Hover: Background `rgba(255, 255, 255, 0.06)`, Text `var(--text-primary)`
   - Usage: Header close buttons (`✕`), icon buttons.

---

### 2.2 Badges & Status Indicators (`.badge-enterprise`)

Pills and status tags are standardized into consistent visual heights (`20px`) with semantic color backgrounds:

```css
.badge-enterprise {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  padding: 2px 7px;
  border-radius: var(--radius-full);
  border: 1px solid transparent;
  line-height: 1.3;
}

.badge-default     { background: rgba(255, 255, 255, 0.08); color: var(--text-primary); border-color: var(--border-subtle); }
.badge-primary     { background: rgba(56, 189, 248, 0.14); color: #38bdf8; border-color: rgba(56, 189, 248, 0.3); }
.badge-success     { background: rgba(16, 185, 129, 0.14); color: #34d399; border-color: rgba(16, 185, 129, 0.3); }
.badge-warning     { background: rgba(245, 158, 11, 0.14); color: #fbbf24; border-color: rgba(245, 158, 11, 0.3); }
.badge-destructive { background: rgba(239, 68, 68, 0.14); color: #f87171; border-color: rgba(239, 68, 68, 0.3); }
.badge-purple      { background: rgba(168, 85, 247, 0.14); color: #c084fc; border-color: rgba(168, 85, 247, 0.3); }
```

---

### 2.3 Executive Metric KPI Strip (`.kpi-strip`)

Inspired by Tremor metric cards: compact, tabular alignment, clear labels, and subtle neutral borders:

```html
<div class="enterprise-kpi-grid">
  <div class="kpi-card">
    <div class="kpi-label">Pending Scope</div>
    <div class="kpi-value text-warning" id="kpi-pending-scope">0</div>
    <div class="kpi-hint">Authorizations required</div>
  </div>
  <div class="kpi-card">
    <div class="kpi-label">Recruitment Req</div>
    <div class="kpi-value text-purple" id="kpi-pending-hires">1</div>
    <div class="kpi-hint">Requisitions in queue</div>
  </div>
  <div class="kpi-card">
    <div class="kpi-label">Active Engagements</div>
    <div class="kpi-value text-primary" id="kpi-active-eng">0</div>
    <div class="kpi-hint">In security testing</div>
  </div>
  <div class="kpi-card">
    <div class="kpi-label">Active Headcount</div>
    <div class="kpi-value text-success" id="kpi-headcount">9</div>
    <div class="kpi-hint">Voxel agents onboarded</div>
  </div>
</div>
```

---

### 2.4 Structured Decision Card (`.decision-card`)

Replaces the informal recruitment card in `#proposals-modal`:
1. **Header**: Role Title, Department pill, Seniority badge, Headcount impact tag (`+1 Headcount`).
2. **Body**:
   - Structured **Justification / Workload** block with clear typography.
   - **Competency & Required Skills** tags.
   - **Resource & Operational Impact Disclosure**: Explains compute token consumption, desk construction on beach deck, and ongoing operational cost.
3. **Action Bar**:
   - Secondary button: `Defer / Review Scope` (non-destructive deferral).
   - Primary button: `Approve Hire & Provision Workstation` (triggers confirmation step).

```html
<div class="decision-card">
  <div class="decision-card-header">
    <div class="decision-card-title-group">
      <span class="badge-enterprise badge-purple">Recruitment Requisition</span>
      <h3 class="decision-card-title">Security Operations Lead</h3>
      <div class="decision-card-meta">
        <span>Department: <b>Security Operations</b></span>
        <span>Seniority: <b>Lead / Specialist</b></span>
      </div>
    </div>
    <span class="badge-enterprise badge-warning">+1 Headcount</span>
  </div>
  <div class="decision-card-body">
    <div class="decision-info-row">
      <span class="decision-info-label">Justification:</span>
      <span class="decision-info-text">Pentesting workload exceeds active Lead review bandwidth.</span>
    </div>
    <div class="decision-skills-row">
      <span class="badge-enterprise badge-default">Burp Suite</span>
      <span class="badge-enterprise badge-default">Network Recon</span>
      <span class="badge-enterprise badge-default">Evidence Review</span>
    </div>
    <div class="decision-consequences-box">
      <svg class="lucide-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
      <span><b>Operational Impact:</b> Approval provisions a physical 3D workstation on the beach deck, allocates background LLM inference capacity, and increments active organizational payroll.</span>
    </div>
  </div>
  <div class="decision-card-actions">
    <button class="btn-enterprise btn-outline" onclick="deferRecruitmentProposal(...)">
      <svg class="lucide-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
      Defer / Review Later
    </button>
    <button class="btn-enterprise btn-primary" onclick="openConfirmHireModal(...)">
      <svg class="lucide-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>
      Approve Hire & Provision Workstation
    </button>
  </div>
</div>
```

---

### 2.5 Executive Confirmation Modal (`#confirm-hire-modal`)

Provides the mandatory governance confirmation gate before executing irreversible provisioning:
- **Title**: `Confirm Personnel Onboarding`
- **Candidate Summary**: Name, department, role, allocation.
- **Resource Commitments**: Explicit acknowledgment of workstation building and compute allocation.
- **Actions**: `Cancel / Return` (secondary) vs `Confirm Onboarding & Build Workstation` (primary).

---

### 2.6 Resilient Learning Telemetry Component & Error Boundary

Addresses the `"Learning telemetry offline: The string did not match the expected pattern."` issue:
1. **Safe DOM Lookups**: Strictly uses `document.getElementById(id)` or `CSS.escape(id)` to eliminate syntax errors on dynamic IDs.
2. **Safe Date Formatting**:
   ```javascript
   function safeFormatTime(timestamp) {
     if (!timestamp) return '--:--';
     const d = new Date(timestamp);
     return isNaN(d.getTime()) ? '--:--' : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
   }
   ```
3. **Enterprise Error State with Correlation ID**:
   When telemetry fails, it displays:
   - Diagnostic Code: `ERR-TEL-001` (traceable to learning stream)
   - Status: `Stream Offline / Degraded`
   - User-Friendly Hint: `Autonomous learning loop running in offline mode. Local cache active.`
   - Interactive `↻ Retry Connection` button.

---

## 3. WCAG 2.2 AA Accessibility Specifications

1. **Tab Trapping & Focus Return**: Opening a dialog captures tab navigation; closing restores focus to the triggering element.
2. **Keyboard Dismiss**: The `Escape` key closes the topmost modal dialog.
3. **Visible Focus**: All interactive controls present `box-shadow: 0 0 0 2px var(--bg-deep), 0 0 0 4px var(--color-ring)`.
4. **Contrast**: Normal text achieves >= 6.0:1 contrast on dark zinc surfaces.

