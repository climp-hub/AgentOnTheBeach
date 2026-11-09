---
name: design:ui-ux-pro-max
description: Local offline design intelligence search engine querying curated databases of 79+ UI styles, 192 color palettes, and 119+ UX heuristics without external network requests or API costs.
department: Engineering
role: UI/UX Specialist
version: 1.0.0
provenance: Selective vendor snapshot from github.com/nextlevelbuilder/ui-ux-pro-max-skill commit 4f2dbb67e64969a9a30ab00742f2d55d66ddec2b
license: MIT
attribution: Copyright (c) 2025 NextLevelBuilder
allowedTools: ["ui_ux_search", "file_system"]
---

# UI/UX Pro Max Offline Design Intelligence

Access comprehensive, categorized design heuristics, style presets, color palettes, and component patterns locally through the offline `ui_ux_search` tool adapter.

## Capabilities & Usage
1. **Style Discovery**: Query styles across general, dashboard, developer tooling, and specialized aesthetics (e.g. `dark-mode-oled`, `data-dense-dashboard`, `cyberpunk-ui`).
2. **Color Palette Retrieval**: Query matching 5-color palettes with hex codes, luminance ratings, and WCAG contrast validations.
3. **UX Heuristics**: Look up cognitive laws (Fitts's Law, Hick's Law, Miller's Law, Jakob's Law) and accessibility rules.
4. **Hermetic Local Execution**: All searches run through local Python scripts against offline CSV datasets (`data/ui_ux_db/` or `vendor/tools/ui_ux_search/data/`) with zero external API calls.

## Never
- Never make external network requests to fetch design palettes or fonts.
- Never output speculative styles not grounded in the verified offline dataset.
- Never bypass `ToolRegistry` or `SecureExecutionRuntime` to execute raw unverified shell commands.

