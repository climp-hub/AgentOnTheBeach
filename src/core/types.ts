export type RoleLevel = 'EXECUTIVE' | 'MANAGER' | 'TEAM_LEAD' | 'WORKER';

export type Department = 
  | 'Executive'
  | 'Engineering' 
  | 'Research & Strategy' 
  | 'Quality & Testing' 
  | 'Product & Design';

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
  | 'completed';

export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';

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
  provider: 'mock' | 'ollama' | 'openai' | 'opencode';
  model: string;
}

export interface TaskReview {
  reviewerId: string;
  reviewerName: string;
  reviewerRole: RoleLevel;
  status: 'approved' | 'changes_requested' | 'rejected';
  feedback: string;
  timestamp: string;
}

export interface SubTask {
  id: string;
  title: string;
  description: string;
  assignedWorkerId: string;
  status: 'pending' | 'in_progress' | 'completed';
  result?: string;
  completedAt?: string;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  department: Department;
  priority: TaskPriority;
  status: TaskStatus;
  createdBy: string;
  assignedManagerId?: string;
  assignedLeadId?: string;
  assignedWorkerId?: string;
  delegationPath: string[]; // IDs of agents handling this: [Manager, Lead, Worker]
  subtasks: SubTask[];
  deliverable?: string;
  reviews: TaskReview[];
  createdAt: string;
  updatedAt: string;
}

export interface MeetingTranscriptEntry {
  speakerId: string;
  speakerName: string;
  speakerTitle: string;
  role: RoleLevel;
  content: string;
  timestamp: string;
}

export interface Meeting {
  id: string;
  title: string;
  agenda: string;
  department?: Department | 'All Hands';
  participants: string[];
  status: 'scheduled' | 'in_progress' | 'concluded';
  transcript: MeetingTranscriptEntry[];
  summary?: string;
  actionItems?: string[];
  startedAt?: string;
  concludedAt?: string;
}

export type OfficeEventType = 
  | 'agent:status_changed'
  | 'agent:message'
  | 'agent:thought'
  | 'agent:chatter'
  | 'task:created'
  | 'task:delegated'
  | 'task:progress'
  | 'task:submitted'
  | 'task:reviewed'
  | 'task:approved'
  | 'task:rejected'
  | 'task:completed'
  | 'meeting:started'
  | 'meeting:speech'
  | 'meeting:concluded';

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

