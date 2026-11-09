# DESIGN.md — Agent Office on the Beach

> **Design System Specification, Multi-Theme Token Architecture & 3D Workplace Visual Invariants**

---

## 1. Design Philosophy & Architectural Invariants

The design system for **Agent Office on the Beach** merges high-density developer tooling (inspired by Obsidian and Linear) with an immersive, living 3D beach environment. The visual design follows five core principles:

1. **Restraint Over Cliché ("Anti-AI Slop")**: Strict avoidance of generic purple-to-blue gradients, floating cards-in-cards, and ungrounded decorative widgets. Visual emphasis is placed on typography hierarchy, subtle 1px borders, and contextual glass surfaces.
2. **Deterministic Token Cascading**: All UI styling flows through declared CSS custom properties on `:root` and dynamic `[data-theme="..."]` attributes. Direct hardcoded hex colors in layout components are strictly forbidden.
3. **Preservation of the 3D Beach Environment**: Design overlays, modals, and navigation controls frame and support the 3D beach simulation rather than replacing or obscuring it. The Three.js canvas, voxel character generator, furniture meshes, lighting, and First-Person Boss mode remain permanent invariants.
4. **Instant Zero-FOUC Cascading**: Theme preferences are loaded synchronously from `localStorage` (`beach_theme`) via inline pre-render bootstrap scripts, preventing flashes of unstyled content.
5. **Universal WCAG 2.2 AA Accessibility**: Strict contrast minimums (4.5:1 for body copy, 3:1 for large text), visible 2-layer focus rings for keyboard navigation, and full reduced-motion overrides.

---

## 2. Multi-Theme Token Architecture

The application supports four responsive themes selectable via the Command Palette (`⌘K`) or Settings Center (`#setting-opt-theme`):

```mermaid
graph TD
  Root[Theme Selector Bus] -->|Default| ThemeObsidian[Obsidian Onyx Dark]
  Root -->|Anthropic Style| ThemeClaude[Claude Warm Dark]
  Root -->|Minimalist High-Contrast| ThemeMidnight[Midnight Pure Dark]
  Root -->|Legacy Beach Deep| ThemeSlate[Midnight Slate]
```

### 2.1 Obsidian Onyx Dark (Default Theme — `:root`)
High-contrast graphite surfaces with vibrant violet accents, optimized for deep technical focus.
- **Base Background (`--bg`)**: `#141416`
- **Deep Layer Surface (`--bg-deep`)**: `#0e0e11`
- **Card Surface (`--bg-card`)**: `rgba(26, 26, 32, 0.95)`
- **Hover Surface (`--bg-card-hover`)**: `rgba(36, 36, 44, 0.95)`
- **Popover / Modal (`--bg-popover`)**: `rgba(20, 20, 25, 0.98)`
- **Subtle Border (`--border-subtle`)**: `rgba(255, 255, 255, 0.07)`
- **Default Border (`--border-default`)**: `rgba(255, 255, 255, 0.12)`
- **Primary Accent (`--accent`)**: `#8b5cf6` (Vibrant Violet)
- **Accent Glow (`--accent-glow`)**: `rgba(139, 92, 246, 0.3)`
- **Accent Subtle (`--accent-subtle`)**: `rgba(139, 92, 246, 0.14)`
- **Primary Text (`--text-primary`)**: `#f4f4f7`
- **Secondary Text (`--text-secondary`)**: `#a3a3ad`
- **Muted Text (`--text-muted`)**: `#71717d`
- **Focus Ring (`--color-ring`)**: `#8b5cf6`

