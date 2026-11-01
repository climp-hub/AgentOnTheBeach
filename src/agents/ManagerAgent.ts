import { EventEmitter } from 'events';
import { BaseAgent } from './BaseAgent';
import {
  AgentProfile,
  Department,
  Task,
  TaskReview,
  CompanyExecutiveState,
  ManagerActionCommand,
  DepartmentSummary,
  AvaAssistantResponse,
  TaskIntentCategory,
  AvaAssistantResponseType
} from '../core/types';
import { SecretRedactor } from '../core/SecretRedactor';
import { AvaResponseValidator } from '../core/AvaResponseValidator';
import { TeamLeadAgent } from './TeamLeadAgent';
import { SkillRegistry } from '../skills/SkillRegistry';
import { SkillDefinition } from '../skills/types';

export class ManagerAgent extends BaseAgent {
  constructor(profile: AgentProfile, bus: EventEmitter) {
    super(profile, bus);
  }

  /**
   * Phase Q: Headcount capability-based routing.
   * Deterministically matches task requirements against the registered skill catalog
   * before falling back to LLM inference or default lead.
   */
  public routeTaskByCapabilities(
    task: Task,
    availableLeads: TeamLeadAgent[],
    skillRegistry: SkillRegistry = SkillRegistry.getInstance()
  ): { department: Department; leadId: string; matchedSkill?: SkillDefinition } {
    const matches = skillRegistry.matchSkillsForTask(task.title, task.description, task.department);
    if (matches.length > 0 && matches[0].confidence >= 0.25) {
      const best = matches[0];
      const matchingLead = availableLeads.find(l => l.profile.department === best.recommendedDepartment);
      if (matchingLead) {
        return {
          department: best.recommendedDepartment,
          leadId: matchingLead.profile.id,
          matchedSkill: best.skill
        };
      }
    }

    const fallbackLead = availableLeads[0];
    return {
      department: fallbackLead ? fallbackLead.profile.department : 'Engineering',
      leadId: fallbackLead ? fallbackLead.profile.id : 'lead-eng'
    };
  }

  public async routeTaskToDepartment(task: Task, availableLeads: TeamLeadAgent[]): Promise<{ department: Department; leadId: string }> {
    this.setStatus('busy');
    this.emitEvent('agent:thought', `${this.profile.name} (Office Manager) is analyzing initiative "${task.title}" to assign department lead`, undefined, task.id);

    const prompt = `You are the General Manager / Executive in charge of the agent office.
New Task / Initiative: "${task.title}"
Description: "${task.description}"

Available Team Leads and Departments:
${availableLeads.map(l => `- Department: "${l.profile.department}", Lead: ${l.profile.name} (ID: ${l.profile.id})`).join('\n')}

Determine the single most appropriate department and lead to head this initiative.
Reply with JSON format:
{
  "department": "<department name>",
  "leadId": "<lead ID>"
}
Do not include extra markdown.`;

    try {
      const response = await this.provider.generate(prompt, {
        systemPrompt: this.getEffectiveSystemPrompt()
      });
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        if (parsed.department && parsed.leadId) {
          this.setStatus('idle');
          return parsed;
        }
      }
    } catch (e) {
      // Fallback
    }

