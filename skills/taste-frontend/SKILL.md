---
name: design:taste-frontend
description: Frontend art direction guidelines for high-taste developer tools and web applications. Enforces anti-slop principles, one section per screen, equal edges, real assets, subtle micro-interactions, and high-density typography hierarchy.
department: Engineering
role: UI/UX Specialist
version: 2.5.1
provenance: Selective vendor snapshot from github.com/Leonxlnx/taste-skill commit f6b76575f949707b4e3c37cd86cb44b0b98643e8
license: MIT
attribution: Copyright (c) 2025 Leon (Leonxlnx)
allowedTools: ["css_token_linter", "browser_capture", "file_system"]
---

# Taste Frontend Art Direction

Build user interfaces with out-of-distribution craft, intentional typography hierarchy, and restrained aesthetic discipline.

## House Rules & Principles
1. **No generic AI aesthetics**: Strict avoidance of rainbow/purple-to-blue gradients, floating cards-in-cards, and ungrounded decorative widgets.
2. **Deterministic Token Cascading**: All UI styling flows through declared CSS custom properties on `:root` and dynamic `[data-theme="..."]` attributes.
3. **Preservation of the 3D Beach Simulation**: Overlays and modal controls frame and support the Three.js beach simulation rather than obscuring it.
4. **Equal Edges & Content Rhythm**: Consistent horizontal gutters, proportional padding, and single-screen section boundaries.
5. **Micro-Interactions with Intent**: Subtle 1px translucent borders (`rgba(255, 255, 255, 0.09)`), 2px hover card lifts, and instant keyboard focus rings.

## Never
- Never use ungrounded purple-to-blue gradients or generic AI card-in-card patterns.
- Never use `transition: all` or animate layout properties (`width`, `height`, `top`, `left`).
- Never hardcode hex color codes directly in component markup.
- Never alter or replace the Three.js canvas, voxel character hierarchies, or seating alignments.