### 2.2 Claude Warm Dark (`[data-theme="claude"]`)
Warm espresso-charcoal surfaces with terracotta copper accents and soft warm ivory copy.
- **Base Background (`--bg`)**: `#181715`
- **Deep Layer Surface (`--bg-deep`)**: `#121110`
- **Card Surface (`--bg-card`)**: `rgba(33, 31, 28, 0.95)`
- **Hover Surface (`--bg-card-hover`)**: `rgba(43, 41, 37, 0.95)`
- **Popover / Modal (`--bg-popover`)**: `rgba(25, 24, 22, 0.98)`
- **Subtle Border (`--border-subtle`)**: `rgba(240, 230, 215, 0.07)`
- **Default Border (`--border-default`)**: `rgba(240, 230, 215, 0.12)`
- **Primary Accent (`--accent`)**: `#d97757` (Anthropic Terracotta Copper)
- **Accent Glow (`--accent-glow`)**: `rgba(217, 119, 87, 0.3)`
- **Accent Subtle (`--accent-subtle`)**: `rgba(217, 119, 87, 0.14)`
- **Primary Text (`--text-primary`)**: `#f5f4ee` (Warm Ivory)
- **Secondary Text (`--text-secondary`)**: `#b8b4a8`
- **Muted Text (`--text-muted`)**: `#827e74`
- **Focus Ring (`--color-ring`)**: `#d97757`

### 2.3 Midnight Pure Dark (`[data-theme="midnight"]`)
Pure pitch graphite surfaces with electric indigo and steel accents.
- **Base Background (`--bg`)**: `#0a0a0c`
- **Deep Layer Surface (`--bg-deep`)**: `#060608`
- **Card Surface (`--bg-card`)**: `rgba(20, 20, 26, 0.95)`
- **Primary Accent (`--accent`)**: `#6366f1` (Indigo)
- **Accent Glow (`--accent-glow`)**: `rgba(99, 102, 241, 0.3)`
- **Primary Text (`--text-primary`)**: `#f8fafc`
- **Secondary Text (`--text-secondary`)**: `#94a3b8`

### 2.4 Midnight Slate (`[data-theme="slate"]`)
Deep oceanic navy slate with sky cyan accents for legacy command center compatibility.
- **Base Background (`--bg`)**: `#090d16`
- **Card Surface (`--bg-card`)**: `rgba(15, 23, 42, 0.85)`
- **Primary Accent (`--accent`)**: `#38bdf8` (Sky Blue)
- **Accent Glow (`--accent-glow`)**: `rgba(56, 189, 248, 0.3)`
- **Primary Text (`--text-primary`)**: `#f1f5f9`
- **Secondary Text (`--text-secondary`)**: `#94a3b8`

---

## 3. Typography & Spacing Scales

### 3.1 Type System
- **Primary Interface Font**: `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`
  - High legibility at small sizes (10px–13px) for dense data tables and telemetry streams.
- **Code & Monospace Font**: `'Consolas', 'Courier New', 'SFMono-Regular', Menlo, monospace`
  - Used for CIDR scopes, commit SHAs, token metrics, task IDs, and terminal buffers.
- **Scale**:
  - `Display / Modal Titles`: 18px–22px, Weight 700
  - `Card Headers & Category Titles`: 14px–15px, Weight 600
  - `Standard Interface Copy`: 12px–13px, Weight 400/500
  - `Metadata, Badges & Labels`: 10px–11px, Weight 600/700, Letter Spacing `0.5px`
  - `Micro Telemetry & Session IDs`: 9px–10px, Monospace

### 3.2 Spacing & Grid System
- Based on a strict **4px modular scale**:
  - `4px` (`xxs`): Badge padding, icon-text gap, border radii on chips.
  - `8px` (`xs`): Card padding internal rows, button padding, cluster gaps.
  - `12px` (`sm`): Standard element separation, modal sub-headers.
  - `16px` (`md`): Card interior padding, dialog gutters.
  - `24px` (`lg`): Section margins, top navbar margins.
- **Border Radii**:
  - `4px`: Chips, shortcut keys (`<kbd>`), small badges.
  - `6px`: Text inputs, select dropdowns, buttons.
  - `8px`: Standard `.settings-card`, `.decision-card`, HUD panels.
  - `12px`–`14px`: Large modal containers (`.modal-box`).

---

## 4. Component Patterns

### 4.1 Buttons (`.btn`, `.btn-enterprise`)
- **Primary Action (`.btn-primary`)**: High-contrast accent background (`var(--btn-primary-bg)`), white text, bold font, subtle glow shadow.
- **Glass Secondary (`.btn-glass`)**: Translucent background (`rgba(255, 255, 255, 0.05)`), subtle border (`var(--border-subtle)`), text color `var(--text-primary)`. Hover states raise background luminosity.
- **Destructive Action (`.btn-destructive`)**: Subtle red border, red text, background `rgba(239, 68, 68, 0.15)`.

