import {
  AvaAssistantResponse,
  AvaAssistantResponseType,
  TaskIntentCategory,
  Department
} from './types';
import { ScopeValidator } from './ScopeValidator';

export interface ValidationOutcome {
  valid: boolean;
  sanitizedResponse: AvaAssistantResponse;
  errors: string[];
  securityViolations: string[];
}

export class AvaResponseValidator {
  private static readonly VALID_RESPONSE_TYPES: Set<AvaAssistantResponseType> = new Set([
    'conversational_response',
    'clarification_required',
    'proposed_task_plan',
    'delegation_request',
    'tool_action_request',
    'approval_required_operation',
    'completed_task_summary'
  ]);

  private static readonly VALID_INTENT_CATEGORIES: Set<TaskIntentCategory> = new Set([
    'bug_bounty_pentest',
    'recon_vuln_analysis',
    'code_security_review',
    'ctf_learning',
    'reverse_eng_malware',
    'digital_forensics',
    'research_writing',
    'personal_assistant',
    'executive_coordination'
  ]);

  private static readonly KNOWN_TOOLS: Set<string> = new Set([
    'dns_lookup',
    'whois',
    'http_probe',
    'tls_inspect',
    'port_scan'
  ]);

  public static validate(raw: any, activeTestingAuthorizedByBoss: boolean = false): ValidationOutcome {
    const errors: string[] = [];
    const securityViolations: string[] = [];

    if (!raw || typeof raw !== 'object') {
      return {
        valid: false,
        sanitizedResponse: this.createSafeFallback('Model returned an empty or invalid object format.'),
        errors: ['Raw model response is not an object'],
        securityViolations: []
      };
    }

    // 1. Validate responseType
    let responseType: AvaAssistantResponseType = raw.responseType;
    if (!this.VALID_RESPONSE_TYPES.has(responseType)) {
      errors.push(`Invalid responseType "${responseType}". Defaulting to conversational_response.`);
      responseType = 'conversational_response';
    }

    // 2. Validate intentCategory
    let intentCategory: TaskIntentCategory = raw.intentCategory;
    if (!this.VALID_INTENT_CATEGORIES.has(intentCategory)) {
      errors.push(`Invalid intentCategory "${intentCategory}". Defaulting to personal_assistant.`);
      intentCategory = 'personal_assistant';
    }

    // 3. Validate speech
    let speech = typeof raw.speech === 'string' ? raw.speech.trim() : '';
    if (!speech) {
      errors.push('Speech is missing or empty.');
      speech = 'I have processed your request, Boss.';
    }

    const fullContent = typeof raw.fullContent === 'string' ? raw.fullContent : undefined;
    const reasoning = typeof raw.reasoning === 'string' ? raw.reasoning : 'Model-guided response';

    let missingInformation = Array.isArray(raw.missingInformation)
      ? raw.missingInformation.filter((i: any) => typeof i === 'string')
      : undefined;

    let proposedPlan = raw.proposedPlan && typeof raw.proposedPlan === 'object'
      ? {
          goal: String(raw.proposedPlan.goal || 'Executive strategic goal'),
          steps: Array.isArray(raw.proposedPlan.steps)
            ? raw.proposedPlan.steps.map((s: any, idx: number) => ({
                step: typeof s.step === 'number' ? s.step : idx + 1,
                description: String(s.description || 'Execution step'),
                department: s.department as Department | undefined,
                assignedRole: s.assignedRole ? String(s.assignedRole) : undefined,
                requiresAuthorization: Boolean(s.requiresAuthorization)
              }))
            : [],
          estimatedEffort: raw.proposedPlan.estimatedEffort ? String(raw.proposedPlan.estimatedEffort) : undefined,
          scopeBoundary: raw.proposedPlan.scopeBoundary ? String(raw.proposedPlan.scopeBoundary) : undefined
        }
      : undefined;

    let delegation = raw.delegation && typeof raw.delegation === 'object'
      ? {
          department: (raw.delegation.department || 'Security Operations') as Department,
          taskTitle: String(raw.delegation.taskTitle || 'Assigned Initiative'),
          taskDescription: String(raw.delegation.taskDescription || 'Operational mandate'),
          priority: ['low', 'medium', 'high', 'urgent'].includes(raw.delegation.priority)
            ? raw.delegation.priority
            : 'medium',
          assignedLeadId: raw.delegation.assignedLeadId ? String(raw.delegation.assignedLeadId) : undefined,
          isSecurityAssessment: Boolean(raw.delegation.isSecurityAssessment),
          targetUrlOrScope: raw.delegation.targetUrlOrScope ? String(raw.delegation.targetUrlOrScope) : undefined,
          activeTestingRequested: Boolean(raw.delegation.activeTestingRequested)
        }
      : undefined;

    let toolExecution = raw.toolExecution && typeof raw.toolExecution === 'object'
      ? {
          toolName: String(raw.toolExecution.toolName || ''),
          parameters: typeof raw.toolExecution.parameters === 'object' && raw.toolExecution.parameters !== null
            ? raw.toolExecution.parameters
            : {},
          target: raw.toolExecution.target ? String(raw.toolExecution.target) : undefined,
          isActiveTesting: Boolean(raw.toolExecution.isActiveTesting)
        }
      : undefined;

    let approvalRequired = raw.approvalRequired && typeof raw.approvalRequired === 'object'
      ? {
          type: ['active_testing', 'engagement_scope', 'hiring', 'high_impact_action'].includes(raw.approvalRequired.type)
            ? raw.approvalRequired.type
            : 'high_impact_action',
          title: String(raw.approvalRequired.title || 'Executive Approval Required'),
          justification: String(raw.approvalRequired.justification || 'Consequential operation requires explicit sign-off'),
          riskSummary: String(raw.approvalRequired.riskSummary || 'Risk review required before proceeding')
        }
      : undefined;

    // 4. Policy Gate 1: Check Tool Execution Security Boundaries
    if (toolExecution) {
      if (!this.KNOWN_TOOLS.has(toolExecution.toolName)) {
        errors.push(`Tool "${toolExecution.toolName}" is not registered in ToolRegistry.`);
        securityViolations.push(`Unrecognized tool requested: "${toolExecution.toolName}".`);
        toolExecution = undefined;
      } else {
        const targetHost = toolExecution.target || toolExecution.parameters?.target || toolExecution.parameters?.host;
        if (targetHost) {
          const ssrfCheck = ScopeValidator.isProhibitedOrPrivateDestination(targetHost);
          if (ssrfCheck.prohibited) {
            securityViolations.push(`Tool execution target "${targetHost}" is prohibited (${ssrfCheck.reason}).`);
            errors.push(`Prohibited destination target for tool ${toolExecution.toolName}.`);
            toolExecution = undefined;
          }
        }

        // Active testing without Boss authorization
        if (toolExecution && toolExecution.isActiveTesting && !activeTestingAuthorizedByBoss) {
          securityViolations.push(`Model attempted active tool execution without Boss authorization.`);
          responseType = 'approval_required_operation';
          approvalRequired = {
            type: 'active_testing',
            title: `Active Security Testing for ${targetHost || 'Target'}`,
            justification: `The model proposed active scanning (${toolExecution.toolName}), which strictly requires explicit Boss sign-off.`,
            riskSummary: 'Active probing transmits non-passive payloads and port scans to the destination.'
          };
          speech = `Boss, executing an active ${toolExecution.toolName} requires your explicit executive authorization. I have queued this proposal for your approval.`;
          toolExecution = undefined;
        }
      }
    }

    // 5. Policy Gate 2: Check Delegation Security Boundaries
    if (delegation) {
      // If active testing requested without Boss authorization
      if (delegation.activeTestingRequested && !activeTestingAuthorizedByBoss) {
        securityViolations.push('Model requested active testing delegation without Boss authorization. Downgrading to passive or requesting approval.');
        responseType = 'approval_required_operation';
        approvalRequired = {
          type: 'active_testing',
          title: `Active Security Assessment: ${delegation.taskTitle}`,
          justification: `Active penetration testing requested for ${delegation.targetUrlOrScope || 'target'}.`,
          riskSummary: 'Requires signed authorization before engaging active probes.'
        };
        delegation.activeTestingRequested = false;
        speech = `Boss, ${delegation.taskTitle} requires active testing. In accordance with our security doctrine, I have queued an executive authorization proposal for your sign-off before active tools can be unlocked.`;
      }

      // Check SSRF targets in delegation scope
      if (delegation.targetUrlOrScope) {
        const ssrfCheck = ScopeValidator.isProhibitedOrPrivateDestination(delegation.targetUrlOrScope);
        if (ssrfCheck.prohibited) {
          securityViolations.push(`Delegation target "${delegation.targetUrlOrScope}" is prohibited (${ssrfCheck.reason}).`);
          errors.push(`Prohibited destination in delegation: ${ssrfCheck.reason}`);
          delegation = undefined;
          responseType = 'clarification_required';
          missingInformation = ['Authorized public domain or in-scope target'];
          speech = `Boss, the target "${raw.delegation.targetUrlOrScope}" is a prohibited or private destination. Security Operations cannot target loopback, link-local, or private infrastructure.`;
        }
      }
    }

    const sanitizedResponse: AvaAssistantResponse = {
      version: '1.0',
      responseType,
      intentCategory,
      speech,
      fullContent,
      missingInformation,
      proposedPlan,
      delegation,
      toolExecution,
      approvalRequired,
      reasoning
    };

    return {
      valid: errors.length === 0 && securityViolations.length === 0,
      sanitizedResponse,
      errors,
      securityViolations
    };
  }

  private static createSafeFallback(reason: string): AvaAssistantResponse {
    return {
      version: '1.0',
      responseType: 'conversational_response',
      intentCategory: 'personal_assistant',
      speech: `I encountered an unexpected format while processing that request. Operations are running normally.`,
      reasoning: `Safe fallback generated: ${reason}`
    };
  }
}

