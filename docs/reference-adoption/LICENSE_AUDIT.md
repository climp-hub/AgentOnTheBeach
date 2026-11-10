# Multi-Repository Open-Source License & Legal Compliance Audit

**Repository:** `climp-hub/AgentOnTheBeach`  
**Date:** 2026-11-09  
**Author:** Independent Architecture & Security Reviewer (Antigravity)  
**Primary Engineer:** Claude Code  
**Architecture Approver:** ChatGPT  
**Working Baseline:** `d583a004106672fb0e6923b004a0095be2c45973`  

---

## Executive Summary

This document establishes the authoritative legal and intellectual property compliance audit for all external references evaluated for integration into **Agent on the Beach**. 

Every repository has been inspected directly from its root `LICENSE` file. Clear compliance boundaries are established between **Permissive MIT** projects (where code reuse and pattern adaptation are permitted under standard attribution) and **Restricted Noncommercial** projects (where source code and asset adoption are strictly prohibited).

```
+-----------------------------------------------------------------------------------------------------------------------------+
|                                              MASTER LICENSE COMPLIANCE MATRIX                                               |
+---+------------------------------------+--------------------------+-----------------------+------------------+--------------+
| # | Repository                         | License Identifier       | Copyright Owner(s)    | Permitted Use    | Code Copying |
+---+------------------------------------+--------------------------+-----------------------+------------------+--------------+
| 1 | fathah/hermes-office               | MIT License              | Luke The Dev (2026)   | Pattern / Code   | ✅ ALLOWED   |
| 2 | JuniorXcoder/hermes-virtual-office | MIT License              | Contributors (2026)   | Pattern / Code   | ✅ ALLOWED   |
| 3 | AgentSystemLabs/agent-office       | MIT License              | AgentSystemLabs (2026)| Pattern / Code   | ✅ ALLOWED   |
| 4 | ajsahni/agents-office              | PolyForm Noncommercial   | Sahni.ai (2026)       | Research Only    | ❌ FORBIDDEN |
|   |                                    | + Additional Terms       |                       | (Concepts Only)  |              |
| 5 | NosytLabs/agent-office             | MIT License              | Teknium / Nous (2026) | Pattern / Code   | ✅ ALLOWED   |
| 6 | outsourc-e/hermes-workspace        | MIT License              | Eric / outsourc-e     | Pattern / Code   | ✅ ALLOWED   |
| 7 | NousResearch/hermes-agent (Found.) | MIT License              | Nous Research (2025)  | Pattern / Code   | ✅ ALLOWED   |
+---+------------------------------------+--------------------------+-----------------------+------------------+--------------+
```

---

## 1. Deep Dive: `ajsahni/agents-office` Restriction Analysis

### 1.1 Applicable License Text & Exact Terms
The repository `ajsahni/agents-office` contains a bespoke licensing agreement combining the **PolyForm Noncommercial License 1.0.0** with four explicit licensor restrictions:

```markdown
# Agents Office — licence
Agents Office is a product of Sahni.ai (https://sahni.ai), made by AJ Sahni.
It is licensed to you under the PolyForm Noncommercial License 1.0.0 reproduced below,
together with the Required Notices and the additional terms from the licensor in this file.

## Additional terms from the licensor (Sahni.ai)
1. Name and mark. "Agents Office", "Sahni.ai" and the sahni.ai_ wordmark are Sahni.ai's names and marks.
2. No renaming or rebranding. You may not rename Agents Office, present it under another name or brand,
   or present it as your own work or as your company's product.
3. Not part of another product or system. You may not adapt Agents Office to drive, display or front
   another agent system, workforce, platform or product, or bundle it with one, whether it is yours
   or a third party's. Using the connectors you have set up in Claude Code, as the software is designed
   to, is not affected.
4. Permission. Anything these terms do not allow needs written permission from Sahni.ai: aj@sahni.ai.
```

### 1.2 Legal Analysis & Impact Assessment
1. **Commercial Restriction (PolyForm Noncommercial 1.0.0):**
   - The PolyForm Noncommercial license strictly forbids any commercial use, commercial distribution, or use within a business context without an explicit commercial license. Because Agent on the Beach is developed as a cybersecurity firm enterprise product, incorporating any PolyForm code would infect the codebase with non-commercial restrictions.
2. **Anti-Fronting & Anti-Bundling Clause (Term 3):**
   - Term 3 explicitly prohibits adapting the software to *"drive, display or front another agent system, workforce, platform or product, or bundle it with one"*.
   - Integrating any part of `ajsahni/agents-office` into Agent on the Beach (which is itself an agent workforce platform) constitutes an unambiguous breach of this clause.
