# Enterprise Design System Specifications

**Document Version**: 1.0.0  
**Phase**: UI Modernization & Enterprise Design System Refactoring  
**Date**: November 1, 2026  
**Target Application**: Agent Office on the Beach (Autonomous AI Workforce Management Platform)  
**Design Philosophy**: Restrained, data-dense, accessible, and professional enterprise SaaS aesthetic inspired by [shadcn-admin](https://github.com/satnaing/shadcn-admin) and [tremor](https://github.com/tremorlabs/tremor).

---

## 1. Design Principles

1. **Information First**: Visual styling must support rapid decision-making by human executives and operators. Form follows function; decorative elements must never obscure status, metrics, or risk indicators.
2. **Restrained Enterprise Aesthetic**: Move away from prototype-era neon glows, heavy glassmorphism blurs, and emoji soup. Adopt neutral zinc/slate foundations with intentional semantic accents.
3. **Data Density with Breathing Room**: Maintain compact tabular layouts, legible typography, and structured decision cards using a rigorous 4px spacing scale.
4. **Accessible by Default (WCAG 2.2 AA)**: All interactive elements feature visible 2-layer focus rings, contrast ratios exceeding 4.5:1, ARIA dialog roles, and full keyboard navigation.
5. **Seamless 3D & 2D Coexistence**: The 2D Command Center HUD frames and complements the underlying Three.js beach office without obstructing visibility or competing with voxel character lighting.

---

## 2. Design Tokens

### 2.1 Color Palette

#### Base & Neutral Surfaces (Dark Mode Primary)
| Token Name | CSS Custom Property | Hex / RGBA Value | Semantic Usage |
|---|---|---|---|
| **Background Deep** | `--bg-deep` | `#09090b` (zinc-950) | App root, code blocks, deep contrast surfaces |
| **Surface Card** | `--bg-card` | `rgba(24, 24, 27, 0.94)` (zinc-900) | Modals, drawers, card backgrounds |
| **Surface Card Hover** | `--bg-card-hover` | `rgba(39, 39, 42, 0.94)` (zinc-800) | Card hover states, active list items |
| **Surface Popover** | `--bg-popover` | `rgba(18, 18, 20, 0.98)` | Dropdown menus, tooltips, dialogs |
| **Surface Muted** | `--bg-muted` | `rgba(39, 39, 42, 0.60)` | Table headers, secondary blocks, disabled inputs |
| **Border Subtle** | `--border-subtle` | `rgba(255, 255, 255, 0.08)` | Section dividers, subtle card outlines |
| **Border Default** | `--border-default` | `rgba(255, 255, 255, 0.14)` | Modal borders, standard component bounds |
| **Border Strong** | `--border-strong` | `rgba(255, 255, 255, 0.24)` | Active focus borders, high-priority cards |
| **Text Primary** | `--text-primary` | `#f4f4f5` (zinc-100) | Headings, primary metrics, active text |
| **Text Secondary** | `--text-secondary`| `#a1a1aa` (zinc-400) | Labels, descriptions, table column headers |
| **Text Muted** | `--text-muted` | `#71717a` (zinc-500) | Timestamps, empty state captions, hints |

#### Semantic Status & Accent Colors
| Semantic Meaning | Token Name | Hex Value | Badge Tint (12% bg) | Border Tint (30%) |
|---|---|---|---|---|
| **Primary / Interactive** | `--color-primary` | `#38bdf8` (sky-400) | `rgba(56, 189, 248, 0.12)` | `rgba(56, 189, 248, 0.30)` |
| **Success / Approved** | `--color-success` | `#10b981` (emerald-500) | `rgba(16, 185, 129, 0.12)`| `rgba(16, 185, 129, 0.30)`|
| **Warning / Defer** | `--color-warning` | `#f59e0b` (amber-500) | `rgba(245, 158, 11, 0.12)` | `rgba(245, 158, 11, 0.30)` |
| **Destructive / Error** | `--color-destructive` | `#ef4444` (red-500) | `rgba(239, 68, 68, 0.12)` | `rgba(239, 68, 68, 0.30)` |
| **Executive / Ava** | `--color-executive` | `#818cf8` (indigo-400) | `rgba(129, 140, 248, 0.12)`| `rgba(129, 140, 248, 0.30)`|
| **Focus Ring** | `--color-ring` | `#38bdf8` (sky-400) | N/A | Outer 2px box-shadow ring |

---

### 2.2 Typography Scale

The typography scale uses `system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif` with numerical tabular alignment (`font-variant-numeric: tabular-nums`) for metrics.

| Token | Font Size | Line Height | Font Weight | Letter Spacing | Example Usage |
|---|---|---|---|---|---|
| `text-2xs` | 10px | 14px | 500 / 600 | +0.05em (caps) | Small pill badges, micro timestamps |
| `text-xs` | 11px | 16px | 400 / 500 | +0.02em | Secondary metadata, card captions |
| `text-sm` | 12px | 18px | 400 / 500 | normal | Standard body text, table cell contents |
| `text-base` | 13px | 20px | 500 / 600 | -0.01em | Navigation items, form input text, card titles |
| `text-md` | 15px | 22px | 600 | -0.01em | Modal subheadings, requisition titles |
| `text-lg` | 17px | 24px | 600 / 700 | -0.02em | Modal primary titles, section headers |
| `text-xl` | 20px | 28px | 700 | -0.03em | Primary KPI metric numbers |
| `text-2xl`| 24px | 32px | 700 | -0.03em | Executive hero counters |

---

### 2.3 Spacing & Grid System

All margins, paddings, and layout gaps adhere to a 4px modular scale:
- `--space-1`: `4px` (Micro gaps between icon and text)
- `--space-2`: `8px` (Standard intra-card element gap, button padding-y)
- `--space-3`: `12px` (Card padding, button padding-x, toolbar spacing)
- `--space-4`: `16px` (Modal section gaps, grid gaps, container margins)
- `--space-5`: `20px` (Modal internal padding)
- `--space-6`: `24px` (Major layout structural padding)
- `--space-8`: `32px` (Drawer separation)

---

### 2.4 Border Radius Scale

- `--radius-sm`: `4px` (Small tags, code blocks, micro badges)
- `--radius-md`: `6px` (Buttons, form inputs, dropdown items)
- `--radius-lg`: `8px` (Cards, dialog containers, drawer corners)
- `--radius-xl`: `12px` (Modal outer dialog box)
- `--radius-full`: `9999px` (Status indicators, avatar pills)

---

### 2.5 Shadows & Elevation

- `--shadow-sm`: `0 1px 2px 0 rgba(0, 0, 0, 0.4)` (Standard buttons, small cards)
- `--shadow-md`: `0 4px 6px -1px rgba(0, 0, 0, 0.5), 0 2px 4px -2px rgba(0, 0, 0, 0.4)` (Dropdowns, active cards)
- `--shadow-lg`: `0 10px 15px -3px rgba(0, 0, 0, 0.7), 0 4px 6px -4px rgba(0, 0, 0, 0.5)` (Modals, drawers)
- `--modal-backdrop`: `rgba(0, 0, 0, 0.70)` with `backdrop-filter: blur(4px)`

---

### 2.6 Iconography System (Lucide SVG Standard)

To replace emoji decorations (`⚖️`, `🛡️`, `👥`, `✅`, `🔄`, `✕`), all icons adhere to the official Lucide SVG conventions:
- Dimension: `16px × 16px` (inline with text) or `18px × 18px` (headers)
- Stroke Width: `2px`
- Stroke Linecap / Linejoin: `round`
- Colors: `currentColor` (inherits from button or badge context)

```html
<!-- Example: Standard Lucide SVG Template -->
<svg class="lucide-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
  <!-- path data -->
</svg>
```

#### Core Enterprise Icon Library:
1. **Scale / Governance**: `Scale` (Replaces `⚖️`)
2. **Shield / Security**: `Shield` (Replaces `🛡️`)
3. **Users / Personnel**: `Users` (Replaces `👥`)
4. **Check / Approve**: `Check` (Replaces `✅`)
5. **Refresh / Sync**: `RefreshCw` (Replaces `🔄` / `↻`)
6. **Close / Dismiss**: `X` (Replaces `✕`)
7. **Clock / Time**: `Clock` (Replaces `⏰`)
8. **Sparkles / AI**: `Sparkles` (Replaces `✨`)
9. **Alert / Warning**: `AlertTriangle` (Replaces `⚠️`)
10. **Info / Telemetry**: `Activity` (Replaces `⚡`)

---

## 3. Component Design Rules & Anti-Patterns

### ❌ Anti-Patterns Strictly Forbidden:
- **Neon Cyberpunk Glowing Shadows**: `box-shadow: 0 0 15px #38bdf8` creates visual fatigue and blurs text readability.
- **Emoji Headers & Action Labels**: Buttons like `✅ Approve Hire & Build Workstation` look like prototype buttons; use crisp Lucide SVG icons with clear typography: `<svg class="lucide-check">...</svg> Approve Hire`.
- **Arbitrary Modal Dimensions**: Modals must never exceed `760px` in width or `82vh` in height unless displaying full-width code diffs.
- **Single-Click Irreversible Actions**: High-consequence mutations (such as provisioning an agent or unblocking high-risk tasks) must require an explicit confirmation dialog.
- **Unformatted Raw Timestamps**: Never display raw UNIX timestamps or ISO strings without localized, accessible formatting.

