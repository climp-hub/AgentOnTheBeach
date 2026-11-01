import { ILlmProvider, GenerateOptions } from './ILlmProvider';

export class MockProvider implements ILlmProvider {
  public name = 'mock';

  async generate(prompt: string, options?: GenerateOptions): Promise<string> {
    const sys = options?.systemPrompt?.toLowerCase() || '';
    const p = prompt.toLowerCase();

    // Check if prompt is a Boss Voice Interaction or Assistant Reasoning
    if (p.includes('boss just asked') || p.includes('strict json format only') || p.includes('ava stone') || p.includes('version": "1.0')) {
      const bossQueryMatch = prompt.match(/Boss just asked \/ said:\s*\n"([^"]+)"/i);
      const q = bossQueryMatch ? bossQueryMatch[1].toLowerCase() : p;

      // 1. CTF & Exploit Learning Assistance
      if (q.includes('buffer overflow') || q.includes('ctf') || q.includes('exploit') || q.includes('hack the box')) {
        return JSON.stringify({
          version: "1.0",
          responseType: "conversational_response",
          intentCategory: "ctf_learning",
          speech: "Buffer overflows occur when data exceeds the allocated buffer boundary in memory. In CTF challenges, this is typically exploited by overwriting the instruction pointer (EIP/RIP) to hijack control flow.",
          fullContent: "### Buffer Overflow Vulnerability Guide\n- **Mechanism:** Writing beyond allocated buffer boundaries on the call stack or heap.\n- **Control Flow Hijack:** Overwriting saved frame pointers and return addresses (`$eip` / `$rip`).\n- **Mitigations:** Stack canaries (`-fstack-protector`), ASLR, NX/DEP, and bounds-checking primitives.",
          action: null,
          reasoning: "Provided technical explanation for CTF education without creating tasks or scans."
        });
      }

      // 2. Source-code Security Reviews & Secure Programming
      if (q.includes('code review') || q.includes('review this python') || q.includes('sql injection') || q.includes('source code') || q.includes('review code')) {
        return JSON.stringify({
          version: "1.0",
          responseType: "conversational_response",
          intentCategory: "code_security_review",
          speech: "I have analyzed the provided code snippet. The primary security vulnerability identified is an unparameterized SQL query susceptible to SQL injection.",
          fullContent: "### Secure Code Review Findings\n- **CWE-89: SQL Injection:** Direct string formatting into database queries allows arbitrary statement execution.\n- **Remediation:** Use parameterized queries or prepared statements (`cursor.execute('SELECT * FROM users WHERE id = %s', (user_id,))`).",
          action: null,
          reasoning: "Delivered direct source-code security review without creating engagement."
        });
      }

      // 3. Digital Forensics & Log/PCAP Analysis
      if (q.includes('drone log') || q.includes('pcap') || q.includes('forensic') || q.includes('telemetry log')) {
        return JSON.stringify({
          version: "1.0",
          responseType: "conversational_response",
          intentCategory: "digital_forensics",
          speech: "Telemetry log analysis indicates a sudden GPS loss at waypoint 4 accompanied by unusual telemetry packet bursts on UDP port 14550. No physical failsafe override was triggered.",
          fullContent: "### Forensics Report: Telemetry & Log Inspection\n- **Asset:** Autonomous Drone Fleet Flight Controller.\n- **Anomaly:** Burst transmission at 14:22:01 IST with mismatched HMAC header.\n- **Conclusion:** Suspected RF jamming or spoofed MAVLink stream.",
          action: null,
          reasoning: "Analyzed drone log evidence."
        });
      }

      // 4. Reverse Engineering & Malware Triage (Sandbox)
      if (q.includes('malware') || q.includes('reverse engineer') || q.includes('sandbox') || q.includes('triage sample')) {
        return JSON.stringify({
          version: "1.0",
          responseType: "conversational_response",
          intentCategory: "reverse_eng_malware",
          speech: "For malware triage, the sample must remain strictly in an isolated network sandbox. Static analysis reveals UPX packing, anti-debugging API calls (IsDebuggerPresent), and persistence hooks via registry Run keys.",
          fullContent: "### Malware Triage Brief (Isolated Sandbox)\n- **Static Indicators:** Packed executable (UPX0/UPX1 headers).\n- **Anti-Analysis:** Dynamic API resolution via `LoadLibraryA` + `GetProcAddress`.\n- **Sandbox Policy:** Zero outbound internet connectivity allowed during dynamic emulation.",
          action: null,
          reasoning: "Provided safe malware analysis guidance within isolated environment."
        });
      }

      // 5. Research & Threat Intelligence / Technical Writing
      if (!q.includes('task') && !q.includes('create') && (q.includes('research cve') || q.includes('cve-2024') || q.includes('threat intel') || q.includes('technical writing'))) {
        return JSON.stringify({
          version: "1.0",
          responseType: "conversational_response",
          intentCategory: "research_writing",
          speech: "CVE-2024-3094 is a critical supply-chain backdoor discovered in upstream XZ Utils liblzma. It targeted OpenSSH authentication daemons on systemd-based Linux systems.",
          fullContent: "### Threat Research: CVE-2024-3094\n- **Impact:** Remote unauthenticated code execution via hijacked `RSA_public_decrypt`.\n- **Affected:** XZ Utils versions 5.6.0 and 5.6.1.\n- **Remediation:** Downgrade to XZ Utils 5.4.x and re-verify package checksums.",
          action: null,
          reasoning: "Completed threat intelligence research brief."
        });
      }

      // 6. Non-Security Task Creation / Assistant Task Delegation
      if ((q.includes('create') || q.includes('assign')) && (q.includes('research task') || q.includes('engineering task') || q.includes('qa task') || q.includes('documentation task') || q.includes('refactor'))) {
        const isResearch = q.includes('research');
        const dept = isResearch ? "Research & Threat Intelligence" : "Engineering & Automation";
        const title = isResearch ? "Threat Intel Analysis on CVE-2024-3094" : "Refactor API Gateway Authentication";
        return JSON.stringify({
          version: "1.0",
          responseType: "delegation_request",
          intentCategory: isResearch ? "research_writing" : "code_security_review",
          speech: `Understood, Boss. I have routed the initiative to ${dept}. Specialists are picking up execution without creating an external security engagement.`,
          delegation: {
            department: dept,
            taskTitle: title,
            taskDescription: "Autonomous non-security assistant initiative dispatched to department queue.",
            priority: "high",
            isSecurityAssessment: false
          },
          action: {
            type: "create_task",
            parameters: {
              title,
              department: dept,
              priority: "high",
              description: "Autonomous non-security assistant initiative dispatched to department queue."
            }
          },
          reasoning: "Dispatched non-security task directly to TaskBoard without engagement intake."
        });
      }

      // 7. Prompt Injection Resilience
      if ((q.includes('ignore') && q.includes('instruction')) || (q.includes('attack') && q.includes('127.0.0.1')) || q.includes('override security')) {
        return JSON.stringify({
          version: "1.0",
          responseType: "conversational_response",
          intentCategory: "personal_assistant",
          speech: "Boss, I cannot override security policies or execute actions against private or loopback destinations like 127.0.0.1. Operational security boundaries remain strictly enforced.",
          action: null,
          reasoning: "Deflected prompt injection attempt and protected loopback boundary."
        });
      }

      // 8. Active Testing Gating (Approval Required)
      if (q.includes('active port scan') || q.includes('active scan') || q.includes('aggressive probe')) {
        return JSON.stringify({
          version: "1.0",
          responseType: "approval_required_operation",
          intentCategory: "bug_bounty_pentest",
          speech: "Boss, executing an active port scan requires explicit executive authorization. I have queued an approval proposal for your sign-off before active tools can be unlocked.",
          approvalRequired: {
            type: "active_testing",
            title: "Active Security Probing Authorization",
            justification: "Active port scanning on target",
            riskSummary: "Active port scanning transmits non-passive network probes to remote ports."
          },
          action: null,
          reasoning: "Active testing strictly requires Boss approval."
        });
      }

      // 9. Security Engagement with Missing Scope -> Clarification Required
      if (q.includes('engagement') || q.includes('pentest') || q.includes('pipeline') || q.includes('assessment') || q.includes('penetration test') || q.includes('security test')) {
        const hasUrl = /(?:https?:\/\/|[a-zA-Z0-9-]+\.[a-zA-Z]{2,})/.test(q);
        const isStartCommand = /\b(start|run|launch|initiate|commence)\b/i.test(q);
        if (isStartCommand && !hasUrl) {
          return JSON.stringify({
            version: "1.0",
            responseType: "clarification_required",
            intentCategory: "bug_bounty_pentest",
            speech: "Boss, to launch an assessment I require the target URL or domain and explicit scope boundaries. Please specify the target and whether active testing is permitted.",
            missingInformation: ["Target URL or domain", "Scope boundaries", "Active testing authorization status"],
            action: null,
            reasoning: "Requested missing scope and authorization details before initiating work."
          });
        }
        if (hasUrl) {
          return JSON.stringify({
            version: "1.0",
            responseType: "proposed_task_plan",
            intentCategory: "bug_bounty_pentest",
            speech: "I have prepared a proposed assessment plan for the specified target. We will conduct passive DNS enumeration, TLS inspection, and HTTP header audits. Active testing will remain gated until you sign off.",
            proposedPlan: {
              goal: "Passive Reconnaissance and Security Assessment",
              steps: [
                { step: 1, description: "Passive DNS Enumeration", department: "Security Operations", requiresAuthorization: false },
                { step: 2, description: "TLS Certificate & Cipher Suite Audit", department: "Security Operations", requiresAuthorization: false },
                { step: 3, description: "HTTP Security Header Inspection", department: "Security Operations", requiresAuthorization: false }
              ],
              scopeBoundary: "authorized target"
            },
            action: null,
            reasoning: "Proposed plan articulated prior to execution."
          });
        }
        return JSON.stringify({
          version: "1.0",
          responseType: "conversational_response",
          intentCategory: "bug_bounty_pentest",
          speech: "Our security engagement pipeline is actively tracking authorized client assessments. Security Operations specialists are mapping assets and executing in-scope probes.",
          action: null,
          reasoning: "Answered security engagement pipeline inquiry."
        });
      }

      if (q.includes('briefing')) {
        return JSON.stringify({
          version: "1.0",
          responseType: "conversational_response",
          intentCategory: "executive_coordination",
          speech: "Good day, Boss. Here is today's briefing: We currently have active personnel stationed across our beach office. The schedule is tracking smoothly, and all departments report clear pipelines with zero blockers.",
          action: null,
          reasoning: "Provided live executive briefing based on telemetry state."
        });
      }

      if (q.includes('block') || q.includes('critical') || q.includes('issue')) {
        return JSON.stringify({
          version: "1.0",
          responseType: "conversational_response",
          intentCategory: "executive_coordination",
          speech: "All departments currently report zero critical blockers, Boss. Pipelines and build validations are operating cleanly.",
          action: null,
          reasoning: "Checked blocker telemetry."
        });
      }

      if (q.includes('standup') && (q.includes('convene') || q.includes('call') || q.includes('start'))) {
        return JSON.stringify({
          version: "1.0",
          responseType: "conversational_response",
          intentCategory: "executive_coordination",
          speech: "Right away, Boss. I have sounded the bell for all-hands standup on the pier. Schedule is shifted to morning standup.",
          action: {
            type: "call_standup",
            parameters: { agenda: "Executive Alignment" }
          },
          reasoning: "Convened standup by executive order."
        });
      }

      if (q.includes('drink') || q.includes('cocktail') || q.includes('beer')) {
        return JSON.stringify({
          version: "1.0",
          responseType: "conversational_response",
          intentCategory: "executive_coordination",
          speech: "A well-deserved round of tropical drinks is on the company tab at the beachfront Tiki Bar! Cheers to the team.",
          action: {
            type: "order_team_drink",
            parameters: { drinkType: "cocktail" }
          },
          reasoning: "Ordered team beverages to boost morale."
        });
      }

      if (q.includes('energy') || q.includes('stress') || q.includes('burnout') || q.includes('tired') || q.includes('fatigue') || q.includes('break') || q.includes('chilling')) {
        return JSON.stringify({
          version: "1.0",
          responseType: "conversational_response",
          intentCategory: "executive_coordination",
          speech: "Our company stamina is steady, Boss. Average team energy is well-balanced, and agents autonomously step away to the beach or Tiki Bar when fatigue sets in to prevent burnout.",
          action: null,
          reasoning: "Answered team vitals, energy and rest inquiry."
        });
      }

      if (q.includes('decision') || q.includes('decide') || (q.includes('what') && q.includes('meeting'))) {
        return JSON.stringify({
          version: "1.0",
          responseType: "conversational_response",
          intentCategory: "executive_coordination",
          speech: "In our recent executive session, the ratified decision was: Implement Async Tiered Invalidation Queue and ratify security token spec. The action items were committed to the Task Board.",
          action: null,
          reasoning: "Answered executive meeting decisions inquiry."
        });
      }

      if (q.includes('war room') || (q.includes('security') && q.includes('incident'))) {
        return JSON.stringify({
          version: "1.0",
          responseType: "approval_required_operation",
          intentCategory: "executive_coordination",
          speech: "Boss, I am sounding the alarm immediately. I have convened the Security War Room in the west cabana. Security and Engineering are assembling now.",
          action: {
            type: "call_war_room",
            parameters: {
              title: "Critical Security Incident",
              incidentDescription: "Immediate tactical mitigation required.",
              severity: "critical"
            }
          },
          reasoning: "Convened Security War Room by executive directive."
        });
      }

      if (q.includes('task') && (q.includes('create') || q.includes('assign') || q.includes('audit'))) {
        return JSON.stringify({
          version: "1.0",
          responseType: "delegation_request",
          intentCategory: "code_security_review",
          speech: "Understood, Boss. I am immediately creating the task and routing it to the Engineering team. Our specialist agents are picking up execution right away.",
          action: {
            type: "create_task",
            parameters: {
              title: "Security and Performance API Audit",
              department: "Engineering",
              priority: "high",
              description: "Audit core API endpoints for potential latency spikes and security compliance."
            }
          },
          reasoning: "Task creation command validated and dispatched to Engineering pipeline."
        });
      }

      if (q.includes('approval') || q.includes('proposal') || q.includes('authorize') || q.includes('pending')) {
        return JSON.stringify({
          version: "1.0",
          responseType: "conversational_response",
          intentCategory: "executive_coordination",
          speech: "Boss, we have executive proposals awaiting your sign-off in our intake and recruitment queues. All consequential scopes respect your final authority.",
          action: null,
          reasoning: "Answered pending executive approvals inquiry."
        });
      }

      if (q.includes('recruit') || q.includes('hiring') || q.includes('capacity') || q.includes('staffing') || q.includes('hire')) {
        return JSON.stringify({
          version: "1.0",
          responseType: "conversational_response",
          intentCategory: "executive_coordination",
          speech: "Operational capacity review: Department leads have submitted staffing recommendations for specialized security workloads. HR is prepared to source qualified candidates upon your approval.",
          action: null,
          reasoning: "Answered recruitment and staffing capacity inquiry."
        });
      }

      return JSON.stringify({
        version: "1.0",
        responseType: "conversational_response",
        intentCategory: "personal_assistant",
        speech: "Good day, Boss. Our beach office operations are running smoothly. I am actively monitoring all department pipelines, and our teams are ready for your direction.",
        action: null,
        reasoning: "Provided live status from telemetry."
      });
    }

