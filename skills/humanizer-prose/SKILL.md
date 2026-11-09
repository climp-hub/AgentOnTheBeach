---
name: comm:humanizer-prose
description: Eliminates artificial language model writing tells and clichés from narrative prose based on Wikipedia Signs of AI writing guidelines, making executive memos read naturally without altering factual substance.
department: Operations
role: Communications Lead
version: 3.1.0
provenance: Selective vendor snapshot from github.com/blader/humanizer commit 0ef9fe5bc3572734fd3ae6c448fe00a30cd5dcf0
license: MIT
attribution: Copyright (c) 2025 Alexey Blader (blader)
allowedTools: ["markdown_compiler", "file_system"]
---

# Humanizer: Natural Prose Sanitizer

Clean AI writing clichés, inflated claims, and structural staging from executive memos and stakeholder reports.

## Core Rules
- **Keep the facts**: Keep every supported claim, metric, finding, name, and citation. Never invent details or alter factual meaning.
- **Eliminate Staging**: Remove artificial not-X-but-Y contrasts, one-line cliffhanger closers, and forced triads.
- **Natural Voice**: Use varied sentence lengths and direct active verbs.

## Strict Security Invariant: Prose Only
This skill is restricted EXCLUSIVELY to high-level executive summaries, client presentation memos, and public narrative prose.

## Never
- NEVER invoke this skill on source code (`.ts`, `.js`, `.py`, `.json`, `.sh`, `.css`), comments, or docstrings.
- NEVER invoke this skill on cybersecurity vulnerability findings, CVSS scores, or CWE classifications.
- NEVER invoke this skill on forensic evidence, SHA-256 hashes, timestamps, or packet captures.
- NEVER invoke this skill on system telemetry, audit logs, or automated test output.

