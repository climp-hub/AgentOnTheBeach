import { ILlmProvider, GenerateOptions } from './ILlmProvider';

export class MockProvider implements ILlmProvider {
  public name = 'mock';

  async generate(prompt: string, options?: GenerateOptions): Promise<string> {
    const sys = options?.systemPrompt?.toLowerCase() || '';
    const p = prompt.toLowerCase();

    // Check if prompt is a Boss Voice Interaction
    if (p.includes('boss just asked') || p.includes('strict json format only')) {
      const bossQueryMatch = prompt.match(/Boss just asked \/ said:\s*\n"([^"]+)"/i);
      const q = bossQueryMatch ? bossQueryMatch[1].toLowerCase() : p;

      if (q.includes('briefing')) {
        return JSON.stringify({
          speech: "Good day, Boss. Here is today's briefing: We currently have active personnel stationed across our beach office. The schedule is tracking smoothly, and all departments report clear pipelines with zero blockers.",
          action: null,
          reasoning: "Provided live executive briefing based on telemetry state."
        });
      }

      if (q.includes('block') || q.includes('critical') || q.includes('issue')) {
        return JSON.stringify({
          speech: "All departments currently report zero critical blockers, Boss. Pipelines and build validations are operating cleanly.",
          action: null,
          reasoning: "Checked blocker telemetry."
        });
      }

      if (q.includes('standup') && (q.includes('convene') || q.includes('call') || q.includes('start'))) {
        return JSON.stringify({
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
          speech: "Our company stamina is steady, Boss. Average team energy is well-balanced, and agents autonomously step away to the beach or Tiki Bar when fatigue sets in to prevent burnout.",
          action: null,
          reasoning: "Answered team vitals, energy and rest inquiry."
        });
      }

      if (q.includes('decision') || q.includes('decide') || (q.includes('what') && q.includes('meeting'))) {
        return JSON.stringify({
          speech: "In our recent executive session, the ratified decision was: Implement Async Tiered Invalidation Queue and ratify security token spec. The action items were committed to the Task Board.",
          action: null,
          reasoning: "Answered executive meeting decisions inquiry."
        });
      }

      if (q.includes('war room') || (q.includes('security') && q.includes('incident'))) {
        return JSON.stringify({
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
          speech: "Boss, we have executive proposals awaiting your sign-off in our intake and recruitment queues. All consequential scopes respect your final authority.",
          action: null,
          reasoning: "Answered pending executive approvals inquiry."
        });
      }

      if (q.includes('recruit') || q.includes('hiring') || q.includes('capacity') || q.includes('staffing') || q.includes('hire')) {
        return JSON.stringify({
          speech: "Operational capacity review: Department leads have submitted staffing recommendations for specialized security workloads. HR is prepared to source qualified candidates upon your approval.",
          action: null,
          reasoning: "Answered recruitment and staffing capacity inquiry."
        });
      }

      if (q.includes('engagement') || q.includes('pentest') || q.includes('pipeline') || q.includes('security assessment') || q.includes('penetration test') || q.includes('security test')) {
        const hasUrl = /(?:https?:\/\/|[a-zA-Z0-9-]+\.[a-zA-Z]{2,})/.test(q);
        const isStartCommand = /\b(start|run|launch|initiate|commence)\b/i.test(q);
        if (isStartCommand && !hasUrl) {
          return JSON.stringify({
            speech: "Boss, to launch an assessment I require the target URL or domain and explicit scope boundaries. Please specify the target and whether active testing is permitted.",
            action: null,
            reasoning: "Requested missing scope and authorization details before initiating work."
          });
        }
        return JSON.stringify({
          speech: "Our security engagement pipeline is actively tracking authorized client assessments. Security Operations specialists are mapping assets and executing in-scope probes.",
          action: null,
          reasoning: "Answered security engagement pipeline inquiry."
        });
      }

      return JSON.stringify({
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

