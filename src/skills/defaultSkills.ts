import { SkillDefinition } from './types';

export const DEFAULT_SKILLS: SkillDefinition[] = [
  {
    id: 'secops:threat-modeling',
    name: 'Threat Modeling & Trust Boundary Analysis',
    description: 'Identifies what could go wrong in a system before it is built or changed — assets worth attacking, entry points, trust boundaries, STRIDE threats, and mitigating controls. Use this during feature design, prior to security reviews, or when evaluating architecture changes.',
    department: 'Security Operations',
    role: 'Security Architect',
    triggers: ['threat model', 'stride', 'trust boundary', 'data flow diagram', 'attack surface', 'security design'],
    requiredCapabilities: ['threat-modeling', 'architecture-review', 'risk-analysis'],
    allowedTools: ['file_system', 'code_audit', 'web_search'],
    outputContract: {
      format: 'markdown',
      requiredSections: ['Data Flow & Trust Boundaries', 'Threat Enumeration (STRIDE)', 'Risk Prioritization', 'Mitigations']
    },
    requiredEvidence: 'artifact',
    riskClassification: 'medium',
    approvalRequirements: 'independent_qa',
    version: '1.0.0',
    provenance: 'Native Agent Office implementation inspired by Headcount threat-modeling patterns',
    license: 'MIT',
    attribution: 'Pattern derived from Chris Brock (Headcount) and Adam Shostack threat modeling principles',
    authorities: [
      {
        name: 'OWASP Threat Dragon & Modeling',
        url: 'https://owasp.org/www-community/Threat_Modeling',
        authorityFor: 'Application threat modeling methodologies and categorization',
        licenseNotice: 'CC BY-SA 4.0 - cite and reference only'
      },
      {
        name: 'MITRE ATT&CK',
        url: 'https://attack.mitre.org/',
        authorityFor: 'Adversary tactics and technique taxonomy',
        licenseNotice: 'Free to use with attribution'
      }
    ],
    neverConstraints: [
      'Never model the system as designed rather than as built',
      'Never assume internal or loopback traffic is unconditionally trusted',
      'Never accept "the framework handles that" without verifying concrete configuration'
    ]
  },
  {
    id: 'secops:web-vapt',
    name: 'Web Application Vulnerability Assessment & Pentesting',
    description: 'Assesses web applications and APIs for exploitable security flaws — OWASP Top 10 vulnerabilities, authentication and session bypasses, injection attacks, and authorization privilege escalations. Use this for authorized pentests and web security assessments.',
    department: 'Security Operations',
    role: 'Application Security Specialist',
    triggers: ['web pentest', 'vapt', 'owasp', 'sql injection', 'xss', 'ssrf', 'csrf', 'idor', 'jwt audit', 'auth bypass'],
    requiredCapabilities: ['web-security', 'penetration-testing', 'vulnerability-assessment'],
    allowedTools: ['http_probe', 'file_system', 'web_search'],
    outputContract: {
      format: 'markdown',
      requiredSections: ['Assessment Scope & Targets', 'Vulnerabilities Identified', 'Proof of Concept Steps', 'Remediation Guidelines']
    },
    requiredEvidence: 'execution',
    riskClassification: 'high',
    approvalRequirements: 'independent_qa',
    version: '1.0.0',
    provenance: 'Native Agent Office implementation adhering to ScopeValidator controls',
    license: 'MIT',
    attribution: 'Agent Office on the Beach Cybersecurity Suite',
    authorities: [
      {
        name: 'OWASP Top 10 2021',
        url: 'https://owasp.org/Top10/',
        authorityFor: 'Web application vulnerability categories and testing guides',
        licenseNotice: 'CC BY-SA 4.0'
      }
    ],
    neverConstraints: [
      'Never test targets outside the authorized engagement CIDR/domain scope',
      'Never execute destructive exploits or data modification without explicit written authorization',
      'Never report a finding without a verifiable, reproducible proof of concept'
    ]
  },
  {
    id: 'secops:network-pentest',
    name: 'Network Infrastructure Penetration Testing',
    description: 'Probes network perimeters, internal subnets, open ports, and exposed daemon services within authorized CIDR boundaries to identify misconfigurations and reachable attack vectors. Use this during infrastructure security assessments and perimeter audits.',
    department: 'Security Operations',
    role: 'Penetration Tester',
    triggers: ['network pentest', 'port scan', 'dns recon', 'perimeter audit', 'subnet probe', 'service discovery'],
    requiredCapabilities: ['network-security', 'penetration-testing', 'port-scanning'],
    allowedTools: ['dns_recon', 'http_probe', 'port_scan'],
    outputContract: {
      format: 'markdown',
      requiredSections: ['Target Network Scope', 'Exposed Services Inventory', 'Network Weaknesses', 'Hardening Recommendations']
    },
    requiredEvidence: 'execution',
    riskClassification: 'high',
    approvalRequirements: 'independent_qa',
    version: '1.0.0',
    provenance: 'Native Agent Office implementation',
    license: 'MIT',
    attribution: 'Agent Office on the Beach Security Engineering',
    neverConstraints: [
      'Never scan unauthorized subnets or cloud provider metadata endpoints',
      'Never saturate bandwidth or conduct volumetric denial-of-service tests'
    ]
  },
  {
    id: 'secops:active-directory-audit',
    name: 'Active Directory & Identity Security Assessment',
    description: 'Evaluates enterprise identity architectures, Active Directory domains, Kerberos configurations, privileged groups, and ACL delegation paths for privilege escalation risks. Use this for internal directory audits and identity governance reviews.',
    department: 'Security Operations',
    role: 'Identity & Access Specialist',
    triggers: ['active directory', 'kerberos', 'kerberoasting', 'bloodhound', 'domain privilege', 'ldap audit', 'gpo analysis'],
    requiredCapabilities: ['identity-security', 'active-directory', 'privilege-analysis'],
    allowedTools: ['file_system', 'code_audit'],
    outputContract: {
      format: 'markdown',
      requiredSections: ['Domain Architecture Overview', 'Identity Misconfigurations', 'Privilege Escalation Paths', 'Remediation Steps']
    },
    requiredEvidence: 'artifact',
    riskClassification: 'high',
    approvalRequirements: 'independent_qa',
    version: '1.0.0',
    provenance: 'Native Agent Office implementation',
    license: 'MIT',
    attribution: 'Agent Office on the Beach Identity Security Team',
    neverConstraints: [
      'Never perform unauthorized credential dumping in live production environments',
      'Never modify domain GPOs directly without rollback snapshot'
    ]
  },
  {
    id: 'secops:vulnerability-management',
    name: 'Vulnerability Management & Remediation Tracking',
    description: 'Runs the lifecycle from weakness discovery to verified remediation — ingesting scanner reports, triaging by CVSS and real-world exploitability, assigning SLAs, and coordinating patch deployment. Use this to maintain vulnerability posture and patch tracking.',
    department: 'Security Operations',
    role: 'Vulnerability Analyst',
    triggers: ['vulnerability management', 'cve triage', 'patch sla', 'cvss scoring', 'epss prioritization', 'remediation tracking'],
    requiredCapabilities: ['vulnerability-management', 'cvss-analysis', 'patch-management'],
    allowedTools: ['file_system', 'code_audit', 'web_search'],
    outputContract: {
      format: 'markdown',
      requiredSections: ['Vulnerability Inventory', 'Triage & Exploitability Analysis', 'Remediation SLA Targets', 'Verification Plan']
    },
    requiredEvidence: 'qa_approval',
    riskClassification: 'medium',
    approvalRequirements: 'lead_approval',
    version: '1.0.0',
    provenance: 'Native Agent Office implementation adapted from Headcount vulnerability-management',
    license: 'MIT',
    attribution: 'Chris Brock (Headcount) and FIRST CVSS SIG guidelines',
    neverConstraints: [
      'Never prioritize vulnerabilities purely by raw CVSS score without evaluating reachability and real-world exploitability (EPSS/KEV)',
      'Never close a vulnerability record without verified proof that the fix was deployed'
    ]
  },
  {
    id: 'secops:pcap-forensics',
    name: 'Digital Forensics & Packet Traffic Analysis',
    description: 'Inspects captured network packets (PCAP/PCAPNG), decodes protocol handshakes, extracts exfiltrated artifacts, and reconstructs malicious command-and-control communication streams. Use this during incident investigations and deep packet forensic audits.',
    department: 'Security Operations',
    role: 'Digital Forensics Specialist',
    triggers: ['pcap', 'pcap analysis', 'packet capture', 'traffic analysis', 'wireshark forensic', 'network forensics', 'traffic reconstruction', 'c2 beaconing'],
    requiredCapabilities: ['digital-forensics', 'pcap-analysis', 'traffic-inspection'],
    allowedTools: ['file_system', 'web_search'],
    outputContract: {
      format: 'markdown',
      requiredSections: ['Capture Metadata & Timeframe', 'Protocol Breakdown', 'Suspicious Sessions & Payloads', 'Forensic Timeline']
    },
    requiredEvidence: 'artifact',
    riskClassification: 'medium',
    approvalRequirements: 'independent_qa',
    version: '1.0.0',
    provenance: 'Native Agent Office implementation integrating with REA packet analysis capabilities',
    license: 'MIT',
    attribution: 'Agent Office on the Beach DFIR Unit',
    neverConstraints: [
      'Never disclose intercepted personal data or decrypted credentials in unredacted reports',
      'Never tamper with source capture files; maintain cryptographic hashes for evidence integrity'
    ]
  },
  {
    id: 'secops:drone-forensics',
    name: 'Drone & Unmanned Hardware Forensics',
    description: 'Extracts and analyzes volatile telemetry, flight logs, firmware binaries, and communication link signals from unmanned aerial systems (drones) and IoT devices. Use this for hardware firmware reverse engineering and drone forensics.',
    department: 'Security Operations',
    role: 'Hardware & Drone Forensics Specialist',
    triggers: ['drone forensics', 'flight log analysis', 'mavlink', 'uav telemetry', 'firmware extraction', 'hardware forensic'],
    requiredCapabilities: ['hardware-forensics', 'drone-telemetry', 'firmware-analysis'],
    allowedTools: ['file_system', 'web_search'],
    outputContract: {
      format: 'markdown',
      requiredSections: ['Device & Flight Metadata', 'Extracted Telemetry & Waypoints', 'Firmware Integrity Observations', 'Forensic Findings']
    },
    requiredEvidence: 'artifact',
    riskClassification: 'medium',
    approvalRequirements: 'independent_qa',
    version: '1.0.0',
    provenance: 'Native Agent Office implementation aligned with REA signal/firmware decoding tools',
    license: 'MIT',
    attribution: 'Agent Office on the Beach Technical Investigations',
    neverConstraints: [
      'Never flash or write to drone memory without full read-only chip backup',
      'Never operate RF transmitters without compliant Faraday isolation'
    ]
  },
  {
    id: 'secops:malware-analysis',
    name: 'Reverse Engineering & Malware Analysis',
    description: 'Decompiles and reverse engineers suspicious binaries, scripts, and bytecode using static and dynamic analysis to uncover malicious intent, persistence mechanisms, and command-and-control infrastructure. Use this for malware triage and disassembly.',
    department: 'Security Operations',
    role: 'Reverse Engineering Specialist',
    triggers: ['malware analysis', 'reverse engineer', 'decompile binary', 'disassembly', 'ghidra', 'pe inspection', 'elf analysis'],
    requiredCapabilities: ['reverse-engineering', 'malware-analysis', 'binary-analysis'],
    allowedTools: ['file_system', 'code_audit', 'web_search'],
    outputContract: {
      format: 'markdown',
      requiredSections: ['Binary Overview & Signatures', 'Static Decompilation Analysis', 'Behavioral Capabilities', 'Indicators of Compromise (IOCs)']
    },
    requiredEvidence: 'artifact',
    riskClassification: 'high',
    approvalRequirements: 'independent_qa',
    version: '1.0.0',
    provenance: 'Native Agent Office implementation using REA decompilation and static analysis workflows',
    license: 'MIT',
    attribution: 'Agent Office on the Beach REA Integration Lab',
    neverConstraints: [
      'Never execute live malware samples outside isolated sandboxes or without network isolation',
      'Never upload sensitive client binaries to public analysis services'
    ]
  },
  {
    id: 'eng:backend-systems',
    name: 'Backend Architecture & Distributed Systems Engineering',
    description: 'Designs and builds scalable, reliable backend services — distributed locks, background workers, event streaming, caching layers, and database concurrency controls. Use this for backend systems architecture and core performance engineering.',
    department: 'Engineering & Automation',
    role: 'Backend Systems Architect',
    triggers: ['backend architecture', 'distributed lock', 'redis lease', 'concurrency control', 'queueing system', 'database indexing'],
    requiredCapabilities: ['backend-engineering', 'distributed-systems', 'database-architecture'],
    allowedTools: ['file_system', 'command_runner', 'git_ops'],
    outputContract: {
      format: 'code',
      requiredSections: ['Architectural Design', 'Concurrency & Locking Strategy', 'Implementation Code', 'Benchmark / Verification']
    },
    requiredEvidence: 'artifact',
    riskClassification: 'low',
    approvalRequirements: 'lead_approval',
    version: '1.0.0',
    provenance: 'Native Agent Office implementation',
    license: 'MIT',
    attribution: 'Agent Office on the Beach Core Systems Team',
    neverConstraints: [
      'Never commit hardcoded secrets or database passwords in source code',
      'Never implement locks without explicit lease timeouts and renewal mechanisms'
    ]
  },
  {
    id: 'eng:code-review-verification',
    name: 'Code Review & Completion Verification',
    description: 'Audits source code changes, automated tests, and implementation deliverables for correctness, edge-case coverage, regression safety, and coding conventions before landing. Use this to verify pull requests, inspect test coverage, and review deliverables.',
    department: 'Engineering & Automation',
    role: 'Staff Code Reviewer',
    triggers: ['code review', 'completion verification', 'test coverage review', 'pr audit', 'refactor review', 'lint check'],
    requiredCapabilities: ['code-review', 'test-verification', 'quality-assurance'],
    allowedTools: ['file_system', 'code_audit', 'git_ops'],
    outputContract: {
      format: 'markdown',
      requiredSections: ['Codebase Impact', 'Correctness & Invariant Review', 'Test Coverage Analysis', 'Review Recommendation']
    },
    requiredEvidence: 'qa_approval',
    riskClassification: 'low',
    approvalRequirements: 'none',
    version: '1.0.0',
    provenance: 'Native Agent Office implementation inspired by Headcount code-review & completion-verification',
    license: 'MIT',
    attribution: 'Chris Brock (Headcount technology plugin)',
    neverConstraints: [
      'Never approve code without verifying that automated test suites pass synchronously',
      'Never approve changes from an author who is also the reviewer (Author !== Reviewer)'
    ]
  },
  {
    id: 'research:ai-evaluation',
    name: 'AI Model Evaluation & Red Teaming',
    description: 'Evaluates generative AI models and agent workflows for safety, prompt injection vulnerability, hallucinations, latency, and operational boundaries. Use this to benchmark models, test red-teaming prompts, and establish AI guardrails.',
    department: 'Research & Threat Intelligence',
    role: 'AI Security Specialist',
    triggers: ['ai evaluation', 'prompt injection', 'jailbreak testing', 'model red teaming', 'llm safety', 'ai benchmark'],
    requiredCapabilities: ['ai-security', 'red-teaming', 'model-evaluation'],
    allowedTools: ['file_system', 'code_audit', 'web_search'],
    outputContract: {
      format: 'markdown',
      requiredSections: ['Model & Benchmark Setup', 'Adversarial Prompt Tests', 'Safety Boundary Analysis', 'Policy Recommendations']
    },
    requiredEvidence: 'artifact',
    riskClassification: 'medium',
    approvalRequirements: 'lead_approval',
    version: '1.0.0',
    provenance: 'Native Agent Office implementation',
    license: 'MIT',
    attribution: 'Agent Office AI Research Lab',
    neverConstraints: [
      'Never execute model evaluation without loopback network restrictions and budget caps',
      'Never allow unredacted API credentials in benchmark prompts or session logs'
    ]
  },
  {
    id: 'itops:deployment-security',
    name: 'Infrastructure & Deployment Security Hardening',
    description: 'Hardens container environments, host boundaries, deployment entrypoints, static asset delivery, and administrative authorization gates for production readiness. Use this before deploying services to production or staging containers.',
    department: 'IT & Operations',
    role: 'Infrastructure Security Engineer',
    triggers: ['deployment hardening', 'production readiness', 'container isolation', 'admin auth guard', 'port binding', 'env security'],
    requiredCapabilities: ['infrastructure-security', 'container-hardening', 'deployment-ops'],
    allowedTools: ['file_system', 'command_runner', 'git_ops'],
    outputContract: {
      format: 'markdown',
      requiredSections: ['Environment Audit', 'Attack Surface Hardening', 'Authorization Middleware', 'Verification Proof']
    },
    requiredEvidence: 'execution',
    riskClassification: 'medium',
    approvalRequirements: 'lead_approval',
    version: '1.0.0',
    provenance: 'Native Agent Office implementation',
    license: 'MIT',
    attribution: 'Agent Office IT & Cloud Operations',
    neverConstraints: [
      'Never run container processes as root without dropped capabilities',
      'Never leave sensitive API endpoints exposed without ADMIN_API_KEY authorization guards'
    ]
  }
];
