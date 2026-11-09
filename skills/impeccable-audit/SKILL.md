---
name: design:impeccable-audit
description: Structured frontend critique and polish verification system classifying issues across P0 to P3 design severities, enforcing design token discipline, responsive layouts, and visual hierarchy.
department: Quality Assurance
role: Quality Assurance Lead
version: 4.8.0
provenance: Selective vendor snapshot from github.com/pbakaus/impeccable (plugin/skills/impeccable) commit 687bc381bc9091bf252c0a05303640561014a425
license: Apache-2.0
attribution: Copyright (c) 2025 Paul Bakaus (pbakaus)
allowedTools: ["pixelmatch_diff", "browser_capture", "file_system"]
---

# Impeccable Design Critique & Audit

Audit proposed frontend user interface changes to guarantee professional polish, eliminate visual clutter, and verify alignment with DESIGN.md and PRODUCT.md.

## Severity Classification
- **P0 Blocker**: Layout broken, unreadable text, broken theme cascading, inaccessible contrast (< 3:1), clipping critical controls.
- **P1 Major**: Misaligned elements, jarring font-size jumps, missing hover states, inconsistent border radii.
- **P2 Minor**: Spacing deviation from 4px modular scale, suboptimal padding on smaller viewports.
- **P3 Polish**: Subtle micro-interaction enhancements, smoother hover transition timing.

## Core Rules
- Refinement preserves; redesign replaces. Refinement keeps incumbent identity, behavior, and copy.
- Visual authority is grounded in evidence. Missing documentation does not make a project greenfield.
- Always check the rendered layout across desktop (1920x1080), laptop (1280x800), tablet (768x1024), and mobile (375x812).

## Never
- Never approve a change with blocking P0 or P1 design issues.
- Never alter the 3D beach office rendering loop or character postures during a frontend UI audit.
- Never allow finding authors to peer-review or approve their own audit findings.