### 4.2 Status Badges & Chips (`.badge`, `.pill-badge`)
- Semantically colored chip indicators with 10% opacity fills and 40% opacity 1px borders:
  - **Ready / Proven / Active**: Emerald (`#4ade80` / `#10b981`)
  - **Authenticating / Pending / Warning**: Amber (`#fbbf24` / `#f59e0b`)
  - **Error / Blocked / Destructive**: Red (`#ef4444`)
  - **Primary Provider**: Violet / Accent (`#8b5cf6` / `#d97757`)
  - **Optional / Secondary / Inactive**: Slate Muted (`#94a3b8`)

### 4.3 Navigation & Modals
- **Top Bar Workspace Switcher**: Segmented pill control (`Office`, `Workspace`, `Workforce`, `Intelligence`).
- **Global Search Button**: `#global-search-btn` with embedded `<kbd>⌘K</kbd>` badge opening the instant Command Palette.
- **Provider Readiness Cluster**: Real-time health pills (`⚡ GEMINI`, `⚡ ANTIGRAVITY`, `💻 OPENCODE`, `🌐 ROUTER`).
- **Settings Center (Obsidian 3-Pane Architecture)**:
  - Left Sidebar: Category navigation (12 categories across Preferences, AI & Workforce, Governance).
  - Center Canvas: Scrollable configuration view with typed form fields.
  - Right Rail: Contextual parameter explanations and diagnostic summaries.

---

## 5. Accessibility & Responsive Rules

### 5.1 Keyboard & Focus Visibility
- Universal visible 2-layer focus ring on all interactive elements:
  ```css
  :focus-visible {
    outline: none !important;
    box-shadow: 0 0 0 2px var(--bg-deep), 0 0 0 4px var(--color-ring) !important;
  }
  ```
- **Global Escape Key Dismissal**: All modals dismiss cleanly upon pressing `Escape`, returning focus to the triggering element and restoring pointer locks safely.

### 5.2 Reduced Motion Overrides
```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}
```

### 5.3 Multi-Viewport Responsive Matrix
- **Desktop (1920×1080)**: Full 3-pane Settings Center, expansive employee roster, unclipped HUD controls.
- **Laptop (1280×800)**: Compact personnel roster with two-level hierarchy, overflow action menus encapsulated in `⋯ More ▾` dropdown, responsive modal max-height (`88vh`).
- **Tablet (768×1024)**: Single-column settings canvas with mobile-friendly drawers, touch-sized buttons ($\ge 36\text{px}$).
- **Mobile (375×812)**: Bottom sheet interactions, minimized telemetry drawer.

---

## 6. 3D Beach Environment Preservation Invariants

Under no circumstances should 2D UI designs or external design frameworks modify or regress the following core 3D systems:
1. **Procedural Voxel Generation**: `VoxelCharacterGenerator` in `public/voxel-characters.js` maintaining exact limb hierarchies and block aesthetics.
2. **Kinematic Animation Machine**: 9-state animation machine (`idle`, `walk`, `run`, `type`, `read`, `sit`, `stand`, `celebrate`, `thinking`) with ground-velocity-coupled leg swinging.
3. **Seating Math & Physical Alignment**: Pelvis cushion alignment at $y = 0.52\text{m}$ relative to chair base ($y = 3.32\text{m}$ world), clamped thigh excursion ($|x| \le 0.16\text{m} < 0.25\text{m}$ armrest clearance), and screen facing angle ($\text{deskRot} + \pi$).
4. **Circadian Lighting**: Sun/sky color transitions between Midday ($0.9$ intensity), Dusk ($0.65$ intensity with orange horizon), and Night ($0.25$ intensity with moonlight), supplemented by 5 departmental downlights.
5. **Camera Presets & Boss Mode**: Verified presets (`overview`, `office`, `cafeteria`, `boardroom`, `engineering`, `research`, `qa`, `manager`) and WASD first-person controller with collision boundaries and head-mesh invisibility.

