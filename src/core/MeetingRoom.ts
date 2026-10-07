import { EventEmitter } from 'events';
import { Meeting, MeetingTranscriptEntry } from './types';
import { OrgChart } from './OrgChart';

export class MeetingRoom {
  private meetings: Map<string, Meeting> = new Map();
  private bus: EventEmitter;
  private org: OrgChart;

  constructor(bus: EventEmitter, org: OrgChart) {
    this.bus = bus;
    this.org = org;
  }

  public async conductStandup(agenda: string = 'Daily Office Alignment & Blockers'): Promise<Meeting> {
    const meetingId = `meet-${Date.now().toString().slice(-6)}`;
    const manager = this.org.getManager();
    const leads = this.org.getTeamLeads();

    const meeting: Meeting = {
      id: meetingId,
      title: 'Company-Wide Morning Standup',
      agenda,
      department: 'All Hands',
      participants: [
        ...(manager ? [manager.profile.id] : []),
        ...leads.map(l => l.profile.id)
      ],
      status: 'in_progress',
      transcript: [],
      startedAt: new Date().toISOString()
    };

    this.meetings.set(meetingId, meeting);
    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'meeting:started',
      timestamp: meeting.startedAt,
      meetingId,
      message: `🔔 Office Standup commenced: "${meeting.title}"`
    });

    // 1. Manager opens the meeting
    if (manager) {
      const opening = await manager.speakInMeeting(`Agenda: ${agenda}. Open the standup meeting, set the tone, and ask each department lead for their update.`);
      const entry: MeetingTranscriptEntry = {
        speakerId: manager.profile.id,
        speakerName: manager.profile.name,
        speakerTitle: manager.profile.title,
        role: manager.profile.level,
        content: opening,
        timestamp: new Date().toISOString()
      };
      meeting.transcript.push(entry);
      this.bus.emit('office_event', {
        id: Math.random().toString(36).substring(2, 9),
        type: 'meeting:speech',
        timestamp: entry.timestamp,
        agentId: manager.profile.id,
        agentName: manager.profile.name,
        meetingId,
        message: `${manager.profile.name} (Manager): "${opening}"`
      });
    }

    // 2. Each Team Lead speaks
    const updates: Array<{ department: string; update: string }> = [];
    for (const lead of leads) {
      const workers = this.org.getWorkersForLead(lead.profile.id);
      const update = await lead.speakInMeeting(`Report your department's status, ongoing tasks, and team readiness. Your workers: ${workers.map(w => w.profile.name).join(', ')}.`);
      const entry: MeetingTranscriptEntry = {
        speakerId: lead.profile.id,
        speakerName: lead.profile.name,
        speakerTitle: lead.profile.title,
        role: lead.profile.level,
        content: update,
        timestamp: new Date().toISOString()
      };
      meeting.transcript.push(entry);
      updates.push({ department: lead.profile.department, update });

      this.bus.emit('office_event', {
        id: Math.random().toString(36).substring(2, 9),
        type: 'meeting:speech',
        timestamp: entry.timestamp,
        agentId: lead.profile.id,
        agentName: lead.profile.name,
        meetingId,
        message: `${lead.profile.name} (${lead.profile.department} Lead): "${update}"`
      });
    }

    // 3. Manager wraps up
    if (manager) {
      const closing = await manager.conductStandupSpeech(agenda, updates);
      const entry: MeetingTranscriptEntry = {
        speakerId: manager.profile.id,
        speakerName: manager.profile.name,
        speakerTitle: manager.profile.title,
        role: manager.profile.level,
        content: closing,
        timestamp: new Date().toISOString()
      };
      meeting.transcript.push(entry);
      this.bus.emit('office_event', {
        id: Math.random().toString(36).substring(2, 9),
        type: 'meeting:speech',
        timestamp: entry.timestamp,
        agentId: manager.profile.id,
        agentName: manager.profile.name,
        meetingId,
        message: `${manager.profile.name} (Manager): "${closing}"`
      });
    }

    meeting.status = 'concluded';
    meeting.concludedAt = new Date().toISOString();
    meeting.summary = `Standup concluded with updates from ${leads.length} departments. All systems operational.`;
    meeting.actionItems = [
      'Maintain sprint velocity across all assigned tasks',
      'Address cross-department pull request reviews within 2 hours',
      'Ensure worker agent telemetry stays green'
    ];

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'meeting:concluded',
      timestamp: meeting.concludedAt,
      meetingId,
      message: `✅ Office Standup adjourned. Action items logged.`
    });

    return meeting;
  }

  public getMeeting(id: string): Meeting | undefined {
    return this.meetings.get(id);
  }

  public getAllMeetings(): Meeting[] {
    return Array.from(this.meetings.values());
  }
}