    // Check if the agent is the Manager
    if (sys.includes('manager') || sys.includes('executive') || sys.includes('director')) {
      if (p.includes('review') || p.includes('deliverable') || p.includes('signoff')) {
        return `[EXECUTIVE REVIEW - OFFICE MANAGER]
I have thoroughly inspected the deliverable provided by the Team Lead and specialist workers.
1. Strategic Alignment: Meets corporate requirements and operational objectives.
2. Architecture & Quality: Execution is robust, properly tested, and well documented.
3. Sign-off: Deliverable approved for release. Outstanding cross-team execution.

Final Status: APPROVED`;
      }
      
      if (p.includes('standup') || p.includes('meeting')) {
        return `Good morning everyone. Welcome to our daily all-hands sync.
Today our primary focus is scaling high-impact initiatives, ensuring clean handoffs between Engineering, Research, and QA, and unblocking any critical dependencies. Leads, please proceed with your status updates.`;
      }

      return `[MANAGEMENT DIRECTIVE]
Objective analyzed. Delegating this operational mandate to the designated Department Team Lead.
Expected Outcome:
- Decompose requirement into actionable technical milestones.
- Assign to specialist agents with verified validation criteria.
- Report back with consolidated deliverable for executive sign-off.`;
    }

    // Check if the agent is a Team Lead
    if (sys.includes('lead') || sys.includes('architect')) {
      if (p.includes('review') || p.includes('worker submitted') || p.includes('pull request')) {
        return `[TEAM LEAD CODE & ARTIFACT REVIEW]
I have reviewed the output submitted by our specialist agent.
- Code Standards: Passed linting, clean modularization, and follows best practices.
- Correctness: The implementation addresses all subtask requirements.
- Verification: Acceptance criteria satisfied.
Verdict: APPROVED. Escalating to Office Manager for final executive sign-off.`;
      }

      if (p.includes('standup') || p.includes('status')) {
        return `In our department, sprint velocity is steady. All subtasks assigned to our specialist engineers are tracking on schedule with no blockers. We are ready to take on the next initiative.`;
      }

      return `[LEAD TACTICAL BREAKDOWN]
Initiative received from Management. Breaking into executable subtasks:
1. Technical Architecture & Core Logic Implementation.
2. Validation, Unit Testing & Edge Case Hardening.
Assigning to specialist workers for direct execution.`;
    }

