---
name: design:hallmark-floor
description: Enforces non-waivable frontend design invariants including strict token declarations, CSS transition safety, overflow controls, focus indicators, and behavior-preserving redesign audits.
department: Quality Assurance
role: Quality Assurance Lead
version: 2.0.0
provenance: Selective vendor snapshot from github.com/nutlope/hallmark (skills/hallmark) commit 407fa689f4a276f2fd389208d271d0fef08f5058
license: MIT
attribution: Copyright (c) 2025 Hassaan Pasha (nutlope)
allowedTools: ["css_token_linter", "browser_capture", "file_system"]
---

# Hallmark Floor & CSS Safety

Enforce a hard visual quality floor against default LLM visual slop, guaranteeing that all generated interfaces look designed and intentional.

## The Non-Waivable Floor
1. **Token Discipline**: Every color and font must route through custom properties declared at `:root` or explicit theme blocks. No naked hex codes in components.
2. **CSS Safety**: NEVER `transition: all`. Never animate `width`, `height`, `top`, or `left`. Explicitly declare transitioning properties (`transition: opacity 150ms ease, transform 150ms ease`).
3. **Accessibility**: Every interactive control must have an instant visible `:focus-visible` indicator and a `prefers-reduced-motion: reduce` override.
4. **Layout Bounds**: No horizontal scroll on body (`overflow-x: clip`). Container widths must be capped and centered on wide displays.
5. **3D Preservation**: Modals, HUD indicators, and drawer overlays must respect the 3D beach office canvas and First-Person mode viewport.

## Never
- Never use `transition: all` or animate layout box-model dimensions.
- Never hardcode color values outside the declared CSS token system.
- Never remove focus rings without accessible focus replacements.
- Never use purple-to-blue gradients or emoji icons in enterprise layouts.

