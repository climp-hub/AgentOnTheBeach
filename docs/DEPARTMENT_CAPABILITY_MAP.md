# Department & Capability Mapping: Headcount to Agent Office on the Beach

## 1. Architectural Alignment Principles

Agent Office on the Beach operates as an autonomous cybersecurity firm and AI systems engineering studio. Rather than duplicating departments or importing functions irrelevant to our mission, we map Headcount's 16 functions directly into our existing 7 core departments.

```
Agent Office on the Beach (7 Departments)        Headcount 16-Department Library
─────────────────────────────────────────────    ────────────────────────────────
1. Executive                                  ◄── executive, corporate-strategy, finance
2. Security Operations                        ◄── security
3. Engineering & Automation                   ◄── technology, product
4. Research & Threat Intelligence             ◄── data-analytics, research
5. Quality Assurance & Reporting              ◄── security-review, legal-risk-review, pmo
6. IT & Operations                            ◄── it-operations, operations
7. HR & Recruitment                           ◄── people
```

---

## 2. Department-by-Department Mapping

### 2.1 Executive
- **Agent Office Subsystem**: `dept-exec` (Led by `mgr-ava` — Ava Stone, General Manager & Chief of Operations).
- **Headcount Source**: `executive`, `corporate-strategy`, and `finance`.
- **Existing Coverage**: Client intake, scope authorization, proposals queue, model routing, budget allocation, executive meetings.
- **Adopted Capabilities**:
  - `executive:agent-hierarchy`: Subagent surface mapping and delegation rules.
  - `executive:ceo-advisor`: Socratic assumption pressure-testing before task dispatch.
  - `finance:unit-economics`: Token consumption and compute cost forecasting.
- **Excluded Non-Core Capabilities**: `corporate-strategy:mergers-and-acquisitions`, `executive:fundraising-and-investor-relations`.

### 2.2 Security Operations (SecOps)
- **Agent Office Subsystem**: `dept-secops` (Led by `lead-marcus` — Marcus Brody, Director of Security Operations; Specialist: `qa-chloe` — Chloe Bennett).
- **Headcount Source**: `security`.
- **Existing Coverage**: Reconnaissance, network scanning, CVE verification, proof-of-concept testing, pentest engagements.
- **Adopted Capabilities & Native Skills**:
  - `secops:threat-modeling`: Design-time STRIDE/trust boundary threat modeling.
  - `secops:web-vapt`: Web application vulnerability assessment and penetration testing (OWASP Top 10, CWE checks).
  - `secops:network-pentest`: Network penetration testing and port/service discovery.
  - `secops:active-directory-audit`: Domain privilege escalation and ACL auditing.
  - `secops:vulnerability-management`: Vulnerability scanning, CVE prioritization, remediation SLAs.
  - `secops:pcap-forensics`: Digital forensics and PCAP packet traffic analysis.
  - `secops:drone-forensics`: Drone forensics, firmware signal decoding, REA analysis.
  - `secops:malware-analysis`: Static and dynamic binary reverse engineering.
- **Reviewer-Class Pairing**: Work produced in SecOps is audited independently by `Quality Assurance & Reporting` / `security-review`.

### 2.3 Engineering & Automation
- **Agent Office Subsystem**: `dept-eng` (Led by `lead-alex` — Alex Chen, Principal Engineering Lead; Specialist: `dev-devon` — Devon Vance).
- **Headcount Source**: `technology`.
- **Existing Coverage**: System architecture, API integration, OpenCode/Claude Code dispatch, Redis locks, DAG task execution.
- **Adopted Capabilities & Native Skills**:
  - `eng:backend-systems`: Distributed systems, queueing, locking, concurrency.
  - `eng:api-design`: Resilient REST/WS API contracts with backwards compatibility.
  - `eng:code-review-verification`: Static analysis, linting, test-driven development, and completion verification.
  - `eng:ai-workflow-architect`: Agent tool chaining, MCP integrations, autonomous workflows.
- **Excluded Non-Core Capabilities**: `technology:prompt-optimizer` (handled directly in system prompts).

### 2.4 Research & Threat Intelligence
- **Agent Office Subsystem**: `dept-research` (Led by `lead-elena` — Dr. Elena Rostova; Specialists: `res-leo` — Leo Zhang, `res-zara` — Zara Bloom).
- **Headcount Source**: `data-analytics` and `executive:ai-research-analyst`.
- **Existing Coverage**: Threat intelligence gathering, CVE telemetry, MITRE ATT&CK mapping, AI model research.
- **Adopted Capabilities & Native Skills**:
  - `research:ai-evaluation`: Red teaming, prompt injection resilience, safety benchmarking, model drift detection.
  - `research:threat-intelligence`: Adversary TTP analysis, IOC extraction, campaign attribution.

### 2.5 Quality Assurance & Reporting (Reviewer-Class)
- **Agent Office Subsystem**: `dept-qa` (Led by `lead-marcus` acting as QA Architect / Reviewer-Class Specialist).
- **Headcount Source**: `security-review`, `legal-risk-review`, `pmo:dependency-and-risk-management`.
- **Existing Coverage**: Independent review (`author !== reviewer`), deliverable markdown formatting, evidence checking.
- **Adopted Capabilities & Reviewer-Class Roles**:
  - `security-review`: Permanently read-only security review. Audits authorization boundaries, data leakage, and cryptographic integrity. Blocking findings are non-overrulable by the developer/lead.
  - `legal-risk-review`: Verifies compliance with engagement authorization, CIDR scopes, data privacy, and safe-harbor rules.

### 2.6 IT & Operations
- **Agent Office Subsystem**: `dept-itops` (Specialist: `ops-mira` — Mira Lin).
- **Headcount Source**: `it-operations` and `operations`.
- **Existing Coverage**: Server deployment, WebSocket telemetry, environment variables, local sandbox execution.
- **Adopted Capabilities & Native Skills**:
  - `itops:deployment-security`: Container isolation, least-privilege service accounts, secret redaction, immutable backups.
  - `itops:cloud-administration`: Port and host binding, health checks, server recovery.

### 2.7 HR & Recruitment
- **Agent Office Subsystem**: Integrated recruitment engine (`src/core/HRPipeline.ts`).
- **Headcount Source**: `people`.
- **Existing Coverage**: Candidate sourcing, technical rubric evaluation, Boss sign-off, dynamic employee onboarding.
- **Adopted Capabilities**:
  - `people:compensation-and-leveling`: Role leveling (Junior, Senior, Lead, Director).

---

## 3. Capabilities Excluded as Irrelevant to Our Mission

Headcount is a general corporate catalog covering e-commerce, consumer apps, and marketing. We intentionally exclude:
- **Demand Generation**: `paid-advertising`, `app-store-optimization`, `cold-outreach`, `influencer-marketing`.
- **Marketing**: `social-media-management`, `podcasting`, `merchandising`.
- **Customer Experience**: `churn-prevention`, `nps-surveys`, `loyalty-programs`.
- **Verticals**: `education`, `industrial-manufacturing`.

By excluding these, we keep our skill matching sharp, bounded, and focused on **offensive security, defensive engineering, and AI systems architecture**.

