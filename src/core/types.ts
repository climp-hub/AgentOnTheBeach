export type RoleLevel = 'EXECUTIVE' | 'MANAGER' | 'TEAM_LEAD' | 'WORKER';

export type Department = 
  | 'Executive'
  | 'Security Operations'
  | 'Engineering & Automation'
  | 'Research & Threat Intelligence'
  | 'Quality Assurance & Reporting'
  | 'HR & Recruitment'
  | 'IT & Operations'
  | 'Engineering' 
  | 'Research & Strategy' 
  | 'Quality & Testing' 
  | 'Product & Design'
  | string;

export type EmployeeLifecycle = 
  | 'candidate' 
  | 'interview' 
  | 'evaluation' 
  | 'approval' 
  | 'hired' 
  | 'onboarding' 
  | 'active' 
  | 'leave' 
  | 'suspended' 
  | 'departed'
  | 'terminated';

export type SeniorityLevel = 
  | 'junior' 
  | 'mid' 
  | 'senior' 
  | 'staff' 
  | 'principal' 
  | 'director' 
  | 'executive';

export interface AgentPermissions {
  canExecuteTools: boolean;
  allowedTools: string[];
  canRunActiveTesting: boolean;
  canApproveHires: boolean;
  canAuthorizeEngagements: boolean;
  canSignOffDeliverables: boolean;
}

export interface PerformanceRecord {
  engagementId?: string;
  taskId?: string;
  rating: number; // 1-5
  notes: string;
  timestamp: string;
}

export interface OnboardingRecord {
  hiredAt: string;
  completedChecklist: string[];
  mentorId?: string;
  workstationId?: string;
  completedAt?: string;
}