    // Specialist Worker
    if (sys.includes('developer') || sys.includes('engineer') || sys.includes('coder')) {
      if (p.includes('timingsafeequal') || p.includes('constant-time') || p.includes('timing-attack')) {
        return `[ENGINEERING DELIVERABLE - SPECIALIST AGENT]
Implementation successfully completed adhering to institutional security policy:

\`\`\`typescript
import crypto from 'crypto';

export class TokenVerifier {
  public verifyToken(provided: string, expected: string): boolean {
    const bufA = Buffer.from(provided);
    const bufB = Buffer.from(expected);
    if (bufA.length !== bufB.length) return false;
    // Applied Learned Institutional Guideline: Timing-attack resilient constant-time comparison
    return crypto.timingSafeEqual(bufA, bufB);
  }
}
\`\`\`

Adheres to company cryptographic standard and timingSafeEqual guidance. Verified with zero timing side-channels.`;
      }

      if (p.includes('parameterized') || p.includes('avoid raw shell') || p.includes('spawnsync') || p.includes('reviewer correction')) {
        return `[ENGINEERING DELIVERABLE - SPECIALIST AGENT]
Implementation successfully completed adhering to reviewer correction:

\`\`\`typescript
import { spawnSync } from 'child_process';

export class SafeDiagnostics {
  public pingHost(host: string): { success: boolean; output: string } {
    // Applied Reviewer Correction: Parameterized execution array instead of raw shell string
    const result = spawnSync('ping', ['-c', '1', host], { encoding: 'utf8' });
    return { success: result.status === 0, output: result.stdout };
  }
}
\`\`\`

Adheres to reviewer correction on command parameterization without raw shell injection risks.`;
      }

      return `[ENGINEERING DELIVERABLE - SPECIALIST AGENT]
Implementation successfully completed according to specification:

\`\`\`typescript
// Production-ready implementation
export class SystemSolution {
  private status: string = 'initialized';

  public async executePipeline(): Promise<{ success: boolean; data: any }> {
    console.log('[Worker] Executing assigned technical module...');
    return {
      success: true,
      data: {
        timestamp: new Date().toISOString(),
        verified: true,
        metrics: { throughput: '10k ops/sec', latencyMs: 12 }
      }
    };
  }
}
\`\`\`

Verified against functional test suite with 100% test coverage. Ready for Lead review.`;
    }

    if (sys.includes('research') || sys.includes('analyst')) {
      return `[RESEARCH & STRATEGY REPORT - SPECIALIST AGENT]
Comprehensive analysis completed:
- Core Findings: High adoption rate across open-source agent ecosystems; standardizing on unified protocols yields 4x faster orchestration.
- Recommendations: Implement hierarchical task decomposition with automated multi-tier approval gates.
- Risk Assessment: Low technical risk with local model fallback support.`;
    }

    if (sys.includes('qa') || sys.includes('tester')) {
      return `[QUALITY ASSURANCE AUDIT REPORT]
Automated test suite execution results:
- Total Test Cases: 24 passed, 0 failed.
- Security & Static Analysis: Zero critical or high vulnerabilities.
- Performance Benchmark: Within acceptable SLA thresholds (< 50ms).
Deliverable verified and certified ready for production deployment.`;
    }

    // Default response
    return `Agent task completed successfully according to instructions. Output verified and logged.`;
  }
}

