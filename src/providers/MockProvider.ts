import { ILlmProvider, GenerateOptions } from './ILlmProvider';

export class MockProvider implements ILlmProvider {
  public name = 'mock';

  async generate(prompt: string, options?: GenerateOptions): Promise<string> {
    const sys = options?.systemPrompt?.toLowerCase() || '';
    const p = prompt.toLowerCase();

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