export interface DepartmentDefinition {
  id: string; // e.g. 'secops', 'eng_auto', 'threat_intel', 'qa_reporting', 'hr', 'it_ops'
  name: string;
  leadId?: string;
  subunits: string[];
  description: string;
  responsibilities: string[];
  requiredSkills: string[];
  budgetHeadcount: number;
  status: 'active' | 'forming' | 'archived';
  colorTheme?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CompanyPolicy {
  maxHeadcount: number;
  requireBossApprovalForHires: boolean;
  requireScopeApprovalForActiveScan: boolean;
  workdayStartHourIST: number;
  workdayEndHourIST: number;
  allowEmergencyAfterHours: boolean;
}

export type AgentStatus = 'idle' | 'busy' | 'reviewing' | 'in_meeting' | 'waiting_approval' | 'offline' | 'chilling';

export type TaskStatus = 
  | 'backlog'
  | 'assigned_to_lead'
  | 'delegated_to_worker'
  | 'in_progress'
  | 'worker_submitted'
  | 'review_by_lead'
  | 'lead_approved'
  | 'review_by_manager'
  | 'manager_approved'
  | 'rejected'
  | 'completed'
  | 'blocked';

export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';

export interface AgentPersonalityTraits {
  curiosity: number;     // 1-10: Research drive & exploration of unknowns
  sociability: number;   // 1-10: Social hub preference & watercooler initiative
  riskTolerance: number; // 1-10: Experimental boldness vs defensive caution
  discipline: number;    // 1-10: Adherence to specs, syntax perfection, QA rigor
  creativity: number;    // 1-10: Alternative architectural patterns, humor, ideation
  patience: number;      // 1-10: Thoroughness in deep review, tolerance for long build cycles
}

export interface AgentPersonality {
  archetype: string;
  summary: string;
  traits: AgentPersonalityTraits;
  preferredHangout: 'tiki_bar' | 'campfire' | 'volleyball' | 'pier' | 'deck';
  favoriteDrink: 'beer' | 'espresso' | 'coconut' | 'cocktail';
  quirk: string;
}

export type AgentMood = 'ecstatic' | 'happy' | 'neutral' | 'stressed' | 'exhausted' | 'burned_out';

export interface AgentVitals {
  energy: number;       // 0 - 100 (100 = full stamina, < 25 = needs break)
  focus: number;        // 0 - 100 (100 = razor sharp, < 30 = fatigued)
  stress: number;       // 0 - 100 (0 = zen beach mode, > 75 = overloaded)
  mood: AgentMood;
  productivity: number; // 0.2 - 1.8x multiplier on execution speed & quality
  consecutiveWorkMinutes: number;
  totalWorkMinutesToday: number;
  totalBreakMinutesToday: number;
  lastBreakActivity?: string;
}

export type AgentActivityType =
  | 'arriving'
  | 'working_at_desk'
  | 'collaborating'
  | 'taking_break'
  | 'eating_lunch'
  | 'socializing'
  | 'reviewing_deliverable'
  | 'leaving'
  | 'resting_night'
  | 'playing_volleyball';

export type AutonomousWorkplaceLogicalState =
  | 'WORKING'
  | 'IDLE'
  | 'SOCIALIZING'
  | 'WALKING_TO_BREAK'
  | 'AT_LOUNGE'
  | 'AT_TIKI_BAR'
  | 'PLAYING_VOLLEYBALL'
  | 'MEETING'
  | 'RETURNING_TO_WORK'
  | 'RESTING_NIGHT'
  | 'STANDUP'
  | 'BLOCKED';

export type RoutineDestination = 
  | 'workstation' 
  | 'pier_standup' 
  | 'collab_table' 
  | 'meeting_room'
  | 'tiki_bar' 
  | 'campfire' 
  | 'volleyball' 
  | 'pier_edge' 
  | 'beach_exit';

export interface AgentRoutineState {
  currentActivity: AgentActivityType;
  activityReason: string;
  destination: RoutineDestination;
  activityStartedAt: string;
  targetPartnerId?: string;
}

export type AgentClass = 'builder' | 'reviewer' | 'orchestrator';
export type AgentAuthority = 'autonomous' | 'proposes' | 'escalates';

export interface AgentProfile {
  id: string;
  name: string;
  title: string;
  department: Department;
  level: RoleLevel;
  avatar: string;
  reportsTo?: string; // ID of supervisor
  directReports: string[]; // IDs of subordinates
  skills: string[];
  systemPrompt: string;
  status: AgentStatus;
  provider: 'gemini' | 'anthropic' | 'mock' | 'ollama' | 'openai' | 'opencode';
  model: string;
  personality?: AgentPersonality;
  vitals?: AgentVitals;
  routine?: AgentRoutineState;
  seniority?: SeniorityLevel;
  lifecycleStatus?: EmployeeLifecycle;
  permissions?: AgentPermissions;
  performanceHistory?: PerformanceRecord[];
  onboardingRecord?: OnboardingRecord;
  availability?: 'available' | 'assigned' | 'in_meeting' | 'on_break' | 'offline';
  // Phase Q: Headcount organizational classifications
  agentClass?: AgentClass;
  authority?: AgentAuthority;
  isReviewerClass?: boolean;
  capabilities?: string[];
  createdAt?: string;
  departureAt?: string;
}

export interface TaskReview {
  reviewerId: string;
  reviewerName: string;
  reviewerRole: RoleLevel;
  status: 'approved' | 'changes_requested' | 'rejected';
  feedback: string;
  timestamp: string;
  // Phase Q: Reviewer-class governance
  isReviewerClass?: boolean;
  isBlocking?: boolean;
}

export interface SubTask {
  id: string;
  title: string;
  description: string;
  assignedWorkerId: string;
  status: 'pending' | 'in_progress' | 'completed' | 'failed';
  result?: string;
  completedAt?: string;
}

// Phase P: Evidence Verification Model (Hermes Virtual Office pattern)
export type EvidenceVerdict = 'proven' | 'unproven' | 'open';

export interface TaskEvidenceRecord {
  id: string;
  taskId: string;
  verdict: EvidenceVerdict;
  executionId?: string;
  artifactPath?: string;
  proofSummary?: string;
  findingIds?: string[];
  verifiedBy?: string;
  verifiedAt: string;
  notes?: string;
}

export interface TaskEvidence {
  verdict: EvidenceVerdict;
  proofSummary?: string;
  artifactPath?: string;
  findingIds?: string[];
  executionId?: string;
  verifiedAt: string;
  verifiedBy?: string;
  records?: TaskEvidenceRecord[];
}

export interface Task {
  id: string;
  title: string;
  description: string;
  department: Department;
  priority: TaskPriority;
  status: TaskStatus;
  createdBy: string;
  engagementId?: string;
  dependsOn?: string[];
  evidenceRefs?: string[];
  acceptanceCriteria?: string[];
  reviewers?: string[];
  assignedManagerId?: string;
  assignedLeadId?: string;
  assignedWorkerId?: string;
  delegationPath: string[]; // IDs of agents handling this: [Manager, Lead, Worker]
  subtasks: SubTask[];
  deliverable?: string;
  reviews: TaskReview[];
  blockReason?: string;
  /** Bounded recovery metadata. Populated whenever a task enters blocked state. */
  blockedAt?: string;
  recoveryOwnerId?: string;
  recoveryAction?: string;
  escalationDeadline?: string;
  escalatedAt?: string;
  escalationTrigger?: 'immediate' | 'deadline';
  escalationStatus?: 'pending' | 'escalated' | 'resolved';
  // Phase P: Evidence verification status
  evidence?: TaskEvidence;
  evidenceVerdict?: EvidenceVerdict;
  // Phase Q: Headcount skill and capability matching
  requiredSkillId?: string;
  requiredCapabilities?: string[];
  // Phase K: Model routing & execution tracking
  assignedIntegration?: string;
  assignedModel?: string;
  modelTier?: 'free' | 'premium' | 'unknown';
  executionStatus?: 'queued' | 'running' | 'waiting_on_provider' | 'awaiting_approval' | 'blocked' | 'completed' | 'failed' | 'cancelled';
  spendCents?: number;
  inputTokens?: number;
  outputTokens?: number;
  createdAt: string;
  updatedAt: string;
}

// Phase 10: Executive Meetings & Physical Meeting Rooms
export type MeetingStatus = 
  | 'SCHEDULED' 
  | 'INVITING' 
  | 'ASSEMBLING' 
  | 'IN_PROGRESS' 
  | 'ENDING' 
  | 'COMPLETED' 
  | 'CANCELLED'
  | 'scheduled'
  | 'in_progress'
  | 'concluded';

export type MeetingType = 
  | 'executive' 
  | 'department' 
  | 'cross_department' 
  | 'war_room' 
  | 'one_on_one';

export type MeetingPriority = 'critical' | 'urgent' | 'normal' | 'low';

export interface MeetingSeat {
  seatIndex: number;
  label: string;
  x: number;
  y: number;
  z: number;
  facingAngle: number;
  occupantId?: string | null;
  roleType?: 'manager' | 'lead' | 'worker' | 'boss' | 'guest';
}

export interface MeetingRoomDef {
  id: string; // 'room-exec', 'room-1on1', 'room-security', 'room-eng', 'room-research'
  name: string;
  type: MeetingType;
  department?: Department | 'All Hands';
  center: { x: number; y: number; z: number };
  tableCenter: { x: number; y: number; z: number };
  screenPos: { x: number; y: number; z: number };
  capacity: number;
  colorTheme: string;
  seats: MeetingSeat[];
  currentMeetingId?: string | null;
  bossPresent?: boolean;
  isBudgetControlled?: boolean;
}

export interface MeetingDecision {
  id: string;
  meetingId: string;
  title: string;
  decision: string;
  ownerDepartment: Department | string;
  ownerAgentId?: string;
  reviewerDepartment?: Department | string;
  validationDepartment?: Department | string;
  priority: TaskPriority;
  status: 'proposed' | 'approved' | 'rejected' | 'implemented';
  createdTaskId?: string;
  createdAt: string;
}

export interface MeetingTranscriptEntry {
  speakerId: string;
  speakerName: string;
  speakerTitle: string;
  role: RoleLevel | 'BOSS';
  content: string;
  timestamp: string;
  isBoss?: boolean;
}

export interface Meeting {
  id: string;
  title: string;
  agenda: string;
  roomId?: string;
  meetingType?: MeetingType;
  priority?: MeetingPriority;
  organizerId?: string;
  organizerName?: string;
  department?: Department | 'All Hands';
  participants: string[];
  status: MeetingStatus;
  transcript: MeetingTranscriptEntry[];
  decisions?: MeetingDecision[];
  actionItems?: string[];
  relatedTaskIds?: string[];
  relatedIncidentIds?: string[];
  summary?: string;
  bossPresent?: boolean;
  scheduledTime?: string;
  startedAt?: string;
  concludedAt?: string;
  createdAt?: string;
}

export type OfficeEventType = 
  | 'agent:status_changed'
  | 'agent:message'
  | 'agent:thought'
  | 'agent:chatter'
  | 'agent:hired'
  | 'agent:drink_served'
  | 'agent:activity_changed'
  | 'agent:social_started'
  | 'agent:social_ended'
  | 'agent:recreation_joined'
  | 'agent:recreation_left'
  | 'volleyball:rally'
  | 'volleyball:point_scored'
  | 'volleyball:match_started'
  | 'volleyball:match_ended'
  | 'task:created'
  | 'task:delegated'
  | 'task:progress'
  | 'task:blockers_escalated'
  | 'task:submitted'
  | 'task:reviewed'
  | 'task:approved'
  | 'task:rejected'
  | 'task:completed'
  | 'meeting:created'
  | 'meeting:invited'
  | 'meeting:participant_heading'
  | 'meeting:participant_arrived'
  | 'meeting:started'
  | 'meeting:speaker_changed'
  | 'meeting:speech'
  | 'meeting:decision'
  | 'meeting:action_created'
  | 'meeting:concluded'
  | 'agent:model_changed'
  | 'agent:model_fallback'
  | 'agent:model_error'
  | 'org:department_created'
  | 'org:department_updated'
  | 'agent:lifecycle_changed'
  | 'agent:promoted'
  | 'agent:permissions_updated'
  | 'hr:request_created'
  | 'hr:candidate_sourced'
  | 'hr:candidate_evaluated'
  | 'hr:hiring_approved'
  | 'hr:hiring_rejected'
  | 'agent:onboarding'
  | 'agent:onboarding_completed'
  | 'engagement:created'
  | 'engagement:authorized'
  | 'engagement:lead_assigned'
  | 'engagement:status_changed'
  | 'engagement:completed'
  | 'schedule:phase_change'
  | 'schedule:tick'
  | 'chat:message'
  | 'memory:added';

export interface OfficeEvent {
  id: string;
  type: OfficeEventType;
  timestamp: string;
  agentId?: string;
  agentName?: string;
  targetAgentId?: string;
  targetAgentName?: string;
  drink?: 'beer' | 'coffee' | 'cocktail';
  taskId?: string;
  meetingId?: string;
  message: string;
  data?: any;
}

// Phase 3: Circadian Workday Schedule & Dynamic World Clock Types
export type WorkdayPhase = 
  | 'STANDUP'
  | 'DEEP_FOCUS'
  | 'LUNCH'
  | 'REVIEW_QA'
  | 'SUNSET_LOUNGE'
  | 'NIGHT_REST';

export type DayPhase =
  | 'DAWN'          // 05:00 - 07:00
  | 'MORNING'       // 07:00 - 10:00
  | 'MIDDAY'        // 10:00 - 16:00
  | 'GOLDEN_HOUR'   // 16:00 - 18:30
  | 'SUNSET_DUSK'   // 18:30 - 20:00
  | 'NIGHT'         // 20:00 - 00:00
  | 'LATE_NIGHT';   // 00:00 - 05:00

export type WorkStatus = 'WORKDAY ACTIVE' | 'AFTER HOURS';
export type TimeMode = 'REAL_TIME' | 'SIMULATION';

export interface ScheduleState {
  mode?: TimeMode;
  timestamp?: number; // epoch ms
  timezone?: string; // 'Asia/Kolkata'
  timezoneLabel?: string; // 'IST'
  year?: number;
  month?: string;
  day?: number;
  dayOfWeek?: number;
  weekdayName?: string;
  dateString?: string; // e.g. 'THU • 08 OCT 2026'
  hour: number;
  minute: number;
  second?: number;
  timeDecimal: number; // e.g. 17.5 for 17:30:00, continuous float for sun/sky interpolation
  timeString: string;
  timeStringShort?: string;
  dayPhase: DayPhase;
  dayPhaseTitle: string;
  workStatus: WorkStatus;
  isWorkHours?: boolean;
  isAfterHours?: boolean;
  phase: WorkdayPhase;
  phaseTitle: string;
  phaseDescription: string;
  speedMultiplier: number;
  isPaused: boolean;
  isRealTime: boolean;
}

// Phase 3: Persistent Vector Memory Types
export interface AgentMemory {
  id: string;
  agentId: string;
  agentName: string;
  department: Department | string;
  timestamp: string;
  type: 'task' | 'review' | 'chat' | 'social' | 'inside_joke' | 'achievement';
  content: string;
  tags: string[];
  importance: number; // 1-10
}

// Phase 3 & 8: Departmental Slack-Style Chat & Inter-Agent Collaboration Types
export type CollaborationStatus = 'pending' | 'accepted' | 'in_progress' | 'completed' | 'declined';

export interface CollaborationDialogueTurn {
  speakerId: string;
  speakerName: string;
  speakerAvatar: string;
  content: string;
  timestamp: string;
}

export interface CollaborationRequest {
  id: string;
  requesterId: string;
  requesterName: string;
  targetId: string;
  targetName: string;
  channel: string;
  reason: string;
  urgent: boolean;
  location: RoutineDestination;
  status: CollaborationStatus;
  startedAt: string;
  endedAt?: string;
  dialogue: CollaborationDialogueTurn[];
}

export interface ChatMessage {
  id: string;
  channel: string; // e.g. '#general', '#engineering', '#security', '#qa', '#research', '#management', '#watercooler-tiki', or 'dm:<id1>:<id2>'
  authorId: string;
  authorName: string;
  authorAvatar: string;
  authorDepartment?: string;
  authorRole?: RoleLevel | string;
  recipientId?: string;
  recipientName?: string;
  content: string;
  timestamp: string;
  reactions?: Record<string, number>;
  collaborationId?: string;
}

export interface CandidateEvaluation {
  evaluatorId: string;
  evaluatorName: string;
  evaluatorRole: RoleLevel | 'HR' | 'LEAD' | 'BOSS';
  criteria: {
    technicalProficiency: number; // 1-10
    securityRigor: number; // 1-10
    collaboration: number; // 1-10
    adaptability: number; // 1-10
  };
  score: number; // 0-100
  notes: string;
  verdict: 'recommend' | 'reject';
  timestamp: string;
}

export interface CandidateProfile {
  id: string;
  name: string;
  title: string;
  department: Department;
  level: RoleLevel;
  seniority: SeniorityLevel;
  skills: string[];
  bio: string;
  expectedWorkload?: string;
  experienceYears?: number;
  evaluations: CandidateEvaluation[];
  overallScore?: number;
  technicalRecommendation?: 'strong_hire' | 'hire' | 'borderline' | 'reject';
  hiringRequestId?: string;
  status: 'candidate' | 'interview' | 'evaluation' | 'approved' | 'rejected' | 'hired';
  createdAt: string;
}

export interface HiringRequest {
  id: string;
  role: string;
  department: Department;
  level: RoleLevel;
  seniority: SeniorityLevel;
  requiredSkills: string[];
  justification: string;
  requestedBy: string;
  status: 'draft' | 'sourcing' | 'evaluation' | 'pending_approval' | 'approved' | 'rejected' | 'fulfilled';
  candidateIds: string[];
  selectedCandidateId?: string;
  hiredAgentId?: string;
  approverId?: string;
  approverDecision?: 'approved' | 'rejected';
  approverNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OnboardingPlan {
  id: string;
  agentId: string;
  agentName: string;
  status: 'in_progress' | 'completed';
  checklist: Array<{
    item: string;
    completed: boolean;
    completedAt?: string;
  }>;
  workstationAssigned: {
    deskId: string;
    x: number;
    z: number;
    zone: string;
  };
  welcomeTaskAssignedId?: string;
  startedAt: string;
  completedAt?: string;
}

export type EngagementWorkType =
  | 'web_api_assessment'
  | 'network_security_assessment'
  | 'application_security_review'
  | 'source_code_review'
  | 'malware_analysis'
  | 'digital_forensics'
  | 'threat_intelligence_research'
  | 'security_architecture_review'
  | 'internal_automation_project'
  | 'remediation_verification';

export type EngagementAuthorizationStatus =
  | 'pending_authorization'
  | 'authorized'
  | 'in_progress'
  | 'under_review'
  | 'completed'
  | 'cancelled';

export interface EngagementScope {
  targets: string[];
  ipRanges?: string[];
  repositories?: string[];
  exclusions: string[];
  activeTestingAuthorized: boolean;
  allowedMethods?: string[];
  rateLimitPerSecond?: number;
}

export interface EngagementApprovalRecord {
  approverId: string;
  approverName: string;
  role: RoleLevel | 'BOSS' | 'MANAGER';
  decision: 'authorized' | 'rejected' | 'revoked';
  scopeApproved: boolean;
  activeTestingApproved: boolean;
  notes: string;
  timestamp: string;
}

export interface EngagementDeliverableRef {
  id: string;
  title: string;
  type: 'recon_report' | 'vulnerability_finding' | 'executive_summary' | 'technical_report' | 'remediation_guide';
  path: string;
  createdAt: string;
}

export type FindingSeverity = 'critical' | 'high' | 'medium' | 'low' | 'informational';
export type FindingReviewStatus = 'draft' | 'under_review' | 'changes_requested' | 'approved' | 'rejected';

export interface SecurityFinding {
  id: string;
  engagementId: string;
  taskId?: string;
  hypothesisId?: string; // Phase P: Link to tested SecurityHypothesis
  title: string;
  severity: FindingSeverity;
  verdict?: FindingVerdict; // Phase P: Hypothesis-driven verdict
  cvssScore: number;
  cwe: string;
  description: string;
  affectedAsset: string;
  evidenceRef: string;
  proofOfConcept: string;
  remediation: string;
  authorId: string;
  authorName: string;
  reviewerId?: string;
  reviewerName?: string;
  reviewStatus: FindingReviewStatus;
  reviewFeedback?: string;
  createdAt: string;
  updatedAt: string;
}


export interface SecurityEngagement {
  id: string;
  name: string;
  description: string;
  workType: EngagementWorkType;
  clientName: string;
  clientContact?: string;
  scope: EngagementScope;
  status: EngagementAuthorizationStatus;
  priority: TaskPriority;
  assignedDepartment: Department;
  projectLeadId?: string;
  taskIds: string[];
  findingIds: string[];
  reportIds: string[];
  hypotheses?: SecurityHypothesis[]; // Phase P: Hypothesis-driven assessment tracking
  deliverables: EngagementDeliverableRef[];
  approvals: EngagementApprovalRecord[];
  deadline?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

// Dynamic HR Agent Hiring Request
export interface HireAgentRequest {
  name: string;
  title: string;
  department: Department;
  level: RoleLevel;
  avatar?: string;
  skills?: string[];
  persona?: string;
  systemPrompt?: string;
  provider?: 'gemini' | 'anthropic' | 'mock' | 'ollama' | 'openai' | 'opencode';
  model?: string;
  reportsTo?: string;
  personality?: Partial<AgentPersonality>;
  vitals?: Partial<AgentVitals>;
  seniority?: SeniorityLevel;
  candidateId?: string;
}

// Manager Voice Interaction & Executive State Types
export interface DepartmentSummary {
  name: Department;
  leadName: string;
  leadStatus: AgentStatus;
  workerCount: number;
  activeTaskCount: number;
  health: 'healthy' | 'busy' | 'blocked';
  currentFocus: string;
}

export interface CompanyExecutiveState {
  timestamp: string;
  schedule: {
    time: string;
    phase: WorkdayPhase;
    phaseTitle: string;
    dayPhase?: DayPhase;
    dayPhaseTitle?: string;
    workStatus?: WorkStatus;
    timeDecimal?: number;
    isPaused: boolean;
    mode?: TimeMode;
    timezone?: string;
    timezoneLabel?: string;
    dateString?: string;
    timeStringShort?: string;
    isWorkHours?: boolean;
    isAfterHours?: boolean;
  };
  metrics: {
    totalAgents: number;
    working: number;
    idle: number;
    reviewing: number;
    inMeeting: number;
    chilling: number;
    activeTasks: number;
    criticalTasks: number;
    completedTasks: number;
    blockedTasks: number;
    avgEnergy: number;
    avgStress: number;
    exhaustedCount: number;
  };
  departments: DepartmentSummary[];
  activeTasks: Array<{
    id: string;
    title: string;
    department: Department;
    priority: TaskPriority;
    status: TaskStatus;
    assignedLeadName?: string;
    assignedWorkerName?: string;
    assignedWorkerId?: string;
    assignedLeadId?: string;
    subtaskCount: number;
    completedSubtasks: number;
    assigneeName?: string;
    blockReason?: string;
    deliverable?: string;
    executionStatus?: string;
    evidenceRefs?: string[];
  }>;
  availablePersonnel?: Array<{
    id: string;
    name: string;
    department: Department | string;
    role: string;
    status: string;
    energy?: number;
    model?: string;
  }>;
  completedTasksList?: Array<{
    id: string;
    title: string;
    department: Department | string;
    assignedWorkerName?: string;
    deliverable?: string;
    completedAt?: string;
  }>;
  blockers: Array<{
    taskId: string;
    title: string;
    department: Department;
    reason: string;
  }>;
  recentMilestones: string[];
  recentMemories: string[];
  recommendedFocus: string;
  agentModels?: Array<{
    agentId: string;
    agentName: string;
    provider: string;
    model: string;
    modelDisplayName?: string;
  }>;
  engagementsSummary?: {
    total: number;
    active: number;
    pendingAuthorization: number;
    completed: number;
  };
  pendingApprovals?: Array<{
    type: 'hiring' | 'engagement_scope' | 'active_testing';
    id: string;
    title: string;
    requestedBy: string;
    details: string;
  }>;
  recruitmentRecommendations?: Array<{
    department: Department | string;
    role: string;
    reason: string;
    urgency: 'high' | 'medium' | 'low';
  }>;
}

export interface ToolExecutionRecord {
  id: string;
  toolName: string;
  employeeId: string;
  employeeName: string;
  taskId?: string;
  engagementId?: string;
  hypothesisId?: string; // Phase P: Link to originating SecurityHypothesis
  target?: string;
  isActiveTesting?: boolean;
  params: Record<string, any>;
  sanitizedOutput: string;
  rawOutputRef?: string;
  success: boolean;
  error?: string;
  startedAt: string;
  completedAt: string;
  durationMs: number;
  guardrailStatus?: 'allowed' | 'stalled' | 'cycle_detected' | 'stall_repetition_detected' | 'cancelled' | 'timeout' | 'recursion_depth_exceeded' | 'unauthorized_retry';
  guardrailReason?: string;
  fingerprint?: string;
  cancellationRequested?: boolean;
  cancellationConfirmed?: boolean;
  idempotencyKey?: string;
  data?: any;
}

export interface ManagerActionCommand {
  type: 
    | 'create_task' 
    | 'call_standup' 
    | 'set_schedule_phase' 
    | 'order_team_drink' 
    | 'inspect_agent' 
    | 'assign_task' 
    | 'collaborate_agents'
    | 'schedule_meeting'
    | 'call_war_room'
    | 'make_meeting_decision'
    | 'conclude_meeting'
    | 'delegate_engagement'
    | 'authorize_engagement'
    | 'generate_deliverable_report'
    | 'approve_recruitment'
    | 'execute_security_tool';
  parameters: Record<string, any>;
}

export interface ManagerInteractionRequest {
  query: string;
  sessionId?: string;
  history?: Array<{ role: 'boss' | 'manager'; content: string }>;
}

export interface ManagerInteractionResponse {
  success: boolean;
  speech: string;
  fullContent?: string;
  actionExecuted?: {
    action: ManagerActionCommand;
    result: string;
  } | null;
  reasoning?: string;
  state: CompanyExecutiveState;
  assistantResponse?: AvaAssistantResponse;
  sessionId?: string;
  messageId?: string;
  providerStatus?: {
    provider: string;
    model: string;
    isFallback: boolean;
    error?: string;
  };
}

// Phase J: Conversational AI & Multipurpose Personal Assistant

export type TaskIntentCategory =
  | 'bug_bounty_pentest'
  | 'recon_vuln_analysis'
  | 'code_security_review'
  | 'ctf_learning'
  | 'reverse_eng_malware'
  | 'digital_forensics'
  | 'research_writing'
  | 'personal_assistant'
  | 'executive_coordination';

export type AvaAssistantResponseType =
  | 'conversational_response'
  | 'clarification_required'
  | 'proposed_task_plan'
  | 'delegation_request'
  | 'tool_action_request'
  | 'approval_required_operation'
  | 'completed_task_summary';

export interface ProposedPlanStep {
  step: number;
  description: string;
  department?: Department;
  assignedRole?: string;
  requiresAuthorization?: boolean;
}

export interface AvaAssistantResponse {
  version: '1.0';
  responseType: AvaAssistantResponseType;
  intentCategory: TaskIntentCategory;
  speech: string;
  fullContent?: string;
  missingInformation?: string[];
  proposedPlan?: {
    goal: string;
    steps: ProposedPlanStep[];
    estimatedEffort?: string;
    scopeBoundary?: string;
  };
  delegation?: {
    department: Department;
    taskTitle: string;
    taskDescription: string;
    priority: TaskPriority;
    assignedLeadId?: string;
    isSecurityAssessment?: boolean;
    targetUrlOrScope?: string;
    activeTestingRequested?: boolean;
  };
  toolExecution?: {
    toolName: string;
    parameters: Record<string, any>;
    target?: string;
    isActiveTesting?: boolean;
  };
  approvalRequired?: {
    type: 'active_testing' | 'engagement_scope' | 'hiring' | 'high_impact_action';
    title: string;
    justification: string;
    riskSummary: string;
  };
  reasoning: string;
}

export interface ConversationMessage {
  id: string;
  timestamp: string;
  role: 'boss' | 'assistant' | 'system';
  content: string;
  speech?: string;
  intentCategory?: TaskIntentCategory;
  responseType?: AvaAssistantResponseType;
  referencedTaskId?: string;
  referencedEngagementId?: string;
  structuredResponse?: AvaAssistantResponse;
  actionExecuted?: {
    actionType: string;
    result: string;
    success: boolean;
  };
}

export interface ConversationSession {
  sessionId: string;
  title: string;
  startedAt: string;
  updatedAt: string;
  messages: ConversationMessage[];
  metadata?: {
    activeEngagementId?: string;
    activeTaskId?: string;
    lastIntentCategory?: TaskIntentCategory;
  };
}

// Phase P: WebSocket Event Resumption & Epoch Recovery Protocol (Staffroom pattern)
export interface WebSocketHelloMessage {
  type: 'hello' | 'resume';
  resumeFrom: number;
  epoch?: string;
}

export interface WebSocketResyncMessage {
  type: 'resync_required';
  reason: 'epoch_mismatch' | 'buffer_overflow' | 'invalid_sequence';
  oldestAvailableSeq?: number;
  currentSeq: number;
  serverEpoch: string;
}

export interface WebSocketResumedMessage {
  type: 'resumed';
  replayedCount: number;
  resumedFrom?: number;
  currentSeq: number;
  epoch: string;
}

// Phase P: Hypothesis-Driven Security Assessment Workflow (Fennec pattern)
export type HypothesisState =
  | 'formulated'
  | 'testing'
  | 'needs_info'
  | 'confirmed'
  | 'safe'
  | 'inconclusive'
  | 'dead_end';

export type FindingVerdict =
  | 'critical'
  | 'high'
  | 'medium'
  | 'low'
  | 'info'
  | 'safe'
  | 'inconclusive';

export interface SecurityHypothesis {
  id: string;
  engagementId: string;
  taskId?: string;
  title: string;
  description: string;
  target: string;
  state: HypothesisState;
  blockerReason?: string; // Populates when state === 'needs_info'
  verdict?: FindingVerdict;
  executionIds: string[];
  findingId?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}
