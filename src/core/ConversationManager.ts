import { ConversationSession, ConversationMessage, TaskIntentCategory, AvaAssistantResponseType, AvaAssistantResponse } from './types';
import { ConversationPersistence } from './ConversationPersistence';
import { SecretRedactor } from './SecretRedactor';

export class ConversationManager {
  private sessions: Map<string, ConversationSession> = new Map();

  constructor() {
    this.loadFromPersistence();
  }

  public loadFromPersistence(): void {
    const data = ConversationPersistence.load();
    this.sessions.clear();
    for (const session of data.sessions) {
      this.sessions.set(session.sessionId, session);
    }
  }

  public saveToPersistence(): void {
    ConversationPersistence.save({
      version: '1.0.0',
      sessions: Array.from(this.sessions.values()),
      updatedAt: new Date().toISOString()
    });
  }

  public getOrCreateSession(sessionId: string = 'boss-primary', title: string = 'Boss Executive Session'): ConversationSession {
    let session = this.sessions.get(sessionId);
    if (!session) {
      session = {
        sessionId,
        title,
        startedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        messages: [],
        metadata: {}
      };
      this.sessions.set(sessionId, session);
      this.saveToPersistence();
    }
    return session;
  }

  public getSession(sessionId: string): ConversationSession | undefined {
    return this.sessions.get(sessionId);
  }

  public listSessions(): ConversationSession[] {
    return Array.from(this.sessions.values());
  }

  public addMessage(
    sessionId: string,
    message: {
      role: 'boss' | 'assistant' | 'system';
      content: string;
      speech?: string;
      intentCategory?: TaskIntentCategory;
      responseType?: AvaAssistantResponseType;
      referencedTaskId?: string;
      referencedEngagementId?: string;
      structuredResponse?: AvaAssistantResponse;
      actionExecuted?: { actionType: string; result: string; success: boolean };
    }
  ): ConversationMessage {
    const session = this.getOrCreateSession(sessionId);
    const sanitizedContent = SecretRedactor.redact(message.content);
    const sanitizedSpeech = message.speech ? SecretRedactor.redact(message.speech) : undefined;

    const newMessage: ConversationMessage = {
      id: `msg-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      timestamp: new Date().toISOString(),
      role: message.role,
      content: sanitizedContent,
      speech: sanitizedSpeech,
      intentCategory: message.intentCategory,
      responseType: message.responseType,
      referencedTaskId: message.referencedTaskId,
      referencedEngagementId: message.referencedEngagementId,
      structuredResponse: message.structuredResponse,
      actionExecuted: message.actionExecuted
    };

    session.messages.push(newMessage);
    session.updatedAt = new Date().toISOString();

    if (!session.metadata) {
      session.metadata = {};
    }
    if (message.referencedEngagementId) {
      session.metadata.activeEngagementId = message.referencedEngagementId;
    }
    if (message.referencedTaskId) {
      session.metadata.activeTaskId = message.referencedTaskId;
    }
    if (message.intentCategory) {
      session.metadata.lastIntentCategory = message.intentCategory;
    }

    this.saveToPersistence();
    return newMessage;
  }

  public getRecentHistoryForPrompt(
    sessionId: string,
    maxMessages: number = 10
  ): Array<{ role: 'boss' | 'manager'; content: string }> {
    const session = this.sessions.get(sessionId);
    if (!session || session.messages.length === 0) {
      return [];
    }

    const recent = session.messages.slice(-maxMessages);
    return recent.map(m => ({
      role: m.role === 'boss' ? 'boss' : 'manager',
      content: SecretRedactor.redact(m.speech || m.content)
    }));
  }

  public clearSession(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.messages = [];
      session.metadata = {};
      session.updatedAt = new Date().toISOString();
      this.saveToPersistence();
    }
  }

  public deleteSession(sessionId: string): boolean {
    const deleted = this.sessions.delete(sessionId);
    if (deleted) {
      this.saveToPersistence();
    }
    return deleted;
  }
}