3. **No Rebranding Clause (Term 2):**
   - Term 2 prohibits renaming the software or presenting it as part of another company's product.

### 1.3 Strict Clean-Room Rules for `ajsahni/agents-office`
To guarantee absolute intellectual property hygiene:
- **Rule CR-1 (Zero Code Adoption):** Not a single function, file, snippet, utility, or data structure from `ajsahni/agents-office` may be copied, adapted, translated, or referenced in `src/` or `public/`.
- **Rule CR-2 (Zero Asset Adoption):** No 3D models, textures, stylesheets, or icons from `ajsahni/agents-office` may be imported.
- **Rule CR-3 (Independent Conceptual Clean-Room):** High-level functional concepts (e.g. classifying user corrections into standing rules vs one-offs) are general architectural paradigms. Any implementation in Agent on the Beach must be authored completely from scratch within our own existing `ContinuousLearningLifecycle.ts` and `ThreeLayerMemoryManager.ts` interfaces without inspecting or mirroring Sahni.ai's source code.

---

## 2. Permissive MIT License Audit

The remaining six repositories are licensed under the standard, permissive **MIT License**.

### 2.1 License Grants & Permissions
Under the MIT License, users are granted permission to:
- Deal in the Software without restriction.
- Use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies.
- Adapt patterns, algorithms, and code into proprietary or open-source projects.

### 2.2 Mandatory MIT Compliance Obligations
To comply fully with the MIT License when adopting code or components:
1. **Preserve Copyright Notices:** The original copyright notice and permission notice must be retained in all copies or substantial portions of the software.
2. **Disclaimer Preservation:** The standard MIT warranty disclaimer (`WITHOUT WARRANTY OF ANY KIND...`) must accompany any imported code.
3. **Third-Party Attribution File:** Maintain an authoritative `docs/THIRD_PARTY_LICENSES.md` file listing all adopted components, upstream repository URLs, commit SHAs, and original author notices.

### 2.3 Upstream MIT Copyright Register

```
+------------------------------------+------------------------------------------------------------------------+
| Repository                         | Verbatim Copyright Line                                                |
+------------------------------------+------------------------------------------------------------------------+
| fathah/hermes-office               | Copyright (c) 2026 Luke The Dev                                        |
| JuniorXcoder/hermes-virtual-office | Copyright (c) 2026 Hermes Virtual Office Contributors                  |
| AgentSystemLabs/agent-office       | Copyright (c) 2026 AgentSystemLabs                                     |
| NosytLabs/agent-office             | Copyright (c) 2026 Teknium / Nous Research                             |
| outsourc-e/hermes-workspace        | Copyright (c) 2026 Eric (outsourc-e)                                   |
| NousResearch/hermes-agent          | Copyright (c) 2025 Nous Research                                       |
+------------------------------------+------------------------------------------------------------------------+
```

---

## 3. Dependency & Transitive License Audit

When adopting specific libraries or algorithms from the MIT references, we must also audit their key third-party dependencies:

| Package / Library | Informing Reference | License | Compliance Verdict |
|---|---|---|---|
| `@lydell/node-pty` | `AgentSystemLabs/agent-office` | MIT | ✅ Permitted. Standard node pseudo-terminal library. |
| `@xterm/headless` | `AgentSystemLabs/agent-office` | MIT | ✅ Permitted. Terminal buffer serializer for headless testing. |
| `@excalidraw/excalidraw`| `AgentSystemLabs/agent-office` | MIT | ⚠️ Heavy dependency. Do not import framework; use SVG/HTML canvas. |
| `@react-three/rapier`| `outsourc-e/hermes-workspace` | Apache 2.0 | ⚠️ Heavy physics dependency. Our native Spatial Hash Grid is already lighter and faster. |
| `sqlite3` (Python stdlib)| `NosytLabs/agent-office` | Public Domain | ✅ Permitted. Native standard library, zero external bloat. |
| `@noble/ed25519` | `fathah/hermes-office` | MIT | ✅ Permitted. Lightweight zero-dependency cryptographic signing. |

---

## 4. Enforcement Checklist for Developers & Agents

Before any future adoption PR or code modification is accepted:
- [ ] Has the source been verified as originating from an MIT-licensed reference?
- [ ] Is `ajsahni/agents-office` completely excluded from the commit diff?
- [ ] Has the upstream copyright notice been placed at the head of any adopted source file?
- [ ] Has the adopted component been recorded in `docs/reference-adoption/` documentation?
- [ ] Does the implementation avoid dragging in heavy transitive dependencies?
- [ ] Has the test suite verified that no restricted code or third-party assets are present?
