---
name: design:web-guidelines
description: Evaluates frontend user interfaces and web applications against industry-standard accessibility, contrast, touch targets, and responsive layout guidelines, outputting concise findings in file and line format.
department: Quality Assurance
role: Quality Assurance Lead
version: 1.0.0
provenance: Selective vendor snapshot from github.com/vercel-labs/agent-skills (skills/web-design-guidelines) commit 1a2c79d4e6c4a2283dc2c614b6538cbe1ed5ca62
license: Apache-2.0
attribution: Copyright (c) 2025 Vercel, Inc.
allowedTools: ["a11y_linter", "dom_inspector", "file_system"]
---

# Web Interface & Accessibility Guidelines

Review web markup, component trees, and CSS stylesheets for compliance with Web Interface Guidelines and WCAG 2.2 AA standards.

## Audit Workflow
1. Inspect target source files, DOM trees, and rendered layouts.
2. Check color contrast ratios: minimum 4.5:1 for standard body copy, 3:1 for large display headers and interactive icons.
3. Validate keyboard accessibility: every clickable element must have `:focus-visible` styling and valid keyboard tab navigation.
4. Verify form controls have associated `<label>` elements with matching identifiers.
5. Report issues in terse `filename:linenumber - [Severity] Issue description` format.

## Never
- Never approve a frontend component with inaccessible contrast (< 4.5:1 for body copy).
- Never remove visible focus indicators without providing an accessible alternative.
- Never use non-semantic elements (`div`, `span`) for interactive controls without proper ARIA roles and keyboard listeners.
- Never modify production source code directly during an audit pass.