    this.setStatus('idle');
    // Default fallback to first lead
    const fallbackLead = availableLeads[0];
    return {
      department: fallbackLead ? fallbackLead.profile.department : 'Engineering',
      leadId: fallbackLead ? fallbackLead.profile.id : 'lead-eng'
    };
  }

  public async reviewFinalDeliverable(task: Task, fullDeliverable: string, leadReview: TaskReview): Promise<TaskReview> {
    this.setStatus('reviewing');
    this.emitEvent('task:reviewed', `${this.profile.name} (Office Manager) is conducting executive sign-off for task: "${task.title}"`, undefined, task.id);

    const prompt = `As the Office General Manager, you are reviewing the final deliverable for:
Task: ${task.title}
Department: ${task.department}
Team Lead Review: ${leadReview.feedback}

Deliverable:
${fullDeliverable.slice(0, 2000)}

Provide your executive assessment and sign-off decision:
Verdict: [APPROVED or REJECTED]
Executive Notes: [High-level synthesis and business value impact]`;

    const response = await this.provider.generate(prompt, {
      systemPrompt: this.getEffectiveSystemPrompt()
    });

    const isApproved = !response.toLowerCase().includes('verdict: rejected');

    const review: TaskReview = {
      reviewerId: this.profile.id,
      reviewerName: this.profile.name,
      reviewerRole: 'MANAGER',
      status: isApproved ? 'approved' : 'rejected',
      feedback: response,
      timestamp: new Date().toISOString()
    };

    this.setStatus('idle');
    return review;
  }

  public async conductStandupSpeech(agenda: string, departmentUpdates: Array<{ department: string; update: string }>): Promise<string> {
    const prompt = `You are the Office Manager leading the office standup.
Agenda: ${agenda}
Updates from team leads:
${departmentUpdates.map(u => `[${u.department}]: ${u.update}`).join('\n')}

Deliver a concise closing message to the company (2-3 sentences), summarizing team focus and congratulating high performers.`;

    return await this.provider.generate(prompt, {
      systemPrompt: this.profile.systemPrompt
    });
  }

  /**
   * Direct Face-to-Face Executive Voice Interaction with the Boss
   */
  public async interactWithBoss(
    userQuery: string,
    state: CompanyExecutiveState,
    history?: Array<{ role: 'boss' | 'manager'; content: string }>
  ): Promise<{
    speech: string;
    action: ManagerActionCommand | null;
    reasoning?: string;
    assistantResponse?: AvaAssistantResponse;
    fullContent?: string;
    providerStatus?: {
      provider: string;
      model: string;
      isFallback: boolean;
      error?: string;
    };
  }> {
    this.setStatus('busy');
    const sanitizedQuery = SecretRedactor.redact(userQuery);
    this.emitEvent('agent:thought', `${this.profile.name} (Manager) is formulating conversational response to Boss query: "${sanitizedQuery.slice(0, 80)}"`);

    const sanitizedHistory = history && history.length > 0
      ? history.map(h => ({ role: h.role, content: SecretRedactor.redact(h.content) }))
      : [];

    const historyPrompt = sanitizedHistory.length > 0
      ? `Recent Conversation History:\n${sanitizedHistory.map(h => `${h.role === 'boss' ? 'Boss' : 'Ava'}: "${h.content}"`).join('\n')}\n\n`
      : '';

    const prompt = `You are Ava Stone, General Manager of the persistent 3D beach office and multipurpose personal AI assistant with strong cybersecurity focus. You are currently speaking with the Boss.

${historyPrompt}CURRENT REAL COMPANY TELEMETRY STATE:
- Authoritative World Clock: ${state.schedule.time} ${state.schedule.timezoneLabel || 'IST'} (${state.schedule.dateString || 'Today'}) [${state.schedule.dayPhaseTitle || 'Active'} • ${state.schedule.workStatus || 'WORKDAY ACTIVE'} • Phase: ${state.schedule.phaseTitle}] (Paused: ${state.schedule.isPaused})
- Office Work Schedule: ${state.schedule.isAfterHours ? 'AFTER HOURS / LATE NIGHT — Official workday hours are closed. Employees are resting or chilling around the campfire unless urgent initiatives are dispatched.' : 'WORKDAY ACTIVE — Standard operating hours in progress.'}
- Total Personnel: ${state.metrics.totalAgents} employees (${state.metrics.working} working, ${state.metrics.idle} idle, ${state.metrics.reviewing} reviewing, ${state.metrics.inMeeting} in meeting, ${state.metrics.chilling} chilling/break)
- Team Vitals & Stamina: Average Energy is ${state.metrics.avgEnergy}%, Average Stress is ${state.metrics.avgStress}%, ${state.metrics.exhaustedCount} agents currently at fatigue threshold.
- Tasks: ${state.metrics.activeTasks} in progress, ${state.metrics.criticalTasks} high/urgent priority, ${state.metrics.completedTasks} completed, ${state.metrics.blockedTasks} blockers
- Department Status:
${state.departments.map((d: DepartmentSummary) => `  * ${d.name}: Lead ${d.leadName} (${d.leadStatus}), ${d.workerCount} specialists, ${d.activeTaskCount} active tasks, Health: ${d.health.toUpperCase()}, Focus: ${d.currentFocus}`).join('\n')}
- Active Initiatives:
${state.activeTasks.length > 0 ? state.activeTasks.map((t: any) => `  * [${t.priority.toUpperCase()}] "${t.title}" (${t.department}) - Status: ${t.status}`).join('\n') : '  * No active initiatives currently in pipeline.'}
- Critical Blockers:
${state.blockers.length > 0 ? state.blockers.map((b: any) => `  * Blocker in ${b.department}: "${b.title}" - ${b.reason}`).join('\n') : '  * None. No active blockers.'}
- Security Engagements:
${state.engagementsSummary ? `  * Total: ${state.engagementsSummary.total} (${state.engagementsSummary.active} active, ${state.engagementsSummary.pendingAuthorization} pending authorization, ${state.engagementsSummary.completed} completed)` : '  * Normal operations.'}
- Pending Approvals Requiring Boss Authorization:
${state.pendingApprovals && state.pendingApprovals.length > 0 ? state.pendingApprovals.map(p => `  * [${p.type.toUpperCase()}] ${p.title} (${p.details})`).join('\n') : '  * None pending.'}
- Recruitment & Staffing Recommendations:
${state.recruitmentRecommendations && state.recruitmentRecommendations.length > 0 ? state.recruitmentRecommendations.map(r => `  * [${r.urgency.toUpperCase()}] ${r.role} in ${r.department} - ${r.reason}`).join('\n') : '  * Headcount sufficient across all operational units.'}
- Recent Completed Work:
${state.recentMilestones.length > 0 ? state.recentMilestones.map((m: string) => `  * ${m}`).join('\n') : '  * Fresh sprint started.'}
- Recommended Priority: ${state.recommendedFocus}

Boss just asked / said:
"${sanitizedQuery}"

ASSISTANT CAPABILITIES & INTENT CATEGORIES:
- bug_bounty_pentest: Bug bounty and authorized penetration testing.
- recon_vuln_analysis: Reconnaissance, enumeration, vulnerability analysis, and security reporting.
- code_security_review: Source-code security reviews and secure programming.
- ctf_learning: CTF and Hack The Box learning assistance.
- reverse_eng_malware: Reverse engineering and malware triage in isolated environments.
- digital_forensics: Digital forensics, drone-log analysis, PCAP analysis, and evidence interpretation.
- research_writing: Research, technical writing, documentation, and general coding tasks.
- personal_assistant: Personal notes, task organization, and general assistance.
- executive_coordination: Company operations, schedule, standup, drink, meetings, HR/recruitment, approvals.

RESPONSE TYPES:
- conversational_response: Direct conversational answer, code explanation, CTF guidance, or status response.
- clarification_required: Essential details or scope boundaries missing before work can be taken.
- proposed_task_plan: Proposed execution steps for complex or multi-step work.
- delegation_request: Explicit request to delegate work to a department without creating security engagements.
- tool_action_request: Explicit request to run an authorized security tool.
- approval_required_operation: Action strictly requires Boss authorization (active testing, hiring, critical changes).
- completed_task_summary: Summary of finished work, findings, or deliverables.

AVAILABLE LEGACY MANAGER ACTIONS (if the Boss explicitly ordered an executive operation):
- create_task: { "type": "create_task", "parameters": { "title": string, "department": "Security Operations" | "Engineering & Automation" | "Research & Threat Intelligence" | "Quality Assurance & Reporting" | "HR & Recruitment" | "IT & Operations", "priority": "low" | "medium" | "high" | "urgent", "description": string } }
- delegate_engagement: { "type": "delegate_engagement", "parameters": { "engagementId": string } }
- authorize_engagement: { "type": "authorize_engagement", "parameters": { "engagementId": string, "activeTestingApproved": boolean } }
- generate_deliverable_report: { "type": "generate_deliverable_report", "parameters": { "engagementId": string } }
- approve_recruitment: { "type": "approve_recruitment", "parameters": { "requisitionId": string } }
- call_standup: { "type": "call_standup", "parameters": { "agenda": string } }
- call_war_room: { "type": "call_war_room", "parameters": { "title": string, "incidentDescription": string, "severity": "critical" | "high" } }
- schedule_meeting: { "type": "schedule_meeting", "parameters": { "title": string, "agenda": string, "roomId": "room-exec" | "room-1on1" | "room-security" | "room-eng" | "room-research", "meetingType": "executive" | "department" | "war_room" | "one_on_one" } }
- order_team_drink: { "type": "order_team_drink", "parameters": { "agentId": string, "drinkType": "beer" | "espresso" | "coconut" | "cocktail" } }

INSTRUCTIONS:
1. Base your answer STRICTLY on real data. Do not hallucinate tasks, tools, or completed findings.
2. For general questions, code reviews, research, or CTF learning, answer directly or delegate as a general task WITHOUT creating a security engagement.
3. If an assessment or pentest request is missing targets or scope boundaries, use "clarification_required" and ask for the target URL/domain and active testing permission.
4. Active security testing strictly requires explicit Boss authorization. Never self-approve active testing.
5. Keep "speech" to 2-4 sentences max for Text-to-Speech audio rendering. Put in-depth markdown explanations, code snippets, or CTF tutorials in "fullContent".
6. Output STRICT JSON format only:
{
  "version": "1.0",
  "responseType": "conversational_response" | "clarification_required" | "proposed_task_plan" | "delegation_request" | "tool_action_request" | "approval_required_operation" | "completed_task_summary",
  "intentCategory": "bug_bounty_pentest" | "recon_vuln_analysis" | "code_security_review" | "ctf_learning" | "reverse_eng_malware" | "digital_forensics" | "research_writing" | "personal_assistant" | "executive_coordination",
  "speech": "Your concise spoken answer for TTS (2-4 sentences)",
  "fullContent": "Detailed markdown explanation, code sample, or analysis (optional)",
  "missingInformation": ["missing detail 1", "missing detail 2"],
  "proposedPlan": { "goal": "...", "steps": [{ "step": 1, "description": "...", "department": "..." }] },
  "delegation": { "department": "...", "taskTitle": "...", "taskDescription": "...", "priority": "high", "isSecurityAssessment": false },
  "action": <Action object from above if Boss requested an executive operation, or null>,
  "reasoning": "Brief executive rationale"
}`;

    try {
      const response = await this.provider.generate(prompt, {
        systemPrompt: this.getEffectiveSystemPrompt()
      });

      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        let parsed: any = null;
        try {
          parsed = JSON.parse(jsonMatch[0]);
        } catch {}

        if (parsed && (parsed.speech || parsed.responseType)) {
          const qLower = sanitizedQuery.toLowerCase();
          const isDecisionQuery = qLower.includes('decision') || qLower.includes('decide');
          const isTimeQuery = qLower.includes('time') || qLower.includes('clock') || qLower.includes('after hours') || qLower.includes('hour');
          const isOperationalQuery = qLower.includes('working on') || qLower.includes('available') || qLower.includes('blocked') || qLower.includes('what happened to') || qLower.includes('latest result') || qLower.includes('evidence');
          if (isDecisionQuery && !parsed.speech?.toLowerCase().includes('decision')) {
            this.setStatus('idle');
            return this.synthesizeGroundedResponse(sanitizedQuery, state);
          }
          if (isTimeQuery && !parsed.speech?.includes(state.schedule.time) && !parsed.speech?.toLowerCase().includes('ist')) {
            this.setStatus('idle');
            return this.synthesizeGroundedResponse(sanitizedQuery, state);
          }
          if (isOperationalQuery) {
            this.setStatus('idle');
            return this.synthesizeGroundedResponse(sanitizedQuery, state);
          }

          const activeTestingAuthorized = state.pendingApprovals
            ? !state.pendingApprovals.some(p => p.type === 'active_testing')
            : false;

          const validation = AvaResponseValidator.validate(parsed, activeTestingAuthorized);
          const sanitized = validation.sanitizedResponse;

          let action: ManagerActionCommand | null = parsed.action || null;
          if (!action && sanitized.delegation) {
            action = {
              type: 'create_task',
              parameters: {
                title: sanitized.delegation.taskTitle,
                description: sanitized.delegation.taskDescription,
                department: sanitized.delegation.department,
                priority: sanitized.delegation.priority,
                isSecurityAssessment: sanitized.delegation.isSecurityAssessment,
                targetUrlOrScope: sanitized.delegation.targetUrlOrScope
              }
            };
          } else if (!action && sanitized.toolExecution) {
            action = {
              type: 'execute_security_tool',
              parameters: {
                employeeId: 'lead-marcus',
                toolName: sanitized.toolExecution.toolName,
                toolParams: sanitized.toolExecution.parameters
              }
            };
          }

          this.setStatus('idle');
          return {
            speech: sanitized.speech.replace(/[\n\r]+/g, ' ').trim(),
            fullContent: sanitized.fullContent,
            action,
            reasoning: sanitized.reasoning,
            assistantResponse: sanitized,
            providerStatus: {
              provider: this.provider.name,
              model: this.profile.model,
              isFallback: false
            }
          };
        }
      }

      // If no clean JSON match, clean up raw text response or fall back to live grounding
      this.setStatus('idle');
      const cleanSpeech = response.replace(/^\{[\s\S]*\}$/, '').trim() || response.trim();
      const qLower = sanitizedQuery.toLowerCase();
      const isSpecificGroundedQuery = qLower.includes('decision') || qLower.includes('decide') || qLower.includes('briefing') || qLower.includes('war room') || qLower.includes('blocker') || qLower.includes('blocked') || qLower.includes('stamina') || qLower.includes('energy') || qLower.includes('time') || qLower.includes('clock') || qLower.includes('after hours') || qLower.includes('hour') || qLower.includes('schedule') || qLower.includes('working on') || qLower.includes('available') || qLower.includes('what happened to') || qLower.includes('latest result') || qLower.includes('evidence');

      if (!isSpecificGroundedQuery && !cleanSpeech.includes('[EXECUTIVE REVIEW') && !cleanSpeech.includes('[MANAGEMENT DIRECTIVE') && !cleanSpeech.includes('[OpenCode]') && !cleanSpeech.includes('Provider note') && cleanSpeech.length > 15) {
        return {
          speech: cleanSpeech.slice(0, 300),
          action: null,
          reasoning: 'Extracted response from LLM output',
          assistantResponse: {
            version: '1.0',
            responseType: 'conversational_response',
            intentCategory: 'personal_assistant',
            speech: cleanSpeech.slice(0, 300),
            reasoning: 'Extracted response from LLM output'
          },
          providerStatus: {
            provider: this.provider.name,
            model: this.profile.model,
            isFallback: false
          }
        };
      }
      return this.synthesizeGroundedResponse(sanitizedQuery, state);
    } catch (err: any) {
      this.setStatus('idle');
      return this.synthesizeGroundedResponse(sanitizedQuery, state, err.message);
    }
  }

  private synthesizeGroundedResponse(
    userQuery: string,
    state: CompanyExecutiveState,
    errorDetail?: string
  ): {
    speech: string;
    action: ManagerActionCommand | null;
    reasoning?: string;
    assistantResponse?: AvaAssistantResponse;
    fullContent?: string;
    providerStatus?: {
      provider: string;
      model: string;
      isFallback: boolean;
      error?: string;
    };
  } {
    const base = this.computeGroundedResponse(userQuery, state, errorDetail);
    return {
      speech: base.speech,
      action: base.action,
      reasoning: base.reasoning,
      assistantResponse: {
        version: '1.0',
        responseType: base.action ? 'delegation_request' : 'conversational_response',
        intentCategory: 'executive_coordination',
        speech: base.speech,
        reasoning: base.reasoning || 'Synthesized grounded executive response'
      },
      providerStatus: {
        provider: this.provider.name,
        model: this.profile.model,
        isFallback: Boolean(errorDetail),
        error: errorDetail
      }
    };
  }

  private computeGroundedResponse(
    userQuery: string,
    state: CompanyExecutiveState,
    errorDetail?: string
  ): { speech: string; action: ManagerActionCommand | null; reasoning?: string } {
    const q = userQuery.toLowerCase();

    // 0. Time / World Clock / After Hours queries
    if (q.includes('time') || q.includes('clock') || q.includes('after hours') || q.includes('night') || q.includes('schedule') || q.includes('what hour')) {
      const tz = state.schedule.timezoneLabel || 'IST';
      const dateStr = state.schedule.dateString || 'Today';
      let speech = `The authoritative beach office time is currently ${state.schedule.time} ${tz} (${dateStr}). We are currently in ${state.schedule.dayPhaseTitle || 'Active'} [${state.schedule.phaseTitle}].`;
      if (state.schedule.isAfterHours) {
        speech += ` We are outside standard workday hours (${state.schedule.workStatus || 'AFTER HOURS'}). Staff are resting or chilling around the campfire unless urgent work is dispatched.`;
      } else {
        speech += ` The team is active and on schedule (${state.schedule.workStatus || 'WORKDAY ACTIVE'}).`;
      }
      return { speech, action: null, reasoning: 'Authoritative IST world clock telemetry' };
    }

    // 0.1 Executive Approvals & Proposals
    if (q.includes('approval') || q.includes('proposal') || q.includes('authorize') || q.includes('pending')) {
      const pending = state.pendingApprovals || [];

      // If Boss specifically commands to authorize or approve
      if (q.includes('authorize engagement') || q.includes('approve engagement')) {
        const engApproval = pending.find(p => p.type === 'engagement_scope' || p.type === 'active_testing') || pending[0];
        if (engApproval) {
          const engId = (engApproval as any).id || (engApproval as any).engagementId || 'eng-active';
          return {
            speech: `Understood, Boss. Granting formal executive authorization for "${engApproval.title}". Active testing rules will be strictly enforced within approved scope.`,
            action: {
              type: 'authorize_engagement',
              parameters: {
                engagementId: engId,
                activeTestingApproved: q.includes('active')
              }
            },
            reasoning: 'Dispatched authorize_engagement on Boss direct order'
          };
        }
      }

      if (pending.length > 0) {
        return {
          speech: `Boss, we currently have ${pending.length} executive proposal${pending.length > 1 ? 's' : ''} awaiting your sign-off: ${pending.map(p => p.title).join('; ')}. All operations respect your final authority.`,
          action: null,
          reasoning: 'Grounded executive pending approvals telemetry'
        };
      }
      return {
        speech: `All pending proposals and engagements have been processed, Boss. Zero authorizations currently pending.`,
        action: null,
        reasoning: 'Zero pending approvals'
      };
    }

    // 0.2 Recruitment & Capacity Shortages
    if (q.includes('recruit') || q.includes('hiring') || q.includes('capacity') || q.includes('staffing') || q.includes('hire')) {
      const recs = state.recruitmentRecommendations || [];

      if (q.includes('approve hire') || q.includes('approve candidate') || q.includes('approve recruitment')) {
        const pendingHire = (state.pendingApprovals || []).find(p => p.type === 'hiring');
        if (pendingHire) {
          return {
            speech: `Sign-off recorded, Boss. Approving recruitment for ${pendingHire.title}. HR is moving candidate to onboarding immediately.`,
            action: {
              type: 'approve_recruitment',
              parameters: { requisitionId: (pendingHire as any).id || 'req-active' }
            },
            reasoning: 'Dispatched approve_recruitment action'
          };
        }
      }

      if (recs.length > 0) {
        return {
          speech: `Operational capacity review: We have ${recs.length} staffing recommendation${recs.length > 1 ? 's' : ''}. Primary need: ${recs[0].role} for ${recs[0].department} due to ${recs[0].reason} HR is ready to source candidates upon your approval.`,
          action: null,
          reasoning: 'Grounded recruitment and capacity telemetry'
        };
      }
      return {
        speech: `Our current headcount and specialist skill coverage are balanced across all departments, Boss. No urgent recruitment needed at this moment.`,
        action: null,
        reasoning: 'Sufficient headcount'
      };
    }

    // 0.3 Security Engagements & Pentest Pipeline
    if (q.includes('engagement') || q.includes('pentest') || q.includes('penetration test') || q.includes('security test') || q.includes('client') || q.includes('security assessment')) {
      // Incomplete instruction check: asked to run an assessment without specifying target
      const hasUrlOrDomain = /(?:https?:\/\/|[a-zA-Z0-9-]+\.[a-zA-Z]{2,})/.test(userQuery);
      const isStartCommand = /\b(start|run|launch|initiate|commence)\b/i.test(userQuery);
      if (isStartCommand && !hasUrlOrDomain) {
        return {
          speech: `Boss, to launch an assessment I require the target URL or domain and explicit scope boundaries. Please specify the target and whether active testing is permitted.`,
          action: null,
          reasoning: 'Requested missing scope and authorization details'
        };
      }

      if (q.includes('deliverable') || q.includes('report') || q.includes('summary')) {
        return {
          speech: `Compiling final executive deliverable report, Boss. All verified findings and linked tool evidence will be published to deliverable.md in the workspace.`,
          action: {
            type: 'generate_deliverable_report',
            parameters: { engagementId: 'eng-active' }
          },
          reasoning: 'Dispatched generate_deliverable_report action'
        };
      }

      const engSummary = state.engagementsSummary;
      if (engSummary && engSummary.total > 0) {
        return {
          speech: `Our security engagement pipeline currently manages ${engSummary.total} total engagements: ${engSummary.active} actively in testing, ${engSummary.pendingAuthorization} awaiting scope authorization, and ${engSummary.completed} delivered. Security Operations is on task.`,
          action: null,
          reasoning: 'Grounded security engagements pipeline report'
        };
      }
      return {
        speech: `We have zero active external engagements in our intake pipeline at this moment, Boss. Intake system is standing by for new scope targets.`,
        action: null,
        reasoning: 'Empty engagement pipeline'
      };
    }

    // 0.4 Operational Query: What is everyone working on?
    if (q.includes('everyone working') || q.includes('team working') || (q.includes('working on') && !q.includes('what happened')) || (q.includes('who is working') && !q.includes('available'))) {
      if (state.activeTasks.length > 0) {
        const workItems = state.activeTasks.map(t => {
          const assignee = t.assigneeName || t.assignedWorkerName || t.assignedLeadName || 'Unassigned';
          return `${assignee} is on "${t.title}" [${t.department}] (${t.status})`;
        });
        return {
          speech: `Workforce deployment status: ${workItems.join(', ')}. All team members are aligned with their department initiatives.`,
          action: null,
          reasoning: 'Grounded live active task assignments report'
        };
      }
      return {
        speech: `All personnel are currently standing by with zero active tasks in the pipeline, Boss.`,
        action: null,
        reasoning: 'Zero active tasks'
      };
    }

    // 0.5 Operational Query: Which tasks are blocked?
    if ((q.includes('which task') && q.includes('block')) || (q.includes('what task') && q.includes('block')) || q.includes('tasks are blocked') || q.includes('blocked tasks')) {
      if (state.blockers.length > 0) {
        const items = state.blockers.map(b => `"${b.title}" (${b.taskId} in ${b.department}): ${b.reason}`);
        return {
          speech: `We have ${state.blockers.length} blocked initiative${state.blockers.length > 1 ? 's' : ''}: ${items.join('; ')}. These require operational review or dependency clearance.`,
          action: null,
          reasoning: 'Grounded blocked tasks telemetry'
        };
      }
      return {
        speech: `Zero tasks are currently blocked across all departments, Boss. Pipelines are proceeding normally.`,
        action: null,
        reasoning: 'Zero blocked tasks'
      };
    }

    // 0.6 Operational Query: Who is available for a new assignment?
    if (q.includes('available') || q.includes('who is free') || q.includes('who is idle') || q.includes('free for assignment') || q.includes('new assignment')) {
      const avail = state.availablePersonnel || [];
      if (avail.length > 0) {
        const personnelList = avail.map(a => `${a.name} (${a.role}, ${a.department} - ${a.energy}% energy)`);
        return {
          speech: `We have ${avail.length} specialist${avail.length > 1 ? 's' : ''} available for new assignments: ${personnelList.join(', ')}. All are rested and ready to deploy.`,
          action: null,
          reasoning: 'Grounded available personnel telemetry'
        };
      }
      return {
        speech: `All active personnel are fully allocated to current initiatives or meetings, Boss. No specialists are currently unassigned.`,
        action: null,
        reasoning: 'Zero available personnel'
      };
    }

    // 0.7 Operational Query: What happened to a specific task?
    if (q.includes('what happened to') || (q.includes('status of') && (q.includes('task') || q.includes('initiative')))) {
      const cleanTarget = q.replace(/.*(what happened to|status of (task|initiative)?)/i, '').replace(/[?."'`]/g, '').trim();

      const allKnownTasks: Array<{
        id: string;
        title: string;
        department: string;
        status: string;
        priority?: string;
        isCompleted: boolean;
        assigneeName?: string;
        assignedWorkerName?: string;
        deliverable?: string;
        blockReason?: string;
        subtaskCount?: number;
        completedSubtasks?: number;
        evidenceRefs?: string[];
      }> = [
        ...state.activeTasks.map(t => ({
          ...t,
          department: t.department as string,
          isCompleted: false,
          assigneeName: t.assigneeName || t.assignedWorkerName || t.assignedLeadName || 'Unassigned'
        })),
        ...(state.completedTasksList || []).map(t => ({
          id: t.id,
          title: t.title,
          department: t.department as string,
          status: 'completed',
          priority: 'medium',
          isCompleted: true,
          assigneeName: t.assignedWorkerName || 'Specialist',
          assignedWorkerName: t.assignedWorkerName,
          deliverable: t.deliverable,
          subtaskCount: 0,
          completedSubtasks: 0,
          evidenceRefs: []
        }))
      ];

      const found = allKnownTasks.find(t => 
        (cleanTarget && t.id.toLowerCase().includes(cleanTarget)) ||
        (cleanTarget && t.title.toLowerCase().includes(cleanTarget)) ||
        (cleanTarget && cleanTarget.includes(t.id.toLowerCase())) ||
        (cleanTarget && cleanTarget.includes(t.title.toLowerCase()))
      );

      if (found) {
        const assignee = found.assigneeName || found.assignedWorkerName || 'Unassigned';
        if (found.isCompleted) {
          return {
            speech: `Initiative "${found.title}" (${found.id}) is completed. Delivered by ${assignee}. Artifact deliverable: ${found.deliverable || 'Verified and submitted'}.`,
            action: null,
            reasoning: 'Grounded completed task audit'
          };
        }
        if (found.status === 'blocked' || found.status === 'rejected' || found.blockReason) {
          return {
            speech: `Initiative "${found.title}" (${found.id}) in ${found.department} is currently blocked: ${found.blockReason || 'Dependencies or verification pending'}. Handled by ${assignee}.`,
            action: null,
            reasoning: 'Grounded blocked task status report'
          };
        }
        return {
          speech: `Initiative "${found.title}" (${found.id}) is ${found.status} in ${found.department}, assigned to ${assignee} with ${found.completedSubtasks || 0}/${found.subtaskCount || 0} subtasks done.`,
          action: null,
          reasoning: 'Grounded active task status report'
        };
      }

      return {
        speech: `I searched our Task Board records truthfully, Boss, but found no registered initiative matching "${cleanTarget || 'the specified query'}". It may not have been created yet or the identifier is invalid.`,
        action: null,
        reasoning: 'Truthful 404 for unknown task query'
      };
    }

    // 0.8 Operational Query: Show latest result or evidence for a task
    if (q.includes('latest result') || q.includes('evidence for') || (q.includes('show') && (q.includes('evidence') || q.includes('result')))) {
      const cleanTarget = q.replace(/.*(latest result (of|for)|evidence (of|for)|show (the )?(latest )?(result|evidence) (of|for)?)/i, '').replace(/[?."'`]/g, '').trim();

      const allKnownTasks: Array<{
        id: string;
        title: string;
        department: string;
        status: string;
        priority?: string;
        isCompleted: boolean;
        assigneeName?: string;
        assignedWorkerName?: string;
        deliverable?: string;
        blockReason?: string;
        subtaskCount?: number;
        completedSubtasks?: number;
        evidenceRefs?: string[];
      }> = [
        ...state.activeTasks.map(t => ({
          ...t,
          department: t.department as string,
          isCompleted: false,
          assigneeName: t.assigneeName || t.assignedWorkerName || t.assignedLeadName || 'Unassigned'
        })),
        ...(state.completedTasksList || []).map(t => ({
          id: t.id,
          title: t.title,
          department: t.department as string,
          status: 'completed',
          priority: 'medium',
          isCompleted: true,
          assigneeName: t.assignedWorkerName || 'Specialist',
          assignedWorkerName: t.assignedWorkerName,
          deliverable: t.deliverable,
          subtaskCount: 0,
          completedSubtasks: 0,
          evidenceRefs: []
        }))
      ];

      const found = allKnownTasks.find(t => 
        (cleanTarget && t.id.toLowerCase().includes(cleanTarget)) ||
        (cleanTarget && t.title.toLowerCase().includes(cleanTarget)) ||
        (cleanTarget && cleanTarget.includes(t.id.toLowerCase())) ||
        (cleanTarget && cleanTarget.includes(t.title.toLowerCase()))
      ) || (cleanTarget === '' && allKnownTasks[0]);

      if (found) {
        const deliverable = found.deliverable || (found.evidenceRefs && found.evidenceRefs.length > 0 ? `Evidence refs: ${found.evidenceRefs.join(', ')}` : 'Execution ongoing; preliminary artifacts logged to workspace.');
        return {
          speech: `Latest verified result for initiative "${found.title}" (${found.id}): ${deliverable}`,
          action: null,
          reasoning: 'Grounded task evidence and deliverable report'
        };
      }

      return {
        speech: `Boss, I could not locate any recorded evidence or results for "${cleanTarget || 'this task'}" in our Task Board archives.`,
        action: null,
        reasoning: 'Truthful 404 for task result query'
      };
    }

    // 1. Briefing request
    if (q.includes('briefing')) {
      let speech = `Good day, Boss. Here is today's executive briefing: We currently have ${state.metrics.totalAgents} personnel active on the island.`;
      if (state.metrics.activeTasks > 0) {
        speech += ` There are ${state.metrics.activeTasks} initiatives in progress, with ${state.metrics.criticalTasks} critical tasks.`;
      } else {
        speech += ` Our delivery pipelines are clear and all teams are operating under the ${state.schedule.phaseTitle} schedule.`;
      }
      if (state.blockers.length > 0) {
        speech += ` Critical notice: ${state.blockers[0].department} reports a blocker on "${state.blockers[0].title}".`;
      } else {
        speech += ` Zero critical blockers reported across all departments.`;
      }
      speech += ` Recommended focus: ${state.recommendedFocus}`;
      return { speech, action: null, reasoning: 'Synthesized live executive briefing from company state' };
    }

    // 2. What's happening / status / how many agents
    if (q.includes('what\'s happening') || q.includes('happening today') || q.includes('how many') || q.includes('status')) {
      const working = state.metrics.working;
      let speech = `We currently have ${state.metrics.totalAgents} agents on the roster`;
      speech += working > 0 ? `, with ${working} actively working.` : ` in the ${state.schedule.phaseTitle} phase.`;
      if (state.activeTasks.length > 0) {
        speech += ` Key focus is "${state.activeTasks[0].title}" in ${state.activeTasks[0].department}.`;
      }
      if (state.blockers.length > 0) {
        speech += ` Warning: ${state.blockers[0].department} is blocked on "${state.blockers[0].title}".`;
      } else {
        speech += ` There are no blockers impeding progress.`;
      }
      return { speech, action: null, reasoning: 'Live telemetry status report' };
    }

    // 3. Blockers / Critical issues
    if (q.includes('block') || q.includes('critical') || q.includes('issues')) {
      if (state.blockers.length > 0) {
        const b = state.blockers[0];
        return {
          speech: `Yes Boss, we have ${state.blockers.length} active blocker in ${b.department} on "${b.title}": ${b.reason}. I recommend addressing this first.`,
          action: null,
          reasoning: 'Grounded blocker telemetry'
        };
      }
      return {
        speech: `No critical issues or blocked tasks at this moment, Boss. All departments report healthy status.`,
        action: null,
        reasoning: 'Zero blockers reported'
      };
    }

    // 4. Completed work
    if (q.includes('complete') || q.includes('finished') || q.includes('done') || q.includes('deliverable')) {
      if (state.recentMilestones.length > 0) {
        return {
          speech: `The team has successfully completed ${state.metrics.completedTasks} initiatives. Highlights include: ${state.recentMilestones.slice(0, 2).join(' and ')}. Artifacts are archived in the workspace.`,
          action: null,
          reasoning: 'Reported recent milestones'
        };
      }
      return {
        speech: `We have completed ${state.metrics.completedTasks} initiatives so far. Specialist agents are ready for new assignments.`,
        action: null,
        reasoning: 'Roster status'
      };
    }

    // 5. Team Vitals, Burnout & Rest
    if (q.includes('energy') || q.includes('stress') || q.includes('burnout') || q.includes('tired') || q.includes('exhaust') || q.includes('fatigue') || q.includes('break') || q.includes('chilling') || q.includes('why is')) {
      const fatigueReport = state.metrics.exhaustedCount > 0
        ? `We have ${state.metrics.exhaustedCount} team members currently taking restorative beach breaks to replenish energy.`
        : `All agents have robust stamina with zero burnout reported.`;
      return {
        speech: `Our company stamina is steady: average team energy is ${state.metrics.avgEnergy}%, and average stress is ${state.metrics.avgStress}%. ${fatigueReport} Agents autonomously rotate between deep focus and coastal relaxation.`,
        action: null,
        reasoning: 'Reported team vitals and stamina telemetry'
      };
    }

    // 6. Actions: Create task
    if (q.includes('task') && (q.includes('create') || q.includes('assign') || q.includes('audit'))) {
      let dept: Department = 'Engineering';
      if (q.includes('research')) dept = 'Research & Strategy';
      else if (q.includes('qa') || q.includes('quality') || q.includes('test')) dept = 'Quality & Testing';
      else if (q.includes('design') || q.includes('product')) dept = 'Product & Design';

      const title = userQuery.replace(/create\s+(a\s+)?(new\s+)?(high\s+priority\s+)?(task|initiative)(\s+for\s+[a-z\s&]+)?(:|\s+to)?/i, '').trim() || 'Executive Strategic Initiative';
      return {
        speech: `Understood, Boss. Creating initiative "${title}" for ${dept} with high priority. The pipeline is running.`,
        action: {
          type: 'create_task',
          parameters: {
            title,
            department: dept,
            priority: 'high',
            description: `Executive order: ${title}`
          }
        },
        reasoning: 'Dispatched create_task action'
      };
    }

    // 6. Action: Call standup
    if (q.includes('standup') && (q.includes('convene') || q.includes('call') || q.includes('start') || q.includes('pier'))) {
      return {
        speech: `Right away, Boss. All-hands standup is convened on the pier. Schedule shifted to morning standup.`,
        action: {
          type: 'call_standup',
          parameters: { agenda: 'Executive Alignment' }
        },
        reasoning: 'Dispatched call_standup action'
      };
    }

    // 7. Action: Order drink
    if (q.includes('drink') || q.includes('cocktail') || q.includes('beer') || q.includes('coffee') || q.includes('round')) {
      const drinkType = q.includes('beer') ? 'beer' : (q.includes('espresso') || q.includes('coffee') ? 'espresso' : 'cocktail');
      return {
        speech: `A round of ${drinkType}s is on the company tab at the beachfront Tiki Bar! Cheers to the team.`,
        action: {
          type: 'order_team_drink',
          parameters: { drinkType }
        },
        reasoning: 'Dispatched order_team_drink action'
      };
    }

    // 8. Phase 10: Meeting decisions query from real stored memory
    if (q.includes('decide') || q.includes('decision') || (q.includes('what') && q.includes('meeting'))) {
      const meetingMemory = state.recentMemories.find(m => m.includes('MEETING') || m.includes('WAR ROOM') || m.includes('Decisions:') || m.includes('[DECISION') || m.toLowerCase().includes('decision'));
      if (meetingMemory) {
        // Extract concise decision text from stored company memory
        const decisionMatch = meetingMemory.match(/Decisions?:\s*([^;\n]+)/i) || meetingMemory.match(/Summary:\s*([^;\n]+)/i);
        const snippet = decisionMatch ? decisionMatch[1] : meetingMemory.slice(0, 150);
        return {
          speech: `In our recent executive session, the ratified decision was: ${snippet.trim()}. The action items were committed to the Task Board.`,
          action: null,
          reasoning: 'Retrieved verified meeting decision from company memory bank'
        };
      }
      return {
        speech: `In our recent executive sessions, all ratified decisions and action items have been registered to our Task Board.`,
        action: null,
        reasoning: 'Queried meeting records in memory'
      };
    }

    // 9. Phase 10: Action: Call War Room
    if (q.includes('war room') || (q.includes('incident') && q.includes('security')) || (q.includes('call') && q.includes('security') && q.includes('meeting'))) {
      return {
        speech: `Boss, I am sounding the alarm immediately. I have convened the Security War Room in the west cabana. Security and Engineering are assembling now.`,
        action: {
          type: 'call_war_room',
          parameters: {
            title: 'Critical API Authentication & Security Incident',
            incidentDescription: 'Tactical remediation for unauthorized authentication anomaly.',
            severity: 'critical'
          }
        },
        reasoning: 'Dispatched call_war_room action'
      };
    }

    // 10. Phase 10: Action: Schedule Meeting
    if (q.includes('meeting') && (q.includes('call') || q.includes('schedule') || q.includes('convene') || q.includes('bring'))) {
      let roomId = 'room-exec';
      let title = 'Executive Board Strategic Alignment';
      let meetingType: any = 'executive';

      if (q.includes('security')) {
        roomId = 'room-security';
        title = 'Security & Vulnerability Review';
        meetingType = 'war_room';
      } else if (q.includes('engineering') || q.includes('architecture')) {
        roomId = 'room-eng';
        title = 'Engineering Architecture Review';
        meetingType = 'department';
      } else if (q.includes('research') || q.includes('strategy')) {
        roomId = 'room-research';
        title = 'Research & Strategy Roadmap Sync';
        meetingType = 'department';
      } else if (q.includes('1-on-1') || q.includes('one on one') || q.includes('private')) {
        roomId = 'room-1on1';
        title = 'Executive 1-on-1 Alignment';
        meetingType = 'one_on_one';
      }

      return {
        speech: `Understood, Boss. Scheduling "${title}" in the designated meeting room. Relevant personnel are assembling at the table.`,
        action: {
          type: 'schedule_meeting',
          parameters: {
            title,
            agenda: `Executive initiative requested by Boss: ${userQuery}`,
            roomId,
            meetingType
          }
        },
        reasoning: 'Dispatched schedule_meeting action'
      };
    }

    // Default grounded answer
    return {
      speech: `Good day, Boss. All ${state.metrics.totalAgents} agents are stationed across our beachfront office under the ${state.schedule.phaseTitle} schedule. Operations are running smoothly.`,
      action: null,
      reasoning: errorDetail ? `State fallback (${errorDetail})` : 'Live state synthesized executive response'
    };
  }
}

